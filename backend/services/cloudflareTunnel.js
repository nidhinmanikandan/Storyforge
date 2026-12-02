import { spawn } from 'node:child_process'

const TUNNEL_URL = /^https:\/\/([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com)\/?$/i
const URL_TOKEN = /https:\/\/[^\s"'<>]+/gi
const ANSI_ESCAPE = /\u001b\[[0-?]*[ -/]*[@-~]/g

export function extractCloudflareUrl(outputLine) {
  const cleanOutput = outputLine.replace(ANSI_ESCAPE, '')
  const candidates = cleanOutput.match(URL_TOKEN) || []

  for (const rawCandidate of candidates) {
    const candidate = rawCandidate.replace(/[),.;:!?}\]]+$/, '')
    const match = candidate.match(TUNNEL_URL)
    if (!match) continue

    const hostname = match[1].toLowerCase()
    const url = new URL(candidate)
    if (
      url.protocol === 'https:' &&
      url.hostname === hostname &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.search &&
      !url.hash &&
      url.pathname === '/'
    ) {
      return url.origin
    }
  }
  return null
}

function logTunnel(stage, fields = {}) {
  console.info(`[instagram-publish] ${JSON.stringify({ stage: `tunnel_${stage}`, ...fields })}`)
}

function tunnelError(message, code, options = {}) {
  const error = new Error(message, options)
  error.code = code
  return error
}

export async function startCloudflareTunnel({
  spawnImpl = spawn,
  startupTimeoutMs = 60000,
  signal,
  logger = logTunnel,
} = {}) {
  if (signal?.aborted) {
    throw tunnelError('Cloudflare Tunnel startup was cancelled.', 'CLOUDFLARE_START_CANCELLED')
  }
  logger('starting', { localPort: 5001 })
  const child = spawnImpl('cloudflared', ['tunnel', '--url', 'http://127.0.0.1:5001', '--no-autoupdate'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })

  const outputByStream = { stdout: '', stderr: '' }
  let tunnelUrl = null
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
  const timeout = setTimeout(
    () => rejectStartup(tunnelError('Cloudflare Tunnel did not start in time.', 'CLOUDFLARE_START_TIMEOUT')),
    startupTimeoutMs,
  )
  const onAbort = () => {
    rejectStartup(tunnelError('Cloudflare Tunnel startup was cancelled.', 'CLOUDFLARE_START_CANCELLED'))
    child.kill()
  }
  signal?.addEventListener('abort', onAbort, { once: true })
  removeAbortListener = () => signal?.removeEventListener('abort', onAbort)

  const scanOutput = (streamName, chunk) => {
    if (tunnelUrl) return

    const output = `${outputByStream[streamName]}${chunk.toString()}`
    const lines = output.split(/[\r\n]/)
    outputByStream[streamName] = lines.pop().slice(-8192)
    for (const line of lines) {
      const parsedUrl = extractCloudflareUrl(line)
      if (!parsedUrl || tunnelUrl) continue

      tunnelUrl = parsedUrl
      const hostname = new URL(tunnelUrl).hostname
      const details = { hostname }
      if (process.env.NODE_ENV !== 'production') details.url = tunnelUrl
      logger('url_detected', details)
      resolveStartup(tunnelUrl)
      return
    }
  }

  child.stdout?.on('data', (chunk) => scanOutput('stdout', chunk))
  child.stderr?.on('data', (chunk) => scanOutput('stderr', chunk))
  child.once('error', (error) => {
    processError = error
    closed = true
    rejectStartup(
      tunnelError(
        'Could not start cloudflared. Confirm it is installed and available on PATH.',
        'CLOUDFLARED_SPAWN_FAILED',
        { cause: error },
      ),
    )
  })
  child.once('exit', (code) => {
    closed = true
    const message = `Cloudflare Tunnel exited before its public URL was ready${code === null ? '' : ` (code ${code})`}.`
    processError = new Error(message)
    rejectStartup(tunnelError(message, 'CLOUDFLARE_EXITED_EARLY'))
  })

  try {
    const url = await startup
    clearTimeout(timeout)
    removeAbortListener()
    if (closed) throw tunnelError('Cloudflare Tunnel stopped during startup.', 'CLOUDFLARE_EXITED_EARLY')
    return {
      url,
      assertRunning() {
        if (closed) {
          throw tunnelError('Cloudflare Tunnel stopped before publishing completed.', 'CLOUDFLARE_TUNNEL_STOPPED')
        }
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
                reject(tunnelError(processError.message, 'CLOUDFLARE_STOP_TIMEOUT'))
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
    const errorCode = /^[A-Z0-9_]+$/.test(error?.code || '') ? error.code : 'CLOUDFLARE_START_FAILED'
    logger('startup_failed', { errorCode })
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
