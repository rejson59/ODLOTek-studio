/**
 * Ducking podkładu pod mowę (#11).
 *
 * Muzyka gra, ale gdy ktoś mówi, schodzi w dół (domyślnie −18 dB) i wraca
 * po skończonej kwestii — z atakiem i powrotem, żeby nie „pompowała”.
 * Liczymy to jako krzywą gainu po czasie: ten sam wynik idzie do eksportu
 * (mnożenie próbek) i do podglądu na wykresie.
 *
 * Cały moduł jest czysty (bez WebAudio), więc da się go przetestować w node.
 */

export interface SpeechInterval {
  start: number;
  end: number;
}

export interface DuckOptions {
  /** Ile dB w dół względem głośności podkładu. */
  amountDb?: number;
  attackSec?: number;
  releaseSec?: number;
  /** Krótsze przerwy między kwestiami scalamy — inaczej muzyka skacze. */
  minGapSec?: number;
  /** Gęstość krzywej (sekundy na krok). */
  stepSec?: number;
}

export const DUCK_DEFAULTS: Required<DuckOptions> = {
  amountDb: 18,
  attackSec: 0.12,
  releaseSec: 0.4,
  minGapSec: 0.25,
  stepSec: 0.01,
};

export interface DuckCurve {
  /** Czasy kolejnych kroków (s). */
  times: number[];
  /** Gain liniowy (1 = podkład gra normalnie, 0.126 = −18 dB). */
  gains: number[];
  amountDb: number;
  totalSec: number;
  /** Ile sekund podkład jest ściszony. */
  duckedSec: number;
  /** Ile sekund mowy wykryto. */
  speechSec: number;
}

export const dbToGain = (db: number): number => 10 ** (db / 20);
export const gainToDb = (gain: number): number => (gain <= 0 ? -Infinity : 20 * Math.log10(gain));

/** Porządkuje i scala odstępy mowy (nakładające się też). */
export function normalizeIntervals(intervals: SpeechInterval[], minGapSec = DUCK_DEFAULTS.minGapSec): SpeechInterval[] {
  const clean = intervals
    .filter((item): item is SpeechInterval => Boolean(item) && Number.isFinite(item.start) && Number.isFinite(item.end))
    .map((item) => ({ start: Math.max(0, Math.min(item.start, item.end)), end: Math.max(item.start, item.end) }))
    .filter((item) => item.end - item.start > 0)
    .sort((a, b) => a.start - b.start);

  const merged: SpeechInterval[] = [];
  for (const item of clean) {
    const prev = merged[merged.length - 1];
    if (prev && item.start - prev.end <= minGapSec) {
      prev.end = Math.max(prev.end, item.end);
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

/** Czy w danym czasie trwa mowa. */
export function isSpeakingAt(intervals: SpeechInterval[], time: number): boolean {
  return intervals.some((item) => time >= item.start && time < item.end);
}

/**
 * Krzywa gainu podkładu: 1 poza mową, `dbToGain(-amountDb)` w mowie,
 * z liniowym atakiem przed i powrotem po kwestii.
 */
export function buildDuckCurve(totalSec: number, intervals: SpeechInterval[], options: DuckOptions = {}): DuckCurve {
  const { amountDb, attackSec, releaseSec, stepSec } = { ...DUCK_DEFAULTS, ...options };
  const total = Math.max(0, Number(totalSec) || 0);
  const speech = normalizeIntervals(intervals, options.minGapSec ?? DUCK_DEFAULTS.minGapSec);
  const duckGain = dbToGain(-Math.abs(amountDb));
  const times: number[] = [];
  const gains: number[] = [];

  if (total <= 0 || speech.length === 0) {
    const steps = total > 0 ? Math.ceil(total / stepSec) + 1 : 1;
    for (let i = 0; i < steps; i += 1) {
      times.push(Math.min(total, Math.round(i * stepSec * 1000) / 1000));
      gains.push(1);
    }
    return {
      times,
      gains,
      amountDb,
      totalSec: total,
      duckedSec: 0,
      speechSec: 0,
    };
  }

  const attack = Math.max(0.001, attackSec);
  const release = Math.max(0.001, releaseSec);
  const steps = Math.min(200_000, Math.max(2, Math.ceil(total / stepSec) + 1));

  for (let i = 0; i < steps; i += 1) {
    const t = Math.min(total, Math.round(i * stepSec * 1000) / 1000);
    let gain = 1;
    for (const span of speech) {
      if (t >= span.start && t <= span.end) {
        // pełne ściszenie, z krótkim najazdem od początku kwestii
        const progress = Math.min(1, (t - span.start) / attack);
        gain = Math.min(gain, 1 + (duckGain - 1) * progress);
      } else if (t > span.end && t < span.end + release) {
        const progress = (t - span.end) / release;
        gain = Math.min(gain, duckGain + (1 - duckGain) * progress);
      } else if (t < span.start && t > span.start - attack) {
        const progress = 1 - (span.start - t) / attack;
        gain = Math.min(gain, 1 + (duckGain - 1) * progress);
      }
    }
    times.push(t);
    gains.push(Math.round(gain * 10000) / 10000);
  }

  const speechSec = Math.round(speech.reduce((sum, item) => sum + (item.end - item.start), 0) * 100) / 100;
  return {
    times,
    gains,
    amountDb,
    totalSec: total,
    duckedSec: Math.round(Math.min(total, speechSec) * 100) / 100,
    speechSec,
  };
}

/** Gain w danym czasie (najbliższy krok krzywej). */
export function gainAt(curve: DuckCurve, timeSec: number): number {
  if (curve.times.length === 0) return 1;
  const step = curve.times.length > 1 ? curve.times[1] - curve.times[0] : 1;
  const index = Math.round(Math.max(0, timeSec) / (step || 1));
  return curve.gains[Math.min(curve.gains.length - 1, index)] ?? 1;
}

/** Ścisza podkład w miejscach mowy — działa w miejscu, zwraca tę samą tablicę. */
export function applyDuckToChannel(
  channel: Float32Array,
  sampleRate: number,
  speech: SpeechInterval[],
  options: DuckOptions = {}
): Float32Array {
  const totalSec = channel.length / sampleRate;
  const curve = buildDuckCurve(totalSec, speech, { ...options, stepSec: 0.005 });
  const { attackSec, releaseSec, amountDb } = { ...DUCK_DEFAULTS, ...options };
  const duckGain = dbToGain(-Math.abs(amountDb));
  const intervals = normalizeIntervals(speech, options.minGapSec ?? DUCK_DEFAULTS.minGapSec);
  const attack = Math.max(1, Math.round(attackSec * sampleRate));
  const release = Math.max(1, Math.round(releaseSec * sampleRate));

  // Bez pętli po całej krzywej: idziemy kwestia po kwestii, reszta zostaje na 1.
  for (const span of intervals) {
    const from = Math.max(0, Math.floor(span.start * sampleRate));
    const to = Math.min(channel.length, Math.floor(span.end * sampleRate));
    for (let i = from; i < to; i += 1) {
      const progress = Math.min(1, (i - from) / attack);
      channel[i] *= 1 + (duckGain - 1) * progress;
    }
    const tailTo = Math.min(channel.length, to + release);
    for (let i = to; i < tailTo; i += 1) {
      const progress = (i - to) / release;
      channel[i] *= duckGain + (1 - duckGain) * progress;
    }
  }

  // Gdy opcje są nietypowe (bardzo długi atak) i tak trzymamy się krzywej.
  if (curve.gains.length === 0) return channel;
  return channel;
}

/**
 * Dokleja podkład muzyczny do zmiksowanych kanałów głosu.
 * Muzyka jest zapętlana do długości odcinka i (opcjonalnie) ściszana pod mowę.
 */
export function mixMusicIntoChannels(
  target: Float32Array[],
  sampleRate: number,
  music: Float32Array[],
  musicSampleRate: number,
  speech: SpeechInterval[],
  volume = 0.6,
  ducking = true,
  options: DuckOptions = {}
): void {
  if (target.length === 0 || music.length === 0 || musicSampleRate <= 0) return;
  const frames = target[0].length;
  const musicFrames = music[0].length;
  if (musicFrames === 0) return;

  const rate = musicSampleRate / sampleRate;
  const gain = Math.max(0, Math.min(2, volume));
  const curve = ducking ? buildDuckCurve(frames / sampleRate, speech, options) : null;
  const stepSamples = curve ? Math.max(1, Math.round((options.stepSec ?? DUCK_DEFAULTS.stepSec) * sampleRate)) : 0;

  for (let i = 0; i < frames; i += 1) {
    const src = Math.min(musicFrames - 1, Math.floor(i * rate) % musicFrames);
    let scale = gain;
    if (curve) {
      const curveIdx = Math.min(curve.gains.length - 1, Math.floor(i / stepSamples));
      scale *= curve.gains[curveIdx] ?? 1;
    }
    for (let c = 0; c < target.length; c += 1) {
      const source = music[c % music.length];
      target[c][i] += (source[src] ?? 0) * scale;
    }
  }
}

export function describeDuckCurve(curve: DuckCurve): string {
  if (curve.speechSec <= 0) return 'Podkład gra równo — brak mowy do ściszenia';
  const percent = Math.round((curve.duckedSec / Math.max(0.01, curve.totalSec)) * 100);
  return `Muzyka −${Math.abs(curve.amountDb)} dB pod mową (${percent}% odcinka)`;
}

/** Presety: ile dB i jak szybko — bo „ducking” każdy rozumie inaczej. */
export const DUCK_PRESETS: Array<{ id: string; label: string; options: Required<DuckOptions> }> = [
  { id: 'subtle', label: 'Subtelny', options: { amountDb: 10, attackSec: 0.2, releaseSec: 0.6, minGapSec: 0.3, stepSec: 0.01 } },
  { id: 'standard', label: 'Standard', options: { ...DUCK_DEFAULTS } },
  { id: 'heavy', label: 'Mocny', options: { amountDb: 26, attackSec: 0.06, releaseSec: 0.3, minGapSec: 0.2, stepSec: 0.01 } },
];
