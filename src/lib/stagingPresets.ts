import type {
  ArmPose,
  CastKeyframe,
  CastMotionPreset,
  Emotion,
  Scene,
  SceneCastMember,
  StageSlot,
} from '../types/studio';

/**
 * Własne presety ustawienia sceny — „moje szablony”.
 *
 * Po co: twórca ustawia raz obsadę (pozycje, skale, obroty, ruchy, warstwy,
 * wejścia/zejścia, trasy) i chce to samo powtórzyć w kolejnych scenach bez
 * klikania wszystkiego od nowa. Preset zapisuje **tylko ustawienie**, nie
 * podmienia obsady: postacie w scenie zostają, dostają miejsca z presetu.
 *
 * Dopasowanie: najpierw po `characterId`, a resztę obsady wypełniamy kolejnymi
 * wolnymi wpisami presetu — dzięki temu preset zrobiony na innej obsadzie
 * nadal da się sensownie nałożyć.
 */

export interface PresetCastEntry {
  characterId: string;
  slot: StageSlot;
  emotion: Emotion;
  armPose: ArmPose;
  flipX: boolean;
  scale: number;
  x?: number;
  y?: number;
  rotation?: number;
  motion?: CastMotionPreset;
  z?: number;
  enterAt?: number;
  exitAt?: number;
  keys?: CastKeyframe[];
  eyesClosed?: boolean;
  seated?: boolean;
}

export interface PresetSpeaker {
  slot: StageSlot;
  scale: number;
  position?: { x: number; y: number };
  behindExtras?: boolean;
  enterAt?: number;
  exitAt?: number;
  keys?: CastKeyframe[];
}

export interface StagingPreset {
  id: string;
  name: string;
  createdAt: number;
  cast: PresetCastEntry[];
  speaker: PresetSpeaker;
}

export const STAGING_PRESETS_KEY = 'odlotek.stagingPresets.v1';
export const MAX_STAGING_PRESETS = 20;
export const MAX_STAGING_NAME = 32;

const CAST_FIELDS: Array<keyof SceneCastMember> = [
  'slot',
  'emotion',
  'armPose',
  'flipX',
  'scale',
  'x',
  'y',
  'rotation',
  'motion',
  'z',
  'enterAt',
  'exitAt',
  'keys',
  'eyesClosed',
  'seated',
];

function cloneKeys(keys: CastKeyframe[] | undefined): CastKeyframe[] | undefined {
  if (!Array.isArray(keys) || keys.length === 0) return undefined;
  return keys.map((k) => ({ ...k }));
}

/** Zbiera obecne ustawienie sceny do presetu (bez zapisu). */
export function captureStaging(scene: Scene, name: string, now = Date.now()): StagingPreset {
  const cleanName = name.trim().slice(0, MAX_STAGING_NAME) || 'Mój preset';
  return {
    id: `staging-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    createdAt: now,
    cast: scene.extras.map((ex) => ({
      characterId: ex.characterId,
      slot: ex.slot,
      emotion: ex.emotion,
      armPose: ex.armPose,
      flipX: ex.flipX,
      scale: ex.scale,
      x: ex.x,
      y: ex.y,
      rotation: ex.rotation,
      motion: ex.motion,
      z: ex.z,
      enterAt: ex.enterAt,
      exitAt: ex.exitAt,
      keys: cloneKeys(ex.keys),
      eyesClosed: ex.eyesClosed,
      seated: ex.seated,
    })),
    speaker: {
      slot: scene.speakerSlot,
      scale: scene.speakerScale,
      position: scene.speakerPosition ? { ...scene.speakerPosition } : undefined,
      behindExtras: scene.speakerBehindExtras,
      enterAt: scene.speakerEnterAt,
      exitAt: scene.speakerExitAt,
      keys: cloneKeys(scene.speakerKeys),
    },
  };
}

/**
 * Nakłada preset na scenę. Postacie sceny zostają — zmieniamy tylko ich
 * ustawienie. Wpisy presetu dobieramy po `characterId`, potem kolejno.
 */
export function applyStagingPreset(preset: StagingPreset, scene: Scene): Partial<Scene> {
  const used = new Set<number>();
  const entries = preset.cast ?? [];

  const pickEntry = (characterId: string, castIndex: number): PresetCastEntry | undefined => {
    const byId = entries.findIndex((e, i) => !used.has(i) && e.characterId === characterId);
    if (byId >= 0) {
      used.add(byId);
      return entries[byId];
    }
    const byIndex = entries.findIndex((_, i) => !used.has(i));
    if (byIndex >= 0 && castIndex < entries.length) {
      used.add(byIndex);
      return entries[byIndex];
    }
    return undefined;
  };

  const extras = scene.extras.map((ex, i) => {
    const entry = pickEntry(ex.characterId, i);
    if (!entry) return { ...ex };
    const staged: SceneCastMember = { ...ex, characterId: ex.characterId };
    for (const field of CAST_FIELDS) {
      const value = entry[field as keyof PresetCastEntry];
      if (value !== undefined) {
        // `keys` kopiujemy, żeby edycja w jednej scenie nie ruszała presetu.
        (staged as unknown as Record<string, unknown>)[field] =
          field === 'keys' ? cloneKeys(value as CastKeyframe[]) : value;
      }
    }
    return staged;
  });

  return {
    extras,
    speakerSlot: preset.speaker.slot,
    speakerScale: preset.speaker.scale,
    speakerPosition: preset.speaker.position ? { ...preset.speaker.position } : undefined,
    speakerBehindExtras: preset.speaker.behindExtras,
    speakerEnterAt: preset.speaker.enterAt,
    speakerExitAt: preset.speaker.exitAt,
    speakerKeys: cloneKeys(preset.speaker.keys),
  };
}

/** Dodaje preset do listy: nowy na początku, bez duplikatów nazw, z limitem. */
export function addStagingPreset(list: StagingPreset[], preset: StagingPreset): StagingPreset[] {
  const withoutSameName = list.filter(
    (p) => p.name.toLowerCase() !== preset.name.toLowerCase() || p.id === preset.id,
  );
  return [preset, ...withoutSameName].slice(0, MAX_STAGING_PRESETS);
}

export function removeStagingPreset(list: StagingPreset[], id: string): StagingPreset[] {
  return list.filter((p) => p.id !== id);
}

function sanitizePreset(raw: unknown): StagingPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<StagingPreset>;
  if (!item.id || !item.name || !item.speaker) return null;
  const cast = Array.isArray(item.cast) ? item.cast : [];
  return {
    id: String(item.id),
    name: String(item.name).slice(0, MAX_STAGING_NAME),
    createdAt: Number(item.createdAt) || Date.now(),
    cast: cast
      .filter((e) => e && typeof e.characterId === 'string')
      .map((e) => ({
        characterId: String(e.characterId),
        slot: (e.slot ?? 'right') as StageSlot,
        emotion: (e.emotion ?? 'deadpan') as Emotion,
        armPose: (e.armPose ?? 'rest') as ArmPose,
        flipX: Boolean(e.flipX),
        scale: Number(e.scale) || 1,
        x: typeof e.x === 'number' ? e.x : undefined,
        y: typeof e.y === 'number' ? e.y : undefined,
        rotation: typeof e.rotation === 'number' ? e.rotation : undefined,
        motion: e.motion,
        z: typeof e.z === 'number' ? e.z : undefined,
        enterAt: typeof e.enterAt === 'number' ? e.enterAt : undefined,
        exitAt: typeof e.exitAt === 'number' ? e.exitAt : undefined,
        keys: cloneKeys(e.keys),
        eyesClosed: typeof e.eyesClosed === 'boolean' ? e.eyesClosed : undefined,
        seated: typeof e.seated === 'boolean' ? e.seated : undefined,
      })),
    speaker: {
      slot: (item.speaker.slot ?? 'center') as StageSlot,
      scale: Number(item.speaker.scale) || 1,
      position:
        item.speaker.position && typeof item.speaker.position.x === 'number'
          ? { x: Number(item.speaker.position.x), y: Number(item.speaker.position.y) || 0.86 }
          : undefined,
      behindExtras: item.speaker.behindExtras ? true : undefined,
      enterAt: typeof item.speaker.enterAt === 'number' ? item.speaker.enterAt : undefined,
      exitAt: typeof item.speaker.exitAt === 'number' ? item.speaker.exitAt : undefined,
      keys: cloneKeys(item.speaker.keys),
    },
  };
}

export function loadStagingPresets(): StagingPreset[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STAGING_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizePreset)
      .filter((p): p is StagingPreset => Boolean(p))
      .slice(0, MAX_STAGING_PRESETS);
  } catch {
    return [];
  }
}

export function persistStagingPresets(list: StagingPreset[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STAGING_PRESETS_KEY, JSON.stringify(list.slice(0, MAX_STAGING_PRESETS)));
  } catch {
    // Brak miejsca / tryb prywatny — preset zostaje w pamięci sesji.
  }
}
