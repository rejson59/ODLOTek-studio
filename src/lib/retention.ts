import type { Episode, Scene } from '../types/studio';

/**
 * Retencja YouTube (#21) — audyt tempa odcinka.
 *
 * YouTube Analytics wymaga OAuth i pokazuje krzywą retencji dopiero po publikacji.
 * Ten moduł robi to, co da się policzyć **przed** publikacją i co naprawdę
 * zatrzymuje widza: czy początek łapie w 3 sekundy, czy nie ma przestojów,
 * czy tempo się nie rozmazuje i czy nie ma kilku scen z rzędu z tą samą miną.
 *
 * Sugestie są konkretne (scena + co zrobić), bo „popraw tempo" nic nie wnosi.
 */

export type RetentionSeverity = 'high' | 'medium' | 'low';

export interface RetentionTip {
  id: string;
  severity: RetentionSeverity;
  title: string;
  detail: string;
  sceneId?: string;
  sceneIndex?: number;
}

export interface RetentionReport {
  tips: RetentionTip[];
  /** 0..100 — jak bardzo odcinek jest gotowy na scroll (wyżej = lepiej). */
  score: number;
  stats: {
    totalSec: number;
    sceneCount: number;
    averageSceneSec: number;
    longestSceneSec: number;
    /** Ile sekund mija do pierwszej kwestii (hook). */
    hookSec: number;
    /** Ile scen nie ma ani nagrania, ani tekstu (martwe przejścia). */
    emptyScenes: number;
  };
}

export const HOOK_LIMIT_SEC = 3;
export const LONG_SCENE_SEC = 12;
export const DEAD_AIR_SEC = 1.6;
export const REPEAT_EMOTION_RUN = 4;

function sceneDuration(scene: Scene): number {
  return (scene.audioDurationSec || scene.durationSec || 0) + (scene.pauseAfterSec || 0);
}

export function episodeDurationSec(episode: Episode): number {
  return episode.scenes.reduce((sum, scene) => sum + sceneDuration(scene), 0);
}

/** Ile sekund do pierwszej kwestii z tekstem (intro bez tekstu się liczy). */
export function hookDelaySec(episode: Episode): number {
  let acc = 0;
  for (const scene of episode.scenes) {
    if ((scene.text ?? '').trim().length > 0) return Math.round(acc * 10) / 10;
    acc += sceneDuration(scene);
  }
  return Math.round(acc * 10) / 10;
}

/** Audyt tempa — zwraca listę sugestii i wynik 0..100. */
export function auditRetention(episode: Episode): RetentionReport {
  const scenes = episode.scenes;
  const totalSec = episodeDurationSec(episode);
  const sceneCount = scenes.length;
  const averageSceneSec = sceneCount > 0 ? totalSec / sceneCount : 0;
  const longestSceneSec = scenes.reduce((max, scene) => Math.max(max, sceneDuration(scene)), 0);
  const hookSec = hookDelaySec(episode);
  const emptyScenes = scenes.filter((scene) => !scene.audioId && !(scene.text ?? '').trim()).length;

  const tips: RetentionTip[] = [];

  if (sceneCount === 0) {
    return {
      tips: [
        {
          id: 'empty',
          severity: 'high',
          title: 'Odcinek nie ma scen',
          detail: 'Wklej scenariusz, zanim myślisz o retencji.',
        },
      ],
      score: 0,
      stats: { totalSec: 0, sceneCount: 0, averageSceneSec: 0, longestSceneSec: 0, hookSec: 0, emptyScenes: 0 },
    };
  }

  if (hookSec > HOOK_LIMIT_SEC) {
    tips.push({
      id: 'hook-late',
      severity: hookSec > HOOK_LIMIT_SEC * 2 ? 'high' : 'medium',
      title: `Pierwsza kwestia dopiero po ${hookSec.toFixed(1)} s`,
      detail: `Widz decyduje w ~${HOOK_LIMIT_SEC} s. Skróć pierwszą scenę albo przenieś mocniejsze zdanie na start.`,
      sceneIndex: 0,
      sceneId: scenes[0]?.id,
    });
  }

  scenes.forEach((scene, index) => {
    const dur = sceneDuration(scene);
    if (dur > LONG_SCENE_SEC) {
      tips.push({
        id: `long-${scene.id}`,
        severity: dur > LONG_SCENE_SEC * 1.6 ? 'high' : 'medium',
        title: `Scena ${index + 1} trwa ${dur.toFixed(1)} s`,
        detail: 'Długa scena bez cięcia = miejsce, gdzie widz się wyłącza. Podziel kwestię albo skróć pauzę.',
        sceneId: scene.id,
        sceneIndex: index,
      });
    }
    if (dur > DEAD_AIR_SEC && !(scene.text ?? '').trim() && !scene.audioId) {
      tips.push({
        id: `dead-${scene.id}`,
        severity: 'medium',
        title: `Scena ${index + 1} to ${dur.toFixed(1)} s ciszy`,
        detail: 'Scena bez tekstu i bez nagrania to przestój. Dodaj tekst, nagranie albo skróć ją do pół sekundy.',
        sceneId: scene.id,
        sceneIndex: index,
      });
    }
  });

  // Seria scen z tą samą miną = wizualna nuda.
  let runStart = 0;
  for (let i = 1; i <= scenes.length; i += 1) {
    const same = i < scenes.length && scenes[i].emotion === scenes[runStart].emotion;
    if (!same) {
      const runLength = i - runStart;
      if (runLength >= REPEAT_EMOTION_RUN) {
        tips.push({
          id: `monotone-${scenes[runStart].id}`,
          severity: 'low',
          title: `${runLength} scen z rzędu z tą samą miną`,
          detail: 'Zmień minę choć w jednej scenie — oko widza potrzebuje ruchu.',
          sceneId: scenes[runStart].id,
          sceneIndex: runStart,
        });
      }
      runStart = i;
    }
  }

  if (sceneCount > 6 && averageSceneSec < 1.2) {
    tips.push({
      id: 'too-fast',
      severity: 'medium',
      title: `Średnio ${averageSceneSec.toFixed(2)} s na scenę`,
      detail: 'Za szybkie cięcie bez oddechu męczy. Dodaj jedną pauzę po puencie albo wydłuż kluczowe sceny.',
    });
  }

  if (emptyScenes > 0) {
    tips.push({
      id: 'empty-scenes',
      severity: 'medium',
      title: `${emptyScenes} pustych ${emptyScenes === 1 ? 'scena' : 'scen'}`,
      detail: 'Sceny bez tekstu i nagrania obniżają tempo i mylą montaż.',
    });
  }

  // Wynik: start 100, każda sugestia zabiera punkty wg wagi.
  const penalty = tips.reduce((sum, tip) => sum + (tip.severity === 'high' ? 18 : tip.severity === 'medium' ? 9 : 4), 0);
  const score = Math.max(0, Math.min(100, 100 - penalty));

  const order: Record<RetentionSeverity, number> = { high: 0, medium: 1, low: 2 };
  tips.sort((a, b) => order[a.severity] - order[b.severity] || (a.sceneIndex ?? 999) - (b.sceneIndex ?? 999));

  return {
    tips,
    score,
    stats: {
      totalSec: Math.round(totalSec * 10) / 10,
      sceneCount,
      averageSceneSec: Math.round(averageSceneSec * 100) / 100,
      longestSceneSec: Math.round(longestSceneSec * 10) / 10,
      hookSec,
      emptyScenes,
    },
  };
}

export function describeRetentionScore(score: number): string {
  if (score >= 85) return 'Tempo trzyma widza';
  if (score >= 65) return 'Dobre, kilka miejsc do dopchnięcia';
  if (score >= 40) return 'Widz może się wyłączyć — popraw hook i dłużyzny';
  return 'Tempo do przepisania';
}

/** Jednolinijkowa lista scen do poprawy (id), do podświetlenia na osi czasu. */
export function scenesToFix(report: RetentionReport): string[] {
  return Array.from(new Set(report.tips.map((tip) => tip.sceneId).filter((id): id is string => Boolean(id))));
}
