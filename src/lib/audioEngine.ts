import type { BgmId, CharacterConfig, Episode, Scene, SfxId, VoiceEffectSettings } from '../types/studio';
import { loadAudioBlob } from './audioStore';

let sharedCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedCtx || sharedCtx.state === 'closed') {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedCtx = new AC();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/** Decode any uploaded/recorded Blob into an AudioBuffer */
export async function decodeBlobToAudioBuffer(blob: Blob): Promise<AudioBuffer> {
  const arr = await blob.arrayBuffer();
  const ctx = getAudioContext();
  return ctx.decodeAudioData(arr.slice(0));
}

/** Extract compact waveform bars for UI rendering */
export function computeWaveformBars(buffer: AudioBuffer, barCount = 48): number[] {
  const data = buffer.getChannelData(0);
  if (data.length === 0) return new Array(barCount).fill(0.05);
  const step = Math.max(1, Math.floor(data.length / barCount));
  const bars: number[] = [];
  let maxVal = 0.001;
  for (let i = 0; i < barCount; i++) {
    const start = i * step;
    const end = Math.min(data.length, start + step);
    let peak = 0;
    for (let j = start; j < end; j++) {
      const a = Math.abs(data[j]);
      if (a > peak) peak = a;
    }
    bars.push(peak);
    if (peak > maxVal) maxVal = peak;
  }
  return bars.map((v) => Math.max(0.06, Math.min(1, v / maxVal)));
}

/** Compute smooth 60Hz lip-sync envelope (0..1) from an AudioBuffer */
export function computeLipSyncEnvelope(buffer: AudioBuffer, fps = 60): Float32Array {
  const totalFrames = Math.max(1, Math.ceil(buffer.duration * fps));
  const env = new Float32Array(totalFrames);
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const win = Math.max(1, Math.floor(sr / fps));

  let maxRms = 0.02;
  const raw = new Float32Array(totalFrames);
  for (let f = 0; f < totalFrames; f++) {
    const start = Math.floor((f / fps) * sr);
    const end = Math.min(data.length, start + win);
    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += data[i] * data[i];
    }
    const rms = Math.sqrt(sum / Math.max(1, end - start));
    raw[f] = rms;
    if (rms > maxRms) maxRms = rms;
  }

  let smooth = 0;
  for (let f = 0; f < totalFrames; f++) {
    const norm = raw[f] / (maxRms * 0.72);
    const gated = norm < 0.12 ? 0 : Math.min(1, (norm - 0.12) / 0.88);
    // fast attack, smooth comedic decay
    smooth = gated > smooth ? smooth + (gated - smooth) * 0.65 : smooth + (gated - smooth) * 0.32;
    env[f] = smooth;
  }
  return env;
}

/** Generate synthetic lip-sync envelope directly from Polish text cadence (when no mic recorded yet) */
export function computeTextLipSync(text: string, timeInScene: number, speakDuration: number): number {
  const trimmed = text.trim();
  if (!trimmed || /^[.…]+$/.test(trimmed) || timeInScene < 0.05 || timeInScene > speakDuration - 0.08) {
    return 0;
  }
  const progress = Math.max(0, Math.min(0.999, timeInScene / Math.max(0.2, speakDuration)));
  const idx = Math.floor(progress * trimmed.length);
  const ch = trimmed[idx].toLowerCase();
  if (/[\s,.;:!?()\-—]/.test(ch)) return 0.04;

  const isVowel = /[aąeęioóuy]/.test(ch);
  const isLoud = trimmed === trimmed.toUpperCase() && trimmed.length > 4;
  const syllableWave = 0.5 + 0.5 * Math.sin(timeInScene * 27 + (ch.charCodeAt(0) % 7));
  const base = isVowel ? 0.55 + 0.45 * syllableWave : 0.25 + 0.35 * syllableWave;
  return Math.min(1, isLoud ? base * 1.2 : base * 0.92);
}

/** Copy an exact time range to a standalone AudioBuffer (used by both the per-scene processor and continuous-story capture). */
export function sliceAudioBuffer(
  buffer: AudioBuffer,
  trimStart = 0,
  trimEnd = 0
): AudioBuffer {
  const sr = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(trimStart * sr));
  const endSec = trimEnd > trimStart ? trimEnd : buffer.duration;
  const endSample = Math.min(buffer.length, Math.max(startSample + 256, Math.floor(endSec * sr)));
  const len = endSample - startSample;
  const out = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: len, sampleRate: sr });
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    out.copyToChannel(buffer.getChannelData(c).subarray(startSample, endSample), c);
  }
  return out;
}

export const RAW_MIC_STORAGE_KEY = 'odlotek_v1_raw_mic_mode';
export const AUTO_TRIM_REC_STORAGE_KEY = 'odlotek_v1_auto_trim_rec';

/** Shared getUserMedia constraints: raw 48kHz USB studio mode (disables Chrome's muddy WebRTC voice call filters!) */
export function getStudioMicConstraints(rawStudioMode: boolean): MediaStreamConstraints {
  if (rawStudioMode) {
    return {
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: { ideal: 1 },
        sampleRate: { ideal: 48000 },
      },
    };
  }
  return {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: false,
      channelCount: { ideal: 1 },
      sampleRate: { ideal: 48000 },
    },
  };
}

/** Pick best MediaRecorder MIME + high 192 kbps Opus bitrate for crystal-clear Fifine/USB speech */
export function getStudioRecorderConfig(): { mime: string; options?: MediaRecorderOptions } {
  const mime =
    ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'].find((m) =>
      typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
    ) || '';
  if (!mime) return { mime: '', options: { audioBitsPerSecond: 192000 } };
  return { mime, options: { mimeType: mime, audioBitsPerSecond: 192000 } };
}

/** Single source of truth for a scene's effective speaking duration (accounts for trim AND speed preset!) */
export function getEffectiveSpeakDuration(scene: Scene): number {
  if (scene.audioId && typeof scene.audioDurationSec === 'number' && scene.audioDurationSec > 0) {
    const rawDur = scene.audioDurationSec;
    const start = Math.max(0, Math.min(rawDur - 0.1, scene.audioTrimStart ?? 0));
    const end =
      scene.audioTrimEnd && scene.audioTrimEnd > start
        ? Math.min(rawDur, scene.audioTrimEnd)
        : rawDur;
    const trimmed = Math.max(0.2, end - start);
    const spd = Math.max(0.65, Math.min(1.6, scene.voiceEffects?.speed || 1));
    const tail =
      (scene.voiceEffects?.reverbAmount ?? 0) > 0.02 || (scene.voiceEffects?.echoAmount ?? 0) > 0.02
        ? 0.65
        : 0.05;
    return Math.max(0.35, trimmed / spd + tail);
  }
  return Math.max(0.6, scene.durationSec);
}

/** Automatically detect clean start/end speech bounds (removes dead-air before/after hitting Record!) */
export function detectSpeechBounds(
  buffer: AudioBuffer,
  padHeadSec = 0.06,
  padTailSec = 0.11
): { trimStart: number; trimEnd: number; savedSec: number } {
  const sr = buffer.sampleRate;
  const ch = buffer.getChannelData(0);
  const totalSec = buffer.duration;
  if (ch.length < sr * 0.45 || totalSec < 0.55) {
    return { trimStart: 0, trimEnd: 0, savedSec: 0 };
  }

  const win = Math.max(128, Math.floor(sr * 0.02)); // 20 ms frames
  const frameCount = Math.floor(ch.length / win);
  if (frameCount < 8) return { trimStart: 0, trimEnd: 0, savedSec: 0 };

  const rmsArr = new Float32Array(frameCount);
  let peakRms = 0;
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const base = f * win;
    for (let i = 0; i < win; i++) {
      const s = ch[base + i];
      sum += s * s;
    }
    const r = Math.sqrt(sum / win);
    rmsArr[f] = r;
    if (r > peakRms) peakRms = r;
  }

  if (peakRms < 0.008) return { trimStart: 0, trimEnd: 0, savedSec: 0 };

  // Measure adaptive room noise floor from quietest 15% of frames
  const sorted = Array.from(rmsArr).sort((a, b) => a - b);
  const floorIdx = Math.max(0, Math.floor(sorted.length * 0.15));
  const floorRms = sorted[floorIdx];
  // Speech onset threshold: safely above room hiss, low enough to keep soft consonants (s/f/h/p/k)
  const threshold = Math.max(0.011, Math.min(peakRms * 0.22, Math.max(floorRms * 2.9, peakRms * 0.075)));

  let firstFrame = -1;
  let lastFrame = -1;
  for (let f = 0; f < frameCount; f++) {
    if (rmsArr[f] >= threshold) {
      if (firstFrame === -1) firstFrame = f;
      lastFrame = f;
    }
  }
  if (firstFrame === -1 || lastFrame === -1) return { trimStart: 0, trimEnd: 0, savedSec: 0 };

  let startSec = Math.max(0, (firstFrame * win) / sr - padHeadSec);
  let endSec = Math.min(totalSec, ((lastFrame + 1) * win) / sr + padTailSec);

  // Snap to clean 0.02s increments
  startSec = Math.floor(startSec * 50) / 50;
  endSec = Math.ceil(endSec * 50) / 50;

  if (startSec < 0.06) startSec = 0;
  const trimmedTail = totalSec - endSec;
  if (trimmedTail < 0.08) endSec = totalSec;

  const finalDur = endSec - startSec;
  if (finalDur < 0.38) return { trimStart: 0, trimEnd: 0, savedSec: 0 };

  const savedSec = Math.max(0, totalSec - finalDur);
  if (savedSec < 0.14) return { trimStart: 0, trimEnd: 0, savedSec: 0 };

  return {
    trimStart: Number(startSec.toFixed(2)),
    trimEnd: endSec >= totalSec - 0.02 ? 0 : Number(endSec.toFixed(2)),
    savedSec: Number(savedSec.toFixed(2)),
  };
}

/** A scene-range generated from one uninterrupted teleprompter take. */
export interface ContinuousNarrationRange {
  startSec: number;
  endSec: number;
  /** True when a natural silence was used instead of the text-cadence fallback. */
  usesDetectedPause: boolean;
}

/**
 * Align a single uninterrupted narration recording to the episode's scene order.
 *
 * It prefers audible pauses close to the expected Polish-text cadence, but always has
 * a deterministic weighted fallback. That means a creator can speak naturally without
 * tapping Stop 24 times, while a pause-free take still yields usable scene clips.
 */
export function splitContinuousNarration(
  buffer: AudioBuffer,
  texts: readonly string[]
): ContinuousNarrationRange[] {
  if (texts.length === 0) return [];
  const sr = buffer.sampleRate;
  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const source = buffer.getChannelData(channel);
    for (let i = 0; i < mono.length; i++) mono[i] += source[i] / buffer.numberOfChannels;
  }
  const bounds = detectSpeechBounds(buffer, 0.02, 0.03);
  const startSec = bounds.trimStart;
  const endSec = bounds.trimEnd > startSec ? bounds.trimEnd : buffer.duration;
  const usableSec = Math.max(0.4 * texts.length, endSec - startSec);
  const frameSec = 0.02;
  const frameSamples = Math.max(128, Math.round(sr * frameSec));
  const rms: number[] = [];
  let peak = 0;
  for (let base = 0; base < mono.length; base += frameSamples) {
    const end = Math.min(mono.length, base + frameSamples);
    let power = 0;
    for (let i = base; i < end; i++) power += mono[i] * mono[i];
    const value = Math.sqrt(power / Math.max(1, end - base));
    rms.push(value);
    peak = Math.max(peak, value);
  }
  const ordered = [...rms].sort((a, b) => a - b);
  const roomFloor = ordered[Math.min(ordered.length - 1, Math.floor(ordered.length * 0.15))] ?? 0;
  const silenceThreshold = Math.max(0.008, Math.min(peak * 0.15, roomFloor * 2.2));
  const pauses: Array<{ at: number; length: number }> = [];
  let quietStart = -1;
  const firstFrame = Math.max(0, Math.floor(startSec / frameSec));
  const lastFrame = Math.min(rms.length - 1, Math.ceil(endSec / frameSec));
  for (let frame = firstFrame; frame <= lastFrame + 1; frame++) {
    const isQuiet = frame <= lastFrame && rms[frame] <= silenceThreshold;
    if (isQuiet && quietStart < 0) quietStart = frame;
    if ((!isQuiet || frame === lastFrame + 1) && quietStart >= 0) {
      const length = (frame - quietStart) * frameSec;
      if (length >= 0.18) {
        pauses.push({ at: (quietStart + (frame - quietStart) / 2) * frameSec, length });
      }
      quietStart = -1;
    }
  }

  // Words carry the main cadence; punctuation gets extra room so a narrator's natural phrasing wins over character count.
  const weights = texts.map((text) => {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const punctuation = (text.match(/[,.!?;:—–-]/g) ?? []).length;
    return Math.max(1, words + punctuation * 1.45 + Math.min(8, text.length / 32));
  });
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const ranges: ContinuousNarrationRange[] = [];
  let cursor = startSec;
  let usedWeight = 0;
  for (let index = 0; index < texts.length; index++) {
    usedWeight += weights[index];
    if (index === texts.length - 1) {
      ranges.push({ startSec: cursor, endSec, usesDetectedPause: false });
      break;
    }
    const expected = startSec + usableSec * (usedWeight / totalWeight);
    const minimumEnd = cursor + 0.32;
    const remainingMinimum = (texts.length - index - 1) * 0.32;
    const maximumEnd = endSec - remainingMinimum;
    // The window grows on long takes, but not enough to jump into a different story beat.
    const tolerance = Math.min(2.8, Math.max(0.55, usableSec * 0.075));
    const candidate = pauses
      .filter((pause) => pause.at > minimumEnd && pause.at < maximumEnd && Math.abs(pause.at - expected) <= tolerance)
      .sort((a, b) => {
        const scoreA = Math.abs(a.at - expected) - Math.min(0.35, a.length) * 0.25;
        const scoreB = Math.abs(b.at - expected) - Math.min(0.35, b.length) * 0.25;
        return scoreA - scoreB;
      })[0];
    const splitAt = Math.max(minimumEnd, Math.min(maximumEnd, candidate?.at ?? expected));
    ranges.push({ startSec: cursor, endSec: splitAt, usesDetectedPause: Boolean(candidate) });
    cursor = splitAt;
  }
  return ranges;
}

/** Remove electrical DC offset + apply micro anti-click fades at clip boundaries */
function removeDcAndFade(samples: Float32Array, sampleRate: number): Float32Array {
  const n = samples.length;
  if (n === 0) return samples;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += samples[i];
  const mean = sum / n;
  const out = new Float32Array(n);
  const fadeIn = Math.min(Math.floor(sampleRate * 0.006), Math.floor(n / 6));
  const fadeOut = Math.min(Math.floor(sampleRate * 0.012), Math.floor(n / 6));
  for (let i = 0; i < n; i++) {
    let v = samples[i] - mean;
    if (i < fadeIn) v *= i / Math.max(1, fadeIn);
    else if (i >= n - fadeOut) v *= (n - 1 - i) / Math.max(1, fadeOut);
    out[i] = v;
  }
  return out;
}

/** Adaptive lookahead downward expander — kills room/PC fan hiss smoothly without chopping soft Polish consonants! */
function applyNoiseGate(samples: Float32Array, sampleRate: number, minThreshold = 0.01): Float32Array {
  const n = samples.length;
  if (n < 256) return samples;

  // Estimate room noise floor from quietest 15% of 20ms RMS frames
  const win = Math.max(128, Math.floor(sampleRate * 0.02));
  const numFrames = Math.max(1, Math.floor(n / win));
  const frameRms: number[] = new Array(numFrames);
  let peakRms = 0;
  for (let f = 0; f < numFrames; f++) {
    let s = 0;
    const base = f * win;
    for (let i = 0; i < win; i++) {
      const v = samples[base + i];
      s += v * v;
    }
    const r = Math.sqrt(s / win);
    frameRms[f] = r;
    if (r > peakRms) peakRms = r;
  }
  frameRms.sort((a, b) => a - b);
  const noiseFloor = frameRms[Math.floor(numFrames * 0.14)] ?? 0;
  // Adaptive open threshold: 2.3× room floor, bounded safely below normal speech
  const openThresh = Math.max(minThreshold, Math.min(peakRms * 0.18, noiseFloor * 2.35));
  const closeThresh = openThresh * 0.48;

  const lookahead = Math.min(Math.floor(sampleRate * 0.008), 512);
  const envAtk = Math.exp(-1 / (sampleRate * 0.003));
  const envRel = Math.exp(-1 / (sampleRate * 0.045));
  const gainAtk = Math.exp(-1 / (sampleRate * 0.0035));
  const gainRel = Math.exp(-1 / (sampleRate * 0.16));
  const holdSamples = Math.floor(sampleRate * 0.115);
  const floorGain = 0.05; // -26 dB natural floor (sounds studio-clean, never sterile chopped dead air!)

  const out = new Float32Array(n);
  let env = 0;
  let gain = floorGain;
  let hold = 0;

  for (let i = 0; i < n; i++) {
    const laIdx = Math.min(n - 1, i + lookahead);
    const a = Math.abs(samples[laIdx]);
    env = a > env ? envAtk * env + (1 - envAtk) * a : envRel * env + (1 - envRel) * a;

    let target: number;
    if (env >= openThresh) {
      hold = holdSamples;
      target = 1;
    } else if (hold > 0) {
      hold -= 1;
      target = 1;
    } else if (env > closeThresh) {
      const ratio = (env - closeThresh) / Math.max(1e-5, openThresh - closeThresh);
      target = floorGain + (1 - floorGain) * (ratio * ratio);
    } else {
      target = floorGain;
    }

    gain = target > gain ? gainAtk * gain + (1 - gainAtk) * target : gainRel * gain + (1 - gainRel) * target;
    out[i] = samples[i] * gain;
  }
  return out;
}

/** Transparent dynamic high-band de-esser: softens sharp Polish s/ś/sz/c spikes without dulling natural clarity */
function applyDynamicDeEsser(samples: Float32Array, sampleRate: number, strength = 0.42): Float32Array {
  const n = samples.length;
  if (n < 128 || sampleRate < 16000 || strength <= 0.01) return samples;
  const out = new Float32Array(n);
  // 1-pole high-pass sidechain centered around ~5.5 kHz
  const rc = 1 / (2 * Math.PI * 5500);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  const atk = Math.exp(-1 / (sampleRate * 0.0018));
  const rel = Math.exp(-1 / (sampleRate * 0.032));

  let prevX = 0;
  let hp = 0;
  let hpEnv = 0;
  let fullEnv = 0;
  let gr = 1;

  for (let i = 0; i < n; i++) {
    const x = samples[i];
    hp = alpha * (hp + x - prevX);
    prevX = x;
    const ah = Math.abs(hp);
    const af = Math.abs(x);
    hpEnv = ah > hpEnv ? atk * hpEnv + (1 - atk) * ah : rel * hpEnv + (1 - rel) * ah;
    fullEnv = af > fullEnv ? atk * fullEnv + (1 - atk) * af : rel * fullEnv + (1 - rel) * af;

    // Trigger only when high-frequency sibilance dominates AND signal is audible
    const sibRatio = hpEnv / Math.max(0.015, fullEnv);
    const targetGr =
      hpEnv > 0.025 && sibRatio > 0.46
        ? Math.max(1 - strength, 1 - (sibRatio - 0.46) * strength * 2.1)
        : 1;
    gr = targetGr < gr ? atk * gr + (1 - atk) * targetGr : rel * gr + (1 - rel) * targetGr;
    // Attenuate ONLY the high-frequency band (`hp`), leaving warm voice body completely untouched!
    out[i] = (x - hp) + hp * gr;
  }
  return out;
}

/**
 * Clean time-preserving granular OLA (Overlap-Add) pitch shifter!
 * Shifts voice pitch by `semitones` WITHOUT changing duration/speed.
 */
function pitchShiftChannelOLA(
  input: Float32Array,
  sampleRate: number,
  semitones: number,
  speed = 1
): Float32Array {
  const pitchFactor = Math.pow(2, semitones / 12);
  const clampedSpeed = Math.max(0.65, Math.min(1.6, speed));
  const outLen = Math.max(256, Math.floor(input.length / clampedSpeed));

  if (Math.abs(semitones) < 0.05 && Math.abs(clampedSpeed - 1) < 0.02) {
    return new Float32Array(input);
  }

  // Grain size ~42ms tuned for human speech clarity
  const grainSize = Math.max(512, Math.min(4096, Math.floor(sampleRate * 0.042)));
  const hopOut = Math.floor(grainSize / 4);
  const hopIn = hopOut * clampedSpeed;

  const win = new Float32Array(grainSize);
  for (let i = 0; i < grainSize; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (grainSize - 1)));
  }

  const out = new Float32Array(outLen);
  const norm = new Float32Array(outLen);

  let inPos = 0;
  for (let outPos = 0; outPos < outLen; outPos += hopOut) {
    for (let i = 0; i < grainSize; i++) {
      const dst = outPos + i;
      if (dst >= outLen) break;
      const srcIdx = inPos + i * pitchFactor;
      const i0 = Math.floor(srcIdx);
      if (i0 >= 0 && i0 + 1 < input.length) {
        const frac = srcIdx - i0;
        const sample = input[i0] * (1 - frac) + input[i0 + 1] * frac;
        const w = win[i];
        out[dst] += sample * w;
        norm[dst] += w;
      }
    }
    inPos += hopIn;
    if (inPos >= input.length) break;
  }

  for (let i = 0; i < outLen; i++) {
    if (norm[i] > 0.0001) out[i] /= norm[i];
  }
  return out;
}

/** Create procedural convolution reverb impulse */
function createReverbImpulse(ctx: BaseAudioContext, duration = 1.1, decay = 2.8): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * duration);
  const impulse = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const ch = impulse.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      ch[i] = (Math.random() * 2 - 1) * env * 0.55;
    }
  }
  return impulse;
}

/** Soft saturation curve for megaphone/phone/radio warmth */
function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/** Process a recorded microphone AudioBuffer through the full Voice Changer & YouTube DSP chain */
export async function processVoiceBuffer(
  rawBuffer: AudioBuffer,
  fx: VoiceEffectSettings,
  trimStart = 0,
  trimEnd = 0
): Promise<AudioBuffer> {
  const sliced = sliceAudioBuffer(rawBuffer, trimStart, trimEnd);
  const sr = sliced.sampleRate;

  // Mix to crisp mono voice, strip DC offset + add anti-click boundary fades
  const rawMono = new Float32Array(sliced.length);
  for (let c = 0; c < sliced.numberOfChannels; c++) {
    const ch = sliced.getChannelData(c);
    for (let i = 0; i < sliced.length; i++) {
      rawMono[i] += ch[i] / sliced.numberOfChannels;
    }
  }
  const mono = removeDcAndFade(rawMono, sr);

  const useStudioEq = fx.filterMode === 'none' && fx.studioEnhance !== false;
  const useDeEsser = fx.filterMode === 'none' && fx.deEsser !== false;
  const isStudioPro = fx.presetId === 'studio_pro';

  const gated = fx.noiseGate ? applyNoiseGate(mono, sr, 0.009) : mono;
  const deEssed = useDeEsser ? applyDynamicDeEsser(gated, sr, isStudioPro ? 0.48 : 0.36) : gated;
  const shifted = pitchShiftChannelOLA(deEssed, sr, fx.pitchSemitones, fx.speed);

  let blended = shifted;
  if (fx.subLayer) {
    const sub = pitchShiftChannelOLA(deEssed, sr, fx.pitchSemitones - 7, fx.speed);
    blended = new Float32Array(shifted.length);
    for (let i = 0; i < shifted.length; i++) {
      blended[i] = shifted[i] * 0.72 + (sub[i] ?? 0) * 0.55;
    }
  }

  const tailSec = fx.reverbAmount > 0.02 || fx.echoAmount > 0.02 ? 0.65 : 0.05;
  const totalSamples = Math.max(256, blended.length + Math.floor(tailSec * sr));

  const outCh = fx.reverbAmount > 0.02 ? 2 : 1;
  const offline = new OfflineAudioContext(outCh, totalSamples, sr);
  const srcBuf = offline.createBuffer(1, blended.length, sr);
  srcBuf.copyToChannel(new Float32Array(blended), 0);

  const src = offline.createBufferSource();
  src.buffer = srcBuf;

  let head: AudioNode = src;

  // Steep 24 dB/oct Butterworth high-pass @ 82 Hz: wipes desk bumps, sub-rumble & heavy p/b plosives!
  for (let stage = 0; stage < 2; stage++) {
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 82;
    hp.Q.value = 0.707;
    head.connect(hp);
    head = hp;
  }

  // Broadcast podcast / YouTube EQ tailored for USB condenser & dynamic mics (e.g. Fifine Q6)
  if (fx.filterMode === 'none') {
    if (useStudioEq) {
      // 1) Rich chest warmth
      const warmth = offline.createBiquadFilter();
      warmth.type = 'peaking';
      warmth.frequency.value = 148;
      warmth.Q.value = 0.85;
      warmth.gain.value = isStudioPro ? 2.5 : 1.7;
      head.connect(warmth);
      head = warmth;

      // 2) Bedroom / cardboard boxiness cut (de-mud)
      const deMud = offline.createBiquadFilter();
      deMud.type = 'peaking';
      deMud.frequency.value = 315;
      deMud.Q.value = 1.35;
      deMud.gain.value = isStudioPro ? -3.6 : -2.6;
      head.connect(deMud);
      head = deMud;

      // 3) Open midrange clarity (tiny nasal scoop)
      const deNasal = offline.createBiquadFilter();
      deNasal.type = 'peaking';
      deNasal.frequency.value = 960;
      deNasal.Q.value = 1.5;
      deNasal.gain.value = isStudioPro ? -1.4 : -0.9;
      head.connect(deNasal);
      head = deNasal;

      // 4) Crisp Polish vocal articulation / presence
      const presence = offline.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 3300;
      presence.Q.value = 1.05;
      presence.gain.value = isStudioPro ? 3.4 : 2.6;
      head.connect(presence);
      head = presence;

      // 5) Gentle static sibilance notch around sharp condenser peak
      if (useDeEsser && sr > 16000) {
        const sibDip = offline.createBiquadFilter();
        sibDip.type = 'peaking';
        sibDip.frequency.value = 6850;
        sibDip.Q.value = 2.2;
        sibDip.gain.value = isStudioPro ? -2.0 : -1.4;
        head.connect(sibDip);
        head = sibDip;
      }

      // 6) Silky studio air shelf (also restores brightness on clips recorded with Chrome noise suppression!)
      if (sr >= 24000) {
        const air = offline.createBiquadFilter();
        air.type = 'highshelf';
        air.frequency.value = Math.min(10200, sr * 0.42);
        air.gain.value = isStudioPro ? 2.9 : 2.0;
        head.connect(air);
        head = air;
      }
    } else {
      const presence = offline.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 3200;
      presence.Q.value = 1.0;
      presence.gain.value = 1.5;
      head.connect(presence);
      head = presence;
    }
  } else if (fx.filterMode === 'phone') {
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 1.4;
    const drive = offline.createWaveShaper();
    drive.curve = makeDriveCurve(14);
    head.connect(bp);
    bp.connect(drive);
    head = drive;
  } else if (fx.filterMode === 'megaphone') {
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 1.8;
    const drive = offline.createWaveShaper();
    drive.curve = makeDriveCurve(38);
    head.connect(bp);
    bp.connect(drive);
    head = drive;
  } else if (fx.filterMode === 'radio') {
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 1.0;
    const drive = offline.createWaveShaper();
    drive.curve = makeDriveCurve(22);
    head.connect(bp);
    bp.connect(drive);
    head = drive;
  } else if (fx.filterMode === 'muffled') {
    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    head.connect(lp);
    head = lp;
  }

  // Dual-stage broadcast vocal compression (smooth leveler + fast peak catcher for yells like "ZAŁOGA!")
  if (fx.compressor) {
    const leveler = offline.createDynamicsCompressor();
    leveler.threshold.value = isStudioPro ? -25 : -23;
    leveler.knee.value = 20;
    leveler.ratio.value = isStudioPro ? 2.6 : 2.2;
    leveler.attack.value = 0.014;
    leveler.release.value = 0.18;
    head.connect(leveler);

    const punch = offline.createDynamicsCompressor();
    punch.threshold.value = -13;
    punch.knee.value = 8;
    punch.ratio.value = 4.2;
    punch.attack.value = 0.003;
    punch.release.value = 0.075;
    leveler.connect(punch);
    head = punch;
  }

  const master = offline.createGain();
  master.gain.value = Math.max(0.2, Math.min(2.8, fx.gain));

  // Dry signal
  head.connect(master);

  // Echo / delay
  if (fx.echoAmount > 0.02) {
    const delay = offline.createDelay(0.6);
    delay.delayTime.value = 0.19;
    const fb = offline.createGain();
    fb.gain.value = Math.min(0.55, fx.echoAmount * 0.6);
    const wet = offline.createGain();
    wet.gain.value = fx.echoAmount * 0.55;
    head.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(master);
  }

  // Reverb (thought/flashback)
  if (fx.reverbAmount > 0.02) {
    const conv = offline.createConvolver();
    conv.buffer = createReverbImpulse(offline, 0.9, 2.7);
    const wet = offline.createGain();
    wet.gain.value = fx.reverbAmount * 0.7;
    head.connect(conv);
    conv.connect(wet);
    wet.connect(master);
  }

  master.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();

  // Mandatory final voice master: active-speech loudness leveling + a transparent soft limiter.
  // This sits AFTER the creative gain/preset chain, so an accidental low or high Gain control still resolves
  // to a clean, intelligible scene level instead of making the episode jump between lines.
  {
    const ch0 = rendered.getChannelData(0);
    let peak = 0;
    const win = Math.max(128, Math.floor(sr * 0.025));
    const framePowers: number[] = [];
    for (let base = 0; base < ch0.length; base += win) {
      const end = Math.min(ch0.length, base + win);
      let sum = 0;
      for (let i = base; i < end; i++) {
        const v = ch0[i];
        const a = Math.abs(v);
        if (a > peak) peak = a;
        sum += v * v;
      }
      const pwr = sum / Math.max(1, end - base);
      if (pwr > 0.00018) framePowers.push(pwr); // active speech gate (~-37 dBFS)
    }

    if (peak > 0.008) {
      let activeRms = peak * 0.28;
      if (framePowers.length > 0) {
        let pSum = 0;
        for (let i = 0; i < framePowers.length; i++) pSum += framePowers[i];
        activeRms = Math.sqrt(pSum / framePowers.length);
      }
      // Deliberately independent from fx.gain: Gain may colour the dynamics before this point, but cannot make one line louder than another.
      const targetRms = isStudioPro ? 0.18 : 0.165;
      const rmsScale = activeRms > 0.004 ? targetRms / activeRms : 1;
      // Wide but safe makeup range lets a quiet USB take recover, while the gate prevents room hiss from being promoted.
      const scale = Math.max(0.22, Math.min(7.5, rmsScale));
      const knee = 0.74;
      const ceiling = 0.92; // conservative headroom for BGM/SFX mixing and lossy export
      const range = ceiling - knee;

      for (let c = 0; c < rendered.numberOfChannels; c++) {
        const ch = rendered.getChannelData(c);
        for (let i = 0; i < ch.length; i++) {
          const x = ch[i] * scale;
          const ax = Math.abs(x);
          if (ax <= knee) {
            ch[i] = x;
          } else {
            // Smooth warm analog tanh soft-limiter above -2 dBFS
            const over = (ax - knee) / range;
            const limited = knee + range * Math.tanh(over);
            ch[i] = x < 0 ? -limited : limited;
          }
        }
      }
    }
  }

  return rendered;
}

// ============================================================
// 14 PROCEDURAL STUDIO-GRADE FOLEY & SUBTLE EDITING SFX
// (Natural filtered noise, room ambience & physical transients —
//  NO harsh buzzing browser sawtooth beeps; narration stays #1!)
// ============================================================
const sfxCache = new Map<string, AudioBuffer>();

export async function renderSfxBuffer(sfxId: SfxId, sampleRate = 48000): Promise<AudioBuffer> {
  const key = `${sfxId}@${sampleRate}`;
  const cached = sfxCache.get(key);
  if (cached) return cached;

  const durations: Record<SfxId, number> = {
    boom: 0.95,
    drama: 1.35,
    beep: 0.36,
    scratch: 0.30,
    trombone: 1.45,
    pop: 0.11,
    slap: 0.22,
    ding: 0.95,
    boing: 0.32,
    whoosh: 0.36,
    airhorn: 0.72,
    crickets: 1.35,
    ping: 0.42,
    tada: 1.05,
  };

  const dur = durations[sfxId];
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * sampleRate), sampleRate);
  const dry = ctx.createGain();
  dry.gain.value = 0.62;
  dry.connect(ctx.destination);

  // Subtle natural room tail so foley sits like a real studio recording instead of raw dry oscillator!
  const roomConv = ctx.createConvolver();
  roomConv.buffer = createReverbImpulse(ctx, 0.34, 3.8);
  const roomWet = ctx.createGain();
  roomWet.gain.value = 0.18;
  roomConv.connect(roomWet);
  roomWet.connect(ctx.destination);

  const out = ctx.createGain();
  out.gain.value = 1.0;
  out.connect(dry);
  out.connect(roomConv);

  // Warm pink-tinted noise buffer (Paul Kellet's filter — sounds like real air/wood/cloth instead of harsh white hiss!)
  const len = Math.ceil(dur * sampleRate);
  const pinkBuf = ctx.createBuffer(2, len, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = pinkBuf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.16;
      b6 = w * 0.115926;
    }
  }

  switch (sfxId) {
    case 'boom': {
      // Warm cinematic felt-mallet bass thud (tight sub punch, zero harsh clipping!)
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, 0);
      osc.frequency.exponentialRampToValueAtTime(48, 0.09);
      osc.frequency.exponentialRampToValueAtTime(32, 0.88);
      const lpSub = ctx.createBiquadFilter();
      lpSub.type = 'lowpass';
      lpSub.frequency.value = 180;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, 0);
      g.gain.linearRampToValueAtTime(0.92, 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, 0.9);
      osc.connect(lpSub);
      lpSub.connect(g);
      g.connect(out);
      osc.start(0);
      osc.stop(0.92);

      // Soft muffled leather drum-head transient
      const hit = ctx.createBufferSource();
      hit.buffer = pinkBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, 0);
      lp.frequency.exponentialRampToValueAtTime(95, 0.14);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.68, 0);
      hg.gain.exponentialRampToValueAtTime(0.001, 0.16);
      hit.connect(lp);
      lp.connect(hg);
      hg.connect(out);
      hit.start(0);
      hit.stop(0.18);
      break;
    }

    case 'drama': {
      // Low muted felt-piano / cello suspense chord (D minor, warm low-passed resonance)
      const notes = [73.42, 110.0, 146.83, 174.61, 220.0];
      notes.forEach((f, idx) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f * (1 + (idx % 2 === 0 ? 0.0018 : -0.0018)), 0);
        const o2 = ctx.createOscillator();
        o2.type = 'sine';
        o2.frequency.value = f * 2.002;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(780, 0);
        lp.frequency.exponentialRampToValueAtTime(210, 1.25);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, 0);
        g.gain.linearRampToValueAtTime(idx < 2 ? 0.24 : 0.14, 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, 1.3);
        const g2 = ctx.createGain();
        g2.gain.value = 0.22;
        o.connect(lp);
        o2.connect(g2);
        g2.connect(lp);
        lp.connect(g);
        g.connect(out);
        o.start(0);
        o2.start(0);
        o.stop(1.32);
        o2.stop(1.32);
      });
      break;
    }

    case 'beep': {
      // Soft broadcast censor tone (smooth 10 ms fades, low glare)
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 960;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, 0);
      g.gain.linearRampToValueAtTime(0.28, 0.012);
      g.gain.setValueAtTime(0.28, 0.31);
      g.gain.linearRampToValueAtTime(0.001, 0.35);
      o.connect(g);
      g.connect(dry);
      o.start(0);
      o.stop(0.36);
      break;
    }

    case 'scratch': {
      // Crisp realistic tape-stop / turntable needle halt (short dry friction, no sci-fi siren!)
      const ns = ctx.createBufferSource();
      ns.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900, 0);
      bp.frequency.exponentialRampToValueAtTime(320, 0.24);
      bp.Q.value = 1.9;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.75, 0);
      ng.gain.exponentialRampToValueAtTime(0.001, 0.26);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      ns.start(0);
      ns.stop(0.28);

      const th = ctx.createOscillator();
      th.type = 'triangle';
      th.frequency.setValueAtTime(220, 0);
      th.frequency.exponentialRampToValueAtTime(55, 0.22);
      const tlp = ctx.createBiquadFilter();
      tlp.type = 'lowpass';
      tlp.frequency.value = 460;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.36, 0);
      tg.gain.exponentialRampToValueAtTime(0.001, 0.23);
      th.connect(tlp);
      tlp.connect(tg);
      tg.connect(dry);
      th.start(0);
      th.stop(0.25);
      break;
    }

    case 'trombone': {
      // Warm muted acoustic horn sigh (formant bandpass, subtle room)
      const notes = [
        { f: 233.08, t: 0.0, d: 0.26 },
        { f: 220.0, t: 0.28, d: 0.26 },
        { f: 207.65, t: 0.56, d: 0.26 },
        { f: 196.0, t: 0.84, d: 0.56, slide: 181 },
      ];
      for (const n of notes) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(n.f, n.t);
        if (n.slide) o.frequency.exponentialRampToValueAtTime(n.slide, n.t + n.d);
        const bp = ctx.createBiquadFilter();
        bp.type = 'lowpass';
        bp.frequency.setValueAtTime(620, n.t);
        bp.frequency.exponentialRampToValueAtTime(340, n.t + n.d);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, n.t);
        g.gain.linearRampToValueAtTime(0.28, n.t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, n.t + n.d);
        o.connect(bp);
        bp.connect(g);
        g.connect(out);
        o.start(n.t);
        o.stop(n.t + n.d + 0.02);
      }
      break;
    }

    case 'pop': {
      // Tiny organic cork / mouth editing pop (clean subtle Premiere-style cut pop!)
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(310, 0);
      o.frequency.exponentialRampToValueAtTime(640, 0.028);
      o.frequency.exponentialRampToValueAtTime(260, 0.075);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, 0);
      g.gain.linearRampToValueAtTime(0.45, 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, 0.085);
      o.connect(g);
      g.connect(dry);
      o.start(0);
      o.stop(0.095);

      const click = ctx.createBufferSource();
      click.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 2.0;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.32, 0);
      cg.gain.exponentialRampToValueAtTime(0.001, 0.018);
      click.connect(bp);
      bp.connect(cg);
      cg.connect(dry);
      click.start(0);
      click.stop(0.022);
      break;
    }

    case 'slap': {
      // Realistic dry desk / palm impact slap (dual micro-transient + low body thump!)
      [0, 0.011].forEach((offset, i) => {
        const ns = ctx.createBufferSource();
        ns.buffer = pinkBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(i === 0 ? 1550 : 980, offset);
        bp.frequency.exponentialRampToValueAtTime(420, offset + 0.12);
        bp.Q.value = 0.85;
        const g = ctx.createGain();
        g.gain.setValueAtTime(i === 0 ? 0.95 : 0.65, offset);
        g.gain.exponentialRampToValueAtTime(0.001, offset + 0.14);
        ns.connect(bp);
        bp.connect(g);
        g.connect(out);
        ns.start(offset);
        ns.stop(offset + 0.16);
      });
      const body = ctx.createOscillator();
      body.type = 'sine';
      body.frequency.setValueAtTime(165, 0);
      body.frequency.exponentialRampToValueAtTime(68, 0.065);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.45, 0);
      bg.gain.exponentialRampToValueAtTime(0.001, 0.075);
      body.connect(bg);
      bg.connect(out);
      body.start(0);
      body.stop(0.08);
      break;
    }

    case 'ding': {
      // Authentic brass counter / hotel service bell (inharmonic real partials + tiny metal clapper tap)
      const partials = [
        { f: 1174.66, a: 0.34, d: 0.88 },
        { f: 2372.8, a: 0.16, d: 0.52 },
        { f: 3500.4, a: 0.07, d: 0.28 },
        { f: 4910.0, a: 0.03, d: 0.12 },
      ];
      partials.forEach((p) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = p.f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, 0);
        g.gain.linearRampToValueAtTime(p.a, 0.003);
        g.gain.exponentialRampToValueAtTime(0.001, p.d);
        o.connect(g);
        g.connect(out);
        o.start(0);
        o.stop(p.d + 0.02);
      });
      const tap = ctx.createBufferSource();
      tap.buffer = pinkBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.32, 0);
      tg.gain.exponentialRampToValueAtTime(0.001, 0.015);
      tap.connect(hp);
      hp.connect(tg);
      tg.connect(dry);
      tap.start(0);
      tap.stop(0.02);
      break;
    }

    case 'boing': {
      // Subtle acoustic wooden/bass pluck bend (tasteful instead of cheesy cartoon spring!)
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(145, 0);
      o.frequency.exponentialRampToValueAtTime(240, 0.08);
      o.frequency.exponentialRampToValueAtTime(195, 0.28);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(680, 0);
      lp.frequency.exponentialRampToValueAtTime(220, 0.28);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45, 0);
      g.gain.exponentialRampToValueAtTime(0.001, 0.29);
      o.connect(lp);
      lp.connect(g);
      g.connect(out);
      o.start(0);
      o.stop(0.30);
      break;
    }

    case 'whoosh': {
      // Natural cinematic air/fabric swipe (warm stereo pink noise sweep)
      const ns = ctx.createBufferSource();
      ns.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(160, 0);
      bp.frequency.exponentialRampToValueAtTime(920, 0.13);
      bp.frequency.exponentialRampToValueAtTime(150, 0.34);
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.005, 0);
      g.gain.linearRampToValueAtTime(0.82, 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, 0.34);
      ns.connect(bp);
      bp.connect(g);
      g.connect(out);
      ns.start(0);
      ns.stop(0.35);
      break;
    }

    case 'airhorn': {
      // Restrained distant brass accent stab (warm LP filter, no ear-bleed)
      [293.66, 369.99, 440.0].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f * 0.985, 0);
        o.frequency.exponentialRampToValueAtTime(f, 0.035);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1050;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, 0);
        g.gain.linearRampToValueAtTime(0.20, 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, 0.65);
        o.connect(lp);
        lp.connect(g);
        g.connect(out);
        o.start(0);
        o.stop(0.68);
      });
      break;
    }

    case 'crickets': {
      // Soft realistic night crickets with gentle low ambient air bed
      const air = ctx.createBufferSource();
      air.buffer = pinkBuf;
      const abp = ctx.createBiquadFilter();
      abp.type = 'bandpass';
      abp.frequency.value = 600;
      const ag = ctx.createGain();
      ag.gain.setValueAtTime(0.001, 0);
      ag.gain.linearRampToValueAtTime(0.055, 0.25);
      ag.gain.setValueAtTime(0.055, 1.05);
      ag.gain.exponentialRampToValueAtTime(0.001, 1.32);
      air.connect(abp);
      abp.connect(ag);
      ag.connect(out);
      air.start(0);
      air.stop(1.34);

      [0.12, 0.74].forEach((start) => {
        for (let p = 0; p < 4; p++) {
          const t = start + p * 0.048;
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = 4120 + (p % 2) * 85;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.095, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
          o.connect(g);
          g.connect(out);
          o.start(t);
          o.stop(t + 0.04);
        }
      });
      break;
    }

    case 'ping': {
      // Warm minimal marimba / Rhodes double-tap (pleasant & modern)
      [
        { f: 587.33, t: 0, d: 0.16, a: 0.26 },
        { f: 880.0, t: 0.09, d: 0.30, a: 0.22 },
      ].forEach((n) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = n.f;
        const h = ctx.createOscillator();
        h.type = 'sine';
        h.frequency.value = n.f * 3;
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.05, n.t);
        hg.gain.exponentialRampToValueAtTime(0.001, n.t + 0.04);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, n.t);
        g.gain.linearRampToValueAtTime(n.a, n.t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, n.t + n.d);
        o.connect(g);
        h.connect(hg);
        hg.connect(g);
        g.connect(out);
        o.start(n.t);
        h.start(n.t);
        o.stop(n.t + n.d + 0.02);
        h.stop(n.t + 0.05);
      });
      break;
    }

    case 'tada': {
      // Soft rolled Rhodes Cmaj9 chord (clean warm outro chime instead of arcade fanfare!)
      [
        { f: 261.63, t: 0.0, a: 0.18 },
        { f: 329.63, t: 0.045, a: 0.16 },
        { f: 392.0, t: 0.09, a: 0.15 },
        { f: 493.88, t: 0.135, a: 0.13 },
        { f: 587.33, t: 0.18, a: 0.11 },
      ].forEach((n) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = n.f;
        const o2 = ctx.createOscillator();
        o2.type = 'triangle';
        o2.frequency.value = n.f * 2;
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.18, n.t);
        g2.gain.exponentialRampToValueAtTime(0.001, n.t + 0.18);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, n.t);
        g.gain.linearRampToValueAtTime(n.a, n.t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, 0.98);
        o.connect(g);
        o2.connect(g2);
        g2.connect(g);
        g.connect(out);
        o.start(n.t);
        o2.start(n.t);
        o.stop(1.02);
        o2.stop(n.t + 0.2);
      });
      break;
    }
  }

  const buf = await ctx.startRendering();
  sfxCache.set(key, buf);
  return buf;
}

export async function previewSfx(sfxId: SfxId, volume = 0.8): Promise<void> {
  const ctx = getAudioContext();
  const buf = await renderSfxBuffer(sfxId, ctx.sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = volume;
  src.connect(g);
  g.connect(ctx.destination);
  src.start();
}

// ============================================================
// 6 PROCEDURAL COPYRIGHT-FREE BGM LOOPS
// ============================================================
const bgmCache = new Map<string, AudioBuffer>();

export async function renderBgmLoop(bgmId: BgmId, sampleRate = 48000): Promise<AudioBuffer | null> {
  if (bgmId === 'none') return null;
  const key = `${bgmId}@${sampleRate}`;
  const cached = bgmCache.get(key);
  if (cached) return cached;

  const loopSec = bgmId === 'chaos' ? 4.0 : 8.0;
  const ctx = new OfflineAudioContext(2, Math.ceil(loopSec * sampleRate), sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.45;
  master.connect(ctx.destination);

  const playNote = (
    freq: number,
    t: number,
    d: number,
    vol: number,
    type: OscillatorType = 'triangle',
    cutoff = 1600
  ) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(lp);
    lp.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + d + 0.02);
  };

  if (bgmId === 'elevator') {
    // Silly ironic bossa-nova elevator loop (C maj7 -> A min7 -> D min7 -> G7)
    const chords = [
      { bass: 130.81, notes: [261.63, 329.63, 392.0, 493.88] },
      { bass: 110.0, notes: [220.0, 261.63, 329.63, 392.0] },
      { bass: 146.83, notes: [293.66, 349.23, 440.0, 523.25] },
      { bass: 98.0, notes: [246.94, 293.66, 349.23, 392.0] },
    ];
    chords.forEach((ch, bar) => {
      const b0 = bar * 2.0;
      playNote(ch.bass, b0, 0.55, 0.32, 'sine', 500);
      playNote(ch.bass * 1.5, b0 + 0.75, 0.45, 0.24, 'sine', 500);
      playNote(ch.bass, b0 + 1.5, 0.4, 0.28, 'sine', 500);
      [0.0, 0.75, 1.25].forEach((off) => {
        ch.notes.forEach((n) => playNote(n, b0 + off, 0.35, 0.09, 'triangle', 1200));
      });
    });
    const mel = [523.25, 0, 659.25, 587.33, 523.25, 440, 0, 523.25, 587.33, 0, 698.46, 659.25, 587.33, 493.88, 392, 0];
    mel.forEach((f, i) => {
      if (f > 0) playNote(f, i * 0.5, 0.36, 0.14, 'sine', 1800);
    });
  } else if (bgmId === 'lofi') {
    const chords = [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63],
      [130.81, 164.81, 196.0, 246.94],
    ];
    chords.forEach((ch, bar) => {
      const b0 = bar * 2.0;
      ch.forEach((n) => playNote(n, b0, 1.85, 0.12, 'triangle', 750));
      // soft lo-fi kick on beats 1 and 3
      [0, 1.0, 1.5].forEach((off, idx) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(110, b0 + off);
        o.frequency.exponentialRampToValueAtTime(42, b0 + off + 0.14);
        const g = ctx.createGain();
        g.gain.setValueAtTime(idx === 2 ? 0.18 : 0.32, b0 + off);
        g.gain.exponentialRampToValueAtTime(0.001, b0 + off + 0.18);
        o.connect(g);
        g.connect(master);
        o.start(b0 + off);
        o.stop(b0 + off + 0.2);
      });
    });
  } else if (bgmId === 'detective') {
    // Sneaky pizzicato plucks
    const seq = [146.83, 0, 174.61, 0, 220.0, 207.65, 196.0, 0, 146.83, 0, 174.61, 164.81, 146.83, 0, 110.0, 130.81];
    seq.forEach((f, i) => {
      if (f > 0) playNote(f, i * 0.5, 0.18, 0.34, 'triangle', 1400);
    });
  } else if (bgmId === 'chaos') {
    // Fast comedic chase arpeggio
    const notes = [261.63, 311.13, 392.0, 466.16, 392.0, 311.13, 293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 246.94, 293.66, 392.0, 493.88];
    notes.forEach((f, i) => {
      playNote(f, i * 0.25, 0.16, 0.22, 'square', 1100);
      playNote(f * 0.5, i * 0.25, 0.18, 0.24, 'triangle', 500);
    });
  } else if (bgmId === 'drama') {
    [55, 110, 164.81, 130.81].forEach((f, i) => {
      playNote(f, 0, 7.95, i < 2 ? 0.24 : 0.1, 'sawtooth', 320);
    });
  }

  const buf = await ctx.startRendering();
  bgmCache.set(key, buf);
  return buf;
}

/** Create an AudioBuffer safely across all browsers (without allocating an OfflineAudioContext!) */
function createPcmAudioBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
  const safeLen = Math.max(1, length);
  try {
    return new AudioBuffer({ numberOfChannels: channels, length: safeLen, sampleRate });
  } catch {
    return getAudioContext().createBuffer(channels, safeLen, sampleRate);
  }
}

/** Synthesize comedic cartoon "babble-talk" audio in pure JS PCM (~0.4 ms/scene — ~50x faster than OfflineAudioContext!) */
export async function renderDemoBabble(
  text: string,
  durationSec: number,
  basePitchHz: number,
  sampleRate = 48000
): Promise<AudioBuffer> {
  const safeDur = Math.max(0.3, durationSec);
  const totalSamples = Math.max(1, Math.ceil(safeDur * sampleRate));
  const buf = createPcmAudioBuffer(1, totalSamples, sampleRate);
  const trimmed = text.trim();
  if (!trimmed || /^[.…]+$/.test(trimmed)) return buf;

  const out = buf.getChannelData(0);
  const words = trimmed.split(/\s+/).filter(Boolean);
  const isLoud =
    (trimmed === trimmed.toUpperCase() && trimmed.length > 4) ||
    (trimmed.includes('!') && trimmed.split('!').length >= 3);
  const masterGain = isLoud ? 0.21 : 0.155;

  // Reserve natural micro-pauses for commas, periods, ellipses & exclamation marks!
  const punctUnits = words.map((w) =>
    /(\.\.\.|…|[.!?]["”»]?)$/.test(w) ? 3.4 : /[,;:–—]$/.test(w) ? 1.6 : 0.45
  );
  const wordUnits = words.map((w) => Math.max(2.2, w.length));
  const totalUnits = Math.max(1, wordUnits.reduce((a, b) => a + b, 0) + punctUnits.reduce((a, b) => a + b, 0));

  const usable = Math.max(0.25, safeDur - 0.14);
  let t = 0.05;
  const invSr = 1 / sampleRate;

  for (let wi = 0; wi < words.length; wi++) {
    const w = words[wi];
    const isShoutWord = w.length >= 3 && w === w.toUpperCase() && /[A-ZĄĆĘŁŃÓŚŹŻ]/.test(w);
    const cleanLen = w.replace(/[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ0-9]/g, '').length;
    if (cleanLen === 0) {
      t += (punctUnits[wi] / totalUnits) * usable;
      continue;
    }
    const syllables = Math.max(1, Math.min(5, Math.ceil(cleanLen / 2.7)));
    const wDur = (wordUnits[wi] / totalUnits) * usable;
    const step = wDur / syllables;
    const cutoff = isShoutWord || isLoud ? 1450 : 920;
    const lpAlpha = Math.min(0.95, (2 * Math.PI * cutoff) / (2 * Math.PI * cutoff + sampleRate));

    for (let s = 0; s < syllables; s++) {
      const code = w.charCodeAt(Math.min(w.length - 1, s * 2));
      const ratio = 0.89 + ((code % 9) / 8) * 0.26;
      const f = basePitchHz * ratio * (isShoutWord ? 1.15 : isLoud ? 1.08 : 1);
      const endMul =
        s === syllables - 1 && w.includes('?')
          ? 1.24
          : s === syllables - 1 && /[.!]$/.test(w)
          ? 0.88
          : 1.02;
      const f0 = f * 0.96;
      const f1 = f * endMul;
      const blip = Math.max(0.028, step * 0.72);
      const startIdx = Math.max(0, Math.floor(t * sampleRate));
      const lenIdx = Math.min(totalSamples - startIdx, Math.ceil(blip * sampleRate));
      const atkSamples = Math.max(1, Math.floor(0.01 * sampleRate));
      const amp = masterGain * (isShoutWord ? 1.12 : 1);
      const useSaw = isShoutWord || isLoud;

      let phase = 0;
      let lpState = 0;
      for (let k = 0; k < lenIdx; k++) {
        const u = k / Math.max(1, lenIdx);
        const freq = f0 + (f1 - f0) * u;
        phase += freq * invSr;
        if (phase >= 1) phase -= 1;
        const raw = useSaw ? 2 * phase - 1 : 4 * Math.abs(phase - 0.5) - 1;
        lpState += lpAlpha * (raw - lpState);
        const env =
          k < atkSamples
            ? k / atkSamples
            : Math.exp(-4.6 * ((k - atkSamples) / Math.max(1, lenIdx - atkSamples)));
        out[startIdx + k] += lpState * env * amp;
      }
      t += step;
    }
    t += (punctUnits[wi] / totalUnits) * usable;
    if (t >= safeDur - 0.04) break;
  }

  return buf;
}

/** Resolved scene audio data used for seamless playback & offline MP4 export */
export interface ResolvedSceneAudio {
  sceneId: string;
  voiceBuffer: AudioBuffer | null;
  lipEnvelope: Float32Array | null;
  speakDurationSec: number;
  totalDurationSec: number; // speakDurationSec + pauseAfterSec
  isRealMic: boolean;
}

/** Per-scene processed-voice LRU cache: editing 1 clip in a 52-scene episode no longer re-decodes the other 51! */
interface CachedVoiceEntry {
  voiceBuffer: AudioBuffer;
  lipEnvelope: Float32Array;
  speakDurationSec: number;
}
const processedVoiceCache = new Map<string, CachedVoiceEntry>();

export function clearVoiceProcessingCache() {
  processedVoiceCache.clear();
}

function buildVoiceClipKey(scene: Scene): string {
  const fx = scene.voiceEffects;
  return [
    scene.audioId ?? '',
    scene.audioTrimStart ?? 0,
    scene.audioTrimEnd ?? 0,
    fx.presetId,
    fx.pitchSemitones,
    fx.speed,
    fx.gain,
    fx.noiseGate ? 1 : 0,
    fx.compressor ? 1 : 0,
    fx.normalize ? 1 : 0,
    fx.studioEnhance === false ? 0 : 1,
    fx.deEsser === false ? 0 : 1,
    fx.echoAmount,
    fx.reverbAmount,
    fx.filterMode,
    fx.subLayer ? 1 : 0,
  ].join('|');
}

export async function resolveSceneAudio(
  scene: Scene,
  characters: CharacterConfig[],
  demoMode: Episode['demoVoiceMode'],
  sampleRate = 48000
): Promise<ResolvedSceneAudio> {
  if (scene.audioId) {
    const cacheKey = buildVoiceClipKey(scene);
    const cached = processedVoiceCache.get(cacheKey);
    if (cached) {
      // Refresh LRU order
      processedVoiceCache.delete(cacheKey);
      processedVoiceCache.set(cacheKey, cached);
      return {
        sceneId: scene.id,
        voiceBuffer: cached.voiceBuffer,
        lipEnvelope: cached.lipEnvelope,
        speakDurationSec: cached.speakDurationSec,
        totalDurationSec: cached.speakDurationSec + Math.max(0, scene.pauseAfterSec),
        isRealMic: true,
      };
    }

    const blob = await loadAudioBlob(scene.audioId);
    if (blob) {
      const raw = await decodeBlobToAudioBuffer(blob);
      const processed = await processVoiceBuffer(
        raw,
        scene.voiceEffects,
        scene.audioTrimStart ?? 0,
        scene.audioTrimEnd ?? 0
      );
      const lipEnvelope = computeLipSyncEnvelope(processed, 60);
      const speakDur = Math.max(0.35, processed.duration);

      // Keep cache compact on low-RAM "Lekki" mode (22kHz preview) and generous on desktop HD!
      const maxEntries = sampleRate <= 24000 ? 16 : 64;
      processedVoiceCache.set(cacheKey, {
        voiceBuffer: processed,
        lipEnvelope,
        speakDurationSec: speakDur,
      });
      while (processedVoiceCache.size > maxEntries) {
        const oldestKey = processedVoiceCache.keys().next().value;
        if (oldestKey) processedVoiceCache.delete(oldestKey);
        else break;
      }

      return {
        sceneId: scene.id,
        voiceBuffer: processed,
        lipEnvelope,
        speakDurationSec: speakDur,
        totalDurationSec: speakDur + Math.max(0, scene.pauseAfterSec),
        isRealMic: true,
      };
    }
  }

  const speakDur = Math.max(0.6, scene.durationSec);
  const char = characters.find((c) => c.id === scene.speakerId);
  const pitchHz = char?.demoPitchHz ?? 165;
  const voiceBuffer =
    demoMode === 'babble'
      ? await renderDemoBabble(scene.text, speakDur, pitchHz, sampleRate)
      : null;

  return {
    sceneId: scene.id,
    voiceBuffer,
    lipEnvelope: voiceBuffer ? computeLipSyncEnvelope(voiceBuffer, 60) : null,
    speakDurationSec: speakDur,
    totalDurationSec: speakDur + Math.max(0, scene.pauseAfterSec),
    isRealMic: false,
  };
}

/** Add a source AudioBuffer into destination channel arrays with optional linear resampling */
function mixIntoChannels(
  dstChannels: Float32Array[],
  dstSr: number,
  src: AudioBuffer,
  startSec: number,
  gain: number
) {
  if (gain <= 0.0001 || src.length === 0) return;
  const startIdx = Math.max(0, Math.floor(startSec * dstSr));
  const dstLen = dstChannels[0].length;
  if (startIdx >= dstLen) return;
  const numDst = dstChannels.length;
  const numSrc = src.numberOfChannels;
  const ratio = src.sampleRate / dstSr;

  if (Math.abs(ratio - 1) < 0.0005) {
    const count = Math.min(src.length, dstLen - startIdx);
    for (let c = 0; c < numDst; c++) {
      const dst = dstChannels[c];
      if (numDst === 1 && numSrc >= 2) {
        const sL = src.getChannelData(0);
        const sR = src.getChannelData(1);
        const hg = gain * 0.5;
        for (let i = 0; i < count; i++) dst[startIdx + i] += (sL[i] + sR[i]) * hg;
      } else {
        const s = src.getChannelData(Math.min(c, numSrc - 1));
        for (let i = 0; i < count; i++) dst[startIdx + i] += s[i] * gain;
      }
    }
  } else {
    const outCount = Math.min(Math.floor((src.length - 1) / ratio), dstLen - startIdx);
    for (let c = 0; c < numDst; c++) {
      const dst = dstChannels[c];
      const s = src.getChannelData(Math.min(c, numSrc - 1));
      const s2 = numDst === 1 && numSrc >= 2 ? src.getChannelData(1) : null;
      const g = s2 ? gain * 0.5 : gain;
      for (let i = 0; i < outCount; i++) {
        const pos = i * ratio;
        const idx = pos | 0;
        const frac = pos - idx;
        const v1 = s[idx] + (s[idx + 1] - s[idx]) * frac;
        const v = s2 ? v1 + (s2[idx] + (s2[idx + 1] - s2[idx]) * frac) : v1;
        dst[startIdx + i] += v * g;
      }
    }
  }
}

/** Mix entire episode (Intro + all Scenes + Voices + SFX + auto-ducked BGM + Outro) via fast direct PCM (~30 ms for 52 scenes!) */
export async function mixFullEpisodeAudio(
  episode: Episode,
  resolvedScenes: ResolvedSceneAudio[],
  introDur: number,
  outroDur: number,
  sampleRate = 48000,
  channels: 1 | 2 = 2,
  mixOpts?: {
    cliffhangerOutro?: boolean;
    rewindInsert?: { afterIndex: number; durationSec: number };
  }
): Promise<AudioBuffer> {
  const scenesDur = resolvedScenes.reduce((acc, s) => acc + s.totalDurationSec, 0);
  const rewindDur =
    mixOpts?.rewindInsert &&
    mixOpts.rewindInsert.afterIndex >= 0 &&
    mixOpts.rewindInsert.afterIndex < episode.scenes.length - 1
      ? Math.max(0, mixOpts.rewindInsert.durationSec)
      : 0;
  const totalDur = Math.max(0.5, introDur + scenesDur + rewindDur + outroDur);
  const totalSamples = Math.max(1, Math.ceil(totalDur * sampleRate));

  // Pre-render ONLY the unique SFX & optional BGM loop in parallel (cached across plays!)
  const uniqueSfx = new Set<SfxId>();
  if (introDur > 0) {
    uniqueSfx.add('whoosh');
    uniqueSfx.add('pop');
  }
  if (rewindDur > 0) {
    uniqueSfx.add('scratch');
    uniqueSfx.add('whoosh');
  }
  if (outroDur > 0) {
    if (mixOpts?.cliffhangerOutro) {
      uniqueSfx.add('scratch');
      uniqueSfx.add('boom');
    } else {
      uniqueSfx.add('tada');
    }
  }
  for (const sc of episode.scenes) {
    for (const cue of sc.sfx) uniqueSfx.add(cue.sfxId);
  }

  const sfxMap = new Map<SfxId, AudioBuffer>();
  const [loopBuf] = await Promise.all([
    episode.bgmId !== 'none' && episode.bgmVolume > 0.005
      ? renderBgmLoop(episode.bgmId, sampleRate)
      : Promise.resolve(null),
    ...Array.from(uniqueSfx).map(async (id) => {
      sfxMap.set(id, await renderSfxBuffer(id, sampleRate));
    }),
  ]);

  const outBuf = createPcmAudioBuffer(channels, totalSamples, sampleRate);
  const dstChannels: Float32Array[] = [];
  for (let c = 0; c < channels; c++) dstChannels.push(outBuf.getChannelData(c));

  // Intro swoosh/pop (subtle!)
  if (introDur > 0) {
    const wSfx = sfxMap.get('whoosh');
    const pSfx = sfxMap.get('pop');
    if (wSfx) mixIntoChannels(dstChannels, sampleRate, wSfx, 0.05, 0.34);
    if (pSfx) mixIntoChannels(dstChannels, sampleRate, pSfx, 0.35, 0.36);
  }

  // Mix voices & SFX per scene + gather ducking / hard-silence windows
  const duckWindows: Array<{ start: number; end: number }> = [];
  const muteWindows: Array<{ start: number; end: number }> = [];
  let cursor = introDur;

  for (let i = 0; i < episode.scenes.length; i++) {
    const scene = episode.scenes[i];
    const res = resolvedScenes[i];

    if (scene.muteBgm) {
      muteWindows.push({ start: cursor, end: cursor + res.totalDurationSec });
    }
    if (res.voiceBuffer) {
      mixIntoChannels(dstChannels, sampleRate, res.voiceBuffer, cursor, 1.0);
      if (!scene.muteBgm) {
        duckWindows.push({ start: cursor, end: cursor + res.speakDurationSec });
      }
    }
    for (const cue of scene.sfx) {
      const sfxBuf = sfxMap.get(cue.sfxId);
      if (!sfxBuf) continue;
      const offset =
        cue.at === 'start'
          ? 0
          : cue.at === 'mid'
          ? res.speakDurationSec * 0.45
          : Math.max(0, res.speakDurationSec - 0.12);
      mixIntoChannels(dstChannels, sampleRate, sfxBuf, cursor + offset, Math.max(0.05, Math.min(1.2, cue.volume)));
    }
    cursor += res.totalDurationSec;
    // Optional flash-forward rewind intertitle gap + crisp scratch/whoosh hit!
    if (rewindDur > 0 && mixOpts?.rewindInsert?.afterIndex === i) {
      muteWindows.push({ start: cursor, end: cursor + rewindDur });
      const scratch = sfxMap.get('scratch');
      const whoosh = sfxMap.get('whoosh');
      if (scratch) mixIntoChannels(dstChannels, sampleRate, scratch, cursor + 0.02, 0.44);
      if (whoosh) mixIntoChannels(dstChannels, sampleRate, whoosh, cursor + Math.max(0.12, rewindDur - 0.35), 0.36);
      cursor += rewindDur;
    }
  }

  // Outro warm chime OR sharp viral TikTok cliffhanger freeze drop (BGM cuts dead!)
  if (outroDur > 0) {
    const outroStart = Math.max(0, introDur + scenesDur + rewindDur);
    if (mixOpts?.cliffhangerOutro) {
      muteWindows.push({ start: outroStart, end: totalDur });
      const scratch = sfxMap.get('scratch');
      const boom = sfxMap.get('boom');
      if (scratch) mixIntoChannels(dstChannels, sampleRate, scratch, outroStart, 0.38);
      if (boom) mixIntoChannels(dstChannels, sampleRate, boom, outroStart + 0.04, 0.56);
    } else {
      const tada = sfxMap.get('tada');
      if (tada) mixIntoChannels(dstChannels, sampleRate, tada, outroStart + 0.05, 0.34);
    }
  }

  // Background Music tiled seamlessly with smooth voice ducking & mute drops!
  if (loopBuf && loopBuf.length > 0) {
    const baseVol = episode.bgmVolume;
    const duckVol = episode.bgmDucking ? baseVol * 0.42 : baseVol;
    const loopLen = loopBuf.length;
    const srcL = loopBuf.getChannelData(0);
    const srcR = loopBuf.numberOfChannels >= 2 ? loopBuf.getChannelData(1) : srcL;

    // Sample-accurate 64-sample block smoothed gain envelope (zero clicks, blazing fast!)
    const block = 64;
    const fadeStart = Math.max(0, totalDur - 0.45);
    let curGain = baseVol;
    let mIdx = 0;
    let dIdx = 0;
    const invSr = 1 / sampleRate;

    for (let i = 0; i < totalSamples; i += block) {
      const t = i * invSr;
      while (mIdx < muteWindows.length && muteWindows[mIdx].end + 0.02 < t) mIdx++;
      while (dIdx < duckWindows.length && duckWindows[dIdx].end + 0.04 < t) dIdx++;

      let target = baseVol;
      if (mIdx < muteWindows.length && t >= muteWindows[mIdx].start - 0.02 && t <= muteWindows[mIdx].end + 0.02) {
        target = 0;
      } else if (
        episode.bgmDucking &&
        dIdx < duckWindows.length &&
        t >= duckWindows[dIdx].start - 0.05 &&
        t <= duckWindows[dIdx].end + 0.04
      ) {
        target = duckVol;
      }
      if (t >= fadeStart) {
        target *= Math.max(0, (totalDur - t) / Math.max(0.05, totalDur - fadeStart));
      }

      const end = Math.min(totalSamples, i + block);
      const coeff = target < curGain ? 0.06 : 0.025;
      curGain += (target - curGain) * coeff;

      if (curGain > 0.0002) {
        if (channels === 1) {
          const d0 = dstChannels[0];
          const hg = curGain * 0.5;
          for (let k = i; k < end; k++) {
            const lk = k % loopLen;
            d0[k] += (srcL[lk] + srcR[lk]) * hg;
          }
        } else {
          const d0 = dstChannels[0];
          const d1 = dstChannels[1];
          for (let k = i; k < end; k++) {
            const lk = k % loopLen;
            d0[k] += srcL[lk] * curGain;
            d1[k] += srcR[lk] * curGain;
          }
        }
      }
    }
  }

  // Gentle soft limiter only on samples exceeding 0.96 so playback never clips harshly
  for (let c = 0; c < channels; c++) {
    const ch = dstChannels[c];
    for (let i = 0; i < totalSamples; i++) {
      const v = ch[i];
      if (v > 0.96 || v < -0.96) {
        ch[i] = Math.tanh(v);
      }
    }
  }

  return outBuf;
}

/** Encode AudioBuffer into a downloadable 16-bit PCM WAV Blob */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels.push(buffer.getChannelData(c));

  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}
