import type { CharacterConfig } from '../types/studio';

/** The spider is a featured character with its own anatomy, even in older saved workspaces. */
export function studioCharacterStyle(character: CharacterConfig): CharacterConfig {
  const bodyShape = character.id === 'pajaczek-mietek' ? 'spider' : 'pill';
  return character.bodyShape === bodyShape ? character : { ...character, bodyShape };
}
