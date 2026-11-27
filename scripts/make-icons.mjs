// Génère les icônes PNG (ballon de basket) sans dépendance externe.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BG = [235, 104, 52];
const BALL = [255, 255, 255];
const LINE = [217, 72, 15];

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

// Couleur au point (x, y), coordonnées centrées entre -1 et 1.
function color(x, y, radius) {
  const u = x / radius;
  const v = y / radius;
  const d = Math.hypot(u, v);
  if (d > 1) return BG;
  const w = 0.07;
  const seam =
    d > 1 - w ||
    Math.abs(u) < w / 2 ||
    Math.abs(v) < w / 2 ||
    Math.abs(Math.hypot(u - 1.25, v) - 0.9) < w / 2 ||
    Math.abs(Math.hypot(u + 1.25, v) - 0.9) < w / 2;
  return seam ? LINE : BALL;
}

function png(size, radius) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  const S = 3; // suréchantillonnage pour lisser les bords
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = ((px + (sx + 0.5) / S) / size) * 2 - 1;
          const y = ((py + (sy + 0.5) / S) / size) * 2 - 1;
          color(x, y, radius).forEach((c, i) => (sum[i] += c));
        }
      }
      const off = py * (size * 3 + 1) + 1 + px * 3;
      sum.forEach((c, i) => (raw[off + i] = Math.round(c / (S * S))));
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head[8] = 8; // profondeur
  head[9] = 2; // RVB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size, radius] of [
  ['favicon.png', 64, 0.84],
  ['apple-touch-icon.png', 180, 0.78],
  ['icon-192.png', 192, 0.82],
  ['icon-512.png', 512, 0.82],
  ['icon-maskable-512.png', 512, 0.64],
]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png(size, radius));
}
console.log('Icônes générées dans public/');
