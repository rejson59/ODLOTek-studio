import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';

const outdir = path.resolve('tmp/scene-timing-bundle');
await build({
  entryPoints: ['src/lib/sceneTiming.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
});
const {
  computeRecordedSpeechSeconds,
  computeSpeakSeconds,
  fitSceneDurationsToRecordings,
} = await import(`${outdir}/sceneTiming.js`);

const base = {
  id: 'sc-test',
  speakerId: 'odlotek',
  text: 'Testowa kwestia',
  emotion: 'chill',
  armPose: 'rest',
  speakerSlot: 'center',
  speakerScale: 1,
  extras: [],
  background: 'room-bus-night',
  camera: 'static',
  overlay: 'none',
  durationSec: 2.6,
  pauseAfterSec: 0.2,
  voiceNote: '',
};

const recorded = (overrides = {}) => ({
  ...base,
  audioId: 'rec-test',
  audioDurationSec: 5,
  audioTrimStart: 0.4,
  audioTrimEnd: 4.4,
  ...overrides,
});

// 1. Nagranie 5 s przycięte do 4 s → tyle ma trwać ujęcie (bez ogona na pogłos).
assert.equal(computeRecordedSpeechSeconds(recorded()), 4);
assert.ok(Math.abs(computeSpeakSeconds(recorded()) - 4.05) < 0.001);

// 2. Tempo 1.25× skraca proporcjonalnie — ta sama korekta co w odtwarzaczu.
const faster = recorded({ voiceEffects: { speed: 1.25 } });
assert.equal(computeRecordedSpeechSeconds(faster), 3.2);
assert.ok(Math.abs(computeSpeakSeconds(faster) - 3.25) < 0.001);

// 3. Scena bez nagrania zostaje przy szacunku z tekstu.
assert.equal(computeRecordedSpeechSeconds(base), null);
assert.equal(computeSpeakSeconds(base), 2.6);

// 4. Migracja poprawia czas ujęcia i jest idempotentna.
const episode = { id: 'ep-test', title: 'Test', scenes: [recorded(), base] };
const first = fitSceneDurationsToRecordings([episode]);
assert.equal(first.changed, true, 'pierwszy przebieg musi poprawić rozjazd');
assert.equal(first.episodes[0].scenes[0].durationSec, 4);
assert.equal(first.episodes[0].scenes[1].durationSec, 2.6, 'scena bez nagrania musi zostać nietknięta');

const second = fitSceneDurationsToRecordings(first.episodes);
assert.equal(second.changed, false, 'drugi przebieg nic nie zmienia');
assert.deepEqual(second.episodes, first.episodes);

// 5. Stare nagrania bez metadanych długości są pomijane, a nie zerowane.
const legacy = recorded({ audioDurationSec: undefined });
assert.equal(computeRecordedSpeechSeconds(legacy), null);
assert.equal(fitSceneDurationsToRecordings([{ ...episode, scenes: [legacy] }]).changed, false);

console.log('Scene timing: recording drives shot length (trim + speed), migration is idempotent');
