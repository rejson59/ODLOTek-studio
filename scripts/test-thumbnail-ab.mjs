import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const outdir = path.resolve('tmp/thumbnail-ab-test');
await build({ entryPoints: ['src/lib/thumbnailAB.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  contrastTextColor,
  makeVariantB,
  buildVariants,
  findVariant,
  variantDelta,
  recordResult,
  resultsForEpisode,
  ctrUplift,
  describeResult,
  loadResults,
  persistResults,
  THUMB_AB_KEY,
  MAX_RESULTS,
} = await import(pathToFileURL(path.join(outdir, 'thumbnailAB.js')).href);

const cfg = {
  bgType: 'burst',
  bgColor: '#101319',
  bgColor2: '#ffe600',
  titleAlign: 'left',
  titleColor: '#ffffff',
  titleSize: 120,
  mainScale: 1,
  titleLine1: 'MENEL',
};

// --- kontrast
assert.equal(contrastTextColor('#ffffff'), '#0d0f13', 'na białym ciemny tekst');
assert.equal(contrastTextColor('#000000'), '#ffffff', 'na czarnym jasny tekst');
assert.equal(contrastTextColor('bzdura'), '#ffffff', 'zły kolor → bezpieczna biel');
assert.equal(contrastTextColor(''), '#ffffff', 'puste → biel');

// --- wariant B
const b = makeVariantB(cfg);
assert.equal(b.bgColor, cfg.bgColor2, 'tła zamienione');
assert.equal(b.bgColor2, cfg.bgColor, 'drugie tło zamienione');
assert.equal(b.titleAlign, 'right', 'tytuł po drugiej stronie');
assert.ok(b.titleSize > cfg.titleSize, 'tytuł większy');
assert.ok(b.mainScale > cfg.mainScale, 'twarz większa');
assert.ok(b.titleSize <= 220, 'rozmiar w limicie');
assert.equal(cfg.titleAlign, 'left', 'oryginał nietknięty');

// --- warianty
const variants = buildVariants(cfg);
assert.equal(variants.length, 2, 'dwa warianty');
assert.deepEqual(variants.map((v) => v.id), ['A', 'B'], 'A i B');
assert.equal(variants[0].config, cfg, 'A to oryginał (bez kopiowania pól)');
assert.ok(variants.every((v) => typeof v.angle === 'string' && v.angle.length > 0), 'każdy wariant ma opis');
assert.equal(findVariant(variants, 'B').id, 'B', 'znajdowanie wariantu');
assert.equal(findVariant(variants, 'C'), null, 'nieznany wariant = null');

const delta = variantDelta(variants[0].config, variants[1].config);
assert.ok(delta.includes('bgColor'), 'delta widzi tło');
assert.ok(delta.includes('titleAlign'), 'delta widzi wyrównanie');
assert.deepEqual(variantDelta(cfg, { ...cfg }), [], 'identyczne configi = brak różnic');

// --- wyniki testu
let results = recordResult([], 'e1', { winner: 'B', winnerCtr: 8.4, loserCtr: 6.1, pickedAt: 1000 });
assert.equal(results.length, 1, 'wynik zapisany');
assert.equal(results[0].episodeId, 'e1', 'przypisany do odcinka');
assert.equal(recordResult(results, '', { winner: 'A', winnerCtr: 1, loserCtr: 2, pickedAt: 1 }).length, 1, 'pusty odcinek nie zapisuje');
results = recordResult(results, 'e2', { winner: 'A', winnerCtr: 5, loserCtr: 4, pickedAt: 2 });
assert.equal(results.length, 2, 'nowy wynik na początek');

assert.deepEqual(resultsForEpisode(results, 'e1').map((r) => r.winner), ['B'], 'wyniki per odcinek');
assert.deepEqual(resultsForEpisode(results, 'e9'), [], 'brak wyników dla innego odcinka');

assert.equal(ctrUplift({ winner: 'B', winnerCtr: 8.44, loserCtr: 6.11, pickedAt: 1 }), 2.3, 'różnica CTR zaokrąglona');
assert.equal(ctrUplift({ winner: 'A', winnerCtr: 5, loserCtr: 7, pickedAt: 1 }), -2, 'przegrany wariant też liczy różnicę');
assert.match(describeResult({ winner: 'B', winnerCtr: 8.4, loserCtr: 6.1, pickedAt: 1 }), /B \+2,3 p\.p\. CTR/, 'opis z plusem');
assert.match(describeResult({ winner: 'A', winnerCtr: 5, loserCtr: 7, pickedAt: 1 }), /A -2/, 'opis z minusem');

// --- limit i trwałość
let many = [];
for (let i = 0; i < MAX_RESULTS + 5; i += 1) {
  many = recordResult(many, `e${i}`, { winner: 'A', winnerCtr: 5, loserCtr: 4, pickedAt: i });
}
assert.equal(many.length, MAX_RESULTS, 'limit wyników');

persistResults(results);
assert.ok(store.get(THUMB_AB_KEY), 'klucz zapisany');
assert.equal(loadResults().length, 2, 'odczyt tej samej liczby');
store.set(THUMB_AB_KEY, 'nie-json');
assert.deepEqual(loadResults(), [], 'śmieci = pusta lista');
store.set(THUMB_AB_KEY, JSON.stringify([{ result: { winner: 'A' } }, { episodeId: 'e1', result: { winner: 'Z' } }, { episodeId: 'e2', result: { winner: 'B', winnerCtr: 7, loserCtr: 5 } }]));
assert.deepEqual(loadResults().map((r) => r.episodeId), ['e2'], 'wpisy bez odcinka lub zły wariant odsiane');

console.log('A/B miniatur: OK');
