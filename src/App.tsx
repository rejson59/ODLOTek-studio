import React, { useEffect, useState } from 'react';
import { Clapperboard, ExternalLink, FileText, Image as ImageIcon, Inbox, LogOut, Palette, RotateCcw, Users } from 'lucide-react';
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
  StudioTabId,
  ThumbnailConfig,
} from './types/studio';
import { StudioTab } from './components/StudioTab';
import { CharactersTab } from './components/CharactersTab';
import { ThumbnailTab } from './components/ThumbnailTab';
import { BrandingTab } from './components/BrandingTab';
import { EpisodesTab } from './components/EpisodesTab';
import { StoriesInboxTab } from './components/StoriesInboxTab';

const STORAGE_KEYS = {
  characters: 'odlotek_v1_characters',
  episodes: 'odlotek_v1_episodes',
  activeEp: 'odlotek_v1_active_ep',
  thumbnail: 'odlotek_v1_thumbnail',
  branding: 'odlotek_v1_branding',
  mergedIds: 'odlotek_v1_merged_builtin_ids',
  polishRev: 'odlotek_v1_polish_rev',
};

const CURRENT_POLISH_REV = 12;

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
  const savedEps = readStorage<Episode[] | null>(STORAGE_KEYS.episodes, null);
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
          return next;
        })
      : savedChars;

  const characters = migratedSavedChars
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
            if (prevPolishRev < 7 && se.id === 'ep-pilot-zabka' && /\banon\b/i.test(se.title)) {
              nextEp = { ...nextEp, title: builtIn.title };
            }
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
            if (prevPolishRev < 9 && se.id === 'ep-pilot-zabka') {
              // Rev 9: place Żabka customers on the customer floor side (in front/right of left checkout counter!)
              nextEp = {
                ...nextEp,
                scenes: nextEp.scenes.map((sc) => {
                  const bSc = builtIn.scenes.find((bs) => bs.id === sc.id);
                  if (!bSc) return sc;
                  if (sc.id === 'z1' && sc.prop?.id === 'hotdog' && bSc.prop) {
                    return { ...sc, prop: { ...bSc.prop } };
                  }
                  if (sc.id === 'z3' || sc.id === 'z11' || sc.id === 'z15') {
                    return { ...sc, extras: bSc.extras.map((ex) => ({ ...ex })) };
                  }
                  return sc;
                }),
              };
            }
            if (prevPolishRev < 10) {
              // Rev 10: calm harsh red-alert/flash-invert, soften su21 joke, seat Żabka z16 on night bench, float narrator solid-* stickers!
              nextEp = {
                ...nextEp,
                scenes: nextEp.scenes.map((sc) => {
                  const bSc = builtIn.scenes.find((bs) => bs.id === sc.id);
                  if (!bSc) return sc;
                  let updated = sc;
                  if ((sc.id === 'z14' || sc.id === 'm5') && (updated.overlay === 'red-alert' || updated.camera === 'flash-invert')) {
                    updated = { ...updated, camera: 'punch-zoom', overlay: 'vignette' };
                  }
                  if (sc.id === 'su21' && updated.emotion === 'angry') {
                    updated = { ...updated, emotion: 'deadpan', armPose: 'shrug', camera: 'static', overlay: 'none' };
                  }
                  if (sc.id === 'z16' && updated.background === 'room-night') {
                    updated = {
                      ...updated,
                      background: 'room-night-bench',
                      extras: bSc.extras.map((ex) => ({ ...ex })),
                      prop: bSc.prop ? { ...bSc.prop } : updated.prop,
                    };
                  }
                  if (updated.background.startsWith('solid-') && updated.prop?.anchor === 'badge' && bSc.prop?.anchor === 'free') {
                    updated = { ...updated, prop: { ...updated.prop, anchor: 'free', stickerOutline: true } };
                  }
                  return updated;
                }),
              };
            }
            if (prevPolishRev < 11 && se.id === 'ep-pilot-mic') {
              // Rev 11: m4 cyan without coffee, m7-m10 grounded on apartment hallway doorstep (preserving all mic recordings!)
              nextEp = {
                ...nextEp,
                scenes: nextEp.scenes.map((sc) => {
                  const bSc = builtIn.scenes.find((bs) => bs.id === sc.id);
                  if (!bSc) return sc;
                  if (sc.id === 'm4') {
                    return {
                      ...sc,
                      background: sc.background === 'solid-white' ? 'solid-cyan' : sc.background,
                      prop: sc.prop?.id === 'kawa' ? undefined : sc.prop,
                    };
                  }
                  if (sc.id === 'm7' || sc.id === 'm8' || sc.id === 'm9' || sc.id === 'm10') {
                    return {
                      ...sc,
                      background: 'room-doorstep',
                      speakerScale: bSc.speakerScale,
                      extras: bSc.extras.map((ex) => ({ ...ex })),
                      prop: sc.id === 'm7' && sc.prop?.id === 'policja'
                        ? undefined
                        : sc.id === 'm10' && sc.prop?.id === 'mikrofon'
                        ? undefined
                        : sc.prop,
                    };
                  }
                  return sc;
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
            return nextEp;
          }
          // Preserve user's chosen aspectRatio & subtitleStyle while applying polished framing/backgrounds/cues
          return {
            ...builtIn,
            aspectRatio: se.aspectRatio,
            subtitleStyle: se.subtitleStyle,
            demoVoiceMode: se.demoVoiceMode,
          };
        })
      : savedEps;

  // Merge newly added built-in episodes (e.g. user's "Śliskie wyjście na sushi") once, preserving user deletions & recordings
  const newBuiltInEps = refreshedSavedEps
    ? DEFAULT_EPISODES.filter(
        (de) => !refreshedSavedEps.some((se) => se.id === de.id) && !mergedSeen.has(`ep:${de.id}`)
      )
    : [];
  const episodes = refreshedSavedEps ? [...newBuiltInEps, ...refreshedSavedEps] : DEFAULT_EPISODES;

  // Auto-open the brand-new imported sushi episode on first refresh so user sees it right away
  const hasNewSushi = newBuiltInEps.some((e) => e.id === 'ep-sushi-main');
  const activeEpisodeId = hasNewSushi
    ? 'ep-sushi-main'
    : savedActive && episodes.some((e) => e.id === savedActive)
    ? savedActive
    : episodes[0].id;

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

  return { characters, episodes, activeEpisodeId };
}

interface AppProps {
  onLogout?: () => Promise<void>;
  localDev?: boolean;
}

export const App: React.FC<AppProps> = ({ onLogout, localDev }) => {
  const [initial] = useState(loadMergedInitialState);
  const [tab, setTab] = useState<StudioTabId>('studio');
  const [newStoriesCount, setNewStoriesCount] = useState<number>(0);
  const [characters, setCharacters] = useState<CharacterConfig[]>(initial.characters);
  const [episodes, setEpisodes] = useState<Episode[]>(initial.episodes);
  const [activeEpisodeId, setActiveEpisodeId] = useState<string>(initial.activeEpisodeId);
  const [thumbnail, setThumbnail] = useState<ThumbnailConfig>(() =>
    readStorage(STORAGE_KEYS.thumbnail, DEFAULT_THUMBNAIL)
  );
  const [branding, setBranding] = useState<BrandingConfig>(() =>
    readStorage(STORAGE_KEYS.branding, DEFAULT_BRANDING)
  );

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

  const handleResetDefaults = () => {
    if (!window.confirm('Przywrócić domyślne postacie i wszystkie gotowe odcinki (w tym „Śliskie wyjście na sushi”)?')) {
      return;
    }
    setCharacters(DEFAULT_CHARACTERS);
    setEpisodes(DEFAULT_EPISODES);
    setActiveEpisodeId(DEFAULT_EPISODES[0].id);
    setThumbnail(DEFAULT_THUMBNAIL);
    setBranding(DEFAULT_BRANDING);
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
    { id: 'characters', label: 'Postacie', mobileLabel: 'Postacie', icon: Users, badge: '6 stylów' },
    { id: 'thumbnail', label: 'Miniatury YT', mobileLabel: 'Miniatura', icon: ImageIcon },
    { id: 'branding', label: 'Branding', mobileLabel: 'Branding', icon: Palette },
    { id: 'episodes', label: 'Odcinki & Pasty', mobileLabel: 'Pasty', icon: FileText },
    {
      id: 'stories',
      label: 'Historie',
      mobileLabel: 'Historie',
      icon: Inbox,
      alertCount: newStoriesCount > 0 ? newStoriesCount : undefined,
    },
  ];

  const isStudio = tab === 'studio';

  return (
    <div className={`flex flex-col bg-[#0d0f13] text-[#f4f5f7] ${isStudio ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh]'}`}>
      {/* Top Studio Header (compact h-12 on mobile, h-[58px] on desktop) */}
      <header className="sticky top-0 z-30 flex h-12 lg:h-[58px] shrink-0 items-center justify-between gap-2 border-b border-[#242936] bg-[#101217]/95 px-3 lg:px-5 backdrop-blur">
        <button
          onClick={() => setTab('studio')}
          className="flex items-center gap-2 text-left cursor-pointer shrink-0"
        >
          <img
            src="/branding/odlotek-logo.png"
            alt="ODLOTek"
            className="h-7 lg:h-9 w-auto rounded-md border border-[#2a3040] bg-[#101215] object-contain px-1"
          />
          <span className="rounded-md bg-[#ffe600]/15 px-1.5 py-0.5 font-mono text-[9px] lg:text-[10px] font-bold uppercase tracking-wider text-[#ffe600] border border-[#ffe600]/30">
            STUDIO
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
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#ffe600] text-[#0e1014] shadow-md shadow-[#ffe600]/15'
                    : 'text-slate-300 hover:bg-[#1c212c] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
                {alertCount !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-black leading-none ${
                      active ? 'bg-[#0e1014] text-[#ffe600]' : 'bg-[#ff3d1f] text-white'
                    }`}
                  >
                    {alertCount}
                  </span>
                )}
                {badge && !active && (
                  <span className="hidden xl:inline rounded bg-[#00d8ff]/20 px-1 py-0.5 text-[9px] font-extrabold text-[#00d8ff]">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-[10px] lg:text-[11px] text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span className="hidden sm:inline">Auto-zapis</span>
          </span>
          <a
            href="/"
            className="inline-flex items-center gap-1 rounded-lg border border-[#2a3040] px-2 py-1 text-[10px] lg:text-[11px] font-bold text-slate-300 hover:bg-[#1e2330] hover:text-[#ffe600] transition"
            title="Otwórz publiczną stronę główną ODLOTek"
          >
            <ExternalLink className="h-3 w-3" />
            <span className="hidden sm:inline">Strona</span>
          </a>
          <button
            onClick={handleResetDefaults}
            className="rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:bg-[#1e2330] hover:text-white active:scale-95 transition cursor-pointer"
            title="Przywróć domyślne piloty i postacie"
            aria-label="Przywróć domyślne"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {onLogout && !localDev && (
            <button
              onClick={() => onLogout()}
              className="rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:border-[#ff3d1f]/60 hover:bg-[#ff3d1f]/15 hover:text-[#ff6b52] active:scale-95 transition cursor-pointer"
              title="Wyloguj się ze studia"
              aria-label="Wyloguj"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Main Active Tab */}
      <main className={isStudio ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'flex-1 pb-20 lg:pb-6'}>
        {tab === 'studio' && activeEpisode && (
          <StudioTab
            episodes={episodes}
            episode={activeEpisode}
            characters={characters}
            onSelectEpisode={setActiveEpisodeId}
            onUpdateEpisode={handleUpdateEpisode}
          />
        )}
        {tab === 'characters' && (
          <CharactersTab
            characters={characters}
            onChangeCharacters={setCharacters}
            onSetAvatarChar={handleSetAvatarChar}
          />
        )}
        {tab === 'thumbnail' && (
          <ThumbnailTab
            config={thumbnail}
            onChange={setThumbnail}
            characters={characters}
          />
        )}
        {tab === 'branding' && (
          <BrandingTab
            config={branding}
            onChange={setBranding}
            characters={characters}
          />
        )}
        {tab === 'episodes' && (
          <EpisodesTab
            episodes={episodes}
            activeEpisodeId={activeEpisode?.id ?? ''}
            characters={characters}
            onSelectEpisode={setActiveEpisodeId}
            onChangeEpisodes={setEpisodes}
            onChangeCharacters={setCharacters}
            onOpenStudio={() => setTab('studio')}
          />
        )}
        {tab === 'stories' && (
          <StoriesInboxTab
            characters={characters}
            onNewCountChange={setNewStoriesCount}
            onUnauthorized={() => { onLogout?.(); }}
            onConvertToEpisode={(newEp) => {
              setEpisodes((prev) => [newEp, ...prev]);
              setActiveEpisodeId(newEp.id);
              setTab('studio');
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Dock (CapCut / YT Studio style under your thumb!) */}
      <nav
        aria-label="Nawigacja mobilna"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#252b38] bg-[#101217]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-6 h-14">
          {navItems.map(({ id, mobileLabel, icon: Icon, alertCount }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  if (id !== 'studio') window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-bold transition active:scale-95 cursor-pointer ${
                  active ? 'text-[#ffe600]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <span className="absolute top-0 h-0.5 w-7 rounded-full bg-[#ffe600]" />
                )}
                <span className="relative">
                  <Icon className={`h-[19px] w-[19px] ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  {alertCount !== undefined && (
                    <span className="absolute -right-2 -top-1 rounded-full bg-[#ff3d1f] px-1 text-[8px] font-black leading-tight text-white">
                      {alertCount > 9 ? '9+' : alertCount}
                    </span>
                  )}
                </span>
                <span className="leading-none">{mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default App;
