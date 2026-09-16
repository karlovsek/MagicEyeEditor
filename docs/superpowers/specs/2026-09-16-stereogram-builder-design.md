# MagicEyeEditor — local stereogram builder: design

Date: 2026-09-16
Status: approved

## Context

Build a modern, fully local web app (served by any static server, e.g. `python3 -m http.server 80`) that
generates autostereograms ("Magic Eye" images) like https://www.easystereogrambuilder.com/, with the
emphasis on **mask (depth map) authoring**: text, hand drawing, Wavefront OBJ import, and image → depth via
in-browser ML (Depth Anything V2 + SlimSAM). Settings/library persist in real SQLite (WASM, OPFS).

Decisions made with the user:

- SQLite = in-browser WASM (official `@sqlite.org/sqlite-wasm`, OPFS sahpool VFS; memory + IndexedDB
  snapshot fallback only if OPFS unavailable).
- Depth/segmentation model weights bundled locally (fetched by script, gitignored), no runtime internet.
- Output types: pattern/texture stereogram **and** random-dot (SIRDS).
- ROI step: **both** crop + depth clip sliders **and** SAM point segmentation.
- Vite build → `dist/`, TypeScript strict, React 19 + Zustand + Tailwind v4 + shadcn/ui.
- Reference-site assets **committed**: all patterns (~174) + top-30 masks by rating; plus self-made samples.
- Unit tests only (Vitest, Node), no Playwright. Chromium first; WASM fallbacks elsewhere.
- Commit per major feature.

## Research summary

- **Stereogram algorithm**: Thimbleby–Inglis–Witten (1994). Per scanline: `same[]` linking with symmetric
  hidden-surface test, separation `s(z)=round(((1-μz)E)/(2-μz))`, `E = dpi*2.5`, `μ≈1/3`. Painting pass
  `pix[x] = same[x]==x ? source(x,y) : pix[same[x]]`; `source` = seeded PRNG (random-dot) or pattern tile
  `(x mod tileW, y mod tileH)`. Pattern tile width defaults to `s(0)` (far-plane separation).
  Simpler strip-shift methods (GPU Gems 41, dgtized/autostereogram) lack hidden-surface removal → echoes.
- **Depth**: Depth Anything V2 via Transformers.js v3 (`@huggingface/transformers`), WebGPU → WASM fallback.
  `onnx-community/depth-anything-v2-small` ONNX sizes: fp32 99 MB, fp16 49.6 MB, int8 27 MB, q4f16 19 MB.
  Base variant also available. No V3 ONNX port yet; Depth Pro too heavy.
- **Segmentation**: Transformers.js supports SAM/SAM2/SAM3/SlimSAM; use `Xenova/slimsam-77-uniform`
  (point prompts), model id configurable.
- **Reference site**: catalogs
  `https://s3.amazonaws.com/easystereogrambuilder-prod/data/data/highRated/{1|2}.json.gz`
  (gzip JSON array; 1 = masks (209), 2 = patterns (~174); fields `I` id, `N` name, `D` desc, `C` date,
  `U` uploader, `R` rating). Images `.../data/gallery/{type}/{id}/f.jpg` (full) and `t.jpg` (thumb).
  Patterns are small tiles (128–200 px); masks up to ~724 px. Origin returns intermittent 503 → retry.
  Site rule: white = near, black = background; patterns must avoid horizontal constant-colour runs.

## Architecture

```
src/
  core/                 # pure TS, no DOM/React; unit-tested in Node
    stereogram/         # TIW algorithm, painters (random-dot, pattern), param math, presets
    mask/               # MaskBitmap {width,height,data:Uint8ClampedArray}; ops: levels, gamma, blur,
                        #   feather, invert, threshold, resize/pad, compose(max|replace|add|subtract, offset)
    text/               # text → MaskBitmap; layout, flat/gradient/bevel (distance transform); rasterizer injected
    obj/                # tolerant OBJ parser (v, f tri/quad/ngon, negative idx), bounds, normalise
    depth/              # DepthEstimator & Segmenter interfaces; TransformersDepth, TransformersSam, Fake*
    db/                 # schema, migrations, repositories (settings, presets, masks, patterns, projects)
  workers/              # stereogram.worker, depth.worker, sqlite.worker — comlink RPC, transferables
  app/                  # React 19, Zustand store, Tailwind v4, shadcn/ui
    features/ mask-text, mask-draw, mask-obj (react-three-fiber), mask-depth, finishing, library, render, settings
scripts/  fetch-assets.mjs, gen-samples.mjs, fetch-models.mjs   (Node 20+, no deps)
public/   assets/patterns/, assets/masks/, assets/manifest.json (committed); models/ (gitignored)
```

Contract: `MaskBitmap` 8-bit grayscale, 0 = far/background, 255 = nearest. Producers (text/draw/obj/depth)
emit MaskBitmaps; finishing stage transforms/composes; render consumes. Heavy work only in workers.
Vite `base: './'` so `dist/` works under `python3 -m http.server`.

## Components

### Stereogram engine (`core/stereogram`)

- `computeSeparation(z, E, mu)`, `renderStereogram(mask, params, source) → ImageData`.
- Params: width/height, dpi, eyeSepInches (2.5), mu (depth strength), mode `random-dot|pattern`,
  dot density/colours/seed, pattern tile scale (default → tileW = s(0)), invert, viewing
  `parallel|cross-eyed`, helper dots, background level.
- Worker: live preview at reduced res (debounced), full render on demand. Deterministic by seed.
- Tests: separation vs paper values; flat mask → period s(0); step mask disparity; spike → no echo links;
  pattern reproduced where z=0; seed reproducibility.

### Mask workspace

- **Finishing** (`core/mask`): levels/gamma, blur/feather, invert, threshold, resize/pad, compose modes.
- **Text** (`core/text` + `features/mask-text`): multiline, font picker (bundled variable fonts +
  `queryLocalFonts` if available), size/spacing/alignment; depth style flat | gradient | bevel (radius).
  Rasterizer via OffscreenCanvas injected; bevel & layout pure → tested.
- **Draw** (`features/mask-draw`): Canvas 2D on current mask. Brush (gray value, size, hardness, opacity),
  eraser, gradient (linear/radial), shapes (rect/ellipse/polygon), fill w/ tolerance, smudge/blur;
  `perfect-freehand` smoothing; undo/redo (bitmap diffs); zoom/pan; pointer pressure; shortcuts.
- **OBJ** (`core/obj` + `features/mask-obj`): drag-drop .obj (MTL ignored); r3f viewport + OrbitControls;
  depth-buffer render → linearised → near/far mapping (auto from bbox or sliders); ortho default,
  perspective optional; background 0; "Bake" to mask.
- **Image → depth** (`core/depth` + `features/mask-depth`): import (file/paste/drop) → optional ROI
  (rect/lasso crop and/or SAM +/− points) → Depth Anything V2 (Small default, Base option; WebGPU else
  WASM; progress; cached per image) → near/far clip on histogram, background → 0 via SAM segment or far
  threshold, flip → finishing. Interfaces `DepthEstimator`, `Segmenter`; `FakeDepthEstimator` for tests
  and `?mock-ml` dev mode. Models loaded from `./models/` with `env.allowRemoteModels=false`; clear
  "run `npm run fetch-models`" panel when missing.

### Library & persistence (`core/db`, `sqlite.worker`)

- `@sqlite.org/sqlite-wasm`, OPFS sahpool in worker; fallback memory + IndexedDB snapshot with one warning.
- Tables: `settings(key,value)`, `presets`, `masks(id,name,w,h,source,source_params,png,thumb,tags,…)`,
  `patterns(id,name,w,h,png,thumb,origin,attribution,…)`, `projects(mask_id,pattern_id,params)`,
  `schema_version`; forward migrations.
- Bundled manifest imported into SQLite on first run → one unified gallery. Search/tags/favourites;
  use/duplicate/rename/delete/export.
- Export: mask PNG (8-bit; 16-bit option for ML depth), pattern PNG, stereogram PNG/JPEG with JSON tEXt
  chunk (params + ids); whole library → `.sqlite` file; import merges by content hash. Drag-drop PNG/JPG
  into panels to add.

### Assets & models

- `fetch-assets.mjs`: catalogs → all patterns + top-30 masks by `R`; `f.jpg`; retry/backoff; skip
  existing; `manifest.json` (name, uploader, rating, source URL, sha256). NOTICE file re: origin/licence.
- `gen-samples.mjs`: ~6 procedural masks + ~6 procedural patterns (licence-free).
- `fetch-models.mjs`: DA-V2 Small (q4f16 + fp16), optional Base, SlimSAM quantized → `public/models/`.

### Tooling

- Vite 6, TS strict, ESLint/Prettier, Vitest (Node env) for all `core/*`; workers as ES modules;
  `optimizeDeps.exclude` for wasm pkgs. Scripts: `dev`, `build`, `test`, `serve`
  (`python3 -m http.server 80 --directory dist`), `fetch-assets`, `fetch-models`, `gen-samples`.

## Implementation order (one commit each)

1. Scaffold (Vite + React + TS + Tailwind + shadcn, Vitest, lint), README, `.gitignore` (models/)
2. `core/stereogram` + tests
3. App shell, store, render panel with live preview (random-dot, procedural test mask)
4. `core/db` + sqlite worker + settings/presets UI
5. `scripts/fetch-assets.mjs`, `gen-samples.mjs`, commit assets, pattern gallery + pattern mode
6. Text mask producer
7. Drawing editor
8. Finishing/compose stage + mask export/import + mask library
9. OBJ import & depth bake
10. ML depth: `fetch-models.mjs`, depth worker, ROI crop + clip UI, mock mode
11. ML SAM point segmentation
12. Library `.sqlite` export/import, stereogram metadata export, polish

## Verification

- `npm test` green after every step; each `core/*` module has tests (algorithm, mask ops, OBJ parser,
  text bevel, DB repos, manifest).
- `npm run build && python3 -m http.server 80 --directory dist` → open http://localhost, confirm:
  render random-dot & pattern stereogram; create mask via text, drawing, OBJ, image → depth (with and
  without SAM); save/load masks & patterns; export PNG/.sqlite; settings survive reload (OPFS).
- Verify no network requests except same-origin (DevTools Network) once models are fetched.
