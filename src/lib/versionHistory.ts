import type { Episode, Scene } from '../types/studio';

/**
 * Historia wersji odcinka (#15).
 *
 * Migawki trzymane lokalnie: przed większą zmianą (przepisanie scenariusza,
 * zmiana obsady w całym odcinku) można zapisać stan i wrócić jednym klikiem.
 * Migawka to czysty JSON odcinka — nagrania siedzą w IndexedDB pod `audioId`,
 * więc kopia nie dubluje audio.
 */

export interface EpisodeSnapshot {
  id: string;
  episodeId: string;
  label: string;
  createdAt: number;
  /** Pełna kopia odcinka (structuredClone). */
  episode: Episode;
  /** Ile scen i ile nagrań było w chwili migawki — do listy. */
  sceneCount: number;
  recordedCount: number;
}

export const VERSION_HISTORY_KEY = 'odlotek.versionHistory.v1';
export const MAX_SNAPSHOTS_PER_EPISODE = 12;
export const MAX_SNAPSHOTS_TOTAL = 60;
export const MAX_LABEL = 48;

function clone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Nowa migawka odcinka. */
export function createSnapshot(episode: Episode, label: string, now = Date.now()): EpisodeSnapshot {
  const cleanLabel = label.trim().slice(0, MAX_LABEL) || 'Wersja robocza';
  return {
    id: `snap-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    episodeId: episode.id,
    label: cleanLabel,
    createdAt: now,
    episode: clone(episode),
    sceneCount: episode.scenes.length,
    recordedCount: episode.scenes.filter((scene) => Boolean(scene.audioId)).length,
  };
}

/**
 * Dodaje migawkę na początek listy i przycina: per odcinek oraz globalnie.
 * Migawka identyczna z ostatnią (ta sama treść) nie jest dublowana.
 */
export function addSnapshot(list: EpisodeSnapshot[], snapshot: EpisodeSnapshot): EpisodeSnapshot[] {
  const sameEpisode = list.filter((s) => s.episodeId === snapshot.episodeId);
  const latest = sameEpisode.sort((a, b) => b.createdAt - a.createdAt)[0];
  if (latest && sameContent(latest.episode, snapshot.episode)) {
    return list.map((s) => (s.id === latest.id ? { ...s, label: snapshot.label, createdAt: snapshot.createdAt } : s));
  }

  const next = [snapshot, ...list].sort((a, b) => b.createdAt - a.createdAt);
  const perEpisode = new Map<string, number>();
  const kept: EpisodeSnapshot[] = [];
  for (const snap of next) {
    const count = perEpisode.get(snap.episodeId) ?? 0;
    if (count >= MAX_SNAPSHOTS_PER_EPISODE) continue;
    perEpisode.set(snap.episodeId, count + 1);
    kept.push(snap);
    if (kept.length >= MAX_SNAPSHOTS_TOTAL) break;
  }
  return kept;
}

export function removeSnapshot(list: EpisodeSnapshot[], id: string): EpisodeSnapshot[] {
  return list.filter((s) => s.id !== id);
}

export function snapshotsForEpisode(list: EpisodeSnapshot[], episodeId: string): EpisodeSnapshot[] {
  return list
    .filter((s) => s.episodeId === episodeId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Odcinek z migawki — świeży klon, z nowym `updatedAt`, żeby zapis się utrwalił. */
export function restoreSnapshot(snapshot: EpisodeSnapshot, now = Date.now()): Episode {
  return { ...clone(snapshot.episode), updatedAt: now };
}

export function renameSnapshot(list: EpisodeSnapshot[], id: string, label: string): EpisodeSnapshot[] {
  const clean = label.trim().slice(0, MAX_LABEL);
  if (!clean) return list;
  return list.map((s) => (s.id === id ? { ...s, label: clean } : s));
}

export interface SnapshotDiff {
  scenesAdded: number;
  scenesRemoved: number;
  scenesChanged: number;
  textChanged: boolean;
  audioChanged: number;
  castChanged: number;
}

function sceneSignature(scene: Scene): string {
  return [scene.speakerId, scene.text, scene.background, scene.emotion, scene.armPose].join('|');
}

function castSignature(scene: Scene): string {
  return JSON.stringify(scene.extras.map((e) => [e.characterId, e.slot, e.x, e.y, e.scale]));
}

/** Co się zmieniło między dwoma odcinkami (bez wchodzenia w audio). */
export function diffEpisodes(before: Episode, after: Episode): SnapshotDiff {
  const beforeById = new Map(before.scenes.map((s) => [s.id, s]));
  const afterById = new Map(after.scenes.map((s) => [s.id, s]));
  let scenesAdded = 0;
  let scenesRemoved = 0;
  let scenesChanged = 0;
  let audioChanged = 0;
  let castChanged = 0;
  let textChanged = false;

  for (const [id, scene] of afterById) {
    const prev = beforeById.get(id);
    if (!prev) {
      scenesAdded += 1;
      continue;
    }
    if (sceneSignature(prev) !== sceneSignature(scene)) {
      scenesChanged += 1;
      if (prev.text !== scene.text) textChanged = true;
    }
    if (prev.audioId !== scene.audioId) audioChanged += 1;
    if (castSignature(prev) !== castSignature(scene)) castChanged += 1;
  }
  for (const id of beforeById.keys()) {
    if (!afterById.has(id)) scenesRemoved += 1;
  }
  return { scenesAdded, scenesRemoved, scenesChanged, textChanged, audioChanged, castChanged };
}

/** Jednolinijkowe streszczenie różnic do listy migawek. */
export function describeDiff(diff: SnapshotDiff): string {
  const parts: string[] = [];
  if (diff.scenesAdded) parts.push(`+${diff.scenesAdded} scen`);
  if (diff.scenesRemoved) parts.push(`−${diff.scenesRemoved} scen`);
  if (diff.scenesChanged) parts.push(`${diff.scenesChanged} zmienionych`);
  if (diff.audioChanged) parts.push(`${diff.audioChanged} z głosem`);
  if (diff.castChanged) parts.push(`${diff.castChanged} z obsadą`);
  if (parts.length === 0) return 'Bez zmian w scenach';
  return parts.join(' · ');
}

function sameContent(a: Episode, b: Episode): boolean {
  const diff = diffEpisodes(a, b);
  return (
    a.title === b.title &&
    a.description === b.description &&
    diff.scenesAdded === 0 &&
    diff.scenesRemoved === 0 &&
    diff.scenesChanged === 0 &&
    diff.audioChanged === 0 &&
    diff.castChanged === 0 &&
    a.scenes.length === b.scenes.length
  );
}

function sanitize(raw: unknown): EpisodeSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<EpisodeSnapshot>;
  if (!item.id || !item.episodeId) return null;
  const episode = item.episode as Episode | undefined;
  if (!episode || !Array.isArray(episode.scenes)) return null;
  return {
    id: String(item.id),
    episodeId: String(item.episodeId),
    label: String(item.label ?? 'Wersja').slice(0, MAX_LABEL),
    createdAt: Number(item.createdAt) || Date.now(),
    episode,
    sceneCount: Number(item.sceneCount) || episode.scenes.length,
    recordedCount:
      Number(item.recordedCount) || episode.scenes.filter((s) => Boolean(s.audioId)).length,
  };
}

export function loadHistory(): EpisodeSnapshot[] {
  try {
    const raw = localStorage.getItem(VERSION_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitize)
      .filter((s): s is EpisodeSnapshot => Boolean(s))
      .slice(0, MAX_SNAPSHOTS_TOTAL);
  } catch {
    return [];
  }
}

export function persistHistory(list: EpisodeSnapshot[]): void {
  try {
    localStorage.setItem(VERSION_HISTORY_KEY, JSON.stringify(list.slice(0, MAX_SNAPSHOTS_TOTAL)));
  } catch {
    /* za duży odcinek albo tryb prywatny — historia zostaje w pamięci sesji */
  }
}
