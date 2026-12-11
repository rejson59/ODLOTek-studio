import type { Episode } from '../types/studio';

/**
 * Kolejka eksportów (#24).
 *
 * Renderowanie odcinka trwa, więc plan „co jeszcze wyeksportować” trzymamy
 * osobno od samego studia: kolejka to lista zadań (odcinek + format + proporcje),
 * z której studio bierze następne zadanie. Stan zadań jest lokalny
 * (`odlotek.exportQueue.v1`) — nie zmienia odcinka, więc podgląd i eksport
 * zachowują się dokładnie tak samo.
 */

export type ExportFormat = 'mp4' | 'wav' | 'srt';
export type ExportJobStatus = 'queued' | 'running' | 'done' | 'error';

export interface ExportJob {
  id: string;
  episodeId: string;
  /** Tytuł w chwili dodania — odcinek może się potem zmienić. */
  title: string;
  format: ExportFormat;
  aspect: string;
  status: ExportJobStatus;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export const EXPORT_QUEUE_KEY = 'odlotek.exportQueue.v1';
export const MAX_JOBS = 60;

export const EXPORT_FORMATS: Array<{ id: ExportFormat; label: string }> = [
  { id: 'mp4', label: 'MP4' },
  { id: 'wav', label: 'WAV (głos)' },
  { id: 'srt', label: 'SRT (napisy)' },
];

export const EXPORT_STATUSES: Array<{ id: ExportJobStatus; label: string }> = [
  { id: 'queued', label: 'W kolejce' },
  { id: 'running', label: 'Eksportuje' },
  { id: 'done', label: 'Gotowe' },
  { id: 'error', label: 'Błąd' },
];

export interface CreateJobInput {
  episodeId: string;
  title?: string;
  format?: ExportFormat;
  aspect?: string;
  note?: string;
}

export function createJob(input: CreateJobInput, now = Date.now()): ExportJob | null {
  if (!input.episodeId) return null;
  const format: ExportFormat = input.format ?? 'mp4';
  return {
    id: `job-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    episodeId: input.episodeId,
    title: (input.title ?? '').trim().slice(0, 120) || 'Bez tytułu',
    format,
    aspect: input.aspect === '16:9' ? '16:9' : input.aspect === '9:16' ? '9:16' : 'auto',
    status: 'queued',
    note: input.note?.trim().slice(0, 200) || undefined,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Dodaje zadanie na koniec. Ten sam odcinek + format nie wchodzi dwa razy,
 * jeśli poprzednie zadanie czeka w kolejce (oznaczone „gotowe” może wrócić).
 */
export function addJob(list: ExportJob[], job: ExportJob): ExportJob[] {
  const duplicate = list.some(
    (item) => item.episodeId === job.episodeId && item.format === job.format && item.status !== 'done'
  );
  if (duplicate) return list;
  return [...list, job].slice(0, MAX_JOBS);
}

export function removeJob(list: ExportJob[], id: string): ExportJob[] {
  return list.filter((job) => job.id !== id);
}

export function setJobStatus(
  list: ExportJob[],
  id: string,
  status: ExportJobStatus,
  now = Date.now()
): ExportJob[] {
  return list.map((job) => (job.id === id ? { ...job, status, updatedAt: now } : job));
}

/** Następne zadanie do zrobienia (kolejność dodania). */
export function nextJob(list: ExportJob[]): ExportJob | null {
  return list.find((job) => job.status === 'queued' || job.status === 'error') ?? null;
}

/** Przesuwa zadanie o jedno miejsce w kolejce (kolejność renderowania). */
export function moveJob(list: ExportJob[], id: string, dir: -1 | 1): ExportJob[] {
  const index = list.findIndex((job) => job.id === id);
  if (index < 0) return list;
  const target = index + dir;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export interface QueueStats {
  queued: number;
  running: number;
  done: number;
  error: number;
  total: number;
  /** Ile zadań zostało (kolejka + błędy do ponowienia). */
  remaining: number;
}

export function queueStats(list: ExportJob[]): QueueStats {
  const stats = { queued: 0, running: 0, done: 0, error: 0, total: list.length, remaining: 0 };
  for (const job of list) {
    if (job.status === 'queued') stats.queued += 1;
    else if (job.status === 'running') stats.running += 1;
    else if (job.status === 'done') stats.done += 1;
    else stats.error += 1;
  }
  stats.remaining = stats.queued + stats.running + stats.error;
  return stats;
}

/** Kolejka przepisana na listę „odcinek → formaty”, żeby UI nie dublowało wierszy. */
export function groupByEpisode(list: ExportJob[]): Array<{ episodeId: string; title: string; jobs: ExportJob[] }> {
  const map = new Map<string, { episodeId: string; title: string; jobs: ExportJob[] }>();
  for (const job of list) {
    const entry = map.get(job.episodeId);
    if (entry) entry.jobs.push(job);
    else map.set(job.episodeId, { episodeId: job.episodeId, title: job.title, jobs: [job] });
  }
  return [...map.values()];
}

/** Zadania dla odcinków, których już nie ma — do sprzątania kolejki. */
export function orphanJobs(list: ExportJob[], episodes: Array<Pick<Episode, 'id'>>): ExportJob[] {
  const known = new Set(episodes.map((ep) => ep.id));
  return list.filter((job) => !known.has(job.episodeId));
}

export function formatJobLabel(job: Pick<ExportJob, 'format' | 'aspect'>): string {
  const format = EXPORT_FORMATS.find((f) => f.id === job.format)?.label ?? job.format;
  return job.aspect === 'auto' ? format : `${format} · ${job.aspect}`;
}

function sanitize(raw: unknown): ExportJob | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<ExportJob>;
  if (!item.id || !item.episodeId) return null;
  const format = EXPORT_FORMATS.some((f) => f.id === item.format) ? (item.format as ExportFormat) : 'mp4';
  const status = EXPORT_STATUSES.some((s) => s.id === item.status)
    ? (item.status as ExportJobStatus)
    : 'queued';
  return {
    id: String(item.id),
    episodeId: String(item.episodeId),
    title: String(item.title ?? 'Bez tytułu').slice(0, 120),
    format,
    aspect: item.aspect === '16:9' || item.aspect === '9:16' ? item.aspect : 'auto',
    status,
    note: item.note ? String(item.note).slice(0, 200) : undefined,
    createdAt: Number(item.createdAt) || Date.now(),
    updatedAt: Number(item.updatedAt) || Number(item.createdAt) || Date.now(),
  };
}

export function loadQueue(): ExportJob[] {
  try {
    const raw = localStorage.getItem(EXPORT_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitize)
      .filter((job): job is ExportJob => Boolean(job))
      .slice(0, MAX_JOBS);
  } catch {
    return [];
  }
}

export function persistQueue(list: ExportJob[]): void {
  try {
    localStorage.setItem(EXPORT_QUEUE_KEY, JSON.stringify(list.slice(0, MAX_JOBS)));
  } catch {
    /* brak miejsca — kolejka zostaje w pamięci sesji */
  }
}
