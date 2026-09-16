# MagicEyeEditor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fully local, static-hostable web app that builds autostereograms from depth masks authored by text, drawing, OBJ import or in-browser ML depth estimation, with a SQLite (WASM/OPFS) library.

**Architecture:** Pure TypeScript `src/core/*` modules (no DOM) hold all algorithms and are unit-tested in Node. Heavy work runs in three ES-module workers (stereogram, sqlite, depth) exposed over comlink. A React 19 + Zustand app in `src/app` wires producers (text/draw/obj/depth) → finishing → render, with everything keyed on one `MaskBitmap` contract.

**Tech Stack:** Vite 7, TypeScript 5.9 strict, React 19, Zustand 5, Tailwind v4 (`@tailwindcss/vite`), radix-ui (shadcn-style components hand-written), comlink 4, `@sqlite.org/sqlite-wasm`, `@huggingface/transformers` v4, three + `@react-three/fiber` 9 + drei, `perfect-freehand`, `fast-png`, Vitest 4 (node env), `node:sqlite` for DB tests.

**Spec:** `docs/superpowers/specs/2026-09-16-stereogram-builder-design.md`

## Global Constraints

- Node 20+ for scripts (dev machine has Node 22.14); scripts use only Node built-ins.
- `vite.config.ts`: `base: './'`, `worker: { format: 'es' }`, `optimizeDeps.exclude: ['@sqlite.org/sqlite-wasm', '@huggingface/transformers']`.
- No runtime internet: ML models load from `./models/` (`env.allowRemoteModels = false`), onnxruntime wasm from `./models/ort/`. `public/models/` is gitignored.
- `MaskBitmap` = 8-bit grayscale, `0` = far/background, `255` = nearest. All producers emit it; render consumes it.
- Stereogram math: `E = round(dpi * eyeSepInches)`, `s(z) = round(((1 - μz) E) / (2 - μz))`, defaults `dpi=72`, `eyeSepInches=2.5`, `μ=1/3`.
- `npm test` must be green at the end of every task. Commit at the end of every task.
- On this Windows machine Git Bash occasionally crashes with `add_item ... errno 1` when several shells start concurrently. Run shell commands one at a time and simply retry on that error. Heredocs into files crash it: create files with the Write tool.
- TypeScript strict, `noUncheckedIndexedAccess` **off** (typed-array heavy code), `verbatimModuleSyntax` on.
- UI tasks (3, 5, 6, 7, 8, 9, 10, 11, 12, 13) must load the `frontend-design:frontend-design` skill before writing components.

---

## File structure

```
package.json, vite.config.ts, tsconfig.json, tsconfig.node.json, vitest.config.ts, eslint.config.js, .prettierrc, .gitignore, README.md, NOTICE
index.html
src/main.tsx, src/app/App.tsx, src/app/index.css
src/core/stereogram/{types.ts, prng.ts, separation.ts, link.ts, sources.ts, render.ts, presets.ts, index.ts}  (+ *.test.ts)
src/core/mask/{types.ts, create.ts, resize.ts, ops.ts, compose.ts, draw.ts, history.ts, convert.ts, index.ts} (+ tests)
src/core/png/{crc32.ts, chunks.ts, codec.ts, index.ts} (+ tests)
src/core/text/{layout.ts, distance.ts, depthStyle.ts, types.ts, index.ts} (+ tests)
src/core/obj/{parse.ts, normalize.ts, rasterize.ts, bake.ts, index.ts} (+ tests)
src/core/depth/{types.ts, fake.ts, postprocess.ts, transformersDepth.ts, transformersSam.ts, modelRegistry.ts, index.ts} (+ tests for fake/postprocess)
src/core/db/{driver.ts, schema.ts, migrate.ts, ids.ts, repos/settings.ts, repos/presets.ts, repos/assets.ts, repos/projects.ts, index.ts} (+ tests via node:sqlite)
src/core/db/nodeDriver.ts            # test-only driver on node:sqlite
src/workers/{stereogram.worker.ts, sqlite.worker.ts, depth.worker.ts, wasmDriver.ts, idbSnapshot.ts}
src/app/lib/{workers.ts, imageio.ts, download.ts, hash.ts, cn.ts}
src/app/store/{index.ts, maskSlice.ts, renderSlice.ts, librarySlice.ts, settingsSlice.ts, uiSlice.ts}
src/app/components/ui/*             # button, slider, tabs, select, input, label, switch, dialog, tooltip, scroll-area, separator, toggle-group
src/app/components/{TopBar.tsx, Sidebar.tsx, Workspace.tsx, MaskPreview.tsx}
src/app/features/render/{RenderPanel.tsx, StereogramView.tsx, ParamsForm.tsx}
src/app/features/settings/{SettingsDialog.tsx, PresetsMenu.tsx}
src/app/features/library/{PatternGallery.tsx, MaskGallery.tsx, AssetCard.tsx, LibraryImportExport.tsx}
src/app/features/mask-text/{TextMaskPanel.tsx, canvasRasterizer.ts, fonts.ts}
src/app/features/mask-draw/{DrawPanel.tsx, DrawCanvas.tsx, tools.ts, brush.ts}
src/app/features/finishing/{FinishingPanel.tsx}
src/app/features/mask-obj/{ObjPanel.tsx, ObjViewport.tsx, bakeFromCamera.ts}
src/app/features/mask-depth/{DepthPanel.tsx, RoiEditor.tsx, DepthClip.tsx, ModelStatus.tsx}
scripts/{fetch-assets.mjs, gen-samples.mjs, fetch-models.mjs, lib/png.mjs, lib/manifest.mjs, lib/http.mjs}
public/assets/{patterns/, masks/, manifest.json}
public/models/                       # gitignored, filled by fetch-models
```

---

### Task 1: Scaffold

**Files:**
- Create: `package.json`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `eslint.config.js`, `.prettierrc`, `.gitignore`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/app/index.css`, `src/app/lib/cn.ts`, `README.md`, `src/core/smoke.test.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `test`, `test:watch`, `lint`, `format`, `serve`, `fetch-assets`, `gen-samples`, `fetch-models`.

- [x] **Step 1: Init package and install dependencies**

```bash
npm init -y
npm i react@^19 react-dom@^19 zustand@^5 comlink@^4.4 @sqlite.org/sqlite-wasm @huggingface/transformers@^4.3 three @react-three/fiber@^9 @react-three/drei@^10 perfect-freehand fast-png radix-ui lucide-react class-variance-authority clsx tailwind-merge
npm i -D vite@^7 @vitejs/plugin-react typescript@~5.9 vitest@^4 tailwindcss@^4 @tailwindcss/vite@^4 @types/react@^19 @types/react-dom@^19 @types/three @types/node eslint typescript-eslint eslint-plugin-react-hooks prettier
```

If `@vitejs/plugin-react@latest` refuses Vite 7 peer, install `@vitejs/plugin-react@^5`.

- [x] **Step 2: Write config files**

`package.json` scripts:
```json
{
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -p tsconfig.json --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint src scripts",
    "format": "prettier --write .",
    "serve": "python -m http.server 80 --directory dist",
    "fetch-assets": "node scripts/fetch-assets.mjs",
    "gen-samples": "node scripts/gen-samples.mjs",
    "fetch-models": "node scripts/fetch-models.mjs"
  }
}
```

`vite.config.ts`:
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm', '@huggingface/transformers'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'] },
});
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022", "lib": ["ES2023", "DOM", "DOM.Iterable", "WebWorker"],
    "module": "ESNext", "moduleResolution": "bundler", "jsx": "react-jsx",
    "strict": true, "verbatimModuleSyntax": true, "isolatedModules": true,
    "skipLibCheck": true, "noEmit": true, "resolveJsonModule": true,
    "types": ["vite/client", "node"],
    "paths": { "@/*": ["./src/*"] }, "baseUrl": "."
  },
  "include": ["src", "vite.config.ts", "vitest.config.ts"]
}
```
Add `resolve.alias: { '@': '/src' }` to both vite configs.

`.gitignore`: `node_modules/`, `dist/`, `public/models/`, `.cache/`, `*.local`.

`src/app/index.css`: `@import "tailwindcss";` plus CSS variables for theme tokens (dark UI by default).

`src/app/lib/cn.ts`: `export const cn = (...i: ClassValue[]) => twMerge(clsx(i))`.

`src/core/smoke.test.ts`: `it('runs', () => expect(1 + 1).toBe(2))`.

- [x] **Step 3: Run `npm test`, `npm run build`** — both pass, `dist/index.html` exists.

- [x] **Step 4: README** — purpose, `npm i`, `npm run fetch-assets`, `npm run fetch-models`, `npm run build`, `npm run serve` → http://localhost, browser support note.

- [x] **Step 5: Commit** `chore: scaffold vite react ts tailwind vitest`

---

### Task 2: Stereogram engine (`core/stereogram`) + minimal mask module

**Files:**
- Create: `src/core/mask/types.ts`, `src/core/mask/create.ts`, `src/core/mask/resize.ts`, `src/core/mask/convert.ts`, `src/core/mask/index.ts`
- Create: `src/core/stereogram/types.ts`, `prng.ts`, `separation.ts`, `link.ts`, `sources.ts`, `render.ts`, `presets.ts`, `index.ts`
- Test: `src/core/mask/resize.test.ts`, `src/core/stereogram/separation.test.ts`, `link.test.ts`, `render.test.ts`

**Interfaces (Produces):**
```ts
// core/mask/types.ts
export interface MaskBitmap { width: number; height: number; data: Uint8ClampedArray } // gray
export interface RgbaBitmap { width: number; height: number; data: Uint8ClampedArray } // RGBA
// core/mask/create.ts
export function createMask(width: number, height: number, fill = 0): MaskBitmap;
export function cloneMask(m: MaskBitmap): MaskBitmap;
// core/mask/resize.ts
export type FitMode = 'contain' | 'cover' | 'stretch';
export function resizeMask(m: MaskBitmap, w: number, h: number, method: 'nearest' | 'bilinear' = 'bilinear'): MaskBitmap;
export function fitMask(m: MaskBitmap, w: number, h: number, mode: FitMode = 'contain', bg = 0): MaskBitmap;
export function resizeRgba(img: RgbaBitmap, w: number, h: number): RgbaBitmap; // bilinear
// core/mask/convert.ts
export function maskFromRgba(img: RgbaBitmap): MaskBitmap; // luminance 0.299/0.587/0.114
export function maskToRgba(m: MaskBitmap): RgbaBitmap;

// core/stereogram/types.ts
export type RenderMode = 'random-dot' | 'pattern';
export type Viewing = 'parallel' | 'cross-eyed';
export interface StereogramParams {
  width: number; height: number;
  dpi: number; eyeSepInches: number; mu: number;
  mode: RenderMode; viewing: Viewing;
  invertDepth: boolean; depthMin: number; depthMax: number; // z range mapped from mask 0..255
  fit: FitMode;
  randomDot: { density: number; seed: number; colored: boolean; foreground: string; background: string; palette: string[] };
  pattern: { tileScale: number }; // tileW = round(s(0) * tileScale)
  helperDots: boolean;
}
export const DEFAULT_PARAMS: StereogramParams; // 800x600, 72dpi, 2.5in, mu 1/3, random-dot, parallel, depthMin 0, depthMax 1, contain, density .5, seed 1, mono #000/#fff, tileScale 1, helperDots true
// prng.ts
export function mulberry32(seed: number): () => number;
// separation.ts
export function eyeSeparationPx(dpi: number, eyeSepInches: number): number;
export function separation(z: number, E: number, mu: number): number;
// link.ts
export function linkScanline(depthRow: Float32Array, same: Int32Array, y: number, E: number, mu: number): void;
// sources.ts
export type PixelSource = (x: number, y: number, out: Uint8ClampedArray, o: number) => void;
export function randomDotSource(p: StereogramParams['randomDot']): PixelSource;
export function patternSource(tile: RgbaBitmap, tileW: number): PixelSource; // resamples tile to tileW
export function parseHexColor(hex: string): [number, number, number];
// render.ts
export function prepareDepth(mask: MaskBitmap, p: StereogramParams): Float32Array; // fitted, ranged, inverted, cross-eyed flipped, z in [0,1]
export function renderStereogram(mask: MaskBitmap, p: StereogramParams, pattern?: RgbaBitmap): RgbaBitmap;
export function drawHelperDots(out: RgbaBitmap, sepPx: number): void;
// presets.ts
export const PRESETS: { name: string; params: Partial<StereogramParams> }[]; // Screen 72dpi, Print 150dpi, Strong depth, Subtle depth
```

- [x] **Step 1: Tests for separation**

```ts
// separation.test.ts
import { separation, eyeSeparationPx } from './separation';
it('E for 72dpi, 2.5in = 180', () => expect(eyeSeparationPx(72, 2.5)).toBe(180));
it('s(0)=90 and s(1)=72 for paper defaults', () => {
  const E = 180, mu = 1 / 3;
  expect(separation(0, E, mu)).toBe(90);
  expect(separation(1, E, mu)).toBe(72);
});
it('is monotonically non-increasing in z', () => {
  let prev = Infinity;
  for (let z = 0; z <= 1; z += 0.01) { const s = separation(z, 180, 1 / 3); expect(s).toBeLessThanOrEqual(prev); prev = s; }
});
```

- [x] **Step 2: Run → fails (module missing).**

- [x] **Step 3: Implement `prng.ts`, `separation.ts`**

```ts
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const eyeSeparationPx = (dpi: number, inches: number) => Math.round(dpi * inches);
export const separation = (z: number, E: number, mu: number) => Math.round(((1 - mu * z) * E) / (2 - mu * z));
```

- [x] **Step 4: Tests for linking**

```ts
// link.test.ts
it('flat far plane links every pixel with period s(0)', () => {
  const w = 400, E = 180, mu = 1 / 3, s0 = separation(0, E, mu);
  const row = new Float32Array(w); const same = new Int32Array(w);
  linkScanline(row, same, 0, E, mu);
  for (let x = 0; x + s0 < w; x++) expect(same[x]).toBe(x + s0);
});
it('same[x] >= x always (links point right)', ...random depth row...);
it('near step region has period s(1)', () => {
  // row: 0 for x<150 and x>=250, 1 in [150,250)
  // for x in [190, 200): same[x] === x + separation(1,E,mu)
});
it('hidden surface: pixels behind a near spike are not linked across it', () => {
  // row all 0 except x=200..202 = 1. Then for x in [200-s0+1, 200) with x+s0 > 202 the far link is blocked; expect same[x]===x OR same[x] consistent with near spike; concretely no pixel x<200 has same[x] in (200,203) besides valid spike links; and spike pixels link with s(1).
});
```

- [x] **Step 5: Implement `link.ts`** (TIW algorithm, verbatim):

```ts
export function linkScanline(depthRow: Float32Array, same: Int32Array, y: number, E: number, mu: number): void {
  const maxX = depthRow.length;
  for (let x = 0; x < maxX; x++) same[x] = x;
  for (let x = 0; x < maxX; x++) {
    const z = depthRow[x];
    const s = separation(z, E, mu);
    let left = x - ((s + (s & y & 1)) >> 1);
    let right = left + s;
    if (left < 0 || right >= maxX) continue;
    let visible = true, t = 1, zt = 0;
    do {
      zt = z + (2 * (2 - mu * z) * t) / (mu * E);
      visible = depthRow[left] < zt && depthRow[right] < zt;
      t++;
    } while (visible && zt < 1);
    if (!visible) continue;
    let l = same[left];
    while (l !== left && l !== right) {
      if (l < right) { left = l; l = same[left]; }
      else { same[left] = right; left = right; l = same[left]; right = l; }
    }
    same[left] = right;
  }
}
```

- [x] **Step 6: Tests for render**

```ts
it('random-dot output is deterministic for a seed and differs for another', ...);
it('pattern mode with flat mask reproduces tile with period tileW across full row', () => {
  // 4x2 tile of distinct colours; params width 200; expect out[x] == out[x+tileW] for all x, and out[0..tileW) == resampled tile row
});
it('far-plane pixels repeat with period s(0) in random-dot mode', ...);
it('prepareDepth applies fit contain, depth range and inversion', () => { /* 2x2 mask into 4x2 → centered, values*range */ });
it('cross-eyed flips z', ...);
```

- [x] **Step 7: Implement `sources.ts`, `render.ts`, `presets.ts`, `mask/*`**

Render core:
```ts
export function renderStereogram(mask, p, pattern?) {
  const { width: w, height: h } = p;
  const E = eyeSeparationPx(p.dpi, p.eyeSepInches);
  const depth = prepareDepth(mask, p);
  const s0 = separation(0, E, p.mu);
  const source = p.mode === 'pattern' && pattern
    ? patternSource(pattern, Math.max(2, Math.round(s0 * p.pattern.tileScale)))
    : randomDotSource(p.randomDot);
  const out = new Uint8ClampedArray(w * h * 4);
  const same = new Int32Array(w); const row = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    row.set(depth.subarray(y * w, (y + 1) * w));
    linkScanline(row, same, y, E, p.mu);
    const base = y * w;
    for (let x = w - 1; x >= 0; x--) {
      const o = (base + x) * 4;
      if (same[x] === x) source(x, y, out, o);
      else { const q = (base + same[x]) * 4; out[o] = out[q]; out[o+1] = out[q+1]; out[o+2] = out[q+2]; out[o+3] = 255; }
    }
  }
  const img = { width: w, height: h, data: out };
  if (p.helperDots) drawHelperDots(img, s0);
  return img;
}
```
`prepareDepth`: `fitMask(mask, w, h, p.fit, 0)` → `z = depthMin + (depthMax - depthMin) * v/255`; if `invertDepth` then `z = depthMax + depthMin - z`... simpler: `v' = invert ? 255 - v : v` before ranging; if `viewing === 'cross-eyed'` then `z = 1 - z`. Clamp [0,1].

`randomDotSource`: one `mulberry32(seed)` per source; mono: `rng() < density ? fg : bg`; colored: pick `palette[floor(rng()*len)]` (or bg with prob 1-density).

`patternSource`: `tileH = max(1, round(tile.height * tileW / tile.width))`; `scaled = resizeRgba(tile, tileW, tileH)`; sample `((x % tileW) + tileW) % tileW`, `y % tileH`.

`drawHelperDots`: two filled circles radius 5 at `(w/2 ± sep/2, 24)` black with 2px white ring.

- [x] **Step 8: Run all tests → pass. Commit** `feat(core): stereogram engine with hidden-surface linking`

---

### Task 3: App shell, store, stereogram worker, render panel with live preview

**Files:**
- Create: `src/workers/stereogram.worker.ts`, `src/app/lib/workers.ts`, `src/app/lib/imageio.ts`, `src/app/lib/download.ts`
- Create: `src/app/store/{index.ts,maskSlice.ts,renderSlice.ts,uiSlice.ts}`
- Create: `src/app/components/ui/{button,slider,tabs,select,input,label,switch,dialog,tooltip,scroll-area,separator,toggle-group}.tsx`
- Create: `src/app/components/{TopBar,Sidebar,Workspace,MaskPreview}.tsx`, `src/app/features/render/{RenderPanel,StereogramView,ParamsForm}.tsx`
- Modify: `src/app/App.tsx`
- Test: `src/core/stereogram/testMask.test.ts` (procedural test mask generator lives in `core/mask/procedural.ts`)

**Interfaces:**
- Consumes: `renderStereogram`, `DEFAULT_PARAMS`, `MaskBitmap`.
- Produces:
```ts
// core/mask/procedural.ts
export function proceduralMask(kind: 'sphere' | 'cone' | 'ripples' | 'steps' | 'saddle' | 'donut', w: number, h: number): MaskBitmap;
// workers/stereogram.worker.ts (comlink-exposed)
export interface StereogramApi { render(mask: MaskBitmap, params: StereogramParams, pattern?: RgbaBitmap): Promise<RgbaBitmap> }
// app/lib/workers.ts
export const stereogramWorker: Remote<StereogramApi>; // singleton
// app/lib/imageio.ts
export async function fileToRgba(file: Blob): Promise<RgbaBitmap>;      // createImageBitmap + OffscreenCanvas
export function rgbaToImageData(img: RgbaBitmap): ImageData;
export function drawMaskToCanvas(canvas: HTMLCanvasElement, m: MaskBitmap): void;
export async function rgbaToPngBlob(img: RgbaBitmap): Promise<Blob>;   // canvas.convertToBlob
export async function makeThumb(img: RgbaBitmap | MaskBitmap, size: number): Promise<Uint8Array>; // PNG bytes
// app/lib/download.ts
export function downloadBytes(bytes: Uint8Array | Blob, filename: string, mime: string): void;
// store
interface MaskSlice { mask: MaskBitmap | null; maskName: string; setMask(m: MaskBitmap, name?: string): void; }
interface RenderSlice { params: StereogramParams; pattern: RgbaBitmap | null; patternId: string | null; preview: RgbaBitmap | null; rendering: boolean;
  setParams(p: Partial<StereogramParams>): void; setPattern(img: RgbaBitmap | null, id: string | null): void; requestPreview(): void; renderFull(): Promise<RgbaBitmap>; }
interface UiSlice { activeTool: 'text' | 'draw' | 'obj' | 'depth' | 'library' | 'finishing'; view: 'stereogram' | 'mask' | 'split'; setTool; setView }
```

- [x] **Step 1: Test `proceduralMask`** — sphere: centre 255, corners 0; steps: monotonic per band. Implement.
- [x] **Step 2: Worker + comlink singleton**

```ts
// stereogram.worker.ts
import { expose } from 'comlink';
import { renderStereogram } from '@/core/stereogram';
expose({ render: (mask, params, pattern) => renderStereogram(mask, params, pattern) });
// workers.ts
import { wrap } from 'comlink';
export const stereogramWorker = wrap<StereogramApi>(new Worker(new URL('../../workers/stereogram.worker.ts', import.meta.url), { type: 'module' }));
```

- [x] **Step 3: Store** — Zustand `create<Store>()((...a) => ({...maskSlice(...a), ...renderSlice(...a), ...uiSlice(...a)}))`. `requestPreview` debounces 120 ms, renders at `min(1, 640/width)` scale (scale width/height/dpi together so separations stay proportional) and stores `preview`. `renderFull` renders at full params.

- [x] **Step 4: UI** (load `frontend-design:frontend-design` first). Layout: `TopBar` (app name, view toggle, Export PNG button), `Sidebar` (tool tabs icons: Type, Brush, Box, Image, Library, SlidersHorizontal), `Workspace` (center canvas: StereogramView or MaskPreview or split), right `RenderPanel` with `ParamsForm` (size presets, dpi, eye separation, depth range dual slider, mode toggle, seed/density/colour, tile scale, viewing, helper dots, invert). Initial mask = `proceduralMask('sphere', 800, 600)`.

- [x] **Step 5: Verify manually** `npm run dev` → live random-dot preview updates on slider drag; Export PNG downloads full render. `npm test`, `npm run build` pass.
- [x] **Step 6: Commit** `feat(app): shell, store, worker-backed live stereogram preview`

---

### Task 4: `core/db` + sqlite worker + settings/presets UI

**Files:**
- Create: `src/core/db/{driver.ts,schema.ts,migrate.ts,ids.ts,nodeDriver.ts,index.ts}`, `src/core/db/repos/{settings.ts,presets.ts,assets.ts,projects.ts}`
- Create: `src/workers/{sqlite.worker.ts,wasmDriver.ts,idbSnapshot.ts}`, `src/app/store/settingsSlice.ts`, `src/app/features/settings/{SettingsDialog,PresetsMenu}.tsx`
- Test: `src/core/db/migrate.test.ts`, `repos/*.test.ts`

**Interfaces (Produces):**
```ts
// driver.ts
export type SqlValue = string | number | null | Uint8Array;
export interface SqlDriver {
  run(sql: string, bind?: SqlValue[]): void;
  all<T = Record<string, SqlValue>>(sql: string, bind?: SqlValue[]): T[];
  transaction<T>(fn: () => T): T;
}
// schema.ts
export const SCHEMA_VERSION = 1;
export const MIGRATIONS: Record<number, string[]>; // version → statements
// migrate.ts
export function migrate(db: SqlDriver): { from: number; to: number };
// ids.ts
export function newId(prefix: 'msk' | 'pat' | 'prj' | 'pre'): string; // prefix_ + 16 hex chars (crypto.getRandomValues)
// repos/settings.ts
export class SettingsRepo { constructor(db: SqlDriver); get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void; all(): Record<string, unknown>; }
// repos/presets.ts
export interface PresetRow { id: string; name: string; params: string; created_at: number; updated_at: number }
export class PresetsRepo { list(): PresetRow[]; save(name: string, params: object, id?: string): PresetRow; remove(id: string): void; }
// repos/assets.ts
export type AssetKind = 'masks' | 'patterns';
export interface AssetRow { id: string; name: string; width: number; height: number; mime: string; bytes: Uint8Array; thumb: Uint8Array | null;
  source: string; source_params: string | null; tags: string; favourite: number; origin: 'user' | 'bundled' | 'imported'; attribution: string | null; hash: string; created_at: number; updated_at: number }
export type AssetInput = Omit<AssetRow, 'id' | 'created_at' | 'updated_at'> & { id?: string };
export interface AssetQuery { text?: string; tag?: string; favourite?: boolean; origin?: AssetRow['origin']; limit?: number; offset?: number }
export class AssetRepo { constructor(db: SqlDriver, kind: AssetKind);
  list(q?: AssetQuery): Omit<AssetRow, 'bytes'>[]; get(id: string): AssetRow | null; findByHash(hash: string): string | null;
  insert(a: AssetInput): AssetRow; update(id: string, patch: Partial<Pick<AssetRow, 'name' | 'tags' | 'favourite' | 'bytes' | 'thumb' | 'width' | 'height' | 'hash'>>): void; remove(id: string): void; count(): number; }
// repos/projects.ts
export interface ProjectRow { id: string; name: string; mask_id: string | null; pattern_id: string | null; params: string; created_at: number; updated_at: number }
export class ProjectsRepo { list(): ProjectRow[]; save(p: Omit<ProjectRow,'created_at'|'updated_at'>): void; remove(id: string): void }
// index.ts
export class Library { constructor(db: SqlDriver); settings: SettingsRepo; presets: PresetsRepo; masks: AssetRepo; patterns: AssetRepo; projects: ProjectsRepo; }
// workers/sqlite.worker.ts — exposed via comlink
export interface DbApi {
  init(): Promise<{ persistence: 'opfs' | 'memory' }>;
  settingsGet(key: string): Promise<unknown>; settingsSet(key: string, value: unknown): Promise<void>; settingsAll(): Promise<Record<string, unknown>>;
  presetsList(): Promise<PresetRow[]>; presetsSave(name: string, params: object, id?: string): Promise<PresetRow>; presetsRemove(id: string): Promise<void>;
  assetsList(kind: AssetKind, q?: AssetQuery): Promise<Omit<AssetRow,'bytes'>[]>; assetsGet(kind, id): Promise<AssetRow | null>; assetsFindByHash(kind, hash): Promise<string | null>;
  assetsInsert(kind, a: AssetInput): Promise<AssetRow>; assetsUpdate(kind, id, patch): Promise<void>; assetsRemove(kind, id): Promise<void>;
  projectsList(); projectsSave(p); projectsRemove(id);
  exportDatabase(): Promise<Uint8Array>; importDatabase(bytes: Uint8Array): Promise<{ masks: number; patterns: number; presets: number }>;
}
```

Schema v1 statements (MIGRATIONS[1]):
```sql
CREATE TABLE schema_version (version INTEGER NOT NULL);
INSERT INTO schema_version VALUES (0);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE presets (id TEXT PRIMARY KEY, name TEXT NOT NULL, params TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE masks (id TEXT PRIMARY KEY, name TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL, thumb BLOB,
  source TEXT NOT NULL, source_params TEXT, tags TEXT NOT NULL DEFAULT '', favourite INTEGER NOT NULL DEFAULT 0, origin TEXT NOT NULL DEFAULT 'user',
  attribution TEXT, hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE patterns (...identical columns...);
CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, mask_id TEXT, pattern_id TEXT, params TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
```
`migrate` reads `schema_version` (0 if table missing), applies `MIGRATIONS[v+1..SCHEMA_VERSION]` in a transaction, sets version.

- [x] **Step 1: Tests** (`nodeDriver.ts` wraps `node:sqlite` `DatabaseSync`; `all` uses `prepare(sql).all(...bind)`, `run` uses `prepare(sql).run(...bind)`, `transaction` wraps BEGIN/COMMIT/ROLLBACK):
  - migrate from empty → version 1, idempotent second call.
  - settings round-trip JSON values; `get` fallback.
  - presets save/list/remove, updated_at changes on re-save.
  - assets insert/get/list filters (text LIKE on name/tags, favourite, origin), `findByHash`, duplicate hash → throws, `list` omits bytes, update tags.
  - projects save/list/remove.
- [x] **Step 2: Implement `core/db`** until green.
- [x] **Step 3: Worker** `sqlite.worker.ts`:

```ts
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
const sqlite3 = await sqlite3InitModule();
let persistence: 'opfs' | 'memory' = 'memory'; let db; let poolUtil;
try { poolUtil = await sqlite3.installOpfsSAHPoolVfs({ name: 'magiceye', initialCapacity: 4 }); db = new poolUtil.OpfsSAHPoolDb('/library.sqlite3'); persistence = 'opfs'; }
catch { db = new sqlite3.oo1.DB(':memory:'); const snap = await idbLoad(); if (snap) deserializeInto(sqlite3, db, snap); }
```
`wasmDriver.ts` implements `SqlDriver` over `oo1.DB` (`db.exec({ sql, bind, rowMode: 'object', returnValue: 'resultRows' })`, `db.transaction(fn)`). In memory mode every write method schedules `idbSave(sqlite3.capi.sqlite3_js_db_export(db))` debounced 500 ms. `exportDatabase` = `sqlite3_js_db_export(db.pointer)`. `importDatabase(bytes)`: open temp `new sqlite3.oo1.DB()` + deserialize (`sqlite3.wasm.allocFromTypedArray`, `capi.sqlite3_deserialize(db, 'main', p, n, n, SQLITE_DESERIALIZE_FREEONCLOSE | SQLITE_DESERIALIZE_RESIZEABLE)`), `migrate` it, copy `masks`/`patterns`/`presets` rows with `INSERT OR IGNORE`-semantics through the repos (`findByHash` skip), close temp.

- [x] **Step 4: Settings slice + UI.** On app start `dbApi.init()` → toast if `memory` ("Persistence unavailable: library kept in IndexedDB snapshot"). Persist `params` (debounced) to settings key `render.params`; restore on load. `PresetsMenu` in RenderPanel: built-in `PRESETS` + saved presets; save/delete. `SettingsDialog`: default output size, default dpi, theme, ML model choice (used later), "Reset library" (danger, confirm).
- [x] **Step 5: Verify** reload keeps params (Chromium). `npm test` green. Commit `feat(db): sqlite-wasm library with OPFS persistence, settings and presets`

---

### Task 5: Asset scripts, committed assets, pattern gallery + pattern mode

**Files:**
- Create: `scripts/lib/{http.mjs,png.mjs,manifest.mjs,jpeg.mjs}`, `scripts/fetch-assets.mjs`, `scripts/gen-samples.mjs`, `scripts/lib/png.test.mjs`, `scripts/lib/manifest.test.mjs`, `NOTICE`
- Create: `public/assets/manifest.json`, `public/assets/patterns/*.jpg|png`, `public/assets/masks/*.jpg|png`
- Create: `src/app/store/librarySlice.ts`, `src/app/features/library/{PatternGallery,AssetCard}.tsx`, `src/app/lib/hash.ts`, `src/app/lib/bundled.ts`

**Interfaces:**
```ts
// manifest entry
interface ManifestEntry { id: string; kind: 'pattern' | 'mask'; name: string; file: string; mime: string; width: number; height: number; sha256: string;
  origin: 'esb' | 'sample'; attribution?: string; rating?: number; sourceUrl?: string }
// scripts/lib/png.mjs
export function encodePng({ width, height, channels /*1|3|4*/, data /*Uint8Array*/ }): Uint8Array; // zlib deflateSync, filter 0
export function crc32(bytes): number;
// scripts/lib/jpeg.mjs
export function jpegSize(bytes): { width, height } | null; // scan SOFn markers
// scripts/lib/manifest.mjs
export function loadManifest(path): ManifestEntry[]; export function upsert(entries, entry): ManifestEntry[]; export function saveManifest(path, entries): void;
// scripts/lib/http.mjs
export async function fetchWithRetry(url, { retries = 6, baseDelayMs = 800 }): Promise<Uint8Array>; // retry on 5xx/network, exponential backoff
// app/lib/hash.ts
export async function sha256Hex(bytes: Uint8Array): Promise<string>;
// app/lib/bundled.ts
export async function importBundledAssets(db: Remote<DbApi>, onProgress?: (done: number, total: number) => void): Promise<void>; // idempotent by hash; runs once per session when settings 'bundled.importedVersion' < manifest.version
```

- [x] **Step 1: Tests** for `encodePng` (signature bytes, IHDR dims, CRC of IHDR matches known value for 1x1), `crc32('IEND')===0xAE426082`, `jpegSize` on a hand-built minimal SOF0 header, manifest `upsert` replaces by id and keeps others.
- [x] **Step 2: Implement libs + `gen-samples.mjs`**: masks 512×512 (`sphere, cone, ripples, steps, saddle, donut`, same formulas as `core/mask/procedural.ts`, gray PNG), patterns 128×128 RGB PNG (`noise, plasma, diagonal-stripes, checker-noise, dots, marble`) each guaranteeing per-row variation (add per-pixel hashed jitter ±8). Writes into `public/assets/{masks,patterns}/sample-*.png` and upserts manifest with `origin:'sample'`.
- [x] **Step 3: Implement `fetch-assets.mjs`**: download `.../highRated/2.json.gz` (patterns) and `1.json.gz` (masks), `zlib.gunzipSync`, JSON parse. Patterns: all entries; masks: sort by `R` desc, take 30. For each: skip if file exists; GET `https://s3.amazonaws.com/easystereogrambuilder-prod/data/gallery/{type}/{id}/f.jpg` (`type` 2 for patterns, 1 for masks) with retry; write `public/assets/{patterns|masks}/esb-{id}.jpg`; manifest entry `{ id:'esb-p-{id}'|'esb-m-{id}', name: N, attribution: 'easystereogrambuilder.com user ' + U, rating: R, sourceUrl, sha256, width/height via jpegSize }`. Concurrency 4. Print summary. Write `NOTICE` (assets originate from easystereogrambuilder.com user gallery; provided as sample content; remove on request).
- [x] **Step 4: Run `npm run gen-samples && npm run fetch-assets`**; inspect a few files; commit assets.
- [x] **Step 5: App**: `librarySlice` (`patterns: AssetSummary[]`, `refreshPatterns()`, `usePattern(id)` loads bytes → `fileToRgba` → `setPattern`), `importBundledAssets` on startup after `init` (thumbs via `makeThumb`, 96 px), `PatternGallery` in the Library tab: search box, grid of `AssetCard` (thumb, name, favourite star, menu: use / rename / delete / export), drop-zone + "Add pattern" file input (`origin:'user'`). Selecting a pattern switches `params.mode` to `'pattern'`. RenderPanel shows current pattern chip.
- [x] **Step 6: Verify** pattern stereogram renders; `npm test`; commit `feat(assets): fetch reference patterns/masks, procedural samples, pattern gallery`

---

### Task 6: PNG codec + text mask producer

**Files:**
- Create: `src/core/png/{crc32.ts,chunks.ts,codec.ts,index.ts}` (+ tests), `src/core/text/{types.ts,layout.ts,distance.ts,depthStyle.ts,index.ts}` (+ tests), `src/app/features/mask-text/{TextMaskPanel.tsx,canvasRasterizer.ts,fonts.ts}`

**Interfaces:**
```ts
// core/png
export function encodeMaskPng(m: MaskBitmap): Uint8Array;                    // fast-png, channels 1, depth 8
export function encodeDepthPng16(d: { width; height; data: Uint16Array }): Uint8Array;
export function encodeRgbaPng(img: RgbaBitmap): Uint8Array;
export function decodePngToMask(bytes: Uint8Array): MaskBitmap;               // any channels/depth → gray 8-bit
export function decodePngToRgba(bytes: Uint8Array): RgbaBitmap;
export function addTextChunk(png: Uint8Array, keyword: string, text: string): Uint8Array; // insert tEXt before IEND
export function readTextChunks(png: Uint8Array): Record<string, string>;
// core/text
export interface TextLayoutOptions { fontSize: number; lineHeight: number /*multiplier*/; letterSpacing: number; align: 'left' | 'center' | 'right'; padding: number }
export interface LaidOutLine { text: string; x: number; baselineY: number; width: number }
export function layoutText(text: string, o: TextLayoutOptions, measure: (line: string) => number): { lines: LaidOutLine[]; width: number; height: number };
export function distanceTransform(mask: MaskBitmap, threshold = 128): Float32Array; // Euclidean distance from each inside pixel to nearest outside pixel (0 outside)
export type DepthStyle = { kind: 'flat'; level: number } | { kind: 'gradient'; direction: 'vertical' | 'horizontal'; from: number; to: number } | { kind: 'bevel'; radius: number; profile: 'linear' | 'round'; plateau: number /*0..255 max*/ };
export function applyDepthStyle(binary: MaskBitmap, style: DepthStyle): MaskBitmap;
// app/features/mask-text/canvasRasterizer.ts
export function rasterizeText(text: string, font: { family: string; weight: number; italic: boolean }, o: TextLayoutOptions, size: { width: number; height: number }, fit: boolean): MaskBitmap;
```

- [x] **Step 1: PNG tests**: encode→decode round-trip mask; 16-bit depth PNG decodes to 8-bit correctly scaled; `addTextChunk` then `readTextChunks` returns keyword; CRC of inserted chunk valid (decode still succeeds via fast-png). Implement.
- [x] **Step 2: Text tests**: `layoutText` with measure = `0.5*fontSize*len`: 2 lines centre-aligned → x offsets symmetric, height = padding*2 + 2*fontSize*lineHeight; `distanceTransform` on 7×7 with 5×5 filled block → centre 3, edge pixels 1, outside 0; bevel linear radius 3 → centre 255, edge 85; flat → all inside = level; gradient vertical from 255 to 0 → top rows brighter. Implement (Felzenszwalb 1D squared EDT along columns then rows).
- [x] **Step 3: Panel** (design skill): textarea, font family select (curated list + `navigator.fonts?.query()`/`queryLocalFonts` when available, plus bundled `Inter` via `@fontsource-variable/inter`), weight/italic, size, line height, letter spacing (`ctx.letterSpacing`), align, "fit to canvas" toggle, depth style controls, live mask preview. "Apply" → `setMask(mask, 'Text: …')` with `source:'text'` metadata kept in store for later saving.
- [x] **Step 4: Verify, test, commit** `feat(text): text mask producer with flat/gradient/bevel depth styles`

---

### Task 7: Drawing editor

**Files:**
- Create: `src/core/mask/draw.ts`, `src/core/mask/history.ts` (+ tests), `src/app/features/mask-draw/{DrawPanel,DrawCanvas}.tsx`, `tools.ts`, `brush.ts`

**Interfaces:**
```ts
// core/mask/draw.ts
export function floodFill(m: MaskBitmap, x: number, y: number, value: number, tolerance: number): Rect | null; // returns dirty rect
export function fillRect(m, x0, y0, x1, y1, value): Rect;
export function fillEllipse(m, cx, cy, rx, ry, value): Rect;
export function fillPolygon(m, pts: {x:number;y:number}[], value): Rect;   // even-odd scanline
export function drawGradient(m, g: { type: 'linear' | 'radial'; x0; y0; x1; y1; from: number; to: number; region?: Rect }): Rect;
export interface Rect { x: number; y: number; w: number; h: number }
export function unionRect(a: Rect | null, b: Rect | null): Rect | null;
// core/mask/history.ts
export class MaskHistory { constructor(limit = 50); begin(m: MaskBitmap): void; commit(m: MaskBitmap, dirty: Rect): void; undo(m: MaskBitmap): boolean; redo(m: MaskBitmap): boolean; canUndo: boolean; canRedo: boolean }
// stores {rect, before, after} patches copied from dirty rect
```

- [x] **Step 1: Tests** for each draw op (pixel checks + returned rect), floodFill tolerance (stops at |Δ|>tol), history undo/redo restore exact pixels and cap.
- [x] **Step 2: Implement.**
- [x] **Step 3: UI** (design skill): `DrawCanvas` renders mask to a `<canvas>` scaled with zoom/pan (wheel zoom, space+drag / middle-drag pan). Tools: brush, eraser (brush with value 0), gradient, rect, ellipse, polygon, fill, smudge (local blur brush via `ctx.filter`), picker. Brush: pointer events with pressure → `perfect-freehand` `getStroke(points, { size, thinning: 0.4, smoothing: 0.5, streamline: 0.5, simulatePressure: !pressure })`, polygon filled on an offscreen canvas in gray `value` with `globalAlpha=opacity`; hardness<1 → `filter: blur(size*(1-hardness)/2)`; composite `source-over` for brush; result read back only for the dirty rect into `MaskBitmap`; push to `MaskHistory`. Shortcuts: B brush, E eraser, G gradient, R rect, O ellipse, P polygon, F fill, [ ] size, Ctrl+Z/Y, X swap value. Canvas size controls + "New blank mask". Live preview updates via `setMask` throttled.
- [x] **Step 4: Verify manually, test, commit** `feat(draw): canvas mask editor with brushes, shapes, fill, undo`

---

### Task 8: Finishing/compose, mask export/import, mask library

**Files:**
- Create: `src/core/mask/ops.ts`, `src/core/mask/compose.ts` (+ tests), `src/app/features/finishing/FinishingPanel.tsx`, `src/app/features/library/MaskGallery.tsx`, modify `librarySlice.ts`, `maskSlice.ts`

**Interfaces:**
```ts
// ops.ts
export function levels(m, o: { inBlack: number; inWhite: number; outBlack: number; outWhite: number; gamma: number }): MaskBitmap;
export function invertMask(m): MaskBitmap;
export function threshold(m, t: number): MaskBitmap;
export function blurMask(m, radius: number): MaskBitmap;                 // 3× box blur separable
export function feather(m, radius: number): MaskBitmap;                  // min(m, 255*blur(m>0))  – soft edges, interior intact
export function flipMask(m, axis: 'x' | 'y'): MaskBitmap;
export function histogram(m): Uint32Array; // 256 bins
export function autoLevels(m, clipPercent = 0.5): MaskBitmap;
// compose.ts
export type ComposeMode = 'max' | 'min' | 'replace' | 'add' | 'subtract';
export function compose(base: MaskBitmap, layer: MaskBitmap, o: { mode: ComposeMode; dx: number; dy: number; opacity: number }): MaskBitmap;
// maskSlice additions
layers: { id: string; name: string; mask: MaskBitmap; mode: ComposeMode; dx: number; dy: number; opacity: number; visible: boolean }[];
addLayer(mask, name); updateLayer(id, patch); removeLayer(id); flattenLayers(): MaskBitmap; // composed onto base in order
finishing: { levels; blur; feather; invert; thresholdOn; threshold; flipX; flipY }; setFinishing(patch); effectiveMask(): MaskBitmap  // memoised: flatten → finishing ops
```

- [x] **Step 1: Tests**: levels identity/gamma; invert; threshold; blur preserves mean of a constant image and spreads a spike symmetrically; feather leaves interior 255; compose each mode with offset and opacity; histogram sums to pixel count.
- [x] **Step 2: Implement.**
- [x] **Step 3: UI**: `FinishingPanel` (sliders for levels/gamma/blur/feather, invert, threshold, flips, histogram sparkline, "Bake" applies finishing into base and resets controls); layers list (compose mode, offset nudge, opacity, visibility, reorder, delete). Render uses `effectiveMask()`. Mask export: PNG download (`encodeMaskPng`) + "Save to library" (`assetsInsert('masks', {...source, source_params})`). `MaskGallery` in Library tab (same `AssetCard`), "Use" sets mask, "Add as layer", import PNG/JPG via drop/file → `maskFromRgba`. Drag-drop image anywhere onto workspace → import as mask layer.
- [x] **Step 4: Verify, test, commit** `feat(mask): finishing ops, layer compose, mask library and PNG export/import`

---

### Task 9: OBJ import & depth bake

**Files:**
- Create: `src/core/obj/{parse.ts,normalize.ts,rasterize.ts,bake.ts,index.ts}` (+ tests), `src/app/features/mask-obj/{ObjPanel,ObjViewport}.tsx`, `bakeFromCamera.ts`

**Interfaces:**
```ts
export interface ObjMesh { positions: Float32Array; indices: Uint32Array; bounds: { min: [number,number,number]; max: [number,number,number] } }
export function parseObj(text: string): ObjMesh;   // v, f (a, a/b, a/b/c, a//c, negative idx, ngon fan). Ignores other lines. Throws if no faces.
export function normalizeMesh(m: ObjMesh): ObjMesh; // centre at origin, longest side = 1
export function rasterizeDepth(m: ObjMesh, viewProj: Float32Array /*16, column-major*/, width: number, height: number): Float32Array; // NDC z per pixel, +Infinity = empty; nearest wins
export function depthBufferToMask(z: Float32Array, width: number, height: number, o: { near?: number; far?: number; perspective?: { near: number; far: number }; invert?: boolean }): { mask: MaskBitmap; autoNear: number; autoFar: number };
// perspective: linearise zNdc → eye depth before ranging. near/far default to min/max of finite values.
```

- [x] **Step 1: Tests**: parse cube OBJ (8 v, 6 quad faces → 12 tris), negative indices, `f 1/1/1 2/2/2 3/3/3`, ngon fan count; normalize bounds; rasterize a unit quad facing an ortho camera → centre pixel finite, corner outside empty; nearer triangle wins; `depthBufferToMask` maps nearest → 255, farthest → 1+ (never 0 for covered pixels; empty → 0).
- [x] **Step 2: Implement** (edge-function triangle rasterizer with top-left rule, bbox-clipped; back-face culling off).
- [x] **Step 3: UI**: drop/open `.obj` → parse in a worker-less path (parse is fast; if > 2 MB run in stereogram worker via new `parseObj` method). `ObjViewport` (r3f `Canvas`, `OrbitControls`, ortho camera default with perspective toggle, mesh shown with `MeshNormalMaterial`, grid). Bake: read `camera.projectionMatrix × camera.matrixWorldInverse` → `rasterizeDepth` at output size (in worker: add `bakeObj(mesh, viewProj, w, h, opts)` to `StereogramApi`), sliders near/far (auto by default), invert, preview, "Bake to mask". Mesh normalised; `Rotate 90°` buttons.
- [x] **Step 4: Verify with a real OBJ, test, commit** `feat(obj): OBJ import, 3D viewport and depth bake`

---

### Task 10: ML depth (models script, depth worker, ROI + clip UI, mock mode)

**Files:**
- Create: `scripts/fetch-models.mjs`, `src/core/depth/{types.ts,fake.ts,postprocess.ts,transformersDepth.ts,modelRegistry.ts,index.ts}` (+ tests for fake/postprocess), `src/workers/depth.worker.ts`, `src/app/features/mask-depth/{DepthPanel,RoiEditor,DepthClip,ModelStatus}.tsx`

**Interfaces:**
```ts
export interface DepthMap { width: number; height: number; data: Float32Array } // relative inverse depth, larger = nearer, unnormalised
export type Progress = { file: string; loaded: number; total: number } | { status: 'ready' | 'loading' | 'error'; message?: string };
export interface DepthEstimator { load(onProgress: (p: Progress) => void): Promise<void>; estimate(img: RgbaBitmap): Promise<DepthMap>; dispose(): void }
export class FakeDepthEstimator implements DepthEstimator {} // radial falloff × luminance
export function normalizeDepth(d: DepthMap): DepthMap; // 0..1 by min/max
export function depthToMask(d: DepthMap, o: { near: number; far: number; invert: boolean; background?: MaskBitmap | null /*binary; 0 → force 0*/ }): MaskBitmap; // value = clamp((v - far) / (near - far)) * 255 with v normalised; if far >= near swap
export function depthHistogram(d: DepthMap): Uint32Array;
export interface ModelSpec { id: string; kind: 'depth' | 'sam'; label: string; repo: string; files: string[]; sizeMb: number }
export const MODELS: ModelSpec[]; // depth-anything-v2-small (q4f16, fp16), depth-anything-v2-base (q4f16), slimsam-77-uniform (quantized, fp16)
export function modelBaseUrl(): string; // new URL('models/', document.baseURI or self.location)
// TransformersDepthEstimator(repo, { dtype, device })
//  env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = modelBaseUrl(); env.backends.onnx.wasm.wasmPaths = modelBaseUrl() + 'ort/';
//  pipeline('depth-estimation', repo, { dtype, device, progress_callback })
//  estimate: RawImage from rgba → out.predicted_depth (Tensor dims [H,W]) → DepthMap (resized bilinear to image size)
// depth.worker.ts (comlink): loadDepth(modelId, device), estimateDepth(img): Promise<DepthMap>, status(), and (Task 11) loadSam, setSamImage, segment
```

- [x] **Step 1: `fetch-models.mjs`**: for each `MODELS` entry download from `https://huggingface.co/{repo}/resolve/main/{file}` to `public/models/{repo}/{file}` (config.json, preprocessor_config.json, onnx/model_q4f16.onnx, onnx/model_fp16.onnx; base: onnx/model_q4f16.onnx; slimsam: config.json, preprocessor_config.json, onnx/vision_encoder_quantized.onnx, onnx/prompt_encoder_mask_decoder_quantized.onnx, plus fp16 pair). Resume/skip existing by size; progress bar; copy `node_modules/onnxruntime-web/dist/*.wasm` and `*.mjs` into `public/models/ort/`; write `public/models/manifest.json` `{ models: [{id, files:[{path,size}]}], ort: true, fetchedAt }`. Flags: `--base` include Base, `--all` everything.
- [x] **Step 2: Tests** for `normalizeDepth`, `depthToMask` (near/far clip, swap, invert, background mask forcing 0), `FakeDepthEstimator` shape.
- [x] **Step 3: Implement** core + worker. WebGPU: `'gpu' in navigator` in worker → `device:'webgpu'` else `'wasm'`; fall back to wasm on error. Cache: `Map<hash(image bytes)+modelId, DepthMap>` in worker.
- [x] **Step 4: UI** (design skill): `DepthPanel` steps: (1) import image (file/paste/drop); (2) ROI: `RoiEditor` with rect crop handles and lasso (polygon) — crop applies before inference, lasso becomes `background` mask; (3) model select (Small/Base, dtype) + `ModelStatus` (shows "Models not found — run `npm run fetch-models`" when `models/manifest.json` 404s; progress bars while loading; device badge); "Estimate depth"; (4) `DepthClip`: histogram with near/far handles, invert, "background = far threshold" toggle, "flip"; live mask preview; "Use as mask" → `setMask` with `source:'depth'`. Mock mode: `location.search.includes('mock-ml')` → `FakeDepthEstimator` in main thread.
- [x] **Step 5: Verify with real models (Chromium WebGPU + wasm fallback), test, commit** `feat(depth): Depth Anything V2 in-browser depth estimation with ROI and clipping`

---

### Task 11: SAM point segmentation

**Files:**
- Create: `src/core/depth/transformersSam.ts`, `src/core/depth/fakeSam.ts` (+ test), modify `depth.worker.ts`, `RoiEditor.tsx`, `DepthPanel.tsx`

**Interfaces:**
```ts
export interface SegPoint { x: number; y: number; label: 0 | 1 } // image pixel coords
export interface Segmenter { load(onProgress): Promise<void>; setImage(img: RgbaBitmap): Promise<void>; segment(points: SegPoint[]): Promise<{ mask: MaskBitmap /*0|255*/; score: number }>; dispose(): void }
export class FakeSegmenter implements Segmenter {} // flood-fill by colour distance ≤ 40 from positive points, subtract negatives
// TransformersSegmenter(repo, dtype): SamModel.from_pretrained + AutoProcessor; setImage → inputs = processor(rawImage) → embeddings = model.get_image_embeddings({ pixel_values }) cached;
//   segment → model({ ...embeddings, input_points: Tensor[1,1,N,2], input_labels: Tensor[1,1,N] }) → processor.post_process_masks(pred_masks, original_sizes, reshaped_input_sizes) → pick best by iou_scores → MaskBitmap
```

- [x] **Step 1: Test `FakeSegmenter`** on synthetic two-colour image. Implement fake + transformers impl + worker methods `loadSam`, `setSamImage`, `segment`.
- [x] **Step 2: UI**: in `RoiEditor` add "Segment" mode: left-click adds + point, right-click/alt adds − point; overlay mask tinted; "Use segment as foreground" sets `background = invert(segMask)`; combine with lasso via `max`. Mock mode uses `FakeSegmenter`.
- [x] **Step 3: Verify, test, commit** `feat(sam): point-prompt segmentation for depth background removal`

---

### Task 12: Library `.sqlite` export/import, stereogram metadata export, projects

**Files:**
- Create: `src/app/features/library/LibraryImportExport.tsx`, `src/core/stereogram/metadata.ts` (+ test), modify `TopBar.tsx`, `RenderPanel.tsx`, `sqlite.worker.ts`

**Interfaces:**
```ts
export interface StereogramMetadata { app: 'MagicEyeEditor'; version: 1; params: StereogramParams; maskId: string | null; patternId: string | null; maskName: string; createdAt: string }
export function encodeStereogramPng(img: RgbaBitmap, meta: StereogramMetadata): Uint8Array; // encodeRgbaPng + addTextChunk('magiceye', JSON)
export function readStereogramMetadata(png: Uint8Array): StereogramMetadata | null;
```

- [x] **Step 1: Tests** round-trip metadata; missing chunk → null; malformed JSON → null.
- [x] **Step 2: Export menu**: PNG (with metadata), JPEG (quality slider, no metadata), Mask PNG (8-bit; 16-bit when a `DepthMap` is the current source), Pattern PNG, Library `.sqlite`. Import `.sqlite` → `importDatabase` → summary toast → refresh galleries. Drop a stereogram PNG with metadata onto workspace → restore params (+ mask/pattern if ids exist). Projects: "Save project" (mask saved if unsaved, params, pattern id) and project list in Library.
- [x] **Step 3: Verify, test, commit** `feat(library): sqlite export/import, stereogram metadata, projects`

---

### Task 13: Polish and verification

- [x] Keyboard shortcuts help dialog; empty states; error boundaries; toast system; responsive layout down to 1024 px.
- [x] README: full feature docs, model fetch instructions, offline note, browser matrix, licence/NOTICE.
- [x] Run full verification from spec: `npm test`, `npm run build`, `npm run serve` → http://localhost; check random-dot & pattern render; text/draw/OBJ/depth (± SAM) masks; save/load; exports; reload persistence; DevTools Network shows only same-origin requests.
- [x] Commit `chore: polish, docs, verification`

---

## Self-review

- Spec coverage: engine (T2), preview/full render + worker (T3), params/presets/settings (T3/T4), DB tables/migrations/repos/fallback (T4), bundled import + gallery + search/tags/favourites (T5/T8), text (T6), draw incl. undo/zoom/pressure/shortcuts (T7), finishing/compose/export/import (T8), OBJ (T9), depth + ROI + clip + mock + model panel (T10), SAM (T11), `.sqlite` export/import, metadata PNG, 16-bit mask, projects (T12), scripts (T5/T10), README/NOTICE (T1/T5/T13).
- Type consistency: `MaskBitmap`/`RgbaBitmap` defined once in `core/mask/types.ts`; `StereogramParams` in `core/stereogram/types.ts`; `AssetRepo` API names (`list/get/findByHash/insert/update/remove`) mirrored 1:1 by `DbApi.assets*`.
