'use strict';

const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const payloadDir = path.resolve(__dirname, '..', 'payload');

const PAYLOAD_FILES = [
  'manage-wallpapers.cjs',
  'ascii-wallpapers.js',
  'wallpaper-scenes.js',
  'wallpapers-main.js'
];

fs.mkdirSync(payloadDir, { recursive: true });

for (const file of PAYLOAD_FILES) {
  const src = path.join(repoRoot, file);
  const dst = path.join(payloadDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required payload file: ${src}`);
  }
  fs.copyFileSync(src, dst);
}

console.log(`Synced ${PAYLOAD_FILES.length} payload files to ${payloadDir}`);
