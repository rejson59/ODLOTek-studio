import { decodeBlobToAudioBuffer } from './audioEngine';
import { loadAudioBlob, removeAudioBlob, saveAudioBlob } from './audioStore';
import { musicBedId, MUSIC_MAX_BYTES, MUSIC_BED_PREFIX, validateMusicFile, formatMusicSize } from './musicBedHelpers';
import type { MusicFileLike } from './musicBedHelpers';

export { musicBedId, MUSIC_MAX_BYTES, MUSIC_BED_PREFIX, validateMusicFile, formatMusicSize };
export type { MusicFileLike };

/**
 * Podkład muzyczny odcinka (#11).
 *
 * Muzyka leży w IndexedDB jako blob pod kluczem `bgm-<episodeId>`, więc odcinek
 * pamięta ją po odświeżeniu, a eksport dokłada ją do ścieżki głosu z duckingiem.
 * Domyślnie wyłączone (`bgmId: 'none'`) — miks jest głosowy, dopóki nie wgrasz pliku.
 */

export async function saveMusicBed(episodeId: string, blob: Blob): Promise<boolean> {
  try {
    await saveAudioBlob(musicBedId(episodeId), blob);
    return true;
  } catch {
    return false;
  }
}

export async function loadMusicBed(episodeId: string): Promise<Blob | null> {
  try {
    return (await loadAudioBlob(musicBedId(episodeId))) ?? null;
  } catch {
    return null;
  }
}

export async function removeMusicBed(episodeId: string): Promise<void> {
  try {
    await removeAudioBlob(musicBedId(episodeId));
  } catch {
    /* brak wpisu — nic się nie dzieje */
  }
}

export interface MusicMixInput {
  buffer: AudioBuffer;
  volume: number;
  ducking: boolean;
}

/**
 * Wczytuje podkład odcinka do miksu. Brak pliku albo wyłączona muzyka → undefined,
 * czyli eksport idzie czysto głosowo, dokładnie jak dotąd.
 */
export async function loadMusicBedForMix(episode: {
  id: string;
  bgmId?: string;
  bgmVolume?: number;
  bgmDucking?: boolean;
}): Promise<MusicMixInput | undefined> {
  if (!episode.bgmId || episode.bgmId === 'none') return undefined;
  const blob = await loadMusicBed(episode.id);
  if (!blob) return undefined;
  try {
    const buffer = await decodeBlobToAudioBuffer(blob);
    return {
      buffer,
      volume: Math.max(0, Math.min(1.5, episode.bgmVolume ?? 0.6)),
      ducking: Boolean(episode.bgmDucking),
    };
  } catch {
    return undefined;
  }
}
