import type { BackgroundId, BrandingConfig, CharacterConfig, Episode, Scene } from '../types/studio';
import { INTRO_DURATION_SEC, OUTRO_DURATION_SEC } from './drawScene';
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

export function getSceneSpeakSec(sc: Scene): number {
  return Math.max(0.35, sc.audioDurationSec || sc.durationSec || 2.0);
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
        `${cleanTitle} 😭✈️ #shorts`,
        `Kiedy wszystko idzie nie tak… (${cleanTitle}) #shorts`,
        `${cleanTitle} — animowana historia ODLOTek #shorts`,
      ]
    : [
        `${cleanTitle} | Animowana Historia (ODLOTek)`,
        `Nigdy więcej… ${cleanTitle} 😭 [Animacja 2D]`,
        `${cleanTitle} — prawdziwy przypał w 2D ✈️`,
      ];

  const descParts: string[] = [
    episode.description?.trim()
      ? episode.description.trim()
      : `${cleanTitle} — animowana historia z życia wzięta w stylu 2D Paint od ODLOTek! ✈️`,
    '',
    `📩 MASZ SWOJĄ HISTORIĘ LUB PASTĘ? Wyślij tutaj (można anonimowo!) — najlepsze animuję w kolejnych odcinkach:`,
    `👉 ${SITE_URL}`,
  ];

  if (chapters.length >= 3) {
    descParts.push('', '⏱️ Rozdziały:');
    for (const ch of chapters) {
      descParts.push(`${ch.timestamp} ${ch.label}`);
    }
  }

  descParts.push(
    '',
    '🌐 Znajdziesz mnie też tutaj:',
    `• YouTube: ${socials.youtube.url}`,
    `• TikTok: ${socials.tiktok.url}`,
    `• Instagram: ${socials.instagram.url}`,
    '',
    '🔔 Zostaw suba i łapkę w górę, jeśli się uśmiechnąłeś — to mega pomaga na starcie kanału!',
    '',
    [
      '#odlotek',
      '#animacja',
      '#animowanahistoria',
      '#polskiyoutube',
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
    `${cleanTitle} 😭✈️`,
    shortHook ? `„${shortHook}”` : '',
    '',
    `🎬 Cały odcinek na YouTube: ${socials.youtube.handle}`,
    `📩 Wyślij swoją historię do odcinka → ${SITE_DOMAIN} (link w bio)`,
    '',
    ttHash,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const igHash = [
    '#odlotek',
    '#animacja',
    '#animacja2d',
    '#storytime',
    '#polskireels',
    '#reelspl',
    '#humor',
    '#smieszne',
    '#kreskowka',
    ...ctxTags.slice(0, 3).map((t) => `#${t}`),
  ].join(' ');

  const igCaption = [
    `${cleanTitle} ✈️`,
    episode.description?.trim() || (shortHook ? `„${shortHook}”` : ''),
    '',
    `Który moment rozwalił Cię najbardziej? Daj znać w komentarzu 👇`,
    `🎬 Pełne odcinki na YouTube: ${socials.youtube.handle}`,
    `📩 Masz własny przypał do zanimowania? Link w bio (${SITE_DOMAIN})!`,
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
    sfx: sc.sfx.map((cue) => ({ ...cue })),
    voiceEffects: { ...sc.voiceEffects },
    prop: sc.prop ? { ...sc.prop } : undefined,
    collabNote: undefined,
  }));

  const title = (customTitle?.trim() || `${source.title} (Short #${s + 1}–${e + 1})`).slice(0, 90);
  return {
    ...source,
    id: `ep-short-${stamp.toString(36)}`,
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
