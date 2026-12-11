import type { Episode } from '../types/studio';

/**
 * Dziennik produkcji — checklista per odcinek.
 *
 * Po co: przy kilku odcinkach w robocie łatwo zgubić, co jest już zrobione
 * („nagrałem, ale nie ustawiłem miniaturki”). Checklista trzyma to lokalnie,
 * a lista odcinków pokazuje postęp bez wchodzenia do studia.
 */

export const JOURNAL_STEPS = [
  { id: 'script', label: 'Tekst', hint: 'Scenariusz gotowy' },
  { id: 'voice', label: 'Głos', hint: 'Wszystkie sceny nagrane' },
  { id: 'staging', label: 'Ustawienie', hint: 'Postacie i kadry ustawione' },
  { id: 'thumbnail', label: 'Miniatura', hint: 'Miniatura zrobiona' },
  { id: 'description', label: 'Opis', hint: 'Opis, tagi, rozdziały' },
  { id: 'published', label: 'Publikacja', hint: 'Wyszło na kanał' },
] as const;

export type JournalStepId = (typeof JOURNAL_STEPS)[number]['id'];

export interface JournalEntry {
  done: Partial<Record<JournalStepId, boolean>>;
  updatedAt: number;
}

export type JournalState = Record<string, JournalEntry>;

export const JOURNAL_KEY = 'odlotek.productionJournal.v1';

const STEP_IDS: JournalStepId[] = JOURNAL_STEPS.map((s) => s.id);

export function loadJournal(): JournalState {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(JOURNAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: JournalState = {};
    for (const [episodeId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Partial<JournalEntry>;
      const done: Partial<Record<JournalStepId, boolean>> = {};
      for (const step of STEP_IDS) {
        if (entry.done?.[step]) done[step] = true;
      }
      out[episodeId] = { done, updatedAt: Number(entry.updatedAt) || 0 };
    }
    return out;
  } catch {
    return {};
  }
}

export function persistJournal(state: JournalState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(state));
  } catch {
    // Brak miejsca — zostaje w pamięci sesji.
  }
}

export function toggleJournalStep(state: JournalState, episodeId: string, step: JournalStepId): JournalState {
  const entry = state[episodeId] ?? { done: {}, updatedAt: 0 };
  const done = { ...entry.done };
  if (done[step]) delete done[step];
  else done[step] = true;
  return { ...state, [episodeId]: { done, updatedAt: Date.now() } };
}

export function setJournalSteps(state: JournalState, episodeId: string, steps: JournalStepId[]): JournalState {
  const done: Partial<Record<JournalStepId, boolean>> = {};
  for (const step of steps) if (STEP_IDS.includes(step)) done[step] = true;
  return { ...state, [episodeId]: { done, updatedAt: Date.now() } };
}

export function journalProgress(state: JournalState, episodeId: string): { done: number; total: number; pct: number } {
  const entry = state[episodeId];
  const done = entry ? STEP_IDS.filter((step) => entry.done[step]).length : 0;
  const total = STEP_IDS.length;
  return { done, total, pct: Math.round((done / total) * 100) };
}

/**
 * Co da się wywnioskować z samych danych odcinka.
 * Świadomie nie zgadujemy „ustawienia” ani „miniaturki” — to decyzje twórcy.
 */
export function autoDetectSteps(episode: Episode): JournalStepId[] {
  const steps: JournalStepId[] = [];
  const scenes = episode.scenes;
  if (scenes.length > 0 && scenes.every((s) => s.text.trim().length > 0)) steps.push('script');
  if (scenes.length > 0 && scenes.every((s) => Boolean(s.audioId))) steps.push('voice');
  if (episode.description.trim().length > 40) steps.push('description');
  if (episode.published) steps.push('published');
  return steps;
}

/** Odcinki, którym brakuje najwięcej — do podpowiedzi na górze listy. */
export function mostIncompleteEpisodeIds(state: JournalState, episodes: Episode[], limit = 3): string[] {
  return [...episodes]
    .filter((ep) => !ep.published)
    .map((ep) => ({ id: ep.id, pct: journalProgress(state, ep.id).pct }))
    .sort((a, b) => a.pct - b.pct)
    .slice(0, limit)
    .map((item) => item.id);
}
