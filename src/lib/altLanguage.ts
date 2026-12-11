import type { Episode, Scene } from '../types/studio';
import { buildSceneTimings } from './publishKit';

/**
 * Druga ścieżka językowa (#13).
 *
 * Ten sam odcinek, drugi tekst: pod oryginałem trzymamy tłumaczenie per scena
 * (`Scene.textAlt`) i kod języka na odcinku (`Episode.altLanguageCode`).
 * Z tego wychodzi osobny plik napisów (.srt/.vtt) z **tymi samymi czasami**,
 * bo liczymy je przez `buildSceneTimings` — podgląd i eksport zostają nietknięte.
 *
 * Pusty tekst = scena bez tłumaczenia (pomijana w pliku), więc można tłumaczyć
 * odcinek etapami.
 */

export interface AltLanguage {
  code: string;
  label: string;
  /** Krótka nazwa do pliku: `ODLOTek-tytul.en.srt`. */
  fileTag: string;
}

export const ALT_LANGUAGES: AltLanguage[] = [
  { code: 'en', label: 'Angielski', fileTag: 'en' },
  { code: 'de', label: 'Niemiecki', fileTag: 'de' },
  { code: 'uk', label: 'Ukraiński', fileTag: 'uk' },
  { code: 'cs', label: 'Czeski', fileTag: 'cs' },
];

export const DEFAULT_ALT_LANGUAGE = 'en';

export function findAltLanguage(code: string | undefined): AltLanguage {
  return ALT_LANGUAGES.find((lang) => lang.code === code) ?? ALT_LANGUAGES[0];
}

/** Kod języka na odcinku; nieznany/w pusty → domyślny angielski. */
export function resolveAltLanguage(episode: Pick<Episode, 'altLanguageCode'>): AltLanguage {
  return findAltLanguage(episode.altLanguageCode);
}

/** Czy scena ma niepuste tłumaczenie. */
export function hasAltText(scene: Pick<Scene, 'textAlt'>): boolean {
  return Boolean(scene.textAlt && scene.textAlt.trim().length > 0);
}

/** Patch sceny z nowym tłumaczeniem (przycina spacje, puste → undefined). */
export function withAltText(scene: Scene, text: string): Partial<Scene> {
  const clean = text.replace(/\r\n/g, '\n').trim().slice(0, 1200);
  return { textAlt: clean || undefined };
}

export interface AltCoverage {
  total: number;
  translated: number;
  /** 0..100 */
  pct: number;
  missingSceneIds: string[];
}

/** Ile scen ma tłumaczenie — do paska postępu w studiu. */
export function altCoverage(scenes: Array<Pick<Scene, 'id' | 'text' | 'textAlt'>>): AltCoverage {
  const relevant = scenes.filter((scene) => (scene.text ?? '').trim().length > 0);
  const missing = relevant.filter((scene) => !hasAltText(scene)).map((scene) => scene.id);
  const translated = relevant.length - missing.length;
  const pct = relevant.length === 0 ? 0 : Math.round((translated / relevant.length) * 100);
  return { total: relevant.length, translated, pct, missingSceneIds: missing };
}

function two(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function fmtTime(seconds: number, sep: ',' | '.'): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${two(h)}:${two(m)}:${two(s)}${sep}${String(ms).padStart(3, '0')}`;
}

/** Zawija długą kwestię, żeby napisy nie były jedną linią przez pół ekranu. */
export function wrapAltCaption(text: string, maxChars = 42): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) {
      line = word;
    } else if (`${line} ${word}`.length <= maxChars) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

export interface AltCue {
  startSec: number;
  endSec: number;
  text: string;
  sceneIndex: number;
}

/** Napisy drugiej ścieżki z czasami scen (bez intro/outro — napisy idą po odcinku). */
export function buildAltCues(episode: Episode): AltCue[] {
  const { timings } = buildSceneTimings(episode);
  const cues: AltCue[] = [];
  timings.forEach((entry, index) => {
    // Scena bez własnego tekstu to plansza/ozdobnik — nie ma czego tłumaczyć.
    if (!(entry.scene.text ?? '').trim()) return;
    if (!hasAltText(entry.scene)) return;
    const start = entry.startSec;
    const end = Math.max(start + 0.4, entry.speakEndSec);
    cues.push({ startSec: start, endSec: end, text: entry.scene.textAlt!.trim(), sceneIndex: index });
  });
  return cues;
}

/** Gotowy plik napisów drugiej ścieżki. Brak tłumaczeń → null. */
export function buildAltSubtitleFile(episode: Episode, format: 'srt' | 'vtt'): string | null {
  const cues = buildAltCues(episode);
  if (cues.length === 0) return null;
  const sep = format === 'srt' ? ',' : '.';
  const blocks: string[] = [];
  if (format === 'vtt') blocks.push('WEBVTT\n');
  cues.forEach((cue, index) => {
    const timeLine = `${fmtTime(cue.startSec, sep)} --> ${fmtTime(cue.endSec, sep)}`;
    const text = wrapAltCaption(cue.text);
    blocks.push(format === 'srt' ? `${index + 1}\n${timeLine}\n${text}\n` : `${timeLine}\n${text}\n`);
  });
  return blocks.join('\n').trim() + '\n';
}

/** Sugerowana nazwa pliku: `ODLOTek-moj-tytul.en.srt`. */
export function altSubtitleFilename(title: string, code: string, format: 'srt' | 'vtt'): string {
  const slug = (title || 'odcinek')
    .toLocaleLowerCase('pl-PL')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'odcinek';
  return `ODLOTek-${slug}.${findAltLanguage(code).fileTag}.${format}`;
}

/** Następna scena bez tłumaczenia (do przycisku „dalej”). */
export function nextUntranslatedSceneId(
  scenes: Array<Pick<Scene, 'id' | 'text' | 'textAlt'>>,
  fromIndex = 0
): string | null {
  const n = scenes.length;
  if (n === 0) return null;
  const start = ((fromIndex % n) + n) % n;
  for (let step = 0; step < n; step += 1) {
    const scene = scenes[(start + step) % n];
    if ((scene.text ?? '').trim().length > 0 && !hasAltText(scene)) return scene.id;
  }
  return null;
}
