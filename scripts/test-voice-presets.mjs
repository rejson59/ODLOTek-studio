import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

class TestAudioBuffer {
  constructor({ numberOfChannels, length, sampleRate }) {
    this.numberOfChannels = numberOfChannels; this.length = length; this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  getChannelData(channel) { return this.channels[channel]; }
  copyToChannel(data, channel) { this.channels[channel].set(data); }
}
globalThis.AudioBuffer = TestAudioBuffer;
const dir = await mkdtemp(path.join(os.tmpdir(), 'odlotek-voice-test-'));
try {
  await build({ entryPoints: ['src/lib/audioEngine.ts', 'src/data/presets.ts', 'src/lib/narrationRange.ts'], bundle: true, platform: 'node', format: 'esm', splitting: true, outdir: dir, logLevel: 'silent' });
  const { narrationRange, spokenScenes } = await import(pathToFileURL(path.join(dir, 'lib/narrationRange.js')).href);
  const example = ['s1', 's2', 's3', 's4', 's5'];
  const selected = narrationRange(example, 1, 4);
  assert.deepEqual(selected, ['s2', 's3', 's4', 's5']);
  assert.deepEqual(spokenScenes(selected, 1), ['s2', 's3']);
  assert.deepEqual(spokenScenes(selected, -1), []);
  assert.deepEqual(narrationRange(example, 4, 2), []);
  assert.deepEqual(narrationRange(example, 1, 5), []);
  const { processVoiceBuffer, mixFullEpisodeAudio } = await import(pathToFileURL(path.join(dir, 'lib/audioEngine.js')).href);
  const { cloneVoicePreset, selectableVoicePreset, AVAILABLE_VOICE_PRESETS } = await import(pathToFileURL(path.join(dir, 'data/presets.js')).href);
  assert.deepEqual([...AVAILABLE_VOICE_PRESETS], ['original', 'studio_pro']);
  assert.equal(selectableVoicePreset('boss'), 'original');
  assert.equal(selectableVoicePreset('studio_pro'), 'studio_pro');
  const raw = new TestAudioBuffer({ numberOfChannels: 2, length: 1000, sampleRate: 1000 });
  for (let i = 0; i < 1000; i++) { raw.channels[0][i] = i / 1000; raw.channels[1][i] = -i / 1000; }
  const original = await processVoiceBuffer(raw, cloneVoicePreset('original'), .1, .7);
  assert.equal(original.length, 600);
  assert.equal(original.numberOfChannels, 2);
  for (let c = 0; c < 2; c++) assert.deepEqual(original.channels[c], raw.channels[c].slice(100, 700));
  const scene = { id: 'one', muteBgm: false };
  const oldEpisode = { scenes: [scene], bgmId: 'lofi', bgmVolume: 0.5, bgmDucking: false };
  const voiced = new TestAudioBuffer({ numberOfChannels: 1, length: 300, sampleRate: 1000 });
  voiced.channels[0].fill(.2);
  const mix = await mixFullEpisodeAudio(oldEpisode, [{ sceneId: 'one', voiceBuffer: voiced, totalDurationSec: .5, speakDurationSec: .3 }], .1, .2, 1000, 2);
  assert.equal(mix.length, 800);
  assert.ok(mix.channels[0].slice(0, 100).every(v => v === 0), 'intro must stay silent even for old music-enabled episodes');
  assert.ok(mix.channels[0].slice(100, 400).every(v => Math.abs(v - .2) < .00001), 'voice must remain audible');
  assert.ok(mix.channels[0].slice(400).every(v => v === 0), 'no background music in pauses or outro');
  console.log('Voice and narration ranges: OK');
} finally { await rm(dir, { recursive: true, force: true }); }
