import type { Episode, Scene } from '../types/studio';

/**
 * Jedno źródło prawdy o tym, ile trwa wypowiedź w scenie.
 *
 * Problem, który to naprawia: `scene.durationSec` jest wyliczane z TEKSTU
 * (≈2,65 słowa na sekundę). Gdy twórca nagrywa własny głos, realna długość
 * nagrania prawie nigdy nie równa się temu szacunkowi — raz jest krótsza,
 * raz dłuższa. Wszystko, co liczyło sobie czas z `durationSec` (os czasu,
 * propozycje Shortów, beaty w renderze), rozjeżdżało się wtedy z głosem:
 * napisy przyspieszały, cięcie wypadało w środku słowa.
 *
 * Dlatego:
 *  - `computeSpeakSeconds` — czas mówienia użyty przez renderer i odtwarzacz
 *    (przycięcia + tempo + krótki ogon na pogłos),
 *  - `computeRecordedSpeechSeconds` — czas samego głosu bez ogona; tyle ma
 *    trwać ujęcie w osi czasu,
 *  - `fitSceneDurationsToRecordings` — porządkuje `durationSec` we wszystkich
 *    scenach, które mają nagranie. Jest idempotentne: po pierwszym przebiegu
 *    nic już nie zmienia.
 */

/** Ogon po ostatnim słowie, żeby pogłos/echo nie zostały ucięte. */
function reverbTailSeconds(scene: Scene): number {
  const fx = scene.voiceEffects;
  return (fx?.reverbAmount ?? 0) > 0.02 || (fx?.echoAmount ?? 0) > 0.02 ? 0.65 : 0.05;
}

/** Przycięty przedział nagrania w sekundach albo `null`, gdy audio nie ma metadanych. */
export function recordedTrimmedSeconds(scene: Scene): number | null {
  const raw = scene.audioDurationSec;
  if (!scene.audioId || typeof raw !== 'number' || !(raw > 0)) return null;
  const start = Math.max(0, Math.min(raw - 0.1, scene.audioTrimStart ?? 0));
  const end =
    scene.audioTrimEnd && scene.audioTrimEnd > start ? Math.min(raw, scene.audioTrimEnd) : raw;
  return Math.max(0.2, end - start);
}

/** Szybkość odtwarzania głosu (ta sama korekta, której używa odtwarzacz). */
export function voiceSpeed(scene: Scene): number {
  return Math.max(0.65, Math.min(1.6, scene.voiceEffects?.speed || 1));
}

/** Czas mówienia: to, ile naprawdę zajmuje wypowiedź po przycięciu i zmianie tempa. */
export function computeSpeakSeconds(scene: Scene): number {
  const trimmed = recordedTrimmedSeconds(scene);
  if (trimmed !== null) {
    return Math.max(0.35, trimmed / voiceSpeed(scene) + reverbTailSeconds(scene));
  }
  return Math.max(0.6, scene.durationSec);
}

/** Czas samego głosu (bez ogona) — tyle powinno trwać ujęcie w osi czasu. */
export function computeRecordedSpeechSeconds(scene: Scene): number | null {
  const trimmed = recordedTrimmedSeconds(scene);
  if (trimmed === null) return null;
  return Math.max(0.35, Number((trimmed / voiceSpeed(scene)).toFixed(2)));
}

/**
 * Ustawia `durationSec` scen na realny czas nagrania.
 * Sceny bez nagrania zostają nietknięte — tam szacunek z tekstu jest jedyną informacją.
 */
export function fitSceneDurationsToRecordings(episodes: Episode[]): {
  episodes: Episode[];
  changed: boolean;
} {
  let changed = false;
  const next = episodes.map((episode) => {
    let episodeChanged = false;
    const scenes = episode.scenes.map((scene) => {
      const measured = computeRecordedSpeechSeconds(scene);
      if (measured === null) return scene;
      if (Math.abs(measured - scene.durationSec) < 0.05) return scene;
      episodeChanged = true;
      return { ...scene, durationSec: measured };
    });
    if (!episodeChanged) return episode;
    changed = true;
    return { ...episode, scenes };
  });
  return { episodes: changed ? next : episodes, changed };
}
