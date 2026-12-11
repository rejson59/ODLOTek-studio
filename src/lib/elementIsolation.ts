/**
 * Izolacja elementu (#7).
 *
 * W scenie z mówiącym, dwiema postaciami z obsady, rekwizytem i napisem trafienie
 * w to, co chce się przesunąć, graniczy z loterią. Izolacja przyciemnia wszystko
 * poza wybranym elementem (jedna „dziura" w welonie), więc widać jego krawędzie
 * i nie łapie się sąsiada.
 */

export type FocusTarget = 'speaker' | 'prop' | 'text' | 'background' | `extra-${number}`;

export interface Region {
  kind: 'speaker' | 'extra' | 'prop' | 'text';
  index?: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
const round4 = (value: number) => Math.round(value * 10000) / 10000;

/** Obszar (0..1) wskazanego elementu; `background` i brak trafienia → null (cały kadr). */
export function focusRect(regions: Region[], focus: FocusTarget | null): Rect | null {
  if (!focus || focus === 'background') return null;
  for (let i = regions.length - 1; i >= 0; i -= 1) {
    const region = regions[i];
    if (focus.startsWith('extra-')) {
      const index = Number(focus.slice(6));
      if (region.kind === 'extra' && (region.index ?? 0) === index) return normalizeRect(region);
      continue;
    }
    if (region.kind === focus) return normalizeRect(region);
  }
  return null;
}

function normalizeRect(rect: Rect): Rect {
  const x1 = clamp01(rect.x);
  const y1 = clamp01(rect.y);
  const x2 = clamp01(rect.x + rect.width);
  const y2 = clamp01(rect.y + rect.height);
  return {
    x: round4(x1),
    y: round4(y1),
    width: round4(Math.max(0, x2 - x1)),
    height: round4(Math.max(0, y2 - y1)),
  };
}

/** Powiększa dziurę o margines (0..1 kadru), nie wychodząc poza kadr. */
export function padRect(rect: Rect, pad = 0.02): Rect {
  const x = clamp01(rect.x - pad);
  const y = clamp01(rect.y - pad);
  return {
    x: round4(x),
    y: round4(y),
    width: round4(Math.max(0, Math.min(1 - x, rect.width + pad * 2))),
    height: round4(Math.max(0, Math.min(1 - y, rect.height + pad * 2))),
  };
}

/** Minimalna dziura — wąska postać i tak potrzebuje miejsca na chwyt. */
export const MIN_ISOLATION_SIZE = 0.08;

export function ensureUsable(rect: Rect, min = MIN_ISOLATION_SIZE): Rect {
  const width = Math.max(min, rect.width);
  const height = Math.max(min, rect.height);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const x = clamp01(cx - width / 2);
  const y = clamp01(cy - height / 2);
  return { x, y, width: Math.min(width, 1 - x), height: Math.min(height, 1 - y) };
}

export interface VeilStyle {
  left: string;
  top: string;
  width: string;
  height: string;
}

/** Styl dziury w welonie (procenty kadru) — do `box-shadow: 0 0 0 9999px rgba(...)`. */
export function veilStyle(rect: Rect): VeilStyle {
  const safe = ensureUsable(padRect(rect));
  const pct = (value: number) => `${Math.round(value * 1000) / 10}%`;
  return {
    left: pct(safe.x),
    top: pct(safe.y),
    width: pct(safe.width),
    height: pct(safe.height),
  };
}

const FOCUS_LABELS: Record<string, string> = {
  speaker: 'Mówiący',
  prop: 'Rekwizyt',
  text: 'Napis',
  background: 'Tło',
};

export function describeFocus(focus: FocusTarget | null, name?: string): string {
  if (!focus) return 'Brak izolacji';
  if (focus.startsWith('extra-')) {
    return `Obsada: ${name ?? `postać ${Number(focus.slice(6)) + 1}`}`;
  }
  return name ?? FOCUS_LABELS[focus] ?? 'Element';
}

/** Kolejny element do izolacji (Tab w trybie solo krąży po tym, co jest w scenie). */
export function cycleFocus(targets: FocusTarget[], current: FocusTarget | null, step = 1): FocusTarget | null {
  if (targets.length === 0) return null;
  if (!current) return step > 0 ? targets[0] : targets[targets.length - 1];
  const index = targets.indexOf(current);
  if (index === -1) return targets[0];
  const next = (index + step + targets.length * 2) % targets.length;
  return targets[next];
}

/** Lista elementów obecnych w scenie — do krążenia i przycisków. */
export function sceneFocusTargets(scene: {
  speakerId?: string;
  extras?: unknown[];
  prop?: { id: string };
  text?: string;
}): FocusTarget[] {
  const targets: FocusTarget[] = [];
  if (scene.speakerId && scene.speakerId !== 'narrator') targets.push('speaker');
  (scene.extras ?? []).forEach((_, index) => targets.push(`extra-${index}` as FocusTarget));
  if (scene.prop && scene.prop.id !== 'none') targets.push('prop');
  if ((scene.text ?? '').trim().length > 0) targets.push('text');
  targets.push('background');
  return targets;
}
