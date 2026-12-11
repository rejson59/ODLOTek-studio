/**
 * Czyste helpery podkładu muzycznego (#11) — bez IndexedDB i bez WebAudio,
 * żeby dały się przetestować w node. Logika wgrywania/odczytu siedzi w `musicBed.ts`.
 */

export const MUSIC_BED_PREFIX = 'bgm-';
export const MUSIC_MAX_BYTES = 20 * 1024 * 1024;

export function musicBedId(episodeId: string): string {
  return `${MUSIC_BED_PREFIX}${episodeId}`;
}

export interface MusicFileLike {
  type?: string;
  size?: number;
  name?: string;
}

/** Walidacja pliku przed zapisem — błędy po polsku, bo to widzi twórca. */
export function validateMusicFile(file: MusicFileLike | null | undefined): { ok: boolean; error?: string } {
  if (!file) return { ok: false, error: 'Nie wybrano pliku.' };
  const size = Number(file.size) || 0;
  if (size === 0) return { ok: false, error: 'Plik jest pusty.' };
  if (size > MUSIC_MAX_BYTES) return { ok: false, error: 'Plik jest za duży (limit 20 MB).' };
  const type = (file.type ?? '').toLowerCase();
  const name = (file.name ?? '').toLowerCase();
  const looksAudio = type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|opus|flac)$/.test(name);
  if (!looksAudio) return { ok: false, error: 'To nie wygląda na plik audio (mp3, wav, m4a…).' };
  return { ok: true };
}

export function formatMusicSize(bytes: number): string {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) return `${Math.round(value)} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} kB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}
