import type { CastMotionPreset, Scene, SceneCastMember, StageSlot } from '../types/studio';

/**
 * Szablony ustawienia obsady — jedno kliknięcie rozstawia postacie w kadrze
 * (pozycja X/Y, skala, obrót, gotowy ruch) i ustawia mówiącego.
 *
 * Zasady:
 *  - nie zmieniamy KTO jest w scenie (characterId, emocje, gesty zostają),
 *  - ustawiamy tylko miejsce, skalę, obrót i ruch,
 *  - nadmiar postaci (ponad wpisy w szablonie) rozkładamy równo po szerokości.
 */

export interface TemplatePlacement {
  /** Pozycja stóp w kadrze (0 = lewa krawędź, 1 = prawa). */
  x: number;
  /** Wysokość stóp (0 = góra kadru, 1 = dolna krawędź). */
  y: number;
  scale: number;
  rotation?: number;
  motion?: CastMotionPreset;
  flipX?: boolean;
}

export interface SceneTemplate {
  id: string;
  label: string;
  hint: string;
  emoji: string;
  speaker: { slot: StageSlot; scale: number; position?: { x: number; y: number } };
  /**
   * Tryb „szereg”: mówiący i cała obsada rozstawieni równo od minX do maxX.
   * Wtedy pozycje z `cast` nie są używane (ale zostają jako podpowiedź).
   */
  row?: { minX: number; maxX: number; y: number; scale: number };
  /** Kolejne pozycje dla obsady; indeks = kolejność na liście „Postacie w scenie”. */
  cast: TemplatePlacement[];
  /** Rozkład dla postaci ponad listę `cast`. */
  spread: { minX: number; maxX: number; y: number; scale: number };
}

export const SCENE_TEMPLATES: SceneTemplate[] = [
  {
    id: 'duel',
    label: 'Naprzeciw siebie',
    hint: 'Mówiący z lewej, rozmówca z prawej — klasyczna wymiana zdań.',
    emoji: '⚔️',
    speaker: { slot: 'left', scale: 1.02, position: { x: 0.27, y: 0.86 } },
    cast: [
      { x: 0.72, y: 0.86, scale: 1.0, flipX: true },
      { x: 0.86, y: 0.79, scale: 0.78, flipX: true, motion: 'float' },
    ],
    spread: { minX: 0.6, maxX: 0.86, y: 0.82, scale: 0.8 },
  },
  {
    id: 'lineup',
    label: 'Szereg',
    hint: 'Wszyscy w jednej linii, równy plan — jak rozmowa przy barze.',
    emoji: '🧍',
    speaker: { slot: 'left', scale: 0.88 },
    cast: [
      { x: 0.38, y: 0.84, scale: 0.88 },
      { x: 0.62, y: 0.84, scale: 0.92 },
      { x: 0.84, y: 0.84, scale: 0.92 },
    ],
    row: { minX: 0.18, maxX: 0.82, y: 0.84, scale: 0.88 },
    spread: { minX: 0.14, maxX: 0.86, y: 0.84, scale: 0.92 },
  },
  {
    id: 'crowd',
    label: 'Tłum w tle',
    hint: 'Bohater z przodu, reszta mniejsza i wyżej — czyli dalej.',
    emoji: '👥',
    speaker: { slot: 'center', scale: 1.08, position: { x: 0.5, y: 0.9 } },
    cast: [
      { x: 0.12, y: 0.72, scale: 0.7, motion: 'float' },
      { x: 0.3, y: 0.7, scale: 0.66, motion: 'bob' },
      { x: 0.7, y: 0.7, scale: 0.66, motion: 'bob' },
      { x: 0.88, y: 0.72, scale: 0.7, motion: 'float' },
    ],
    spread: { minX: 0.1, maxX: 0.9, y: 0.71, scale: 0.68 },
  },
  {
    id: 'hero',
    label: 'Bohater sam',
    hint: 'Mówiący na środku w dużym planie, reszta zepchnięta na skraje.',
    emoji: '⭐',
    speaker: { slot: 'center', scale: 1.24, position: { x: 0.5, y: 0.82 } },
    cast: [
      { x: 0.09, y: 0.78, scale: 0.6, rotation: -4 },
      { x: 0.89, y: 0.78, scale: 0.6, rotation: 4 },
    ],
    spread: { minX: 0.08, maxX: 0.9, y: 0.78, scale: 0.6 },
  },
  {
    id: 'peek',
    label: 'Ktoś się wychyla',
    hint: 'Mówiący na środku, jedna postać wjeżdża z prawej krawędzi.',
    emoji: '👀',
    speaker: { slot: 'center', scale: 1.0, position: { x: 0.48, y: 0.88 } },
    cast: [
      { x: 0.93, y: 0.82, scale: 0.92, rotation: 8, motion: 'slide-right', flipX: true },
      { x: 0.08, y: 0.8, scale: 0.78, motion: 'float' },
    ],
    spread: { minX: 0.08, maxX: 0.93, y: 0.82, scale: 0.82 },
  },
  {
    id: 'wide',
    label: 'Szeroki plan',
    hint: 'Wszyscy mali, rozstawieni po całej szerokości — dużo tła.',
    emoji: '🎬',
    speaker: { slot: 'center', scale: 0.78 },
    cast: [
      { x: 0.2, y: 0.8, scale: 0.7 },
      { x: 0.42, y: 0.8, scale: 0.7 },
      { x: 0.66, y: 0.8, scale: 0.7 },
      { x: 0.86, y: 0.8, scale: 0.7 },
    ],
    row: { minX: 0.12, maxX: 0.88, y: 0.8, scale: 0.72 },
    spread: { minX: 0.12, maxX: 0.88, y: 0.8, scale: 0.72 },
  },
];

export const SCENE_TEMPLATE_MAP: Record<string, SceneTemplate> = Object.fromEntries(
  SCENE_TEMPLATES.map((t) => [t.id, t]),
);

/** Slot najbliższy danej pozycji — trzyma w spójności fallback renderera. */
export function slotForX(x: number): StageSlot {
  if (x < 0.34) return 'left';
  if (x > 0.66) return 'right';
  return 'center';
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/**
 * Pozycja dla i-tej postaci. Wpisy szablonu mają priorytet; nadmiar dostaje
 * równy rozkład po `spread`, żeby szablon nigdy nie „zgubił” postaci.
 */
export function placementForIndex(template: SceneTemplate, index: number, total: number): TemplatePlacement {
  const direct = template.cast[index];
  if (direct) return direct;
  const slots = Math.max(total, template.cast.length + 1);
  const step = (template.spread.maxX - template.spread.minX) / Math.max(1, slots - 1);
  const x = template.spread.minX + step * Math.min(index, slots - 1);
  return { x: clamp01(x), y: template.spread.y, scale: template.spread.scale };
}

export interface SceneTemplatePatch {
  speakerSlot: StageSlot;
  speakerScale: number;
  speakerPosition?: { x: number; y: number };
  extras: SceneCastMember[];
}

/** Nakłada szablon na scenę: nowe `extras` (te same postacie) + ustawienie mówiącego. */
/** Równy rozkład mówiącego + obsady po szerokości (tryb `row`). */
export function rowPlacements(
  row: NonNullable<SceneTemplate['row']>,
  count: number,
): TemplatePlacement[] {
  const n = Math.max(1, count);
  const step = n === 1 ? 0 : (row.maxX - row.minX) / (n - 1);
  return Array.from({ length: n }, (_, i) => ({
    x: clamp01(row.minX + step * i),
    y: row.y,
    scale: row.scale,
  }));
}

export function applySceneTemplate(template: SceneTemplate, scene: Scene): SceneTemplatePatch {
  const total = scene.extras.length;
  if (template.row) {
    const positions = rowPlacements(template.row, total + 1);
    const [speakerSpot, ...rest] = positions;
    const extras = scene.extras.map((ex, i) => {
      const p = rest[i] ?? speakerSpot;
      return {
        ...ex,
        slot: slotForX(p.x),
        x: p.x,
        y: p.y,
        scale: p.scale,
        rotation: 0,
        motion: 'none' as CastMotionPreset,
        flipX: p.x < 0.5,
      };
    });
    return {
      speakerSlot: slotForX(speakerSpot.x),
      speakerScale: speakerSpot.scale,
      speakerPosition: { x: speakerSpot.x, y: speakerSpot.y },
      extras,
    };
  }
  const extras = scene.extras.map((ex, i) => {
    const p = placementForIndex(template, i, total);
    return {
      ...ex,
      slot: slotForX(p.x),
      x: clamp01(p.x),
      y: clamp01(p.y),
      scale: p.scale,
      rotation: p.rotation ?? 0,
      motion: p.motion ?? 'none',
      flipX: p.flipX ?? ex.flipX,
    };
  });
  const patch: SceneTemplatePatch = {
    speakerSlot: template.speaker.slot,
    speakerScale: template.speaker.scale,
    extras,
  };
  if (template.speaker.position) patch.speakerPosition = template.speaker.position;
  return patch;
}
