import type { CharacterConfig, Episode } from '../types/studio';

/**
 * Szablony serii (#17) i duplikat sezonu (#18).
 *
 * Serial nagrywa się w jednym formacie: ten sam pion/poziom, ten sam styl napisów,
 * ta sama obsada, to samo intro. Szablon serii trzyma te ustawienia, żeby nie
 * klikać ich w każdym nowym odcinku. „Duplikat sezonu” bierze wszystkie odcinki
 * jednej serii i robi z nich nowy sezon (nowe id, nowe tytuły, bez nagrań).
 */

export interface SeriesDefaults {
  aspectRatio: Episode['aspectRatio'];
  subtitleStyle: Episode['subtitleStyle'];
  bgmId: Episode['bgmId'];
  bgmVolume: number;
  bgmDucking: boolean;
  boilEnabled: boolean;
  includeIntro: boolean;
  includeOutro: boolean;
  outroText: string;
  demoVoiceMode: Episode['demoVoiceMode'];
  /** Obsada, która ma być domyślnie dostępna w odcinkach serii. */
  characterIds: string[];
  /** Prefiks tytułu, np. „MENEL #”. */
  titlePrefix?: string;
}

export interface SeriesTemplate {
  id: string;
  name: string;
  createdAt: number;
  defaults: SeriesDefaults;
}

export const SERIES_TEMPLATES_KEY = 'odlotek.seriesTemplates.v1';
export const MAX_SERIES_TEMPLATES = 12;
export const MAX_SERIES_NAME = 40;

/** Zbiera ustawienia serii z odcinka i obsady. */
export function captureSeriesDefaults(episode: Episode, characters: CharacterConfig[]): SeriesDefaults {
  return {
    aspectRatio: episode.aspectRatio,
    subtitleStyle: episode.subtitleStyle,
    bgmId: episode.bgmId,
    bgmVolume: episode.bgmVolume,
    bgmDucking: episode.bgmDucking,
    boilEnabled: episode.boilEnabled,
    includeIntro: episode.includeIntro,
    includeOutro: episode.includeOutro,
    outroText: episode.outroText,
    demoVoiceMode: episode.demoVoiceMode,
    characterIds: characters.map((character) => character.id),
  };
}

export function createSeriesTemplate(
  name: string,
  episode: Episode,
  characters: CharacterConfig[],
  now = Date.now()
): SeriesTemplate {
  return {
    id: `series-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim().slice(0, MAX_SERIES_NAME) || 'Moja seria',
    createdAt: now,
    defaults: captureSeriesDefaults(episode, characters),
  };
}

export function addSeriesTemplate(list: SeriesTemplate[], template: SeriesTemplate): SeriesTemplate[] {
  const name = template.name.toLowerCase();
  const withoutSame = list.filter((item) => item.name.toLowerCase() !== name);
  return [template, ...withoutSame].slice(0, MAX_SERIES_TEMPLATES);
}

export function removeSeriesTemplate(list: SeriesTemplate[], id: string): SeriesTemplate[] {
  return list.filter((template) => template.id !== id);
}

export function findSeriesTemplate(list: SeriesTemplate[], id: string | null | undefined): SeriesTemplate | null {
  if (!id) return null;
  return list.find((template) => template.id === id) ?? null;
}

/** Ustawienia serii nałożone na nowy/istniejący odcinek (bez scen i tytułu). */
export function applySeriesDefaults(episode: Episode, defaults: SeriesDefaults): Episode {
  return {
    ...episode,
    aspectRatio: defaults.aspectRatio,
    subtitleStyle: defaults.subtitleStyle,
    bgmId: defaults.bgmId,
    bgmVolume: defaults.bgmVolume,
    bgmDucking: defaults.bgmDucking,
    boilEnabled: defaults.boilEnabled,
    includeIntro: defaults.includeIntro,
    includeOutro: defaults.includeOutro,
    outroText: defaults.outroText,
    demoVoiceMode: defaults.demoVoiceMode,
    updatedAt: Date.now(),
  };
}

/** Tytuł z prefiksem serii: „MENEL #” + „bilet” → „MENEL #bilet”. */
export function titleWithPrefix(title: string, prefix: string | undefined): string {
  const clean = (title ?? '').trim();
  const cleanPrefix = (prefix ?? '').trim();
  if (!cleanPrefix) return clean;
  if (clean.toLocaleLowerCase('pl-PL').startsWith(cleanPrefix.toLocaleLowerCase('pl-PL'))) return clean;
  return `${cleanPrefix}${clean}`;
}

export interface SeasonDuplicateResult {
  episodes: Episode[];
  created: Episode[];
  count: number;
}

/**
 * Duplikat sezonu (#18): kopiuje wybrane odcinki pod nowy sezon.
 * - nowe `id` (sufiks sezonu), nowe `id` scen,
 * - **bez nagrań** (`audioId` zdjęte — inaczej dwa odcinki dzieliłyby ten sam plik),
 * - tytuł z sufiksem („ — sezon 2”), `published` zdjęte, `updatedAt` świeży.
 */
export function duplicateSeason(
  episodes: Episode[],
  episodeIds: string[],
  seasonLabel: string,
  now = Date.now()
): SeasonDuplicateResult {
  const targets = new Set(episodeIds);
  const suffix = (seasonLabel ?? '').trim().slice(0, 24) || 'kopia';
  const stamp = now.toString(36);
  const created: Episode[] = episodes
    .filter((episode) => targets.has(episode.id))
    .map((episode, index) => ({
      ...episode,
      id: `${episode.id}-${suffix.toLowerCase().replace(/\s+/g, '-')}-${stamp}-${index}`,
      title: `${episode.title} — ${suffix}`,
      published: undefined,
      updatedAt: now,
      scenes: episode.scenes.map((scene, sceneIndex) => ({
        ...scene,
        id: `${scene.id}-${stamp}-${sceneIndex}`,
        audioId: undefined,
        audioDurationSec: undefined,
        audioWaveform: undefined,
        audioTrimStart: undefined,
        audioTrimEnd: undefined,
      })),
    }));
  return { episodes: [...episodes, ...created], created, count: created.length };
}

/** Odcinki jednej serii — po prefiksie tytułu (bez osobnego pola w danych). */
export function episodesOfSeries(episodes: Episode[], prefix: string): Episode[] {
  const clean = (prefix ?? '').trim().toLocaleLowerCase('pl-PL');
  if (!clean) return [];
  return episodes.filter((episode) => episode.title.toLocaleLowerCase('pl-PL').startsWith(clean));
}

export function loadSeriesTemplates(): SeriesTemplate[] {
  try {
    const raw = localStorage.getItem(SERIES_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          item.defaults &&
          typeof item.defaults === 'object'
      )
      .slice(0, MAX_SERIES_TEMPLATES);
  } catch {
    return [];
  }
}

export function persistSeriesTemplates(list: SeriesTemplate[]): void {
  try {
    localStorage.setItem(SERIES_TEMPLATES_KEY, JSON.stringify(list.slice(0, MAX_SERIES_TEMPLATES)));
  } catch {
    /* brak miejsca — szablony zostają w pamięci sesji */
  }
}
