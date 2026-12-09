import { cloneVoicePreset, estimatePolishDuration, selectableVoicePreset } from '../data/presets';
import type { BackgroundId, CharacterConfig, Emotion, Scene } from '../types/studio';

/**
 * Znaki, których NFD nie rozkłada na literę + diakrytyk.
 * Bez tego podmiany „Ł” nigdy nie pasowało do „L”.
 */
const PL_FOLD: Record<string, string> = {
  ł: 'l',
  Ł: 'L',
  ø: 'o',
  Ø: 'O',
  đ: 'd',
  Đ: 'D',
};

/**
 * Normalizuje tekst do porównań: usuwa wielkość liter i polskie diakrytyki.
 * Używane do dopasowania imienia mówcy oraz nazw emocji.
 */
export function foldPolish(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[łŁøØđĐ]/g, (ch) => PL_FOLD[ch] ?? ch)
    .toLowerCase();
}

/** Słowa, po których dwukropek nie wprowadza mówcy (to normalny tekst). */
const NON_SPEAKER_WORDS = new Set([
  'sluchajcie', 'sluchaj', 'spojrzcie', 'patrzcie', 'wyobrazcie', 'wyobraz',
  'uwaga', 'pamietajcie', 'pamietaj', 'no', 'wiec', 'wiesz', 'wiecie',
  'dobra', 'okej', 'ok', 'hej', 'witam', 'witajcie', 'dzien', 'dzisiaj',
  'wniosek', 'moral', 'koniec', 'niestety', 'szczerze', 'ogolnie', 'generalnie',
  'zatem', 'jednak', 'natomiast', 'poza', 'krotko', 'mowiac', 'innymi',
]);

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

  /**
   * Czy token może być mówcą? Musi być znaną postacią, narratorem albo
   * wielką literą (jak „SZEF”). Dzięki temu zwykłe zdanie z dwukropkiem
   * („Słuchajcie: to był spokojny wtorek”) nie zamienia się w kwestię
   * postaci o imieniu „Słuchajcie”.
   */
  const resolveSpeaker = (token: string): string | null => {
    const clean = foldPolish(token.trim());
    if (!clean) return null;
    if (clean === 'narrator' || clean === 'napis' || clean === 'plansza') return 'narrator';
    if (clean === 'ja' || clean === 'odlotek' || clean === 'bohater') return mainChar?.id ?? 'odlotek';

    // Dopasowanie po pełnym imieniu lub ID (zawieranie tylko dla imion >= 3 znaków,
    // żeby „Al” nie łapało „Alan”).
    const byName = characters.find((c) => {
      const cn = foldPolish(c.name);
      const id = c.id.toLowerCase();
      return cn === clean || id === clean || (clean.length >= 3 && (cn.startsWith(clean) || cn.includes(clean)));
    });
    if (byName) return byName.id;

    // Nieznane słowo: tylko wersja pisana wielką literą wygląda na mówcę.
    const looksLikeName = /^[A-ZĄĆĘŁŃÓŚŹŻ]/.test(token.trim());
    if (!looksLikeName) return null;
    if (NON_SPEAKER_WORDS.has(clean)) return null;

    // Nieznane imię (np. „SZEF” bez postaci o tej nazwie) traktujemy jak
    // mówcę: tekst zostaje kwestią głównego bohatera, a nie ginie.
    return mainChar?.id ?? 'odlotek';
  };

  return lines.map((line, i) => {
    let speakerId = mainChar?.id ?? 'odlotek';
    let emotion: Emotion = 'chill';
    let text = line;
    // Adnotacje (sfx:...) z wklejonego tekstu nie mogą trafić do mowy ani
    // tworzyć wskazówek dźwiękowych. Po usunięciu zwijamy podwójne spacje.
    text = text
      .replace(/\(sfx:\s*[a-zA-Ząćęłńóśźż0-9_-]+\s*\)/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // Format „MÓWCA [emocja]: tekst”. Token mówcy ma sens tylko wtedy,
    // gdy jest krótki (do 24 znaków i maks. 3 słowa) — inaczej to zwykłe zdanie.
    const m = text.match(/^([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9_.\s-]{1,24}?)(?:\s*\[([^\]]+)\])?\s*:\s*(.+)$/);
    if (m) {
      const rawSpeaker = m[1].trim();
      const wordCount = rawSpeaker.split(/\s+/).filter(Boolean).length;
      const speaker = wordCount <= 3 ? resolveSpeaker(rawSpeaker) : null;
      if (speaker) {
        speakerId = speaker;
        if (m[2]) {
          emotion = EMOTION_ALIASES[foldPolish(m[2].trim())] ?? 'chill';
        }
        text = m[3].trim();
      }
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
