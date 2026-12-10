#!/usr/bin/env node
// Robi `desktop/icon.ico` (256×256) z logo projektu — ikona okna i pliku .exe.
// ICO z jednym obrazem PNG (Vista+): nagłówek 6 B + wpis 16 B + bajty PNG.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'public', 'icon-512.png');
const target = path.join(root, 'desktop', 'icon.ico');

const size = 256;
const img = await loadImage(readFileSync(source));
const canvas = createCanvas(size, size);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = true;
ctx.imageSmoothingQuality = 'high';

// Logo ODLOTek ma przezroczyste tło — dokładamy ciemny „kafelek”, żeby ikona
// nie zniknęła na jasnym pasku zadań Windowsa.
ctx.fillStyle = '#0d0f13';
ctx.roundRect?.(0, 0, size, size, 48);
if (ctx.roundRect) ctx.fill();
else ctx.fillRect(0, 0, size, size);

const scale = 0.82;
const w = size * scale;
const h = size * scale;
ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);

const png = await canvas.encode('png');

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);

const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // 0 = 256 px
entry.writeUInt8(0, 1);
entry.writeUInt8(0, 2);
entry.writeUInt8(0, 3);
entry.writeUInt16LE(1, 4); // planes
entry.writeUInt16LE(32, 6); // bpp
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(22, 12); // offset

writeFileSync(target, Buffer.concat([header, entry, png]));
console.log(`✅ ${path.relative(root, target)} (${(png.length / 1024).toFixed(0)} kB PNG w środku)`);
