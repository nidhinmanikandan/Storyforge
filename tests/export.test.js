import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const readSource = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('export utility renders a 1080 × 1920 JPEG from the non-interactive poster SVG', () => {
  const source = readSource('../src/utils/posterExport.js')

  assert.match(source, /export const POSTER_WIDTH = 1080/)
  assert.match(source, /export const POSTER_HEIGHT = 1920/)
  assert.match(source, /canvas\.width = POSTER_WIDTH/)
  assert.match(source, /canvas\.height = POSTER_HEIGHT/)
  assert.match(source, /toBlob\([\s\S]*?'image\/jpeg'/)
  assert.match(source, /export async function createPosterJpeg/)
  assert.match(source, /export function downloadJpeg/)
  assert.match(source, /await waitForFonts\(\)/)
  assert.match(source, /await inlineImages\(svg\)/)
  assert.match(source, /await preloadImages\(svg\)/)
  assert.match(source, /await embedFonts\(svg, fonts\)/)
  assert.match(source, /convertForeignObjects\(svg\)/)
  assert.match(source, /foreignObject\.replaceWith\(text\)/)
  assert.match(source, /cloneNode\(true\)/)
  assert.match(source, /new XMLSerializer\(\)/)
})

test('export dialog shows the poster preview and required actions', () => {
  const source = readSource('../src/components/ExportDialog.jsx')

  assert.match(source, /aria-label="Export Design"/)
  assert.match(source, /<StoryPoster design=\{design\} isGenerating=\{false\} \/>/)
  assert.match(source, /\{POSTER_WIDTH\} × \{POSTER_HEIGHT\} px/)
  assert.match(source, /Download Image/)
  assert.match(source, /Post to Instagram Story/)
  assert.match(source, /api\/instagram\/publish-story/)
  assert.match(source, /disabled=\{isBusy\}/)
  assert.match(source, /Publishing to/)
  assert.match(source, /Story published to @/)
  assert.match(source, /\/api\/auth\/instagram\/start\?reauth=1/)
  assert.match(source, /createPosterJpeg\(svg\)/)
  assert.match(source, /downloadJpeg\(blob\)/)
  assert.match(source, /role="alert"/)
})

test('navbar Export button opens the export dialog', () => {
  const navbar = readSource('../src/components/TopNavbar.jsx')
  const app = readSource('../src/App.jsx')

  assert.match(navbar, /function TopNavbar\(\{ onPreview, onExport \}\)/)
  assert.match(navbar, /onClick=\{onExport\}/)

  assert.match(app, /import ExportDialog from '\.\/components\/ExportDialog'/)
  assert.match(app, /const \[exportOpen, setExportOpen\] = useState\(false\)/)
  assert.match(app, /onExport=\{\(\) => setExportOpen\(true\)\}/)
  assert.match(app, /<ExportDialog design=\{design\} onClose=\{\(\) => setExportOpen\(false\)\} \/>/)
})
