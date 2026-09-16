// Minimal PNG writer/reader for Node scripts (no dependencies). 8-bit, filter type 0 only.
import { deflateSync, inflateSync } from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

/** CRC-32 (IEEE) of a byte array or ASCII string. */
export function crc32(input) {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'latin1') : input;
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

function be32(n) {
  return Uint8Array.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, 'latin1');
  const crc = crc32(Buffer.concat([typeBytes, Buffer.from(data)]));
  return Buffer.concat([be32(data.length), typeBytes, Buffer.from(data), be32(crc)]);
}

const COLOR_TYPE = { 1: 0, 2: 4, 3: 2, 4: 6 };

/**
 * Encodes 8-bit image data as PNG.
 * @param {{width:number,height:number,channels:1|2|3|4,data:Uint8Array}} img
 * @returns {Uint8Array}
 */
export function encodePng({ width, height, channels, data }) {
  if (data.length !== width * height * channels) throw new Error('encodePng: data length does not match dimensions');
  const stride = width * channels;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const ihdr = Buffer.concat([be32(width), be32(height), Uint8Array.from([8, COLOR_TYPE[channels], 0, 0, 0])]);
  return new Uint8Array(
    Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))]),
  );
}

/** Splits a PNG into chunks and verifies each CRC. */
export function readPngChunks(bytes) {
  for (let i = 0; i < 8; i++) if (bytes[i] !== SIGNATURE[i]) throw new Error('not a PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = [];
  let off = 8;
  while (off + 8 <= bytes.length) {
    const length = view.getUint32(off);
    const type = String.fromCharCode(bytes[off + 4], bytes[off + 5], bytes[off + 6], bytes[off + 7]);
    const data = bytes.subarray(off + 8, off + 8 + length);
    const crc = view.getUint32(off + 8 + length);
    const crcOk = crc === crc32(bytes.subarray(off + 4, off + 8 + length));
    chunks.push({ type, data, crcOk });
    off += 12 + length;
    if (type === 'IEND') break;
  }
  return chunks;
}

/** Reads width/height/channels from a PNG and decodes 8-bit filter-0 data (as written by encodePng). */
export function decodePng(bytes) {
  const chunks = readPngChunks(bytes);
  const ihdr = chunks.find((c) => c.type === 'IHDR');
  if (!ihdr) throw new Error('missing IHDR');
  const v = new DataView(ihdr.data.buffer, ihdr.data.byteOffset, ihdr.data.byteLength);
  const width = v.getUint32(0);
  const height = v.getUint32(4);
  const bitDepth = ihdr.data[8];
  const colorType = ihdr.data[9];
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType];
  if (bitDepth !== 8) throw new Error('decodePng: only 8-bit supported');
  const idat = Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => Buffer.from(c.data)));
  const raw = inflateSync(idat);
  const stride = width * channels;
  const data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    if (raw[y * (stride + 1)] !== 0) throw new Error('decodePng: only filter 0 supported');
    data.set(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), y * stride);
  }
  return { width, height, channels, data };
}

export function pngSize(bytes) {
  try {
    const ihdr = readPngChunks(bytes).find((c) => c.type === 'IHDR');
    if (!ihdr) return null;
    const v = new DataView(ihdr.data.buffer, ihdr.data.byteOffset, ihdr.data.byteLength);
    return { width: v.getUint32(0), height: v.getUint32(4) };
  } catch {
    return null;
  }
}
