import { spawn } from 'node:child_process'

const TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i

export async function startCloudflareTunnel({
  spawnImpl = spawn,
  startupTimeoutMs = 60000,
  signal,
} = {}) {
  if (signal?.aborted) throw new Error('Cloudflare Tunnel startup was cancelled.')
  const child = spawnImpl('cloudflared', ['tunnel', '--url', 'http://127.0.0.1:5001', '--no-autoupdate'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })

  let output = ''
  let processError = null
  let closed = false
  let closePromise = null
  let removeAbortListener = () => {}
  let resolveStartup
  let rejectStartup
  const startup = new Promise((resolve, reject) => {
    resolveStartup = resolve
    rejectStartup = reject
  })
  const timeout = setTimeout(() => rejectStartup(new Error('Cloudflare Tunnel did not start in time.')), startupTimeoutMs)
  const onAbort = () => {
    rejectStartup(new Error('Cloudflare Tunnel startup was cancelled.'))
    child.kill()
  }
  signal?.addEventListener('abort', onAbort, { once: true })
  removeAbortListener = () => signal?.removeEventListener('abort', onAbort)

  const scanOutput = (chunk) => {
    output = `${output}${chunk.toString()}`.slice(-8192)
    const match = output.match(TUNNEL_URL)
    if (match) resolveStartup(match[0])
  }

  child.stdout?.on('data', scanOutput)
  child.stderr?.on('data', scanOutput)
  child.once('error', (error) => {
    processError = error
    closed = true
    rejectStartup(new Error('Could not start cloudflared. Confirm it is installed and available on PATH.'))
  })
  child.once('exit', (code) => {
    closed = true
    const message = `Cloudflare Tunnel exited unexpectedly${code === null ? '' : ` (code ${code})`}.`
    processError = new Error(message)
    rejectStartup(processError)
  })

  try {
    const url = await startup
    clearTimeout(timeout)
    removeAbortListener()
    return {
      url,
      assertRunning() {
        if (closed) throw new Error('Cloudflare Tunnel stopped before publishing completed.')
      },
      close() {
        if (closePromise) return closePromise
        closePromise = new Promise((resolve, reject) => {
          if (closed || child.exitCode !== null || child.signalCode !== null) return resolve()
          const forceTimer = setTimeout(() => {
            if (closed) return
            child.kill('SIGKILL')
            const finalTimer = setTimeout(() => {
              if (!closed) {
                processError = new Error('Cloudflare Tunnel did not stop after shutdown.')
                reject(processError)
              }
            }, 2000)
            finalTimer.unref()
            child.once('exit', () => clearTimeout(finalTimer))
          }, 2500)
          forceTimer.unref()
          child.once('exit', () => {
            clearTimeout(forceTimer)
            closed = true
            resolve()
          })
          child.kill()
        })
        return closePromise
      },
      get error() {
        return processError
      },
    }
  } catch (error) {
    clearTimeout(timeout)
    removeAbortListener()
    if (!closed && child.exitCode === null && child.signalCode === null) child.kill()
    if (!closed && child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => {
        const forceTimer = setTimeout(resolve, 3000)
        forceTimer.unref()
        child.once('exit', () => {
          clearTimeout(forceTimer)
          closed = true
          resolve()
        })
      })
    }
    throw error
  }
}
