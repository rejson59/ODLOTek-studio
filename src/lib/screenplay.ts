import type { CharacterConfig, Episode } from '../types/studio';
import { parseScriptToScenes } from './scriptParser';
import { cloneVoicePreset, estimatePolishDuration } from '../data/presets';
export { cleanScreenplay } from '../../api/_lib/screenplayPayload.js';
export interface ScriptScene {
  id: string;
  action: string;
  speaker: string;
  dialogue: string;
  notes: string;
}
export interface Screenplay {
  title: string;
  notes: string;
  aspectRatio: '9:16' | '16:9';
  scenes: ScriptScene[];
}
export const blankScriptScene = (): ScriptScene => ({
  id: crypto.randomUUID(),
  action: '',
  speaker: 'odlotek',
  dialogue: '',
  notes: '',
});
export function screenplayEpisode(
  storyId: string,
  draft: Screenplay,
  characters: CharacterConfig[],
): Episode {
  const scenes = draft.scenes.map((item, i) => {
    const character = characters.find((c) => c.id === item.speaker);
    const scene = parseScriptToScenes('…', characters)[0];
    return {
      ...scene,
      id: `sc-script-${storyId}-${item.id}`,
      speakerId: character?.id ?? 'narrator',
      durationSec: estimatePolishDuration(item.dialogue.trim() || '…'),
      voiceEffects: cloneVoicePreset(character?.defaultVoicePreset ?? 'clean'),
      extras: [],
      text: item.dialogue.trim(),
      bannerText: undefined,
      collabNote: [
        item.action && `Akcja: ${item.action}`,
        item.notes && `Notatki: ${item.notes}`,
      ]
        .filter(Boolean)
        .join('\n'),
      speakerSlot: i % 2 ? ('left' as const) : ('center' as const),
    };
  });
  return {
    id: `ep-script-${storyId}`,
    title: draft.title.trim() || 'Nowy odcinek',
    description: `Scenariusz historii • ${storyId}${draft.notes ? `\n${draft.notes}` : ''}`,
    aspectRatio: draft.aspectRatio,
    subtitleStyle: draft.aspectRatio === '9:16' ? 'shorts-pop' : 'classic',
    bgmId: 'none',
    bgmVolume: 0,
    bgmDucking: false,
    boilEnabled: true,
    includeIntro: false,
    includeOutro: true,
    outroText: 'Wyślij swoją historię: odlotek.vercel.app',
    demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes,
  };
}
