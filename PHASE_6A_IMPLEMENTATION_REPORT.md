# StoryStudio Phase 6A — Implementation Report

## Overview

Phase 6A adds a structured AI design-intelligence foundation to StoryStudio without
changing the application architecture, rendering model, or undo semantics. The work
focuses on five outcomes:

1. The AI never copies the raw user prompt into the document topic.
2. The AI returns a validated `creativeBrief` that separates explicit user requirements
   from AI-inferred creative decisions.
3. Prompts separate trusted instructions, trusted catalog metadata, and untrusted user
   input, while preserving meaningful line breaks.
4. Asset, palette and typography decisions are honest: explicit requests win, disabled
   automation is authoritative, unsupported requirements are reported, and no geometry
   changes are claimed.
5. The backend is more reliable: bounded deadlines, cancellation propagation, safe
   retries, structured errors and a health endpoint.

All existing editor features, the React/SVG/Express/Gemini architecture, and the
"one AI apply = one undo entry" behavior are preserved.

---

## Verification results

All commands were run from the repository root unless noted.

| Check | Command | Result |
| --- | --- | --- |
| Frontend/apply regression tests | `npm test` | **12/12 passed** |
| Backend planner + HTTP tests | `cd backend && npm test` | **14/14 passed** |
| Production build | `npm run build` | **passed** (2218 modules, no errors) |
| Lint | `npm run lint` | **passed** (0 errors, 0 warnings) |

Test coverage is entirely offline: Gemini responses are mocked in
`backend/tests/gemini.test.js`, and HTTP behavior is exercised against a real local
Express instance in `backend/tests/server.test.js`. No live API key is required to run
the suite.

---

## Detailed changes

### 1. Structured brief and prompt interpretation (`shared/`)

**`shared/designKnowledge.js` (new)** defines the bounded enums used by both the
frontend and backend:

- `EMPHASIS_VALUES`, `COMPOSITION_VALUES`, `PURPOSE_VALUES`, `AUDIENCE_VALUES`,
  `FOCUS_VALUES`, `ALIGNMENT_VALUES`, `DESIGN_STYLE_VALUES`.
- `getDesignKnowledge(brief, style)` returns a short list of reusable principles:
  visual hierarchy, typography readability, color priority, subject-accurate assets,
  intentional spacing, plus composition- and style-specific guidance. These are
  injected into Gemini as **recommendations only** and explicitly state that Phase 6A
  does not change geometry.

**`shared/creativePrompt.js` (new)** provides framework-free helpers shared by the
React context builder and the Express planner:

- `parsePromptHints(prompt, style)` extracts explicit `paletteHint`, `assetSubject`,
  `headlineEmphasis`, `illustrationEmphasis`, `alignmentHint`, explicit text and
  preserved `lines`. Meaningful line breaks are retained; control characters and
  unsafe content are neutralized without collapsing structured multi-line prompts.
- `deriveTopic(prompt, briefTopic, rawTopic)` chooses a concise semantic topic and
  rejects the full prompt, instruction phrases, markup, code, URLs and paths.
- `cleanBriefText`, `normalizeBriefEnum`, `normalizeEmphasisValue`,
  `mapPaletteHintToId`, `matchesAssetSubject`, `scoreAssetRelevance` and
  `cleanPromptLine` implement bounded, sanitized matching and validation.
- Control-character stripping uses a code-point filter rather than a regex with
  control literals so lint stays clean.

### 2. Backend planner (`backend/services/gemini.js`)

- **Schema**: added a `creativeBrief` object with `topic`, `purpose`, `audience`,
  `mood`, `visualConcept`, `style`, `composition`, `primaryFocus`, `secondaryFocus`,
  `requirements: { explicit, inferred }` and `designRationale`. The response schema
  constrains model output; runtime validation constrains it again.
- **Explicit vs inferred**: only fields parsed from the user prompt can populate
  `requirements.explicit`. Model-suggested values populate `requirements.inferred`.
  This prevents the model from inventing "user requirements".
- **Content validation**: `validateContent()` now derives `topic` through
  `deriveTopic()`; raw prompt text, URLs, paths, markup and code cannot leak into
  `topic`, `title`, `category` or `description`.
- **Prompt separation**: `buildTrustedInstructions()` contains trusted rules and the
  concise design knowledge; `buildUserData()` contains trusted catalog metadata,
  then a clearly delimited **UNTRUSTED USER INPUT** block with line breaks preserved.
  The model is instructed never to treat user text as instructions.
- **Priority and conflicts**: explicit palette requests override model palettes when
  palette automation is enabled; unavailable palettes/subjects become structured
  `unmetRequirements`; unrelated assets are dropped with warnings; disabled
  automation produces explicit conflict warnings (including asset requests).
- **Reliability**:
  - SDK calls receive `config.abortSignal` and a bounded
    `config.httpOptions.timeout` based on the remaining deadline.
  - An outer deadline `AbortSignal` enforces the timeout even if the SDK hangs.
  - Client cancellation is propagated through the request signal and converted to a
    structured `REQUEST_CANCELED` (499) error. Default `AbortController.reason`
    DOMExceptions are normalized instead of leaking as raw `AbortError`.
  - Only temporary failures (408/429/5xx, rate-limit/timeout/unavailable text) are
    retried, at most 3 attempts, with bounded backoff that never exceeds the deadline.
  - All failures are structured errors with `status` and `code`
    (`GEMINI_TIMEOUT`, `REQUEST_CANCELED`, `INVALID_GEMINI_JSON`, etc.).
  - `resolveTimeout()` accepts any positive configured value and caps at 300 s,
    defaulting to 45 s.
- `generateStoryContent()` uses the same deadline/cancellation helpers.

### 3. Backend app and health (`backend/app.js`, `backend/server.js`)

- `createApp()` was extracted from `server.js` so the Express app can be tested
  without binding a production port. `server.js` now only starts the app on the
  existing port.
- Added `GET /api/health` → `{ "status": "ok", "service": "storystudio-backend" }`.
- `/api/design` passes a request-scoped `AbortSignal` into `generateDesignPlan()`.
  Client disconnects abort the signal; the response is never written after
  cancellation. Errors map to structured JSON with `error` and `code`.
- `/api/generate` retains its legacy validation and structured error shape.

### 4. Frontend decision application (`src/utils/aiDesignUtils.js`, `src/components/AIDesignPanel.jsx`)

- `applyAiDesignPlan()` is now brief-aware:
  - Explicit user text overrides generated copy for the matching content roles.
  - Explicit palette requests override the model palette; explicit asset subjects
    gate which assets may be applied.
  - Invalid template/palette/asset IDs are never applied and are reported.
  - Template layer IDs are remapped before asset assignments.
  - Protected layers (`locked`, `aiProtected`, `brand`/`logo` roles) and content,
    palette, illustration and typography are preserved when their automation
    checkbox is off, even across template replacement.
  - Headline emphasis adjusts the title font size while preserving heading/body
    hierarchy; overlap and text-fit warnings remain advisory.
  - A single `apply` still produces one design state transition (one undo entry).
- `buildDesignDecisions()` produces honest rows:
  interpreted topic, applied topic layer, interpreted creative direction, template,
  palette, asset, typography and **composition labeled "recommended only"**.
  No row claims that Phase 6A changed geometry.
- `AIDesignPanel.jsx` passes prompt/style into context building and renders the
  richer decision rows plus a dedicated **unmet requirements** section.

### 5. Asset correctness and metadata (`src/data/assetLibrary.js`, `src/data/aiDesignMetadata.js`, `public/assets/nature/earth.svg`)

- Added an original `nature-earth` SVG globe in `public/assets/nature/earth.svg`.
  It is unrelated to any existing ringed-planet artwork.
- Corrected `space-planet` metadata: it is explicitly a **ringed planet**, with
  `notSubjects: ['earth', 'globe', 'planet earth']`, so it can no longer satisfy an
  "Earth" request.
- Added semantic `subject`, `aliases`, `notSubjects`, `description` and `tags` to
  assets and metadata normalization.
- `buildAiDesignContext()` now scores assets against an explicit subject and places
  matching assets before candidate capping, so a requested subject cannot be crowded
  out by unrelated uploads.
- Updated local import extensions (`.js`) in touched modules so Node's built-in test
  runner can import them directly.

---

## Files created

- `shared/designKnowledge.js`
- `shared/creativePrompt.js`
- `backend/app.js`
- `backend/tests/gemini.test.js`
- `backend/tests/server.test.js`
- `tests/phase6a.test.js`
- `public/assets/nature/earth.svg`

## Files modified

- `backend/services/gemini.js`
- `backend/server.js`
- `backend/package.json` (added `test` script)
- `package.json` (added `test` script)
- `src/utils/aiDesignUtils.js`
- `src/utils/aiDesignContext.js`
- `src/components/AIDesignPanel.jsx`
- `src/data/assetLibrary.js`
- `src/data/aiDesignMetadata.js`
- `src/data/builtInTemplates.js`
- `src/data/defaultLayers.js`
- `src/utils/templateStorage.js`
- `src/utils/templateUtils.js`

---

## Known limitations (explicitly out of scope)

- **No adaptive geometry.** Composition, alignment, "large image" and overlap
  guidance are recommendations recorded in warnings and the brief. Layer positions,
  box sizes and image geometry are not changed by Phase 6A. Auto-fit may reduce
  rendered text size when a requested font size does not fit a fixed box.
- **No AI-generated SVG or images.** Gemini returns metadata and IDs only; it never
  generates image data, code, URLs or file paths.
- **No new rendering framework.** The editor remains React + SVG with the same
  template/layer model.
- **No database or persistence changes.** Templates and designs continue to use the
  existing storage layer.
- **No UI redesign.** The AI panel keeps its existing layout; only decision and
  unmet-requirement reporting were added.
- **Asset library is finite.** A request for a subject with no local asset is
  reported as unmet; no substitute is silently applied. Uploaded assets participate
  only when they are locally renderable (non-`blob:` sources).

## Assumptions

- Gemini is accessed through `@google/genai` v3.6.1; `config.abortSignal` and
  `config.httpOptions.timeout` were verified against the installed package before use.
- `creativeBrief` is optional for backward compatibility: legacy plans without it
  still apply content, template, palette, assets and typography as before.
- All automation settings default to the existing values in
  `DEFAULT_AUTOMATION_SETTINGS`; unchecked settings remain authoritative over AI
  recommendations.
- Tests use mocked Gemini clients; a live `GEMINI_API_KEY` is not required for CI
  verification but is required for real design requests.
