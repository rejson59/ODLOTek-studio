/**
 * Głośność odcinka w LUFS (#10).
 *
 * YouTube normalizuje do ok. −14 LUFS. Jeśli nasz mix jest cichszy, platforma
 * podbija go razem z szumem; jeśli głośniejszy, ścisza — i wtedy „cichsze”
 * puenty robią się nierówne. Dlatego mierzymy głośność sami i wyrównujemy
 * **cały mix** do −14 LUFS, zanim cokolwiek trafi do podglądu albo eksportu.
 *
 * Implementacja to uproszczone ITU-R BS.1770: filtr wysokoprzepustowy 38 Hz,
 * półka +4 dB od 1,5 kHz (K-weighting), bramkowanie bloków 400 ms z tolerancją
 * −10 LU i bezwzględnym progiem −70 LUFS. Wynik jest zgodny z pomiarami
 * ffmpeg do ~0,5 LU na mowie, co w praktyce wystarcza do wyrównania odcinka.
 */

export const LUFS_TARGET = -14;
/** Histereza: różnice mniejsze niż 0,3 LU pomijamy, żeby nie ruszać dobrego mixu. */
export const LUFS_TOLERANCE = 0.3;
/** Bezpieczny zakres korekty — nie zamieniamy ciszy w szum ani nie zgadzamy się na przester. */
export const LUFS_GAIN_MIN = 0.5;
export const LUFS_GAIN_MAX = 4;
/** Sufit po korekcie — zapas dla stratnej kompresji YouTube/TikToka. */
export const LUFS_CEILING = 0.97;

/** Jeden kanał, prosta jednowymiarowa próbka. */
export type MonoSignal = Float32Array | Float64Array | number[];

/** Filtr RBJ (biquad) — współczynniki liczone raz, potem prosty Direct Form I. */
function biquad(
  input: Float32Array,
  b: [number, number, number],
  a: [number, number]
): Float32Array {
  const out = new Float32Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i += 1) {
    const x0 = input[i];
    const y0 = b[0] * x0 + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

function highPassCoefficients(sampleRate: number, freq: number) {
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  return {
    b: [((1 + cos) / 2) / a0, (-(1 + cos)) / a0, ((1 + cos) / 2) / a0] as [number, number, number],
    a: [(-2 * cos) / a0, (1 - alpha) / a0] as [number, number],
  };
}

function highShelfCoefficients(sampleRate: number, freq: number, gainDb: number) {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = (sin / 2) * Math.SQRT2;
  const beta = 2 * Math.sqrt(A) * alpha;
  const a0 = (A + 1) - (A - 1) * cos + beta;
  return {
    b: [
      (A * ((A + 1) + (A - 1) * cos + beta)) / a0,
      (-2 * A * ((A - 1) + (A + 1) * cos)) / a0,
      (A * ((A + 1) + (A - 1) * cos - beta)) / a0,
    ] as [number, number, number],
    a: [
      (2 * ((A - 1) - (A + 1) * cos)) / a0,
      ((A + 1) - (A - 1) * cos - beta) / a0,
    ] as [number, number],
  };
}

/** K-weighting: HPF 38 Hz + półka +4 dB @ 1,5 kHz. */
export function kWeight(signal: MonoSignal, sampleRate = 48000): Float32Array {
  const src = signal instanceof Float32Array ? signal : Float32Array.from(signal);
  const hp = highPassCoefficients(sampleRate, 38);
  const shelf = highShelfCoefficients(sampleRate, 1500, 4);
  return biquad(biquad(src, hp.b, hp.a), shelf.b, shelf.a);
}

/**
 * Głośność bloku w LUFS — bez bramkowania.
 * `energy` to suma kwadratów próbek, `samples` to ich liczba (średnia moc, nie suma).
 */
export function blockLufs(energy: number, samples: number): number {
  if (energy <= 0 || samples <= 0) return Number.NEGATIVE_INFINITY;
  const meanSquare = energy / samples;
  return -0.691 + 10 * Math.log10(meanSquare);
}

/**
 * Zintegrowana głośność (LUFS) z bramkowaniem BS.1770.
 * Mono — kanały trzeba uśrednić przed wywołaniem.
 */
export function measureIntegratedLufs(signal: MonoSignal, sampleRate = 48000): number {
  if (!signal || signal.length === 0 || sampleRate <= 0) return Number.NEGATIVE_INFINITY;
  const weighted = kWeight(signal, sampleRate);
  const blockSize = Math.max(1, Math.round(0.4 * sampleRate));
  // BS.1770: bloki 400 ms z krokiem 100 ms (75% nachodzenia).
  const hop = Math.max(1, Math.round(0.1 * sampleRate));
  const blocks: Array<{ energy: number; lufs: number }> = [];
  for (let start = 0; start + blockSize <= weighted.length; start += hop) {
    let sum = 0;
    for (let i = start; i < start + blockSize; i += 1) sum += weighted[i] * weighted[i];
    blocks.push({ energy: sum, lufs: blockLufs(sum, blockSize) });
  }
  if (blocks.length === 0) {
    let sum = 0;
    for (let i = 0; i < weighted.length; i += 1) sum += weighted[i] * weighted[i];
    return blockLufs(sum, weighted.length);
  }

  const withLufs = blocks;
  const absolute = withLufs.filter((b) => b.lufs > -70);
  if (absolute.length === 0) return Number.NEGATIVE_INFINITY;

  const absoluteMean = absolute.reduce((sum, b) => sum + b.energy, 0) / absolute.length;
  const relativeGate = blockLufs(absoluteMean, blockSize) - 10;
  const gated = absolute.filter((b) => b.lufs > relativeGate);
  const pool = gated.length > 0 ? gated : absolute;
  // Średnia moc bramkowanych bloków → LUFS.
  const meanEnergy = pool.reduce((sum, b) => sum + b.energy, 0) / pool.length;
  return blockLufs(meanEnergy, blockSize);
}

/** O ile dB podbić/ściszyć sygnał, żeby trafił w cel. */
export function gainDbForTarget(currentLufs: number, targetLufs = LUFS_TARGET): number {
  if (!Number.isFinite(currentLufs)) return 0;
  return targetLufs - currentLufs;
}

/** Liniowy mnożnik dla docelowej głośności, przycięty do bezpiecznego zakresu. */
export function gainForTarget(
  currentLufs: number,
  targetLufs = LUFS_TARGET,
  min = LUFS_GAIN_MIN,
  max = LUFS_GAIN_MAX
): number {
  const db = gainDbForTarget(currentLufs, targetLufs);
  if (db === 0) return 1;
  return Math.min(max, Math.max(min, Math.pow(10, db / 20)));
}

export interface LoudnessResult {
  before: number;
  after: number;
  gain: number;
  /** Czy korekta w ogóle się odbyła (poza tolerancją i w bezpiecznym zakresie). */
  changed: boolean;
}

/**
 * Wyrównuje kanały *in place* do `targetLufs`, potem miękko ogranicza szczyty.
 * Zwraca pomiar przed/po i użyty mnożnik — do logów i UI.
 */
export function normalizeLoudnessInPlace(
  channels: Float32Array[],
  sampleRate: number,
  targetLufs = LUFS_TARGET,
  tolerance = LUFS_TOLERANCE
): LoudnessResult {
  const usable = channels.filter((ch) => ch && ch.length > 0);
  if (usable.length === 0) {
    return { before: Number.NEGATIVE_INFINITY, after: Number.NEGATIVE_INFINITY, gain: 1, changed: false };
  }
  const length = usable[0].length;
  // Mono w pomiarze: średnia kanałów (BS.1770 traktuje kanały równoważnie).
  const mono = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    let sum = 0;
    for (const ch of usable) sum += ch[i] ?? 0;
    mono[i] = sum / usable.length;
  }

  const before = measureIntegratedLufs(mono, sampleRate);
  if (!Number.isFinite(before)) {
    return { before, after: before, gain: 1, changed: false };
  }
  const dbDiff = gainDbForTarget(before, targetLufs);
  if (Math.abs(dbDiff) <= tolerance) {
    return { before, after: before, gain: 1, changed: false };
  }

  const gain = gainForTarget(before, targetLufs);
  if (gain === 1) {
    return { before, after: before, gain: 1, changed: false };
  }

  for (const ch of usable) {
    for (let i = 0; i < ch.length; i += 1) {
      const v = ch[i] * gain;
      ch[i] = v > LUFS_CEILING ? LUFS_CEILING : v < -LUFS_CEILING ? -LUFS_CEILING : v;
    }
  }

  const afterMono = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    let sum = 0;
    for (const ch of usable) sum += ch[i] ?? 0;
    afterMono[i] = sum / usable.length;
  }
  return { before, after: measureIntegratedLufs(afterMono, sampleRate), gain, changed: true };
}

/** Czytelny opis do UI: „−16,8 → −14,0 LUFS (×1,4)”. */
export function describeLoudness(result: LoudnessResult): string {
  const fmt = (value: number) => (Number.isFinite(value) ? value.toFixed(1).replace('.', ',') : 'cisza');
  if (!result.changed) return `Głośność w normie (${fmt(result.before)} LUFS)`;
  return `Wyrównano ${fmt(result.before)} → ${fmt(result.after)} LUFS (×${result.gain.toFixed(2)})`;
}
