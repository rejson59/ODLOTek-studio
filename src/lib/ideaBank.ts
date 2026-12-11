/**
 * Bank pomysłów — luźne pomysły na odcinki, zanim staną się scenariuszem.
 *
 * Po co: pomysł wpadający w tramwaju ginął w notatkach odcinka albo w głowie.
 * Tutaj ma status i tagi, więc widać, co czeka na napisanie, a co już poszło.
 */

export type IdeaStatus = 'idea' | 'script' | 'recorded' | 'published';

export interface Idea {
  id: string;
  text: string;
  tags: string[];
  status: IdeaStatus;
  createdAt: number;
  updatedAt: number;
}

export const IDEA_STATUSES: Array<{ id: IdeaStatus; label: string; color: string }> = [
  { id: 'idea', label: 'Pomysł', color: 'text-slate-300' },
  { id: 'script', label: 'Napisane', color: 'text-[#00d8ff]' },
  { id: 'recorded', label: 'Nagrane', color: 'text-emerald-300' },
  { id: 'published', label: 'Wydane', color: 'text-[#ffe600]' },
];

export const IDEA_BANK_KEY = 'odlotek.ideaBank.v1';
export const MAX_IDEAS = 200;
export const MAX_IDEA_TEXT = 400;

const STATUS_IDS: IdeaStatus[] = IDEA_STATUSES.map((s) => s.id);

export function normalizeTags(input: string | string[]): string[] {
  const raw = Array.isArray(input) ? input : input.split(/[,;]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of raw) {
    const clean = tag.trim().toLowerCase().slice(0, 24);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

export function createIdea(text: string, tags: string | string[] = [], now = Date.now()): Idea | null {
  const clean = text.trim().slice(0, MAX_IDEA_TEXT);
  if (!clean) return null;
  return {
    id: `idea-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    text: clean,
    tags: normalizeTags(tags),
    status: 'idea',
    createdAt: now,
    updatedAt: now,
  };
}

export function addIdea(list: Idea[], idea: Idea): Idea[] {
  return [idea, ...list].slice(0, MAX_IDEAS);
}

export function updateIdea(list: Idea[], id: string, patch: Partial<Pick<Idea, 'text' | 'tags' | 'status'>>, now = Date.now()): Idea[] {
  return list.map((idea) => {
    if (idea.id !== id) return idea;
    const text = patch.text !== undefined ? patch.text.trim().slice(0, MAX_IDEA_TEXT) : idea.text;
    if (!text) return idea;
    return {
      ...idea,
      text,
      tags: patch.tags !== undefined ? normalizeTags(patch.tags) : idea.tags,
      status: patch.status && STATUS_IDS.includes(patch.status) ? patch.status : idea.status,
      updatedAt: now,
    };
  });
}

export function removeIdea(list: Idea[], id: string): Idea[] {
  return list.filter((idea) => idea.id !== id);
}

export function filterIdeas(list: Idea[], filter: { status?: IdeaStatus | 'all'; query?: string } = {}): Idea[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  return list.filter((idea) => {
    if (filter.status && filter.status !== 'all' && idea.status !== filter.status) return false;
    if (!query) return true;
    if (idea.text.toLowerCase().includes(query)) return true;
    return idea.tags.some((tag) => tag.includes(query));
  });
}

export function ideaCounts(list: Idea[]): Record<IdeaStatus, number> {
  const counts: Record<IdeaStatus, number> = { idea: 0, script: 0, recorded: 0, published: 0 };
  for (const idea of list) counts[idea.status] += 1;
  return counts;
}

export function loadIdeas(): Idea[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(IDEA_BANK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Idea => Boolean(item && typeof item.text === 'string' && item.text.trim()))
      .map((item) => ({
        id: String(item.id ?? `idea-${Math.random().toString(36).slice(2, 8)}`),
        text: String(item.text).slice(0, MAX_IDEA_TEXT),
        tags: normalizeTags(Array.isArray(item.tags) ? item.tags : []),
        status: STATUS_IDS.includes(item.status) ? item.status : 'idea',
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Date.now(),
      }))
      .slice(0, MAX_IDEAS);
  } catch {
    return [];
  }
}

export function persistIdeas(list: Idea[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(IDEA_BANK_KEY, JSON.stringify(list.slice(0, MAX_IDEAS)));
  } catch {
    // Brak miejsca — zostaje w pamięci sesji.
  }
}
