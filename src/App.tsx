import { studioCharacterStyle } from './lib/characterStyle';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Clapperboard, ExternalLink, FileText, Image as ImageIcon, Inbox, KeyRound, LogOut, MoreVertical, Palette, RotateCcw, Users } from 'lucide-react';
import {
  DEFAULT_BRANDING,
  DEFAULT_CHARACTERS,
  DEFAULT_EPISODES,
  DEFAULT_THUMBNAIL,
} from './data/presets';
import type {
  BrandingConfig,
  CharacterConfig,
  Emotion,
  Episode,
  Scene,
  StudioTabId,
  ThumbnailConfig,
} from './types/studio';
import { StudioTab } from './components/StudioTab';
import { CharactersTab } from './components/CharactersTab';
import { ThumbnailTab } from './components/ThumbnailTab';
import { BrandingTab } from './components/BrandingTab';
import { EpisodesTab } from './components/EpisodesTab';
import { StoriesInboxTab, type SubmittedStory } from './components/StoriesInboxTab';
import { ScreenplayEditor } from './components/ScreenplayEditor';
import {
  createMmaZuliAutobusEpisode,
  createPajaczekLopataEpisode,
  PAJACZEK_LOPATA_EPISODE_ID,
} from './data/featuredEpisodes';
import { createNajdrozszaWyplataEpisode } from './data/najdrozszaWyplataEpisode';
import { createKrakowMonteCassinoEpisode } from './data/krakowMonteCassinoEpisode';
import { KRAKOW_CAST } from './data/krakowCast';
import {
  createCoJestNajszybszeEpisode,
  CO_JEST_NAJSZYBSZE_EPISODE_ID,
} from './data/coJestNajszybszeEpisode';
import { CloudSyncMenu, type CloudSyncState } from './components/CloudSyncMenu';
import { DesktopUpdateMenu } from './components/DesktopUpdateMenu';
import { useConfirm } from './components/ConfirmDialog';
import { TikTokRenameReminder } from './components/TikTokRenameReminder';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { AppDock } from './components/AppDock';
import { fitSceneDurationsToRecordings } from './lib/sceneTiming';
import { removeAudioBlob } from './lib/audioStore';
import { getSafeActiveEpisodeId, removeRetiredDemoEpisodes } from './lib/episodePolicy';
import {
  collectReferencedAudioIds,
  deleteAudioFromCloud,
  fetchCloudWorkspace,
  fetchWorkspaceSnapshot,
  getLastSyncedRevision,
  listWorkspaceSnapshots,
  pushCloudWorkspace,
  setLastSyncedRevision,
  syncAudioBlobs,
  MAX_AUDIO_BYTES,
  uploadAudioToCloud,
} from './lib/cloudSync';

const STORAGE_KEYS = {
  characters: 'odlotek_v1_characters',
  episodes: 'odlotek_v1_episodes',
  activeEp: 'odlotek_v1_active_ep',
  thumbnail: 'odlotek_v1_thumbnail',
  branding: 'odlotek_v1_branding',
  mergedIds: 'odlotek_v1_merged_builtin_ids',
  polishRev: 'odlotek_v1_polish_rev',
};

const CURRENT_POLISH_REV = 32;
const RETIRED_MMA_CAST_IDS = new Set([
  'mma-ziomek', 'mma-ziomek-crowned', 'mma-kierowca', 'mma-menel-1',
  'mma-maks', 'mma-trenerka-nela', 'mma-dawid',
]);
const SUPERSEDED_AUTHORED_EPISODE_IDS = new Set(['ep-mma-pierwszy-dzwonek', 'ep-pajaczek-wspollokator']);

function episodeCharacterIds(episodes: Episode[]): Set<string> {
  return new Set(
    episodes.flatMap((episode) =>
      episode.scenes.flatMap((scene) => [
        ...(scene.speakerId === 'narrator' ? [] : [scene.speakerId]),
        ...scene.extras.map((extra) => extra.characterId),
      ])
    )
  );
}

/** Source-grounded episode library: authored productions remain explicitly tied to inbox submissions. */
function applyRev24EpisodeLibrary(
  episodes: Episode[],
  characters: CharacterConfig[],
  mergedIds: Set<string> = new Set()
) {
  const withoutSuperseded = episodes.filter((episode) => !SUPERSEDED_AUTHORED_EPISODE_IDS.has(episode.id));
  const freshEpisodes = [
    createMmaZuliAutobusEpisode(),
    createPajaczekLopataEpisode(),
    createNajdrozszaWyplataEpisode(),
  ];
  const missing = freshEpisodes.filter(
    (fresh) => !withoutSuperseded.some((episode) => episode.id === fresh.id) && !mergedIds.has(`ep:${fresh.id}`)
  );
  const nextEpisodes = missing.length ? [...missing, ...withoutSuperseded] : withoutSuperseded;
  const referenced = episodeCharacterIds(nextEpisodes);
  const nextCharacters = characters.filter(
    (character) => !RETIRED_MMA_CAST_IDS.has(character.id) || referenced.has(character.id)
  );
  const existing = new Set(nextCharacters.map((character) => character.id));
  DEFAULT_CHARACTERS
    .filter((character) => referenced.has(character.id) && !existing.has(character.id))
    .forEach((character) => nextCharacters.push(character));
  return {
    episodes: nextEpisodes,
    characters: nextCharacters,
    changed: missing.length > 0 || withoutSuperseded.length !== episodes.length || nextCharacters.length !== characters.length,
  };
}

/** Rev 26: direct the submitted spider story as visible arrivals, silk descents, and corner returns while preserving its cute mascot and speech split. */
function applyRev26SpiderStoryDirection(
  episodes: Episode[],
  characters: CharacterConfig[],
  mergedIds: Set<string> = new Set()
) {
  const base = applyRev24EpisodeLibrary(episodes, characters, mergedIds);
  let changed = base.changed;
  const nextEpisodes = base.episodes.map((episode) => {
    if (episode.id !== PAJACZEK_LOPATA_EPISODE_ID) return episode;
    // Do not silently discard a creator's recorded performance. The current authored Spider project is silent,
    // so it receives the requested scene split and exact lip-sync mapping on this revision.
    if (episode.scenes.some((scene) => Boolean(scene.audioId))) return episode;
    changed = true;
    return { ...createPajaczekLopataEpisode(), published: episode.published };
  });
  const referenced = episodeCharacterIds(nextEpisodes);
  const spiderPreset = DEFAULT_CHARACTERS.find((character) => character.id === 'pajaczek-mietek');
  const nextCharacters = base.characters.map((character) =>
    character.id === 'pajaczek-mietek' && spiderPreset ? { ...spiderPreset } : character
  );
  const existing = new Set(nextCharacters.map((character) => character.id));
  DEFAULT_CHARACTERS
    .filter((character) => referenced.has(character.id) && !existing.has(character.id))
    .forEach((character) => {
      nextCharacters.push(character);
      changed = true;
    });
  return { episodes: nextEpisodes, characters: nextCharacters, changed };
}


/** Rev 27: remove legacy procedural sound-effect cues from all local and cloud episodes. */
function stripLegacySoundEffects(episodes: Episode[]) {
  let changed = false;
  const cleanedEpisodes = episodes.map((episode) => {
    let episodeChanged = false;
    const cleanedScenes = episode.scenes.map((scene) => {
      const legacyScene = scene as Scene & { sfx?: unknown };
      if (!Object.prototype.hasOwnProperty.call(legacyScene, 'sfx')) return scene;
      const { sfx: _removedSoundEffects, ...cleanScene } = legacyScene;
      changed = true;
      episodeChanged = true;
      return cleanScene as Scene;
    });
    return episodeChanged ? { ...episode, scenes: cleanedScenes } : episode;
  });
  return { episodes: cleanedEpisodes, changed };
}

function applyRev27NoSoundEffects(
  episodes: Episode[],
  characters: CharacterConfig[],
  mergedIds: Set<string> = new Set()
) {
  const base = applyRev26SpiderStoryDirection(episodes, characters, mergedIds);
  const stripped = stripLegacySoundEffects(base.episodes);
  return { episodes: stripped.episodes, characters: base.characters, changed: base.changed || stripped.changed };
}

/**
 * Rev 29 przy nagranych scenach: reżyseria bierze kadr, tło, nakładki, kamerę
 * i bannery, ale NIGDY nie dotyka tego, co zrobił twórca — słów, mówcy,
 * nagrania (audioId + przycięcia + waveform) ani jego notatek.
 * Dzięki temu można nagrywać na starym studiu i po deployu dostać nową oprawę.
 */
function mergeDirectedSceneKeepingAudio(existing: Scene, directed: Scene): Scene {
  const recorded = Boolean(existing.audioId);
  return {
    ...directed,
    speakerId: existing.speakerId,
    text: existing.text,
    collabNote: existing.collabNote,
    ...(recorded
      ? {
          audioId: existing.audioId,
          audioDurationSec: existing.audioDurationSec,
          audioTrimStart: existing.audioTrimStart,
          audioTrimEnd: existing.audioTrimEnd,
          audioWaveform: existing.audioWaveform,
          voiceEffects: existing.voiceEffects,
          // Tempo i pauzy dobrane pod własny głos zostają.
          durationSec: existing.durationSec,
          pauseAfterSec: existing.pauseAfterSec,
        }
      : {}),
  };
}

/** Rev 29: poprawiona reżyseria „Co jest najszybsze?” — te same teksty i ID scen,
 *  nowe kamery/nakładki/bannery/muzyka i większe postacie w 9:16.
 *  Nagrania twórcy nigdy nie są nadpisywane (jak w Rev 26). */
function applyRev29NajszybszeDirection(
  episodes: Episode[],
  characters: CharacterConfig[],
  mergedIds: Set<string> = new Set()
) {
  const base = applyRev27NoSoundEffects(episodes, characters, mergedIds);
  let changed = base.changed;
  const nextEpisodes = base.episodes.map((episode) => {
    if (episode.id !== CO_JEST_NAJSZYBSZE_EPISODE_ID) return episode;
    const directed = createCoJestNajszybszeEpisode();
    changed = true;

    // Właściciel mógł już nagrać część (albo całość) na starym studiu —
    // wtedy reżyseria aktualizuje tylko WYGLĄD ujęć, a audio zostaje.
    if (episode.scenes.some((scene) => Boolean(scene.audioId))) {
      const remaining = new Map(episode.scenes.map((scene) => [scene.id, scene]));
      const mergedScenes = directed.scenes.map((scene) => {
        const existing = remaining.get(scene.id);
        if (!existing) return scene;
        remaining.delete(scene.id);
        return mergeDirectedSceneKeepingAudio(existing, scene);
      });
      // Sceny dodane ręcznie przez twórcę (nie ma ich w produkcji) zostają na końcu,
      // żeby migracja nigdy nie skasowała jego pracy.
      mergedScenes.push(...episode.scenes.filter((scene) => remaining.has(scene.id)));
      return {
        ...episode,
        bgmId: directed.bgmId,
        bgmVolume: directed.bgmVolume,
        bgmDucking: directed.bgmDucking,
        subtitleStyle: directed.subtitleStyle,
        boilEnabled: directed.boilEnabled,
        includeIntro: directed.includeIntro,
        includeOutro: directed.includeOutro,
        outroText: directed.outroText,
        demoVoiceMode: directed.demoVoiceMode,
        scenes: mergedScenes,
      };
    }

    return {
      ...directed,
      published: episode.published,
      ...(episode.notes?.trim() ? { notes: episode.notes } : {}),
    };
  });
  const referenced = episodeCharacterIds(nextEpisodes);
  const nextCharacters = [...base.characters];
  const existing = new Set(nextCharacters.map((character) => character.id));
  DEFAULT_CHARACTERS
    .filter((character) => referenced.has(character.id) && !existing.has(character.id))
    .forEach((character) => {
      nextCharacters.push(character);
      changed = true;
    });
  return { episodes: nextEpisodes, characters: nextCharacters, changed };
}

/**
 * Rev 30: odcinek „2,50 zł, odrzutowiec i klasztor w Krakowie” (23 ujęcia).
 *
 * Zasada jest ta sama, co przy poprzednich produkcjach: odcinek dodajemy TYLKO
 * raz i tylko wtedy, gdy go nie ma. Nie nadpisujemy nagrań, tekstów, cięć ani
 * notatek twórcy — jeśli zdążył go nagrać i poprawić, jego wersja zostaje.
 * Dokładamy też nową obsadę odcinka (Andrzej, LeBron, hejnalista, budowlańcy,
 * gapiowie), zachowując ewentualne edycje wyglądu zapisane przez właściciela.
 */
function applyRev30KrakowEpisode(
  episodes: Episode[],
  characters: CharacterConfig[],
  mergedIds: Set<string> = new Set()
) {
  const base = applyRev29NajszybszeDirection(episodes, characters, mergedIds);
  let changed = base.changed;
  const directed = createKrakowMonteCassinoEpisode();
  const alreadyThere = base.episodes.some((episode) => episode.id === directed.id);
  let nextEpisodes = base.episodes;
  if (!alreadyThere && !mergedIds.has(`ep:${directed.id}`)) {
    // Nowy odcinek ląduje na początku listy, żeby był widoczny od razu po deployu.
    nextEpisodes = [directed, ...base.episodes];
    changed = true;
  }
  const referenced = episodeCharacterIds(nextEpisodes);
  const nextCharacters = [...base.characters];
  const existing = new Set(nextCharacters.map((character) => character.id));
  KRAKOW_CAST
    .filter((character) => referenced.has(character.id) && !existing.has(character.id))
    .forEach((character) => {
      nextCharacters.push(character);
      changed = true;
    });
  return { episodes: nextEpisodes, characters: nextCharacters, changed };
}

/**
 * Rev 31: wersja 1:1 scenariusza „Jak powstało Monte Casino”.
 *
 * Właściciel odrzucił poprzednie, 23-ujęciowe opracowanie, więc ta migracja —
 * inaczej niż wszystkie pozostałe — PODMIENIA cały odcinek, jeśli w bibliotece
 * wciąż siedzi stara wersja (inna liczba ujęć albo inny tytuł). Każdy inny
 * odcinek, nagrania, cięcia i notatki twórcy zostają nietknięte.
 */
function applyRev31KrakowScript(
  episodes: Episode[],
  characters: CharacterConfig[],
  mergedIds: Set<string> = new Set()
) {
  const base = applyRev30KrakowEpisode(episodes, characters, mergedIds);
  let changed = base.changed;
  const directed = createKrakowMonteCassinoEpisode();
  let nextEpisodes = base.episodes;
  const index = nextEpisodes.findIndex((episode) => episode.id === directed.id);
  if (mergedIds.has(`ep:${directed.id}`)) {
    // Właściciel usunął odcinek z biblioteki — szanujemy tę decyzję.
  } else if (index < 0) {
    nextEpisodes = [directed, ...nextEpisodes];
    changed = true;
  } else {
    const current = nextEpisodes[index];
    // Nigdy nie podmieniamy wersji, do której właściciel już nagrał głos.
    if (current.scenes.some((scene) => scene.audioId)) return base;
    if (current.scenes.length !== directed.scenes.length || current.title !== directed.title) {
      nextEpisodes = [...nextEpisodes];
      nextEpisodes[index] = { ...directed, updatedAt: Date.now() };
      changed = true;
    }
  }
  // Obsada: dokładamy tylko brakujące postacie, nie nadpisując wyglądu twórcy.
  const referenced = episodeCharacterIds(nextEpisodes);
  const nextCharacters = [...base.characters];
  const existing = new Set(nextCharacters.map((character) => character.id));
  KRAKOW_CAST
    .filter((character) => referenced.has(character.id) && !existing.has(character.id))
    .forEach((character) => {
      nextCharacters.push(character);
      changed = true;
    });
  return { episodes: nextEpisodes, characters: nextCharacters, changed };
}

/**
 * Rev 32: runda QA wizualnej odcinka krakowskiego.
 *
 * Poprawki (skala i grunt bohaterów, zdjęciowe monety i bułka, chód „kaczką”,
 * chwyt wajchy, najazd kamerą zamiast skalowania automatu, dziesięć ekip w tle,
 * waląca się wieża hejnalisty, broda LeBrona bez „uśmiechu”, ręka na uchwycie
 * bramy, zamiana stron w finale) siedzą w kodzie scen, więc wersja z biblioteki
 * musi zostać podmieniona. Jak w Rev 31 — tylko odcinek krakowski, tylko gdy
 * różni się od świeżej wersji; nagrania, cięcia i notatki zostają.
 */
function applyRev32KrakowQa(
  episodes: Episode[],
  characters: CharacterConfig[],
  mergedIds: Set<string> = new Set()
) {
  const base = applyRev31KrakowScript(episodes, characters, mergedIds);
  const directed = createKrakowMonteCassinoEpisode();
  let nextEpisodes = base.episodes;
  const index = nextEpisodes.findIndex((episode) => episode.id === directed.id);
  if (mergedIds.has(`ep:${directed.id}`) || index < 0) {
    return { episodes: nextEpisodes, characters: base.characters, changed: base.changed };
  }
  const current = nextEpisodes[index];
  if (current.scenes.some((scene) => scene.audioId)) return base;
  const sameScenes =
    current.scenes.length === directed.scenes.length &&
    current.scenes.every((scene, i) => {
      const fresh = directed.scenes[i];
      return (
        scene.id === fresh.id &&
        scene.text === fresh.text &&
        scene.background === fresh.background &&
        scene.camera === fresh.camera &&
        JSON.stringify(scene.extras ?? []) === JSON.stringify(fresh.extras ?? [])
      );
    });
  if (sameScenes) {
    return { episodes: nextEpisodes, characters: base.characters, changed: base.changed };
  }
  nextEpisodes = [...nextEpisodes];
  nextEpisodes[index] = { ...directed, updatedAt: Date.now() };
  return { episodes: nextEpisodes, characters: base.characters, changed: true };
}

/** One-time non-destructive Rev 14 upgrade: swap casual friendly 'laugh' (XD) smiles to new 'smile' (:D), keeping su50 mega-laugh XD and NEVER touching user recordings/pitch/text! */
function applyRev14SmileMigration(eps: Episode[]): Episode[] {
  const sushiSmileSpeakers = new Set(['su5', 'su29']);
  const sushiSmileExtras = new Set(['su1', 'su4', 'su5', 'su10', 'su23', 'su28', 'su36']);
  return eps.map((ep) => {
    if (ep.id === 'ep-sushi-main') {
      return {
        ...ep,
        scenes: ep.scenes.map((sc) => {
          let changed = false;
          let emotion = sc.emotion;
          let voiceNote = sc.voiceNote;
          let extras = sc.extras;
          if (sushiSmileSpeakers.has(sc.id) && sc.emotion === 'laugh') {
            emotion = 'smile';
            changed = true;
          }
          if (sc.id === 'su29' && typeof sc.voiceNote === 'string' && /Zuzi|Maj/i.test(sc.voiceNote)) {
            voiceNote = 'Zbliżenie na Koleżankę 2 (ciepły, entuzjastyczny głos — zostaje na swoim miejscu!)';
            changed = true;
          }
          if (sushiSmileExtras.has(sc.id) && sc.extras?.some((ex) => ex.emotion === 'laugh')) {
            extras = sc.extras.map((ex) =>
              ex.emotion === 'laugh' ? { ...ex, emotion: 'smile' as Emotion } : ex
            );
            changed = true;
          }
          return changed ? { ...sc, emotion, voiceNote, extras } : sc;
        }),
      };
    }
    return ep;
  });
}

/** One-time non-destructive Rev 15 character polish: tighten Ziomek's lean V-taper waist (pairs with bigger jacked athletic arms!). */
function applyRev15CharactersMigration(chars: CharacterConfig[]): CharacterConfig[] {
  return chars.map((ch) => {
    if (
      ch.id === 'ziomek' &&
      ch.bodyShape === 'athletic' &&
      ch.widthScale >= 1.06 &&
      ch.widthScale <= 1.12
    ) {
      return { ...ch, widthScale: 0.96, heightScale: 1.06 };
    }
    return ch;
  });
}

/** One-time non-destructive Rev 15 episode polish: replace white backgrounds, fix prop continuity (giant-sushi, mini-sushi, mikrofon), enable dip-and-eat / stuff-mouth / hover-mouth animations — NEVER touches recordings, trims, dialogue text, or voice presets! */
function applyRev15EpisodesMigration(eps: Episode[]): Episode[] {
  return eps.map((ep) => {
    if (ep.id === 'ep-sushi-main') {
      return {
        ...ep,
        scenes: ep.scenes.map((sc) => {
          const noProp = !sc.prop || sc.prop.id === 'none';
          if (sc.id === 'su7' && sc.background === 'solid-white') {
            return {
              ...sc,
              background: 'solid-purple',
              voiceNote:
                typeof sc.voiceNote === 'string'
                  ? sc.voiceNote.replace(/czysta biała plansza/i, 'wyrazista fioletowa plansza')
                  : sc.voiceNote,
            };
          }
          if (sc.id === 'su25' && sc.background === 'solid-white') {
            return { ...sc, background: 'solid-blue' };
          }
          if (sc.id === 'su26' && noProp) {
            return {
              ...sc,
              armPose: 'hold',
              prop: { id: 'mini-sushi', x: 0.46, y: 0.56, scale: 0.9, rotation: -12, stickerOutline: false, anchor: 'hand' },
            };
          }
          if (sc.id === 'su27' && noProp) {
            return {
              ...sc,
              armPose: 'hold',
              prop: { id: 'mini-sushi', x: 0.64, y: 0.54, scale: 0.96, rotation: -8, stickerOutline: false, anchor: 'hand' },
            };
          }
          if (sc.id === 'su30' && (!sc.prop?.action || sc.prop.action === 'none')) {
            if (noProp || sc.prop?.id === 'soy-sauce' || sc.prop?.id === 'mini-sushi') {
              return {
                ...sc,
                armPose: 'hold',
                prop: {
                  id: 'mini-sushi',
                  x: sc.prop?.x ?? 0.56,
                  y: sc.prop?.y ?? 0.64,
                  scale: 0.94,
                  rotation: -3,
                  stickerOutline: false,
                  anchor: 'hand',
                  action: 'dip-and-eat',
                },
              };
            }
          }
          if (sc.id === 'su43' && noProp) {
            return {
              ...sc,
              armPose: 'hold',
              prop: { id: 'giant-sushi', x: 0.46, y: 0.56, scale: 0.8, rotation: -6, stickerOutline: false, anchor: 'hand' },
            };
          }
          if (sc.id === 'su45') {
            let next = sc;
            if (next.background === 'solid-white') {
              next = {
                ...next,
                background: 'solid-cyan',
                voiceNote:
                  typeof next.voiceNote === 'string'
                    ? next.voiceNote.replace(/\s*\(białe tło!\)/i, ' (nadal z wielką rolką w ręku!)')
                    : next.voiceNote,
              };
            }
            if (!next.prop || next.prop.id === 'none') {
              next = {
                ...next,
                armPose: 'hold',
                prop: { id: 'giant-sushi', x: 0.64, y: 0.56, scale: 0.84, rotation: 5, stickerOutline: false, anchor: 'hand' },
              };
            }
            return next;
          }
          if (sc.id === 'su47' && sc.prop?.id === 'giant-sushi' && (!sc.prop.action || sc.prop.action === 'none')) {
            return {
              ...sc,
              armPose: 'hold',
              prop: { ...sc.prop, anchor: 'hand', action: 'stuff-mouth' },
            };
          }
          if (sc.id === 'su48' && sc.prop?.id === 'giant-sushi' && (!sc.prop.action || sc.prop.action === 'none')) {
            return {
              ...sc,
              armPose: 'hold',
              prop: { ...sc.prop, anchor: 'hand', action: 'hover-mouth' },
            };
          }
          return sc;
        }),
      };
    }
    return ep;
  });
}

/** One-time non-destructive Rev 16 lottery animation upgrade: give su44 ("wygrał w totka") falling 100 zł banknote rain + growing pile of cash without touching recordings/text! */
function applyRev16EpisodesMigration(eps: Episode[]): Episode[] {
  return eps.map((ep) => {
    if (ep.id !== 'ep-sushi-main') return ep;
    return {
      ...ep,
      scenes: ep.scenes.map((sc) => {
        if (sc.id === 'su44' && sc.prop?.id === 'hajs' && (!sc.prop.action || sc.prop.action === 'none')) {
          return {
            ...sc,
            prop: { ...sc.prop, anchor: 'free', action: 'money-rain' },
          };
        }
        return sc;
      }),
    };
  });
}

/** One-time non-destructive Rev 15 thumbnail boost: upgrade untouched flat purple Sushi default to high-CTR Burst + badge + focus circle (preserving user's custom tweaks/titleSize!). */
function applyRev15ThumbnailMigration(thumb: ThumbnailConfig): ThumbnailConfig {
  const isDefaultSushiFlat =
    thumb.bgType === 'solid' &&
    thumb.bgColor.toLowerCase() === '#8b3dff' &&
    thumb.titleLine1.trim().toUpperCase() === 'ŚLISKIE' &&
    thumb.sticker === 'none';
  if (isDefaultSushiFlat) {
    return {
      ...thumb,
      bgType: 'burst',
      bgColor: '#6d28d9',
      bgColor2: '#ff3d1f',
      propScale: Math.max(thumb.propScale, 1.12),
      sticker: 'circle-arrow',
      badgeText: thumb.badgeText ?? 'WSTYD ROKU!',
      ctrGlow: true,
    };
  }
  const cleanBg = thumb.bgColor.trim().toLowerCase();
  if (cleanBg === '#ffffff' || cleanBg === '#f7f8fa') {
    return { ...thumb, bgColor: '#2b3a55', ctrGlow: thumb.ctrGlow ?? true };
  }
  return thumb.ctrGlow === undefined ? { ...thumb, ctrGlow: true } : thumb;
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadMergedInitialState() {
  const savedChars = readStorage<CharacterConfig[] | null>(STORAGE_KEYS.characters, null);
  const savedEpsRaw = readStorage<Episode[] | null>(STORAGE_KEYS.episodes, null);
  const savedEps = savedEpsRaw ? removeRetiredDemoEpisodes(savedEpsRaw) : null;
  const savedActive = readStorage<string | null>(STORAGE_KEYS.activeEp, null);
  const mergedSeen = new Set<string>(readStorage<string[]>(STORAGE_KEYS.mergedIds, []));

  const prevPolishRev = readStorage<number>(STORAGE_KEYS.polishRev, 0);

  // Merge any newly added built-in characters without overwriting user edits;
  // One-time upgrades: rev 3 fixes horizontal double-mouth noses; rev 7 migrates legacy default hero label to ODLOTek!
  const migratedSavedChars =
    savedChars && prevPolishRev < CURRENT_POLISH_REV
      ? savedChars.map((sc) => {
          let next = sc;
          const builtIn = DEFAULT_CHARACTERS.find((dc) => dc.id === sc.id);
          if (prevPolishRev < 3) {
            if (next.noseStyle === 'pill' || next.noseStyle === 'dash') {
              next = { ...next, noseStyle: builtIn ? builtIn.noseStyle : ('curve' as const) };
            }
            if (builtIn && (next.id === 'laseczka1' || next.id === 'laseczka2') && next.noseStyle === 'none') {
              next = { ...next, noseStyle: builtIn.noseStyle };
            }
          }
          if (prevPolishRev < 7 && next.id === 'odlotek' && /\banon\b/i.test(next.name)) {
            next = { ...next, name: 'ODLOTek' };
          }
          if (prevPolishRev < 9 && next.id === 'baba' && builtIn && next.headgearColor === '#f5b7c8') {
            next = {
              ...next,
              headgearColor: builtIn.headgearColor,
              outfitColor: next.outfitColor === '#b83280' ? builtIn.outfitColor : next.outfitColor,
              outfitAccent: next.outfitAccent === '#ffd1ec' ? builtIn.outfitAccent : next.outfitAccent,
              eyeSpacing: builtIn.eyeSpacing,
              eyeSize: builtIn.eyeSize,
              widthScale: builtIn.widthScale,
              heightScale: builtIn.heightScale,
            };
          }
          if (prevPolishRev < 11 && builtIn) {
            if (next.id === 'ziomek' && next.bodyShape === 'egg' && next.headgear === 'tuft') {
              next = {
                ...next,
                name: next.name === 'Ziomek Kuba' ? builtIn.name : next.name,
                role: builtIn.role,
                bodyShape: builtIn.bodyShape,
                widthScale: builtIn.widthScale,
                heightScale: builtIn.heightScale,
                eyeStyle: builtIn.eyeStyle,
                eyeSpacing: builtIn.eyeSpacing,
                eyeSize: builtIn.eyeSize,
                noseStyle: builtIn.noseStyle,
                browStyle: builtIn.browStyle,
                defaultEmotion: builtIn.defaultEmotion,
                outfit: builtIn.outfit,
                outfitColor: builtIn.outfitColor,
                outfitAccent: builtIn.outfitAccent,
                headgear: builtIn.headgear,
                headgearColor: builtIn.headgearColor,
                defaultVoicePreset: builtIn.defaultVoicePreset,
                demoPitchHz: builtIn.demoPitchHz,
              };
            }
            if (next.id === 'laseczka1' && /Maja/i.test(next.name)) {
              next = { ...next, name: builtIn.name, role: builtIn.role };
            }
            if (next.id === 'laseczka2' && /Zuzia/i.test(next.name)) {
              next = { ...next, name: builtIn.name, role: builtIn.role };
            }
            if (next.id === 'policjant' && next.heightScale === 1.04 && next.widthScale === 1.08) {
              next = { ...next, widthScale: builtIn.widthScale, heightScale: builtIn.heightScale };
            }
          }
          if (prevPolishRev < 15) {
            next = applyRev15CharactersMigration([next])[0];
          }
          return next;
        })
      : savedChars;

  const baseCharacters = migratedSavedChars
    ? [
        ...migratedSavedChars,
        ...DEFAULT_CHARACTERS.filter(
          (dc) => !migratedSavedChars.some((sc) => sc.id === dc.id) && !mergedSeen.has(`char:${dc.id}`)
        ),
      ]
    : DEFAULT_CHARACTERS;

  // One-time non-destructive polish refresh for unrecorded built-in episodes (preserves ANY mic audio or custom episodes!)
  const refreshedSavedEps =
    savedEps && prevPolishRev < CURRENT_POLISH_REV
      ? savedEps.map((se) => {
          const builtIn = DEFAULT_EPISODES.find((de) => de.id === se.id);
          if (!builtIn) return se;
          const hasAnyRecording = se.scenes.some((sc) => Boolean(sc.audioId));
          if (hasAnyRecording) {
            let nextEp = se;
            if (prevPolishRev < 8) {
              // Rev 8: anchor legacy un-anchored built-in props to tables/hands/badges without touching recordings or text!
              nextEp = {
                ...nextEp,
                scenes: nextEp.scenes.map((sc) => {
                  const bSc = builtIn.scenes.find((bs) => bs.id === sc.id);
                  if (!bSc?.prop || !sc.prop || sc.prop.id !== bSc.prop.id || sc.prop.anchor) return sc;
                  return {
                    ...sc,
                    armPose: bSc.prop.anchor === 'hand' && sc.armPose !== 'hold' ? 'hold' : sc.armPose,
                    prop: { ...bSc.prop },
                  };
                }),
              };
            }
            if (prevPolishRev < 10) {
              // Rev 10: soften the sushi scene cue and float narrator solid-* stickers.
              nextEp = {
                ...nextEp,
                scenes: nextEp.scenes.map((sc) => {
                  const bSc = builtIn.scenes.find((bs) => bs.id === sc.id);
                  if (!bSc) return sc;
                  let updated = sc;
                  if (sc.id === 'su21' && updated.emotion === 'angry') {
                    updated = { ...updated, emotion: 'deadpan', armPose: 'shrug', camera: 'static', overlay: 'none' };
                  }
                  if (updated.background.startsWith('solid-') && updated.prop?.anchor === 'badge' && bSc.prop?.anchor === 'free') {
                    updated = { ...updated, prop: { ...updated.prop, anchor: 'free', stickerOutline: true } };
                  }
                  return updated;
                }),
              };
            }
            if (prevPolishRev < 12 && nextEp.id === 'ep-sushi-main') {
              nextEp = {
                ...nextEp,
                scenes: nextEp.scenes.map((sc) =>
                  sc.id === 'su7' && sc.emotion === 'ironic'
                    ? { ...sc, emotion: 'serious' as Emotion }
                    : sc
                ),
              };
            }
            if (prevPolishRev < 14) {
              nextEp = applyRev14SmileMigration([nextEp])[0];
            }
            if (prevPolishRev < 15) {
              nextEp = applyRev15EpisodesMigration([nextEp])[0];
            }
            if (prevPolishRev < 16) {
              nextEp = applyRev16EpisodesMigration([nextEp])[0];
            }
            return nextEp;
          }
          // Preserve user's chosen aspectRatio & subtitleStyle while applying polished framing/backgrounds/cues
          return {
            ...builtIn,
            aspectRatio: se.aspectRatio,
            subtitleStyle: se.subtitleStyle,
            demoVoiceMode: se.demoVoiceMode,
            published: se.published,
          };
        })
      : savedEps;

  // Merge newly added built-in episodes once, preserving user deletions & recordings
  const newBuiltInEps = refreshedSavedEps
    ? DEFAULT_EPISODES.filter(
        (de) => !refreshedSavedEps.some((se) => se.id === de.id) && !mergedSeen.has(`ep:${de.id}`)
      )
    : [];
  const mergedEpisodes = refreshedSavedEps ? [...newBuiltInEps, ...refreshedSavedEps] : DEFAULT_EPISODES;
  // Rev 28 adds a source-bound production for the planned "Najdroższa wypłata w życiu" story.
  // Rev 27 removes legacy sound-effect cues while retaining the source-bound Spider direction and speech split.
  // Rev 29 poprawia reżyserię „Co jest najszybsze?” (bez nadpisywania nagrań).
  // Rev 30 dokłada odcinek krakowski wraz z nową obsadą.
  // Rev 31 podmienia go na wersję 1:1 ze scenariuszem właściciela (24 ujęcia).
  // Rev 32 dokłada poprawki z rundy QA wizualnej (skala, grunt, zdjęciowe rekwizyty).
  // Later user deletions remain respected because this runs only while crossing the revision boundary.
  const rev27Library = prevPolishRev < CURRENT_POLISH_REV
    ? applyRev32KrakowQa(mergedEpisodes, baseCharacters, mergedSeen)
    : { episodes: mergedEpisodes, characters: baseCharacters };
  // Czas ujęcia z nagrania, nie z tekstu: `durationSec` wyliczone z liczby słów
  // rozjeżdżało się z realnym głosem twórcy (napisy i cięcia przyspieszały).
  // Idempotentne — po pierwszym przebiegu nic już nie zmienia.
  const timing = fitSceneDurationsToRecordings(rev27Library.episodes);
  const episodes = timing.episodes;
  const characters = rev27Library.characters;

  // Przy pierwszym uruchomieniu/scaleniu nowy odcinek krakowski otwiera się od razu; starsza, usunięta biblioteka nie jest odtwarzana.
  const hasNewKrakow = !savedEps || newBuiltInEps.some((episode) => episode.id === 'ep-krakow-monte-cassino');
  const hasNewSushi = newBuiltInEps.some((episode) => episode.id === 'ep-sushi-main');
  const activeEpisodeId = hasNewKrakow
    ? 'ep-krakow-monte-cassino'
    : hasNewSushi
      ? 'ep-sushi-main'
      : getSafeActiveEpisodeId(episodes, savedActive);

  // Record all current built-in IDs & polish revision so later edits/deletions stay untouched
  try {
    const allSeen = [
      ...new Set([
        ...mergedSeen,
        ...DEFAULT_CHARACTERS.map((c) => `char:${c.id}`),
        ...DEFAULT_EPISODES.map((e) => `ep:${e.id}`),
      ]),
    ];
    localStorage.setItem(STORAGE_KEYS.mergedIds, JSON.stringify(allSeen));
    localStorage.setItem(STORAGE_KEYS.polishRev, JSON.stringify(CURRENT_POLISH_REV));
  } catch {}

  return { characters, episodes, activeEpisodeId, wasMigratedTo15: prevPolishRev < 15 };
}

interface AppProps {
  onLogout?: () => Promise<void>;
  localDev?: boolean;
}

export const App: React.FC<AppProps> = ({ onLogout, localDev }) => {
  const [initial] = useState(loadMergedInitialState);
  const [tab, setTab] = useState<StudioTabId>('studio');
  const [screenplayStory, setScreenplayStory] = useState<SubmittedStory | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newStoriesCount, setNewStoriesCount] = useState<number>(0);
  const [characters, setCharacters] = useState<CharacterConfig[]>(initial.characters);
  // Special characters retain their own anatomy; regular characters use the minimal silhouette.
  const minimalCharacters = useMemo(() => characters.map(studioCharacterStyle), [characters]);
  const [episodes, setEpisodes] = useState<Episode[]>(initial.episodes);
  const [activeEpisodeId, setActiveEpisodeId] = useState<string>(initial.activeEpisodeId);
  const [thumbnail, setThumbnail] = useState<ThumbnailConfig>(() => {
    const raw = readStorage<ThumbnailConfig>(STORAGE_KEYS.thumbnail, DEFAULT_THUMBNAIL);
    return initial.wasMigratedTo15 ? applyRev15ThumbnailMigration(raw) : raw;
  });
  const [branding, setBranding] = useState<BrandingConfig>(() =>
    readStorage(STORAGE_KEYS.branding, DEFAULT_BRANDING)
  );

  // ---- SUPABASE CLOUD SYNC STATE ----
  const [cloudState, setCloudState] = useState<CloudSyncState>('loading');
  const [cloudRevision, setCloudRevision] = useState<number | null>(() => {
    const r = getLastSyncedRevision();
    return r > 0 ? r : null;
  });
  const [cloudSavedAt, setCloudSavedAt] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const { confirm: confirmDialogConfirm, dialog: confirmDialog } = useConfirm();
  const [cloudAudioCount, setCloudAudioCount] = useState<number>(0);
  const [audioProgress, setAudioProgress] = useState<string | null>(null);

  const cloudReadyRef = useRef(false);
  const skipNextAutoPushRef = useRef(false);
  const cloudRevRef = useRef<number | null>(getLastSyncedRevision() || null);
  const saveTimerRef = useRef<number | null>(null);
  const latestPayloadRef = useRef({
    characters,
    episodes,
    activeEpisodeId,
    thumbnail,
    branding,
  });
  latestPayloadRef.current = { characters, episodes, activeEpisodeId, thumbnail, branding };

  const totalAudioCount = useMemo(
    () => collectReferencedAudioIds(episodes).length,
    [episodes]
  );

  const runAudioSync = useCallback(async (eps: Episode[]) => {
    const needed = collectReferencedAudioIds(eps);
    if (needed.length === 0) {
      setCloudAudioCount(0);
      return;
    }
    try {
      const res = await syncAudioBlobs(eps, (p) => {
        setCloudState('syncing-audio');
        setAudioProgress(`${p.direction === 'up' ? '↑' : '↓'} Audio ${p.done}/${p.total}`);
      });
      setCloudAudioCount(res.cloudCount);

      // Nagrania, których nie dało się wysłać, zostają TYLKO w tej przeglądarce.
      // Użytkownik musi o tym wiedzieć, zanim otworzy projekt na innym urządzeniu.
      const tooLarge = res.skipped.filter((item) => item.reason === 'too-large');
      if (tooLarge.length > 0) {
        const mb = tooLarge
          .map((item) => (item.sizeBytes ? (item.sizeBytes / (1024 * 1024)).toFixed(1) : '?'))
          .join(', ');
        setCloudError(
          `${tooLarge.length === 1 ? 'Nagranie' : `${tooLarge.length} nagrania`} (${mb} MB) ` +
            `przekracza limit ${(MAX_AUDIO_BYTES / (1024 * 1024)).toFixed(1)} MB i jest tylko na tym urządzeniu. ` +
            'Skróć scenę albo wyeksportuj film, żeby nie stracić nagrania.'
        );
      } else if (res.skipped.length === 0) {
        setCloudError((prev) => (prev?.startsWith('Nagranie') || prev?.includes('przekracza limit') ? null : prev));
      }
    } catch {
      // Non-fatal; audio still safely resides in IndexedDB
    } finally {
      setAudioProgress(null);
    }
  }, []);

  const applyRemoteWorkspace = useCallback(
    (data: {
      characters?: CharacterConfig[];
      episodes?: Episode[];
      activeEpisodeId?: string | null;
      thumbnail?: ThumbnailConfig;
      branding?: BrandingConfig;
    }) => {
      skipNextAutoPushRef.current = true;
      if (Array.isArray(data.characters) && data.characters.length > 0) {
        setCharacters(data.characters);
      }
      if (Array.isArray(data.episodes)) {
        const safeEpisodes = removeRetiredDemoEpisodes(data.episodes);
        if (safeEpisodes.length > 0) {
          setEpisodes(safeEpisodes);
          setActiveEpisodeId(getSafeActiveEpisodeId(safeEpisodes, data.activeEpisodeId));
        }
      }
      if (data.thumbnail && typeof data.thumbnail === 'object' && 'titleLine1' in data.thumbnail) {
        setThumbnail(data.thumbnail);
      }
      if (data.branding && typeof data.branding === 'object' && 'channelName' in data.branding) {
        setBranding(data.branding);
      }
    },
    []
  );

  // Initial Cloud Bootstrap (once after StudioGate unlocks!)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchCloudWorkspace();
        if (cancelled) return;
        if (res.unauthorized) {
          onLogout?.();
          return;
        }
        if (res.exists && res.workspace && Array.isArray(res.workspace.episodes) && res.workspace.episodes.length > 0) {
          const remote = res.workspace;
          const localRev = getLastSyncedRevision();
          const remoteRev = Number(remote.revision || 1);
          const remotePolishRev = Number(remote.polish_rev || 0);
          let remoteEpisodes = removeRetiredDemoEpisodes(remote.episodes);
          const remoteHadRetiredDemos = remoteEpisodes.length !== remote.episodes.length;
          let remoteCharacters = remote.characters || [];
          // Rev 24 grounds productions in their inbox stories; Rev 27 removes legacy procedural SFX while retaining source-bound Spider direction and the exact narrator/dialogue lip-sync split.
          // Rev 29 poprawia reżyserię „Co jest najszybsze?” (bez nadpisywania nagrań).
          // Existing unrelated episodes and recordings stay intact.
          const libraryRefresh = remotePolishRev < CURRENT_POLISH_REV
            ? applyRev32KrakowQa(remoteEpisodes, remoteCharacters)
            : { episodes: remoteEpisodes, characters: remoteCharacters, changed: false };
          remoteEpisodes = libraryRefresh.episodes;
          remoteCharacters = libraryRefresh.characters;
          let remoteThumbnail = remote.thumbnail;
          const needsPolishUpgrade =
            remotePolishRev < CURRENT_POLISH_REV || remoteHadRetiredDemos || libraryRefresh.changed;
          if (remotePolishRev < 14) {
            remoteEpisodes = applyRev14SmileMigration(remoteEpisodes);
          }
          if (remotePolishRev < 15) {
            remoteCharacters = applyRev15CharactersMigration(remoteCharacters);
            remoteEpisodes = applyRev15EpisodesMigration(remoteEpisodes);
            if (remoteThumbnail) {
              remoteThumbnail = applyRev15ThumbnailMigration(remoteThumbnail);
            }
          }
          if (remotePolishRev < 16) {
            remoteEpisodes = applyRev16EpisodesMigration(remoteEpisodes);
          }
          if (remotePolishRev < 18) {
            // Keep Ziomek's established look clearly muscular without touching a creator's other styling choices.
            remoteCharacters = remoteCharacters.map((character) =>
              character.id === 'ziomek'
                ? { ...character, bodyShape: 'buff', widthScale: Math.max(character.widthScale || 0, 1.03) }
                : character
            );
          }
          // Pull remote whenever cloud has a newer revision OR needs a one-time non-destructive polish upgrade
          const shouldApplyRemote = remoteRev > localRev || (needsPolishUpgrade && remoteRev >= localRev);
          if (shouldApplyRemote) {
            applyRemoteWorkspace({
              characters: remoteCharacters,
              episodes: remoteEpisodes,
              activeEpisodeId: remote.active_episode_id,
              thumbnail: remoteThumbnail,
              branding: remote.branding,
            });
          }
          setLastSyncedRevision(remoteRev);
          cloudRevRef.current = remoteRev;
          setCloudRevision(remoteRev);
          setCloudSavedAt(remote.updated_at);
          setCloudError(null);
          await runAudioSync(shouldApplyRemote ? remoteEpisodes : latestPayloadRef.current.episodes);

          // Persist one silent migration snapshot so Supabase keeps the current studio revision.
          if (!cancelled && needsPolishUpgrade) {
            const payloadToSave = shouldApplyRemote
              ? {
                  characters: remoteCharacters,
                  episodes: remoteEpisodes,
                  activeEpisodeId: getSafeActiveEpisodeId(
                    remoteEpisodes,
                    remote.active_episode_id || latestPayloadRef.current.activeEpisodeId
                  ),
                  thumbnail: remoteThumbnail ?? latestPayloadRef.current.thumbnail,
                  branding: remote.branding ?? latestPayloadRef.current.branding,
                  polishRev: CURRENT_POLISH_REV,
                }
              : { ...latestPayloadRef.current, polishRev: CURRENT_POLISH_REV };
            const migratedPush = await pushCloudWorkspace(payloadToSave, {
              expectedRevision: remoteRev,
              label: `Auto-aktualizacja Rev ${CURRENT_POLISH_REV}`,
              createSnapshot: true,
            });
            if (!cancelled && migratedPush.ok && migratedPush.revision) {
              setLastSyncedRevision(migratedPush.revision);
              cloudRevRef.current = migratedPush.revision;
              setCloudRevision(migratedPush.revision);
              setCloudSavedAt(migratedPush.updatedAt || new Date().toISOString());
            }
          }
          if (!cancelled) {
            cloudReadyRef.current = true;
            setCloudState('saved');
          }
        } else {
          // Very first cloud save: seed Supabase with current local workspace
          const cur = latestPayloadRef.current;
          const pushed = await pushCloudWorkspace(
            { ...cur, polishRev: CURRENT_POLISH_REV },
            { label: 'Pierwszy zapis w chmurze', createSnapshot: true, force: true }
          );
          if (cancelled) return;
          if (pushed.ok && pushed.revision) {
            cloudRevRef.current = pushed.revision;
            setCloudRevision(pushed.revision);
            setCloudSavedAt(pushed.updatedAt || new Date().toISOString());
            await runAudioSync(cur.episodes);
            if (!cancelled) {
              cloudReadyRef.current = true;
              setCloudState('saved');
            }
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setCloudState(navigator.onLine ? 'error' : 'offline');
          setCloudError(err?.message || 'Brak połączenia z chmurą (zapis lokalny działa).');
        }
        // Awaria startu NIE może uzbroić auto-zapisu. Wcześniej flaga była
        // ustawiana w `finally`, więc po nieudanym odczycie chmury pierwsza
        // edycja wysyłała do bazy pusty/szkicowy stan i nadpisywała projekt.
        // Teraz auto-zapis czeka na udany bootstrap albo na jawne działanie
        // użytkownika („Zapisz teraz” / „Wypchnij do chmury”).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyRemoteWorkspace, onLogout, runAudioSync]);

  // Debounced auto-save to Supabase (~1.5 s after any edit)
  useEffect(() => {
    if (!cloudReadyRef.current) return;
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setCloudState((prev) => (prev === 'conflict' ? 'conflict' : 'saving'));
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const cur = latestPayloadRef.current;
        const res = await pushCloudWorkspace(
          { ...cur, polishRev: CURRENT_POLISH_REV },
          { expectedRevision: cloudRevRef.current, label: 'Auto-zapis' }
        );
        if (res.unauthorized) {
          onLogout?.();
          return;
        }
        if (res.conflict) {
          setCloudState('conflict');
          setCloudError(`W chmurze jest nowsza wersja v${res.remoteRevision}.`);
          return;
        }
        if (res.ok && res.revision) {
          cloudRevRef.current = res.revision;
          setCloudRevision(res.revision);
          setCloudSavedAt(res.updatedAt || new Date().toISOString());
          setCloudError(null);
          setCloudState('saved');
        }
      } catch (err: any) {
        setCloudState(navigator.onLine ? 'error' : 'offline');
        setCloudError(err?.message || 'Błąd auto-zapisu w chmurze.');
      }
    }, 1500);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [characters, episodes, activeEpisodeId, thumbnail, branding, onLogout]);

  const handleForceCloudSave = useCallback(
    async (label?: string, createSnapshot = true) => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      setCloudState('saving');
      setCloudError(null);
      try {
        const cur = latestPayloadRef.current;
        const res = await pushCloudWorkspace(
          { ...cur, polishRev: CURRENT_POLISH_REV },
          { label: label || 'Ręczny zapis', createSnapshot, force: true }
        );
        if (res.unauthorized) {
          onLogout?.();
          return;
        }
        if (res.ok && res.revision) {
          cloudRevRef.current = res.revision;
          setCloudRevision(res.revision);
          setCloudSavedAt(res.updatedAt || new Date().toISOString());
        }
        await runAudioSync(cur.episodes);
        setCloudState('saved');
      } catch (err: any) {
        setCloudState('error');
        setCloudError(err?.message || 'Nie udało się zapisać w chmurze.');
      }
    },
    [onLogout, runAudioSync]
  );

  const handlePullFromCloud = useCallback(async () => {
    setCloudState('loading');
    setCloudError(null);
    try {
      const res = await fetchCloudWorkspace();
      if (res.unauthorized) {
        onLogout?.();
        return;
      }
      if (!res.exists || !res.workspace) {
        setCloudState('saved');
        return;
      }
      const remote = res.workspace;
      const safeRemoteEpisodes = removeRetiredDemoEpisodes(remote.episodes);
      applyRemoteWorkspace({
        characters: remote.characters,
        episodes: safeRemoteEpisodes,
        activeEpisodeId: remote.active_episode_id,
        thumbnail: remote.thumbnail,
        branding: remote.branding,
      });
      const rev = Number(remote.revision || 1);
      setLastSyncedRevision(rev);
      cloudRevRef.current = rev;
      setCloudRevision(rev);
      setCloudSavedAt(remote.updated_at);
      await runAudioSync(safeRemoteEpisodes);
      setCloudState('saved');
    } catch (err: any) {
      setCloudState('error');
      setCloudError(err?.message || 'Nie udało się pobrać projektu z chmury.');
    }
  }, [applyRemoteWorkspace, onLogout, runAudioSync]);

  const handleRestoreSnapshot = useCallback(
    async (snapshotId: string, rev: number) => {
      setCloudState('loading');
      setCloudError(null);
      try {
        const payload = await fetchWorkspaceSnapshot(snapshotId);
        if (!payload) throw new Error('Nie znaleziono wybranej kopii.');
        const safeEpisodes = removeRetiredDemoEpisodes(payload.episodes);
        const safePayload = {
          ...payload,
          episodes: safeEpisodes,
          activeEpisodeId: getSafeActiveEpisodeId(safeEpisodes, payload.activeEpisodeId),
        };
        applyRemoteWorkspace(safePayload);
        // Save restored state as a new revision so history stays intact!
        const pushed = await pushCloudWorkspace(
          {
            characters: safePayload.characters,
            episodes: safePayload.episodes,
            activeEpisodeId: safePayload.activeEpisodeId,
            thumbnail: safePayload.thumbnail,
            branding: safePayload.branding,
            polishRev: CURRENT_POLISH_REV,
          },
          { label: `Przywrócono z v${rev}`, createSnapshot: true, force: true }
        );
        if (pushed.ok && pushed.revision) {
          cloudRevRef.current = pushed.revision;
          setCloudRevision(pushed.revision);
          setCloudSavedAt(pushed.updatedAt || new Date().toISOString());
        }
        await runAudioSync(safePayload.episodes);
        setCloudState('saved');
      } catch (err: any) {
        setCloudState('error');
        setCloudError(err?.message || 'Nie udało się przywrócić kopii.');
      }
    },
    [applyRemoteWorkspace, runAudioSync]
  );

  const handleAudioSaved = useCallback((audioId: string, blob: Blob) => {
    setCloudState('syncing-audio');
    setAudioProgress('↑ Audio...');
    uploadAudioToCloud(audioId, blob)
      .then((ok) => {
        if (ok) setCloudAudioCount((c) => c + 1);
      })
      .catch(() => {})
      .finally(() => {
        setAudioProgress(null);
        setCloudState((prev) => (prev === 'syncing-audio' ? 'saved' : prev));
      });
  }, []);

  const handleAudioDeleted = useCallback((audioId: string) => {
    // Reference-count across all episodes (protects shared audio in cloned Shorts & duplicated scenes!)
    let refs = 0;
    for (const ep of latestPayloadRef.current.episodes) {
      for (const sc of ep.scenes) {
        if (sc.audioId === audioId) refs++;
      }
    }
    if (refs > 1) return;
    deleteAudioFromCloud(audioId).catch(() => {});
    setCloudAudioCount((c) => Math.max(0, c - 1));
  }, []);

  // Peek unread viewer story count for the inbox badge
  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/stories?status=new', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && Array.isArray(d?.stories)) {
          setNewStoriesCount(d.stories.length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Autosave to localStorage (audio recordings live in IndexedDB so zero quota limits!)
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.characters, JSON.stringify(characters)); } catch {}
  }, [characters]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.episodes, JSON.stringify(episodes)); } catch {}
  }, [episodes]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.activeEp, JSON.stringify(activeEpisodeId)); } catch {}
  }, [activeEpisodeId]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.thumbnail, JSON.stringify(thumbnail)); } catch {}
  }, [thumbnail]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.branding, JSON.stringify(branding)); } catch {}
  }, [branding]);

  const activeEpisode = episodes.find((e) => e.id === activeEpisodeId) ?? episodes[0];

  const handleUpdateEpisode = (updated: Episode) => {
    setEpisodes((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
  };

  const handleSetAvatarChar = (charId: string, emotion: Emotion) => {
    setBranding((prev) => ({ ...prev, avatarCharId: charId, avatarEmotion: emotion }));
  };

  const handleResetDefaults = async () => {
    const currentEpisodes = latestPayloadRef.current.episodes;

    // Reset wcześniej tylko podmieniał postacie i odcinki — nagrania starych
    // scen zostawały w IndexedDB i w chmurze jako sieroty (zajmowały miejsce
    // i myliły synchronizację). Teraz usuwamy dokładnie te nagrania, których
    // po resecie nikt już nie używa.
    const before = new Set(collectReferencedAudioIds(currentEpisodes));
    const after = new Set(collectReferencedAudioIds(DEFAULT_EPISODES));
    const orphans = Array.from(before).filter((id) => !after.has(id));

    const accepted = await confirmDialogConfirm({
      title: 'Przywrócić domyślne ustawienia?',
      description: (
        <>
          Postacie i odcinki wrócą do projektu „Śliskie wyjście na sushi”.
          {orphans.length > 0 && (
            <>
              {' '}
              Usunięte zostanie też <strong>{orphans.length}</strong>{' '}
              {orphans.length === 1 ? 'nagranie' : 'nagrań'} starych scen — w tej przeglądarce i w chmurze.
            </>
          )}
        </>
      ),
      confirmLabel: 'Przywróć domyślne',
      tone: 'danger',
    });
    if (!accepted) return;

    setCharacters(DEFAULT_CHARACTERS);
    setEpisodes(DEFAULT_EPISODES);
    setActiveEpisodeId(DEFAULT_EPISODES[0].id);
    setThumbnail(DEFAULT_THUMBNAIL);
    setBranding(DEFAULT_BRANDING);

    // Sprzątanie osieroconych nagrań (lokalnie i w chmurze) — bez tego
    // „Przywróć domyślne” zostawiało śmieci na zawsze.
    for (const id of orphans) {
      removeAudioBlob(id).catch(() => {});
      deleteAudioFromCloud(id).catch(() => {});
    }
    if (orphans.length) {
      setCloudAudioCount((count) => Math.max(0, count - orphans.length));
    }
  };

  const navItems: Array<{
    id: StudioTabId;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    alertCount?: number;
  }> = [
    { id: 'studio', label: 'Studio', mobileLabel: 'Studio', icon: Clapperboard },
    { id: 'characters', label: 'Postacie', mobileLabel: 'Postacie', icon: Users },
    { id: 'thumbnail', label: 'Miniatury', mobileLabel: 'Miniatura', icon: ImageIcon },
    { id: 'branding', label: 'Branding', mobileLabel: 'Branding', icon: Palette },
    { id: 'episodes', label: 'Scenariusze', mobileLabel: 'Scenariusze', icon: FileText },
    {
      id: 'stories',
      label: 'Historie',
      mobileLabel: 'Historie',
      icon: Inbox,
      alertCount: newStoriesCount > 0 ? newStoriesCount : undefined,
    },
  ];

  const isStudio = tab === 'studio';
  useEffect(() => {
    if (!isStudio || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const update = () => { if (window.innerWidth < 1024 && viewport.scale === 1) document.documentElement.style.setProperty('--studio-visible-height', `${viewport.height}px`); };
    update();
    viewport.addEventListener('resize', update);
    return () => { viewport.removeEventListener('resize', update); document.documentElement.style.removeProperty('--studio-visible-height'); };
  }, [isStudio]);
  const activeNav = navItems.find((n) => n.id === tab);

  return (
    <>
      {confirmDialog}
    <div className={`studio-shell flex flex-col bg-[#0d0f13] text-[#f4f5f7] ${isStudio ? 'studio-edit-shell h-[100dvh] overflow-hidden' : 'min-h-[100dvh]'}`}>
      {/* Top Studio Header (uncluttered h-12 on mobile, h-[58px] on desktop) */}
      <header className="studio-app-header sticky top-0 z-30 flex h-12 lg:h-[58px] shrink-0 items-center justify-between gap-2 border-b border-[#242936] bg-[#101217]/95 px-3 lg:px-5 backdrop-blur">
        <button
          onClick={() => setTab('studio')}
          className="flex items-center gap-2 text-left cursor-pointer shrink-0 min-w-0"
        >
          <img
            src="/branding/odlotek-logo.png"
            alt="ODLOTek"
            className="h-7 sm:h-8 lg:h-10 w-auto object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
          />
          <span className="lg:hidden truncate rounded-md bg-[#ffe600]/15 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#ffe600] border border-[#ffe600]/30">
            {activeNav?.mobileLabel || 'Studio'}
          </span>
        </button>

        {/* Desktop top tabs */}
        <nav className="hidden lg:flex items-center gap-1 py-1">
          {navItems.map(({ id, label, icon: Icon, badge, alertCount }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                title={label}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#ffe600] text-[#0e1014] shadow-md shadow-[#ffe600]/15'
                    : 'text-slate-300 hover:bg-[#1c212c] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {active && <span>{label}</span>}
                {alertCount !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-black leading-none ${
                      active ? 'bg-[#0e1014] text-[#ffe600]' : 'bg-[#ff3d1f] text-white'
                    }`}
                  >
                    {alertCount}
                  </span>
                )}

              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <CloudSyncMenu
            state={cloudState}
            revision={cloudRevision}
            lastSavedAt={cloudSavedAt}
            audioProgress={audioProgress}
            cloudAudioCount={cloudAudioCount}
            totalAudioCount={totalAudioCount}
            errorMsg={cloudError}
            localDev={localDev}
            onForceSave={handleForceCloudSave}
            onPullFromCloud={handlePullFromCloud}
            onLoadSnapshots={listWorkspaceSnapshots}
            onRestoreSnapshot={handleRestoreSnapshot}
          />
          {/* Tylko w aplikacji desktopowej — w przeglądarce nic nie renderuje. */}
          <DesktopUpdateMenu />
          <a
            href="/panel"
            className="inline-flex items-center gap-1 rounded-lg border border-[#00d8ff]/35 bg-[#00d8ff]/10 px-2 py-1.5 lg:py-1 text-[10px] lg:text-[11px] font-bold text-[#7cecff] hover:bg-[#00d8ff]/20 hover:text-white transition"
            title="Otwórz prywatny panel łącznych statystyk (YT + TikTok + IG)"
          >
            <BarChart3 className="h-3.5 w-3.5 lg:h-3 lg:w-3" />
            <span className="hidden sm:inline">Panel</span>
          </a>

          {/* Desktop utility buttons */}
          <a
            href="/"
            className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-[#2a3040] px-2 py-1 text-[11px] font-bold text-slate-300 hover:bg-[#1e2330] hover:text-[#ffe600] transition"
            title="Otwórz publiczną stronę główną ODLOTek"
          >
            <ExternalLink className="h-3 w-3" />
            <span>Strona</span>
          </a>
          <button
            onClick={handleResetDefaults}
            className="hidden lg:inline-flex rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:bg-[#1e2330] hover:text-white active:scale-95 transition cursor-pointer"
            title="Przywróć domyślne postacie i projekt"
            aria-label="Przywróć domyślne"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {!localDev && (
            <button
              onClick={() => setPasswordModalOpen(true)}
              className="hidden lg:inline-flex rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:border-[#ffe600]/60 hover:bg-[#ffe600]/12 hover:text-[#ffe600] active:scale-95 transition cursor-pointer"
              title="Zmień hasło do /studio i /panel"
              aria-label="Zmień hasło"
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
          )}
          {onLogout && !localDev && (
            <button
              onClick={() => onLogout()}
              className="hidden lg:inline-flex rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:border-[#ff3d1f]/60 hover:bg-[#ff3d1f]/15 hover:text-[#ff6b52] active:scale-95 transition cursor-pointer"
              title="Wyloguj się ze studia"
              aria-label="Wyloguj"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Mobile clean overflow menu (⋮) */}
          <div className="relative lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex items-center justify-center rounded-lg border border-[#2a3040] bg-[#161a24] p-1.5 text-slate-200 hover:border-[#ffe600]/60 hover:text-white active:scale-95 transition cursor-pointer"
              aria-label="Więcej opcji"
              aria-expanded={mobileMenuOpen}
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Menu „⋮” na telefonie żyje POZA nagłówkiem. Nagłówek ma z-30, więc menu
          w nim rysowało się pod dolnymi paskami (z-44/45) i ostatnie pozycje
          chowały się za paskiem narzędzi sceny. Tutaj to zwykła warstwa nad
          wszystkim, a wysokość kończy się NAD dolnymi paskami — nic nie ucina.
          Kategorii nie powtarzamy: górny pasek działów jest widoczny zawsze. */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[95] lg:hidden">
          <div className="absolute inset-0 bg-black/55" onClick={() => setMobileMenuOpen(false)} />
          <div
            role="menu"
            aria-label="Więcej opcji"
            className="absolute right-2 top-[52px] w-60 max-h-[calc(100dvh-52px-var(--mobile-bottom-h,8px)-20px)] overflow-y-auto overscroll-contain rounded-xl border border-[#2d3548] bg-[#141822] p-1.5 shadow-2xl shadow-black/70"
          >
            <a
              href="/panel"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-xs font-bold text-[#7cecff] hover:bg-[#1e2433]"
            >
              <BarChart3 className="h-4 w-4" />
              Panel statystyk
            </a>
            <a
              href="/panel#szablony"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-xs font-bold text-slate-200 hover:bg-[#1e2433]"
            >
              <FileText className="h-4 w-4 text-[#ffe600]" />
              Opisy i szablony
            </a>
            <a
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-xs font-bold text-slate-200 hover:bg-[#1e2433]"
            >
              <ExternalLink className="h-4 w-4 text-slate-400" />
              Strona publiczna
            </a>
            <div className="my-1 border-t border-[#252c3d]" />
            {!localDev && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPasswordModalOpen(true);
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-bold text-slate-200 hover:bg-[#1e2433] cursor-pointer"
              >
                <KeyRound className="h-4 w-4 text-[#ffe600]" />
                Zmień hasło
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                handleResetDefaults();
              }}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-bold text-slate-300 hover:bg-[#1e2433] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-slate-400" />
              Przywróć domyślne
            </button>
            {onLogout && !localDev && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-bold text-[#ff7b66] hover:bg-[#ff3d1f]/15 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Wyloguj się
              </button>
            )}
          </div>
        </div>
      )}


      {/* KATEGORIE na telefonie — na górze, pod nagłówkiem (jak zakładki na PC).
          Wcześniej siedziały na dole i trzeba było sięgać do samego dołu ekranu,
          a w studiu dublowały się z paskiem narzędzi sceny. */}
      {!isStudio && (
        <AppDock
          entries={navItems.map(({ id, label, icon, alertCount }) => ({ id, label, icon, alertCount }))}
          activeId={tab}
          onSelect={(id) => {
            setTab(id);
            if (id !== 'studio') window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* Private creator reminder: TikTok rename unlock on 2026-12-12 (never shown on public /) */}
      <TikTokRenameReminder
        branding={branding}
        onOpenBranding={() => {
          setTab('branding');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Main Active Tab */}
      <main className={isStudio ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'flex-1 mobile-main-pad lg:pb-6'}>
        {tab === 'studio' && activeEpisode && (
          <StudioTab
            episodes={episodes}
            episode={activeEpisode}
            characters={minimalCharacters}
            mobileNav={navItems.map(({ id, label, icon, alertCount }) => ({ id, label, icon, alertCount }))}
            onNavigate={(id: StudioTabId) => setTab(id)}
            branding={branding}
            thumbnailConfig={thumbnail}
            onSelectEpisode={setActiveEpisodeId}
            onUpdateEpisode={handleUpdateEpisode}
            onCreateEpisode={(newEp) => {
              setEpisodes((prev) => [newEp, ...prev]);
              setActiveEpisodeId(newEp.id);
            }}
            onDeleteEpisode={(id) => {
              setEpisodes((prev) => {
                const next = prev.filter((ep) => ep.id !== id);
                if (next.length === 0) return prev; // ostatniego odcinka nie usuwamy
                if (!next.some((ep) => ep.id === activeEpisodeId)) setActiveEpisodeId(next[0].id);
                return next;
              });
            }}
            onAudioSaved={handleAudioSaved}
            onAudioDeleted={handleAudioDeleted}
          />
        )}
        {tab === 'characters' && (
          <CharactersTab
            characters={minimalCharacters}
            onChangeCharacters={setCharacters}
            onSetAvatarChar={handleSetAvatarChar}
          />
        )}
        {tab === 'thumbnail' && (
          <ThumbnailTab
            episodeId={activeEpisodeId}
            config={thumbnail}
            onChange={setThumbnail}
            characters={minimalCharacters}
          />
        )}
        {tab === 'branding' && (
          <BrandingTab
            config={branding}
            onChange={setBranding}
            characters={minimalCharacters}
          />
        )}
        {tab === 'episodes' && screenplayStory && (
          <ScreenplayEditor key={screenplayStory.id} story={screenplayStory} characters={minimalCharacters} onClose={() => setScreenplayStory(null)} onUnauthorized={() => onLogout?.()} onCreate={(newEp) => {
            setEpisodes(prev => prev.some(ep => ep.id === newEp.id) ? prev : [newEp, ...prev]);
            setActiveEpisodeId(newEp.id);
            setScreenplayStory(null);
            setTab('studio');
          }} />
        )}
        {tab === 'episodes' && !screenplayStory && (
          <EpisodesTab
            episodes={episodes}
            activeEpisodeId={activeEpisode?.id ?? ''}
            characters={minimalCharacters}
            onSelectEpisode={setActiveEpisodeId}
            onChangeEpisodes={setEpisodes}
            onChangeCharacters={setCharacters}
            onOpenStudio={() => setTab('studio')}
            onOpenScreenplay={setScreenplayStory}
            onUnauthorized={() => onLogout?.()}
          />
        )}
        {tab === 'stories' && (
          <StoriesInboxTab
            onOpenScreenplay={(story) => { setScreenplayStory(story); setTab('episodes'); }}
            characters={minimalCharacters}
            onNewCountChange={setNewStoriesCount}
            onUnauthorized={() => { onLogout?.(); }}
            onConvertToEpisode={(newEp) => {
              // A creator-approved production may already be in the shared workspace.
              // Open it in place instead of duplicating it when revisiting its inbox card.
              setEpisodes((prev) =>
                prev.some((episode) => episode.id === newEp.id) ? prev : [newEp, ...prev]
              );
              setActiveEpisodeId(newEp.id);
              setTab('studio');
            }}
          />
        )}
      </main>
      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onUnauthorized={() => {
          setPasswordModalOpen(false);
          onLogout?.();
        }}
      />
    </div>
    </>
  );
};

export default App;
