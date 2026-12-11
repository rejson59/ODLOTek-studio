import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/lip-sync-test');
await build({ entryPoints: ['src/lib/lipSync.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  envelopeFromWaveform,
  envelopeFromText,
  sceneEnvelope,
  mouthAt,
  compactEnvelope,
  envelopeMatches,
  buildSceneLipEnvelope,
  trimmedDuration,
  describeEnvelope,
  LIP_FPS,
  MAX_LIP_FRAMES,
} = await import(pathToFileURL(path.join(outdir, 'lipSync.js')).href);

// --- envelope z waveformy
const bars = [0, 0, 0, 0.9, 1, 0.8, 0.2, 0, 0, 0];
const env = envelopeFromWaveform(bars, 2, LIP_FPS);
assert.equal(env.fps, LIP_FPS, 'fps zapisany');
assert.equal(env.frames.length, 60, '2 s × 30 fps = 60 klatek');
assert.ok(env.peak > 0.5, 'szczyt blisko 1');
assert.ok(env.activeRatio > 0 && env.activeRatio < 1, 'aktywność między 0 a 1');
assert.equal(env.source, 'waveform', 'źródło waveforma');
assert.ok(env.leadSilenceSec > 0.5, `cisza na starcie policzona (${env.leadSilenceSec})`);
assert.ok(env.tailSilenceSec > 0.2, `cisza na końcu policzona (${env.tailSilenceSec})`);
assert.ok(env.frames.every((f) => f >= 0 && f <= 1), 'wartości w 0..1');

// cisza na starcie nie rusza ust
assert.equal(mouthAt(env, 0.05), 0, 'pierwsza klatka ciszy = 0');
assert.ok(mouthAt(env, 1.0) > 0.3, 'środek nagrania mówi');
assert.equal(mouthAt(env, 99), 0, 'poza nagraniem = 0');

// --- envelope z tekstu jest deterministyczny
const t1 = envelopeFromText('Menel tłumaczy podatek', 3);
const t2 = envelopeFromText('Menel tłumaczy podatek', 3);
assert.deepEqual(t1.frames, t2.frames, 'ten sam tekst = ta sama krzywa');
assert.equal(t1.source, 'text', 'źródło tekst');
assert.equal(t1.frames.length, 90, '3 s × 30 fps');
assert.ok(t1.peak > 0.4, 'tekst też rusza ustami');
const other = envelopeFromText('Zupełnie inne zdanie o czymś', 3);
assert.notDeepEqual(other.frames, t1.frames, 'inny tekst = inna krzywa');
assert.deepEqual(envelopeFromText('   ', 3).frames, [], 'pusty tekst = brak ruchu');
assert.deepEqual(envelopeFromText('Tekst', 0).frames, [], 'zerowy czas = brak ruchu');

// --- klatki przycinane do bezpiecznego maksimum
const long = envelopeFromWaveform([1], 60 * 60, LIP_FPS);
assert.equal(long.frames.length, MAX_LIP_FRAMES, 'długie nagranie ucięte do limitu');

// --- scena
const scene = (over = {}) => ({
  id: 's1',
  text: 'Kwestia',
  durationSec: 2,
  audioDurationSec: 4,
  audioWaveform: bars,
  ...over,
});
assert.equal(trimmedDuration(scene()), 4, 'bez przycięcia = cała długość');
assert.equal(trimmedDuration(scene({ audioTrimStart: 0.5, audioTrimEnd: 3 })), 2.5, 'przycięcie liczone');
assert.equal(trimmedDuration(scene({ audioTrimEnd: 1, audioTrimStart: 2 })), 2, 'koniec przed startem = tylko start działa');

const fromWave = sceneEnvelope(scene());
assert.equal(fromWave.source, 'waveform', 'scena z nagraniem używa waveformy');
assert.equal(fromWave.frames.length, 120, '4 s nagrania');
const textOnly = sceneEnvelope(scene({ audioWaveform: undefined, audioDurationSec: 2 }));
assert.equal(textOnly.source, 'text', 'bez waveformy liczy z tekstu');
assert.equal(textOnly.frames.length, 60, '2 s tekstu');

// --- zapis i dopasowanie
const built = buildSceneLipEnvelope(scene());
assert.ok(built && built.frames.length === 120, 'gotowa krzywa do zapisu');
assert.equal(built.source, 'waveform', 'źródło w wyniku');
assert.ok(built.frames.every((f) => Number.isInteger(f * 100) || Math.abs(f * 100 - Math.round(f * 100)) < 1e-9), 'zaokrąglone do 2 miejsc');
assert.deepEqual(compactEnvelope([0.123456, 1.5, -1]), [0.12, 1, 0], 'compact przycina i zaokrągla');
assert.equal(buildSceneLipEnvelope(scene({ text: '', audioWaveform: undefined, audioDurationSec: 0, durationSec: 0 })), null, 'pusta scena = null');

assert.equal(envelopeMatches(scene()), false, 'brak zapisanej krzywej');
assert.equal(envelopeMatches(scene({ audioLipEnvelope: new Array(120).fill(0.5) })), true, 'zapisana krzywa pasuje');
assert.equal(envelopeMatches(scene({ audioLipEnvelope: new Array(30).fill(0.5) })), false, 'krzywa z innej długości odrzucona');

// --- opisy
assert.match(describeEnvelope(env), /Usta otwarte \d+% czasu z nagrania/, 'opis z nagrania');
assert.match(describeEnvelope(t1), /z tekstu/, 'opis z tekstu');
assert.match(describeEnvelope(envelopeFromText('', 1)), /Brak ruchu ust/, 'opis pustej');

console.log('Auto lip-sync: OK');
