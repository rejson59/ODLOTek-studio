/**
 * Przyciąganie przy przeciąganiu postaci po kadrze.
 *
 * Po co: ręczne ustawianie „na oko” daje krzywe kadry — ktoś stoi 2 piksele
 * od środka albo od trzeciej części. Snap łapie pozycję w promieniu ~1.5%
 * szerokości i pokazuje linię, do której się przykleiło.
 *
 * Funkcje są czyste (bez canvasa), więc testujemy je bez renderowania.
 */

/** Pionowe linie: środek, trzecie części, ćwiartki. */
export const VERTICAL_SNAP_LINES = [0.5, 1 / 3, 2 / 3, 0.25, 0.75];

/** Poziome linie: środek kadru i typowe „podłogi”. */
export const HORIZONTAL_SNAP_LINES = [0.5, 0.72, 0.8, 0.86];

/** Ruch w siatce 1% — pozycje zawsze trzymają się sensownych wartości. */
export const STAGE_GRID = 0.01;

export function clampStage(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.min(1, Math.max(0, v));
}

export function snapStageValue(
  value: number,
  threshold = 0.015,
  lines: number[] = VERTICAL_SNAP_LINES
): { value: number; line: number | null } {
  const v = clampStage(value);
  let best: number | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    const dist = Math.abs(v - line);
    if (dist <= threshold && dist < bestDist) {
      best = line;
      bestDist = dist;
    }
  }
  if (best !== null) return { value: best, line: best };
  return { value: Math.round(v / STAGE_GRID) * STAGE_GRID, line: null };
}

export interface SnappedStagePoint {
  x: number;
  y: number;
  /** Linia pionowa, do której przyklejono X (0..1) albo null. */
  verticalLine: number | null;
  /** Linia pozioma, do której przyklejono Y (0..1) albo null. */
  horizontalLine: number | null;
}

export function snapStagePoint(x: number, y: number, threshold = 0.015): SnappedStagePoint {
  const sx = snapStageValue(x, threshold, VERTICAL_SNAP_LINES);
  const sy = snapStageValue(y, threshold, HORIZONTAL_SNAP_LINES);
  return { x: sx.value, y: sy.value, verticalLine: sx.line, horizontalLine: sy.line };
}
