import { loadStagingPresets, persistStagingPresets, type StagingPreset } from './stagingPresets';
import { loadVoicePresets, persistVoicePresets, type VoiceSoundPreset } from './voicePresetBank';
import { loadSeriesTemplates, persistSeriesTemplates, type SeriesTemplate } from './seriesTemplates';

/**
 * Presety w chmurze (#28).
 *
 * Lokalnie presety żyją w `localStorage`, więc giną po zmianie komputera.
 * Tu wysyłamy je do Supabase pod jednym kluczem (`odlotek_presets.id = 'main'`),
 * a przy pobieraniu **scalamy po `id`** — nie nadpisujemy pracy z drugiego
 * urządzenia, tylko dokładamy brakujące.
 */

export interface CloudPresetBundle {
  staging: StagingPreset[];
  voice: VoiceSoundPreset[];
  series: SeriesTemplate[];
}

export interface CloudPresetState extends Partial<CloudPresetBundle> {
  updatedAt?: string | null;
}

export const CLOUD_PRESETS_ENDPOINT = '/api/presets';

/**
 * Aplikacja desktopowa serwuje UI lokalnie, a `/api/*` proxuje do produkcji —
 * więc gdy wdrożenie jest zaległe (404), komunikat ma powiedzieć wprost,
 * że to nie użytkownik zepsuł, tylko serwer jeszcze nie ma tej funkcji.
 */
const NOT_DEPLOYED_HINT =
  'Serwer nie zna jeszcze presetów w chmurze (wdrożenie jest zaległe). Presety działają lokalnie — spróbuj ponownie po aktualizacji serwera.';

/** Scala listy po `id`: lokalne mają pierwszeństwo, zdalne dokładamy na koniec. */
export function mergeById<T extends { id: string }>(local: T[], remote: T[]): T[] {
  const seen = new Set(local.map((item) => item.id));
  const merged = [...local];
  for (const item of remote) {
    if (!item || typeof item.id !== 'string' || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged;
}

/** Ile faktycznie doszło po scaleniu — do komunikatu „pobrano N presetów”. */
export function countAdded<T extends { id: string }>(local: T[], merged: T[]): number {
  return Math.max(0, merged.length - local.length);
}

export function collectLocalPresets(): CloudPresetBundle {
  return {
    staging: loadStagingPresets(),
    voice: loadVoicePresets(),
    series: loadSeriesTemplates(),
  };
}

/** Zapisuje scalone listy lokalnie (każda z własnym limitem). */
export function persistBundle(bundle: CloudPresetBundle): void {
  persistStagingPresets(bundle.staging);
  persistVoicePresets(bundle.voice);
  persistSeriesTemplates(bundle.series);
}

export interface CloudSyncSummary {
  staging: number;
  voice: number;
  series: number;
}

export function summarizeBundle(bundle: Partial<CloudPresetBundle>): CloudSyncSummary {
  return {
    staging: bundle.staging?.length ?? 0,
    voice: bundle.voice?.length ?? 0,
    series: bundle.series?.length ?? 0,
  };
}

export function describeBundle(summary: CloudSyncSummary): string {
  const total = summary.staging + summary.voice + summary.series;
  if (total === 0) return 'Brak presetów';
  const parts: string[] = [];
  if (summary.staging) parts.push(`${summary.staging} ustawień`);
  if (summary.voice) parts.push(`${summary.voice} brzmień`);
  if (summary.series) parts.push(`${summary.series} serii`);
  return parts.join(' · ');
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Pobiera presety z chmury. Brak sesji → czytelny błąd, nie cichy null. */
export async function fetchCloudPresets(): Promise<CloudPresetState> {
  const res = await fetch(CLOUD_PRESETS_ENDPOINT, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const json = await readJson(res);
  if (res.status === 401) throw new Error('Zaloguj się do studia, żeby pobrać presety z chmury.');
  if (res.status === 404) throw new Error(NOT_DEPLOYED_HINT);
  if (!res.ok) throw new Error(String(json.error ?? `Błąd ${res.status}`));
  return {
    updatedAt: typeof json.updatedAt === 'string' ? json.updatedAt : null,
    staging: Array.isArray(json.presets && (json.presets as any).staging) ? (json.presets as any).staging : [],
    voice: Array.isArray(json.presets && (json.presets as any).voice) ? (json.presets as any).voice : [],
    series: Array.isArray(json.presets && (json.presets as any).series) ? (json.presets as any).series : [],
  };
}

/** Wysyła presety do chmury (nadpisuje zdalny zestaw tym, co mamy lokalnie). */
export async function saveCloudPresets(bundle: CloudPresetBundle): Promise<CloudSyncSummary> {
  const res = await fetch(CLOUD_PRESETS_ENDPOINT, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ presets: bundle }),
  });
  const json = await readJson(res);
  if (res.status === 401) throw new Error('Zaloguj się do studia, żeby zapisać presety w chmurze.');
  if (res.status === 404) throw new Error(NOT_DEPLOYED_HINT);
  if (!res.ok) throw new Error(String(json.error ?? `Błąd ${res.status}`));
  const counts = (json.counts ?? {}) as Partial<CloudSyncSummary>;
  return {
    staging: Number(counts.staging) || 0,
    voice: Number(counts.voice) || 0,
    series: Number(counts.series) || 0,
  };
}

/** Pobiera zdalne presety, scala z lokalnymi i zapisuje — zwraca ile doszło. */
export async function pullAndMergeCloudPresets(): Promise<CloudSyncSummary & { updatedAt?: string | null }> {
  const remote = await fetchCloudPresets();
  const local = collectLocalPresets();
  const merged: CloudPresetBundle = {
    staging: mergeById(local.staging, remote.staging ?? []),
    voice: mergeById(local.voice, remote.voice ?? []),
    series: mergeById(local.series, remote.series ?? []),
  };
  persistBundle(merged);
  return { ...summarizeBundle(merged), updatedAt: remote.updatedAt ?? null };
}
