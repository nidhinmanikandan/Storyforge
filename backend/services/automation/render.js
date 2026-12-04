import { createRequire } from 'node:module'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import puppeteer from 'puppeteer-core'

const REPO_ROOT = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)))
const PUBLIC_DIR = path.join(REPO_ROOT, 'public')
const STORY_POSTER_PATH = path.join(REPO_ROOT, 'src', 'components', 'StoryPoster.jsx')
const POSTER_EXPORT_PATH = path.join(REPO_ROOT, 'src', 'utils', 'posterExport.js')
const GOOGLE_FONTS_CSS =
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&family=Poppins:wght@300;400;500&display=swap'
const RENDER_TIMEOUT_MS = 90_000

const DEFAULT_CHROME_PATHS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)

let bundlesPromise = null
let bundleTempDir = null
let browserPromise = null
let renderQueue = Promise.resolve()

function findChromeExecutable() {
  for (const candidate of DEFAULT_CHROME_PATHS) {
    try {
      if (fs.existsSync(candidate)) return candidate
    } catch {
      // Ignore unreadable candidates and keep looking.
    }
  }
  const error = new Error(
    'A local Chrome or Edge browser is required for headless poster rendering. Set CHROME_PATH to its executable.',
  )
  error.code = 'HEADLESS_BROWSER_UNAVAILABLE'
  throw error
}

function buildError(scope, error) {
  const wrapped = new Error(`Could not prepare the ${scope} poster bundle: ${error?.message || error}`)
  wrapped.code = 'POSTER_BUNDLE_FAILED'
  wrapped.cause = error
  return wrapped
}

async function loadBundles() {
  if (bundlesPromise) return bundlesPromise

  bundlesPromise = (async () => {
    bundleTempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'storyforge-render-'))

    const serverSource = `
      import React from 'react'
      import { renderToStaticMarkup } from 'react-dom/server'
      import StoryPoster from ${JSON.stringify(STORY_POSTER_PATH)}
      export function render(design) {
        return renderToStaticMarkup(React.createElement(StoryPoster, { design, interactive: false }))
      }
    `
    const serverOutfile = path.join(bundleTempDir, 'poster-server.cjs')
    try {
      await build({
        stdin: {
          contents: serverSource,
          resolveDir: REPO_ROOT,
          sourcefile: 'automation-poster-entry.jsx',
          loader: 'jsx',
        },
        bundle: true,
        outfile: serverOutfile,
        format: 'cjs',
        platform: 'node',
        target: 'node20',
        jsx: 'automatic',
        logLevel: 'silent',
      })
    } catch (error) {
      throw buildError('server', error)
    }

    const serverRequire = createRequire(import.meta.url)
    const serverModule = serverRequire(serverOutfile)

    const browserSource = `
      import { createPosterJpeg } from ${JSON.stringify(POSTER_EXPORT_PATH)}
      window.__storyforgeRenderPoster = async (markup) => {
        const root = document.getElementById('root')
        root.innerHTML = markup
        const svg = root.querySelector('svg')
        if (!svg) throw new Error('The rendered poster could not be found.')
        const blob = await createPosterJpeg(svg)
        return await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(new Error('The exported poster could not be read.'))
          reader.readAsDataURL(blob)
        })
      }
    `
    let browserScript
    try {
      const result = await build({
        stdin: {
          contents: browserSource,
          resolveDir: REPO_ROOT,
          sourcefile: 'automation-browser-entry.js',
          loader: 'js',
        },
        bundle: true,
        write: false,
        format: 'iife',
        platform: 'browser',
        target: 'chrome120',
        logLevel: 'silent',
      })
      browserScript = result.outputFiles[0].text
    } catch (error) {
      throw buildError('browser', error)
    }

    await fsp.unlink(serverOutfile).catch(() => {})
    return { render: serverModule.render, browserScript }
  })()

  bundlesPromise = bundlesPromise.catch((error) => {
    bundlesPromise = null
    throw error
  })
  return bundlesPromise
}

async function getBrowser() {
  if (browserPromise) {
    try {
      const browser = await browserPromise
      if (browser.isConnected?.() !== false) return browser
    } catch {
      // Fall through and relaunch.
    }
    browserPromise = null
  }

  browserPromise = puppeteer.launch({
    executablePath: findChromeExecutable(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      '--mute-audio',
      '--font-render-hinting=none',
    ],
  })
  browserPromise = browserPromise.catch((error) => {
    browserPromise = null
    const wrapped = new Error(`The headless browser could not start: ${error?.message || error}`)
    wrapped.code = 'HEADLESS_BROWSER_FAILED'
    throw wrapped
  })
  return browserPromise
}

function mimeType(filePath) {
  const extension = path.extname(filePath).toLowerCase()
  if (extension === '.png') return 'image/png'
  if (extension === '.jpg' || extension === '.jpeg') return 'image/jpeg'
  if (extension === '.webp') return 'image/webp'
  return 'image/svg+xml'
}

/**
 * Inline local asset files so the headless page never depends on the Vite dev
 * server. Uploaded/data URLs are already self-contained.
 */
export async function inlineDesignAssets(design) {
  if (!design || !Array.isArray(design.layers)) return design
  const clone = structuredClone(design)
  await Promise.all(
    clone.layers.map(async (layer) => {
      if (layer?.type !== 'image' || typeof layer.src !== 'string') return
      if (/^(data:|blob:|https?:)/i.test(layer.src)) return
      if (!layer.src.startsWith('/assets/')) return

      const relative = decodeURIComponent(layer.src.split(/[?#]/)[0]).replace(/^\/+/, '')
      const filePath = path.resolve(PUBLIC_DIR, relative)
      if (filePath !== PUBLIC_DIR && !filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
        const error = new Error(`Asset path escapes the public directory: ${layer.src}`)
        error.code = 'AUTOMATION_ASSET_INVALID'
        throw error
      }
      try {
        const data = await fsp.readFile(filePath)
        layer.src = `data:${mimeType(filePath)};base64,${data.toString('base64')}`
      } catch (error) {
        const wrapped = new Error(`The poster asset could not be read: ${layer.src}`)
        wrapped.code = 'AUTOMATION_ASSET_MISSING'
        wrapped.cause = error
        throw wrapped
      }
    }),
  )
  return clone
}

function decodeDataUrl(dataUrl) {
  const marker = dataUrl.indexOf(',')
  if (marker < 0) throw new Error('The browser returned an invalid poster image.')
  return Buffer.from(dataUrl.slice(marker + 1), 'base64')
}

async function renderNow(design) {
  if (!design || !Array.isArray(design.layers) || !design.layers.length) {
    const error = new Error('The generated design has no layers to render.')
    error.code = 'AUTOMATION_RENDER_EMPTY_DESIGN'
    throw error
  }

  const bundles = await loadBundles()
  const readyDesign = await inlineDesignAssets(design)
  const markup = bundles.render(readyDesign)
  const browser = await getBrowser()
  const page = await browser.newPage()

  try {
    await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 })
    page.setDefaultTimeout(RENDER_TIMEOUT_MS)
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8" />` +
        `<link rel="stylesheet" href="${GOOGLE_FONTS_CSS}" />` +
        `</head><body style="margin:0;background:#000"><div id="root"></div></body></html>`,
      { waitUntil: 'domcontentloaded', timeout: RENDER_TIMEOUT_MS },
    )
    await page.addScriptTag({ content: bundles.browserScript })

    let timer
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const error = new Error('Poster rendering timed out.')
        error.code = 'AUTOMATION_RENDER_TIMEOUT'
        reject(error)
      }, RENDER_TIMEOUT_MS)
    })

    let dataUrl
    try {
      dataUrl = await Promise.race([
        page.evaluate((html) => window.__storyforgeRenderPoster(html), markup),
        timeout,
      ])
    } finally {
      clearTimeout(timer)
    }

    const image = decodeDataUrl(String(dataUrl || ''))
    if (image.length < 4 || image[0] !== 0xff || image[1] !== 0xd8) {
      const error = new Error('The headless browser did not return a JPEG image.')
      error.code = 'AUTOMATION_RENDER_INVALID_JPEG'
      throw error
    }
    return image
  } finally {
    await page.close().catch(() => {})
  }
}

/** Serialized headless renderer. Browser and bundles are reused per process. */
export function renderDesignToJpeg(design) {
  const operation = renderQueue.then(() => renderNow(design))
  renderQueue = operation.catch(() => {})
  return operation
}

export async function shutdownAutomationRenderer() {
  renderQueue = Promise.resolve()
  if (browserPromise) {
    const current = browserPromise
    browserPromise = null
    try {
      const browser = await current
      await browser.close()
    } catch {
      // A browser that never started needs no cleanup.
    }
  }
  if (bundleTempDir) {
    const directory = bundleTempDir
    bundleTempDir = null
    await fsp.rm(directory, { recursive: true, force: true }).catch(() => {})
  }
  bundlesPromise = null
}
