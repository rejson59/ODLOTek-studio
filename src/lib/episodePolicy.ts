import type { Episode } from '../types/studio';

import { RETIRED_DEMO_EPISODE_IDS as RETIRED_IDS } from '../../api/_lib/retiredEpisodes.js';

/**
 * Wycofane projekty demo nie mogą wrócić przez stary cache przeglądarki,
 * odświeżenie z chmury ani starszy backup. Lista jest wyłącznie ID-kowa,
 * więc każdy odcinek właściciela (i każde nagranie) zostaje nietknięty.
 *
 * Źródło prawdy: `api/_lib/retiredEpisodes.js` — wspólne z backendem,
 * żeby lista nie mogła się już rozjechać. Nie dopisuj ID tutaj.
 */
export const RETIRED_DEMO_EPISODE_IDS = new Set<string>(RETIRED_IDS);

export function isRetiredDemoEpisodeId(id: string | null | undefined): boolean {
  return Boolean(id && RETIRED_DEMO_EPISODE_IDS.has(id));
}

export function removeRetiredDemoEpisodes(episodes: Episode[]): Episode[] {
  return episodes.filter((episode) => !isRetiredDemoEpisodeId(episode.id));
}

export function getSafeActiveEpisodeId(
  episodes: Episode[],
  requestedId: string | null | undefined
): string {
  if (requestedId && episodes.some((episode) => episode.id === requestedId)) {
    return requestedId;
  }
  return episodes[0]?.id ?? '';
}
