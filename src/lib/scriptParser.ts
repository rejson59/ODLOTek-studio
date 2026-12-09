import { cloneVoicePreset, estimatePolishDuration, selectableVoicePreset } from '../data/presets';
import type { BackgroundId, CharacterConfig, Emotion, Scene } from '../types/studio';

const EMOTION_ALIASES: Record<string, Emotion> = {
  chill: 'chill',
  luz: 'chill',
  normal: 'chill',
  deadpan: 'deadpan',
  poker: 'deadpan',
  brak: 'deadpan',
  ironia: 'ironic',
  ironic: 'ironic',
  ironiczny: 'ironic',
  powazny: 'serious',
  poważny: 'serious',
  serious: 'serious',
  szok: 'shock',
  shock: 'shock',
  co: 'shock',
  wkurw: 'angry',
  wkurzony: 'angry',
  zly: 'angry',
  zły: 'angry',
  angry: 'angry',
  beka: 'laugh',
  smiech: 'laugh',
  śmiech: 'laugh',
  xd: 'laugh',
  laugh: 'laugh',
  smutny: 'sad',
  smutek: 'sad',
  sad: 'sad',
  podejrzliwy: 'suspicious',
  sus: 'suspicious',
  panika: 'panic',
  stres: 'panic',
  panic: 'panic',
  chad: 'chad',
  sigma: 'chad',
  pewniak: 'chad',
  niezrecznie: 'awkward',
  niezręcznie: 'awkward',
  awkward: 'awkward',
  pot: 'awkward',
  sick: 'sick',
  zielony: 'sick',
  mdlosci: 'sick',
  mdłości: 'sick',
  fuj: 'sick',
  fake: 'fake-smile',
  sztuczny: 'fake-smile',
  usmiech: 'smile',
  uśmiech: 'smile',
  smile: 'smile',
  happy: 'smile',
  wesoly: 'smile',
  wesoły: 'smile',
  radosc: 'smile',
  radość: 'smile',
  pijany: 'drunk',
  drunk: 'drunk',
  zmęczony: 'tired',
  zmeczony: 'tired',
  tired: 'tired',
  zdezorientowany: 'confused',
  confused: 'confused',
  troll: 'troll',
  grinch: 'troll',
  cwany: 'troll',
};

/**
 * Parses simple pasted Polish copypasta script text into ready-to-animate scenes!
 * Supports formats like:
 *   ODLOTEK [szok]: Co ty robisz z tym czajnikiem?!
 *   SZEF [wkurzony]: Do roboty!
 *   NARRATOR: Pięć minut później...
 *   Zwykła linijka bez imienia -> przypisuje do głównego ODLOTka!
 */
export function parseScriptToScenes(
  rawText: string,
  characters: CharacterConfig[],
  defaultBg: BackgroundId = 'solid-blue'
): Scene[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  const bgCycle: BackgroundId[] = [defaultBg, 'solid-yellow', 'solid-cyan', 'solid-pink', 'solid-purple'];
  const mainChar = characters[0];

  const findSpeaker = (token: string): string => {
    const clean = token.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    if (clean === 'narrator' || clean === 'napis' || clean === 'plansza') return 'narrator';
    if (clean === 'ja' || clean === 'odlotek' || clean === 'bohater') return mainChar?.id ?? 'odlotek';
    const match = characters.find((c) => {
      const cn = c.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
      return cn.includes(clean) || c.id.toLowerCase() === clean;
    });
    return match ? match.id : mainChar?.id ?? 'odlotek';
  };

  return lines.map((line, i) => {
    let speakerId = mainChar?.id ?? 'odlotek';
    let emotion: Emotion = 'chill';
    let text = line;
    // Keep old pasted (sfx:...) annotations out of spoken text, but never create a sound cue.
    text = text.replace(/\(sfx:\s*[a-zA-Ząćęłńóśźż0-9_-]+\s*\)/gi, '').trim();

    // Parse "SPEAKER [emotion]: text"
    const m = text.match(/^([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9_.\s-]{1,24}?)(?:\s*\[([^\]]+)\])?\s*:\s*(.+)$/);
    if (m) {
      speakerId = findSpeaker(m[1].trim());
      if (m[2]) {
        const ek = m[2].trim().toLowerCase();
        emotion = EMOTION_ALIASES[ek] ?? 'chill';
      }
      text = m[3].trim();
    }

    const isShout = text.length > 4 && text === text.toUpperCase() && /[A-ZĄĆĘŁŃÓŚŹŻ]/.test(text);
    if (isShout && emotion === 'chill') emotion = 'angry';

    const char = characters.find((c) => c.id === speakerId);
    const isAltSpeaker = speakerId !== mainChar?.id && speakerId !== 'narrator';

    return {
      id: `sc-${Date.now()}-${i}`,
      speakerId,
      text,
      emotion: emotion || char?.defaultEmotion || 'chill',
      armPose: isShout ? 'both-up' : emotion === 'ironic' ? 'crossed' : emotion === 'awkward' ? 'shrug' : 'rest',
      speakerSlot: isShout ? 'closeup-center' : isAltSpeaker ? 'right' : i % 3 === 0 ? 'center' : 'left',
      speakerFlipX: isAltSpeaker,
      speakerScale: isShout ? 1.15 : 1,
      extras: [],
      background: speakerId === 'narrator' ? 'solid-dark' : isShout ? 'solid-orange' : bgCycle[i % bgCycle.length],
      camera: isShout ? 'shake' : 'static',
      overlay: isShout ? 'speed-lines' : 'none',
      durationSec: estimatePolishDuration(text),
      pauseAfterSec: 0.25,
      voiceEffects: cloneVoicePreset(selectableVoicePreset(char?.defaultVoicePreset)),
      bannerText: speakerId === 'narrator' ? text.toUpperCase() : undefined,
    };
  });
}
