import type { Episode } from '../types/studio';

/** Only valid, one-level links are nested. Corrupt/cyclic/orphaned links stay visible as roots. */
export function getEpisodeProjects(episodes: Episode[]) {
  const byId = new Map(episodes.map(ep => [ep.id, ep]));
  const isChild = (ep: Episode) => {
    const parent = ep.parentEpisodeId && byId.get(ep.parentEpisodeId);
    return Boolean(parent && parent.id !== ep.id && !parent.parentEpisodeId);
  };
  return episodes.filter(ep => !isChild(ep)).map(episode => ({
    episode,
    cuts: episodes.filter(cut => isChild(cut) && cut.parentEpisodeId === episode.id),
  }));
}
