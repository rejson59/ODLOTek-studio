import type { ThumbnailConfig } from '../types/studio';

/**
 * A/B miniatur (#22).
 *
 * Miniaturę ogląda się 2 sekundy na telefonie, więc różnica między wariantami
 * musi być widoczna od razu: inny tytuł na wierzchu vs. na dole, kontrast
 * zamiast zgadywania koloru, większa twarz. Tutaj generujemy wariant B z
 * aktualnego configu — bez ruszania oryginału, żeby można było wrócić.
 */

export type ThumbnailVariantId = 'A' | 'B';

export interface ThumbnailVariant {
  id: ThumbnailVariantId;
  label: string;
  /** Krótka charakterystyka wariantu — co go odróżnia. */
  angle: string;
  config: ThumbnailConfig;
}

/** Odwrotny kolor czytelny na tle (kontrast dla tytułu). */
export function contrastTextColor(background: string): string {
  const hex = (background || '').replace('#', '');
  if (hex.length !== 6) return '#ffffff';
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.62 ? '#0d0f13' : '#ffffff';
}

function flipAlign<T extends 'left' | 'center' | 'right'>(align: T | undefined): 'left' | 'center' | 'right' {
  if (align === 'left') return 'right';
  if (align === 'right') return 'left';
  return 'center';
}

/** Wariant B: mocniejszy kontrast, tytuł po drugiej stronie, większa twarz. */
export function makeVariantB(config: ThumbnailConfig): ThumbnailConfig {
  const bg = config.bgColor;
  const bg2 = config.bgColor2;
  const titleSize = typeof config.titleSize === 'number' ? config.titleSize : 120;
  return {
    ...config,
    bgColor: bg2 || bg,
    bgColor2: bg || bg2,
    titleAlign: flipAlign(config.titleAlign),
    titleColor: contrastTextColor(bg),
    titleSize: Math.min(220, Math.round(titleSize * 1.12)),
    mainScale: Math.min(1.6, Math.round((config.mainScale ?? 1) * 1.12 * 100) / 100),
  };
}

export function buildVariants(config: ThumbnailConfig): ThumbnailVariant[] {
  return [
    {
      id: 'A',
      label: 'A',
      angle: 'Twój układ — tytuł i kolory jak ustawione',
      config,
    },
    {
      id: 'B',
      label: 'B',
      angle: 'Kontrast + tytuł po drugiej stronie + większa twarz',
      config: makeVariantB(config),
    },
  ];
}

export function findVariant(
  variants: ThumbnailVariant[],
  id: ThumbnailVariantId
): ThumbnailVariant | null {
  return variants.find((variant) => variant.id === id) ?? null;
}

/** Ile pól różni warianty — jeśli 0, „B” było identyczne i nie ma czego testować. */
export function variantDelta(a: ThumbnailConfig, b: ThumbnailConfig): string[] {
  const changed: string[] = [];
  const keys: Array<keyof ThumbnailConfig> = ['bgColor', 'bgColor2', 'titleAlign', 'titleColor', 'titleSize', 'mainScale'];
  for (const key of keys) {
    if (a[key] !== b[key]) changed.push(String(key));
  }
  return changed;
}

export interface VariantResult {
  /** Który wariant wygrał (klik widza / statystyki YouTube). */
  winner: ThumbnailVariantId;
  /** CTR wygranego w procentach (0..100). */
  winnerCtr: number;
  /** CTR przegranego — do policzenia różnicy. */
  loserCtr: number;
  pickedAt: number;
  /** Ile wyświetleń mieliśmy w chwili wyboru (kontekst, nie warunek). */
  impressions?: number;
}

export const THUMB_AB_KEY = 'odlotek.thumbnailAB.v1';
export const MAX_RESULTS = 100;

/** Zapis wyniku testu — historia per odcinek, bez limitu na odcinek. */
export function recordResult(
  list: Array<{ episodeId: string; result: VariantResult }>,
  episodeId: string,
  result: VariantResult
): Array<{ episodeId: string; result: VariantResult }> {
  if (!episodeId) return list;
  return [{ episodeId, result }, ...list].slice(0, MAX_RESULTS);
}

export function resultsForEpisode(
  list: Array<{ episodeId: string; result: VariantResult }>,
  episodeId: string
): VariantResult[] {
  return list.filter((entry) => entry.episodeId === episodeId).map((entry) => entry.result);
}

/** Różnica CTR w punktach procentowych (wygrany − przegrany). */
export function ctrUplift(result: VariantResult): number {
  return Math.round((result.winnerCtr - result.loserCtr) * 10) / 10;
}

/** Czytelne podsumowanie: „B +2,4 p.p. CTR”. */
export function describeResult(result: VariantResult): string {
  const uplift = ctrUplift(result);
  const sign = uplift > 0 ? '+' : '';
  return `${result.winner} ${sign}${uplift.toLocaleString('pl-PL')} p.p. CTR (${result.winnerCtr}% vs ${result.loserCtr}%)`;
}

export function loadResults(): Array<{ episodeId: string; result: VariantResult }> {
  try {
    const raw = localStorage.getItem(THUMB_AB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry) =>
          entry &&
          typeof entry.episodeId === 'string' &&
          entry.result &&
          (entry.result.winner === 'A' || entry.result.winner === 'B')
      )
      .slice(0, MAX_RESULTS);
  } catch {
    return [];
  }
}

export function persistResults(list: Array<{ episodeId: string; result: VariantResult }>): void {
  try {
    localStorage.setItem(THUMB_AB_KEY, JSON.stringify(list.slice(0, MAX_RESULTS)));
  } catch {
    /* brak miejsca — wyniki zostają w pamięci sesji */
  }
}
