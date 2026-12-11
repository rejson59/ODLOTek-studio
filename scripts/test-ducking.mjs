import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/ducking-test');
await build({ entryPoints: ['src/lib/ducking.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  dbToGain,
  gainToDb,
  normalizeIntervals,
  isSpeakingAt,
  buildDuckCurve,
  gainAt,
  applyDuckToChannel,
  mixMusicIntoChannels,
  describeDuckCurve,
  DUCK_DEFAULTS,
  DUCK_PRESETS,
} = await import(pathToFileURL(path.join(outdir, 'ducking.js')).href);

// --- dB
assert.ok(Math.abs(dbToGain(-18) - 0.1259) < 0.001, '−18 dB ≈ 0,126');
assert.ok(Math.abs(gainToDb(0.5) + 6.02) < 0.02, '0,5 ≈ −6 dB');
assert.equal(dbToGain(0), 1, '0 dB = 1');

// --- porządkowanie odstępów
const merged = normalizeIntervals([
  { start: 2, end: 3 },
  { start: 0, end: 1 },
  { start: 1.1, end: 1.5 },
  { start: 5, end: 5 },
]);
assert.deepEqual(merged, [{ start: 0, end: 1.5 }, { start: 2, end: 3 }], 'scalanie bliskich i sortowanie');
assert.equal(normalizeIntervals([{ start: 3, end: 2 }]).length, 1, 'odwrócony przedział zamieniany');
assert.equal(normalizeIntervals([{ start: 1, end: 1 }]).length, 0, 'zerowa długość odrzucona');
assert.equal(normalizeIntervals([]).length, 0, 'pusto');

assert.equal(isSpeakingAt(merged, 0.5), true, 'mowa w środku');
assert.equal(isSpeakingAt(merged, 1.5), false, 'koniec przedziału to już nie mowa');
assert.equal(isSpeakingAt(merged, 4), false, 'pauza');

// --- krzywa
const curve = buildDuckCurve(10, [{ start: 2, end: 4 }]);
assert.ok(curve.times.length > 900 && curve.times.length < 1100, 'krok 10 ms');
assert.equal(gainAt(curve, 0.5), 1, 'przed mową pełna głośność');
assert.ok(gainAt(curve, 3) < 0.13 && gainAt(curve, 3) > 0.12, 'w mowie ≈ −18 dB');
assert.ok(gainAt(curve, 4.2) > 0.13, 'po mowie wraca');
assert.equal(gainAt(curve, 8), 1, 'daleko po mowie pełna głośność');
assert.equal(curve.speechSec, 2, 'czas mowy policzony');
assert.equal(curve.duckedSec, 2, 'czas ściszenia');

const noSpeech = buildDuckCurve(5, []);
assert.ok(noSpeech.gains.every((g) => g === 1), 'brak mowy = brak ściszeń');
assert.equal(noSpeech.speechSec, 0, 'zero mowy');
const empty = buildDuckCurve(0, [{ start: 1, end: 2 }]);
assert.equal(empty.totalSec, 0, 'zerowa długość');

const custom = buildDuckCurve(6, [{ start: 1, end: 3 }], { amountDb: 6 });
assert.ok(gainAt(custom, 2) > 0.49 && gainAt(custom, 2) < 0.51, '−6 dB ≈ 0,5');

// krótkie przerwy nie powodują skoków (minGap)
const gappy = buildDuckCurve(6, [{ start: 1, end: 2 }, { start: 2.1, end: 3 }]);
assert.ok(gainAt(gappy, 2.05) < 0.2, 'przerwa 0,1 s jest wyduckowana');

// --- ściszanie próbek
const sr = 48000;
const channel = new Float32Array(sr).fill(0.5); // 1 s
applyDuckToChannel(channel, sr, [{ start: 0.3, end: 0.6 }], { amountDb: 18, attackSec: 0.05, releaseSec: 0.1 });
assert.ok(Math.abs(channel[100] - 0.5) < 1e-6, 'początek nietknięty');
assert.ok(channel[24000] < 0.5 * 0.2, 'środek mowy ściszony');
assert.ok(Math.abs(channel[47000] - 0.5) < 1e-6, 'koniec wrócił do normy');
const untouched = new Float32Array(sr).fill(0.3);
applyDuckToChannel(untouched, sr, []);
assert.ok(untouched.every((v) => Math.abs(v - 0.3) < 1e-6), 'bez mowy nic nie rusza');

// --- miks podkładu
const voiceL = new Float32Array(sr).fill(0);
const voiceR = new Float32Array(sr).fill(0);
const music = [new Float32Array(sr).fill(0.5), new Float32Array(sr).fill(0.5)];
mixMusicIntoChannels([voiceL, voiceR], sr, music, sr, [{ start: 0, end: 1 }], 0.5, true, { amountDb: 18 });
assert.ok(voiceL[24000] < 0.5 * 0.13, 'pod mową muzyka ściszona');
assert.ok(voiceL[10] > 0, 'na starcie atak dopiero się rozkręca');
assert.equal(voiceR[24000], voiceL[24000], 'oba kanały tak samo');

const loud = new Float32Array(sr).fill(0);
mixMusicIntoChannels([loud], sr, [new Float32Array(sr).fill(0.4)], sr, [], 0.5, false);
assert.ok(Math.abs(loud[100] - 0.2) < 1e-6, 'bez duckingu tylko głośność');

const shorter = new Float32Array(sr).fill(0);
mixMusicIntoChannels([shorter], sr, [new Float32Array(100).fill(1)], sr / 2, [], 1, false);
assert.ok(shorter[1000] > 0.9, 'krótka muzyka zapętlona do długości odcinka');

// --- opisy i presety
assert.match(describeDuckCurve(curve), /−18 dB pod mową/, 'opis krzywej');
assert.match(describeDuckCurve(noSpeech), /gra równo/, 'opis bez mowy');
assert.equal(DUCK_PRESETS.length, 3, 'trzy presety');
assert.deepEqual(DUCK_PRESETS.map((p) => p.id), ['subtle', 'standard', 'heavy'], 'id presetów');
assert.equal(DUCK_DEFAULTS.amountDb, 18, 'domyślnie −18 dB');
assert.ok(DUCK_PRESETS.every((p) => p.options.amountDb > 0), 'każdy preset coś ścisza');

console.log('Ducking podkładu: OK');
