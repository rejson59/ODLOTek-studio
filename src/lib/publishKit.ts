import { computeSpeakSeconds } from './sceneTiming';
import type { BackgroundId, BrandingConfig, CharacterConfig, Episode, Scene } from '../types/studio';
import {
  CLIFFHANGER_DURATION_SEC,
  INTRO_DURATION_SEC,
  OUTRO_DURATION_SEC,
  REWIND_CARD_DURATION_SEC,
  YT_PROMO_OUTRO_DURATION_SEC,
} from './drawScene';
import { getSocials, SITE_DOMAIN, SITE_URL } from '../data/socials';

export interface SceneTimingEntry {
  index: number;
  scene: Scene;
  startSec: number;
  speakEndSec: number;
  endSec: number;
}

export interface ChapterEntry {
  timeSec: number;
  timestamp: string;
  label: string;
}

export interface PublishKit {
  totalDurationSec: number;
  timings: SceneTimingEntry[];
  chapters: ChapterEntry[];
  youtube: {
    titleIdeas: string[];
    description: string;
    tags: string;
  };
  tiktok: {
    caption: string;
    hashtags: string;
  };
  instagram: {
    caption: string;
    hashtags: string;
  };
}

export interface RangeSlice {
  startIdx: number;
  endIdx: number;
  includeIntro: boolean;
  includeOutro: boolean;
}

const BG_CHAPTER_LABELS: Partial<Record<BackgroundId, string>> = {
  'room-studio': 'Początek historii',
  'room-anon': 'W pokoju',
  'room-kitchen': 'W kuchni',
  'room-doorstep': 'Pod drzwiami',
  'room-street': 'W drodze',
  'room-sushi-street': 'Pod lokalem sushi',
  'room-sushi-bar': 'W barze sushi',
  'room-sushi-table': 'Przy stoliku',
  'room-rice-chaos': 'Totalny chaos',
  'room-zabka': 'Akcja w Żabce',
  'room-zabka-rollers': 'Hot-dogi w Żabce',
  'room-night': 'Nocny powrót',
  'room-night-bench': 'Ławka i finał',
  'room-odlot': 'Odlot na maksa',
  'room-office': 'W biurze',
};

/**
 * Czas wypowiedzi dla publikacji/Shorów.
 *
 * Wcześniej liczone było z `audioDurationSec`, czyli z SUROWEGO pliku — bez
 * przycięć i bez zmiany tempa. Przy auto-trimie (często 0,3–0,8 s) i tempie
 * 1,2× propozycja Shorta wskazywała zły zakres, a napisy w podglądzie nie
 * zgadzały się z głosem. Teraz to ta sama funkcja, której używa odtwarzacz.
 */
export function getSceneSpeakSec(sc: Scene): number {
  return computeSpeakSeconds(sc);
}

export function getSceneTotalSec(sc: Scene): number {
  return getSceneSpeakSec(sc) + Math.max(0, sc.pauseAfterSec || 0);
}

export function buildSceneTimings(episode: Episode, range?: RangeSlice): {
  timings: SceneTimingEntry[];
  introDur: number;
  outroDur: number;
  totalDurationSec: number;
} {
  const n = episode.scenes.length;
  const startIdx = range ? Math.max(0, Math.min(n - 1, range.startIdx)) : 0;
  const endIdx = range ? Math.max(startIdx, Math.min(n - 1, range.endIdx)) : Math.max(0, n - 1);
  const useIntro = range ? range.includeIntro : episode.includeIntro;
  const useOutro = range ? range.includeOutro : episode.includeOutro;
  const introDur = useIntro ? INTRO_DURATION_SEC : 0;
  const outroDur = useOutro ? OUTRO_DURATION_SEC : 0;

  const timings: SceneTimingEntry[] = [];
  let cursor = introDur;
  for (let i = startIdx; i <= endIdx && i < n; i++) {
    const sc = episode.scenes[i];
    const speak = getSceneSpeakSec(sc);
    const total = speak + Math.max(0, sc.pauseAfterSec || 0);
    timings.push({
      index: i,
      scene: sc,
      startSec: cursor,
      speakEndSec: cursor + speak,
      endSec: cursor + total,
    });
    cursor += total;
  }

  return {
    timings,
    introDur,
    outroDur,
    totalDurationSec: cursor + outroDur,
  };
}

function fmtSrtTime(sec: number, sep: ',' | '.'): string {
  const safe = Math.max(0, sec);
  const totalMs = Math.round(safe * 1000);
  const ms = totalMs % 1000;
  const totalS = Math.floor(totalMs / 1000);
  const s = totalS % 60;
  const totalM = Math.floor(totalS / 60);
  const m = totalM % 60;
  const h = Math.floor(totalM / 3600);
  return (
    `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` +
    `${sep}${String(ms).padStart(3, '0')}`
  );
}

export function fmtYtTimestamp(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/** Splits long lines cleanly into <= 42-char readable CC subtitle lines */
function wrapCaptionText(raw: string, maxChars = 42): string {
  const words = raw.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const wd of words) {
    if (!cur) {
      cur = wd;
    } else if (cur.length + 1 + wd.length <= maxChars) {
      cur += ' ' + wd;
    } else {
      lines.push(cur);
      cur = wd;
    }
  }
  if (cur) lines.push(cur);
  return lines.join('\n');
}

/** Splits a long single-scene speech (> 88 chars) into 2 timed cues so YouTube CC stays super readable */
function expandSceneToCues(
  entry: SceneTimingEntry,
  speakerName: string | null,
  includeSpeakerPrefix: boolean
): Array<{ start: number; end: number; text: string }> {
  const clean = entry.scene.text.trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const dur = Math.max(0.4, entry.speakEndSec - entry.startSec);
  const prefix = includeSpeakerPrefix && speakerName ? `${speakerName}: ` : '';

  if (clean.length <= 88 || dur < 3.4) {
    return [{ start: entry.startSec, end: entry.speakEndSec, text: wrapCaptionText(prefix + clean) }];
  }

  // Split near midpoint on sentence punctuation or space
  const words = clean.split(' ');
  const midChar = clean.length / 2;
  let acc = 0;
  let bestIdx = Math.max(1, Math.floor(words.length / 2));
  let bestScore = Infinity;
  for (let i = 0; i < words.length - 1; i++) {
    acc += words[i].length + 1;
    const isPunct = /[.!?…,:;–—]$/.test(words[i]);
    const score = Math.abs(acc - midChar) - (isPunct ? 18 : 0);
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i + 1;
    }
  }
  const part1 = words.slice(0, bestIdx).join(' ');
  const part2 = words.slice(bestIdx).join(' ');
  const splitRatio = Math.max(0.28, Math.min(0.72, part1.length / Math.max(1, part1.length + part2.length)));
  const midT = entry.startSec + dur * splitRatio;
  return [
    { start: entry.startSec, end: midT - 0.03, text: wrapCaptionText(prefix + part1) },
    { start: midT, end: entry.speakEndSec, text: wrapCaptionText(part2) },
  ];
}

export function generateSubtitlesFile(
  episode: Episode,
  characters: CharacterConfig[],
  format: 'srt' | 'vtt',
  opts?: { range?: RangeSlice; includeSpeakerNames?: boolean }
): string {
  const { timings } = buildSceneTimings(episode, opts?.range);
  const charMap = new Map(characters.map((c) => [c.id, c.name]));
  const sep = format === 'srt' ? ',' : '.';
  const blocks: string[] = [];
  if (format === 'vtt') blocks.push('WEBVTT\n');

  let cueNum = 1;
  for (const entry of timings) {
    const spName = entry.scene.speakerId === 'narrator' ? null : charMap.get(entry.scene.speakerId) ?? null;
    const cues = expandSceneToCues(entry, spName, !!opts?.includeSpeakerNames);
    for (const cue of cues) {
      const timeLine = `${fmtSrtTime(cue.start, sep)} --> ${fmtSrtTime(cue.end, sep)}`;
      if (format === 'srt') {
        blocks.push(`${cueNum}\n${timeLine}\n${cue.text}\n`);
      } else {
        blocks.push(`${timeLine}\n${cue.text}\n`);
      }
      cueNum++;
    }
  }

  return blocks.join('\n').trim() + '\n';
}

/** Auto-detect sensible YouTube chapters (>= 12 s apart, always starting at 0:00!) */
export function buildAutoChapters(episode: Episode, timings: SceneTimingEntry[], outroStartSec: number, hasOutro: boolean): ChapterEntry[] {
  if (timings.length === 0) return [];
  const chapters: ChapterEntry[] = [
    { timeSec: 0, timestamp: '0:00', label: episode.includeIntro ? 'Intro i start historii' : 'Start historii' },
  ];

  let lastBg: BackgroundId | null = timings[0].scene.background;
  let lastChSec = 0;
  const usedLabels = new Set<string>(['Intro i start historii', 'Start historii']);

  for (let i = 1; i < timings.length; i++) {
    const entry = timings[i];
    const sc = entry.scene;
    const gap = entry.startSec - lastChSec;
    const isIntertitle = sc.speakerId === 'narrator' && Boolean(sc.bannerText?.trim());
    const bgChanged = sc.background !== lastBg && sc.background.startsWith('room-');

    if (gap < 14) {
      if (sc.background.startsWith('room-')) lastBg = sc.background;
      continue;
    }

    let candidate: string | null = null;
    if (isIntertitle && sc.bannerText) {
      const cleaned = sc.bannerText
        .trim()
        .replace(/[!?.…]+$/, '')
        .slice(0, 42);
      if (cleaned.length >= 4) {
        candidate = cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
      }
    } else if (bgChanged) {
      candidate = BG_CHAPTER_LABELS[sc.background] ?? null;
    }

    if (candidate && !usedLabels.has(candidate)) {
      chapters.push({
        timeSec: entry.startSec,
        timestamp: fmtYtTimestamp(entry.startSec),
        label: candidate,
      });
      usedLabels.add(candidate);
      lastChSec = entry.startSec;
    }
    if (sc.background.startsWith('room-')) lastBg = sc.background;
    if (chapters.length >= 8) break;
  }

  if (hasOutro && outroStartSec - lastChSec >= 10 && chapters.length >= 2) {
    chapters.push({
      timeSec: outroStartSec,
      timestamp: fmtYtTimestamp(outroStartSec),
      label: 'Outro — wyślij swoją historię!',
    });
  }

  // YouTube requires >= 3 chapters for chapter bar to render cleanly
  return chapters.length >= 3 ? chapters : [];
}

function extractContextTags(episode: Episode): string[] {
  const hay = (episode.title + ' ' + episode.description + ' ' + episode.scenes.map((s) => s.text).join(' ')).toLowerCase();
  const pairs: Array<[RegExp, string]> = [
    [/sushi|wasabi|pałeczk|imbir|sojow/, 'sushi'],
    [/żabk|zabk|hot.?dog|żapps/, 'zabka'],
    [/randk|dziewczyn|tinder/, 'randka'],
    [/szkoł|nauczyciel|lekcj|klas/, 'szkola'],
    [/prac|szef|biur|korpo/, 'praca'],
    [/autobus|tramwaj|mpk|pociąg|pkp/, 'komunikacjamiejska'],
    [/kebab|pizza|restaurac|kelner|rachun/, 'jedzenie'],
    [/ziom|kump|ekip/, 'znajomi'],
    [/przypał|wstyd|niezręczn/, 'przypal'],
  ];
  const out: string[] = [];
  for (const [re, tag] of pairs) {
    if (re.test(hay)) out.push(tag);
  }
  return out;
}

export function buildPublishKit(
  episode: Episode,
  branding?: Partial<BrandingConfig>,
  range?: RangeSlice
): PublishKit {
  const socials = getSocials(branding);
  const { timings, outroDur, totalDurationSec } = buildSceneTimings(episode, range);
  const isShort = episode.aspectRatio === '9:16' || totalDurationSec <= 61;
  const cleanTitle = episode.title.trim() || 'Odcinek ODLOTek';
  const ctxTags = extractContextTags(episode);

  const outroStartSec = Math.max(0, totalDurationSec - outroDur);
  const chapters = !isShort ? buildAutoChapters(episode, timings, outroStartSec, outroDur > 0) : [];

  const firstSpoken =
    timings.find((t) => t.scene.text.trim().length > 15)?.scene.text.trim() ?? episode.description.trim();
  const shortHook = firstSpoken.length > 120 ? firstSpoken.slice(0, 117).trim() + '…' : firstSpoken;

  const titleIdeas = isShort
    ? [
        `${cleanTitle} 😭 #shorts`,
        `${cleanTitle} XD #shorts`,
        `${cleanTitle} | ODLOTek #shorts`,
      ]
    : [
        `${cleanTitle} | ODLOTek`,
        `${cleanTitle} (animowana historia)`,
        `${cleanTitle} 😭 [animacja 2D]`,
      ];

  const descParts: string[] = [
    episode.description?.trim()
      ? episode.description.trim()
      : `${cleanTitle} — krótka animacja 2D na kanale ODLOTek.`,
    '',
    'Masz własny przypał albo dobrą pastę? Podeślij tutaj (anonimowo albo z nickiem), może wpadnie do odcinka:',
    SITE_URL,
  ];

  if (chapters.length >= 3) {
    descParts.push('', 'Rozdziały:');
    for (const ch of chapters) {
      descParts.push(`${ch.timestamp} ${ch.label}`);
    }
  }

  descParts.push(
    '',
    'Socialki:',
    `TikTok: ${socials.tiktok.url}`,
    `Instagram: ${socials.instagram.url}`,
    '',
    'Dzięki za oglądanie, trzymajcie się załoga!',
    '',
    [
      '#odlotek',
      '#animacja',
      '#storytime',
      '#pasty',
      '#humor',
      ...(isShort ? ['#shorts'] : []),
      ...ctxTags.slice(0, 3).map((t) => `#${t}`),
    ].join(' ')
  );

  const ytTagsList = [
    'odlotek',
    cleanTitle.toLowerCase(),
    'animowana historia',
    'animowane historie',
    'animowana pasta',
    'pasty',
    'polski youtube',
    'animacja 2d',
    'paint animacja',
    'śmieszne animacje',
    'śmieszne historie',
    'storytime po polsku',
    'kreskówki po polsku',
    'humor',
    'przypał',
    ...(isShort ? ['shorts', 'youtube shorts'] : []),
    ...ctxTags,
  ];

  const ttHash = [
    '#odlotek',
    '#animacja',
    '#storytime',
    '#historiezzycia',
    '#polskitiktok',
    '#humor',
    '#dlaciebie',
    ...ctxTags.slice(0, 3).map((t) => `#${t}`),
  ].join(' ');

  const ttCaption = [
    `${cleanTitle} 😭`,
    shortHook ? `${shortHook}` : '',
    '',
    `Cały odcinek na YT: ${socials.youtube.handle}`,
    `Twoja historia do animacji (można anonimowo): ${SITE_DOMAIN}`,
    '',
    ttHash,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const igHash = [
    '#odlotek',
    '#animacja',
    '#storytime',
    '#reels',
    '#reelspl',
    '#humor',
    ...ctxTags.slice(0, 3).map((t) => `#${t}`),
  ].join(' ');

  const igCaption = [
    `${cleanTitle}`,
    episode.description?.trim() || (shortHook ? `${shortHook}` : ''),
    '',
    `Cały odcinek na YT: ${socials.youtube.handle}`,
    `Masz własny przypał do animacji? Link w bio (${SITE_DOMAIN})`,
    '',
    igHash,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  return {
    totalDurationSec,
    timings,
    chapters,
    youtube: {
      titleIdeas,
      description: descParts.join('\n'),
      tags: Array.from(new Set(ytTagsList)).join(', '),
    },
    tiktok: {
      caption: ttCaption,
      hashtags: ttHash,
    },
    instagram: {
      caption: igCaption,
      hashtags: igHash,
    },
  };
}

/** Suggest a punchy 22–45s scene range for a Shorts / TikTok / Reels clip */
export function suggestShortRange(episode: Episode, preferredStart = 0): { startIdx: number; endIdx: number; durationSec: number } {
  const n = episode.scenes.length;
  if (n === 0) return { startIdx: 0, endIdx: 0, durationSec: 0 };
  const s = Math.max(0, Math.min(n - 1, preferredStart));
  let acc = 0;
  let e = s;
  for (let i = s; i < n; i++) {
    const d = getSceneTotalSec(episode.scenes[i]);
    if (i > s && acc + d > 48) break;
    acc += d;
    e = i;
    if (acc >= 34) break;
  }
  return { startIdx: s, endIdx: e, durationSec: acc };
}

/** Clone a slice of scenes into a ready-to-render 9:16 Short/TikTok/Reels episode (reuses existing recorded audioId!) */
export function createShortEpisodeFromRange(
  source: Episode,
  startIdx: number,
  endIdx: number,
  branding?: Partial<BrandingConfig>,
  customTitle?: string
): Episode {
  const socials = getSocials(branding);
  const n = source.scenes.length;
  const s = Math.max(0, Math.min(n - 1, startIdx));
  const e = Math.max(s, Math.min(n - 1, endIdx));
  const stamp = Date.now();

  const clonedScenes: Scene[] = source.scenes.slice(s, e + 1).map((sc, idx) => ({
    ...sc,
    id: `sh-${stamp.toString(36)}-${idx + 1}`,
    extras: sc.extras.map((ex) => ({ ...ex })),
    voiceEffects: { ...sc.voiceEffects },
    prop: sc.prop ? { ...sc.prop } : undefined,
    collabNote: undefined,
  }));

  const title = (customTitle?.trim() || `${source.title} (Short #${s + 1}–${e + 1})`).slice(0, 90);
  return {
    ...source,
    id: `ep-short-${stamp.toString(36)}`,
    parentEpisodeId: source.parentEpisodeId || source.id,
    derivativeKind: 'short',
    published: false,
    title,
    description: `Fragment odcinka „${source.title}”. Całość na YouTube ${socials.youtube.handle}!`,
    aspectRatio: '9:16',
    subtitleStyle: 'shorts-pop',
    includeIntro: false, // Instant 0.0s hook for Shorts/TikTok/Reels retention!
    includeOutro: true,
    outroText: `Cały odcinek na YT ${socials.youtube.handle}!`,
    updatedAt: stamp,
    scenes: clonedScenes,
  };
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ============================================================
// SMART TIKTOK MULTI-PART CLIFFHANGER SPLITTER
// ============================================================

export interface CliffhangerRating {
  score: number;
  /** 1..5 tension heat indicator (5 = peak "muszę obejrzeć part 2!" cut) */
  heat: 1 | 2 | 3 | 4 | 5;
  tag: string;
  reason: string;
}

export interface TikTokPartPlan {
  partNumber: number;
  totalParts: number;
  startIdx: number;
  endIdx: number;
  sceneCount: number;
  /** Scene speech + pause duration (without end card) */
  scenesDurationSec: number;
  /** Total exported duration including optional cliffhanger freeze card or final outro */
  durationSec: number;
  isFinal: boolean;
  lastLine: string;
  nextHookLine?: string;
  cliffhanger?: CliffhangerRating;
  caption: string;
  pinnedComment: string;
  hashtags: string;
}

const HIGH_ENERGY_EMOTIONS = new Set([
  'shock',
  'panic',
  'sick',
  'angry',
  'rage',
  'troll',
  'laugh',
  'excited',
  'cry',
]);

const CALM_SETUP_EMOTIONS = new Set([
  'chill',
  'serious',
  'deadpan',
  'suspicious',
  'fake-smile',
  'awkward',
  'ironic',
  'smile',
]);

const SUSPENSE_PHRASE_RE =
  /\b(nagle|aż tu|w końcu|zaraz|wchodzimy|wchodzę|otwieramy|otwieram|łapię|wrzucam|maczam|czekamy|szepcze|patrzę|spojrzał|nie czaję|nie wiem|problem w tym|myślę|zaczynam|okazało|okazuje|zobaczył|usłyszał|dzwoni|puka|wchodzi|pyta|pytają|rzuca|rzucają|krzyczy|wydukał|powiedział|powiedziała|olbrzym|podejrzan|talerz|taktyk|plan|moment|chwila|drzwi|policj|rachun|kolejk|drze się|odwraca)\b/i;

const DANGLING_WORD_RE =
  /\b(i|a|ale|że|żeby|bo|więc|albo|lub|czy|jak|jakby|niż|oraz|który|która|które|którzy|gdy|kiedy|gdzie|choć|chociaż|z|w|na|do|od|po|za|bez|dla|przy|pod|nad|przez|o|u)$/i;

const RESOLVED_PHRASE_RE =
  /\b(na szczęście|oszczędzimy|komplement|trzymajcie się|tyle w temacie|i tyle|koniec|spoko|zwykł|normalnie)\b/i;

/**
 * Evaluates how addictive a cut RIGHT AFTER `scene` (before `nextScene`) feels for a TikTok/Reels multi-part video.
 * Works purely from dialogue punctuation, Polish suspense cues, emotion contrast and scene transitions —
 * no episode hardcoding!
 */
export function scoreCliffhangerCut(scene: Scene, nextScene: Scene | undefined): CliffhangerRating {
  if (!nextScene) {
    return { score: 0, heat: 1, tag: 'Finał', reason: 'Koniec całego odcinka' };
  }

  const raw = (scene.text || '').trim();
  const nextRaw = (nextScene.text || '').trim();
  // Strip trailing closing quotes so `„I jak, dobre?”.` or `„...”?` still detects `?`
  const core = raw.replace(/[”"»'’]+$/g, '').trim();
  const nextNoQuote = nextRaw.replace(/^[„"«'’]+/g, '').trim();

  let score = 12;
  const reasons: Array<{ w: number; tag: string; reason: string }> = [];

  // 1. Trailing colon (:) — peak storytime cliffhanger right before a quote / reveal!
  if (/:$/.test(core)) {
    score += 54;
    reasons.push({
      w: 54,
      tag: '🔥 Przed puentą',
      reason: 'Ucięcie na dwukropku tuż przed mocną kwestią',
    });
  }

  // 2. Trailing ellipsis (... or …) — dramatic breath / freeze-frame tension!
  if (/(\.\.\.|…)$/.test(core)) {
    const hasRealWords = core.replace(/[.…\s?!,;:–—-]+/g, '').length >= 3;
    const pts = hasRealWords ? 48 : 26;
    score += pts;
    reasons.push({
      w: pts,
      tag: '⚡ Zawieszenie',
      reason: 'Ucięcie na wielokropku — widz chce wiedzieć co dalej',
    });
  }

  // 3. Unanswered question (? or ?!)
  if (/\?!?$|\?\.$/.test(core) || /\?[”"»'’]*\.?$/.test(raw)) {
    score += 36;
    reasons.push({
      w: 36,
      tag: '❓ Pytanie',
      reason: 'Pytanie zostawione bez odpowiedzi',
    });
  }

  // 4. Suspense / action transition phrasing in the closing line
  if (SUSPENSE_PHRASE_RE.test(core)) {
    score += 22;
    reasons.push({
      w: 22,
      tag: '🎬 Zwrot akcji',
      reason: 'Buduje napięcie i zapowiada kolejną akcję',
    });
  }

  // 5. Short punchy cliffhanger beat (e.g. "Wchodzimy.", "W końcu wjeżdża talerz.", "Łapię takiego olbrzyma.")
  if (core.length >= 6 && core.length <= 40 && /[.!]$/.test(core) && !RESOLVED_PHRASE_RE.test(core)) {
    score += 14;
    reasons.push({
      w: 14,
      tag: '✂️ Ostre cięcie',
      reason: 'Krótkie, konkretne zdanie idealne na stop-klatkę',
    });
  }

  // 6. Explosive opening hook on nextScene (makes BOTH the cut AND the start of Part N+1 slap!)
  const lettersOnly = nextNoQuote.replace(/[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]/g, '');
  const nextIsShout =
    lettersOnly.length >= 4 && lettersOnly === lettersOnly.toUpperCase();
  const nextStartsQuote = /^[„"«]/.test(nextRaw);
  const emotionSpike =
    CALM_SETUP_EMOTIONS.has(scene.emotion) && HIGH_ENERGY_EMOTIONS.has(nextScene.emotion);
  if (nextIsShout) {
    score += 24;
    reasons.push({
      w: 24,
      tag: '💥 Wybuch w kolejnym',
      reason: 'Następny part startuje od mocnej reakcji',
    });
  } else if (nextStartsQuote && /[:?!…]$/.test(core)) {
    score += 14;
  } else if (emotionSpike) {
    score += 16;
    reasons.push({
      w: 16,
      tag: '😱 Zmiana emocji',
      reason: 'Spokojne ujęcie tuż przed mocną reakcją w kolejnym parcie',
    });
  }

  // 7. Location / background shift
  if (scene.background !== nextScene.background) {
    const enteringRoom = nextScene.background.startsWith('room-') && scene.background !== nextScene.background;
    score += enteringRoom ? 12 : 6;
    if (enteringRoom) {
      reasons.push({
        w: 12,
        tag: '🚪 Nowa scena',
        reason: 'Naturalne przejście przed nową lokacją',
      });
    }
  }

  // 8. Soft penalties against awkward mid-clause chops or flat resolved conclusions
  if (/[,;–—-]$/.test(core) && !/[:…]$/.test(core)) {
    score -= 36;
  } else if (!/[.!?:…]$/.test(core)) {
    // Line has no terminal punctuation — check if it stops mid-sentence
    const nextStartsLower = /^[a-ząćęłńóśźż]/.test(nextNoQuote);
    if (nextStartsLower || DANGLING_WORD_RE.test(core)) {
      score -= 38;
    } else {
      score -= 16;
    }
  }

  if (RESOLVED_PHRASE_RE.test(core) && !/[:?!…]$/.test(core)) {
    score -= 22;
  }

  // Slight bonus if next scene starts a fresh capitalized sentence (clean Part N+1 start!)
  if (/^[„"«]?[A-ZĄĆĘŁŃÓŚŹŻ]/.test(nextRaw)) {
    score += 6;
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  reasons.sort((a, b) => b.w - a.w);
  const top = reasons[0];

  let heat: 1 | 2 | 3 | 4 | 5 = 1;
  if (clamped >= 76) heat = 5;
  else if (clamped >= 56) heat = 4;
  else if (clamped >= 38) heat = 3;
  else if (clamped >= 22) heat = 2;

  return {
    score: clamped,
    heat,
    tag: top?.tag || (clamped < 18 ? '⚠️ Środek zdania' : '✂️ Równy podział'),
    reason:
      top?.reason ||
      (clamped < 18
        ? 'Lepiej przesunąć cięcie o 1 scenę na koniec zdania'
        : 'Równa długość partu — możesz ręcznie przesunąć o ±1 scenę'),
  };
}

/** Picks a smart default number of TikTok parts based on total episode length (aiming for ~40–55s per part!) */
export function suggestTikTokPartCount(episode: Episode): number {
  const n = episode.scenes.length;
  if (n < 4) return 1;
  const totalSec = episode.scenes.reduce((acc, sc) => acc + getSceneTotalSec(sc), 0);
  if (totalSec <= 58) return 2;
  const ideal = Math.round(totalSec / 48);
  return Math.max(2, Math.min(Math.min(6, Math.floor(n / 2)), ideal));
}

/**
 * Globally optimal multi-part cut finder (dynamic programming):
 * Balances part durations nicely around totalSec / partCount WHILE aggressively snapping cuts
 * onto the highest-tension cliffhangers (colons `:`, ellipses `...`, questions `?`, twist beats)!
 * Returns `partCount - 1` inclusive 0-based `endIdx` scene indices.
 */
export function suggestTikTokPartCuts(episode: Episode, rawPartCount: number): number[] {
  const n = episode.scenes.length;
  const maxK = Math.max(1, Math.min(6, Math.floor(n / 2)));
  const K = Math.max(1, Math.min(maxK, Math.round(rawPartCount)));
  if (K <= 1 || n < 4) return [];

  const prefix: number[] = new Array(n + 1).fill(0);
  for (let i = 0; i < n; i++) {
    prefix[i + 1] = prefix[i] + getSceneTotalSec(episode.scenes[i]);
  }
  const totalSec = prefix[n];
  const target = totalSec / K;
  const minScenesPerPart = n >= K * 3 ? 2 : 1;
  // Allow slightly shorter final/middle punchy parts (down to ~12s on 3-min episodes) so monster cliffhangers like "a on mi szepcze:" can win!
  const minDur = Math.max(5, Math.min(target * 0.36, 13.5));
  const maxDur = Math.max(target * 1.65, target + 22);
  // Soft TikTok/Shorts 60s sweet spot whenever total length comfortably allows <= 58s parts
  const preferUnder60 = target <= 56;

  const cutScores: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    cutScores[i] = scoreCliffhangerCut(episode.scenes[i], episode.scenes[i + 1]).score;
  }

  const segPenalty = (start: number, endExclusive: number): number => {
    const dur = prefix[endExclusive] - prefix[start];
    if (dur < minDur || dur > maxDur) return 10_000 + Math.abs(dur - target) * 20;
    const rel = (dur - target) / Math.max(12, target);
    let pen = rel * rel * 62;
    // Gentle nudge under 58.3s (leaves room for 1.65s cliffhanger card under 60s Shorts/TikTok cap!)
    if (preferUnder60 && dur > 57.5) {
      pen += (dur - 57.5) * 2.4;
    }
    return pen;
  };

  // dp[p][end] = best score splitting scenes [0..end) into p parts
  const NEG = -1e12;
  const dp: number[][] = Array.from({ length: K + 1 }, () => new Array(n + 1).fill(NEG));
  const prev: number[][] = Array.from({ length: K + 1 }, () => new Array(n + 1).fill(-1));

  for (let end = minScenesPerPart; end <= n - (K - 1) * minScenesPerPart; end++) {
    dp[1][end] = cutScores[end - 1] - segPenalty(0, end);
    prev[1][end] = 0;
  }

  for (let p = 2; p <= K; p++) {
    const isLast = p === K;
    const minEnd = isLast ? n : p * minScenesPerPart;
    const maxEnd = isLast ? n : n - (K - p) * minScenesPerPart;
    for (let end = minEnd; end <= maxEnd; end++) {
      const cutBonus = isLast ? 0 : cutScores[end - 1];
      let best = NEG;
      let bestSplit = -1;
      for (let split = (p - 1) * minScenesPerPart; split <= end - minScenesPerPart; split++) {
        if (dp[p - 1][split] <= NEG / 2) continue;
        const val = dp[p - 1][split] + cutBonus - segPenalty(split, end);
        if (val > best) {
          best = val;
          bestSplit = split;
        }
      }
      dp[p][end] = best;
      prev[p][end] = bestSplit;
    }
  }

  // Fallback evenly by scene count if constraints were somehow too tight
  if (prev[K][n] === -1) {
    const cuts: number[] = [];
    for (let p = 1; p < K; p++) {
      cuts.push(Math.max(p - 1, Math.min(n - 2, Math.round((n * p) / K) - 1)));
    }
    return cuts;
  }

  const cuts: number[] = [];
  let cur = n;
  for (let p = K; p >= 2; p--) {
    const split = prev[p][cur];
    cuts.unshift(split - 1); // inclusive endIdx of part (p-1)
    cur = split;
  }
  return cuts;
}

/** Build full multi-part plan with accurate durations, cliffhanger ratings & ready-to-copy TikTok descriptions */
export function buildTikTokPartsPlan(
  episode: Episode,
  cutEndIndices: number[],
  branding?: Partial<BrandingConfig>,
  opts?: { includeCliffhangerCard?: boolean; includeFinalOutro?: boolean }
): TikTokPartPlan[] {
  const n = episode.scenes.length;
  if (n === 0) return [];

  const includeCliff = opts?.includeCliffhangerCard !== false;
  const includeFinalOutro = opts?.includeFinalOutro !== false;
  const socials = getSocials(branding);
  const cleanTitle = episode.title.trim() || 'Odcinek ODLOTek';
  const ctxTags = extractContextTags(episode).slice(0, 3);

  // Sanitize sorted strictly increasing valid cuts in [0 .. n-2]
  const cleanCuts: number[] = [];
  for (const raw of [...cutEndIndices].sort((a, b) => a - b)) {
    const c = Math.max(0, Math.min(n - 2, Math.round(raw)));
    if (cleanCuts.length === 0 || c > cleanCuts[cleanCuts.length - 1]) {
      cleanCuts.push(c);
    }
  }

  const bounds: Array<{ startIdx: number; endIdx: number }> = [];
  let s = 0;
  for (const c of cleanCuts) {
    bounds.push({ startIdx: s, endIdx: c });
    s = c + 1;
  }
  bounds.push({ startIdx: s, endIdx: n - 1 });

  const totalParts = bounds.length;
  return bounds.map(({ startIdx, endIdx }, idx) => {
    const partNumber = idx + 1;
    const isFinal = partNumber === totalParts;
    let scenesDurationSec = 0;
    for (let i = startIdx; i <= endIdx; i++) {
      scenesDurationSec += getSceneTotalSec(episode.scenes[i]);
    }
    const tailDur = !isFinal
      ? includeCliff
        ? CLIFFHANGER_DURATION_SEC
        : 0
      : includeFinalOutro
      ? OUTRO_DURATION_SEC
      : 0;
    const lastScene = episode.scenes[endIdx];
    const nextScene = !isFinal ? episode.scenes[endIdx + 1] : undefined;
    const cliffhanger = !isFinal ? scoreCliffhangerCut(lastScene, nextScene) : undefined;

    const hashList = [
      '#odlotek',
      '#animacja',
      '#storytime',
      `#part${partNumber}`,
      '#historiezzycia',
      '#polskitiktok',
      '#dlaciebie',
      ...ctxTags.map((t) => `#${t}`),
    ];
    const hashtags = Array.from(new Set(hashList)).join(' ');

    const headerLine = isFinal
      ? `${cleanTitle} — PART ${partNumber}/${totalParts} (FINAŁ) 😭`
      : `${cleanTitle} — PART ${partNumber}/${totalParts} 😭`;

    const hookLine = isFinal
      ? `No i macie końcówkę! Cały odcinek bez cięć na YT: ${socials.youtube.handle}`
      : `PART ${partNumber + 1} wlatuje na profil ${socials.tiktok.handle} — obserwuj, żeby nie zgubić!`;

    const ctaLine = `Masz własny przypał do animacji? Podeślij (można anonimowo): ${SITE_DOMAIN}`;

    const caption = [headerLine, hookLine, '', ctaLine, '', hashtags].join('\n');

    const pinnedComment = isFinal
      ? `I jak końcówka? 😂 Całość w jednym filmie jest na YT (${socials.youtube.handle}). Jak masz własną akcję z życia albo pastę to podeślij na ${SITE_DOMAIN}!`
      : `Zgadnij co było dalej zanim wejdziesz w PART ${partNumber + 1} 👀 Cały odcinek bez czekania wrzucam na YT: ${socials.youtube.handle}`;

    return {
      partNumber,
      totalParts,
      startIdx,
      endIdx,
      sceneCount: endIdx - startIdx + 1,
      scenesDurationSec,
      durationSec: scenesDurationSec + tailDur,
      isFinal,
      lastLine: lastScene.text.trim(),
      nextHookLine: nextScene?.text.trim(),
      cliffhanger,
      caption,
      pinnedComment,
      hashtags,
    };
  });
}

/** Save one planned TikTok part as a standalone editable episode (reuses recorded audioIds cleanly!) */
export function createTikTokPartEpisode(
  source: Episode,
  part: TikTokPartPlan,
  branding?: Partial<BrandingConfig>,
  opts?: { forceVertical?: boolean }
): Episode {
  const socials = getSocials(branding);
  const base = createShortEpisodeFromRange(
    source,
    part.startIdx,
    part.endIdx,
    branding,
    `${source.title} — Part ${part.partNumber}/${part.totalParts}`
  );
  return {
    ...base,
    id: `ep-part-${Date.now().toString(36)}-p${part.partNumber}`,
    aspectRatio: opts?.forceVertical === false ? source.aspectRatio : '9:16',
    subtitleStyle: opts?.forceVertical === false ? source.subtitleStyle : 'shorts-pop',
    description: part.isFinal
      ? `Finałowa część (${part.partNumber}/${part.totalParts}) odcinka „${source.title}”. Całość na YT ${socials.youtube.handle}.`
      : `Part ${part.partNumber}/${part.totalParts} odcinka „${source.title}”. Part ${part.partNumber + 1} na profilu ${socials.tiktok.handle}!`,
    includeIntro: false,
    includeOutro: true,
    outroText: part.isFinal
      ? `Całość na YT ${socials.youtube.handle}!`
      : `PART ${part.partNumber + 1} NA PROFILU!`,
  };
}

// ============================================================
// VIRAL YOUTUBE TEASER / TRAILER BUILDER (for TikTok & IG Reels)
// ============================================================

export type TeaserStyle = 'flash-forward' | 'gag-shot' | 'direct-hook';

export interface YouTubeTeaserPlan {
  style: TeaserStyle;
  label: string;
  /** 0-based scene indices in playback order (supports flash-forward jumps!) */
  sceneIndices: number[];
  /** Optional index inside `sceneIndices` after which the rewind intertitle plays */
  rewindAfterPos?: number;
  rewindText: string;
  tightenPausesSec: number;
  estimatedDurationSec: number;
  fullEpisodeDurationLabel: string;
  searchQuery: string;
  hookPreview: string;
  cliffPreview: string;
  tiktokCaption: string;
  instagramCaption: string;
  pinnedComment: string;
  hashtags: string;
}

const STOP_WORDS_PL = new Set([
  'na', 'w', 'we', 'z', 'ze', 'i', 'a', 'o', 'od', 'do', 'po', 'za', 'się', 'jak', 'to', 'ten', 'ta', 'te', 'mój', 'moja', 'moje', 'odlotek', 'wyjście', 'nowy', 'nowa',
]);

/** Short memorable YouTube search phrase (huge win when TikTok has <1000 followers without bio link!) */
export function suggestYouTubeSearchQuery(episode: Episode): string {
  const words = (episode.title || '')
    .replace(/[()[\]{}.,!?;:„”"'–—-]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS_PL.has(w.toLowerCase()));
  const picked = words.slice(-2).join(' ') || words[0] || 'odcinek';
  return `ODLOTek ${picked.toLowerCase()}`.slice(0, 38);
}

function scoreHookScene(sc: Scene): number {
  const txt = (sc.text || '').trim();
  if (txt.length < 4) return -10;
  let score = 0;
  const letters = txt.replace(/[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]/g, '');
  if (letters.length >= 4 && letters === letters.toUpperCase()) score += 45;
  if (HIGH_ENERGY_EMOTIONS.has(sc.emotion)) score += 32;
  if (/[!?]/.test(txt)) score += 16;
  if (txt.length >= 16 && txt.length <= 85) score += 14;
  // Slightly penalize super short 1-word scream alone if next is longer explanation (we pair them!)
  if (txt.length <= 10) score += 6;
  return score;
}

export function buildYouTubeTeaserCopy(
  episode: Episode,
  style: TeaserStyle,
  branding?: Partial<BrandingConfig>,
  customSearchQuery?: string
): {
  tiktokCaption: string;
  instagramCaption: string;
  pinnedComment: string;
  hashtags: string;
} {
  const socials = getSocials(branding);
  const cleanTitle = episode.title.trim() || 'Nowy odcinek';
  const query = (customSearchQuery?.trim() || suggestYouTubeSearchQuery(episode)).trim();
  const fullDur = fmtYtTimestamp(buildSceneTimings(episode).totalDurationSec);
  const ctxTags = extractContextTags(episode).slice(0, 3);

  const ttHash = Array.from(
    new Set([
      '#odlotek',
      '#animacja',
      '#storytime',
      '#historiezzycia',
      '#polskitiktok',
      '#dlaciebie',
      '#humor',
      ...ctxTags.map((t) => `#${t}`),
    ])
  ).join(' ');

  const igHash = Array.from(
    new Set([
      '#odlotek',
      '#animacja',
      '#storytime',
      '#reels',
      '#reelspl',
      '#humor',
      ...ctxTags.map((t) => `#${t}`),
    ])
  ).join(' ');

  const lead =
    style === 'gag-shot'
      ? `${cleanTitle} — a to dopiero połowa tej akcji 😭`
      : style === 'direct-hook'
      ? `${cleanTitle} — zgadnij co było dalej 👀😭`
      : `${cleanTitle} — końcówka mnie kompletnie zniszczyła 😭`;

  const tiktokCaption = [
    lead,
    '',
    `Cały odcinek (${fullDur} bez cięć) wleciał na YouTube!`,
    `🔍 Wpisz na YT: ${query} (${socials.youtube.handle})`,
    `Podeślij swój przypał do animacji: ${SITE_DOMAIN}`,
    '',
    ttHash,
  ].join('\n');

  const instagramCaption = [
    lead,
    '',
    `Pełna historia (${fullDur} bez cięć) na YouTube: ${socials.youtube.handle}`,
    `Link w bio albo wpisz na YT: „${query}”.`,
    `Masz własną akcję / pastę? Podeślij anonimowo: ${SITE_DOMAIN}`,
    '',
    igHash,
  ].join('\n');

  const pinnedComment = `Żeby nie szukać długo — wejdź na YouTube i wpisz „${query}” (${socials.youtube.handle}) 👀 Całość trwa ${fullDur}! Swój przypał do odcinka możesz wysłać na ${SITE_DOMAIN}.`;

  return { tiktokCaption, instagramCaption, pinnedComment, hashtags: ttHash };
}

export function estimateTeaserDuration(
  episode: Episode,
  sceneIndices: number[],
  opts?: { hasRewind?: boolean; hasYtOutro?: boolean; tightenPausesSec?: number }
): number {
  const maxPause = opts?.tightenPausesSec ?? 0.16;
  let total = 0;
  for (const idx of sceneIndices) {
    const sc = episode.scenes[idx];
    if (!sc) continue;
    total += getSceneSpeakSec(sc) + Math.min(maxPause, Math.max(0, sc.pauseAfterSec || 0));
  }
  if (opts?.hasRewind) total += REWIND_CARD_DURATION_SEC;
  if (opts?.hasYtOutro !== false) total += YT_PROMO_OUTRO_DURATION_SEC;
  return total;
}

/**
 * Generates an attention-grabbing 12–28 s teaser optimized to pull TikTok / IG Reels viewers onto YouTube!
 * Never mutates the original episode or reveals the final punchline.
 */
export function suggestYouTubeTeaser(
  episode: Episode,
  style: TeaserStyle,
  branding?: Partial<BrandingConfig>
): YouTubeTeaserPlan {
  const n = episode.scenes.length;
  const fullDurLabel = fmtYtTimestamp(buildSceneTimings(episode).totalDurationSec);
  const searchQuery = suggestYouTubeSearchQuery(episode);
  const tightenPausesSec = style === 'direct-hook' ? 0.2 : 0.14;
  const copy = buildYouTubeTeaserCopy(episode, style, branding, searchQuery);

  if (n === 0) {
    return {
      style,
      label: 'Zwiastun',
      sceneIndices: [],
      rewindText: 'ALE OD POCZĄTKU...',
      tightenPausesSec,
      estimatedDurationSec: YT_PROMO_OUTRO_DURATION_SEC,
      fullEpisodeDurationLabel: fullDurLabel,
      searchQuery,
      hookPreview: '',
      cliffPreview: '',
      ...copy,
    };
  }

  let sceneIndices: number[] = [];
  let rewindAfterPos: number | undefined;
  let rewindText = 'ALE OD POCZĄTKU...';
  let label = 'Flash-forward (zwiastun)';

  if (style === 'flash-forward') {
    label = 'Flash-forward (najmocniejszy!)';
    // Pick explosive hook from middle-to-late scenes (never spoiling the very last 3 payoff lines!)
    const hookLo = Math.min(n - 1, Math.max(2, Math.floor(n * 0.35)));
    const hookHi = Math.max(hookLo, n - Math.max(3, Math.ceil(n * 0.1)));
    let bestHook = hookLo;
    let bestScore = -999;
    for (let i = hookLo; i <= hookHi; i++) {
      const s = scoreHookScene(episode.scenes[i]);
      if (s > bestScore) {
        bestScore = s;
        bestHook = i;
      }
    }
    const hookIndices = [bestHook];
    // If hook is a punchy 1-word scream like "ZAŁOGA!", include the immediate reaction line right after it!
    if (
      episode.scenes[bestHook].text.trim().length <= 16 &&
      bestHook + 1 <= hookHi
    ) {
      hookIndices.push(bestHook + 1);
    }

    // Grab brisk opening setup scenes (~10–13 s from the start)
    const setupIndices: number[] = [];
    let setupSec = 0;
    for (let i = 0; i < Math.min(n - 2, hookLo); i++) {
      if (hookIndices.includes(i)) continue;
      const d = getSceneSpeakSec(episode.scenes[i]) + Math.min(tightenPausesSec, episode.scenes[i].pauseAfterSec || 0);
      if (setupIndices.length >= 2 && setupSec + d > 13.5) break;
      setupIndices.push(i);
      setupSec += d;
      // Stop right on an early colon/question/quote if we already have ~9s of setup!
      if (setupSec >= 8.5 && /[:?!…„”"]$/.test(episode.scenes[i].text.trim())) break;
    }

    // Grab the single juiciest late cliffhanger setup line BEFORE the finale (without spoiling the punchline!)
    const cliffLo = Math.max(hookIndices[hookIndices.length - 1] + 1, Math.floor(n * 0.65));
    const cliffHi = Math.max(cliffLo, n - 3);
    let bestCliff = -1;
    let bestCliffScore = 40;
    for (let i = cliffLo; i <= cliffHi && i < n - 1; i++) {
      if (hookIndices.includes(i) || setupIndices.includes(i)) continue;
      const r = scoreCliffhangerCut(episode.scenes[i], episode.scenes[i + 1]);
      if (r.score > bestCliffScore) {
        bestCliffScore = r.score;
        bestCliff = i;
      }
    }

    sceneIndices = [...hookIndices, ...setupIndices];
    if (bestCliff >= 0) sceneIndices.push(bestCliff);
    rewindAfterPos = hookIndices.length - 1;
    rewindText = n >= 20 ? 'ALE OD POCZĄTKU...' : 'CHWILĘ WCZEŚNIEJ...';
  } else if (style === 'gag-shot') {
    label = 'Mikro-szot z gagiem (12–16 s)';
    // Find funniest compact 3–5 scene contiguous window around highest-energy beat (not the very end)
    const hi = Math.max(1, n - 3);
    let bestStart = 0;
    let bestEnd = Math.min(n - 1, 3);
    let bestVal = -999;
    for (let s = 0; s < hi; s++) {
      let dur = 0;
      let val = 0;
      for (let e = s; e <= hi; e++) {
        dur += getSceneSpeakSec(episode.scenes[e]) + Math.min(tightenPausesSec, episode.scenes[e].pauseAfterSec || 0);
        val += scoreHookScene(episode.scenes[e]);
        if (dur >= 9 && dur <= 17.5) {
          const endBonus = e < n - 1 ? scoreCliffhangerCut(episode.scenes[e], episode.scenes[e + 1]).score * 0.35 : 0;
          const totalV = val / Math.sqrt(e - s + 1) + endBonus;
          if (totalV > bestVal) {
            bestVal = totalV;
            bestStart = s;
            bestEnd = e;
          }
        }
        if (dur > 18) break;
      }
    }
    for (let i = bestStart; i <= bestEnd; i++) sceneIndices.push(i);
  } else {
    label = 'Mocny start + ucięcie (~28 s)';
    // Contiguous from scene 0 ending right on the strongest cliffhanger between 16s and 36s!
    let dur = 0;
    let bestEnd = Math.min(n - 1, 4);
    let bestVal = -999;
    for (let i = 0; i < n - 1; i++) {
      dur += getSceneSpeakSec(episode.scenes[i]) + Math.min(tightenPausesSec, episode.scenes[i].pauseAfterSec || 0);
      if (dur >= 14 && dur <= 38) {
        const cf = scoreCliffhangerCut(episode.scenes[i], episode.scenes[i + 1]).score;
        const distPen = Math.abs(dur - 26) * 0.9;
        if (cf - distPen > bestVal) {
          bestVal = cf - distPen;
          bestEnd = i;
        }
      }
      if (dur > 40) break;
    }
    for (let i = 0; i <= bestEnd; i++) sceneIndices.push(i);
  }

  const estimatedDurationSec = estimateTeaserDuration(episode, sceneIndices, {
    hasRewind: rewindAfterPos !== undefined,
    hasYtOutro: true,
    tightenPausesSec,
  });

  return {
    style,
    label,
    sceneIndices,
    rewindAfterPos,
    rewindText,
    tightenPausesSec,
    estimatedDurationSec,
    fullEpisodeDurationLabel: fullDurLabel,
    searchQuery,
    hookPreview: episode.scenes[sceneIndices[0]]?.text.trim() || '',
    cliffPreview: episode.scenes[sceneIndices[sceneIndices.length - 1]]?.text.trim() || '',
    ...copy,
  };
}


