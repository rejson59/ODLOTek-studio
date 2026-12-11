import type { ArmPose, Emotion, Scene, StageSlot } from '../types/studio';

/**
 * Grupy postaci (#8).
 *
 * „ławka z menelami” to zawsze te same dwie postacie w tych samych miejscach.
 * Zamiast dodawać je do każdej scenki po kolei, zapisujemy skład jako grupę
 * i wstawiamy jednym klikiem — razem z minami i ustawieniem kadru.
 *
 * To nie to samo co presety ustawienia: grupa mówi **kto** jest w scenie,
 * preset mówi **jak** stoi cała obsada. Grupy trzymamy lokalnie.
 */

export interface CastGroupMember {
  characterId: string;
  slot: StageSlot;
  emotion: Emotion;
  armPose: ArmPose;
  flipX: boolean;
  scale: number;
  x?: number;
  y?: number;
}

export interface CastGroup {
  id: string;
  name: string;
  /** Mówiący w chwili zapisu (może być narratorem). */
  speakerId?: string;
  speakerSlot?: StageSlot;
  members: CastGroupMember[];
  createdAt: number;
}

export const CAST_GROUPS_KEY = 'odlotek.castGroups.v1';
export const MAX_CAST_GROUPS = 10;
export const MAX_GROUP_MEMBERS = 8;

/** Skład sceny → grupa (mówiący + obsada, bez rekwizytów i teł). */
export function captureCastGroup(scene: Scene, name: string, now = Date.now()): CastGroup {
  const cleanName = (name ?? '').trim().slice(0, 40);
  const members: CastGroupMember[] = scene.extras.slice(0, MAX_GROUP_MEMBERS).map((extra) => ({
    characterId: extra.characterId,
    slot: extra.slot,
    emotion: extra.emotion,
    armPose: extra.armPose,
    flipX: extra.flipX,
    scale: extra.scale,
    ...(typeof extra.x === 'number' ? { x: extra.x } : {}),
    ...(typeof extra.y === 'number' ? { y: extra.y } : {}),
  }));

  return {
    id: `grp-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName || 'Moja grupa',
    speakerId: scene.speakerId,
    speakerSlot: scene.speakerSlot,
    members,
    createdAt: now,
  };
}

/** Patch sceny z grupy — mówiący, jego miejsce i obsada. */
export function applyCastGroup(group: CastGroup): Partial<Scene> {
  const extras = group.members.slice(0, MAX_GROUP_MEMBERS).map((member) => ({
    characterId: member.characterId,
    slot: member.slot,
    emotion: member.emotion,
    armPose: member.armPose,
    flipX: member.flipX,
    scale: member.scale,
    ...(typeof member.x === 'number' ? { x: member.x } : {}),
    ...(typeof member.y === 'number' ? { y: member.y } : {}),
  }));
  return {
    ...(group.speakerId ? { speakerId: group.speakerId } : {}),
    ...(group.speakerSlot ? { speakerSlot: group.speakerSlot } : {}),
    extras,
  };
}

/** Dodaje grupę; ta sama nazwa (case-insensitive) nadpisuje wpis. */
export function addCastGroup(list: CastGroup[], group: CastGroup): CastGroup[] {
  const name = group.name.toLocaleLowerCase('pl-PL');
  const filtered = list.filter((entry) => entry.name.toLocaleLowerCase('pl-PL') !== name);
  return [group, ...filtered].slice(0, MAX_CAST_GROUPS);
}

export function removeCastGroup(list: CastGroup[], id: string): CastGroup[] {
  return list.filter((entry) => entry.id !== id);
}

export function findCastGroup(list: CastGroup[], id: string): CastGroup | null {
  return list.find((entry) => entry.id === id) ?? null;
}

/** Grupa jest w scenie, gdy mówiący i obsada się zgadzają (kolejność ma znaczenie). */
export function groupMatchesScene(group: CastGroup, scene: Scene): boolean {
  if (group.speakerId && group.speakerId !== scene.speakerId) return false;
  if (group.members.length !== scene.extras.length) return false;
  return group.members.every((member, index) => scene.extras[index]?.characterId === member.characterId);
}

/** Krótki opis: „Ryszard + Zbyszek, Menel” — do przycisku. */
export function describeCastGroup(group: CastGroup, names?: Record<string, string>): string {
  const label = (id: string) => names?.[id] ?? id;
  const others = group.members.map((member) => label(member.characterId));
  const parts: string[] = [];
  if (group.speakerId && group.speakerId !== 'narrator') parts.push(label(group.speakerId));
  if (others.length > 0) parts.push(others.join(', '));
  return parts.length > 0 ? parts.join(' + ') : 'pusta grupa';
}

function sanitizeMember(raw: unknown): CastGroupMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const member = raw as Partial<CastGroupMember>;
  if (!member.characterId || typeof member.characterId !== 'string') return null;
  return {
    characterId: member.characterId,
    slot: (member.slot ?? 'center') as StageSlot,
    emotion: (member.emotion ?? 'deadpan') as Emotion,
    armPose: (member.armPose ?? 'rest') as ArmPose,
    flipX: Boolean(member.flipX),
    scale: Number.isFinite(member.scale) ? Number(member.scale) : 0.96,
    ...(typeof member.x === 'number' ? { x: member.x } : {}),
    ...(typeof member.y === 'number' ? { y: member.y } : {}),
  };
}

export function loadCastGroups(): CastGroup[] {
  try {
    const raw = localStorage.getItem(CAST_GROUPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item): CastGroup | null => {
        if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') return null;
        const members = Array.isArray(item.members)
          ? item.members.map(sanitizeMember).filter((member: CastGroupMember | null): member is CastGroupMember => Boolean(member))
          : [];
        if (members.length === 0) return null;
        return {
          id: item.id,
          name: item.name.slice(0, 40),
          speakerId: typeof item.speakerId === 'string' ? item.speakerId : undefined,
          speakerSlot: typeof item.speakerSlot === 'string' ? (item.speakerSlot as StageSlot) : undefined,
          members: members.slice(0, MAX_GROUP_MEMBERS),
          createdAt: Number(item.createdAt) || Date.now(),
        };
      })
      .filter((group): group is CastGroup => Boolean(group))
      .slice(0, MAX_CAST_GROUPS);
  } catch {
    return [];
  }
}

export function persistCastGroups(list: CastGroup[]): void {
  try {
    localStorage.setItem(CAST_GROUPS_KEY, JSON.stringify(list.slice(0, MAX_CAST_GROUPS)));
  } catch {
    /* brak miejsca — grupy zostają w pamięci sesji */
  }
}
