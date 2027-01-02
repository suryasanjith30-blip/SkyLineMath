import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const assetsDir = resolve(__dirname, '..', 'assets');
mkdirSync(assetsDir, { recursive: true });

// Minimal CRC32 for PNG chunks
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function wrapPngInIco(pngBuf, size) {
  // ICONDIR header (6 bytes) + 1 ICONDIRENTRY (16 bytes) + PNG payload
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(1, 4); // count: 1

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0; // palette count
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12); // image offset

  return Buffer.concat([header, entry, pngBuf]);
}

function setPixel(rgba, size, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const idx = (y * size + x) * 4;
  const alpha = a / 255;
  const inv = 1 - alpha;
  rgba[idx] = Math.round(r * alpha + rgba[idx] * inv);
  rgba[idx + 1] = Math.round(g * alpha + rgba[idx + 1] * inv);
  rgba[idx + 2] = Math.round(b * alpha + rgba[idx + 2] * inv);
  rgba[idx + 3] = Math.round(Math.min(255, a + rgba[idx + 3] * inv));
}

function insideRoundedRect(x, y, rx, ry, rw, rh, radius) {
  const cx = Math.max(rx + radius, Math.min(rx + rw - radius, x));
  const cy = Math.max(ry + radius, Math.min(ry + rh - radius, y));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function fillRoundedRect(rgba, size, rx, ry, rw, rh, radius, color) {
  const [r, g, b, a = 255] = color;
  for (let y = Math.floor(ry); y < Math.ceil(ry + rh); y++) {
    for (let x = Math.floor(rx); x < Math.ceil(rx + rw); x++) {
      if (insideRoundedRect(x + 0.5, y + 0.5, rx, ry, rw, rh, radius)) {
        setPixel(rgba, size, x, y, r, g, b, a);
      }
    }
  }
}

function renderSkylineIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size / 256;

  // Matte ink rounded square background matching app theme (#1c1917)
  fillRoundedRect(rgba, size, 8 * s, 8 * s, 240 * s, 240 * s, 48 * s, [28, 25, 23, 255]);

  // Subtle warm inner border
  fillRoundedRect(rgba, size, 16 * s, 16 * s, 224 * s, 224 * s, 42 * s, [41, 37, 36, 255]);
  fillRoundedRect(rgba, size, 22 * s, 22 * s, 212 * s, 212 * s, 38 * s, [28, 25, 23, 255]);

  // Four stylized skyline towers (representing Towers clues 1..4) in warm paper, teal, and burnt orange
  const towers = [
    { x: 46, w: 32, h: 78, color: [246, 243, 236, 255], top: [255, 255, 255, 255] }, // 1
    { x: 86, w: 34, h: 126, color: [15, 118, 110, 255], top: [45, 212, 191, 255] }, // 2 (teal)
    { x: 128, w: 38, h: 162, color: [194, 65, 12, 255], top: [251, 146, 60, 255] }, // 3 (accent orange)
    { x: 174, w: 34, h: 108, color: [223, 216, 202, 255], top: [246, 243, 236, 255] }, // 4
  ];

  const baseY = 204;
  for (const t of towers) {
    const ty = baseY - t.h;
    fillRoundedRect(rgba, size, t.x * s, ty * s, t.w * s, t.h * s, 6 * s, t.color);
    // Crisp sunlit roof cap
    fillRoundedRect(rgba, size, t.x * s, ty * s, t.w * s, 10 * s, 4 * s, t.top);
    // Drafting grid windows
    for (let wy = ty + 20; wy < baseY - 14; wy += 20) {
      fillRoundedRect(rgba, size, (t.x + 7) * s, wy * s, 7 * s, 9 * s, 2 * s, [28, 25, 23, 140]);
      fillRoundedRect(rgba, size, (t.x + t.w - 14) * s, wy * s, 7 * s, 9 * s, 2 * s, [28, 25, 23, 140]);
    }
  }

  // Clean drafting baseline
  fillRoundedRect(rgba, size, 38 * s, 204 * s, 180 * s, 8 * s, 4 * s, [246, 243, 236, 230]);

  return rgba;
}

const SIZE = 256;
const png = encodePng(SIZE, SIZE, renderSkylineIcon(SIZE));
const ico = wrapPngInIco(png, SIZE);

writeFileSync(resolve(assetsDir, 'icon.png'), png);
writeFileSync(resolve(assetsDir, 'icon.ico'), ico);
console.log(`Generated icon.png (${png.length} bytes) and icon.ico (${ico.length} bytes)`);
