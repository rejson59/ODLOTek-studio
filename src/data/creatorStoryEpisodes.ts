import {
  createMmaZuliAutobusEpisode,
  createPajaczekLopataEpisode,
  MMA_ZULI_AUTOBUS_STORY_ID,
  PAJACZEK_LOPATA_STORY_ID,
} from './featuredEpisodes';
import {
  createNajdrozszaWyplataEpisode,
  NAJDROZSZA_WYPLATA_STORY_ID,
} from './najdrozszaWyplataEpisode';
import type { Episode } from '../types/studio';

/** Current hand-built productions are explicitly bound to the submitted inbox stories they realise. */
export { MMA_ZULI_AUTOBUS_STORY_ID, PAJACZEK_LOPATA_STORY_ID, NAJDROZSZA_WYPLATA_STORY_ID };

export function hasProducedStoryEpisode(storyId: string): boolean {
  return (
    storyId === MMA_ZULI_AUTOBUS_STORY_ID ||
    storyId === PAJACZEK_LOPATA_STORY_ID ||
    storyId === NAJDROZSZA_WYPLATA_STORY_ID
  );
}

export function getProducedStoryEpisode(storyId: string): Episode | null {
  if (storyId === MMA_ZULI_AUTOBUS_STORY_ID) return createMmaZuliAutobusEpisode();
  if (storyId === PAJACZEK_LOPATA_STORY_ID) return createPajaczekLopataEpisode();
  if (storyId === NAJDROZSZA_WYPLATA_STORY_ID) return createNajdrozszaWyplataEpisode();
  return null;
}
