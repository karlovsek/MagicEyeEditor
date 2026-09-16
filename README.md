# MagicEyeEditor

A fully local autostereogram ("Magic Eye") builder. Everything runs in the browser: the stereogram
renderer, the mask (depth map) editors, the machine-learning depth estimation and the SQLite
library. No server, no accounts, and no network access once the optional model weights have been
fetched.

## What it does

- Renders **random-dot (SIRDS)** and **pattern/texture** stereograms with the
  Thimbleby–Inglis–Witten algorithm, including hidden-surface removal, for wall-eyed or cross-eyed
  viewing, with live preview while you adjust size, dpi, eye separation, depth range and texture.
- Lets you author the **depth mask** four ways:
  - **Text**: any installed or bundled font, weight, spacing and alignment; flat, gradient or
    bevelled (chamfered/rounded) relief.
  - **Draw**: brushes with hardness/opacity/pen pressure, eraser, soften, fill with tolerance,
    rectangle/ellipse/polygon, linear/radial gradients, value picker, zoom/pan, undo/redo.
  - **3D model**: drop a Wavefront `.obj`, orbit it, choose orthographic or perspective, bake its
    depth to a mask with automatic or manual near/far clipping.
  - **Photo depth**: run Depth Anything V2 on a photo (optionally cropped), clip the depth range on
    a histogram, and cut the background out with a lasso, a far threshold, or SlimSAM point
    prompts ("click the subject").
- **Finishing**: levels/gamma, blur, feather, threshold, invert, flips, and layer composition
  (lighten/darken/replace/add/subtract) before rendering.
- **Library** in real SQLite (WASM, persisted in the browser's private file system): masks,
  patterns, presets and projects, with search, favourites, rename, export, and a bundled starter
  set (the public gallery of easystereogrambuilder.com plus procedural samples).
- **Export**: stereogram PNG with the render settings embedded (drop it back onto the app to
  restore them), JPEG, 8-bit mask PNG, 16-bit depth PNG, pattern PNG, and the whole library as a
  `.sqlite` file that can be imported on another machine.

## Getting started

```bash
npm install
npm run fetch-models     # optional: Depth Anything V2 Small + SlimSAM weights → public/models/ (~100 MB)
npm run dev              # development server
```

Production build, served by any static file server:

```bash
npm run build
npm run serve            # python -m http.server 80 --directory dist  → http://localhost
```

Without the model download everything works except the *Photo depth* tool, which shows how to
fetch the weights. `npm run fetch-models -- --base` also downloads the larger Base model.
Append `?mock-ml` to the URL to try the photo workflow with deterministic fake models.

### Refreshing the bundled assets

```bash
npm run gen-samples      # procedural sample masks and patterns (deterministic)
npm run fetch-assets     # pattern gallery + top-30 masks from easystereogrambuilder.com
```

Both scripts update `public/assets/manifest.json`; the app copies new entries into the library on
the next start. See `NOTICE` for the origin and licence of the bundled images.

## Browser support

Chromium-based browsers (Chrome, Edge) are the primary target: WebGPU accelerates the models and
the Origin Private File System stores the library. Firefox and Safari fall back to WASM inference
and an in-memory database that is snapshotted to IndexedDB after every change. Only one tab at a
time can hold the persistent library; a second tab falls back to the in-memory mode.

## Development

```bash
npm test                 # unit tests (Vitest, Node) for every core module and the scripts
npm run lint
npm run build            # type-check + production bundle
```

Layout:

- `src/core/*`: pure TypeScript with unit tests. `stereogram` (algorithm, presets, PNG metadata),
  `mask` (bitmap ops, drawing primitives, history, compose), `text` (layout, distance transform,
  depth styles), `obj` (parser, software z-buffer, bake), `depth` (estimator/segmenter interfaces,
  Transformers.js adapters, fakes, post-processing), `png` (codec + text chunks), `db` (schema,
  migrations, repositories over a tiny SQL driver interface).
- `src/workers/*`: `stereogram.worker` (rendering, OBJ rasterisation), `sqlite.worker`
  (sqlite-wasm with OPFS SAHPool and IndexedDB fallback), `depth.worker` (Transformers.js).
- `src/app/*`: React 19 + Zustand + Tailwind v4 UI, one feature folder per mask tool.
- `scripts/*`: dependency-free Node scripts for assets and models.

The design and implementation notes live in `docs/superpowers/`.
