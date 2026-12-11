import type { PublishPlatform, PublishSlot } from './publishCalendar';

/**
 * Biblioteka publikacji (#26).
 *
 * Kalendarz mówi, co ma wyjść; biblioteka mówi, co już wyszło i gdzie to leży.
 * Trzymamy link, platformy i (opcjonalnie) liczby, więc po miesiącu nie trzeba
 * szukać w historii przeglądarki, gdzie był ten odcinek o menelu.
 */

export interface LibraryItem {
  id: string;
  episodeId: string;
  title: string;
  /** Główny link (YouTube / TikTok / Reels). */
  url?: string;
  platforms: PublishPlatform[];
  /** `YYYY-MM-DD` — dzień publikacji. */
  publishedAt: string;
  views?: number;
  likes?: number;
  note?: string;
  createdAt: number;
}

export const PUBLISH_LIBRARY_KEY = 'odlotek.publishLibrary.v1';
export const MAX_LIBRARY_ITEMS = 300;

export interface CreateLibraryItemInput {
  episodeId: string;
  title?: string;
  url?: string;
  platforms?: PublishPlatform[];
  publishedAt: string;
  views?: number;
  likes?: number;
  note?: string;
}

function cleanUrl(raw: string | undefined): string | undefined {
  const value = (raw ?? '').trim();
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function cleanNumber(value: unknown): number | undefined {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.floor(num);
}

/** Nowy wpis biblioteki. Brak odcinka albo daty → null. */
export function createLibraryItem(input: CreateLibraryItemInput, now = Date.now()): LibraryItem | null {
  if (!input.episodeId) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.publishedAt ?? '')) return null;
  return {
    id: `lib-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    episodeId: input.episodeId,
    title: (input.title ?? '').trim().slice(0, 160) || 'Bez tytułu',
    url: cleanUrl(input.url),
    platforms: Array.from(new Set(input.platforms ?? [])),
    publishedAt: input.publishedAt,
    views: cleanNumber(input.views),
    likes: cleanNumber(input.likes),
    note: input.note?.trim().slice(0, 240) || undefined,
    createdAt: now,
  };
}

/** Dodaje wpis; ten sam odcinek + data + link nie dubluje się. */
export function addLibraryItem(list: LibraryItem[], item: LibraryItem): LibraryItem[] {
  const duplicate = list.some(
    (entry) =>
      entry.episodeId === item.episodeId &&
      entry.publishedAt === item.publishedAt &&
      (entry.url ?? '') === (item.url ?? '')
  );
  if (duplicate) return list;
  return [item, ...list]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.createdAt - a.createdAt)
    .slice(0, MAX_LIBRARY_ITEMS);
}

export function updateLibraryItem(list: LibraryItem[], id: string, patch: Partial<LibraryItem>): LibraryItem[] {
  return list.map((item) =>
    item.id === id
      ? {
          ...item,
          ...patch,
          url: patch.url !== undefined ? cleanUrl(patch.url) : item.url,
          views: patch.views !== undefined ? cleanNumber(patch.views) : item.views,
          likes: patch.likes !== undefined ? cleanNumber(patch.likes) : item.likes,
        }
      : item
  );
}

export function removeLibraryItem(list: LibraryItem[], id: string): LibraryItem[] {
  return list.filter((item) => item.id !== id);
}

export function filterLibrary(
  list: LibraryItem[],
  filters: { query?: string; platform?: PublishPlatform | 'all'; year?: string | 'all' } = {}
): LibraryItem[] {
  const query = (filters.query ?? '').trim().toLocaleLowerCase('pl-PL');
  return list.filter((item) => {
    if (filters.platform && filters.platform !== 'all' && !item.platforms.includes(filters.platform)) return false;
    if (filters.year && filters.year !== 'all' && !item.publishedAt.startsWith(filters.year)) return false;
    if (!query) return true;
    return `${item.title} ${item.note ?? ''}`.toLocaleLowerCase('pl-PL').includes(query);
  });
}

export interface LibraryStats {
  count: number;
  views: number;
  likes: number;
  /** Średnia liczba wyświetleń na publikację (0 gdy brak danych). */
  averageViews: number;
  years: string[];
}

export function libraryStats(list: LibraryItem[]): LibraryStats {
  const views = list.reduce((sum, item) => sum + (item.views ?? 0), 0);
  const likes = list.reduce((sum, item) => sum + (item.likes ?? 0), 0);
  const withViews = list.filter((item) => typeof item.views === 'number' && item.views > 0).length;
  const years = Array.from(new Set(list.map((item) => item.publishedAt.slice(0, 4))))
    .sort()
    .reverse();
  return {
    count: list.length,
    views,
    likes,
    averageViews: withViews > 0 ? Math.round(views / withViews) : 0,
    years,
  };
}

/** Wpis biblioteki z gotowego slota kalendarza — „to już wyszło". */
export function itemFromSlot(slot: PublishSlot, url: string | undefined, now = Date.now()): LibraryItem | null {
  return createLibraryItem(
    {
      episodeId: slot.episodeId,
      title: slot.title,
      url,
      platforms: slot.platforms,
      publishedAt: slot.date,
      note: slot.note,
    },
    now
  );
}

/** Czy odcinek już jest w bibliotece (do odznaczenia w kalendarzu). */
export function isEpisodePublished(list: LibraryItem[], episodeId: string): boolean {
  return list.some((item) => item.episodeId === episodeId);
}

export function formatLibraryLine(item: LibraryItem): string {
  const parts = [item.publishedAt];
  if (item.platforms.length) parts.push(item.platforms.join(' · ').toUpperCase());
  if (typeof item.views === 'number') parts.push(`${item.views.toLocaleString('pl-PL')} wyśw.`);
  if (typeof item.likes === 'number') parts.push(`${item.likes.toLocaleString('pl-PL')} polub.`);
  return parts.join(' · ');
}

function sanitize(raw: unknown): LibraryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<LibraryItem>;
  if (!item.id || !item.episodeId) return null;
  if (typeof item.publishedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.publishedAt)) return null;
  return {
    id: String(item.id),
    episodeId: String(item.episodeId),
    title: String(item.title ?? 'Bez tytułu').slice(0, 160),
    url: cleanUrl(item.url),
    platforms: Array.isArray(item.platforms) ? (item.platforms.slice(0, 4) as PublishPlatform[]) : [],
    publishedAt: item.publishedAt,
    views: cleanNumber(item.views),
    likes: cleanNumber(item.likes),
    note: item.note ? String(item.note).slice(0, 240) : undefined,
    createdAt: Number(item.createdAt) || Date.now(),
  };
}

export function loadLibrary(): LibraryItem[] {
  try {
    const raw = localStorage.getItem(PUBLISH_LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitize)
      .filter((item): item is LibraryItem => Boolean(item))
      .slice(0, MAX_LIBRARY_ITEMS);
  } catch {
    return [];
  }
}

export function persistLibrary(list: LibraryItem[]): void {
  try {
    localStorage.setItem(PUBLISH_LIBRARY_KEY, JSON.stringify(list.slice(0, MAX_LIBRARY_ITEMS)));
  } catch {
    /* brak miejsca — biblioteka zostaje w pamięci sesji */
  }
}
