import type { Scene } from '../types/studio';

/**
 * Warianty A/B sceny (#4).
 *
 * Ta sama kwestia zagrana inaczej: „deadpan” kontra „troll”, inna kamera,
 * inne tło. Zamiast nadpisywać scenę i żałować, zapisujemy wariant B, oglądamy
 * oba i zostawiamy ten lepszy.
 *
 * Wariant to **patch** (tylko to, co różni się od sceny), więc lista jest mała
 * i nie mnoży nagrań. Warianty żyją lokalnie, per scena.
 */

export interface SceneVariant {
  id: string;
  label: string;
  /** Tylko pola różniące się od sceny, w której wariant zapisano. */
  patch: Partial<Scene>;
  createdAt: number;
}

export const VARIANTS_KEY = 'odlotek.sceneVariants.v1';
export const MAX_VARIANTS_PER_SCENE = 4;

/** Pola, które naprawdę zmieniają wygląd sceny — reszta (id, audio) zostaje. */
const VARIANT_FIELDS = [
  'text',
  'emotion',
  'armPose',
  'speakerSlot',
  'speakerFlipX',
  'speakerScale',
  'speakerPosition',
  'extras',
  'background',
  'customBgColor',
  'customBgImageId',
  'camera',
  'overlay',
  'prop',
  'durationSec',
  'pauseAfterSec',
] as const satisfies ReadonlyArray<keyof Scene>;

type VariantField = (typeof VARIANT_FIELDS)[number];

function stableValue(value: unknown): string {
  if (value === undefined) return '∅';
  if (value === null) return 'null';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value, Object.keys(value as Record<string, unknown>).sort());
    } catch {
      return String(value);
    }
  }
  return String(value);
}

/** Różnice sceny względem bazy — puste, gdy nic się nie zmieniło. */
export function diffScene(base: Scene, next: Scene): Partial<Scene> {
  const patch: Partial<Scene> = {};
  for (const field of VARIANT_FIELDS) {
    const before = (base as unknown as Record<string, unknown>)[field];
    const after = (next as unknown as Record<string, unknown>)[field];
    if (stableValue(before) !== stableValue(after)) {
      (patch as Record<VariantField, unknown>)[field] = after;
    }
  }
  return patch;
}

export function hasChanges(patch: Partial<Scene>): boolean {
  return Object.keys(patch).length > 0;
}

/** Wariant z podanej różnicy; pusty patch nie ma sensu. */
export function variantFromDiff(patch: Partial<Scene>, label: string, now = Date.now()): SceneVariant | null {
  if (!hasChanges(patch)) return null;
  const name = (label ?? '').trim().slice(0, 40);
  return {
    id: `var-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label: name || 'Wariant',
    patch,
    createdAt: now,
  };
}

/** Dodaje wariant, nadpisując istniejący o tej samej nazwie (case-insensitive). */
export function addVariant(list: SceneVariant[], variant: SceneVariant): SceneVariant[] {
  const name = variant.label.toLocaleLowerCase('pl-PL');
  const filtered = list.filter((entry) => entry.label.toLocaleLowerCase('pl-PL') !== name);
  return [...filtered, variant].slice(-MAX_VARIANTS_PER_SCENE);
}

export function removeVariant(list: SceneVariant[], id: string): SceneVariant[] {
  return list.filter((entry) => entry.id !== id);
}

export function findVariant(list: SceneVariant[], id: string): SceneVariant | null {
  return list.find((entry) => entry.id === id) ?? null;
}

/** Nakłada wariant na scenę — audio, id i lock zostają nietknięte. */
export function applyVariant(scene: Scene, variant: SceneVariant): Scene {
  return { ...scene, ...variant.patch, id: scene.id, locked: scene.locked };
}

const FIELD_LABELS: Partial<Record<VariantField, string>> = {
  text: 'tekst',
  emotion: 'mina',
  armPose: 'ręce',
  speakerSlot: 'miejsce mówiącego',
  speakerFlipX: 'odbicie',
  speakerScale: 'skala',
  speakerPosition: 'pozycja mówiącego',
  extras: 'obsada',
  background: 'tło',
  customBgColor: 'kolor tła',
  customBgImageId: 'obraz tła',
  camera: 'kamera',
  overlay: 'nakładka',
  prop: 'rekwizyt',
  durationSec: 'czas',
  pauseAfterSec: 'pauza',
};

export interface VariantDiffRow {
  field: VariantField;
  label: string;
  value: string;
}

/** Co dokładnie zmienia wariant — do podpisu pod przyciskiem. */
export function describeVariant(variant: SceneVariant): string {
  const rows = variantDiff(variant);
  if (rows.length === 0) return 'brak zmian';
  return rows.slice(0, 3).map((row) => row.label).join(', ') + (rows.length > 3 ? ` +${rows.length - 3}` : '');
}

export function variantDiff(variant: SceneVariant): VariantDiffRow[] {
  return (Object.keys(variant.patch) as VariantField[])
    .filter((field) => VARIANT_FIELDS.includes(field))
    .map((field) => {
      const raw = variant.patch[field];
      let value = stableValue(raw);
      if (field === 'text') value = `„${String(raw ?? '')}”`;
      if (field === 'extras') value = `${Array.isArray(raw) ? raw.length : 0} os.`;
      if (typeof raw === 'object' && raw !== null && field !== 'text' && field !== 'extras') value = 'zmienione';
      return { field, label: FIELD_LABELS[field] ?? field, value };
    });
}

/** Czy wariant różni się od obecnego stanu sceny (podświetlenie „aktywny”). */
/** Pełny zrzut pól wizualnych sceny — wariant zapisany „jak wygląda teraz”. */
export function snapshotPatch(scene: Scene): Partial<Scene> {
  const patch: Partial<Scene> = {};
  for (const field of VARIANT_FIELDS) {
    const value = (scene as unknown as Record<string, unknown>)[field];
    if (value !== undefined) (patch as Record<VariantField, unknown>)[field] = value;
  }
  return patch;
}

export function snapshotVariant(scene: Scene, label: string, now = Date.now()): SceneVariant {
  const name = (label ?? '').trim().slice(0, 40);
  return {
    id: `var-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label: name || 'Wariant',
    patch: snapshotPatch(scene),
    createdAt: now,
  };
}

/** Co ten wariant zmieni względem obecnej sceny (etykiety pól, nie obiekty). */
export function variantChanges(scene: Scene, variant: SceneVariant): string[] {
  const current = scene as unknown as Record<string, unknown>;
  const patch = variant.patch as unknown as Record<string, unknown>;
  return (Object.keys(patch) as VariantField[])
    .filter((field) => VARIANT_FIELDS.includes(field))
    .filter((field) => stableValue(current[field]) !== stableValue(patch[field]))
    .map((field) => FIELD_LABELS[field] ?? field);
}

export function variantMatches(scene: Scene, variant: SceneVariant): boolean {
  const current = scene as unknown as Record<string, unknown>;
  const patch = variant.patch as unknown as Record<string, unknown>;
  return Object.keys(patch).every((field) => stableValue(current[field]) === stableValue(patch[field]));
}

export function loadVariants(): Record<string, SceneVariant[]> {
  try {
    const raw = localStorage.getItem(VARIANTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, SceneVariant[]> = {};
    for (const [sceneId, list] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const variants = list
        .filter((item): item is SceneVariant => Boolean(item) && typeof (item as SceneVariant).id === 'string')
        .filter((item) => item.patch && typeof item.patch === 'object')
        .map((item) => ({
          id: String(item.id),
          label: String(item.label ?? 'Wariant').slice(0, 40),
          patch: item.patch,
          createdAt: Number(item.createdAt) || Date.now(),
        }))
        .slice(-MAX_VARIANTS_PER_SCENE);
      if (variants.length > 0) out[sceneId] = variants;
    }
    return out;
  } catch {
    return {};
  }
}

export function persistVariants(all: Record<string, SceneVariant[]>): void {
  try {
    const trimmed: Record<string, SceneVariant[]> = {};
    for (const [sceneId, list] of Object.entries(all)) {
      if (list.length > 0) trimmed[sceneId] = list.slice(-MAX_VARIANTS_PER_SCENE);
    }
    localStorage.setItem(VARIANTS_KEY, JSON.stringify(trimmed));
  } catch {
    /* brak miejsca — warianty zostają w pamięci sesji */
  }
}
