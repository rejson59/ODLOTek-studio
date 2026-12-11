import type { Episode } from '../types/studio';

/**
 * Kalendarz publikacji (#20).
 *
 * Plan wypuszczania odcinków: kiedy, o której i na jakich platformach.
 * Trzymany lokalnie (`odlotek.publishCalendar.v1`), bez zmian w formacie odcinka —
 * kalendarz czyta z odcinka tylko tytuł, więc podgląd i eksport są nietknięte.
 */

export type PublishPlatform = 'youtube' | 'shorts' | 'tiktok' | 'reels';

export const PUBLISH_PLATFORMS: Array<{ id: PublishPlatform; label: string; color: string }> = [
  { id: 'youtube', label: 'YouTube', color: '#ff4444' },
  { id: 'shorts', label: 'Shorts', color: '#ff6b6b' },
  { id: 'tiktok', label: 'TikTok', color: '#00d8ff' },
  { id: 'reels', label: 'Reels', color: '#a855f7' },
];

export interface PublishSlot {
  id: string;
  episodeId: string;
  /** Tytuł w chwili planowania — odcinek może później zmienić nazwę. */
  title: string;
  /** `YYYY-MM-DD` (czas lokalny twórcy). */
  date: string;
  /** `HH:MM` 24h. */
  time: string;
  platforms: PublishPlatform[];
  note?: string;
  /** Wypuszczone — zostaje w kalendarzu jako historia. */
  done?: boolean;
  createdAt: number;
}

export const PUBLISH_CALENDAR_KEY = 'odlotek.publishCalendar.v1';
export const MAX_SLOTS = 400;
export const DEFAULT_PUBLISH_TIME = '18:00';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const parsed = new Date(`${date}T12:00:00`);
  return Number.isFinite(parsed.getTime()) && toDateString(parsed) === date;
}

export function isValidTime(time: string): boolean {
  return TIME_RE.test(time);
}

export function toDateString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Czas slotu jako timestamp (czas lokalny). Niepoprawna data → null. */
export function slotTimestamp(slot: Pick<PublishSlot, 'date' | 'time'>): number | null {
  if (!isValidDate(slot.date)) return null;
  const time = isValidTime(slot.time) ? slot.time : DEFAULT_PUBLISH_TIME;
  const ts = new Date(`${slot.date}T${time}:00`).getTime();
  return Number.isFinite(ts) ? ts : null;
}

function cleanPlatforms(list: unknown): PublishPlatform[] {
  if (!Array.isArray(list)) return [];
  const allowed = new Set(PUBLISH_PLATFORMS.map((p) => p.id));
  return Array.from(new Set(list.filter((p): p is PublishPlatform => allowed.has(p as PublishPlatform))));
}

export interface CreateSlotInput {
  episodeId: string;
  title?: string;
  date: string;
  time?: string;
  platforms?: PublishPlatform[];
  note?: string;
}

/** Nowy slot. Zła data → null (nie zaśmiecamy kalendarza). */
export function createSlot(input: CreateSlotInput, now = Date.now()): PublishSlot | null {
  if (!input.episodeId || !isValidDate(input.date)) return null;
  return {
    id: `slot-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    episodeId: input.episodeId,
    title: (input.title ?? '').trim().slice(0, 120) || 'Bez tytułu',
    date: input.date,
    time: isValidTime(input.time ?? '') ? String(input.time) : DEFAULT_PUBLISH_TIME,
    platforms: cleanPlatforms(input.platforms?.length ? input.platforms : ['shorts']),
    note: input.note?.trim().slice(0, 300) || undefined,
    done: false,
    createdAt: now,
  };
}

export function upsertSlot(list: PublishSlot[], slot: PublishSlot): PublishSlot[] {
  const rest = list.filter((s) => s.id !== slot.id);
  return [...rest, slot]
    .sort((a, b) => (slotTimestamp(a) ?? 0) - (slotTimestamp(b) ?? 0))
    .slice(0, MAX_SLOTS);
}

export function removeSlot(list: PublishSlot[], id: string): PublishSlot[] {
  return list.filter((s) => s.id !== id);
}

export function toggleSlotDone(list: PublishSlot[], id: string): PublishSlot[] {
  return list.map((s) => (s.id === id ? { ...s, done: !s.done } : s));
}

/** Przesuwa slot o `days` dni (zachowuje godzinę). */
export function shiftSlot(list: PublishSlot[], id: string, days: number): PublishSlot[] {
  return list.map((s) => {
    if (s.id !== id) return s;
    const ts = slotTimestamp(s);
    if (ts === null) return s;
    const d = new Date(ts);
    d.setDate(d.getDate() + days);
    return { ...s, date: toDateString(d) };
  });
}

/** Sloty dnia, posortowane po godzinie. */
export function slotsForDay(list: PublishSlot[], date: string): PublishSlot[] {
  return list
    .filter((s) => s.date === date)
    .sort((a, b) => a.time.localeCompare(b.time));
}

export function groupByDay(list: PublishSlot[]): Array<{ date: string; slots: PublishSlot[] }> {
  const map = new Map<string, PublishSlot[]>();
  for (const slot of list) {
    const bucket = map.get(slot.date);
    if (bucket) bucket.push(slot);
    else map.set(slot.date, [slot]);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, slots]) => ({
      date,
      slots: [...slots].sort((a, b) => a.time.localeCompare(b.time)),
    }));
}

/** Wszystko od teraz w przód (nie wypuszczone), najbliższe pierwsze. */
export function upcomingSlots(list: PublishSlot[], now = Date.now(), limit = 50): PublishSlot[] {
  return list
    .filter((s) => !s.done)
    .map((s) => ({ slot: s, ts: slotTimestamp(s) ?? Number.POSITIVE_INFINITY }))
    .filter((entry) => entry.ts >= now)
    .sort((a, b) => a.ts - b.ts)
    .slice(0, limit)
    .map((entry) => entry.slot);
}

/** Zaległe: zaplanowane na przeszłość, ale nieoznaczone jako wypuszczone. */
export function overdueSlots(list: PublishSlot[], now = Date.now()): PublishSlot[] {
  return list
    .filter((s) => !s.done)
    .filter((s) => {
      const ts = slotTimestamp(s);
      return ts !== null && ts < now;
    })
    .sort((a, b) => (slotTimestamp(a) ?? 0) - (slotTimestamp(b) ?? 0));
}

/** Odcinki bez żadnego slotu — do podpowiedzi „zaplanuj”. */
export function unscheduledEpisodes(list: PublishSlot[], episodes: Array<Pick<Episode, 'id'>>): string[] {
  const planned = new Set(list.map((s) => s.episodeId));
  return episodes.filter((ep) => !planned.has(ep.id)).map((ep) => ep.id);
}

/**
 * Wolny dzień na publikację: pierwszy dzień od `fromDate` (włącznie) bez slotu,
 * max `horizonDays` do przodu. Wszystko zajęte → null.
 */
export function nextFreeDay(
  list: PublishSlot[],
  fromDate: string,
  horizonDays = 30
): string | null {
  const start = new Date(`${isValidDate(fromDate) ? fromDate : toDateString(new Date())}T12:00:00`);
  if (!Number.isFinite(start.getTime())) return null;
  const taken = new Set(list.map((s) => s.date));
  for (let i = 0; i < horizonDays; i += 1) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const key = toDateString(d);
    if (!taken.has(key)) return key;
  }
  return null;
}

/** Ile slotów wypada w danym dniu i ile z nich jest już wypuszczone. */
export function dayStats(list: PublishSlot[], date: string): { total: number; done: number } {
  const day = slotsForDay(list, date);
  return { total: day.length, done: day.filter((s) => s.done).length };
}

export function platformLabels(slot: Pick<PublishSlot, 'platforms'>): string {
  return slot.platforms
    .map((id) => PUBLISH_PLATFORMS.find((p) => p.id === id)?.label.toUpperCase() ?? id)
    .join(' · ');
}

/** `2026-12-18` + `18:00` → `18.12, 18:00` (pl-PL, bez zależności od locale systemu). */
export function formatSlotWhen(slot: Pick<PublishSlot, 'date' | 'time'>): string {
  const match = DATE_RE.exec(slot.date);
  if (!match) return `${slot.date} ${slot.time}`;
  const [, , month, day] = match;
  return `${day}.${month}, ${slot.time}`;
}

/** Krótki opis do listy: `pt 18.12, 18:00 · SHORTS`. */
export function formatSlotLine(slot: PublishSlot): string {
  const ts = slotTimestamp(slot);
  const weekday = ts === null
    ? ''
    : ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][new Date(ts).getDay()] + ' ';
  return `${weekday}${formatSlotWhen(slot)} · ${platformLabels(slot)}`;
}

function sanitize(raw: unknown): PublishSlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<PublishSlot>;
  if (!item.id || !item.episodeId) return null;
  if (typeof item.date !== 'string' || !isValidDate(item.date)) return null;
  return {
    id: String(item.id),
    episodeId: String(item.episodeId),
    title: String(item.title ?? 'Bez tytułu').slice(0, 120),
    date: item.date,
    time: isValidTime(String(item.time ?? '')) ? String(item.time) : DEFAULT_PUBLISH_TIME,
    platforms: cleanPlatforms(item.platforms),
    note: item.note ? String(item.note).slice(0, 300) : undefined,
    done: Boolean(item.done),
    createdAt: Number(item.createdAt) || Date.now(),
  };
}

export function loadSlots(): PublishSlot[] {
  try {
    const raw = localStorage.getItem(PUBLISH_CALENDAR_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitize)
      .filter((s): s is PublishSlot => Boolean(s))
      .slice(0, MAX_SLOTS);
  } catch {
    return [];
  }
}

export function persistSlots(list: PublishSlot[]): void {
  try {
    localStorage.setItem(PUBLISH_CALENDAR_KEY, JSON.stringify(list.slice(0, MAX_SLOTS)));
  } catch {
    /* brak miejsca — kalendarz zostaje w pamięci sesji */
  }
}
