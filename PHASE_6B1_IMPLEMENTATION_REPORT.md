# Phase 6B.1 — Intelligent Design Layout Reliability

**Status:** Implemented and verified locally  
**Scope:** Phase 6B.1 only. No Phase 6C features, procedural-graphics expansion, second layout engine, backend changes, Gemini model/API changes, or external AI image generation were added.

## 1. Root Causes Found

1. **Word breaking was treated as normal fitting.**
   `wrapText` always split any word wider than the line, and `fitTextToBox` accepted those split lines as a successful fit. A heading such as “Fascinating Facts” could therefore be stored as mid-word fragments even though a smaller font size or wider region would have kept whole words.

2. **Body regions used fixed/minimum heights instead of measured content.**
   Composition zones reserved space for a nominal number of body lines. Long copy then overflowed its box, or pushed the descender into the heading/footer, while the validator only emitted a warning.

3. **Validation used coarse box overlap rather than rendered text bounds.**
   Text overlap was inferred from layer rectangles. It did not use actual line rectangles, transformed hero bounds, or visual asset bounds, so some collisions were missed and some intentional background/decorative layering was at risk of being misclassified.

4. **Engine and renderer used different wrapping logic.**
   The layout engine stored one set of lines while the renderer could re-wrap using a character-count helper. The stored `fontSize`, explicit lines, measured height and rendered result could disagree.

5. **Composition candidates measured with default typography.**
   The selector measured candidate zones without the staged layer’s real font family, weight, line-height and letter-spacing, so the chosen geometry did not reflect the text that was actually rendered.

6. **Repair did not exist.**
   Invalid geometry was detected late, often as a warning, and there was no bounded process to reflow a stack, shrink the hero proportionally, fit text, or preserve a previous known-good document.

7. **Split/minimal composition edge cases.**
   The split composition could start the hero inside the label safe area, and the minimal editorial composition could add a framing arc that did not belong to the style.

8. **Over-strict local topic resolution.**
   A short prompt that was itself a genuine subject (for example `Artificial intelligence`) could be rejected as copied prompt text. This was a local validation issue, not a Gemini prompt change.

## 2. Measurement and Wrapping Corrections

### `src/designEngine/textMeasurement.js`

- `wrapText()` and `balanceHeadlineLines()` now accept `{ allowWordBreaking }`.
- Normal layout fitting keeps every ordinary word intact.
- A token wider than the entire line is split only in the final fallback path.
- `fitTextToBox()`:
  1. tries the largest size down to `minSize` with word-preserving wrapping;
  2. only if no size fits, falls back to `minSize` with word breaking;
  3. reports `forcedWordBreaks` and never truncates or mutates the generated text.
- `measureTextBlock()` returns measured line widths, line count, height and whether word breaking was permitted.
- `displayTextLines()` mirrors the renderer’s CSS behavior when no engine-supplied lines exist.

### `src/utils/textFitting.js`

- `fittedFontSize()` and `measureTextFit()` now use the shared engine measurement and explicit display lines instead of the legacy character wrapper.
- The legacy `wrapLines()` character helper remains only for compatibility callers.
- The browser renderer and engine now agree on line breaks and fitted size.

### `src/designEngine/layoutEngine.js`

- Reuses composition-supplied lines when they genuinely fit at the supplied size.
- Falls back to measured fitting when they do not.
- Stores the fitted lines rather than stale zone lines.
- Emits a warning when a genuinely unbreakable token had to be split, explicitly stating that content was not truncated.

### `src/designEngine/compositionSelector.js`

- Candidate measurement now uses the staged layer’s real font family, weight, line-height, letter-spacing and text transform.

## 3. Dynamic Content Regions

`src/designEngine/compositionRules.js` now uses measured text and hero stacks:

- `fitTextPair()` fits headline and supporting copy together into the available measured area.
- `rebalanceVerticalSpec()` reflows a single-column foreground stack only when its measured content is genuinely invalid.
- Labels, headline, hero, description and footer keep independent regions and consistent minimum gaps.
- Region heights grow from measured line counts instead of a fixed nominal line count.
- Intentional negative space is preserved; valid compositions are not forced into a different arrangement.
- The split composition starts the hero below the label safe area.
- Minimal editorial no longer adds a framing arc when `styleId === 'minimal'`.

## 4. Collision Detection

New file: **`src/designEngine/layoutConstraints.js`**

It provides:

- `HARD_CONSTRAINTS`: `canvas-bounds`, `text-overflow`, `foreground-overlap`, `invalid-geometry`.
- `SOFT_CONSTRAINTS`: hierarchy, alignment, proximity, spacing rhythm, safe margins, readability, canvas utilization, aspect ratio.
- `hasInvalidGeometry()`: flags non-finite or non-positive foreground geometry before measurement.
- `measureTextLayer()`: measured line rectangles clipped to the text box, including alignment and rotation.
- `heroVisualBounds()`: actual visual artwork bounds, accounting for SVG artwork scaling, image aspect-ratio letterboxing and rotation.
- `analyzeLayout()`: returns measured hard and soft issues with layer IDs and an `editable` flag.
- Shared geometry helpers: rotated rectangles, intersection, area, horizontal/vertical overlap, distance, content bottom, horizontal clearance and next content below.

Decorative/background layers are intentionally excluded from foreground collision detection. Two static labels and footer-line/footer-text pairs are also excluded where intentional. Locked, manual, protected and brand/logo layers are marked non-editable.

## 5. Bounded Automatic Repair

New file: **`src/designEngine/layoutRepair.js`**

`repairLayout()`:

1. Clones and measures the document.
2. Returns the original document unchanged if no editable hard issue exists.
3. Runs bounded passes (`maxPasses = 6` by default):
   - fits overflowing editable text regions;
   - reflows a single-column title/description/hero stack;
   - shrinks a hero proportionally down to a minimum height;
   - reduces typography in bounded steps only when typography automation is enabled;
   - remeasures after every accepted pass;
   - stops when there is no improvement or the issue signature repeats.
4. Returns the previous document plus a warning when repair cannot improve the measured result.
5. Reports remaining non-editable issues without moving locked, manual or protected layers.

Repair is wired into `src/designEngine/index.js` before final validation. Already-valid documents pass through untouched.

## 6. Hard vs Soft Constraints

- **Hard:** clipping/overflow, unintended foreground overlap, foreground outside the canvas, invalid geometry.
- **Soft:** weak hierarchy, small supporting copy, tight clearance, low canvas utilization.

`src/designEngine/designValidator.js` now:

- turns editable hard layout issues into validation **errors**;
- keeps non-editable hard issues as **warnings** because the engine must not modify locked/manual/protected layers;
- adds soft layout issues as warnings only;
- uses the same measured line and hero bounds as repair;
- preserves the previous document and reports its own validation state if the repaired/staged result still fails.

## 7. Automation Permission Enforcement

Repair and validation honor:

- `locked`
- `aiProtected`
- `userCreated` / manual layers
- brand/logo roles
- `customizeTypography`
- `selectTemplate` / composition geometry
- `selectAssets`
- `selectPalette`

Without `customizeTypography`, repair may move/resize the composition region but does not change `fontSize` or write new `displayLines`. Locked, manual and protected layers are never patched. Remaining issues on those layers are reported as warnings.

## 8. Files Changed

### New

- `src/designEngine/layoutConstraints.js`
- `src/designEngine/layoutRepair.js`
- `tests/phase6b1.test.js`
- `previews/phase6b1/*.png` (browser-rendered audit screenshots)
- `previews/phase6b1/rendered-browser-audit.json`

### Modified

- `src/designEngine/textMeasurement.js`
- `src/utils/textFitting.js`
- `src/designEngine/compositionRules.js`
- `src/designEngine/compositionSelector.js`
- `src/designEngine/layoutEngine.js`
- `src/designEngine/designValidator.js`
- `src/designEngine/index.js`
- `shared/creativePrompt.js` (local topic-copy validation only)

### Reused Existing Modules

- `designTokens.js` (`CANVAS`, `SAFE`, spacing/type scales)
- `contentRoles.js`
- `defaultLayers.js`
- `assetStyling.js`
- `designScoring.js`
- `proceduralGraphics.js`
- `compositionPrimitives.js`
- `templateUtils.js`
- `layerUtils.js`
- `CanvasLayer.jsx`
- existing `phase6b.test.js` and `phase6c.test.js` coverage

## 9. Deterministic Tests

New file: **`tests/phase6b1.test.js`**

| Fixture | Coverage | Result |
| --- | --- | --- |
| A — World Ozone Day | `Protecting Our Atmosphere`, long paragraph, Earth hero, whole-word heading lines | Pass: `image-dominant`, title `Protecting / Our / Atmosphere`, no hard issues |
| B — Facts and Trivia | `Fascinating Facts`, atom asset, no mid-word split | Pass: title `Fascinating / Facts`, complete text preserved |
| C — Motivation | `Fuel Your Focus`, already-valid composition | Pass: repair is a no-op; design object unchanged |
| D — Machine Learning | centered `technical` composition | Pass: title `Machine / Learning`, centered, no hard issues |
| E — Long content/unbreakable word | bounded repair, no truncation, split only as fallback | Pass: complete text preserved; warning emitted; repaired layout has no hard issues |
| F — Permissions | typography disabled, locked layer, manual layer | Pass: font size/lines unchanged without permission; locked/manual layers byte-for-byte unchanged; remaining issues become warnings |
| G — Editor regression | layer edit, undo/redo hooks, template persistence, zoom/pan, preview | Pass: edited layer persists, history/preview controls remain wired, viewport handlers remain present |

`npm test` result:

- **36 tests**
- **36 passed**
- **0 failed**
- **0 skipped**

The existing 29 Phase 6B/6C tests continue to pass in the same run.

## 10. Build and Lint

```text
npm test       -> 36 pass, 0 fail
npm run build  -> vite build succeeded (2237 modules transformed)
npm run lint   -> oxlint: no warnings/errors
```

## 11. Rendered-Output Audit

The generated designs were re-run in Chrome using the browser Canvas measurement path, then rendered through a browser DOM representation using the same text CSS as `CanvasLayer` (font family/weight/size, unitless line-height, letter-spacing, text-transform, pre-wrap, break-word, overflow hidden). Screenshots are saved under `previews/phase6b1/` as `a-ozone.png`, `b-facts.png`, `c-focus.png`, `d-machine-learning.png` and `e-long-word.png`; the summarized audit is in `previews/phase6b1/rendered-browser-audit.json`.

Programmatic rendered results for A–E:

- all five designs returned **no validation errors** and **no hard layout issues**;
- no text-to-hero overlaps were found;
- no text-to-text overlaps were found;
- for the tight display headlines (`line-height` around `1.02`), the browser `Range` client rects can extend outside the box because they include font ascent/descent; canvas ink metrics confirmed the actual glyph ink stayed inside the text box for every headline (no glyph clipping);
- A title rendered as three complete lines: `Protecting`, `Our`, `Atmosphere`;
- B title rendered as two complete lines: `Fascinating`, `Facts`;
- C and D retained their valid compositions;
- E preserved the full unbreakable token and split it only as the documented fallback.

The saved PNGs are browser-rendered audit screenshots, not full-app screenshots and not AI-generated images. They were generated and measured programmatically; no manual subjective visual review is claimed.

## 12. Gemini and Backend Confirmation

- No Gemini model, prompt payload, API route, backend endpoint or network request was added or changed.
- No AI image generation or external AI service was used.
- The engine remains local and consumes the existing Gemini response.
- `shared/creativePrompt.js` was changed only to relax local exact-prompt topic rejection for genuine short subjects; it does not alter the prompt sent to Gemini.
- Existing “no fetch calls / Gemini prompt path unchanged” engine tests still pass.

## 13. Limitations and Remaining Work

- Node tests use deterministic character-width estimates; the browser uses real Canvas metrics. The browser rendered audit was run separately to verify the browser path for fixtures A–E.
- Extreme content that cannot fit any allowed region still fails safely: the previous document is kept and a warning is reported. No silent truncation is performed.
- Overlaps involving locked/manual/protected layers may remain because the engine must not move those layers; these are surfaced as warnings.
- Soft preferences are reported but never force a single arrangement.
- Future Phase 6C work (procedural graphics expansion, advanced composition strategies, AI critique, editor redesign) was intentionally not started.

## 14. Completion State

Completed in this phase:

- word-aware wrapping and shared engine/renderer measurement;
- measured dynamic text/hero regions;
- measured foreground collision detection;
- bounded local repair with fallback and remeasurement;
- hard/soft constraint separation;
- permission and protected-layer enforcement;
- deterministic fixtures A–G;
- full test, build and lint verification;
- browser-rendered audit artifacts.

No known Phase 6B.1 work is left incomplete.
