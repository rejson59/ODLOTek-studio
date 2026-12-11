import type { Scene } from '../types/studio';

/**
 * Wielokrotny wybór scen (#1).
 *
 * Zaznaczanie kilku scen naraz (Ctrl+klik, Shift+klik) i jedna akcja na wszystkich:
 * kłódka, czas, emocja, usunięcie. Logika jest czysta — Studio tylko trzyma listę
 * identyfikatorów, a te funkcje mówią, co z nią zrobić.
 */

/** Zaznaczenie pojedynczej sceny: Ctrl+klik przełącza, zwykły klik ustawia jedną. */
export function toggleSelected(selected: string[], id: string): string[] {
  if (!id) return selected;
  return selected.includes(id) ? selected.filter((entry) => entry !== id) : [...selected, id];
}

/** Shift+klik: zakres od ostatnio zaznaczonej do klikniętej (w kolejności odcinka). */
export function selectRange(
  selected: string[],
  allIds: string[],
  anchorId: string | null,
  targetId: string
): string[] {
  const target = allIds.indexOf(targetId);
  if (target < 0) return selected;
  const anchor = anchorId ? allIds.indexOf(anchorId) : -1;
  if (anchor < 0) return toggleSelected(selected, targetId);
  const [from, to] = anchor <= target ? [anchor, target] : [target, anchor];
  const range = allIds.slice(from, to + 1);
  return Array.from(new Set([...selected, ...range]));
}

export function clearSelection(): string[] {
  return [];
}

/** Zaznacz wszystkie sceny (np. „zablokuj cały odcinek”). */
export function selectAll(allIds: string[]): string[] {
  return [...allIds];
}

/** Usuwa z zaznaczenia sceny, których już nie ma (po usunięciu/przywróceniu). */
export function pruneSelection(selected: string[], allIds: string[]): string[] {
  const valid = new Set(allIds);
  return selected.filter((id) => valid.has(id));
}

/** Nakłada ten sam patch na zaznaczone sceny; zablokowane pomija, jeśli trzeba. */
export function bulkPatch<T extends { id: string; locked?: boolean }>(
  scenes: T[],
  selected: string[],
  patch: Partial<Scene>,
  options: { includeLocked?: boolean } = {}
): { scenes: T[]; changed: number; skipped: number } {
  const targets = new Set(selected);
  let changed = 0;
  let skipped = 0;
  const next = scenes.map((scene) => {
    if (!targets.has(scene.id)) return scene;
    if (scene.locked && !options.includeLocked) {
      skipped += 1;
      return scene;
    }
    changed += 1;
    return { ...scene, ...patch };
  });
  return { scenes: next, changed, skipped };
}

/** Usuwa zaznaczone sceny, ale nigdy nie zostawia odcinka bez ani jednej. */
export function removeSelected<T extends { id: string }>(
  scenes: T[],
  selected: string[]
): { scenes: T[]; removed: number; blocked: boolean } {
  if (scenes.length <= 1) return { scenes, removed: 0, blocked: true };
  const targets = new Set(selected);
  const kept = scenes.filter((scene) => !targets.has(scene.id));
  if (kept.length === 0) return { scenes, removed: 0, blocked: true };
  return { scenes: kept, removed: scenes.length - kept.length, blocked: false };
}

/** Przesuwa zaznaczone sceny o jedno miejsce (w górę/dół) zachowując ich kolejność. */
export function moveSelected<T extends { id: string }>(
  scenes: T[],
  selected: string[],
  dir: -1 | 1
): T[] {
  const targets = new Set(selected);
  if (targets.size === 0) return scenes;
  const next = [...scenes];
  if (dir === -1) {
    for (let i = 1; i < next.length; i += 1) {
      if (targets.has(next[i].id) && !targets.has(next[i - 1].id)) {
        [next[i - 1], next[i]] = [next[i], next[i - 1]];
      }
    }
  } else {
    for (let i = next.length - 2; i >= 0; i -= 1) {
      if (targets.has(next[i].id) && !targets.has(next[i + 1].id)) {
        [next[i + 1], next[i]] = [next[i], next[i + 1]];
      }
    }
  }
  return next;
}

export interface SelectionStats {
  count: number;
  durationSec: number;
  recorded: number;
  locked: number;
}

/** Podsumowanie do paska akcji: ile scen, ile sekund, ile nagranych. */
export function selectionStats(
  scenes: Array<Pick<Scene, 'id' | 'durationSec' | 'audioDurationSec' | 'pauseAfterSec' | 'audioId' | 'locked'>>,
  selected: string[]
): SelectionStats {
  const targets = new Set(selected);
  let durationSec = 0;
  let recorded = 0;
  let locked = 0;
  let count = 0;
  for (const scene of scenes) {
    if (!targets.has(scene.id)) continue;
    count += 1;
    durationSec += (scene.audioDurationSec || scene.durationSec) + scene.pauseAfterSec;
    if (scene.audioId) recorded += 1;
    if (scene.locked) locked += 1;
  }
  return { count, durationSec: Math.round(durationSec * 10) / 10, recorded, locked };
}

/** Opis paska: „3 sceny · 12,4 s · 2 z głosem”. */
export function describeSelection(stats: SelectionStats): string {
  if (stats.count === 0) return 'Nic nie zaznaczono';
  const scenes = stats.count === 1 ? '1 scena' : stats.count < 5 ? `${stats.count} sceny` : `${stats.count} scen`;
  const parts = [scenes, `${stats.durationSec.toLocaleString('pl-PL')} s`];
  if (stats.recorded) parts.push(`${stats.recorded} z głosem`);
  if (stats.locked) parts.push(`${stats.locked} zamknięte`);
  return parts.join(' · ');
}
