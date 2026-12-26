#!/usr/bin/env node
// Downloads the ML model weights the app uses into public/models (gitignored) and copies the
// onnxruntime-web WASM runtime next to them so the app never touches the network at run time.
//
//   node scripts/fetch-models.mjs            # required models (Depth Anything V2 Small, SlimSAM)
//   node scripts/fetch-models.mjs --base     # also Depth Anything V2 Base
//   node scripts/fetch-models.mjs --fp16     # also the fp16 precision of Depth Anything V2 Small
//   node scripts/fetch-models.mjs --all      # everything listed in src/core/depth/models.json
//
// Model and runtime files that the given flags do not select are removed from public/models.
import { createWriteStream, existsSync, mkdirSync, copyFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import registry from '../src/core/depth/models.json' with { type: 'json' };
import { ORT_FILES, selectModels, staleFiles } from './lib/models.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'public', 'models');
const HF = 'https://huggingface.co';
const args = process.argv.slice(2);
const models = selectModels(registry, {
  all: args.includes('--all'),
  base: args.includes('--base'),
  fp16: args.includes('--fp16'),
});

async function head(url) {
  const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Number(res.headers.get('content-length') ?? 0);
}

async function download(url, dest, label) {
  mkdirSync(dirname(dest), { recursive: true });
  const expected = await head(url).catch(() => 0);
  if (existsSync(dest) && expected > 0 && statSync(dest).size === expected) {
    console.log(`  kept       ${label} (${(expected / 1e6).toFixed(1)} MB)`);
    return statSync(dest).size;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const total = Number(res.headers.get('content-length') ?? 0);
      let done = 0;
      let lastPrint = 0;
      const progress = new TransformStream({
        transform(chunk, controller) {
          done += chunk.byteLength;
          const now = Date.now();
          if (total && now - lastPrint > 500) {
            lastPrint = now;
            process.stdout.write(`\r  downloading ${label} ${((done / total) * 100).toFixed(0)}%`);
          }
          controller.enqueue(chunk);
        },
      });
      await pipeline(Readable.fromWeb(res.body.pipeThrough(progress)), createWriteStream(dest));
      process.stdout.write(`\r  downloaded ${label} (${(done / 1e6).toFixed(1)} MB)\n`);
      return done;
    } catch (e) {
      console.warn(`\n  retry ${attempt + 1}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw new Error(`failed to download ${url}`);
}

function findOrtDist() {
  const require = createRequire(import.meta.url);
  const candidates = [
    join(ROOT, 'node_modules', 'onnxruntime-web', 'dist'),
    join(ROOT, 'node_modules', '@huggingface', 'transformers', 'node_modules', 'onnxruntime-web', 'dist'),
  ];
  try {
    candidates.unshift(join(dirname(require.resolve('onnxruntime-web/package.json')), 'dist'));
  } catch {
    // exports map may block package.json resolution; fall through to the fixed paths
  }
  return candidates.find((c) => existsSync(c));
}

function copyOrt() {
  const dist = findOrtDist();
  if (!dist) {
    console.warn('  ! onnxruntime-web dist not found; run npm install first');
    return false;
  }
  const dest = join(OUT, 'ort');
  mkdirSync(dest, { recursive: true });
  for (const f of ORT_FILES) copyFileSync(join(dist, f), join(dest, f));
  console.log(`  copied ${ORT_FILES.length} onnxruntime-web runtime files → public/models/ort`);
  return true;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const manifest = { fetchedAt: new Date().toISOString(), ort: false, models: [] };
  for (const m of models) {
    console.log(`${m.label} (${m.repo})`);
    const files = [];
    for (const f of m.files) {
      const url = `${HF}/${m.repo}/resolve/main/${f}`;
      const dest = join(OUT, m.repo, f);
      const size = await download(url, dest, f);
      files.push({ path: f, size });
    }
    manifest.models.push({ id: m.id, repo: m.repo, files });
  }
  manifest.ort = copyOrt();
  for (const f of staleFiles(OUT, registry, models)) {
    rmSync(join(OUT, f));
    console.log(`  removed    ${f} (not selected)`);
  }
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Wrote ${join(OUT, 'manifest.json')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
