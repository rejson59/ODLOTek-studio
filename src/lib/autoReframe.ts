import type { Episode, Scene } from '../types/studio';

/**
 * Auto-reframing 9:16 (#25).
 *
 * Ten sam odcinek w pionie: 16:9 pokazuje całą scenę, 9:16 wycina ~44% szerokości.
 * Zamiast zgadywać, liczymy nowe pozycje tak, żeby obsada zmieściła się w kadrze:
 * współrzędne `x` ściągamy do środka o `CROP` (9/16), skalujemy postacie trochę
 * mniej, przesuwamy napis i rekwizyt, a kamerę zostawiamy statyczną.
 *
 * Wszystko zwraca **patch scen**, więc nic nie dzieje się po cichu — twórca widzi
 * podgląd i może cofnąć.
 */

/** Ile szerokości 16:9 zostaje w pionie: 9/16 = 0.5625. */
export const CROP_FACTOR = 9 / 16;
/** Bezpieczny margines kadru (nie dotykamy samej krawędzi). */
export const SAFE_MARGIN = 0.06;
/** Maksymalne zbicie skali — dalej postacie byłyby nieczytelne. */
export const MIN_SCALE = 0.62;

export type ReframeSeverity = 'ok' | 'tight' | 'cropped';

export interface ReframeScenePlan {
  sceneId: string;
  patch: Partial<Scene>;
  severity: ReframeSeverity;
  notes: string[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Nowa pozycja `x` po wycięciu pionu (środek zostaje, brzegi się zbliżają). */
export function reframeX(x: number): number {
  const centered = 0.5 + (x - 0.5) * CROP_FACTOR;
  return clamp(centered, SAFE_MARGIN, 1 - SAFE_MARGIN);
}

/** Skala postaci: w pionie lekko mniejsza, żeby dwie osoby obok siebie się mieściły. */
export function reframeScale(scale: number): number {
  return Math.max(MIN_SCALE, Math.round(scale * CROP_FACTOR * 1.45 * 100) / 100);
}

/** Jak bardzo scena „nie mieści się” w pionie — do sortowania/ostrzeżeń. */
export function reframeSeverity(scene: Scene): ReframeSeverity {
  const xs = [
    scene.speakerPosition?.x ?? 0.5,
    ...scene.extras.map((extra) => (typeof extra.x === 'number' ? extra.x : 0.5)),
  ];
  const spread = Math.max(...xs) - Math.min(...xs);
  if (spread <= 0.45) return 'ok';
  if (spread <= 0.7) return 'tight';
  return 'cropped';
}

/** Plan dla jednej sceny: pozycje obsady, mówiącego, napisu i rekwizytu. */
export function planSceneReframe(scene: Scene): ReframeScenePlan {
  const notes: string[] = [];
  const severity = reframeSeverity(scene);

  const extras = scene.extras.map((extra) => {
    const next = { ...extra };
    if (typeof extra.x === 'number') {
      const x = reframeX(extra.x);
      if (Math.abs(x - extra.x) > 0.001) notes.push(`obsada: ${extra.characterId}`);
      next.x = x;
    }
    if (typeof extra.scale === 'number') next.scale = reframeScale(extra.scale);
    return next;
  });

  const speakerPosition = scene.speakerPosition
    ? { x: reframeX(scene.speakerPosition.x), y: scene.speakerPosition.y }
    : { x: 0.5, y: 0.42 };

  const prop = scene.prop
    ? {
        ...scene.prop,
        x: reframeX(scene.prop.x),
      }
    : undefined;

  const patch: Partial<Scene> = {
    extras,
    speakerPosition,
    speakerScale: reframeScale(scene.speakerScale ?? 1),
    prop,
    // W pionie każdy ruch kamery kończyłby poza kadrem — zostawiamy statyczny.
    camera: 'static',
    // Napis w pionie potrzebuje trochę więcej miejsca na dole.
    textY: clamp((scene.textY ?? 0) + 0.02, -0.35, 0.35),
  };

  if (scene.camera !== 'static') notes.push('kamera → statyczna');

  return {
    sceneId: scene.id,
    patch,
    severity,
    notes: Array.from(new Set(notes)),
  };
}

export interface ReframePlan {
  plans: ReframeScenePlan[];
  /** Sceny, które po kadrowaniu i tak wypadają poza pion. */
  atRisk: string[];
}

/** Plan dla całego odcinka. */
export function planEpisodeReframe(episode: Episode): ReframePlan {
  const plans = episode.scenes.map(planSceneReframe);
  return {
    plans,
    atRisk: plans.filter((plan) => plan.severity === 'cropped').map((plan) => plan.sceneId),
  };
}

/** Nakłada plan na odcinek — nowy obiekt, oryginał nietknięty. */
export function applyReframePlan(episode: Episode, plan: ReframePlan = planEpisodeReframe(episode)): Episode {
  const bySceneId = new Map(plan.plans.map((entry) => [entry.sceneId, entry.patch]));
  return {
    ...episode,
    updatedAt: Date.now(),
    scenes: episode.scenes.map((scene) => {
      const patch = bySceneId.get(scene.id);
      return patch ? { ...scene, ...patch } : scene;
    }),
  };
}

/** Krótki opis do UI. */
export function describeReframePlan(plan: ReframePlan): string {
  const changed = plan.plans.filter((entry) => entry.notes.length > 0).length;
  if (changed === 0) return 'Kadr już pasuje do pionu';
  const risk = plan.atRisk.length > 0 ? `, ${plan.atRisk.length} scen do sprawdzenia` : '';
  return `Przestawiono ${changed} z ${plan.plans.length} scen${risk}`;
}
