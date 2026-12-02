// Generate simple PNG PWA icons without external image dependencies.
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('public/icons');
fs.mkdirSync(OUT, { recursive: true });

const crcTable = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function makePng(size, maskable = false) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * (maskable ? 0.26 : 0.32);
  const wheelR = size * 0.075;
  const wheelY = cy + size * 0.14;
  const wheelXL = cx - size * 0.17;
  const wheelXR = cx + size * 0.17;

  const inWheel = (x, y, wx) => (x - wx) ** 2 + (y - wheelY) ** 2 <= wheelR ** 2;
  const inRing = (x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    return d <= radius && d >= radius * 0.86;
  };
  const inFrame = (x, y) => {
    const topY = cy - size * 0.15;
    const bottomY = cy + size * 0.02;
    const left = cx - size * 0.16;
    const right = cx + size * 0.16;
    if (y < topY - size * 0.015 || y > bottomY + size * 0.015) return false;
    const t = (y - topY) / (bottomY - topY);
    const lineX = left + (right - left) * Math.max(0, Math.min(1, t));
    return Math.abs(x - lineX) <= size * 0.014;
  };

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const i = rowStart + 1 + x * 4;
      const t = y / size;
      let r = Math.round(8 + 12 * t);
      let g = Math.round(16 + 30 * t);
      let b = Math.round(30 + 45 * t);
      if (inRing(x, y) || inFrame(x, y) || inWheel(x, y, wheelXL) || inWheel(x, y, wheelXR)) {
        r = 34; g = 211; b = 238;
      }
      if (inWheel(x, y, wheelXL) && Math.hypot(x - wheelXL, y - wheelY) < wheelR * 0.45) {
        r = 8; g = 16; b = 30;
      }
      if (inWheel(x, y, wheelXR) && Math.hypot(x - wheelXR, y - wheelY) < wheelR * 0.45) {
        r = 8; g = 16; b = 30;
      }
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

for (const [name, size, maskable] of [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false]
]) {
  fs.writeFileSync(path.join(OUT, name), makePng(size, maskable));
  console.log('generated', name);
}
