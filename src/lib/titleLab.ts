import type { Episode } from '../types/studio';

/**
 * Generator tytułów (#23).
 *
 * Nie losuje słów z kapelusza: bierze to, co naprawdę jest w scenariuszu
 * (najmocniejsze rzeczowniki, liczbę scen, pierwszą puentę) i składa z tego
 * kandydatów w kilku sprawdzonych schematach. Wszystko czysto lokalnie —
 * wynik to podpowiedź do wklejenia w pole tytułu, nie zmiana odcinka.
 */

export interface TitleContext {
  episodeTitle?: string;
  texts: string[];
  characters?: string[];
  /** Długość w sekundach — do tytułów typu „w 45 sekund”. */
  durationSec?: number;
}

export interface TitleCandidate {
  id: string;
  title: string;
  style: TitleStyleId;
  /** 0..100 — jak bardzo nadaje się na YouTube (długość, konkret, brak spamu). */
  score: number;
  /** Krótkie uzasadnienie dla UI. */
  why: string;
}

export type TitleStyleId =
  | 'question'
  | 'confrontation'
  | 'number'
  | 'statement'
  | 'contrast'
  | 'miniature';

export const TITLE_STYLES: Array<{ id: TitleStyleId; label: string }> = [
  { id: 'question', label: 'Pytanie' },
  { id: 'confrontation', label: 'Starcie' },
  { id: 'number', label: 'Konkret / liczba' },
  { id: 'statement', label: 'Mocna teza' },
  { id: 'contrast', label: 'Kontrast' },
  { id: 'miniature', label: 'Krótko na miniaturę' },
];

export const TITLE_MAX = 100;
/** YouTube ucina po ~70 znakach w wynikach — powyżej punktujemy niżej. */
export const TITLE_SOFT_MAX = 70;
export const TITLE_IDEAL_MIN = 28;
export const TITLE_IDEAL_MAX = 62;

const STOPWORDS = new Set([
  'i', 'w', 'we', 'na', 'nie', 'to', 'że', 'się', 'jest', 'jak', 'co', 'ale', 'bo', 'by',
  'do', 'od', 'po', 'za', 'z', 'ze', 'ta', 'ten', 'tego', 'tej', 'mi', 'mnie', 'ty', 'ciebie',
  'on', 'ona', 'ono', 'my', 'wy', 'oni', 'tak', 'już', 'jeszcze', 'tylko', 'bardzo', 'tam',
  'tu', 'gdzie', 'kiedy', 'albo', 'czy', 'sobie', 'dla', 'przez', 'przy', 'o', 'u', 'a',
  'no', 'nom', 'okej', 'ok', 'właśnie', 'teraz', 'potem', 'potem', 'więc', 'więc', 'aby',
]);

/** Słowa, które w tytule robią robotę (rzeczowniki ODLOTka). */
const POWER_WORDS = [
  'menel', 'bilet', 'komunizm', 'pieniądze', 'praca', 'szef', 'kierowca', 'noc', 'żabka',
  'spioch', 'alkohol', 'mandat', 'urząd', 'podatek', 'emerytura', 'telefon', 'randka',
  'kebab', 'autobus', 'pociąg', 'blok', 'osiedle', 'sklep', 'kasjer', 'psa', 'pies',
];

function normalizeWord(word: string): string {
  return word
    .toLocaleLowerCase('pl-PL')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/** Najmocniejsze słowa ze scenariusza (bez spamu, w kolejności ważności). */
export function extractKeywords(texts: string[], limit = 6): string[] {
  const counts = new Map<string, number>();
  for (const text of texts) {
    for (const raw of String(text ?? '').split(/\s+/)) {
      const word = normalizeWord(raw);
      if (word.length < 4 || STOPWORDS.has(word)) continue;
      if (!/^[\p{L}]+$/u.test(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([word, count]) => ({
      word,
      weight: count + (POWER_WORDS.includes(word) ? 2.5 : 0) + Math.min(word.length, 10) / 10,
    }))
    .sort((a, b) => b.weight - a.weight || a.word.localeCompare(b.word, 'pl'))
    .slice(0, limit)
    .map((entry) => entry.word);
}

/** Pierwsze zdanie scenariusza, skrócone do sensownej długości. */
export function firstHook(texts: string[], max = 58): string {
  const joined = texts.join(' ').replace(/\s+/g, ' ').trim();
  if (!joined) return '';
  const sentence = joined.split(/[.!?…]/)[0].trim();
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function upperFirst(text: string): string {
  if (!text) return text;
  return text[0].toLocaleUpperCase('pl-PL') + text.slice(1);
}

function tidy(title: string): string {
  return title
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?…])/g, '$1')
    .replace(/[.]+$/g, '')
    .trim()
    .slice(0, TITLE_MAX);
}

/**
 * Ocena tytułu: długość, konkret (liczba lub mocne słowo), brak krzyku.
 * 0..100, wyżej = lepiej.
 */
export function titleScore(title: string): number {
  const clean = title.trim();
  if (!clean) return 0;
  let score = 40;
  if (clean.length >= TITLE_IDEAL_MIN && clean.length <= TITLE_IDEAL_MAX) score += 25;
  else if (clean.length <= TITLE_SOFT_MAX) score += 12;
  else if (clean.length <= TITLE_MAX) score -= 5;
  else score -= 25;
  if (/\d/.test(clean)) score += 8;
  const lower = clean.toLocaleLowerCase('pl-PL');
  if (POWER_WORDS.some((word) => lower.includes(word))) score += 10;
  if (/[?!]$/.test(clean)) score += 4;
  if ((clean.match(/!/g) ?? []).length > 1) score -= 12;
  if (clean === clean.toLocaleUpperCase('pl-PL') && clean.length > 24) score -= 6;
  if (/\b(najlepszy|szok|hit|must see)\b/i.test(clean)) score -= 10;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export interface TitleIdea extends TitleCandidate {}

/** Generator: z kontekstu odcinka robi kandydatów w kilku stylach, bez duplikatów. */
export function generateTitles(ctx: TitleContext, seed = 0): TitleCandidate[] {
  const keywords = extractKeywords(ctx.texts, 8);
  const k1 = keywords[0] ?? 'menel';
  const k2 = keywords[1] ?? 'bilet';
  const k3 = keywords[2] ?? 'system';
  const hook = firstHook(ctx.texts);
  const sceneCount = ctx.texts.length;
  const seconds = Math.max(0, Math.round(ctx.durationSec ?? 0));
  const who = (ctx.characters ?? []).find((name) => name && name !== 'Narrator') ?? 'Menel';
  const rotate = Math.abs(Math.floor(seed)) % 3;

  const raw: Array<{ title: string; style: TitleStyleId; why: string }> = [
    {
      title: `${upperFirst(k1)} kontra ${k2} — kto wygra?`,
      style: 'confrontation',
      why: 'Dwa mocne słowa ze scenariusza w zwarciu',
    },
    {
      title: `Dlaczego ${k1} zawsze przegrywa z ${k2}?`,
      style: 'question',
      why: 'Pytanie „dlaczego” + dwa konkrety',
    },
    {
      title: `${who} tłumaczy ${k1} w ${sceneCount} ${sceneCount === 1 ? 'scenie' : 'scenach'}`,
      style: 'number',
      why: 'Postać + liczba scen = konkret',
    },
    {
      title: seconds > 0
        ? `${upperFirst(k1)} w ${seconds} sekund`
        : `${upperFirst(k1)} bez litości`,
      style: 'miniature',
      why: 'Krótkie, mieści się pod miniaturą',
    },
    {
      title: `${upperFirst(k1)} to nie ${k2}, to ${k3}`,
      style: 'contrast',
      why: 'Kontrast „to nie X, to Y”',
    },
    {
      title: hook ? upperFirst(hook) : `${upperFirst(k1)} i sprawa ${k2}`,
      style: 'statement',
      why: 'Pierwsze zdanie odcinka jako teza',
    },
    {
      title: `${upperFirst(k3)}? ${upperFirst(who)} ma teorię`,
      style: 'question',
      why: 'Pytanie + zapowiedź monologu postaci',
    },
    {
      title: `Nikt nie mówił, że ${k1} będzie łatwy`,
      style: 'statement',
      why: 'Teza z niedopowiedzeniem',
    },
  ];

  const picked = raw.slice(rotate * 2).concat(raw.slice(0, rotate * 2));

  const seen = new Set<string>();
  const out: TitleCandidate[] = [];
  for (const item of picked) {
    const title = tidy(item.title);
    const key = title.toLocaleLowerCase('pl-PL');
    if (!title || seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `title-${out.length}-${key.length}`,
      title,
      style: item.style,
      score: titleScore(title),
      why: item.why,
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

/** Tytuły z aktualnego odcinka. */
export function generateTitlesForEpisode(episode: Episode, seed = 0): TitleCandidate[] {
  const texts = episode.scenes.map((scene) => scene.text ?? '');
  const durationSec = episode.scenes.reduce(
    (total, scene) => total + (scene.audioDurationSec || scene.durationSec) + scene.pauseAfterSec,
    0
  );
  return generateTitles({ episodeTitle: episode.title, texts, durationSec }, seed);
}

/** Czy tytuł przejdzie limit YouTube i nie jest spamem. */
export function isTitleExportSafe(title: string): boolean {
  const clean = title.trim();
  return clean.length > 0 && clean.length <= TITLE_MAX && titleScore(clean) >= 35;
}

export function describeTitle(title: string): string {
  const score = titleScore(title);
  if (score >= 75) return 'Bardzo dobry — konkretny i w limicie';
  if (score >= 55) return 'Dobry, ale da się skrócić albo dodać liczbę';
  if (score >= 35) return 'Przejdzie, choć słabszy na karcie wideo';
  return 'Za długi, zbyt ogólny albo krzyczy — popraw';
}
