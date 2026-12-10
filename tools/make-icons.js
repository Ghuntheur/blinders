// Generates the extension PNG icons. No dependency: hand-rolled rasterization
// with 4x supersampling, PNG encoding through zlib.
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

const IRIS = [74, 74, 122];
const CHALK = [243, 246, 243];
const SS = 4; // supersampling

// Blinders: two side panels, and the one thing left in sight between them.
function coverage(x, y, size) {
  const u = x / size, v = y / size;
  const r = 0.22; // corner radius, as a fraction

  // Rounded-square mask
  const dx = Math.max(r - u, u - (1 - r), 0);
  const dy = Math.max(r - v, v - (1 - r), 0);
  if (Math.hypot(dx, dy) > r) return null;

  const inBand = v > 0.22 && v < 0.78;
  const panel = inBand && ((u > 0.18 && u < 0.32) || (u > 0.68 && u < 0.82));
  const dot = Math.hypot(u - 0.5, v - 0.5) < 0.12;
  return panel || dot ? CHALK : IRIS;
}

function render(size) {
  const px = new Float64Array(size * size * 4);
  for (let y = 0; y < size * SS; y++) {
    for (let x = 0; x < size * SS; x++) {
      const c = coverage((x + 0.5) / SS, (y + 0.5) / SS, size);
      const i = ((y / SS | 0) * size + (x / SS | 0)) * 4;
      if (c) {
        px[i] += c[0]; px[i + 1] += c[1]; px[i + 2] += c[2]; px[i + 3] += 255;
      }
    }
  }
  const n = SS * SS;
  const out = Buffer.alloc(size * size * 4);
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / n;
    // Premultiplied while accumulating: divide back out to recover the color
    out[i] = Math.round(px[i] / n * (a > 0 ? 255 / a : 0));
    out[i + 1] = Math.round(px[i + 1] / n * (a > 0 ? 255 / a : 0));
    out[i + 2] = Math.round(px[i + 2] / n * (a > 0 ? 255 / a : 0));
    out[i + 3] = Math.round(a);
  }
  return out;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}

let TABLE = null;
function crc32(buf) {
  if (!TABLE) {
    TABLE = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      TABLE[n] = c;
    }
  }
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ -1;
}

function png(size) {
  const rgba = render(size);
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // None filter
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

const dir = path.join(here, "..", "src", "public", "icons");
fs.mkdirSync(dir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  const file = path.join(dir, `icon-${size}.png`);
  fs.writeFileSync(file, png(size));
  console.log(file, fs.statSync(file).size + " B");
}
