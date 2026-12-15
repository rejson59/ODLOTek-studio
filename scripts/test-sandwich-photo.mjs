import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';

test('owner sandwich photo is transparent, square and selected by renderer', async () => {
  const image = await loadImage('public/assets/krakow/kanapka-z-serem.png');
  assert.equal(image.width, 347);
  assert.equal(image.height, 344);
  const canvas = createCanvas(image.width, image.height), ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const rgba = ctx.getImageData(0, 0, image.width, image.height).data;
  assert.equal(rgba[3], 0, 'background corner must be transparent');
  const center = (172 * image.width + 173) * 4;
  assert.equal(rgba[center + 3], 255, 'cheese must stay opaque');
  assert(rgba[center] > rgba[center + 2], 'original yellow cheese retained');
  assert.match(readFileSync('src/lib/monteCassino.ts', 'utf8'), /'bulka-z-serem': \{ src: '\/assets\/krakow\/kanapka-z-serem.png'/);
});
