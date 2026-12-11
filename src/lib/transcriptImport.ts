/**
 * Napisy z ASR (#9).
 *
 * Whisper, YouTube albo dowolne narzędzie oddaje transkrypt z czasami w SRT/VTT.
 * Zamiast przepisywać to ręcznie do scen, wklejamy plik: parser robi z tego
 * listę scen z tekstem i długością, a długie kwestie dzieli tak, żeby mieściły
 * się w napisie na ekranie.
 */

export interface TranscriptCue {
  start: number;
  end: number;
  text: string;
}

export interface ImportOptions {
  /** Maksymalna długość tekstu w jednej scenie. */
  maxChars?: number;
  /** Minimalna długość sceny — zbyt krótkie kwestie scalamy z następną. */
  minSec?: number;
  /** Dłuższa pauza w transkrypcie = nowa scena, nawet przy krótkim tekście. */
  sceneBreakSec?: number;
}

export const DEFAULT_IMPORT_OPTIONS: Required<ImportOptions> = {
  maxChars: 90,
  minSec: 0.9,
  sceneBreakSec: 1.2,
};

/** `00:01:02,345` / `00:01:02.345` / `01:02.345` → sekundy. */
export function parseTimestamp(raw: string): number | null {
  const value = raw.trim().replace(',', '.');
  const parts = value.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const numbers = parts.map((part) => Number(part));
  if (numbers.some((num) => !Number.isFinite(num) || num < 0)) return null;
  const seconds = numbers.length === 3
    ? numbers[0] * 3600 + numbers[1] * 60 + numbers[2]
    : numbers[0] * 60 + numbers[1];
  return Math.round(seconds * 1000) / 1000;
}

function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ') // tagi <i>, <c.yellow>
    .replace(/\{\\[^}]*\}/g, ' ') // ASS/SSA \an8 itp.
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parser SRT — bloki oddzielone pustą linią, pierwsza linia może być numerem. */
export function parseSrt(raw: string): TranscriptCue[] {
  const cues: TranscriptCue[] = [];
  const blocks = raw.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const timeLine = lines.find((line) => line.includes('-->'));
    if (!timeLine) continue;
    const [from, to] = timeLine.split('-->');
    const start = parseTimestamp(from ?? '');
    const end = parseTimestamp(to ?? '');
    if (start === null || end === null || end <= start) continue;
    const text = cleanText(lines.slice(lines.indexOf(timeLine) + 1).join(' '));
    if (!text) continue;
    cues.push({ start, end, text });
  }
  return sortCues(cues);
}

/** Parser VTT — toleruje nagłówek WEBVTT, NOTE i cue settings po czasie. */
export function parseVtt(raw: string): TranscriptCue[] {
  const body = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => !/^WEBVTT/i.test(line) && !/^NOTE\b/i.test(line) && !/^Kind:|^Language:/i.test(line))
    .join('\n');
  const cues: TranscriptCue[] = [];
  for (const block of body.split(/\n{2,}/)) {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    const timeLine = lines.find((line) => line.includes('-->'));
    if (!timeLine) continue;
    const [fromRaw, toRaw] = timeLine.split('-->');
    // „00:00:01.000 align:start position:10%” — bierzemy tylko czasy.
    const start = parseTimestamp((fromRaw ?? '').trim().split(/\s+/)[0] ?? '');
    const end = parseTimestamp((toRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null || end <= start) continue;
    const text = cleanText(lines.slice(lines.indexOf(timeLine) + 1).join(' '));
    if (!text) continue;
    cues.push({ start, end, text });
  }
  return sortCues(cues);
}

/** Format rozpoznajemy po treści, nie po nazwie pliku. */
export function parseTranscript(raw: string): { format: 'srt' | 'vtt' | 'none'; cues: TranscriptCue[] } {
  if (raw.includes('-->')) {
    const vtt = /WEBVTT/i.test(raw) || /^\d{2}:\d{2}:\d{2}\.\d{3}\s*-->/m.test(raw);
    const cues = vtt ? parseVtt(raw) : parseSrt(raw);
    if (cues.length > 0) return { format: vtt ? 'vtt' : 'srt', cues };
    const fallback = vtt ? parseSrt(raw) : parseVtt(raw);
    if (fallback.length > 0) return { format: vtt ? 'srt' : 'vtt', cues: fallback };
  }
  return { format: 'none', cues: [] };
}

function sortCues(cues: TranscriptCue[]): TranscriptCue[] {
  return [...cues].sort((a, b) => a.start - b.start);
}

/** Dzieli długie kwestie i scala ogonki, żeby scena miała sensowną długość. */
export function chunkCues(cues: TranscriptCue[], options: ImportOptions = {}): TranscriptCue[] {
  const { maxChars, minSec, sceneBreakSec } = { ...DEFAULT_IMPORT_OPTIONS, ...options };
  const out: TranscriptCue[] = [];

  for (const cue of sortCues(cues)) {
    const duration = cue.end - cue.start;
    if (cue.text.length <= maxChars || duration <= minSec) {
      out.push({ ...cue });
      continue;
    }
    // Dzielimy po słowach i rozkładamy czas proporcjonalnie do długości fragmentu.
    const words = cue.text.split(' ');
    const chunks: string[] = [];
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length > maxChars && current) {
        chunks.push(current.trim());
        current = word;
      } else {
        current = (current + ' ' + word).trim();
      }
    }
    if (current) chunks.push(current.trim());
    const totalChars = chunks.reduce((sum, chunk) => sum + chunk.length, 0) || 1;
    let cursor = cue.start;
    chunks.forEach((chunk, index) => {
      const share = duration * (chunk.length / totalChars);
      const end = index === chunks.length - 1 ? cue.end : Math.round((cursor + share) * 1000) / 1000;
      out.push({ start: cursor, end, text: chunk });
      cursor = end;
    });
  }

  // Scalanie: krótka kwestia tuż po poprzedniej (bez dużej pauzy) to ta sama scena.
  const merged: TranscriptCue[] = [];
  for (const cue of out) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      cue.start - prev.end < sceneBreakSec &&
      prev.text.length + cue.text.length + 1 <= maxChars &&
      prev.end - prev.start < minSec * 3
    ) {
      prev.text = `${prev.text} ${cue.text}`.trim();
      prev.end = cue.end;
    } else {
      merged.push({ ...cue });
    }
  }
  return merged;
}

export interface ImportedSceneDraft {
  text: string;
  durationSec: number;
  pauseAfterSec: number;
  /** Czas startu w oryginalnym nagraniu — do dalszego dopasowania. */
  startSec: number;
}

/** Z cue'ów robi szkice scen (tekst + długość + pauzę na końcu). */
export function cuesToScenes(cues: TranscriptCue[], episodePause = 0): ImportedSceneDraft[] {
  return cues.map((cue, index) => {
    const next = cues[index + 1];
    const gap = next ? Math.max(0, next.start - cue.end) : 0;
    const base = Math.max(0.4, Math.round((cue.end - cue.start) * 10) / 10);
    return {
      text: cue.text,
      durationSec: base,
      pauseAfterSec: Math.min(1.2, Math.round((gap || episodePause) * 10) / 10),
      startSec: cue.start,
    };
  });
}

/** Skaluje czasy do realnej długości nagrania (ASR często lekko się rozjeżdża). */
export function rescaleCues(cues: TranscriptCue[], audioDurationSec: number): TranscriptCue[] {
  if (cues.length === 0 || audioDurationSec <= 0) return cues;
  const last = cues[cues.length - 1].end;
  if (last <= 0) return cues;
  const factor = audioDurationSec / last;
  if (Math.abs(factor - 1) < 0.02) return cues;
  return cues.map((cue) => ({
    ...cue,
    start: Math.round(cue.start * factor * 1000) / 1000,
    end: Math.round(cue.end * factor * 1000) / 1000,
  }));
}

/** Eksport z powrotem do SRT — np. po poprawkach w studiu. */
export function toSrt(cues: TranscriptCue[]): string {
  const stamp = (sec: number) => {
    const total = Math.max(0, sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = Math.floor(total % 60);
    const ms = Math.round((total - Math.floor(total)) * 1000);
    const pad = (value: number, size = 2) => String(value).padStart(size, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  };
  return cues
    .map((cue, index) => `${index + 1}\n${stamp(cue.start)} --> ${stamp(cue.end)}\n${cue.text}\n`)
    .join('\n');
}

export function describeImport(cues: TranscriptCue[], scenes: ImportedSceneDraft[]): string {
  if (cues.length === 0) return 'Nie rozpoznałem napisów — wklej SRT albo VTT (z „-->”).';
  const total = cues[cues.length - 1].end - cues[0].start;
  return `${cues.length} kwestii → ${scenes.length} scen · ${Math.round(total)} s materiału`;
}
