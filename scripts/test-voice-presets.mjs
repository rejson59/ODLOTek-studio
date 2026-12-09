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
  await build({ entryPoints: ['src/lib/audioEngine.ts', 'src/data/presets.ts'], bundle: true, platform: 'node', format: 'esm', splitting: true, outdir: dir, logLevel: 'silent' });
  const { processVoiceBuffer } = await import(pathToFileURL(path.join(dir, 'lib/audioEngine.js')).href);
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
  console.log('Voice presets: original preserves trimmed stereo samples; legacy selection is safe');
} finally { await rm(dir, { recursive: true, force: true }); }
