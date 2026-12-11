import type { Scene } from '../types/studio';

/**
 * Automatyczny lip-sync (#14).
 *
 * Podgląd w studiu rusza ustami z żywej amplitudy (analyser w audioEngine) —
 * ale gdy audio nie jest w tej chwili odtwarzane (eksport offline, mrugnięcie
 * przeglądarki, powrót do projektu), nie ma z czego liczyć. Wtedy powstaje
 * zapasowa „krzywa ust": albo z zapisanej waveformy sceny, albo z samego tekstu.
 *
 * Envelope jest liczony raz, zapisywany przy scenie (30 fps, 2 miejsca po
 * przecinku) i używany zarówno w podglądzie, jak i w eksporcie.
 */

export const LIP_FPS = 30;
/** Bezpiecznik na bardzo długie nagrania (30 fps × 120 s). */
export const MAX_LIP_FRAMES = 3600;

export type LipSource = 'waveform' | 'text';

export interface LipEnvelopeData {
  fps: number;
  frames: number[];
  durationSec: number;
  /** Jaki procent czasu usta są choć trochę otwarte. */
  activeRatio: number;
  peak: number;
  /** Cisza przed pierwszą kwestią (z waveformy; dla tekstu 0). */
  leadSilenceSec: number;
  tailSilenceSec: number;
  source: LipSource;
}

interface EnvelopeOptions {
  attack?: number;
  release?: number;
  threshold?: number;
  gamma?: number;
}

const DEFAULTS: Required<EnvelopeOptions> = { attack: 0.55, release: 0.3, threshold: 0.06, gamma: 0.85 };

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

/**
 * Krzywa ust z waveformy sceny (`audioWaveform`, ~48 słupków 0..1).
 * Miękki atak / szybki powrót = mowa, a nie migający pysk.
 */
export function envelopeFromWaveform(
  bars: number[] | Float32Array,
  durationSec: number,
  fps = LIP_FPS,
  options: EnvelopeOptions = {}
): LipEnvelopeData {
  const { attack, release, threshold, gamma } = { ...DEFAULTS, ...options };
  const list = Array.from(bars, (bar) => clamp01(Number(bar) || 0));
  const duration = Math.max(0, Number(durationSec) || 0);
  if (list.length === 0 || duration <= 0) {
    return emptyEnvelope(fps, duration, 'waveform');
  }

  const frameCount = Math.min(MAX_LIP_FRAMES, Math.max(1, Math.round(duration * fps)));
  const frames: number[] = [];
  let smoothed = 0;

  for (let i = 0; i < frameCount; i += 1) {
    const t = (i + 0.5) / fps;
    const pos = (t / duration) * list.length;
    const index = Math.min(list.length - 1, Math.max(0, Math.floor(pos)));
    const next = list[Math.min(list.length - 1, index + 1)];
    const frac = pos - Math.floor(pos);
    const sample = list[index] * (1 - frac) + next * frac; // interpolacja między słupkami
    const target = sample < threshold ? 0 : clamp01(sample ** gamma);
    smoothed += (target - smoothed) * (target > smoothed ? attack : release);
    frames.push(Math.round(clamp01(smoothed) * 100) / 100);
  }

  return finishEnvelope(frames, fps, duration, 'waveform', list, threshold);
}

/**
 * Krzywa ust z tekstu — dla scen bez nagrania (tryb demo / robot).
 * Deterministyczna: te same słowa zawsze dają ten sam ruch warg, więc eksport
 * i podgląd się nie rozjeżdżają.
 */
export function envelopeFromText(text: string, durationSec: number, fps = LIP_FPS): LipEnvelopeData {
  const duration = Math.max(0, Number(durationSec) || 0);
  const clean = (text ?? '').trim();
  if (!clean || duration <= 0) return emptyEnvelope(fps, duration, 'text');

  const frameCount = Math.min(MAX_LIP_FRAMES, Math.max(1, Math.round(duration * fps)));
  const chars = clean.length;
  const frames: number[] = [];
  let smoothed = 0;

  for (let i = 0; i < frameCount; i += 1) {
    const progress = (i + 0.5) / frameCount;
    const charIndex = Math.min(chars - 1, Math.floor(progress * chars));
    const char = clean[charIndex];
    const vowel = 'aąeęioóuy'.includes(char.toLowerCase());
    const pause = /[.,!?…—;:]/.test(char);
    // Trzy nakładające się sinusy = mowa, nie metronom.
    const wave =
      0.5 + 0.3 * Math.sin(progress * chars * 1.9) + 0.2 * Math.sin(progress * chars * 0.7 + 1.1);
    const target = pause ? 0 : clamp01((vowel ? 0.85 : 0.55) * Math.max(0.15, wave));
    smoothed += (target - smoothed) * (target > smoothed ? 0.5 : 0.32);
    frames.push(Math.round(clamp01(smoothed) * 100) / 100);
  }

  return finishEnvelope(frames, fps, duration, 'text', [], 0.06);
}

/** Envelope dla sceny: nagranie → waveforma, inaczej tekst. */
export function sceneEnvelope(scene: Scene, fps = LIP_FPS): LipEnvelopeData {
  const duration = scene.audioDurationSec || scene.durationSec || 0;
  const trimmed = trimmedDuration(scene);
  if (scene.audioWaveform && scene.audioWaveform.length >= 4 && trimmed > 0) {
    return envelopeFromWaveform(scene.audioWaveform, duration, fps);
  }
  return envelopeFromText(scene.text, trimmed > 0 ? trimmed : duration, fps);
}

/** Długość nagrania po przycięciu (bez ciszy z „Cisza”). */
export function trimmedDuration(scene: Scene): number {
  const total = scene.audioDurationSec || scene.durationSec || 0;
  const start = Math.max(0, scene.audioTrimStart ?? 0);
  const end = scene.audioTrimEnd && scene.audioTrimEnd > start ? scene.audioTrimEnd : total;
  return Math.max(0, end - start);
}

/** Wartość otwarcia ust w danej sekundzie nagrania. */
export function mouthAt(envelope: LipEnvelopeData, timeSec: number): number {
  if (envelope.frames.length === 0) return 0;
  const index = Math.floor(Math.max(0, timeSec) * envelope.fps);
  if (index < 0 || index >= envelope.frames.length) return 0;
  return envelope.frames[index] ?? 0;
}

/** Wersja do zapisania przy scenie: 30 fps, maks. 2 miejsca po przecinku. */
export function compactEnvelope(frames: number[]): number[] {
  return frames.slice(0, MAX_LIP_FRAMES).map((frame) => Math.round(clamp01(frame) * 100) / 100);
}

/** Czy zapisana krzywa pasuje do obecnej długości nagrania (±1 klatka). */
export function envelopeMatches(scene: Scene): boolean {
  const stored = scene.audioLipEnvelope;
  if (!stored || stored.length === 0) return false;
  const expected = Math.round(trimmedDuration(scene) * LIP_FPS);
  return Math.abs(stored.length - expected) <= 1;
}

/** Gotowy zapis dla sceny albo `undefined`, gdy nie ma z czego liczyć. */
export function buildSceneLipEnvelope(scene: Scene): { frames: number[]; source: LipSource } | null {
  const envelope = sceneEnvelope(scene);
  if (envelope.frames.length === 0) return null;
  return { frames: compactEnvelope(envelope.frames), source: envelope.source };
}

function emptyEnvelope(fps: number, durationSec: number, source: LipSource): LipEnvelopeData {
  return {
    fps,
    frames: [],
    durationSec: Math.max(0, durationSec),
    activeRatio: 0,
    peak: 0,
    leadSilenceSec: 0,
    tailSilenceSec: 0,
    source,
  };
}

function finishEnvelope(
  frames: number[],
  fps: number,
  durationSec: number,
  source: LipSource,
  bars: number[],
  threshold: number
): LipEnvelopeData {
  const peak = frames.reduce((max, value) => Math.max(max, value), 0);
  const active = frames.filter((value) => value > 0.05).length;
  const barDuration = bars.length > 0 ? durationSec / bars.length : 0;
  let lead = 0;
  while (lead < bars.length && bars[lead] < threshold) lead += 1;
  let tail = 0;
  while (tail < bars.length - lead && bars[bars.length - 1 - tail] < threshold) tail += 1;

  return {
    fps,
    frames,
    durationSec: Math.round(durationSec * 100) / 100,
    activeRatio: frames.length > 0 ? Math.round((active / frames.length) * 100) / 100 : 0,
    peak: Math.round(peak * 100) / 100,
    leadSilenceSec: Math.round(lead * barDuration * 100) / 100,
    tailSilenceSec: Math.round(tail * barDuration * 100) / 100,
    source,
  };
}

export function describeEnvelope(envelope: LipEnvelopeData): string {
  if (envelope.frames.length === 0) return 'Brak ruchu ust (pusta scena)';
  const percent = Math.round(envelope.activeRatio * 100);
  const from = envelope.source === 'waveform' ? 'z nagrania' : 'z tekstu';
  return `Usta otwarte ${percent}% czasu ${from} · szczyt ${Math.round(envelope.peak * 100)}%`;
}
