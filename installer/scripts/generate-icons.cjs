'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 512;
const outDir = path.resolve(__dirname, '..', 'build');
const outFile = path.join(outDir, 'icon.png');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function accentColor(t) {
  // Mint (#6ef2d0) -> Violet (#8f7bff) -> Coral (#ff8a5c)
  const stops = [
    [110, 242, 208],
    [143, 123, 255],
    [255, 138, 92]
  ];
  const u = clamp(t, 0, 1) * 2;
  const idx = u >= 2 ? 1 : Math.floor(u);
  const f = u - idx;
  const c0 = stops[idx];
  const c1 = stops[idx + 1];
  return [lerp(c0[0], c1[0], f), lerp(c0[1], c1[1], f), lerp(c0[2], c1[2], f)];
}

// Distance to rounded rectangle (squircle-like macOS icon)
function roundedRectSDF(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - (hw - r);
  const dy = Math.abs(y - cy) - (hh - r);
  const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return out + inside - r;
}

// Simple 5x7 bitmap glyphs for "A*" / ASCII wave feel
const GLYPHS = {
  A: [
    '01110',
    '10001',
    '10001',
    '11111',
    '10001',
    '10001',
    '10001'
  ],
  S: [
    '01111',
    '10000',
    '01110',
    '00001',
    '00001',
    '10001',
    '01110'
  ],
  C: [
    '01110',
    '10001',
    '10000',
    '10000',
    '10000',
    '10001',
    '01110'
  ],
  I: [
    '01110',
    '00100',
    '00100',
    '00100',
    '00100',
    '00100',
    '01110'
  ],
  '*': [
    '00100',
    '10101',
    '01110',
    '11111',
    '01110',
    '10101',
    '00100'
  ],
  '~': [
    '00000',
    '00000',
    '01101',
    '10010',
    '00000',
    '00000',
    '00000'
  ],
  ':': [
    '00000',
    '00100',
    '00100',
    '00000',
    '00100',
    '00100',
    '00000'
  ],
  '.': [
    '00000',
    '00000',
    '00000',
    '00000',
    '00000',
    '00100',
    '00100'
  ]
};

function renderIcon() {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  const margin = 36;
  const half = (SIZE - margin * 2) / 2;
  const radius = 98;

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const idx = (y * SIZE + x) * 4;
      const sdf = roundedRectSDF(x, y, SIZE / 2, SIZE / 2, half, half, radius);
      const alpha = clamp(0.5 - sdf, 0, 1);
      if (alpha <= 0) continue;

      const nx = x / SIZE;
      const ny = y / SIZE;

      // Deep dark background with subtle aurora glow
      let r = lerp(11, 20, ny);
      let g = lerp(12, 18, ny);
      let b = lerp(18, 30, ny);

      // Soft aurora diagonal glow
      const wave = Math.sin(nx * 5.2 + ny * 2.1) * 0.12 + 0.5;
      const glowDist = Math.abs(ny - wave);
      const glow = Math.exp(-glowDist * glowDist * 18) * 0.42;
      const [ar, ag, ab] = accentColor(nx * 0.85 + ny * 0.15);
      r += ar * glow;
      g += ag * glow;
      b += ab * glow;

      // Subtle inner border highlight
      const border = Math.exp(-Math.pow((sdf + 2.5) / 2.2, 2)) * 0.22;
      r += 255 * border;
      g += 255 * border;
      b += 255 * border;

      rgba[idx] = clamp(Math.round(r), 0, 255);
      rgba[idx + 1] = clamp(Math.round(g), 0, 255);
      rgba[idx + 2] = clamp(Math.round(b), 0, 255);
      rgba[idx + 3] = clamp(Math.round(alpha * 255), 0, 255);
    }
  }

  // Draw crisp ASCII character matrix inside the icon
  function drawGlyph(ch, ox, oy, scale, color, opacity) {
    const map = GLYPHS[ch];
    if (!map) return;
    for (let row = 0; row < map.length; row++) {
      for (let col = 0; col < map[row].length; col++) {
        if (map[row][col] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = Math.round(ox + col * scale + sx);
            const py = Math.round(oy + row * scale + sy);
            if (px < 0 || px >= SIZE || py < 0 || py >= SIZE) continue;
            const idx = (py * SIZE + px) * 4;
            if (rgba[idx + 3] === 0) continue;
            rgba[idx] = clamp(Math.round(lerp(rgba[idx], color[0], opacity)), 0, 255);
            rgba[idx + 1] = clamp(Math.round(lerp(rgba[idx + 1], color[1], opacity)), 0, 255);
            rgba[idx + 2] = clamp(Math.round(lerp(rgba[idx + 2], color[2], opacity)), 0, 255);
          }
        }
      }
    }
  }

  // Background subtle ASCII pattern rows
  const bgRows = [
    '. : ~ * ~ : .',
    ': ~ * ~ : . ~',
    '~ : . ~ * : ~',
    '. ~ : ~ . * :'
  ];
  for (let r = 0; r < bgRows.length; r++) {
    const chars = bgRows[r].split(' ');
    for (let c = 0; c < chars.length; c++) {
      const gx = 92 + c * 52;
      const gy = r < 2 ? 92 + r * 48 : 326 + (r - 2) * 48;
      const col = accentColor((gx / SIZE) * 0.9 + 0.05);
      drawGlyph(chars[c], gx, gy, 4, col, 0.45);
    }
  }

  // Center bold "ASCII" wordmark
  const word = 'ASCII';
  const scale = 10;
  const charW = 5 * scale;
  const gap = 14;
  const totalW = word.length * charW + (word.length - 1) * gap;
  const startX = (SIZE - totalW) / 2;
  const startY = (SIZE - 7 * scale) / 2;
  for (let i = 0; i < word.length; i++) {
    const col = accentColor(i / (word.length - 1));
    // Soft bright mix so it pops cleanly at small dock sizes
    const bright = [
      lerp(col[0], 255, 0.35),
      lerp(col[1], 255, 0.35),
      lerp(col[2], 255, 0.35)
    ];
    drawGlyph(word[i], startX + i * (charW + gap), startY, scale, bright, 0.96);
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, encodePNG(SIZE, SIZE, rgba));
  console.log(`Generated ${SIZE}x${SIZE} icon at ${outFile}`);
}

renderIcon();
