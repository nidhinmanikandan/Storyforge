# StoryStudio — Complete Architecture and AI Design System Audit

**Audit date:** 2026-11-30  
**Project root:** `D:\Automation001\storyforge`  
**Purpose:** Pre-implementation reference for AI Design Intelligence, adaptive composition, deterministic layout validation, and AI visual critique.  
**Change policy:** This audit was performed read-only. No source, configuration, dependency, build output, secret file, or environment file was modified. The only file created is this report.

## Evidence labels used in this report

- **[Confirmed]** — Directly observed in source code or project files inspected for this audit.
- **[Inferred]** — Strong conclusion drawn from confirmed code paths, but not verified by a runtime click-through or network test during this audit.
- **[Historical]** — Observed during earlier live verification in this project session; not re-run for this audit.
- **[Assumption]** — A planning assumption or uncertainty that should be validated before implementation.

Secrets are intentionally excluded. No API key values, `.env` contents, credentials, or token values appear in this report. Environment variable *names* are mentioned only where needed to explain configuration.

---

## 1. Project architecture

### 1.1 Complete relevant project folder structure

Excluded: `node_modules/`, `backend/node_modules/`, `.git/`, `dist/`, `.env`, and other secret files.

```text
storyforge/
├─ backend/
│  ├─ .gitignore
│  ├─ .env.example                 # name only; contents intentionally omitted
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ server.js
│  └─ services/
│     └─ gemini.js
├─ public/
│  ├─ favicon.svg
│  ├─ icons.svg
│  └─ assets/
│     ├─ decorations/
│     │  ├─ sparkle.svg
│     │  └─ star.svg
│     ├─ nature/
│     │  ├─ leaf.svg
│     │  ├─ mountain.svg
│     │  └─ tree.svg
│     ├─ shapes/
│     │  ├─ arch.svg
│     │  ├─ circle.svg
│     │  └─ triangle.svg
│     ├─ space/
│     │  ├─ planet.svg
│     │  └─ rocket.svg
│     └─ technology/
│        ├─ chip.svg
│        └─ laptop.svg
├─ src/
│  ├─ main.jsx
│  ├─ App.jsx
│  ├─ index.css
│  ├─ components/
│  │  ├─ AIDesignPanel.jsx
│  │  ├─ AssetPanel.jsx
│  │  ├─ CanvasLayer.jsx
│  │  ├─ ElementsPanel.jsx
│  │  ├─ IconRail.jsx
│  │  ├─ LayerItem.jsx
│  │  ├─ LayersPanel.jsx
│  │  ├─ PosterArtwork.jsx
│  │  ├─ PropertiesPanel.jsx
│  │  ├─ SaveTemplateDialog.jsx
│  │  ├─ SelectionOverlay.jsx
│  │  ├─ StoryPoster.jsx
│  │  ├─ TemplateCard.jsx
│  │  ├─ TemplatesPanel.jsx
│  │  ├─ TopicPanel.jsx
│  │  ├─ TopNavbar.jsx
│  │  ├─ Workspace.jsx
│  │  └─ ui/
│  │     └─ PanelSection.jsx
│  ├─ data/
│  │  ├─ aiDesignMetadata.js
│  │  ├─ assetLibrary.js
│  │  ├─ builtInTemplates.js
│  │  ├─ contentRoles.js
│  │  ├─ defaultLayers.js
│  │  ├─ mockStories.js
│  │  └─ templates.js
│  ├─ hooks/
│  │  ├─ useCanvasInteraction.js
│  │  ├─ useDesignHistory.js
│  │  └─ useLayerEditor.js
│  └─ utils/
│     ├─ aiDesignApi.js
│     ├─ aiDesignContext.js
│     ├─ aiDesignUtils.js
│     ├─ canvasCoordinates.js
│     ├─ layerUtils.js
│     ├─ templateStorage.js
│     ├─ templateUtils.js
│     └─ textFitting.js
├─ .gitignore
├─ .oxlintrc.json
├─ index.html
├─ package.json
├─ package-lock.json
├─ README.md
└─ vite.config.js
```

### 1.2 Main application entry points

**[Confirmed]**

| Entry point | Role |
|---|---|
| `index.html` | Browser shell. Mounts `#root` and loads `/src/main.jsx`. Title is `StoryStudio — Creative Editor`. |
| `src/main.jsx` | React entry. Uses `createRoot(...).render(<StrictMode><App /></StrictMode>)`. |
| `src/App.jsx` | Top-level application component. Owns document state, uploaded assets, active tool, preview modal, keyboard shortcuts, story generation, template application, and AI design application. |
| `backend/server.js` | Express API server. Launched from `backend/` via `npm start` (`node server.js`) or `npm run dev` (`node --watch server.js`). |
| `backend/services/gemini.js` | Google Gemini integration for story content and design planning. |

`vite.config.js` proxies frontend `/api` traffic to the backend:

```js
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
})
```

**[Confirmed]** The proxy is intentional and matches the backend default port. One legacy story-generation call in `src/App.jsx` uses an absolute URL instead of the proxy:

```js
const API_URL = 'http://localhost:5000/api/generate'
```

The AI design route uses the proxy path:

```js
const DESIGN_API_URL = '/api/design'
```

### 1.3 Installed dependencies and purposes

**[Confirmed]** Direct dependencies are declared in two manifests. Transitive packages under `node_modules/` are excluded from this audit.

#### Frontend/root — `package.json`

| Dependency | Declared version | Purpose |
|---|---:|---|
| `react` | `^19.3.1` | UI component runtime. |
| `react-dom` | `^19.3.1` | DOM rendering via `createRoot`. |
| `lucide-react` | `^1.84.0` | Icon components used throughout the editor UI. |
| `@tailwindcss/vite` | `^4.3.5` | Tailwind CSS v4 Vite integration. |
| `tailwindcss` | `^4.3.5` | Utility CSS framework. |
| `@vitejs/plugin-react` | `^6.3.0` | React/JSX transform and HMR in Vite. |
| `vite` | `^8.4.0` | Dev server and production bundler. |
| `oxlint` | `^1.94.0` | Linting. |
| `@types/react`, `@types/react-dom` | `^19.3.x` | Type definitions; project itself is JavaScript/JSX, not TypeScript source. |

Root scripts: `dev`, `build`, `lint`, `preview`.

#### Backend — `backend/package.json`

| Dependency | Declared version | Purpose |
|---|---:|---|
| `express` | `^5.3.0` | HTTP API server and routing. |
| `cors` | `^2.8.6` | Permissive CORS middleware. |
| `dotenv` | `^18.0.10` | Loads configuration from environment files at startup. |
| `@google/genai` | `^3.6.1` | Gemini SDK used by `backend/services/gemini.js`. |

Backend scripts: `start`, `dev`.

### 1.4 Frontend architecture

The frontend is a React 19 single-page editor with a fixed three-column workspace.

**[Confirmed]** `src/App.jsx` composes:

- `IconRail` — selects the active side panel/tool.
- Left side panel, selected by `activeTool`:
  - `TopicPanel` — legacy story-content generation.
  - `AIDesignPanel` — AI design planning and application.
  - `AssetPanel` — built-in and uploaded assets.
  - `ElementsPanel` — insert text/shapes.
  - `TemplatesPanel` — saved and built-in templates.
  - `LayersPanel` — layer list, visibility, lock, rename, reorder, duplicate, delete.
- `Workspace` — canvas viewport, zoom/pan, undo/redo controls, asset drop target.
- `PropertiesPanel` — document settings and selected-layer properties.
- Preview modal — renders `StoryPoster` non-interactively.

Rendering path:

```text
App
 └─ Workspace
     └─ StoryPoster
         ├─ CanvasLayer (one per layer, in document array order)
         │   ├─ Shape
         │   ├─ TextLayer
         │   ├─ PosterArtwork (inline SVG illustration)
         │   └─ <image> for image layers
         └─ SelectionOverlay (only when interactive)
```

### 1.5 Backend architecture

**[Confirmed]** `backend/server.js` is a small Express service with no database and no persistence layer.

- `app.use(cors())` — permissive CORS.
- `app.use(express.json({ limit: '64kb' }))` — JSON body parsing.
- `POST /api/generate` — story content generation.
- `POST /api/design` — AI design plan generation.
- Express error middleware — converts malformed JSON into `400`.
- `app.listen(port)` with explicit `listening` and `error` handlers.

`backend/services/gemini.js` owns:

- SDK initialization.
- Model selection.
- Prompt construction.
- Response schemas.
- Sanitization of incoming design context.
- Validation of returned plans.
- Retry/backoff for design planning.
- Story content validation.

### 1.6 Current state management approach

**[Confirmed]** There is no Redux, Zustand, MobX, or React Context store for document state.

| State | Owner | Notes |
|---|---|---|
| Document/history | `src/hooks/useDesignHistory.js` | `{ past, present, future }` in React `useState`. History capped at 100 entries. |
| Selected/editing layer | `src/hooks/useLayerEditor.js` | Local React state in the editor hook. |
| Pointer gestures | `src/hooks/useCanvasInteraction.js` | Refs for active move/resize/rotate gesture and window listeners. |
| Uploaded assets | `src/App.jsx` | `uploadedAssets` React state. Not persisted to disk across refresh except when embedded in saved templates. |
| Active tool | `src/App.jsx` | `activeTool` string. |
| Topic panel form | `src/App.jsx` | `topic`, `isGenerating`, `error`. |
| AI panel form/result | `src/components/AIDesignPanel.jsx` | `prompt`, `style`, `settings`, `busy`, `stage`, `error`, `result`, `previous`. |
| Canvas viewport | `src/components/Workspace.jsx` | `{ zoom, panX, panY }` local state plus refs. |
| Saved custom templates | Browser storage | Metadata in `localStorage`; uploaded images in IndexedDB. |

`useDesignHistory` is the central mutation mechanism:

```js
function updateDesign(changes, { transient = false } = {}) {
  setHistory((current) => {
    const patch = typeof changes === 'function' ? changes(current.present) : changes
    const next = { ...current.present, ...patch }

    if (equal(next, current.present)) return current

    if (transient && gestureBase.current) {
      return { ...current, present: next, future: [] }
    }

    return {
      past: [...current.past, current.present].slice(-100),
      present: next,
      future: [],
    }
  })
}
```

**[Confirmed]** A non-transient `updateDesign` call creates at most one undo entry. The AI apply path deliberately performs exactly one `updateDesign` call, so one AI apply is one undo step.

### 1.7 Important components, hooks, services, and utilities

| File | Responsibility |
|---|---|
| `src/App.jsx` | Application orchestration and `handleApplyAiDesign`. |
| `src/components/AIDesignPanel.jsx` | Prompt/style/settings UI; request lifecycle; cancellation; decision summary. |
| `src/components/StoryPoster.jsx` | SVG poster renderer; optional selection overlay and generating mask. |
| `src/components/CanvasLayer.jsx` | Renders background, image, shape, inline SVG artwork, and text layers. |
| `src/components/SelectionOverlay.jsx` | Editor-only handles for move/resize/rotate. |
| `src/components/Workspace.jsx` | Canvas fit/zoom/pan and drop handling. |
| `src/components/PropertiesPanel.jsx` | Transform, typography, color, AI metadata, palette, and layout controls. |
| `src/components/TemplatesPanel.jsx` | Saved/built-in template browsing and applying. |
| `src/components/AssetPanel.jsx` | Asset browsing, upload, metadata editing, and insertion. |
| `src/hooks/useDesignHistory.js` | Undo/redo and gesture commit/cancel. |
| `src/hooks/useLayerEditor.js` | Layer CRUD, arrangement, palette/layout changes, AI text insertion. |
| `src/hooks/useCanvasInteraction.js` | Pointer-based move, resize, rotate, and text edit lifecycle. |
| `src/data/defaultLayers.js` | Default document/layers, layer roles, role-based palette/layout mapping. |
| `src/data/builtInTemplates.js` | Six AI-enabled built-in poster presets. |
| `src/data/templates.js` | Palettes, layouts, illustration names, default document metadata. |
| `src/data/assetLibrary.js` | Twelve built-in SVG assets and categories. |
| `src/data/contentRoles.js` | Dynamic text role resolution and migration. |
| `src/data/aiDesignMetadata.js` | AI settings, styles, color roles, fonts, template/asset metadata normalizers. |
| `src/utils/aiDesignApi.js` | Frontend `/api/design` fetch wrapper. |
| `src/utils/aiDesignContext.js` | Builds the metadata-only payload sent to the planner. |
| `src/utils/aiDesignUtils.js` | Applies a validated AI plan and emits warnings/summary. |
| `src/utils/templateStorage.js` | `localStorage` + IndexedDB template persistence and hydration. |
| `src/utils/templateUtils.js` | Template snapshots, asset references, ID remapping, cloning. |
| `src/utils/textFitting.js` | Heuristic text wrapping and fit estimate. |
| `src/utils/layerUtils.js` | Base layer factory, layer creation, patching, arrangement, movement. |
| `src/utils/canvasCoordinates.js` | Document-space coordinate conversion and rotation helpers. |
| `backend/server.js` | Express routes and lifecycle handling. |
| `backend/services/gemini.js` | Gemini planner/story service, schemas, sanitization, validation, retries. |

---

## 2. Document and layer architecture

### 2.1 Current document data structure

**[Confirmed]** A document is a plain JavaScript object. There is no formal runtime schema library. The document metadata originates in `defaultDesign` in `src/data/templates.js` and is combined with a `layers` array by `createDefaultDocument` in `src/data/defaultLayers.js`.

Representative document shape:

```js
{
  topic, category, title, description,
  palette, layout, fontFamily, fontSize, fontWeight, alignment,
  illustration, showIllustration,
  assetId, assetSrc,
  illustrationSize, illustrationOpacity,
  layers: [ /* bottom-to-top layer array */ ]
}
```

Important details:

- The fixed canvas is **1080 × 1920** Instagram Story units.
- `width`/`height` are not part of `defaultDesign`; those dimensions are hardcoded in `StoryPoster.jsx`, `Workspace.jsx`, and `canvasCoordinates.js`. `snapshotTemplateDocument()` adds `width: 1080` and `height: 1920` when saving templates.
- Layer array order is **bottom-to-top**. `LayersPanel` reverses the array for visual display.
- `showIllustration`, `illustrationSize`, and `illustrationOpacity` exist in `defaultDesign` but **[Confirmed]** are not consumed by the renderer; illustration appearance is controlled by the illustration layer’s `visible`, `opacity`, `width`, `height`, `artType`/`src`, and `artScale`.

### 2.2 Complete observed layer schema

**[Confirmed]** `baseLayer()` in `src/utils/layerUtils.js` defines common properties:

```js
export function baseLayer(layer) {
  return {
    id: createId(),
    name: 'Layer',
    type: 'shape',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    ...layer,
  }
}
```

Observed fields across the implementation:

| Field | Type / values | Meaning |
|---|---|---|
| `id` | string | Stable layer identifier. Template instantiation remaps IDs and returns an `idMap`. |
| `name` | string | Display name in Layers panel and warnings. |
| `type` | `background`, `shape`, `text`, `image`, `svg` | Renderer discriminator. |
| `x`, `y` | number | Top-left position in document coordinates before rotation. |
| `width`, `height` | number | Bounding box dimensions. Minimum enforced in some UI paths is 20. |
| `rotation` | number | Degrees; renderer rotates around layer center. |
| `opacity` | number `0..1` | Rendered opacity. |
| `visible` | boolean | `false` means the layer is not rendered at all. |
| `locked` | boolean | Blocks pointer interaction, deletion, duplication, movement, and most AI changes. |
| `role` | string | Semantic layout/role marker. Built-ins use `LAYER_ROLES`. |
| `colorRole` | `background`, `primary`, `secondary`, `accent`, `text`, or absent | AI/palette color binding. |
| `contentRole` | `static`, `title`, `description`, `category`, `topic` | Dynamic text binding. Text layers only in practice. |
| `aiReplaceable` | boolean | Marks image/svg layers that AI may replace with an asset. |
| `aiProtected` | boolean | UI-supported protection flag; blocks AI replacement/color changes. |
| `aspectLocked` | boolean | Image resize behavior; set by `createImageLayer`. |
| `preserveAspectRatio` | SVG value, usually `xMidYMid meet` | `<image>` scaling behavior. |
| `src`, `assetId` | string, string/null | Image source and library asset reference. |
| `artType`, `fill`, `secondary`, `background`, `artScale` | string/color/color/color/number | Inline SVG artwork fields. |
| `text`, `fontFamily`, `fontSize`, `fontWeight`, `color`, `textAlign`, `lineHeight`, `letterSpacing`, `textTransform`, `autoFit` | text typography fields | Text rendering and heuristic fitting. |
| `shape`, `d`, `baseWidth`, `baseHeight`, `stroke`, `strokeWidth`, `radius` | shape fields | SVG shape rendering. |

### 2.3 Supported layer types and rendering behavior

**[Confirmed]** `CanvasLayer.jsx` switches on `layer.type`:

| Type | Rendered as | Notes |
|---|---|---|
| `background` | `<rect>` | Full-bleed background; `pointerEvents="none"`; built-in background is locked. |
| `shape` | `<rect>`, `<ellipse>`, `<polygon>`, `<line>`, or `<path>` | Controlled by `layer.shape`: `rect`, `ellipse`/`circle`, `triangle`, `line`, `path`. |
| `text` | `<foreignObject>` containing a styled `<div>` or `<textarea>` | Browser handles real wrapping; `fittedFontSize()` may reduce font size. |
| `image` | SVG `<image href=...>` | Uses `preserveAspectRatio` and rotation transform. |
| `svg` | Inline `PosterArtwork` group | Artwork selected by `artType`; scaled by `min(width, height) / 560 * artScale`. |

`PosterArtwork.jsx` supports inline artwork types:

- `tree`
- `planet` — a **ringed planet**
- `chip`
- `wave`

`templates.js` also lists `none` in `illustrations`, but `VectorProperties` filters it out of the artwork dropdown, and `PosterArtwork` has no explicit `none` case beyond its default `null` return.

### 2.4 Position, dimension, and rotation

**[Confirmed]**

- Coordinates are absolute document units in a `0..1080` by `0..1920` space.
- Rotation is around the layer center: `rotate(${layer.rotation || 0} ${cx} ${cy})`.
- Pointer movement converts client coordinates to document coordinates via `clientToDocument()` in `src/utils/canvasCoordinates.js`:

```js
export function clientToDocument(clientX, clientY, element) {
  const box = contentBox(element)
  if (!box || !box.width || !box.height) return { x: 0, y: 0 }
  return {
    x: ((clientX - box.left) / box.width) * DOCUMENT_WIDTH,
    y: ((clientY - box.top) / box.height) * DOCUMENT_HEIGHT,
  }
}
```

- Resize and rotate gestures are implemented in `useCanvasInteraction.js`.
- Canvas boundary validation is **not** implemented. Layers may be moved or resized outside the poster bounds.

### 2.5 Typography properties

**[Confirmed]** Text layers use:

```js
{
  text,
  fontFamily: 'Inter, sans-serif',
  fontSize,
  fontWeight,
  color,
  textAlign,
  lineHeight,
  letterSpacing,
  textTransform,
  autoFit,
}
```

Font choices exposed in `PropertiesPanel.jsx` and `ALLOWED_FONT_FAMILIES`:

```js
[
  'Inter, sans-serif',
  'Google Sans, Inter, sans-serif',
  'Poppins, sans-serif',
  'Georgia, serif',
]
```

Weight choices: `400`, `500`, `600`, `700`, `800`. Alignment choices: `left`, `center`, `right`.

`fittedFontSize()` in `src/utils/textFitting.js` estimates fitting by reducing font size when `autoFit` is true:

```js
const maxChars = Math.max(4, Math.floor(usableWidth / (size * 0.54)))
const lines = wrapLines(layer.text, maxChars)
const estimatedHeight = lines.length * size * lineHeight
if (estimatedHeight <= layer.height) return size
size = Math.max(8, size * 0.88)
```

This is a character-width heuristic, not real font measurement.

### 2.6 Color properties and color role mappings

**[Confirmed]** `src/data/templates.js` defines five palettes:

| Palette ID | Label | Background | Shape | Text | Artwork |
|---|---|---|---|---|---|
| `sage` | Sage green | `#F5F1E7` | `#8DA77D` | `#263B29` | `#426B42` |
| `mint` | Mint green | `#D9F8ED` | `#9EDCC6` | `#246B50` | `#4B9C70` |
| `navy` | Navy blue | `#18234F` | `#344578` | `#FFFFFF` | `#C5CDE9` |
| `mono` | Monochrome | `#E8E8E8` | `#B4B4B4` | `#191919` | `#555555` |
| `peach` | Peach | `#F9E5D6` | `#E4AE91` | `#63392C` | `#A96749` |

There are two distinct palette application paths.

1. **User palette/layout changes** — `applyPaletteToLayers()` in `src/data/defaultLayers.js` maps by `layer.role`:

```js
case LAYER_ROLES.BACKGROUND:  fill = colors.background
case LAYER_ROLES.FOOTER_LINE: fill = colors.text
case LAYER_ROLES.DECORATIVE:  fill = colors.shape
case LAYER_ROLES.ILLUSTRATION: fill = colors.artwork; secondary = colors.shape; background = colors.background
case category/topic/heading/description/footer: color = colors.text
```

2. **AI plan palette application** — `paletteColor()` in `src/utils/aiDesignUtils.js` maps semantic color roles:

```js
const colors = {
  background: palette.background,
  primary: palette.artwork,
  secondary: palette.shape,
  accent: palette.artwork,
  text: palette.text,
}
```

`effectiveColorRole()` prefers an explicit `layer.colorRole` and falls back to a role-based legacy mapping. Static text is excluded from palette recoloring. The background layer is deliberately treated as palette-editable even though it is locked:

```js
function isPaletteEditable(layer) {
  if (layer?.role === LAYER_ROLES.BACKGROUND && layer?.type === 'background') return true
  return !isProtectedLayer(layer)
}
```

### 2.7 Asset references

**[Confirmed]**

- Image layers store `src` and `assetId`.
- Built-in assets use public SVG paths such as `/assets/space/planet.svg`.
- Uploaded assets use data URLs (`data:image/...`) generated by `FileReader`.
- `blob:` URLs are deliberately filtered out of AI context and application via `isUsableAsset()` / `assetsForApply` filtering.
- Saved custom templates replace data URLs with `template-asset:<key>` references and store the image bytes in IndexedDB.

### 2.8 Dynamic content roles

**[Confirmed]** `src/data/contentRoles.js` defines:

```js
const LEGACY_ROLE_MAP = {
  heading: 'title',
  title: 'title',
  description: 'description',
  category: 'category',
  topic: 'topic',
  subtitle: 'description',
}
```

`getContentRole(layer)`:

- Returns `null` for non-text layers.
- Uses explicit `layer.contentRole` when valid.
- Otherwise falls back to `contentRoleForRole(layer.role)`.
- Legacy story generation uses `updateAiText()` in `useLayerEditor.js`.
- AI design application uses `applyAiDesignPlan()` in `aiDesignUtils.js`.

### 2.9 AI-replaceable properties and protection

**[Confirmed]** From `src/utils/aiDesignUtils.js`:

```js
export function isProtectedLayer(layer) {
  return Boolean(layer?.locked || layer?.aiProtected || PROTECTED_ROLES.has(layer?.role))
}

export function isAiReplaceableLayer(layer) {
  return (
    layer?.aiReplaceable === true &&
    (layer.type === 'image' || layer.type === 'svg') &&
    !isProtectedLayer(layer)
  )
}
```

`PROTECTED_ROLES` is `{ 'brand', 'logo' }`. No built-in template uses those roles, but the guard exists.

AI can change, subject to automation settings:

- Document-level `topic`, `category`, `title`, `description`.
- Text of dynamic text layers.
- Template selection, which replaces the whole document.
- Illustration slot `type`, `src`, `assetId`, and stale SVG field cleanup.
- Palette-driven colors for color-role-eligible layers.
- Font family, weight, and title/description font size when typography automation is enabled.
- Document-level `illustration`, `assetId`, `assetSrc`, and `palette`.

AI cannot change, from the current response schema or apply logic:

- `x`, `y`, `width`, `height`, `rotation`.
- Layer creation/deletion/order.
- Visibility, lock, or protection flags.
- Arbitrary new colors.
- Shape paths or new artwork definitions.

### 2.10 How layers are rendered

**[Confirmed]** `StoryPoster.jsx`:

```jsx
<svg viewBox="0 0 1080 1920" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
  {layers.map((layer) => (
    <CanvasLayer key={layer.id} layer={layer} interactive={interactive} ... />
  ))}
</svg>

{interactive && (
  <SelectionOverlay layer={selectedLayer} scale={scale} ... />
)}
```

`CanvasLayer` returns `null` when `!layer.visible`. Locked layers still render; they simply do not receive interaction handlers and are `pointerEvents="none"` when interactive.

**[Confirmed]** Non-interactive rendering without handles is supported. The preview modal in `App.jsx` renders:

```jsx
<StoryPoster design={design} isGenerating={isGenerating} />
```

Because `interactive` is not passed, `SelectionOverlay` is not rendered.

### 2.11 Document updates and undo/redo

**[Confirmed]** `useDesignHistory.js` stores `past`, `present`, `future`. `updateDesign()` shallow-merges a patch object or function result into `present`, compares using `JSON.stringify`, and pushes the prior document into `past` unless the update is transient.

- `Ctrl/Cmd+Z` → undo.
- `Ctrl/Cmd+Shift+Z` or `Ctrl/Cmd+Y` → redo.
- `Ctrl/Cmd+D` → duplicate selected layer.
- Delete/Backspace → delete selected layer.
- Escape → cancel text edit and clear selection.
- Arrow keys → move selected layer by 1 unit, or 10 with Shift.

Drag/resize/rotate/text editing uses `beginGesture()`, `commitGesture()`, and `cancelGesture()` so a continuous gesture becomes one undo entry.

### 2.12 Representative actual poster document

**[Confirmed]** The following is the default document produced by `createDefaultDocument()` using `palette: 'sage'` and `layout: 'editorial'`. Generated layer IDs are fixed for default layers; IDs in template-instantiated documents are randomized.

```json
{
  "topic": "Nature",
  "category": "Environment",
  "title": "Did you know?",
  "description": "Trees absorb carbon dioxide and help regulate Earth's climate.",
  "palette": "sage",
  "layout": "editorial",
  "fontFamily": "Inter, sans-serif",
  "fontSize": 130,
  "fontWeight": 800,
  "alignment": "left",
  "illustration": "tree",
  "showIllustration": true,
  "assetId": null,
  "assetSrc": null,
  "illustrationSize": 100,
  "illustrationOpacity": 100,
  "layers": [
    {
      "id": "layer-background",
      "name": "Background",
      "type": "background",
      "x": 0,
      "y": 0,
      "width": 1080,
      "height": 1920,
      "rotation": 0,
      "opacity": 1,
      "visible": true,
      "locked": true,
      "role": "background",
      "colorRole": "background",
      "fill": "#F5F1E7"
    },
    {
      "id": "layer-decorative-shape",
      "name": "Background shape",
      "type": "shape",
      "x": 0,
      "y": 0,
      "width": 1080,
      "height": 980,
      "rotation": 0,
      "opacity": 0.22,
      "visible": true,
      "locked": false,
      "role": "decorative",
      "colorRole": "secondary",
      "shape": "path",
      "baseWidth": 1080,
      "baseHeight": 980,
      "d": "M0 0 H1080 V980 C860 1040 620 1020 420 940 C250 875 120 760 0 820 Z",
      "fill": "#8DA77D",
      "stroke": "transparent",
      "strokeWidth": 0
    },
    {
      "id": "layer-footer-line",
      "name": "Footer line",
      "type": "shape",
      "x": 100,
      "y": 1815,
      "width": 880,
      "height": 2,
      "rotation": 0,
      "opacity": 0.15,
      "visible": true,
      "locked": false,
      "role": "footer-line",
      "colorRole": "text",
      "shape": "rect",
      "fill": "#263B29",
      "stroke": "transparent",
      "strokeWidth": 0
    },
    {
      "id": "layer-footer-text",
      "name": "Footer text",
      "type": "text",
      "x": 100,
      "y": 1832,
      "width": 480,
      "height": 44,
      "rotation": 0,
      "opacity": 0.5,
      "visible": true,
      "locked": false,
      "role": "footer",
      "colorRole": "text",
      "contentRole": "static",
      "text": "STORYSTUDIO",
      "fontFamily": "Inter, sans-serif",
      "fontSize": 24,
      "fontWeight": 500,
      "color": "#263B29",
      "textAlign": "left",
      "lineHeight": 1.2,
      "letterSpacing": 4,
      "autoFit": false
    },
    {
      "id": "layer-category",
      "name": "Category",
      "type": "text",
      "x": 100,
      "y": 74,
      "width": 520,
      "height": 52,
      "rotation": 0,
      "opacity": 0.7,
      "visible": true,
      "locked": false,
      "role": "category",
      "colorRole": "text",
      "contentRole": "category",
      "text": "ENVIRONMENT",
      "fontFamily": "Inter, sans-serif",
      "fontSize": 28,
      "fontWeight": 600,
      "color": "#263B29",
      "textAlign": "left",
      "lineHeight": 1.2,
      "letterSpacing": 6,
      "textTransform": "uppercase",
      "autoFit": true
    },
    {
      "id": "layer-topic",
      "name": "Topic",
      "type": "text",
      "x": 560,
      "y": 74,
      "width": 420,
      "height": 52,
      "rotation": 0,
      "opacity": 0.55,
      "visible": true,
      "locked": false,
      "role": "topic",
      "colorRole": "text",
      "contentRole": "topic",
      "text": "NATURE",
      "fontFamily": "Inter, sans-serif",
      "fontSize": 24,
      "fontWeight": 500,
      "color": "#263B29",
      "textAlign": "right",
      "lineHeight": 1.2,
      "letterSpacing": 4,
      "textTransform": "uppercase",
      "autoFit": true
    },
    {
      "id": "layer-description",
      "name": "Description",
      "type": "text",
      "x": 100,
      "y": 650,
      "width": 860,
      "height": 540,
      "rotation": 0,
      "opacity": 0.85,
      "visible": true,
      "locked": false,
      "role": "description",
      "colorRole": "text",
      "contentRole": "description",
      "text": "Trees absorb carbon dioxide and help regulate Earth's climate.",
      "fontFamily": "Inter, sans-serif",
      "fontSize": 44,
      "fontWeight": 400,
      "color": "#263B29",
      "textAlign": "left",
      "lineHeight": 1.45,
      "letterSpacing": 0,
      "autoFit": true
    },
    {
      "id": "layer-heading",
      "name": "Heading",
      "type": "text",
      "x": 100,
      "y": 220,
      "width": 880,
      "height": 440,
      "rotation": 0,
      "opacity": 1,
      "visible": true,
      "locked": false,
      "role": "heading",
      "colorRole": "text",
      "contentRole": "title",
      "text": "Did you know?",
      "fontFamily": "Inter, sans-serif",
      "fontSize": 130,
      "fontWeight": 800,
      "color": "#263B29",
      "textAlign": "left",
      "lineHeight": 1.02,
      "letterSpacing": 0,
      "autoFit": true
    },
    {
      "id": "layer-template-illustration",
      "name": "Template illustration",
      "type": "svg",
      "x": 480,
      "y": 1270,
      "width": 500,
      "height": 500,
      "rotation": 0,
      "opacity": 1,
      "visible": true,
      "locked": false,
      "role": "illustration",
      "colorRole": "accent",
      "aiReplaceable": true,
      "artType": "tree",
      "fill": "#426B42",
      "secondary": "#8DA77D",
      "background": "#F5F1E7",
      "artScale": 1
    }
  ]
}
```

---

## 3. Template system

### 3.1 Built-in template structure

**[Confirmed]** `src/data/builtInTemplates.js` creates each template from `createDefaultDocument()` and adds metadata:

```js
return {
  id: preset.id,
  name: preset.name,
  category: preset.category,
  tags: preset.tags,
  style: preset.style,
  mood: preset.mood,
  aiEnabled: true,
  contentRoles: SUPPORTED_CONTENT_ROLES,
  isBuiltIn: true,
  schemaVersion: 1,
  document,
}
```

The illustration layer is explicitly marked:

```js
document.layers = document.layers.map((layer) =>
  layer.role === LAYER_ROLES.ILLUSTRATION
    ? { ...layer, aiReplaceable: true, colorRole: 'accent' }
    : layer,
)
```

### 3.2 All built-in templates and actual composition differences

**[Confirmed]** All six built-ins share the same nine-layer structure. They differ in:

- Metadata: `id`, `name`, `category`, `tags`, `style`, `mood`.
- Palette.
- `layout`: only `editorial` or `centered`.
- Base `artType` of the illustration layer.
- Resulting geometry and alignment from `createDefaultLayers()`:
  - `editorial`: path blob background, left-aligned text, illustration at `(480,1270)` size `500×500`, `artScale: 1`.
  - `centered`: ellipse background, centered text, illustration at `(280,1250)` size `520×520`, `artScale: 0.95`.

| ID | Name | Category | Tags | Style | Mood | Palette | Layout | Base illustration |
|---|---|---|---|---|---|---|---|---|
| `builtin-sage-editorial` | Sage Editorial | Nature | `nature`, `environment`, `editorial` | editorial | Calm and natural | sage | editorial | tree |
| `builtin-sage-centered` | Sage Centered | Minimal | `minimal`, `balanced`, `clean` | minimal | Calm and clean | sage | centered | tree |
| `builtin-mint-centered` | Mint Spotlight | Fresh | `fresh`, `wellness`, `modern` | playful | Fresh and optimistic | mint | centered | planet |
| `builtin-navy-editorial` | Night Sky | Space | `space`, `science`, `technology` | editorial | Confident and technical | navy | editorial | planet |
| `builtin-mono-centered` | Mono Grid | Technology | `technology`, `minimal`, `monochrome` | corporate | Neutral and modern | mono | centered | chip |
| `builtin-peach-editorial` | Peach Editorial | Lifestyle | `lifestyle`, `creative`, `warm` | bold-typography | Warm and friendly | peach | editorial | wave |

**[Confirmed]** Built-in templates provide only two layouts: `editorial` and `centered`, defined in `src/data/templates.js`:

```js
export const layouts = [
  { value: 'editorial', label: 'Editorial' },
  { value: 'centered', label: 'Centered' },
]
```

### 3.3 Custom template structure and storage

**[Confirmed]** Custom templates are saved by `src/utils/templateStorage.js`.

- Metadata is stored in `localStorage` under `storyforge.custom-templates.v1`.
- Image payloads are stored in IndexedDB database `storyforge-template-assets`, object store `assets`, key path `key`.
- `snapshotTemplateDocument()` removes transient editor keys such as `viewport`, `zoom`, `selection`, `editingId`, and `handles`.
- Data URLs in image layers are replaced with `template-asset:<hash>` references by `extractTemplateAssets()`.
- `hydrateTemplates()` restores real `src` values from IndexedDB before preview, AI context construction, or template application.
- Missing images hydrate to a small inline placeholder data URL.
- `pruneUnusedAssets()` deletes unreferenced IndexedDB entries after save/update/delete.

Custom template record shape:

```js
{
  id: 'template-<uuid-or-fallback>',
  name,
  category,
  tags,
  style,
  mood,
  aiEnabled,
  contentRoles,
  createdAt,
  updatedAt,
  schemaVersion: 1,
  document: { ... }
}
```

`normalizeTemplateMetadata()` in `src/data/aiDesignMetadata.js` defaults:

- `category` → `'Uncategorized'`
- `tags` → `[]`
- `style` → `'auto'`
- `mood` → `''`
- `aiEnabled` → `false`
- `contentRoles` → all supported roles when no array is supplied

**[Confirmed]** Saved custom templates are AI-opt-in. `SaveTemplateDialog.jsx` sends `contentRoles: aiEnabled ? contentRoles : []`, and `buildAiDesignContext()` filters candidates with `metadata.aiEnabled === true`.

### 3.4 Template application logic

Two application paths exist.

1. **Manual template application** — `TemplatesPanel.handleApply()` → `App.handleApplyTemplate()`:

```js
const nextDesign = instantiateTemplateDocument(document)
updateDesign(() => nextDesign)
editor.setSelectedId(null)
```

`instantiateTemplateDocumentWithIdMap()` clones and remaps all layer IDs so a template can be reused without ID collisions.

2. **AI template application** — `applyAiDesignPlan()`:

```js
if (options.selectTemplate) {
  const template = templates.find(
    (item) =>
      item?.id === safePlan.templateId &&
      item.aiEnabled !== false &&
      isValidDocument(item.document),
  )
  if (template) {
    const instantiated = instantiateTemplateDocumentWithIdMap(template.document)
    next = instantiated.document
    instantiated.idMap.forEach((value, key) => idMap.set(key, value))
    next.templateId = template.id
    ...
  }
}
```

The `idMap` is important because Gemini selects asset assignments by the **template’s original** layer IDs, while the applied document uses newly generated IDs. The apply step resolves:

```js
const resolvedLayerId = idMap.get(assignment.layerId) || assignment.layerId
```

### 3.5 How dynamic content is inserted

**[Confirmed]** `applyAiDesignPlan()` builds values from `plan.content`:

```js
const values = {
  topic: content.topic,
  category: content.category,
  title: content.title,
  description: content.description,
}
```

It then:

1. Writes those values to top-level document fields.
2. Maps dynamic text layers by `getContentRole(layer)`.
3. Replaces `layer.text` when the role matches and the value is a non-empty string.

Static text remains unchanged.

### 3.6 Fixed versus dynamically changeable template properties

| Property group | Fixed by template/AI architecture? | Dynamically changed today? |
|---|---|---|
| Template `id`, `name`, metadata, `schemaVersion` | Fixed | No. |
| Layer count, `type`, `role`, `contentRole`, lock/visibility/protection | Fixed | No AI changes. User can edit many layer properties. |
| Layer geometry (`x`, `y`, `width`, `height`, `rotation`) | Fixed per template/layout | User/Y; AI/N. Only two user layouts exist. |
| Text content | Template default | Yes, for `title`, `description`, `category`, `topic` roles. |
| Palette colors | Template default | Yes, by palette selection or user palette change. |
| Illustration artwork | Template default | Yes, by asset replacement into `aiReplaceable` slots. |
| Typography | Template default | Yes, if typography automation is enabled; otherwise preserved. |
| Asset IDs/source | Template default | Yes, via validated asset assignments. |

---

## 4. Asset and color system

### 4.1 All built-in assets and IDs

**[Confirmed]** `src/data/assetLibrary.js` defines twelve SVG assets:

| ID | Name | Type | Category | Tags | Source |
|---|---|---|---|---|---|
| `nature-leaf` | Leaf | svg | nature | leaf, plant, nature, green | `/assets/nature/leaf.svg` |
| `nature-mountain` | Mountain | svg | nature | mountain, landscape, nature, outdoors | `/assets/nature/mountain.svg` |
| `nature-tree` | Pine Tree | svg | nature | tree, forest, nature, pine | `/assets/nature/tree.svg` |
| `space-planet` | Planet | svg | space | planet, space, orbit, astronomy | `/assets/space/planet.svg` |
| `space-rocket` | Rocket | svg | space | rocket, space, launch, ship | `/assets/space/rocket.svg` |
| `tech-chip` | Chip | svg | technology | chip, technology, circuit, ai | `/assets/technology/chip.svg` |
| `tech-laptop` | Laptop | svg | technology | laptop, computer, technology, work | `/assets/technology/laptop.svg` |
| `shapes-circle` | Circle | svg | shapes | circle, shape, round, geometry | `/assets/shapes/circle.svg` |
| `shapes-triangle` | Triangle | svg | shapes | triangle, shape, geometry, sharp | `/assets/shapes/triangle.svg` |
| `shapes-arch` | Arch | svg | shapes | arch, shape, curve, geometry | `/assets/shapes/arch.svg` |
| `decor-star` | Star | svg | decorations | star, decoration, sparkle, accent | `/assets/decorations/star.svg` |
| `decor-sparkle` | Sparkle | svg | decorations | sparkle, decoration, shine, accent | `/assets/decorations/sparkle.svg` |

**[Confirmed]** There is no Earth-specific asset and no ocean/wave image asset in `assetLibrary`. The `wave` artwork exists only in the inline `PosterArtwork` component, not as a library SVG.

`public/assets/space/planet.svg` is a ringed planet:

```svg
<circle cx="128" cy="128" r="62" fill="#7C8CF8"/>
<ellipse cx="128" cy="128" rx="104" ry="34" ... transform="rotate(-20 128 128)"/>
```

### 4.2 Asset categories and tags

Categories: `all`, `nature`, `space`, `technology`, `shapes`, `decorations`. Uploaded assets use category `uploads`, and `AssetPanel` adds an `Uploads` filter option at runtime.

Tags are free-form strings. For uploads, initial tags are `['upload', file.name.toLowerCase()]`. Users can edit name, category, type, tags, and description for uploaded assets. That metadata is what Gemini sees; image bytes are never sent in the design payload.

### 4.3 Uploaded asset handling

**[Confirmed]** `AssetPanel.jsx`:

- Accepts SVG, PNG, JPG, and WebP.
- Enforces a 5 MB per-file limit.
- Reads files as data URLs using `FileReader.readAsDataURL`.
- Creates IDs like `upload-${Date.now()}-${index}-${file.name}`.
- Immediately calls `onAddAsset(asset)` after upload, placing the asset on the canvas.
- `App.jsx` stores uploads in `uploadedAssets`.

`buildAiDesignContext()` includes uploads in the locally retained `assets` array only when `src` is not a `blob:` URL. Only metadata (no `src`) is included in the prompt payload.

### 4.4 How assets are replaced and resized

**[Confirmed]** AI asset replacement in `applyAiDesignPlan()`:

```js
const appliedAsset = {
  ...clearStaleSvgProperties(layer),
  type: 'image',
  src: asset.src,
  assetId: asset.id,
  preserveAspectRatio: layer.preserveAspectRatio || 'xMidYMid meet',
}
```

This keeps the template slot’s `x`, `y`, `width`, `height`, `rotation`, `opacity`, `visible`, and lock/protection state. It removes stale SVG fields (`artType`, `artScale`, `secondary`, `background`) when switching an SVG illustration slot to an image layer.

Manual replacement exists in `PropertiesPanel.ImageProperties`: it reads a file and updates `src` and `name`; it does not change geometry.

Manual resizing:

- `useCanvasInteraction.js` supports corner/side handles.
- `aspectLocked` preserves ratio for corner drags.
- `PropertiesPanel.TransformSection` allows direct numeric `X`, `Y`, `Width`, `Height`, `Rotation`, and `Opacity` edits.

AI cannot request a new asset size or position.

### 4.5 Available color palettes

Listed in section 2.6. Palette IDs are `sage`, `mint`, `navy`, `mono`, `peach`.

`aiDesignMetadata.getPaletteMetadata()` adds semantic hints for Gemini:

| Palette | Mood | Tags |
|---|---|---|
| sage | Calm and natural | nature, calm, green, environment |
| mint | Fresh and clean | fresh, clean, wellness, green |
| navy | Confident and technical | space, night, corporate, blue |
| mono | Neutral and modern | minimal, monochrome, editorial |
| peach | Warm and friendly | warm, lifestyle, playful, creative |

### 4.6 How palette changes are applied

- User path: `useLayerEditor.changePalette()` → `defaultLayers.applyPaletteToLayers()` by layer role.
- AI path: `applyAiDesignPlan()` → `aiDesignUtils.applyPaletteToLayers()` by `colorRole`.
- Disabled palette automation with a template change calls `preservePalette()`, which reapplies the current palette to the new template, or copies colors by role if the palette key is unknown.
- Static text and protected layers are not recolored. The locked background layer is intentionally recolorable by palette.

### 4.7 Available fonts and typography controls

Fonts: Inter, Google Sans, Poppins, Georgia. Controls:

- Font family
- Font size (`min=8` in the UI)
- Font weight
- Text color
- Alignment
- Line height
- Letter spacing
- Content role
- Text content
- Lock toggle
- AI controls: `aiReplaceable` for image/svg, `colorRole`, `aiProtected`

`autoFit` exists in the data model and fitting logic but is not exposed as a checkbox in `PropertiesPanel`.

### 4.8 Whether new colors can be generated dynamically

**[Confirmed] No.** The AI planner can only choose one of the five supplied palette IDs. The response schema has no color fields. `sanitizePaletteColors()` accepts only `#rrggbb` values, but it is used to sanitize the *input palette metadata* sent to Gemini, not to accept generated colors from the plan. Users can set arbitrary colors manually through the color picker; AI cannot generate or apply new colors.

---

## 5. Current AI design pipeline

### 5.1 End-to-end flow

```text
User types prompt in AIDesignPanel
  ↓ handleGenerate()
  ↓ buildAiDesignContext()
      - saved + built-in AI-enabled templates
      - hydrated template documents
      - metadata-only assets
      - palettes + hints
      - current document layer slots
      - previous decisions (for variation)
      - allowed fonts
  ↓ payload = { prompt, style, ...metadata, settings, previous }
  ↓ requestDesignPlan(payload, AbortSignal, onStage)
  ↓ POST /api/design                         (Vite proxy to localhost:5000)
  ↓ backend/server.js → generateDesignPlan()
  ↓ sanitizeDesignRequest()
  ↓ prompt assembled from rules + JSON metadata
  ↓ GoogleGenAI.models.generateContent()      (JSON responseSchema)
  ↓ JSON.parse + raw plan dev logging
  ↓ validateDesignPlan()
  ↓ validated plan returned to frontend
  ↓ App.handleApplyAiDesign()
  ↓ applyAiDesignPlan()
  ↓ updateDesign(() => result.design)         (one undo entry)
  ↓ StoryPoster renders new document
```

There is also a separate legacy story-content pipeline:

```text
TopicPanel → App.handleGenerate() → POST /api/generate
  → generateStoryContent(topic) → validate story JSON
  → useLayerEditor.updateAiText() → dynamic text layers updated
```

### 5.2 Frontend request handler

**[Confirmed]** `src/components/AIDesignPanel.jsx`, `handleGenerate()`:

- Rejects empty prompts and concurrent requests.
- Increments `requestRef`.
- Aborts any prior in-flight `AbortController`.
- Builds context via `buildAiDesignContext()`.
- Overwrites context settings with the checkbox state from the panel:

```js
const payload = {
  prompt: cleanPrompt,
  style,
  ...context.metadata,
  // The checkbox values come from this panel, not from context defaults.
  settings,
  previous: variation && previous ? previous : context.metadata.previous,
}
```

- Calls `requestDesignPlan(payload, controller.signal, setStage)`.
- Uses `isCurrent(requestId, controller)` to ignore stale or canceled responses.
- Calls `onApply()` with the validated plan plus local template/asset objects.
- Shows a decision summary and warnings.

`handleCancel()` increments `requestRef`, aborts the controller, and clears UI busy state.

### 5.3 Actual request payload structure

**[Confirmed]** Representative payload, abbreviated where arrays repeat:

```json
{
  "prompt": "Create a World Ozone Day poster. Color: mint green. Image: Earth. Large heading. Large image.",
  "style": "auto",
  "templates": [
    {
      "id": "builtin-sage-editorial",
      "name": "Sage Editorial",
      "category": "Nature",
      "tags": ["nature", "environment", "editorial"],
      "style": "editorial",
      "mood": "Calm and natural",
      "aiEnabled": true,
      "contentRoles": ["title", "description", "category", "topic"],
      "hasDocument": true,
      "layerSlots": [
        {
          "id": "layer-template-illustration",
          "name": "Template illustration",
          "type": "svg",
          "role": "illustration",
          "contentRole": "",
          "colorRole": "accent",
          "aiReplaceable": true
        }
      ]
    }
  ],
  "assets": [
    {
      "id": "space-planet",
      "name": "Planet",
      "category": "space",
      "type": "svg",
      "tags": ["planet", "space", "orbit", "astronomy"],
      "description": ""
    }
  ],
  "palettes": [
    {
      "id": "mint",
      "label": "Mint green",
      "mood": "Fresh and clean",
      "tags": ["fresh", "clean", "wellness", "green"],
      "colors": {
        "background": "#D9F8ED",
        "primary": "#4B9C70",
        "secondary": "#9EDCC6",
        "accent": "#4B9C70",
        "text": "#246B50"
      }
    }
  ],
  "document": {
    "paletteId": "sage",
    "layout": "editorial",
    "layerSlots": []
  },
  "previous": {
    "templateId": null,
    "paletteId": null,
    "assetIds": []
  },
  "settings": {
    "generateContent": true,
    "selectTemplate": true,
    "selectAssets": true,
    "selectPalette": true,
    "customizeTypography": false
  },
  "allowedFontFamilies": [
    "Inter, sans-serif",
    "Google Sans, Inter, sans-serif",
    "Poppins, sans-serif",
    "Georgia, serif"
  ]
}
```

**[Confirmed]** Asset `src` is not included in the payload. Image bytes are never sent to Gemini.

### 5.4 Backend API routes

**[Confirmed]** `backend/server.js`:

#### `POST /api/generate`

- Accepts `{ topic }`.
- Trims and collapses whitespace.
- Rejects missing topic with `400`.
- Rejects topics longer than 120 characters with `400`.
- Calls `generateStoryContent(topic)`.
- Maps thrown `error.status` to the HTTP status when it is an integer in `400..599`; otherwise `502`.

#### `POST /api/design`

- Logs a truncated request summary in development.
- Calls `generateDesignPlan(req.body || {})`.
- Logs the returned plan summary in development.
- Uses the same status-mapping rule; otherwise `502`.

#### Error middleware

```js
app.use((error, req, res, _next) => {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'Invalid JSON body.' })
  }
  console.error('Server error:', error.message)
  return res.status(error.status || 500).json({ error: 'Internal server error.' })
})
```

### 5.5 Gemini model configuration, excluding secrets

**[Confirmed]** `backend/services/gemini.js`:

```js
const apiKey = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
console.log("Gemini model:", model);
const genAI = apiKey ? new GoogleGenAI({ apiKey }) : null;
```

No key value is reproduced here. **[Historical]** A previous live run logged `gemini-3.5-flash-lite`, showing that the deployed/runtime model can differ from the source default through environment configuration.

`generateContent` is called with:

```js
config: {
  responseMimeType: "application/json",
  responseSchema: designPlanSchema,
}
```

No timeout, abort signal, temperature, top-p, safety setting, or system instruction is configured.

### 5.6 Current effective Gemini prompt

**[Confirmed]** There is no separate system prompt. `generateDesignPlan()` assembles a single instruction string and passes it as `contents`.

```js
const prompt = [
  "Create a design automation plan for an editable Instagram Story poster.",
  `Topic or user prompt: "${context.prompt}"`,
  `Design style preference: ${context.style}`,
  "",
  "Follow these rules exactly:",
  "- Return only one JSON object matching the response schema.",
  "- templateId must be null or exactly one id from Available templates. Use category, tags, style, mood and contentRoles to judge relevance.",
  "- paletteId must be null or exactly one id from Available palettes. Use the supplied colors, mood and tags to judge suitability and text readability.",
  "- Every assetAssignments entry must use a layerId whose aiReplaceable flag is true and an assetId from Available assets.",
  "- Choose assets by name, category, type, tags and description. Do not assign decorative or protected layers.",
  "- Keep the template composition and dynamic content roles in mind; prefer choices that leave title and description readable.",
  "- Never invent ids, coordinates, markup, executable code, URLs, file paths or image data.",
  "- If an automation setting is disabled, return null or an empty array for that field.",
  "- When Previous combination to avoid is supplied, prefer a different equally relevant template, palette or asset. Keep it only if it is clearly the best match; do not force random changes.",
  "- reasoningSummary must be one short sentence explaining the choices.",
  "",
  `Automation settings: ${JSON.stringify(context.settings)}`,
  `Available templates (AI-enabled only): ${JSON.stringify(context.templates)}`,
  `Available assets (metadata only): ${JSON.stringify(context.assets)}`,
  `Available palettes: ${JSON.stringify(context.palettes)}`,
  `Current document: ${JSON.stringify(context.document)}`,
  `Previous combination to avoid on a variation: ${JSON.stringify(context.previous)}`,
  `Allowed font families: ${JSON.stringify(context.allowedFontFamilies)}`,
].join("\n");
```

The legacy story prompt in `generateStoryContent()` is similarly assembled as `contents` with rules for category, title, description, no speculation/hashtags/emoji/markdown, and a single JSON object.

### 5.7 AI response schemas

#### Design plan schema

**[Confirmed]** `designPlanSchema` in `backend/services/gemini.js`:

```js
{
  type: Type.OBJECT,
  properties: {
    content: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        topic: { type: Type.STRING },
        category: { type: Type.STRING },
        title: { type: Type.STRING },
        description: { type: Type.STRING },
      },
      required: ["topic", "category", "title", "description"],
    },
    templateId: { type: Type.STRING, nullable: true },
    paletteId: { type: Type.STRING, nullable: true },
    assetAssignments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          layerId: { type: Type.STRING },
          assetId: { type: Type.STRING },
        },
        required: ["layerId", "assetId"],
      },
    },
    typography: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        fontFamily: { type: Type.STRING, nullable: true },
        titleFontSize: { type: Type.INTEGER, nullable: true },
        descriptionFontSize: { type: Type.INTEGER, nullable: true },
        fontWeight: { type: Type.INTEGER, nullable: true },
      },
    },
    reasoningSummary: { type: Type.STRING },
  },
  required: [
    "content", "templateId", "paletteId", "assetAssignments",
    "typography", "reasoningSummary"
  ],
}
```

There are **no** fields for geometry, layer creation, z-order, rotation, opacity, visibility, color hex values, custom fonts outside the allowed list, or new asset data.

#### Story schema

**[Confirmed]** `storySchema`:

```js
{
  type: Type.OBJECT,
  properties: {
    topic: { type: Type.STRING },
    category: { type: Type.STRING },
    title: { type: Type.STRING },
    description: { type: Type.STRING },
  },
  required: ["topic", "category", "title", "description"],
}
```

### 5.8 Validation logic

**[Confirmed]** Key functions in `backend/services/gemini.js`:

| Function | Validation |
|---|---|
| `cleanText(value, max)` | Strips control characters, `<`/`>`, backticks; collapses whitespace; truncates. |
| `sanitizeSettings(raw)` | All booleans default true except `customizeTypography`, which defaults false. |
| `sanitizeSlots(raw, max=12)` | Keeps only string IDs and maps `colorRole` to allowed color roles; caps at 12. |
| `sanitizeDesignRequest(raw)` | Caps templates at 12, assets at 40, palettes at 12, previous asset IDs at 8, fonts at 8; filters templates to `aiEnabled === true`. |
| `validateContent(raw, prompt)` | Requires category/title/description; title max 10 words; description max 45 words; **sets `topic` to the user prompt**, not to Gemini’s returned topic. |
| `validateTypography(raw, allowedFontFamilies)` | Font must be in allowed list; title size clamped `48..180`; description size clamped `24..80`; weight clamped `400..800`. |
| `validateDesignPlan(data, context)` | Allows only supplied template/palette/asset IDs; asset layer IDs must be `aiReplaceable`; max 8 assignments; no duplicate target layers; gates every field by automation settings. |

Important snippet:

```js
function validateContent(raw, prompt) {
  if (!raw || typeof raw !== "object") return null;
  const category = cleanText(raw.category, 60);
  const title = trimWords(cleanText(raw.title, 120), 10);
  const description = trimWords(cleanText(raw.description, 400), 45);
  if (!category || !title || !description) return null;
  return { topic: prompt, category, title, description };
}
```

This is the direct cause of full prompt text appearing in the `topic` content role.

### 5.9 Template selection logic

**[Confirmed]**

- Frontend `buildAiDesignContext()` combines saved templates first, then built-ins, filters `aiEnabled === true`, and requires a non-empty `document.layers` array.
- It caps candidates at `MAX_TEMPLATES = 8`.
- It hydrates saved-template images before building metadata.
- `templateLayerSlots()` sorts AI-replaceable slots first so they survive the 12-slot cap.
- Backend filters again for `aiEnabled === true` and `hasDocument !== false`.
- Prompt tells Gemini to judge category, tags, style, mood, and content roles.
- `validateDesignPlan()` accepts `templateId` only if it is in the supplied allowed set **and** `selectTemplate` is enabled.

### 5.10 Asset selection logic

**[Confirmed]**

- Frontend context uses `[...uploadedAssets, ...assetLibrary]`, filters valid `id`/`src`, rejects `blob:` URLs, caps at `MAX_ASSETS = 24`.
- Only metadata is sent to Gemini; no image data or `src`.
- Backend sanitizes assets up to 40 and builds allowed asset IDs.
- Allowed asset layer IDs are collected from template slots and current document slots where `aiReplaceable === true`.
- Prompt asks Gemini to choose by name/category/type/tags/description and avoid decorative/protected layers.
- Validator accepts at most eight assignments, skips invalid IDs, invalid layer IDs, and duplicate layer targets.
- Apply step resolves template slot IDs through the instantiation `idMap`.
- Apply step skips assets with unavailable `src`, non-replaceable layers, or layers missing from the final document, and emits warnings.

### 5.11 Palette selection logic

**[Confirmed]**

- Frontend sends all five palettes with semantic mood/tags from `getPaletteMetadata()`.
- Prompt asks Gemini to use supplied colors, mood, tags, and text readability.
- Validator accepts `paletteId` only from the supplied set and only when `selectPalette` is enabled.
- Apply step maps palette values via `colorRole` and skips static/protected layers.
- Background remains recolorable even though locked.

### 5.12 Typography customization logic

**[Confirmed]**

- Automation setting `customizeTypography` defaults to `false`.
- When enabled, Gemini may return `fontFamily`, `titleFontSize`, `descriptionFontSize`, and `fontWeight`.
- Backend clamps values as described above.
- Frontend validates again with `ALLOWED_FONT_FAMILIES` and supported weights.
- Apply step patches only dynamic text layers:
  - `fontFamily` and `fontWeight` apply to all dynamic text layers.
  - `titleFontSize` applies only to `contentRole === 'title'`.
  - `descriptionFontSize` applies only to `contentRole === 'description'`.
- There is no AI control over line height, letter spacing, alignment, text transform, autoFit, or per-layer custom sizes.

### 5.13 Final design plan application

**[Confirmed]** `applyAiDesignPlan()` in `src/utils/aiDesignUtils.js` performs this order:

1. Merge settings with defaults.
2. Deep clone current design.
3. If template automation is on, instantiate the selected template and build an ID map.
4. If a template replaced the document, preserve disabled automation aspects:
   - `preserveIllustration()` when asset selection is off.
   - `preservePalette()` when palette selection is off.
   - `preserveTypography()` when typography customization is off.
5. If content generation is on, insert document-level and dynamic-layer content.
6. If asset selection is on, replace valid `aiReplaceable` slots and collect `assetsToAdd`.
7. If palette selection is on, apply palette colors.
8. If typography customization is on, patch typography.
9. Check dynamic text fit with `measureTextFit()` and overlap with asset slots using `overlapRatio() > 0.15`; emit warnings.
10. Return:

```js
{
  design: next,
  assetsToAdd: [...usedAssets.values()],
  warnings: [...new Set(warnings)],
  summary,
}
```

`App.handleApplyAiDesign()` adds any new uploaded assets, calls `updateDesign(() => result.design)` once, clears selection, and returns `result`.

### 5.14 Fallback behavior

**[Confirmed]**

| Failure or gap | Behavior |
|---|---|
| Missing prompt | Backend returns `400`. |
| Missing API key | `generateStoryContent`/`generateDesignPlan` throw status `500`. |
| Gemini empty response | `fail()` with `502`, retried for design plan if temporary. |
| Invalid JSON from Gemini | Exception caught/retried for design plan; story route returns `502`. |
| Invalid template/palette/asset ID | Validator drops it; apply step keeps current property and warns. |
| No AI-replaceable slot | Current illustration kept; warning emitted. |
| Asset unavailable locally | Assignment skipped; warning emitted. |
| Template has no matching illustration slot | Existing illustration descriptor is kept aside; warning emitted. |
| Typography automation enabled but no usable typography | Current typography kept; warning emitted. |
| Text may not fit | Warning only; document is still applied. |
| Text overlaps asset slot by more than 15% | Warning only; document is still applied. |
| Saved template image missing from IndexedDB | Placeholder image data URL used in hydration. |
| `design.layers` empty in renderer | `StoryPoster` falls back to `createDefaultLayers(design)`. |
| Frontend request failure | Error displayed; no design mutation. |
| Cancel clicked | Fetch aborted; stale result ignored via `isCurrent`. Backend generation may still finish server-side. |

---

## 6. Prompt understanding limitations

Example prompt from the audit request:

```text
Create a World Ozone Day poster.
Color: mint green.
Image: Earth.
Large heading.
Large image.
```

### 6.1 Is the prompt separated into topic and design instructions?

**[Confirmed] No.** The entire trimmed prompt is passed as one string:

```js
prompt: cleanPrompt
```

Backend embeds it in one instruction line:

```js
`Topic or user prompt: "${context.prompt}"`
```

There is no deterministic parser for `Color:`, `Image:`, `Large heading`, or similar constraints. Gemini is asked to infer template, palette, asset, and typography from that single string plus supplied metadata.

### 6.2 Are explicit user design requirements prioritized?

**[Confirmed] Not deterministically.** The prompt rules do not include a clause such as “explicit user constraints override metadata/template defaults.” Gemini may follow them semantically, but selection is constrained to:

- Supplied template IDs.
- Supplied palette IDs.
- Supplied asset IDs.
- Supplied font names.
- Supplied automation settings.

The design instructions are advisory natural-language input to the model, not validated constraints.

### 6.3 Why might the complete prompt appear inside a poster text layer?

**[Confirmed]** `validateContent()` deliberately sets:

```js
return { topic: prompt, category, title, description };
```

`applyAiDesignPlan()` then writes `content.topic` to:

1. `next.topic` at document level.
2. Every dynamic text layer where `getContentRole(layer) === 'topic'`.

The default document includes a `Topic` text layer with `contentRole: 'topic'`. Therefore a multi-line prompt such as the example can be copied into that layer. Because the layer has `autoFit: true`, `fittedFontSize()` may shrink it drastically to fit, but the raw full prompt is still the text value.

This is a data-flow issue, not necessarily a Gemini mistake: the backend intentionally replaces Gemini’s `content.topic` with the user prompt.

### 6.4 Why might a ringed planet be selected instead of Earth?

**[Confirmed]** Three facts combine:

1. `assetLibrary` has `space-planet` named `Planet`, tagged `planet`, `space`, `orbit`, `astronomy`; there is no Earth asset.
2. `PosterArtwork`’s `planet` case renders a ringed planet.
3. `public/assets/space/planet.svg` is also a ringed planet.

Gemini is told to choose only from supplied asset IDs. If the prompt says `Image: Earth`, the closest available semantic match is likely `space-planet`, and built-in templates such as `Mint Spotlight` and `Night Sky` start with the ringed `planet` artwork. There is no image generation, web asset lookup, or Earth-specific vector in the system.

### 6.5 Can heading size be controlled by the AI?

**[Confirmed] Only partially and only when typography automation is enabled.**

- `customizeTypography` defaults to `false`.
- If enabled, Gemini may return `titleFontSize`.
- Backend clamps it to `48..180`.
- Frontend applies it to dynamic text layers with `contentRole === 'title'`.
- The prompt phrase `Large heading` has no explicit parser; Gemini must infer a number.
- `autoFit` may reduce the rendered size further if the text does not fit the box.

If typography automation is disabled, `Large heading` has no effect on font size.

### 6.6 Can illustration size be controlled by the AI?

**[Confirmed] No.** The response schema has no width/height/scale field. `applyAiDesignPlan()` never modifies illustration geometry or `artScale`. Asset replacement keeps the template slot’s box and `preserveAspectRatio`. `Large image` therefore cannot be applied as a size instruction except indirectly if Gemini selects a different template whose illustration slot happens to be larger.

### 6.7 Can the AI change layer positions?

**[Confirmed] No.** There are no coordinates in the response schema, the prompt explicitly forbids invented coordinates, and the apply logic never patches `x`, `y`, `width`, `height`, or `rotation`. Template selection changes the whole composition because each template has fixed geometry; that is not per-layer spatial control.

### 6.8 Do disabled automation settings prevent explicit prompt requirements from being applied?

**[Confirmed] Yes.**

| Disabled setting | Effect on explicit prompt requirement |
|---|---|
| `generateContent` | Text remains unchanged; prompt-generated copy is not inserted. |
| `selectTemplate` | Template and its layout remain unchanged. |
| `selectAssets` | Illustration/assets remain unchanged; even `Image: Earth` is ignored. |
| `selectPalette` | Palette remains unchanged; even `Color: mint green` is ignored. |
| `customizeTypography` | Typography remains unchanged; even `Large heading` is ignored. |

Backend enforces this in `validateDesignPlan()` by returning `null` or `[]` for disabled fields, the prompt instructs Gemini to do the same, and `applyAiDesignPlan()` guards every operation with the same settings. UI text states: “Disabled settings keep the current text, template, assets, palette or typography.”

---

## 7. Rendering and layout capabilities

### 7.1 Capability matrix

| Capability | Status | Evidence / limits |
|---|---|---|
| Programmatic layer creation | **Supported** | `baseLayer()`, `createTextLayer()`, `createImageLayer()`, `createShapeLayer()`, `useLayerEditor.addLayer()`. |
| Programmatic layer resizing | **Supported in editor/data layer** | `updateLayer()` patches width/height; `useCanvasInteraction` resize gestures; `applyLayoutToLayers()` patches geometry. AI does not use it. |
| Programmatic layer positioning | **Supported in editor/data layer** | `moveLayer()`, `updateLayer()`, `applyLayoutToLayers()`. AI does not use it. |
| Arbitrary validated font sizes | **Partially supported** | UI accepts finite values `>= 8`; AI clamps title `48..180`, description `24..80`. No global schema validation. |
| Text measurement | **Heuristic only** | `measureTextFit()` estimates width as `fontSize * 0.54` per character. No canvas `measureText`, DOM measurement, or font-metric loading. |
| Automatic text wrapping | **Supported** | CSS `white-space: pre-wrap`, `overflow-wrap: break-word`, `word-break: break-word` in `TextLayer`; `wrapLines()` exists for estimates. |
| Text overflow detection | **Heuristic warning only** | `measureTextFit().fits` drives a warning in `applyAiDesignPlan()`. No post-render DOM overflow check. |
| Element collision detection | **Very limited** | Only dynamic text vs AI-replaceable asset slots, using `overlapRatio() > 0.15`, warning-only. No text/text, shape/text, or boundary collision engine. |
| Canvas boundary validation | **Not implemented** | Layers can be positioned or resized outside `0..1080` / `0..1920`. |
| Aspect ratio preservation | **Supported for images/UI** | `preserveAspectRatio`, `aspectLocked`, corner-resize ratio logic. AI replacement preserves slot dimensions. |
| Programmatic color generation | **Not implemented** | Fixed palettes and manual color picker only. |
| Render poster to image for AI visual analysis | **Not implemented** | No raster export, `html2canvas`, canvas capture, or screenshot pipeline. Only live SVG/DOM preview. |
| Render without editor selection handles | **Supported** | `StoryPoster` renders `SelectionOverlay` only when `interactive` is true. Preview modal passes no `interactive`. |

### 7.2 Existing functionality reusable for an intelligent layout engine

**[Confirmed]** Strong reuse candidates:

1. **Document/layer plain-object model** — easy to validate, clone, diff, and serialize.
2. **`baseLayer()` / `create*Layer()` factories** — consistent default geometry and visibility/lock fields.
3. **`instantiateTemplateDocumentWithIdMap()`** — safe template cloning plus stable ID translation for AI assignments.
4. **`templateLayerSlots()` / `sanitizeSlots()`** — existing semantic slot metadata for title, description, category, topic, color role, and AI replaceability.
5. **`useDesignHistory.updateDesign()`** — already gives one atomic undo step for one AI apply.
6. **`applyPaletteToLayers()`** — semantic color role mapping can be extended to generated palettes.
7. **`measureTextFit()` and `overlapRatio()`** — useful starting points, but should be replaced or augmented with real measurement and general collision checks.
8. **`StoryPoster` / `CanvasLayer`** — deterministic renderer for validating candidate layouts before commit.
9. **`clientToDocument()` / rotation helpers** — coordinate-space utilities for constrained geometry.
10. **Template hydration** — allows custom templates with uploaded images to participate in previews and AI context.

### 7.3 Gaps that block adaptive composition today

- No geometry fields in the planner response schema.
- No layout candidate generation or scoring.
- No real typography metrics.
- No general collision/bounds solver.
- No rasterization for visual critique.
- Only two fixed layouts.
- No way to express “large heading” or “large image” as validated numeric constraints.
- No per-layer z-order plan.
- No deterministic constraint precedence between user prompt and template defaults.

---

## 8. Backend stability

### 8.1 Server startup and shutdown behavior

**[Confirmed]** Startup code in `backend/server.js`:

```js
const port = Number(process.env.PORT) || 5000
const server = app.listen(port)

server.on('listening', () => {
  console.log(`StoryStudio backend running on http://localhost:${port}`)
})

server.on('error', (error) => {
  if (error?.code === 'EADDRINUSE') {
    console.error(
      `StoryStudio backend cannot start: port ${port} is already in use. ` +
        `Stop the process listening on port ${port} and try again.`,
    )
  } else {
    console.error('StoryStudio backend server error:', error?.message || error)
  }
  process.exitCode = 1
})
```

- Port defaults to `5000`; `PORT` can override it.
- Success is logged on `listening`.
- `EADDRINUSE` produces a clear, actionable error and sets exit code `1`.
- **[Historical]** A second-server conflict test observed exit code `1`.
- Shutdown is not graceful: there are no `SIGINT`/`SIGTERM` handlers and no `server.close()` path. Node’s default process termination applies.

### 8.2 Port handling

**[Confirmed]** `app.listen(port)` binds all interfaces by default because no host argument is supplied. The Vite proxy targets `http://localhost:5000`. If `PORT` is changed in the backend, `vite.config.js` must be updated or requests will fail.

### 8.3 API error handling

**[Confirmed]**

- Route-level `try/catch` handles Gemini failures.
- Error status preservation is limited to integer statuses in `400..599`; everything else becomes `502`.
- Malformed JSON is converted to `400` by Express error middleware.
- Non-Gemini server errors return `500` with a generic message.
- Development-only logs include truncated prompt text and plan summaries. Production suppresses them via `NODE_ENV`.

No request IDs, structured logging, authentication, rate limiting, or request-size-specific error differentiation beyond invalid JSON exists.

### 8.4 Gemini request timeout handling

**[Confirmed] No timeout is configured.** Neither `generateDesignPlan()` nor `generateStoryContent()` passes an `AbortSignal` or timeout to `@google/genai`. A hung SDK/network request can leave the HTTP request pending until the SDK or transport fails.

### 8.5 Retry logic

**[Confirmed]** `generateDesignPlan()` retries up to three attempts:

```js
for (let attempt = 0; attempt < 3; attempt += 1) {
  ...
  if (!isTemporaryError(error) || attempt === 2) break;
  await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
}
```

`isTemporaryError()` treats statuses `408`, `429`, `500`, `502`, `503`, `504` and messages matching rate limit/unavailable/overloaded/timeout/temporary as retryable.

**[Confirmed]** `generateStoryContent()` has no retry logic.

### 8.6 Cancellation behavior

**[Confirmed]** Frontend cancellation is implemented:

- `AIDesignPanel` owns an `AbortController`.
- `requestDesignPlan()` passes `controller.signal` to `fetch`.
- `isCurrent()` prevents stale responses from mutating UI or document state.
- Unmount aborts in-flight requests.

**[Confirmed]** Backend cancellation is not implemented:

- No abort signal is passed to Gemini.
- The server is not notified when the client disconnects.
- A canceled browser request may still consume a Gemini generation server-side.

### 8.7 Does the backend remain running after requests?

**[Confirmed]** Request handlers catch errors and return JSON responses; there is no `process.exit()` in any request path. The server therefore remains running after valid requests, validation errors, Gemini errors, and malformed JSON.

**[Historical]** Earlier live verification covered direct/proxied `/api/generate` and `/api/design`, invalid payload `400`, all-automation-disabled preservation, selective preservation, failed-asset warnings, typography enablement, and backend survival after requests.

### 8.8 Remaining stability concerns

1. **No request timeout** — a stuck Gemini call can hold the connection indefinitely.
2. **No backend-side cancellation** — client abort does not stop Gemini work.
3. **No graceful shutdown** — in-flight requests are not drained.
4. **Singleton SDK initialization at import time** — configuration errors are discovered at startup, not per request.
5. **No health/readiness endpoint** — orchestration and debugging are limited.
6. **No auth/rate limiting** — public local API can be driven repeatedly.
7. **Prompt injection surface** — user text is inserted into the instruction string; validation limits damage to supplied IDs, but model behavior can still be steered.
8. **`process.exitCode = 1` on listen error** — correct for current simple process, but other open handles could delay actual exit in a more complex server.
9. **Model name not validated** — a bad `GEMINI_MODEL` value fails later at request time.
10. **No tests in repository** — build and lint can pass while behavioral regressions remain.

---

## 9. Architecture assessment

### 9.1 Current architectural strengths

1. **Clear separation between planning and application.** Gemini returns a constrained plan; `applyAiDesignPlan()` performs all document mutation locally.
2. **Validated ID allowlists.** Gemini cannot invent template, palette, asset, or layer IDs that will be applied.
3. **Single atomic undo entry for AI apply.** `App.handleApplyAiDesign()` calls `updateDesign()` once.
4. **Preservation logic for disabled automation.** Template replacement does not silently discard disabled content aspects.
5. **No image data sent to Gemini.** Only asset metadata crosses the network.
6. **AI replaceability is explicit.** `aiReplaceable`, `aiProtected`, `locked`, and `PROTECTED_ROLES` give fine-grained control.
7. **Plain serializable document model.** Suitable for validation, diffing, and future layout-solving.
8. **Template asset lifecycle is reasonably complete.** Snapshot, extract, hydrate, prune, duplicate, update, and delete are implemented.
9. **Deterministic renderer.** `StoryPoster` maps document layers to SVG without hidden layout state.
10. **Useful safety warnings.** Text-fit and text/asset-overlap warnings are emitted after plan application.

### 9.2 Technical debt

1. **Two palette application systems.** `defaultLayers.applyPaletteToLayers()` maps by `layer.role`; `aiDesignUtils.applyPaletteToLayers()` maps by `colorRole`. Their behavior can diverge.
2. **Two content insertion systems.** `updateAiText()` legacy story path and `applyAiDesignPlan()` AI design path duplicate role-based text insertion logic.
3. **Two API URL styles.** `/api/design` uses the Vite proxy; `/api/generate` hardcodes `http://localhost:5000`.
4. **Document-level legacy fields.** `showIllustration`, `illustrationSize`, `illustrationOpacity`, `fontSize`, `fontWeight`, `alignment`, and `illustration` are partially redundant with layer properties and not all consumed by rendering.
5. **Heuristic text fitting.** Character-width estimation is not reliable across the four allowed font families.
6. **Warning-only validation.** Overlap and overflow warnings do not block or repair layouts.
7. **No schema/type system.** Shape, roles, and fields are stringly typed and validated ad hoc.
8. **Custom template AI is opt-in and sparse.** Saved templates are excluded unless the user enables AI metadata; geometry is still fixed.
9. **No test suite.** Critical behaviors depend on manual verification.
10. **README is mostly Vite boilerplate** and does not document the runtime topology.

### 9.3 Hardcoded design limitations

- Canvas is fixed at **1080 × 1920**.
- Only two layouts: `editorial`, `centered`.
- Only five palettes.
- Only four allowed fonts.
- Only twelve built-in assets.
- Inline artwork scale divisor is hardcoded at `560`:

```js
const scale = ((Math.min(layer.width, layer.height) / 560) * (layer.artScale || 1))
```

- Default layer positions/sizes are hardcoded in `createDefaultLayers()`.
- AI title/description font-size ranges are hardcoded (`48..180`, `24..80`).
- Asset assignments capped at eight; templates capped at eight in context; slots capped at twelve.
- No Earth/ocean/wave library asset despite prompts that may request them.

### 9.4 Duplicate or conflicting state

| Duplicate/conflict | Details |
|---|---|
| Document geometry vs document-level illustration fields | `illustrationSize`, `illustrationOpacity`, `showIllustration`, `illustration` are not used by `CanvasLayer`. |
| Root typography vs text-layer typography | `defaultDesign.fontFamily`, `fontSize`, `fontWeight`, `alignment` coexist with per-layer typography. |
| Role-based vs colorRole-based palette mapping | Can produce different colors if a layer’s `colorRole` disagrees with its `role`. |
| Prompt topic vs Gemini topic | Backend always overwrites `content.topic` with the raw user prompt. |
| Template original IDs vs instantiated IDs | Necessary, but any future geometry planner must preserve the `idMap` contract. |
| Uploaded assets in App state vs template assets in IndexedDB | Similar asset objects exist in two persistence domains. |
| Frontend settings vs backend settings | Frontend panel overrides context settings; backend sanitizes again; apply merges defaults a third time. Defensive, but duplicated. |

### 9.5 Rendering limitations

- SVG text uses `foreignObject`, which complicates raster export.
- No true font loading or font-metric measurement.
- No collision avoidance.
- No boundary clamping.
- No z-index field; order depends on array mutation.
- No layer grouping.
- No masks, gradients, blur, or advanced compositing.
- No export pipeline for PNG/JPEG/PDF.
- Selection overlay is editor-only, which is good for preview but means no visual critique screenshot path exists.

### 9.6 AI design quality limitations

- The planner selects from a small fixed menu of templates/palettes/assets.
- Prompt instructions are advisory, not constraints.
- No explicit topic/design-instruction separation.
- Full raw prompt can be inserted into the topic text layer.
- No adaptive composition: geometry is never generated.
- No visual feedback loop: Gemini cannot see the rendered poster.
- No deterministic constraint solver validates readability before commit.
- “Large heading” and “Large image” cannot be expressed in the plan schema.
- Gemini may choose semantically closest rather than literally correct assets, such as ringed `Planet` for `Earth`.
- Variation logic is soft: the prompt asks for a different combination but does not enforce it.

### 9.7 Partially implemented features

- **Animation tab** — placeholder text only.
- **Template AI metadata** — implemented, but saved templates default to AI-disabled.
- **Wave illustration** — available as inline artwork and template preset, but not as an asset-library SVG.
- **Illustration size/opacity document fields** — present in data but not rendered.
- **AutoFit** — used in fitting logic and default text layers, but not exposed as a user control.
- **Visual critique** — no rasterization or image feedback path.
- **Adaptive layouts** — no planner/output support.

### 9.8 Risks when introducing adaptive layouts

1. **Schema mismatch.** Adding geometry to the AI output requires coordinated changes in `designPlanSchema`, `validateDesignPlan()`, `applyAiDesignPlan()`, and template slot metadata.
2. **ID remapping.** Adaptive layouts that create or remove layers must maintain the `idMap` contract used by asset assignments.
3. **Preservation by role.** `preserveIllustration()`, `preservePalette()`, and `preserveTypography()` assume matching roles exist; new layouts can lose properties and rely on warnings.
4. **Undo granularity.** It is currently one apply = one undo step; a multi-pass layout engine must still commit once.
5. **Text fit reliability.** Heuristic fitting may approve layouts that visually overflow, especially with Georgia or Poppins.
6. **Collision blindness.** Existing overlap detection only checks dynamic text against asset slots; adaptive layouts need general constraints.
7. **Boundary issues.** Without clamps, generated coordinates can place layers outside the poster.
8. **Template semantics.** Built-in templates are only palette/layout/artType presets; they do not encode grids, safe areas, or composition rules.
9. **Prompt ambiguity.** Without structured constraints, “large” or “mint green” remains model-inferred.
10. **Visual critique feasibility.** Rendering `foreignObject` SVG to an image for Gemini requires a new dependency or a carefully designed server-side renderer.

### 9.9 Reuse versus targeted improvement

| Existing module | Recommendation |
|---|---|
| `useDesignHistory.js` | **Reuse.** Keep one AI apply = one undo entry. Extend only if multi-stage layout work needs explicit transaction semantics. |
| `layerUtils.js` | **Reuse.** `baseLayer()` and create factories are appropriate foundations for programmatic layout generation. |
| `templateUtils.js` | **Reuse.** ID remapping and cloning are essential for adaptive template variants. |
| `aiDesignContext.js` | **Improve.** Add explicit prompt parsing and expose richer layout constraints/safe areas. |
| `aiDesignMetadata.js` | **Improve.** Add layout metadata, slot constraints, and structured user-design-intent fields. |
| `backend/services/gemini.js` | **Improve.** Extend schema with validated geometry constraints; add timeout/abort support; separate topic from design directives before prompting. |
| `aiDesignUtils.js` | **Improve substantially.** Extract a deterministic layout validator and apply engine; replace warning-only overflow/collision with repair or rejection. |
| `textFitting.js` | **Replace/augment.** Use measured text or server/browser metrics; keep heuristic as fallback. |
| `StoryPoster.jsx` / `CanvasLayer.jsx` | **Reuse.** Deterministic renderer is valuable for candidate preview; add a raster export path for visual critique. |
| `defaultLayers.js` | **Refactor.** Consolidate palette mapping and make layout definitions data-driven instead of two hardcoded branches. |
| `templateStorage.js` | **Reuse.** Asset lifecycle is solid; extend schemaVersion when adding layout constraints. |
| `backend/server.js` | **Improve.** Add timeouts, cancellation propagation, graceful shutdown, health endpoint, and structured errors. |

---

## 10. Final report and next-phase readiness

### 10.1 Overall assessment

**[Confirmed]** StoryStudio currently implements a **constrained template-decoration system**, not an adaptive graphic design system. Gemini chooses among supplied template, palette, asset, and typography options; a local deterministic function applies those choices to a fixed nine-layer document. The renderer then displays the resulting layer array as SVG.

The architecture is well suited to the next phase because:

- Documents and layers are plain data.
- Mutation is centralized.
- AI application is already deterministic and undoable.
- Slots, roles, and allowlists provide safety.
- Rendering is separate from planning.

The architecture is **not yet ready** for adaptive composition or AI visual critique because:

- The AI response cannot express geometry.
- Layouts are fixed to two presets.
- Text measurement and collision detection are heuristic and warning-only.
- There is no rasterization/export path.
- Prompt constraints are not parsed or enforced.
- The backend lacks timeout and cancellation propagation.

### 10.2 Confirmed conclusions

1. The current AI pipeline is functional but selection-based.
2. Gemini never receives image data or arbitrary file paths.
3. Gemini cannot invent IDs that survive validation.
4. Full prompt text can appear in the `topic` layer because the backend intentionally sets `content.topic` to the raw prompt.
5. A ringed planet is expected for Earth-like prompts because no Earth asset exists and the available planet assets/artwork are ringed.
6. Heading size is AI-controllable only when typography automation is enabled; illustration size and layer positions are not AI-controllable at all.
7. Disabled automation settings deterministically suppress corresponding explicit prompt requirements.
8. The editor can move/resize/create layers programmatically; the AI planner cannot.
9. The backend no longer crashes from an unhandled port conflict, but it still lacks timeout/cancellation/graceful shutdown.
10. No files other than this report were created or modified for the audit.

### 10.3 Explicit assumptions to validate before implementation

- **[Assumption]** Users want natural-language design constraints parsed into structured fields (`topic`, `paletteHint`, `assetIntent`, `sizeIntent`, `emphasis`) before Gemini receives the prompt.
- **[Assumption]** Generated colors, if desired, should still be constrained by accessibility/contrast rules rather than freely supplied by Gemini.
- **[Assumption]** A raster export path will be accepted in the architecture; `foreignObject`-based SVG may require a browser-side capture approach rather than a simple server renderer.
- **[Assumption]** Adaptive layouts will remain within the 1080 × 1920 Instagram Story canvas initially.
- **[Assumption]** Saved custom templates will eventually need richer AI metadata and explicit enablement workflows; today they are intentionally opt-in.
- **[Assumption]** “Large heading” and “Large image” should map to numeric layout constraints rather than free-text model interpretation.

### 10.4 Recommended next development phase order

1. **Structured prompt intent layer** — separate topic from explicit design directives before calling Gemini.
2. **Extended design plan schema** — add validated, bounded typography/illustration emphasis and layout constraints; do not allow arbitrary coordinates initially.
3. **Deterministic layout validator** — real text measurement, general collision detection, boundary checks, and contrast checks; return repair suggestions.
4. **Data-driven layout presets** — replace the two hardcoded layout branches with richer reusable layout definitions and safe areas.
5. **Backend reliability** — Gemini timeout, cancellation propagation, graceful shutdown, health endpoint, structured logs.
6. **Visual critique groundwork** — add a non-interactive raster export path, then send rendered images to Gemini for critique in a separate review call.
7. **Asset and palette expansion** — add Earth/ocean assets and optional generated palette support with contrast validation.
8. **Tests** — unit tests for schema validation, apply logic, text fitting, collision detection, and backend route errors.

This report is intended as the baseline architecture reference for that work.
