import { crc32 } from './crc32';

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export interface PngChunk {
  type: string;
  /** Chunk payload (view into the source buffer). */
  data: Uint8Array;
  /** Byte offset of the chunk's length field in the file. */
  offset: number;
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((b, i) => bytes[i] === b);
}

export function* iterateChunks(bytes: Uint8Array): Generator<PngChunk> {
  if (!isPng(bytes)) throw new Error('Not a PNG file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 8;
  while (off + 12 <= bytes.length) {
    const length = view.getUint32(off);
    const type = String.fromCharCode(bytes[off + 4], bytes[off + 5], bytes[off + 6], bytes[off + 7]);
    yield { type, data: bytes.subarray(off + 8, off + 8 + length), offset: off };
    off += 12 + length;
    if (type === 'IEND') return;
  }
}

function be32(n: number): number[] {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}

export function buildChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  out.set(be32(data.length), 0);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  out.set(be32(crc32(out, 4, 8 + data.length)), 8 + data.length);
  return out;
}

/** Returns a new PNG with `chunk` inserted immediately before IEND. */
export function insertBeforeIend(png: Uint8Array, chunk: Uint8Array): Uint8Array {
  let iendOffset = -1;
  for (const c of iterateChunks(png)) if (c.type === 'IEND') iendOffset = c.offset;
  if (iendOffset === -1) throw new Error('PNG has no IEND chunk');
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, iendOffset), 0);
  out.set(chunk, iendOffset);
  out.set(png.subarray(iendOffset), iendOffset + chunk.length);
  return out;
}

const encoder = new TextEncoder();
const utf8 = new TextDecoder('utf-8');
const latin1 = new TextDecoder('latin1');

/** Adds an iTXt (UTF-8) chunk `keyword` = `text`. Keyword must be 1–79 Latin-1 characters. */
export function addTextChunk(png: Uint8Array, keyword: string, text: string): Uint8Array {
  if (!keyword || keyword.length > 79) throw new Error('PNG text keyword must be 1–79 characters');
  const key = encoder.encode(keyword);
  const body = encoder.encode(text);
  // keyword \0 compressionFlag compressionMethod languageTag \0 translatedKeyword \0 text
  const data = new Uint8Array(key.length + 1 + 2 + 1 + 1 + body.length);
  data.set(key, 0);
  let o = key.length + 1;
  data[o++] = 0; // uncompressed
  data[o++] = 0; // compression method
  data[o++] = 0; // empty language tag terminator
  data[o++] = 0; // empty translated keyword terminator
  data.set(body, o);
  return insertBeforeIend(png, buildChunk('iTXt', data));
}

/** Reads all tEXt and uncompressed iTXt chunks as keyword → text. */
export function readTextChunks(png: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of iterateChunks(png)) {
    if (c.type === 'tEXt') {
      const nul = c.data.indexOf(0);
      if (nul > 0) out[latin1.decode(c.data.subarray(0, nul))] = latin1.decode(c.data.subarray(nul + 1));
    } else if (c.type === 'iTXt') {
      const nul = c.data.indexOf(0);
      if (nul <= 0) continue;
      const keyword = latin1.decode(c.data.subarray(0, nul));
      const compressed = c.data[nul + 1] === 1;
      let p = nul + 3;
      const langEnd = c.data.indexOf(0, p);
      if (langEnd === -1) continue;
      p = langEnd + 1;
      const transEnd = c.data.indexOf(0, p);
      if (transEnd === -1) continue;
      p = transEnd + 1;
      if (compressed) continue; // zlib-compressed iTXt is not produced by this app
      out[keyword] = utf8.decode(c.data.subarray(p));
    }
  }
  return out;
}
