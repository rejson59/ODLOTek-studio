import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/loudness-test');
await build({ entryPoints: ['src/lib/loudness.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  measureIntegratedLufs,
  gainForTarget,
  gainDbForTarget,
  normalizeLoudnessInPlace,
  describeLoudness,
  kWeight,
  blockLufs,
  LUFS_TARGET,
  LUFS_GAIN_MAX,
  LUFS_GAIN_MIN,
  LUFS_CEILING,
} = await import(pathToFileURL(path.join(outdir, 'loudness.js')).href);

const SR = 48000;
function tone(amplitude, seconds = 4, freq = 1000, sr = SR) {
  const length = Math.round(seconds * sr);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) out[i] = amplitude * Math.sin((2 * Math.PI * freq * i) / sr);
  return out;
}

// --- cisza
assert.equal(measureIntegratedLufs(new Float32Array(SR), SR), Number.NEGATIVE_INFINITY, 'cisza = brak głośności');
const silence = [new Float32Array(SR), new Float32Array(SR)];
const silenceResult = normalizeLoudnessInPlace(silence, SR);
assert.equal(silenceResult.changed, false, 'ciszy nie ruszamy');
assert.equal(silenceResult.gain, 1, 'cisza bez gainu');

// --- pomiar sensowny dla mowy-podobnego sygnału
const quiet = tone(0.03);
const loud = tone(0.3);
const quietLufs = measureIntegratedLufs(quiet, SR);
const loudLufs = measureIntegratedLufs(loud, SR);
assert.ok(Number.isFinite(quietLufs) && Number.isFinite(loudLufs), 'oba pomiary skończone');
const delta = loudLufs - quietLufs;
assert.ok(Math.abs(delta - 20) < 0.6, `10x amplitudy = ~20 dB (jest ${delta.toFixed(2)})`);
assert.ok(quietLufs < -20, 'cichy sygnał ma niską głośność');

// --- K-weighting zmienia barwę, ale nie wywala długości
const weighted = kWeight(quiet, SR);
assert.equal(weighted.length, quiet.length, 'K-weighting nie zmienia długości');
assert.ok(weighted.every(Number.isFinite), 'brak NaN w K-weightingu');
const lowTone = tone(0.2, 4, 60);
assert.ok(measureIntegratedLufs(lowTone, SR) < measureIntegratedLufs(tone(0.2, 4, 1000), SR), 'HPF tłumi bas');

// --- blok
assert.equal(blockLufs(0, 1), Number.NEGATIVE_INFINITY, 'pusty blok = -inf');
assert.ok(Number.isFinite(blockLufs(0.01, 0.4)), 'blok z energią ma wynik');

// --- gainy
assert.equal(gainDbForTarget(Number.NEGATIVE_INFINITY), 0, 'brak pomiaru = 0 dB');
assert.ok(Math.abs(gainDbForTarget(20) + 34) < 1e-9, 'target - current (20 → -14)');
assert.equal(gainForTarget(LUFS_TARGET), 1, 'w celu = bez zmiany');
assert.equal(gainForTarget(20, LUFS_TARGET), LUFS_GAIN_MIN, 'głośny sygnał ściszamy (do dolnego limitu)');
assert.ok(gainForTarget(20, LUFS_TARGET) < 1, 'głośny sygnał dostaje gain < 1');
assert.ok(Math.abs(gainForTarget(-20, LUFS_TARGET) - Math.pow(10, 6 / 20)) < 1e-9, 'cichy sygnał podbijamy o 6 dB');
const veryQuietGain = gainForTarget(-60);
assert.equal(veryQuietGain, LUFS_GAIN_MAX, 'bardzo cichy sygnał ograniczony do max gainu');

// --- normalizacja do celu
const channels = [tone(0.08, 4), tone(0.08, 4)];
const result = normalizeLoudnessInPlace(channels, SR);
assert.equal(result.changed, true, 'cichy mix jest wyrównywany');
assert.ok(result.gain > 1, 'gain podnosi cichy mix');
// Bardzo cichy mix (poza zasięgiem korekty) dostaje maksymalny gain, ale nie szum
const tiny = normalizeLoudnessInPlace([tone(0.005, 4)], SR);
assert.equal(tiny.gain, LUFS_GAIN_MAX, 'skrajnie cichy mix ograniczony do max gainu');
assert.ok(tiny.after > tiny.before, 'mimo limitu coś podbito');
const clamped = channels.every((ch) => ch.every((v) => Math.abs(v) <= LUFS_CEILING + 1e-6));
assert.ok(clamped, 'po korekcie nic nie przekracza sufitu');
assert.ok(Math.abs(result.after - LUFS_TARGET) <= 1.2, `po korekcie blisko -14 LUFS (jest ${result.after.toFixed(2)})`);

// głośny mix ściszamy
const hot = [tone(0.9, 4), tone(0.9, 4)];
const hotResult = normalizeLoudnessInPlace(hot, SR);
assert.equal(hotResult.changed, true, 'głośny mix też jest wyrównywany');
assert.ok(hotResult.gain < 1, 'gain ścisza');
assert.ok(hotResult.after < hotResult.before, 'po korekcie ciszej');

// już dobry mix zostaje nietknięty
const good = [tone(0.16, 4)];
const goodLufs = measureIntegratedLufs(good[0], SR);
const gain = gainForTarget(goodLufs);
const tuned = [Float32Array.from(good[0], (v) => v * gain)];
const tunedResult = normalizeLoudnessInPlace(tuned, SR);
assert.equal(tunedResult.changed, false, 'mix w tolerancji nie jest ruszany drugi raz');

// --- opisy
assert.match(describeLoudness({ before: -20, after: -14, gain: 2, changed: true }), /Wyrównano -20,0 → -14,0 LUFS/, 'opis korekty (polski przecinek)');
assert.match(describeLoudness({ before: -14, after: -14, gain: 1, changed: false }), /normie/, 'opis bez korekty');
assert.match(describeLoudness({ before: Number.NEGATIVE_INFINITY, after: Number.NEGATIVE_INFINITY, gain: 1, changed: false }), /cisza/, 'opis ciszy');

console.log('Głośność LUFS: OK');
