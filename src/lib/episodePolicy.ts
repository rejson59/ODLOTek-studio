import type { Episode } from '../types/studio';

/**
 * Retired sample projects must never come back through a stale browser cache,
 * a cloud refresh, or an older backup. This is intentionally ID-only: every
 * creator-owned episode (and every recording attached to one) remains intact.
 */
export const RETIRED_DEMO_EPISODE_IDS = new Set(['ep-pilot-mic', 'ep-pilot-zabka']);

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
