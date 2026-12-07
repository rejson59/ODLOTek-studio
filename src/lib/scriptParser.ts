import { cloneVoicePreset, estimatePolishDuration } from '../data/presets';
import type { BackgroundId, CharacterConfig, Emotion, Scene, SfxId } from '../types/studio';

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
  troll: 'troll',
  grinch: 'troll',
  cwany: 'troll',
};

const SFX_ALIASES: Record<string, SfxId> = {
  boom: 'boom',
  vine: 'boom',
  bum: 'boom',
  drama: 'drama',
  hit: 'drama',
  beep: 'beep',
  pik: 'beep',
  cenzura: 'beep',
  scratch: 'scratch',
  stop: 'scratch',
  trombone: 'trombone',
  fail: 'trombone',
  pop: 'pop',
  slap: 'slap',
  plask: 'slap',
  ding: 'ding',
  pomysl: 'ding',
  boing: 'boing',
  whoosh: 'whoosh',
  airhorn: 'airhorn',
  trabka: 'airhorn',
  crickets: 'crickets',
  swierszcze: 'crickets',
  cisza: 'crickets',
  ping: 'ping',
  tada: 'tada',
  tadam: 'tada',
};

/**
 * Parses simple pasted Polish copypasta script text into ready-to-animate scenes!
 * Supports formats like:
 *   ODLOTEK [szok]: Co ty robisz z tym czajnikiem?! (sfx:boom)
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
    const sfx: Scene['sfx'] = [];

    // Extract optional (sfx:boom) tags
    text = text.replace(/\(sfx:\s*([a-zA-Ząćęłńóśźż0-9_-]+)\s*\)/gi, (_, name: string) => {
      const key = name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
      const mapped = SFX_ALIASES[key];
      if (mapped) {
        sfx.push({ id: `psfx-${Date.now()}-${i}-${sfx.length}`, sfxId: mapped, at: 'start', volume: 0.8 });
      }
      return '';
    }).trim();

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
      camera: isShout ? 'shake' : sfx.some((c) => c.sfxId === 'boom' || c.sfxId === 'drama') ? 'punch-zoom' : 'static',
      overlay: isShout ? 'speed-lines' : 'none',
      sfx,
      durationSec: estimatePolishDuration(text),
      pauseAfterSec: sfx.some((c) => c.sfxId === 'crickets') ? 0.7 : 0.25,
      voiceEffects: cloneVoicePreset(char?.defaultVoicePreset ?? 'clean'),
      bannerText: speakerId === 'narrator' ? text.toUpperCase() : undefined,
    };
  });
}

export const SCRIPT_TEMPLATES: Array<{ title: string; format: '16:9' | '9:16'; script: string }> = [
  {
    title: 'Short: Czajnik o 3 w nocy',
    format: '9:16',
    script: `ODLOTEK [deadpan]: Trzecia w nocy. Chcę sobie zrobić tylko herbatę.
ODLOTEK [podejrzliwy]: Wszyscy śpią. Muszę być cicho jak ninja.
ODLOTEK [chill]: Włączam czajnik elektryczny.
NARRATOR: Dwie sekundy później... (sfx:drama)
ODLOTEK [panika]: TEN CZAJNIK BRZMI JAK STARTUJĄCY BOEING 747! (sfx:boom)
BABA [wkurzony]: KTO TAM SPAWA O TRZECIEJ W NOCY?!
ODLOTEK [niezręcznie]: Nikt mamo, tylko woda na melisę... (sfx:crickets)
ODLOTEK [ironiczny]: Melisa nie pomogła. (sfx:trombone)`,
  },
  {
    title: 'Historia: Pierwszy dzień w korpo',
    format: '16:9',
    script: `ODLOTEK [chad]: Pierwszy dzień nowej pracy. Garnitur wyprasowany, pełna profeska.
SZEF [chill]: Witamy w naszym młodym, dynamicznym zespole! (sfx:ding)
ODLOTEK [ironiczny]: W środku średnia wieku to czterdzieści osiem, a drukarka pamięta Euro 2012.
SZEF [powazny]: Mamy owocowe czwartki. W tym tygodniu pół jabłka na dział. (sfx:boom)
ZIOMEK [podejrzliwy]: Ej nowy, tylko nie klikaj tego czerwonego przycisku w Excelu.
ODLOTEK [szok]: Tego, który właśnie kliknąłem? (sfx:scratch)
NARRATOR: Cała baza danych poszła na przerwę...
SZEF [wkurzony]: KTO USUNĄŁ FAKTURY ZA CAŁY ROK?! (sfx:airhorn)
ODLOTEK [niezręcznie]: To ja może pójdę po to pół jabłka... (sfx:trombone)`,
  },
  {
    title: 'Short: Paczkomat w deszczu',
    format: '9:16',
    script: `ODLOTEK [chill]: Odbiorę paczkę w pięć sekund, nawet kurtki nie biorę.
NARRATOR: Zaczyna padać jak w Amazonii... (sfx:whoosh)
ODLOTEK [podejrzliwy]: Klikam „Otwórz skrytkę zdalnie”.
ODLOTEK [deadpan]: Łączenie... łączenie... brak zasięgu. (sfx:crickets)
SEBA [ironiczny]: Mordo, twoja jest na samej górze. Na trzecim piętrze. (sfx:pop)
ODLOTEK [panika]: ALE JA ZAMÓWIŁEM DWADZIEŚCIA KILO ŻWIRKU DLA KOTA! (sfx:boom)
ODLOTEK [smutny]: Wróciłem mokry, bez paczki i bez godności. (sfx:trombone)`,
  },
];
