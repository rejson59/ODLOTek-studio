import type { Episode } from '../types/studio';

/**
 * The previously pinned creator submission was retired at the creator's direction.
 * Inbox submissions now stay editable/importable as their own current text instead
 * of silently recreating the deleted bus episode.
 */
export function hasProducedStoryEpisode(_storyId: string): boolean {
  return false;
}

export function getProducedStoryEpisode(_storyId: string): Episode | null {
  return null;
}
