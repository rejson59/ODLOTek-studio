import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import path from 'node:path';
globalThis.Image = Image;
globalThis.document = { createElement: () => createCanvas(300, 150) };
const outdir = path.resolve('tmp/mma-continuity-bundle');
await build({entryPoints:['src/lib/drawScene.ts','src/data/featuredEpisodes.ts'],outdir,bundle:true,platform:'node',format:'esm',splitting:true});
const { renderSceneFrame } = await import(`${outdir}/lib/drawScene.js`);
const { createMmaZuliAutobusEpisode } = await import(`${outdir}/data/featuredEpisodes.js`);
const base = createMmaZuliAutobusEpisode().scenes[1];

/**
 * Ta kontrola pilnuje JEDNEJ rzeczy: ręcznie wstawione ujęcie („sc-…”) w tym samym
 * autobusie ma stać w tej samej scenografii co ujęcie autorskie („mma-zuli-…”).
 *
 * Wcześniej porównywaliśmy kadry `assert.deepEqual` na całych buforach RGBA —
 * to wywalało proces przez pamięć (3,7 mln elementów na `deepEqual`), więc test
 * był zabijany zamiast sprawdzać cokolwiek. Dziś liczymy udział różniących się
 * pikseli: scenografia musi zostać ta sama (kilka procent), a różnice mogą
 * pochodzić tylko z reżyserii pojedynczego ujęcia (Zzz, iskry, zegar, kurz).
 */
const cache = new Map();
function renderFrame(w, h, aspect, background, id, time) {
  const key = `${w}x${h}|${background}|${id}|${time}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = createCanvas(w, h);
  const scene = { ...base, background, camera: 'static', extras: [], speakerId: 'missing', bannerText: '', overlay: 'none', text: '' };
  renderSceneFrame(canvas.getContext('2d'), { ...scene, id }, [], aspect, 'none', false, time, 3, 0, true);
  const data = canvas.data();
  cache.set(key, data);
  return data;
}

/**
 * Porównanie scenografii, a nie dekoracji.
 *
 * Test nie może wymagać identycznych pikseli: autorskie ujęcie dostaje kadrowanie
 * aktu (`actCrop`) i własne beaty (Zzz, iskry, zegar), a ujęcie wstawione ręcznie
 * (`sc-…`) — nie. Identyczność pikseli była wcześniej wymuszana przez
 * `assert.deepEqual` na buforze RGBA i kończyła się OOM-em, czyli test nie
 * sprawdzał NICZEGO.
 *
 * Sprawdzamy więc to, co naprawdę ma być wspólne: PALETĘ SCENOGRAFII w pasie
 * siedzeń i ściany (y 34–62%). Inny set (inne tło, inny autobus) zmienia paletę
 * natychmiast, a beaty i 5% kadrowania aktu nie.
 */
function palette(data, w, h) {
  const hist = new Map();
  let total = 0;
  for (let y = Math.floor(h * 0.34); y < Math.floor(h * 0.62); y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      hist.set(key, (hist.get(key) ?? 0) + 1);
      total++;
    }
  }
  return new Map([...hist.entries()].map(([key, count]) => [key, count / total]));
}

/** Ile „masy” palety ujęcia A znajduje się w palecie ujęcia B. */
function paletteOverlap(a, b) {
  let shared = 0;
  for (const [key, share] of a) if (b.has(key)) shared += share;
  return shared;
}

for (const [w, h, aspect] of /** @type {const} */ ([[1280, 720, '16:9'], [720, 1280, '9:16']])) {
  for (const background of ['room-bus-night', 'room-bus-morning']) {
    // Ten sam moment, ta sama kamera — różni się wyłącznie reżyseria ujęcia.
    const authored = renderFrame(w, h, aspect, background, 'mma-zuli-04-sleep', 2.4);
    const inserted = renderFrame(w, h, aspect, background, 'sc-unmodified-inserted-shot', 2.4);
    const overlap = paletteOverlap(palette(authored, w, h), palette(inserted, w, h));
    assert.ok(
      overlap > 0.8,
      `inserted and original ${background} shots must share the same bus set in ${aspect} (shared palette: ${(overlap * 100).toFixed(1)}%)`
    );
  }
}
// Kontrola samego testu: noc i poranek MUSZĄ wypaść jako różne scenografie.
// Bez tego zdania test przechodziłby także wtedy, gdyby nie porównywał niczego.
const nightFrame = renderFrame(1280, 720, '16:9', 'room-bus-night', 'mma-zuli-04-sleep', 2.4);
const morningFrame = renderFrame(1280, 720, '16:9', 'room-bus-morning', 'mma-zuli-04-sleep', 2.4);
const crossSet = paletteOverlap(palette(nightFrame, 1280, 720), palette(morningFrame, 1280, 720));
assert.ok(crossSet < 0.8, `night and morning must read as different sets (shared palette: ${(crossSet * 100).toFixed(1)}%)`);
console.log('MMA inserted and original bus backgrounds match in both aspect ratios: OK');
