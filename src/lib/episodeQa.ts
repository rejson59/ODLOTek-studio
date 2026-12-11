import type { Episode } from '../types/studio';

/**
 * Kontrola jakości przed eksportem.
 *
 * Po co: najdroższe wpadki to te, które wychodzą po wrzuceniu na kanał —
 * scena bez nagrania (cisza w filmie), pusty opis, odcinek dłuższy niż limit
 * Shorts, zostawiony dubel tekstu. Wszystko da się sprawdzić z danych odcinka,
 * bez odtwarzania audio, więc raport jest natychmiastowy.
 */

export type QaSeverity = 'error' | 'warn' | 'info';

export interface QaIssue {
  id: string;
  severity: QaSeverity;
  /** Scena, której dotyczy problem (klik przenosi do niej). */
  sceneId?: string;
  title: string;
  detail: string;
}

export interface QaReport {
  issues: QaIssue[];
  errors: number;
  warnings: number;
  infos: number;
}

const YT_TITLE_MAX = 100;
const YT_DESC_MAX = 5000;
const SHORTS_MAX_SEC = 60;
/** Poniżej tego czasu scena jest za krótka na czytelny kadr i napis. */
const MIN_SCENE_SEC = 0.7;
/** Powyżej tego czasu pojedyncze ujęcie zwykle traci widzów. */
const LONG_SCENE_SEC = 15;

function sceneLabel(episode: Episode, index: number): string {
  const scene = episode.scenes[index];
  const text = (scene?.text ?? '').trim();
  return text ? `Scena ${index + 1}: „${text.slice(0, 32)}${text.length > 32 ? '…' : ''}”` : `Scena ${index + 1}`;
}

export function auditEpisode(episode: Episode, totalDurationSec?: number): QaReport {
  const issues: QaIssue[] = [];

  if (episode.scenes.length === 0) {
    issues.push({
      id: 'no-scenes',
      severity: 'error',
      title: 'Odcinek nie ma żadnej sceny',
      detail: 'Dodaj scenę (N), zanim zaczniesz eksport.',
    });
  }

  episode.scenes.forEach((scene, index) => {
    const text = scene.text.trim();
    const hasRecording = Boolean(scene.audioId);
    const dur = Number(scene.audioDurationSec) || Number(scene.durationSec) || 0;

    if (!hasRecording && !text) {
      issues.push({
        id: `empty-${index}`,
        severity: 'error',
        sceneId: scene.id,
        title: `${sceneLabel(episode, index)} — brak nagrania i tekstu`,
        detail: 'W filmie będzie cisza i pusty kadr. Nagraj głos albo wpisz tekst sceny.',
      });
    } else if (!hasRecording && text) {
      issues.push({
        id: `no-audio-${index}`,
        severity: 'info',
        sceneId: scene.id,
        title: `${sceneLabel(episode, index)} — tekst bez własnego nagrania`,
        detail: 'Scena pójdzie głosem z syntezy/lektora. Jeśli miało być Twoje nagranie — brakuje pliku.',
      });
    }

    if (dur > 0 && dur < MIN_SCENE_SEC) {
      issues.push({
        id: `short-${index}`,
        severity: 'warn',
        sceneId: scene.id,
        title: `${sceneLabel(episode, index)} — bardzo krótka (${dur.toFixed(1)}s)`,
        detail: 'Krótsza niż 0.7 s: napis i ruch postaci nie zdążą się pokazać.',
      });
    }
    if (dur > LONG_SCENE_SEC) {
      issues.push({
        id: `long-${index}`,
        severity: 'info',
        sceneId: scene.id,
        title: `${sceneLabel(episode, index)} — długie ujęcie (${dur.toFixed(1)}s)`,
        detail: 'Jedno ujęcie powyżej 15 s zwykle traci widzów — rozważ podział na dwie sceny.',
      });
    }

    // Rekwizyt w dłoni przy narratorze nie ma komu go potrzymać.
    if (scene.prop?.anchor === 'hand' && scene.speakerId === 'narrator') {
      issues.push({
        id: `prop-hand-narrator-${index}`,
        severity: 'warn',
        sceneId: scene.id,
        title: `${sceneLabel(episode, index)} — rekwizyt „w dłoni”, ale mówi narrator`,
        detail: 'Nie ma postaci w kadrze, więc rekwizyt nie ma ręki. Ustaw obsadę albo kotwicę „na podłożu”.',
      });
    }

    // Docisk audio przycięty do zera — typowa pomyłka po auto-trimie.
    const trimStart = Number(scene.audioTrimStart) || 0;
    const trimEnd = Number(scene.audioTrimEnd) || 0;
    if (trimEnd > 0 && trimEnd <= trimStart) {
      issues.push({
        id: `trim-${index}`,
        severity: 'error',
        sceneId: scene.id,
        title: `${sceneLabel(episode, index)} — przycięcie audio zjada całe nagranie`,
        detail: `Koniec przycięcia (${trimEnd.toFixed(2)}s) nie jest po początku (${trimStart.toFixed(2)}s).`,
      });
    }
  });

  // Powtórzony tekst = zwykle kopia sceny, w której zapomniano zmienić kwestię.
  const seen = new Map<string, number>();
  episode.scenes.forEach((scene, index) => {
    const key = scene.text.trim().toLowerCase();
    if (key.length < 12) return;
    const first = seen.get(key);
    if (first === undefined) {
      seen.set(key, index);
      return;
    }
    issues.push({
      id: `dup-${index}`,
      severity: 'info',
      sceneId: scene.id,
      title: `${sceneLabel(episode, index)} — ten sam tekst co scena ${first + 1}`,
      detail: 'Możliwy dubel po kopiowaniu sceny.',
    });
  });

  if (!episode.title.trim()) {
    issues.push({ id: 'title-empty', severity: 'error', title: 'Brak tytułu odcinka', detail: 'YouTube nie przyjmie filmu bez tytułu.' });
  } else if (episode.title.length > YT_TITLE_MAX) {
    issues.push({
      id: 'title-long',
      severity: 'error',
      title: `Tytuł dłuższy niż ${YT_TITLE_MAX} znaków`,
      detail: `Ma ${episode.title.length} znaków — YouTube utnie go w połowie.`,
    });
  }

  if (!episode.description.trim()) {
    issues.push({
      id: 'desc-empty',
      severity: 'warn',
      title: 'Brak opisu odcinka',
      detail: 'Opis z rozdziałami i linkami poprawia zasięg; pole jest puste.',
    });
  } else if (episode.description.length > YT_DESC_MAX) {
    issues.push({
      id: 'desc-long',
      severity: 'error',
      title: `Opis dłuższy niż ${YT_DESC_MAX} znaków`,
      detail: 'YouTube obetnie opis — skróć go.',
    });
  }

  const duration =
    typeof totalDurationSec === 'number' && Number.isFinite(totalDurationSec)
      ? totalDurationSec
      : episode.scenes.reduce((sum, s) => sum + (Number(s.audioDurationSec) || Number(s.durationSec) || 0), 0);
  if (episode.aspectRatio === '9:16' && duration > SHORTS_MAX_SEC) {
    issues.push({
      id: 'shorts-long',
      severity: 'warn',
      title: `Pionowy odcinek ma ${Math.round(duration)}s — Shorts kończą się na ${SHORTS_MAX_SEC}s`,
      detail: 'Powyżej minuty film nie wejdzie do Shorts; wytnij albo podziel na części.',
    });
  }

  const order: Record<QaSeverity, number> = { error: 0, warn: 1, info: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    issues,
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warn').length,
    infos: issues.filter((i) => i.severity === 'info').length,
  };
}
