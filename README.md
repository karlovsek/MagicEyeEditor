# MagicEyeEditor

A fully local autostereogram ("Magic Eye") builder. Everything runs in the browser: the stereogram
renderer, the mask (depth map) editors, the ML depth estimation and the SQLite library. No server,
no accounts, no network once the optional model weights are fetched.

## Features

- Random-dot (SIRDS) and pattern/texture stereograms using the Thimbleby–Inglis–Witten algorithm
  with hidden-surface removal.
- Depth mask authoring: text (flat / gradient / bevel), free-hand drawing, Wavefront OBJ import with
  depth bake, and photo → depth via Depth Anything V2 with optional SAM point segmentation.
- Finishing stage: levels, blur, feather, invert, threshold, layer composition.
- Library of masks, patterns, presets and projects persisted in SQLite (WASM, OPFS).
- Exports: stereogram PNG (with embedded parameters) / JPEG, mask PNG (8/16-bit), pattern PNG,
  whole library as `.sqlite`.

## Getting started

```bash
npm install
npm run gen-samples      # procedural sample masks/patterns (committed already)
npm run fetch-assets     # optional: refresh reference patterns/masks (committed already)
npm run fetch-models     # optional: download Depth Anything V2 + SlimSAM weights to public/models/
npm run dev              # development server
```

Production build served by any static file server:

```bash
npm run build
npm run serve            # python -m http.server 80 --directory dist
```

Then open http://localhost.

## Browser support

Chromium-based browsers are the primary target (WebGPU for ML, OPFS for persistence). Firefox and
Safari fall back to WASM inference and an in-memory database snapshotted to IndexedDB.

## Development

```bash
npm test                 # unit tests (Vitest, Node)
npm run lint
```

All algorithms live in `src/core/*` as pure TypeScript with unit tests. UI lives in `src/app`,
workers in `src/workers`, asset/model scripts in `scripts/`.
