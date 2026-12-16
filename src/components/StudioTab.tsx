import { MonteTrailerPreview } from './MonteTrailerPreview';
import { getEpisodeProjects } from '../lib/episodeProjects';
import { EpisodeProjectBranch } from './EpisodeProjectBranch';
import { prepareMonteTrailer, MONTE_TRAILER_END } from '../lib/monteTrailer';
import { StoryboardView } from './StoryboardView';
import {
  bulkPatch,
  describeSelection,
  pruneSelection,
  removeSelected,
  selectAll,
  selectionStats,
  toggleSelected,
} from '../lib/sceneSelection';
import {
  buildStudioCommands,
  groupMatches,
  loadRecents,
  moveSelection,
  persistRecents,
  pushRecent,
  searchCommands,
} from '../lib/commandPalette';
import {
  applyReframePlan,
  describeReframePlan,
  planEpisodeReframe,
  planSceneReframe,
} from '../lib/autoReframe';
import {
  ALT_LANGUAGES,
  altCoverage,
  altSubtitleFilename,
  buildAltSubtitleFile,
  nextUntranslatedSceneId,
  resolveAltLanguage,
  withAltText,
} from '../lib/altLanguage';
import {
  addSnapshot,
  createSnapshot,
  describeDiff,
  diffEpisodes,
  loadHistory,
  persistHistory,
  removeSnapshot,
  restoreSnapshot,
  snapshotsForEpisode,
  type EpisodeSnapshot,
} from '../lib/versionHistory';
import {
  addVoicePreset,
  applyVoicePreset,
  captureVoicePreset,
  loadVoicePresets,
  persistVoicePresets,
  removeVoicePreset,
  scenesWithSpeaker,
  type VoiceSoundPreset,
} from '../lib/voicePresetBank';
import {
  canEditScene,
  isSceneLocked,
  lockedSceneCount,
  toggleSceneLock,
  unlockAllScenes,
} from '../lib/sceneLock';
import { MobileEditorDock, MobileStoryboard } from './MobileStudioControls';
import { StudioContextMenu } from './StudioContextMenu';
import type { SceneHitRegion } from '../lib/drawScene';
import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  FolderOpen,
  LayoutGrid,
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  Clapperboard,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  Download,
  Film,
  Gauge,
  HelpCircle,
  History,
  ImagePlus,
  Image,
  Package,
  Keyboard,
  BookmarkPlus,
  LayoutTemplate,
  Library,
  ListChecks,
  ListVideo,
  Lock,
  LockOpen,
  Maximize2,
  MessageSquareText,
  Mic,
  Minimize2,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  Redo2,
  RotateCcw,
  Scan,
  Scissors,
  Search,
  Settings2,
  ShieldCheck,
  StickyNote,
  SkipBack,
  SkipForward,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  Undo2,
  Upload,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
// Gotowe ruchy postaci — te same presety czyta renderer (drawScene).
const CAST_MOTIONS = [
  { id: 'none', label: 'Bez ruchu' },
  { id: 'pop', label: 'Wskok (pop)' },
  { id: 'slide-left', label: 'Wjazd z lewej' },
  { id: 'slide-right', label: 'Wjazd z prawej' },
  { id: 'float', label: 'Lekkie unoszenie' },
  { id: 'bob', label: 'Podskoki' },
  { id: 'shake', label: 'Drżenie' },
  { id: 'pulse', label: 'Pulsowanie' },
  { id: 'spin-in', label: 'Obrót przy wejściu' },
] as const;

import {
  ARM_POSES,
  AVAILABLE_VOICE_PRESETS,
  selectableVoicePreset,
  BACKGROUNDS,
  BUILTIN_PROPS,
  CAMERA_MOVES,
  cloneVoicePreset,
  EMOTIONS,
  estimatePolishDuration,
  OVERLAY_EFFECTS,
  VOICE_PRESETS,
} from '../data/presets';
import {
  AUTO_TRIM_REC_STORAGE_KEY,
  RAW_MIC_STORAGE_KEY,
  audioBufferToWavBlob,
  clearVoiceProcessingCache,
  computeTextLipSync,
  computeWaveformBars,
  decodeBlobToAudioBuffer,
  detectSpeechBounds,
  getAudioContext,
  getEffectiveSpeakDuration,
  getStudioMicConstraints,
  getStudioRecorderConfig,
  mixFullEpisodeAudio,
  processVoiceBuffer,
  resolveSceneAudio,
  type ResolvedSceneAudio,
} from '../lib/audioEngine';
import {
  loadAudioBlob,
  preloadCustomImage,
  preloadStaticImage,
  removeAudioBlob,
  saveAudioBlob,
  saveImageBlob,
} from '../lib/audioStore';
import {
  clearBackgroundCache,
  getCanvasSize,
  getDefaultPropAnchor,
  INTRO_DURATION_SEC,
  OUTRO_DURATION_SEC,
  renderIntroCard,
  renderOutroCard,
  renderSceneFrame,
  type CanvasResolutionPreset,
} from '../lib/drawScene';
import type {
  ArmPose,
  BackgroundId,
  BrandingConfig,
  BuiltinPropId,
  CameraMove,
  CharacterConfig,
  Emotion,
  Episode,
  OverlayEffect,
  PropAnchor,
  Scene,
  StageSlot,
  SubtitleStyle,
  ThumbnailConfig,
  VoiceEffectSettings,
  VoiceFilterMode,
  VoicePresetId,
} from '../types/studio';
import { ExportModal } from './ExportModal';
import { DesktopTimeline, type TimelineLayout } from './DesktopTimeline';
import { TeleprompterModal } from './TeleprompterModal';
import { AppDock, type AppDockEntry } from './AppDock';
import { useConfirm } from './ConfirmDialog';
import { GeneralRecordingsModal } from './GeneralRecordingsModal';
import { SceneNoteModal } from './SceneNoteModal';
import { applySceneTemplate, SCENE_TEMPLATES } from '../lib/sceneTemplates';
import { auditEpisode } from '../lib/episodeQa';
import { auditRetention, describeRetentionScore } from '../lib/retention';
import { buildSceneLipEnvelope, describeEnvelope, sceneEnvelope } from '../lib/lipSync';
import { cycleFocus, describeFocus, focusRect, sceneFocusTargets, veilStyle } from '../lib/elementIsolation';
import HelpCenter, { type HelpTab } from './HelpCenter';
import { hasUnseenChanges, loadChangelogSeen } from '../lib/changelog';
import { loadTutorialState, shouldAutoStart } from '../lib/onboarding';
import {
  formatMusicSize,
  loadMusicBed,
  loadMusicBedForMix,
  removeMusicBed,
  saveMusicBed,
  validateMusicFile,
} from '../lib/musicBed';
import {
  captureCastGroup,
  addCastGroup,
  applyCastGroup,
  describeCastGroup,
  groupMatchesScene,
  loadCastGroups,
  persistCastGroups,
  removeCastGroup,
  type CastGroup,
} from '../lib/castGroups';
import {
  addVariant,
  applyVariant,
  loadVariants,
  persistVariants,
  removeVariant,
  snapshotVariant,
  variantChanges,
  variantMatches,
  type SceneVariant,
} from '../lib/sceneVariants';
import { snapStagePoint } from '../lib/stageSnapping';
import {
  addStagingPreset,
  applyStagingPreset,
  captureStaging,
  loadStagingPresets,
  MAX_STAGING_NAME,
  persistStagingPresets,
  removeStagingPreset,
  type StagingPreset,
} from '../lib/stagingPresets';
import { addGeneralRecording, type GeneralRecording } from '../lib/generalRecordings';

interface StudioTabProps {
  episodes: Episode[];
  episode: Episode;
  characters: CharacterConfig[];
  branding?: BrandingConfig;
  thumbnailConfig?: ThumbnailConfig;
  onSelectEpisode: (id: string) => void;
  onUpdateEpisode: (ep: Episode) => void;
  onCreateEpisode?: (ep: Episode) => void;
  /** Usunięcie całego odcinka (razem z jego scenami i nagraniami). */
  onDeleteEpisode?: (id: string) => void;
  /** Dolny pasek działów na telefonie (Studio, Postacie, Miniatury, …). */
  mobileNav?: AppDockEntry[];
  onNavigate?: (id: AppDockEntry['id']) => void;
  onAudioSaved?: (audioId: string, blob: Blob) => void;
  onAudioDeleted?: (audioId: string) => void;
}

type InspectorTab = 'text' | 'voice' | 'scene' | 'motion' | 'background' | 'fx' | 'props';
type MobileSheetTab = 'scenes' | InspectorTab;

const SLOT_OPTIONS: Array<{ id: StageSlot; label: string }> = [
  { id: 'left', label: 'Lewo' },
  { id: 'center', label: 'Środek' },
  { id: 'right', label: 'Prawo' },
  { id: 'closeup-left', label: 'Zbliżenie L' },
  { id: 'closeup-center', label: 'Zbliżenie Ś' },
  { id: 'closeup-right', label: 'Zbliżenie P' },
  { id: 'peek-left', label: 'Wychyla się L' },
  { id: 'peek-right', label: 'Wychyla się P' },
];

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

interface ResolvedSceneMeta {
  totalDurationSec: number;
  speakDurationSec: number;
  isRealMic: boolean;
  lipEnvelope: Float32Array | null;
}

const LITE_MODE_STORAGE_KEY = 'odlotek_v1_lite_mode';

function detectLowRamDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return true;
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) return true;
  const isTouch =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  return window.innerWidth < 1024 || isTouch || isMobileUa;
}

function getVeryLowRamFlag(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) ||
    (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4)
  );
}

function readInitialLiteMode(): boolean {
  try {
    const saved = localStorage.getItem(LITE_MODE_STORAGE_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {}
  return detectLowRamDevice();
}

function buildEpisodeAudioKey(ep: Episode, characters: CharacterConfig[], sampleRate: number): string {
  const voiceDefaults = characters.map((c) => `${c.id}:${c.defaultVoicePreset}`).join(',');
  const sceneKey = ep.scenes
    .map((s) => {
      const fx = s.voiceEffects;
      return [
        s.id,
        s.speakerId,
        s.audioId ?? '',
        s.audioDurationSec ?? '',
        s.audioTrimStart ?? 0,
        s.audioTrimEnd ?? 0,
        s.durationSec,
        s.pauseAfterSec,
        s.muteBgm ? 1 : 0,
        s.text.length,
        s.text,
        fx.presetId,
        fx.pitchSemitones,
        fx.speed,
        fx.filterMode,
        fx.gain,
        fx.noiseGate ? 1 : 0,
        fx.compressor ? 1 : 0,
        fx.normalize ? 1 : 0,
        fx.studioEnhance === false ? 0 : 1,
        fx.deEsser === false ? 0 : 1,
        fx.subLayer ? 1 : 0,
        fx.echoAmount,
        fx.reverbAmount,
        fx.subLayer ? 1 : 0,
      ].join('|');
    })
    .join('##');
  return `${sampleRate}|${ep.id}|${ep.bgmId}|${ep.bgmVolume}|${ep.bgmDucking ? 1 : 0}|${ep.demoVoiceMode}|${ep.includeIntro ? 1 : 0}|${ep.includeOutro ? 1 : 0}|${voiceDefaults}||${sceneKey}`;
}

export const StudioTab: React.FC<StudioTabProps> = ({
  episodes,
  episode,
  characters,
  branding,
  thumbnailConfig,
  onSelectEpisode,
  onUpdateEpisode,
  mobileNav,
  onNavigate,
  onCreateEpisode,
  onDeleteEpisode,
  onAudioSaved,
  onAudioDeleted,
}) => {
  const [voiceMenu, setVoiceMenu] = useState<{ x: number; y: number; sceneId: string } | null>(null);
  const [sceneMenu, setSceneMenu] = useState<{ x: number; y: number; sceneId: string } | null>(null);
  const [selectedSceneId, setSelectedSceneId] = useState<string>(episode.scenes[0]?.id ?? '');
  const hitRegionsRef = useRef<SceneHitRegion[]>([]);
  const [focusedElement, setFocusedElement] = useState<'speaker' | 'prop' | 'text' | 'background' | `extra-${number}` | null>(null);
  // Explicit user preference for studio chrome only; never affects the rendered episode.
  const [studioMotion, setStudioMotion] = useState(() => {
    try { return localStorage.getItem('odlotek_studio_ui_motion') !== 'off'; } catch { return true; }
  });
  const [motionDemo, setMotionDemo] = useState(0);
  const toggleStudioMotion = () => {
    const next = !studioMotion;
    setStudioMotion(next);
    try { localStorage.setItem('odlotek_studio_ui_motion', next ? 'on' : 'off'); } catch { /* Storage may be unavailable. */ }
    if (next) setMotionDemo(v => v + 1);
  };
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('voice');
  const [mobileSheetTab, setMobileSheetTab] = useState<MobileSheetTab>('scenes');
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [mobileStageTools, setMobileStageTools] = useState(false);
  // Zwinięty na start: rozwinięty pas scen zabierał ~48 px podglądu na każdym
  // ekranie telefonu. Otwiera się jednym dotknięciem z doku albo z nagłówka.
  const [mobileStoryboardOpen, setMobileStoryboardOpen] = useState(false);
  const { confirm: confirmDeleteEpisode, dialog: deleteEpisodeDialog } = useConfirm();
  const [generalRecsOpen, setGeneralRecsOpen] = useState(false);
  const [noteSceneId, setNoteSceneId] = useState<string | null>(null);
  const [libraryMenu, setLibraryMenu] = useState<{ episodeId: string; x: number; y: number } | null>(null);
  const [libraryRename, setLibraryRename] = useState<{ episodeId: string; value: string } | null>(null);
  const [episodePickerOpen, setEpisodePickerOpen] = useState(false);
  const [episodeQuery, setEpisodeQuery] = useState('');
  const [mobilePanelExpanded, setMobilePanelExpanded] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [storyboardOpen, setStoryboardOpen] = useState(true);
  const [shotOverviewOpen, setShotOverviewOpen] = useState(false);
  const [showPublishedEpisodes, setShowPublishedEpisodes] = useState(false);
  const [sceneTemplatesOpen, setSceneTemplatesOpen] = useState(false);
  const [stageEdit, setStageEdit] = useState<'none' | 'speaker' | 'prop'>('none');
  const [dragGuide, setDragGuide] = useState<{ x: number; y: number } | null>(null);
  /** Linie przyciągania pokazywane w trakcie przeciągania (0..1 kadru). */
  const [snapLines, setSnapLines] = useState<{ x: number | null; y: number | null } | null>(null);
  const dragTargetRef = useRef<{ sceneId: string; mode: 'speaker' | 'prop' | 'extra'; extraIndex?: number; pointerId: number } | null>(null);
  const [tabletInspectorOpen, setTabletInspectorOpen] = useState(false);
  useEffect(() => {
    if (!tabletInspectorOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTabletInspectorOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [tabletInspectorOpen]);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportClip, setExportClip] = useState(false);
  const [trailerProject, setTrailerProject] = useState<Episode | null>(null);
  const [trailerExport, setTrailerExport] = useState(false);
  const [pendingProjectScene, setPendingProjectScene] = useState<{episodeId:string;sceneId:string} | null>(null);
  const projects = getEpisodeProjects(episodes);
  const projectRoots = projects.map(project => project.episode);
  useEffect(() => {
    if (!trailerProject) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !trailerExport) {
        event.preventDefault(); event.stopImmediatePropagation(); setTrailerProject(null);
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [trailerProject, trailerExport]);
  // Na jakiej zakładce otworzyć Eksport. Lista odcinków potrzebuje tego, żeby
  // „Shortsy 9:16” prowadziły od razu do zwiastuna, a nie do ekranu renderu.
  const [exportTab, setExportTab] = useState<'render' | 'teaser' | 'parts' | 'publish'>('render');
  // Który odcinek ma otwartą kartkę z notatkami (null = żaden).
  const [notesEpisodeId, setNotesEpisodeId] = useState<string | null>(null);
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const [teleprompterStartId, setTeleprompterStartId] = useState<string | undefined>(undefined);
  // Centrum pomocy: przewodnik + skróty + „co nowego” (#pomoc).
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTab, setHelpTab] = useState<HelpTab>('guide');
  const [hasNews, setHasNews] = useState(() => hasUnseenChanges(loadChangelogSeen()));
  // Izolacja elementu (#7): przyciemnienie wszystkiego poza wybranym elementem.
  const [isolateMode, setIsolateMode] = useState(false);
  const [lipSyncBusy, setLipSyncBusy] = useState(false);
  // Warianty A/B sceny (#4): zapisane wersje kadru, przełączane jednym klikiem.
  const [variants, setVariants] = useState<Record<string, SceneVariant[]>>(() => loadVariants());
  const [variantName, setVariantName] = useState('');
  // Podkład muzyczny (#11) i grupy postaci (#8).
  const [musicMeta, setMusicMeta] = useState<{ size: number } | null>(null);
  const [musicBusy, setMusicBusy] = useState(false);
  const [castGroups, setCastGroups] = useState<CastGroup[]>(() => loadCastGroups());
  const [castGroupName, setCastGroupName] = useState('');

  // Metadane podkładu muzycznego (rozmiar pliku) po zmianie odcinka.
  useEffect(() => {
    if (episode.bgmId === 'none') {
      setMusicMeta(null);
      return;
    }
    let alive = true;
    void loadMusicBed(episode.id).then((blob) => {
      if (alive) setMusicMeta(blob ? { size: blob.size } : null);
    });
    return () => {
      alive = false;
    };
  }, [episode.id, episode.bgmId]);

  // Przewodnik startuje raz — przy pierwszym wejściu albo po nowej wersji tutorialu.
  useEffect(() => {
    if (shouldAutoStart(loadTutorialState())) {
      setHelpTab('guide');
      setHelpOpen(true);
    }
  }, []);
  /** Paleta poleceń (#29) — Ctrl/Cmd+K. */
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [paletteRecents, setPaletteRecents] = useState<string[]>(() => loadRecents());
  const [undoToast, setUndoToast] = useState<string | null>(null);
  const [historyCounts, setHistoryCounts] = useState<{ undo: number; redo: number }>({ undo: 0, redo: 0 });

  // Playback state (playhead updates via DOM refs during RAF so React doesn't re-render 60x/sec!)
  const [isPlaying, setIsPlaying] = useState(false);
  const [playMode, setPlayMode] = useState<'episode' | 'scene'>('episode');
  const [totalPlayDur, setTotalPlayDur] = useState(0);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [activePlaySceneId, setActivePlaySceneId] = useState<string | null>(null);

  // Fullscreen player & low-RAM ("Lekki" / "HD") performance mode state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsHudVisible, setFsHudVisible] = useState(true);
  const [isPortraitViewport, setIsPortraitViewport] = useState(false);
  const [liteMode, setLiteMode] = useState<boolean>(readInitialLiteMode);
  const liteModeRef = useRef(liteMode);
  const fsContainerRef = useRef<HTMLDivElement | null>(null);
  const fsHudTimerRef = useRef<number | null>(null);
  const isFullscreenRef = useRef(false);
  const playheadRef = useRef(0);
  const totalPlayDurRef = useRef(0);
  const playbackEpochRef = useRef(0);
  /** Tracks exact playing scene synchronously (even inside fullscreen or mid-transition) so Pause never jumps back! */
  const currentPlaySceneIdRef = useRef<string | null>(null);
  /** When true, idle effects preserve exact paused/scrubbed playhead timestamp instead of snapping to scene start */
  const preservePlayheadRef = useRef(false);
  /** Exact paused/scrubbed local frame time inside the current scene */
  const pausedLocalTimeRef = useRef<number | null>(null);
  const playheadLineRef = useRef<HTMLDivElement | null>(null);
  const desktopTimelinePlayheadRef = useRef<HTMLDivElement | null>(null);
  const timelineLayoutRef = useRef<TimelineLayout | null>(null);
  const undoStackRef = useRef<Episode[]>([]);
  const redoStackRef = useRef<Episode[]>([]);
  const lastUndoPushRef = useRef<{ ts: number; key: string }>({ ts: 0, key: '' });
  const undoToastTimerRef = useRef<number | null>(null);
  const inlineTimeRef = useRef<HTMLSpanElement | null>(null);
  const fsProgressFillRef = useRef<HTMLDivElement | null>(null);
  const fsTimeRef = useRef<HTMLSpanElement | null>(null);
  const audioMixCacheRef = useRef<{
    key: string;
    meta: ResolvedSceneMeta[];
    mixed: AudioBuffer;
    iDur: number;
    oDur: number;
  } | null>(null);

  const toggleLiteMode = useCallback(() => {
    setLiteMode((prev) => {
      const next = !prev;
      liteModeRef.current = next;
      try {
        localStorage.setItem(LITE_MODE_STORAGE_KEY, next ? '1' : '0');
      } catch {}
      clearBackgroundCache();
      return next;
    });
  }, []);

  useEffect(() => {
    liteModeRef.current = liteMode;
  }, [liteMode]);

  // Free previous episode's large AudioBuffer & GPU background bitmaps on episode switch (crucial on 3 GB RAM devices!)
  useEffect(() => {
    playbackEpochRef.current += 1;
    cancelAnimationFrame(rafRef.current);
    if (audioSrcRef.current) {
      try {
        audioSrcRef.current.stop();
        audioSrcRef.current.disconnect();
      } catch {}
      audioSrcRef.current = null;
    }
    setIsPlaying(false);
    setLoadingAudio(false);
    setActivePlaySceneId(null);
    currentPlaySceneIdRef.current = null;
    preservePlayheadRef.current = false;
    pausedLocalTimeRef.current = null;
    playheadRef.current = 0;
    audioMixCacheRef.current = null;
    clearVoiceProcessingCache();
    clearBackgroundCache();
    undoStackRef.current = [];
    redoStackRef.current = [];
    lastUndoPushRef.current = { ts: 0, key: '' };
    setHistoryCounts({ undo: 0, redo: 0 });
  }, [episode.id]);

  // Mic recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [useCountdown, setUseCountdown] = useState(false);
  const [rawMicMode, setRawMicMode] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(RAW_MIC_STORAGE_KEY);
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [autoTrimRec, setAutoTrimRec] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(AUTO_TRIM_REC_STORAGE_KEY);
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [batchTrimming, setBatchTrimming] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [testingVoice, setTestingVoice] = useState(false);
  const [previewPreset, setPreviewPreset] = useState<'original' | 'studio_pro' | null>(null);
  const [previewSceneId, setPreviewSceneId] = useState<string | null>(null);
  const voicePreviewEpochRef = useRef(0);
  const voicePreviewSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const stopVoicePreview = useCallback(() => {
    voicePreviewEpochRef.current++;
    const source = voicePreviewSourceRef.current;
    voicePreviewSourceRef.current = null;
    if (source) { try { source.stop(); source.disconnect(); } catch {} }
    setTestingVoice(false);
    setPreviewSceneId(null);
    setPreviewPreset(null);
  }, []);
  useEffect(() => {
    stopVoicePreview();
    return () => { voicePreviewEpochRef.current++; const source = voicePreviewSourceRef.current; voicePreviewSourceRef.current = null; if (source) { try { source.stop(); source.disconnect(); } catch {} } };
  }, [selectedSceneId, episode.id, stopVoicePreview]);

  // Live canvas & audio refs
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number>(0);
  const recRef = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    analyser: AnalyserNode;
    timerId: number;
    meterRaf: number;
    chunks: Blob[];
    startMs: number;
    targetSceneId: string;
  } | null>(null);
  const countdownRef = useRef<number | null>(null);

  const audioUploadRef = useRef<HTMLInputElement | null>(null);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const propUploadRef = useRef<HTMLInputElement | null>(null);

  // Keep selectedSceneId synced when switching episode
  useEffect(() => {
    if (!episode.scenes.some((s) => s.id === selectedSceneId)) {
      setSelectedSceneId(episode.scenes[0]?.id ?? '');
    }
  }, [episode.id, episode.scenes, selectedSceneId]);

  // Preload channel logo & any custom images
  useEffect(() => {
    preloadStaticImage('logo', '/branding/odlotek-logo.png');
    episode.scenes.forEach((sc) => {
      if (sc.customBgImageId) preloadCustomImage(sc.customBgImageId);
      if (sc.prop?.customImageId) preloadCustomImage(sc.prop.customImageId);
    });
  }, [episode]);

  const selectedScene = useMemo(
    () => episode.scenes.find((s) => s.id === selectedSceneId) ?? episode.scenes[0],
    [episode.scenes, selectedSceneId]
  );

  useEffect(() => { setFocusedElement(null); hitRegionsRef.current = []; }, [selectedSceneId, episode.id]);

  const selectedSceneIndex = useMemo(
    () => episode.scenes.findIndex((s) => s.id === selectedScene?.id),
    [episode.scenes, selectedScene]
  );

  const introDur = episode.includeIntro ? INTRO_DURATION_SEC : 0;
  const outroDur = episode.includeOutro ? OUTRO_DURATION_SEC : 0;

  const estTimeline = useMemo(() => {
    let cursor = introDur;
    const segments = episode.scenes.map((sc) => {
      const speak = getEffectiveSpeakDuration(sc);
      const dur = Math.max(0.35, speak) + Math.max(0, sc.pauseAfterSec);
      const seg = { id: sc.id, start: cursor, dur, speak };
      cursor += dur;
      return seg;
    });
    return { segments, total: cursor + outroDur };
  }, [episode.scenes, introDur, outroDur]);

  const showUndoToast = useCallback((msg: string) => {
    setUndoToast(msg);
    if (undoToastTimerRef.current) window.clearTimeout(undoToastTimerRef.current);
    undoToastTimerRef.current = window.setTimeout(() => setUndoToast(null), 1600);
  }, []);

  const pushUndoSnapshot = useCallback((coalesceKey?: string) => {
    const now = Date.now();
    if (
      coalesceKey &&
      lastUndoPushRef.current.key === coalesceKey &&
      now - lastUndoPushRef.current.ts < 750
    ) {
      lastUndoPushRef.current.ts = now;
      return;
    }
    const snap = structuredClone(episode);
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 45) undoStackRef.current.shift();
    redoStackRef.current = [];
    lastUndoPushRef.current = { ts: now, key: coalesceKey || '' };
    setHistoryCounts({ undo: undoStackRef.current.length, redo: 0 });
  }, [episode]);

  /**
   * Duplikat odcinka — robocza kopia „na próbę”, nie backup.
   *
   * Decyzje:
   * - sceny dostają **nowe ID**, bo render, zaznaczenie i undo trzymają je
   *   jako klucze; dwa odcinki z tymi samymi ID nadpisywałyby sobie stan,
   * - `audioId` zostaje **współdzielone** (nie kopiujemy megabajtów nagrań).
   *   Jest bezpieczne, bo usuwanie audio w `App.tsx` liczy referencje po
   *   wszystkich odcinkach i kasuje blob dopiero przy ostatniej,
   * - kopia trafia na początek listy i od razu się otwiera, żeby było
   *   widać, co się stało; `published` czyścimy — duplikat jest w pracy,
   * - `notes` kopiujemy: to najczęściej lista rzeczy do zrobienia, którą
   *   przy wariancie odcinka chce się mieć pod ręką.
   */
  const duplicateEpisode = useCallback(
    (source: Episode) => {
      if (!onCreateEpisode) return;
      const stamp = Date.now();
      const copy: Episode = {
        ...structuredClone(source),
        id: `ep-${stamp}`,
        title: `${source.title} (kopia)`,
        published: false,
        updatedAt: stamp,
        scenes: source.scenes.map((scene) => ({
          ...structuredClone(scene),
          id: `sc-${stamp}-${Math.random().toString(36).slice(2, 8)}`,
        })),
      };
      onCreateEpisode(copy);
      showUndoToast('Zrobiono kopię odcinka');
    },
    [onCreateEpisode, showUndoToast]
  );

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push(structuredClone(episode));
    lastUndoPushRef.current = { ts: 0, key: '' };
    setHistoryCounts({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    onUpdateEpisode({ ...prev, published: episode.published, updatedAt: Date.now() });
    showUndoToast('↩️ Cofnięto zmianę');
  }, [episode, onUpdateEpisode, showUndoToast]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push(structuredClone(episode));
    lastUndoPushRef.current = { ts: 0, key: '' };
    setHistoryCounts({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    onUpdateEpisode({ ...next, published: episode.published, updatedAt: Date.now() });
    showUndoToast('↪️ Ponowiono zmianę');
  }, [episode, onUpdateEpisode, showUndoToast]);

  const patchEpisode = useCallback(
    (patch: Partial<Episode>) => {
      const keys = Object.keys(patch).sort().join(',');
      pushUndoSnapshot(keys === 'bgmVolume' ? 'ep:bgmVolume' : undefined);
      onUpdateEpisode({ ...episode, ...patch, updatedAt: Date.now() });
    },
    [episode, onUpdateEpisode, pushUndoSnapshot]
  );

  const updateScene = useCallback(
    (sceneId: string, patch: Partial<Scene>, coalesceKey?: string) => {
      // Kłódka (#6): zablokowana scena przyjmuje wyłącznie zmianę samego `locked`.
      const current = episode.scenes.find((s) => s.id === sceneId);
      if (!canEditScene(current, patch)) {
        showUndoToast('🔒 Scena zablokowana — odblokuj kłódką, żeby ją zmienić');
        return;
      }
      const keys = Object.keys(patch);
      const isContinuous =
        keys.every((k) =>
          ['text', 'durationSec', 'pauseAfterSec', 'voiceNote', 'collabNote', 'bannerText', 'speakerScale', 'speakerPosition', 'prop', 'voiceEffects'].includes(k)
        );
      pushUndoSnapshot(coalesceKey ?? (isContinuous ? `sc:${sceneId}:${keys.join(',')}` : undefined));
      onUpdateEpisode({
        ...episode,
        updatedAt: Date.now(),
        scenes: episode.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
      });
    },
    [episode, onUpdateEpisode, pushUndoSnapshot, showUndoToast]
  );

  /** Warstwy obsady: przesuwa postać o jedną warstwę w tył (−1) lub w przód (+1). */
  const moveCastLayer = useCallback(
    (index: number, dir: -1 | 1) => {
      const scene = selectedScene;
      if (!scene) return;
      const listed = scene.extras.map((ex, i) => ({
        ex,
        i,
        layer: typeof ex.z === 'number' ? ex.z : ex.slot.startsWith('peek-') ? -1000 + i : i,
      }));
      const sorted = [...listed].sort((a, b) => a.layer - b.layer || a.i - b.i);
      const pos = sorted.findIndex((it) => it.i === index);
      const target = pos + dir;
      if (pos < 0 || target < 0 || target >= sorted.length) return;
      [sorted[pos], sorted[target]] = [sorted[target], sorted[pos]];
      const next = [...scene.extras];
      sorted.forEach((it, rank) => {
        next[it.i] = { ...it.ex, z: rank };
      });
      updateScene(scene.id, { extras: next });
      showUndoToast(dir > 0 ? '⬆️ Postać bliżej widza' : '⬇️ Postać dalej od widza');
    },
    [selectedScene, showUndoToast, updateScene]
  );

  // Własne presety ustawienia: trzymane lokalnie, wspólne dla wszystkich odcinków.
  const [stagingPresets, setStagingPresets] = useState<StagingPreset[]>(() => loadStagingPresets());

  // Presety w chmurze (#28): po pobraniu w Odcinkach odświeżamy listy w studiu,
  // żeby nowe ustawienia i brzmienia były od razu dostępne bez przeładowania.
  useEffect(() => {
    const reload = () => {
      setStagingPresets(loadStagingPresets());
      setVoiceBank(loadVoicePresets());
    };
    window.addEventListener('odlotek:presets-updated', reload);
    return () => window.removeEventListener('odlotek:presets-updated', reload);
  }, []);
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [qaOpen, setQaOpen] = useState(false);
  // WIELOKROTNY WYBÓR SCEN (#1): tryb zaznaczania + akcje masowe.
  const [multiMode, setMultiMode] = useState(false);
  const [multiSelected, setMultiSelected] = useState<string[]>([]);
  const multiStats = useMemo(() => selectionStats(episode.scenes, multiSelected), [episode.scenes, multiSelected]);
  const applyBulk = (patch: Partial<Scene>, note: string) => {
    const result = bulkPatch(episode.scenes, multiSelected, patch, { includeLocked: true });
    if (result.changed === 0) {
      showUndoToast('Nic nie wybrano');
      return;
    }
    patchEpisode({ scenes: result.scenes });
    showUndoToast(`${note} (${result.changed} scen)`);
  };
  /** Historia wersji (#15): migawki odcinka trzymane lokalnie. */
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<EpisodeSnapshot[]>(() => loadHistory());
  const [historyLabel, setHistoryLabel] = useState('');
  const episodeSnapshots = useMemo(() => snapshotsForEpisode(history, episode.id), [history, episode.id]);
  const commitHistory = (next: EpisodeSnapshot[]) => {
    setHistory(next);
    persistHistory(next);
  };
  const saveSnapshot = () => {
    const snapshot = createSnapshot(episode, historyLabel);
    commitHistory(addSnapshot(history, snapshot));
    setHistoryLabel('');
    showUndoToast(`💾 Zapisano wersję „${snapshot.label}”`);
  };
  const restoreVersion = (snapshot: EpisodeSnapshot) => {
    pushUndoSnapshot();
    const restored = restoreSnapshot(snapshot);
    onUpdateEpisode({ ...restored, published: episode.published });
    lastUndoPushRef.current = { ts: 0, key: '' };
    setHistoryOpen(false);
    showUndoToast(`↩️ Przywrócono „${snapshot.label}” (Ctrl+Z cofa)`);
  };
  /** Własne brzmienia głosu (#12): zapisane efekty, wspólne dla wszystkich odcinków. */
  const [voiceBank, setVoiceBank] = useState<VoiceSoundPreset[]>(() => loadVoicePresets());
  const [voicePresetName, setVoicePresetName] = useState('');
  /** Schowek ustawienia: kopiuj w jednej scenie, wklej w drugiej. */
  const stagingClipboardRef = useRef<StagingPreset | null>(null);
  const [hasStagingClipboard, setHasStagingClipboard] = useState(false);

  const copyStagingToClipboard = useCallback(() => {
    if (!selectedScene) return;
    stagingClipboardRef.current = captureStaging(selectedScene, 'Schowek');
    setHasStagingClipboard(true);
    showUndoToast('📋 Ustawienie skopiowane (Ctrl+Shift+V wkleja)');
  }, [selectedScene, showUndoToast]);

  const pasteStagingClipboard = useCallback(() => {
    if (!selectedScene) return;
    const preset = stagingClipboardRef.current;
    if (!preset) {
      showUndoToast('Schowek pusty — najpierw skopiuj ustawienie');
      return;
    }
    updateScene(selectedScene.id, applyStagingPreset(preset, selectedScene));
    showUndoToast('📋 Ustawienie wklejone');
  }, [selectedScene, showUndoToast, updateScene]);

  /** Jedno kliknięcie: weź ustawienie poprzedniej sceny i nałóż na tę. */
  const copyStagingFromPreviousScene = useCallback(() => {
    if (!selectedScene) return;
    const prev = episode.scenes[selectedSceneIndex - 1];
    if (!prev) {
      showUndoToast('To pierwsza scena — nie ma z czego kopiować');
      return;
    }
    updateScene(selectedScene.id, applyStagingPreset(captureStaging(prev, 'Poprzednia scena'), selectedScene));
    showUndoToast('⤴️ Ustawienie z poprzedniej sceny');
  }, [episode.scenes, selectedScene, selectedSceneIndex, showUndoToast, updateScene]);

  const saveCurrentStagingAsPreset = useCallback(() => {
    if (!selectedScene) return;
    const preset = captureStaging(selectedScene, presetNameDraft || `Ustawienie ${stagingPresets.length + 1}`);
    const next = addStagingPreset(stagingPresets, preset);
    setStagingPresets(next);
    persistStagingPresets(next);
    setPresetNameDraft('');
    showUndoToast(`💾 Zapisano preset „${preset.name}”`);
  }, [presetNameDraft, selectedScene, showUndoToast, stagingPresets]);

  const loadPresetIntoScene = useCallback(
    (preset: StagingPreset) => {
      if (!selectedScene) return;
      updateScene(selectedScene.id, applyStagingPreset(preset, selectedScene));
      showUndoToast(`🎬 Preset „${preset.name}” nałożony`);
    },
    [selectedScene, showUndoToast, updateScene]
  );

  const deleteStagingPreset = useCallback(
    (id: string) => {
      const next = removeStagingPreset(stagingPresets, id);
      setStagingPresets(next);
      persistStagingPresets(next);
      showUndoToast('🗑️ Preset usunięty');
    },
    [showUndoToast, stagingPresets]
  );

  // Raport kontroli jakości liczony tylko wtedy, gdy panel jest otwarty.
  const qaReport = useMemo(() => (qaOpen ? auditEpisode(episode, estTimeline.total) : null), [qaOpen, episode, estTimeline.total]);
  // Retencja (#21) — audyt tempa liczony razem z QA, bo to ta sama decyzja „wysyłać?".
  const retentionReport = useMemo(() => (qaOpen ? auditRetention(episode) : null), [qaOpen, episode]);

  /** Czas wewnątrz zaznaczonej sceny (0..dur) — na nim stawiamy klucze ruchu. */
  const sceneLocalTime = useCallback(() => {
    if (!selectedScene) return 0;
    const seg = estTimeline.segments[selectedSceneIndex];
    const start = seg?.start ?? 0;
    const dur = Math.max(0.4, seg?.dur ?? getEffectiveSpeakDuration(selectedScene));
    return Math.max(0, Math.min(dur, playheadRef.current - start));
  }, [estTimeline, selectedScene, selectedSceneIndex]);

  /** Dodaje klucz w miejscu, w którym postać stoi teraz (albo w bieżącym czasie). */
  const addCastKey = useCallback(
    (index: number) => {
      const scene = selectedScene;
      if (!scene) return;
      const ex = scene.extras[index];
      if (!ex) return;
      const seg = estTimeline.segments[selectedSceneIndex];
      const dur = Math.max(0.4, seg?.dur ?? getEffectiveSpeakDuration(scene));
      const t = Math.min(1, Math.max(0, sceneLocalTime() / dur));
      const next = [...scene.extras];
      const keys = [...(ex.keys ?? [])];
      const existing = keys.findIndex((k) => Math.abs(k.t - t) < 0.005);
      const x = ex.x ?? 0.5;
      const y = ex.y ?? 0.8;
      if (existing >= 0) {
        keys[existing] = { ...keys[existing], x, y };
      } else {
        keys.push({ t, x, y, rotation: ex.rotation ?? 0 });
        keys.sort((a, b) => a.t - b.t);
      }
      next[index] = { ...ex, x, y, keys };
      updateScene(scene.id, { extras: next });
      showUndoToast(`🎯 Klucz w ${(t * dur).toFixed(1)}s (${keys.length} na trasie)`);
    },
    [estTimeline, sceneLocalTime, selectedScene, selectedSceneIndex, showUndoToast, updateScene]
  );

  const updateCastKey = useCallback(
    (index: number, keyIndex: number, patch: Partial<{ t: number; x: number; y: number; rotation: number }>) => {
      const scene = selectedScene;
      if (!scene) return;
      const ex = scene.extras[index];
      if (!ex?.keys) return;
      const next = [...scene.extras];
      const keys = ex.keys.map((k, i) => (i === keyIndex ? { ...k, ...patch } : k));
      keys.sort((a, b) => a.t - b.t);
      next[index] = { ...ex, keys };
      updateScene(scene.id, { extras: next });
    },
    [selectedScene, updateScene]
  );

  const removeCastKey = useCallback(
    (index: number, keyIndex: number) => {
      const scene = selectedScene;
      if (!scene) return;
      const ex = scene.extras[index];
      if (!ex?.keys) return;
      const next = [...scene.extras];
      next[index] = { ...ex, keys: ex.keys.filter((_, i) => i !== keyIndex) };
      updateScene(scene.id, { extras: next });
    },
    [selectedScene, updateScene]
  );

  /** Klucze mówiącego — ta sama mechanika co trasa obsady. */
  const addSpeakerKey = useCallback(() => {
    const scene = selectedScene;
    if (!scene) return;
    const seg = estTimeline.segments[selectedSceneIndex];
    const dur = Math.max(0.4, seg?.dur ?? getEffectiveSpeakDuration(scene));
    const t = Math.min(1, Math.max(0, sceneLocalTime() / dur));
    const base = scene.speakerPosition ?? { x: 0.5, y: 0.86 };
    const keys = [...(scene.speakerKeys ?? [])];
    const existing = keys.findIndex((k) => Math.abs(k.t - t) < 0.005);
    if (existing >= 0) keys[existing] = { ...keys[existing], x: base.x, y: base.y };
    else {
      keys.push({ t, x: base.x, y: base.y, rotation: 0 });
      keys.sort((a, b) => a.t - b.t);
    }
    updateScene(scene.id, { speakerPosition: base, speakerKeys: keys, speakerSlot: 'center' });
    showUndoToast(`🎯 Klucz mówiącego w ${(t * dur).toFixed(1)}s`);
  }, [estTimeline, sceneLocalTime, selectedScene, selectedSceneIndex, showUndoToast, updateScene]);

  const updateSpeakerKey = useCallback(
    (keyIndex: number, patch: Partial<{ t: number; x: number; y: number; rotation: number }>) => {
      const scene = selectedScene;
      if (!scene?.speakerKeys) return;
      const keys = scene.speakerKeys.map((k, i) => (i === keyIndex ? { ...k, ...patch } : k));
      keys.sort((a, b) => a.t - b.t);
      updateScene(scene.id, { speakerKeys: keys });
    },
    [selectedScene, updateScene]
  );

  const applyContinuousNarrationTake = useCallback(
    (patches: Array<{ sceneId: string; patch: Partial<Scene> }>) => {
      // Zablokowane sceny nie dostają nowego cięcia (kłódka działa też tutaj).
      const bySceneId = new Map(
        patches
          .filter((entry) => !isSceneLocked(episode.scenes.find((s) => s.id === entry.sceneId)))
          .map((entry) => [entry.sceneId, entry.patch])
      );
      const skipped = patches.length - bySceneId.size;
      pushUndoSnapshot();
      onUpdateEpisode({
        ...episode,
        updatedAt: Date.now(),
        scenes: episode.scenes.map((item) => {
          const patch = bySceneId.get(item.id);
          return patch ? { ...item, ...patch } : item;
        }),
      });
      if (skipped > 0) showUndoToast(`🔒 Pominięto ${skipped} zablokowanych scen`);
      audioMixCacheRef.current = null;
      clearVoiceProcessingCache();
    },
    [episode, onUpdateEpisode, pushUndoSnapshot, showUndoToast]
  );

  const updateVoiceFx = (patch: Partial<VoiceEffectSettings>) => {
    if (!selectedScene) return;
    updateScene(selectedScene.id, {
      voiceEffects: { ...selectedScene.voiceEffects, ...patch },
    });
  };

  // Direct DOM updater for playhead & timer labels (zero React re-renders inside 30/60fps RAF loop!)
  const syncPlayheadDom = useCallback(
    (sec: number, total: number, updateText = true, timelineSecOverride?: number) => {
      const displaySec = typeof timelineSecOverride === 'number' ? timelineSecOverride : sec;
      playheadRef.current = displaySec;
      const pct = total > 0 ? Math.max(0, Math.min(100, (sec / total) * 100)) : 0;
      if (playheadLineRef.current) {
        const linePct =
          typeof timelineSecOverride === 'number' && estTimeline.total > 0
            ? Math.max(0, Math.min(100, (timelineSecOverride / estTimeline.total) * 100))
            : pct;
        playheadLineRef.current.style.left = `${linePct.toFixed(3)}%`;
      }
      if (desktopTimelinePlayheadRef.current && timelineLayoutRef.current) {
        const px = timelineLayoutRef.current.secToPx(displaySec);
        desktopTimelinePlayheadRef.current.style.left = `${px.toFixed(1)}px`;
      }
      if (fsProgressFillRef.current) {
        fsProgressFillRef.current.style.width = `${pct.toFixed(3)}%`;
      }
      if (updateText) {
        const formatted = formatTime(displaySec);
        if (inlineTimeRef.current) inlineTimeRef.current.textContent = formatted;
        if (fsTimeRef.current) fsTimeRef.current.textContent = formatted;
      }
    },
    [estTimeline.total]
  );

  /** Explicitly select a scene (from list, timeline clip, or arrows) and snap the playhead cleanly to its start */
  const selectSceneAndSnap = useCallback((sceneId: string) => {
    preservePlayheadRef.current = false;
    pausedLocalTimeRef.current = null;
    setSelectedSceneId(sceneId);
  }, []);

  /** Render exact frame at any episode timestamp while paused / scrubbing (Premiere-style live scrub!) */
  const drawFrameAtEpisodeSec = useCallback(
    (targetSec: number) => {
      const canvas = stageCanvasRef.current;
      if (!canvas) return;
      const isLite = liteModeRef.current;
      const resPreset: CanvasResolutionPreset = isLite ? (isFullscreenRef.current ? '540p' : '360p') : '720p';
      const { w, h } = getCanvasSize(episode.aspectRatio, resPreset);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const c2d = canvas.getContext('2d');
      if (!c2d) return;

      const t = Math.max(0, Math.min(estTimeline.total, targetSec));
      if (introDur > 0 && t < introDur) {
        renderIntroCard(c2d, episode, t);
        return;
      }
      const seg = estTimeline.segments.find((s) => t >= s.start && t < s.start + s.dur);
      if (seg) {
        const sc = episode.scenes.find((s) => s.id === seg.id);
        if (sc) {
          const localT = Math.max(0, t - seg.start);
          pausedLocalTimeRef.current = localT;
          renderSceneFrame(
            c2d,
            sc,
            characters,
            episode.aspectRatio,
            episode.subtitleStyle,
            false,
            localT,
            seg.speak,
            0,
            false,
            { previewCache: true, fastMode: isLite }
          );
          return;
        }
      }
      if (outroDur > 0 && t >= estTimeline.total - outroDur) {
        const mainChar = characters.find((c) => c.id === 'odlotek') ?? characters[0];
        renderOutroCard(c2d, episode, mainChar, Math.max(0, t - (estTimeline.total - outroDur)));
      }
    },
    [episode, characters, estTimeline, introDur, outroDur]
  );

  const handleTimelineLayoutChange = useCallback((layout: TimelineLayout) => {
    timelineLayoutRef.current = layout;
    if (desktopTimelinePlayheadRef.current) {
      desktopTimelinePlayheadRef.current.style.left = `${layout.secToPx(playheadRef.current).toFixed(1)}px`;
    }
  }, []);

  // Auto-hide fullscreen HUD cleanly while video plays
  const bumpFsHud = useCallback(
    (autoHideWhenPlaying = true) => {
      setFsHudVisible(true);
      if (fsHudTimerRef.current) {
        window.clearTimeout(fsHudTimerRef.current);
        fsHudTimerRef.current = null;
      }
      if (autoHideWhenPlaying && isPlaying && isFullscreenRef.current) {
        fsHudTimerRef.current = window.setTimeout(() => {
          setFsHudVisible(false);
        }, 2800);
      }
    },
    [isPlaying]
  );

  // Sync fullscreen ref, body scroll lock, portrait hint & native fullscreen exit (Android/Desktop)
  useEffect(() => {
    isFullscreenRef.current = isFullscreen;
    if (typeof document === 'undefined') return;
    if (isFullscreen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const checkOrient = () => setIsPortraitViewport(window.innerHeight > window.innerWidth);
      checkOrient();
      window.addEventListener('resize', checkOrient);
      window.addEventListener('orientationchange', checkOrient);
      bumpFsHud(true);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('resize', checkOrient);
        window.removeEventListener('orientationchange', checkOrient);
        if (fsHudTimerRef.current) {
          window.clearTimeout(fsHudTimerRef.current);
          fsHudTimerRef.current = null;
        }
      };
    } else {
      setFsHudVisible(true);
    }
  }, [isFullscreen, bumpFsHud]);

  useEffect(() => {
    const onNativeFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      if (!fsEl && isFullscreenRef.current) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onNativeFsChange);
    document.addEventListener('webkitfullscreenchange', onNativeFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onNativeFsChange);
      document.removeEventListener('webkitfullscreenchange', onNativeFsChange);
    };
  }, []);

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    setFsHudVisible(true);
    const el = fsContainerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (el) {
      try {
        if (typeof el.requestFullscreen === 'function') {
          const p = el.requestFullscreen();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (typeof el.webkitRequestFullscreen === 'function') {
          el.webkitRequestFullscreen();
        }
      } catch {
        // iOS Safari gracefully uses our fixed inset-0 theater fullscreen!
      }
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
        const p = doc.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        doc.webkitExitFullscreen();
      }
    } catch {}
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreenRef.current) exitFullscreen();
    else enterFullscreen();
  }, [enterFullscreen, exitFullscreen]);

  // ---- STOP / PAUSE PLAYBACK CLEANLY (stays locked at the exact paused scene & timestamp!) ----
  const stopPlayback = useCallback(
    (resetHead = false, keepSelectedScene = false) => {
      playbackEpochRef.current += 1;
      stopVoicePreview();
      cancelAnimationFrame(rafRef.current);
      if (audioSrcRef.current) {
        try {
          audioSrcRef.current.stop();
          audioSrcRef.current.disconnect();
        } catch {}
        audioSrcRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
      setLoadingAudio(false);
      setTestingVoice(false);

      if (keepSelectedScene) {
        preservePlayheadRef.current = false;
        pausedLocalTimeRef.current = null;
        currentPlaySceneIdRef.current = null;
        const selectedStart = estTimeline.segments.find((seg) => seg.id === selectedSceneId)?.start ?? 0;
        syncPlayheadDom(selectedStart, estTimeline.total, true);
      } else if (resetHead) {
        preservePlayheadRef.current = false;
        pausedLocalTimeRef.current = null;
        currentPlaySceneIdRef.current = null;
        syncPlayheadDom(0, estTimeline.total, true);
      } else {
        // Keep exact playhead timestamp & sync selected scene so Pause NEVER jumps back to the last edited clip!
        const pausedSec = Math.max(0, Math.min(estTimeline.total, playheadRef.current));
        preservePlayheadRef.current = true;
        const liveId = currentPlaySceneIdRef.current;
        if (liveId && !liveId.startsWith('__') && episode.scenes.some((s) => s.id === liveId)) {
          setSelectedSceneId(liveId);
        } else {
          const hit = estTimeline.segments.find(
            (seg) => pausedSec >= seg.start && pausedSec < seg.start + seg.dur
          );
          if (hit) setSelectedSceneId(hit.id);
        }
        syncPlayheadDom(pausedSec, estTimeline.total, true);
      }
      setIsPlaying(false);
      setActivePlaySceneId(null);
      if (isFullscreenRef.current) setFsHudVisible(true);
    },
    [syncPlayheadDom, estTimeline, episode.scenes, stopVoicePreview, selectedSceneId]
  );

  // Stop recording & playback + release offscreen GPU & audio RAM caches on unmount
  useEffect(() => {
    return () => {
      playbackEpochRef.current += 1;
      cancelAnimationFrame(rafRef.current);
      if (audioSrcRef.current) {
        try {
          audioSrcRef.current.stop();
          audioSrcRef.current.disconnect();
        } catch {}
        audioSrcRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
      audioMixCacheRef.current = null;
      clearBackgroundCache();
      if (countdownRef.current) clearInterval(countdownRef.current);
      if (fsHudTimerRef.current) clearTimeout(fsHudTimerRef.current);
      if (recRef.current) {
        clearInterval(recRef.current.timerId);
        cancelAnimationFrame(recRef.current.meterRaf);
        recRef.current.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Draw static / idle preview frame when not playing (Lekki mode: 360p inline / 540p fullscreen; HD: 720p)
  useEffect(() => {
    if (isPlaying) return;
    const canvas = stageCanvasRef.current;
    if (!canvas || !selectedScene) return;
    const isLite = liteMode;
    const resPreset: CanvasResolutionPreset = isLite ? (isFullscreen ? '540p' : '360p') : '720p';
    const { w, h } = getCanvasSize(episode.aspectRatio, resPreset);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const seg = estTimeline.segments[selectedSceneIndex];
    const segStart = seg?.start ?? 0;
    const keepExact = preservePlayheadRef.current;
    const targetSec = keepExact
      ? Math.max(0, Math.min(estTimeline.total, playheadRef.current))
      : segStart;
    syncPlayheadDom(targetSec, estTimeline.total, true);

    let alive = true;
    const draw = async () => {
      await preloadStaticImage('logo', '/branding/odlotek-logo.png');
      if (selectedScene.customBgImageId) await preloadCustomImage(selectedScene.customBgImageId);
      if (selectedScene.prop?.customImageId) await preloadCustomImage(selectedScene.prop.customImageId);
      if (!alive) return;

      // If paused inside Intro or Outro card, keep displaying that exact card frame!
      if (keepExact && introDur > 0 && targetSec < introDur) {
        renderIntroCard(ctx, episode, targetSec);
        return;
      }
      if (keepExact && outroDur > 0 && targetSec >= estTimeline.total - outroDur) {
        const mainChar = characters.find((c) => c.id === 'odlotek') ?? characters[0];
        renderOutroCard(ctx, episode, mainChar, Math.max(0, targetSec - (estTimeline.total - outroDur)));
        return;
      }

      const speakDur = seg?.speak ?? getEffectiveSpeakDuration(selectedScene);
      const localT =
        keepExact && pausedLocalTimeRef.current !== null
          ? Math.max(0, Math.min(seg?.dur ?? speakDur, pausedLocalTimeRef.current))
          : 0.25;
      renderSceneFrame(
        ctx,
        selectedScene,
        characters,
        episode.aspectRatio,
        episode.subtitleStyle,
        false,
        localT,
        speakDur,
        0,
        false,
        { previewCache: true, fastMode: isLite, onHitRegions: regions => { hitRegionsRef.current = regions; } }
      );
    };
    draw();
    return () => { alive = false; };
  }, [isPlaying, isFullscreen, liteMode, selectedScene, selectedSceneIndex, characters, episode, introDur, outroDur, estTimeline, syncPlayheadDom]);

  // ---- PLAY FULL EPISODE OR CURRENT SCENE (low-RAM 22kHz mono preview in Lekki mode, instant cache, zero per-frame React renders!) ----
  const startPlayback = useCallback(
    async (mode: 'episode' | 'scene', startAtSceneId?: string, startAtSec?: number) => {
      stopPlayback(false);
      if (episode.scenes.length === 0) return;
      const epoch = playbackEpochRef.current;

      setPlayMode(mode);
      const targetEpisode: Episode =
        mode === 'scene' && selectedScene
          ? { ...episode, includeIntro: false, includeOutro: false, scenes: [selectedScene] }
          : episode;

      try {
        const ctx = getAudioContext();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const iDur = mode === 'episode' && episode.includeIntro ? INTRO_DURATION_SEC : 0;
        const oDur = mode === 'episode' && episode.includeOutro ? OUTRO_DURATION_SEC : 0;

        // On 3 GB RAM / mobile "Lekki" mode, mix preview audio at 22050 Hz mono (~4.4x less RAM than 48kHz stereo!)
        const useLightAudio = liteModeRef.current;
        const mixSampleRate = useLightAudio ? Math.min(22050, ctx.sampleRate) : ctx.sampleRate;
        const mixChannels: 1 | 2 = useLightAudio ? 1 : 2;
        const cacheKey = `${mixChannels}ch|${buildEpisodeAudioKey(targetEpisode, characters, mixSampleRate)}`;

        let meta: ResolvedSceneMeta[];
        let mixed: AudioBuffer;

        if (audioMixCacheRef.current && audioMixCacheRef.current.key === cacheKey) {
          meta = audioMixCacheRef.current.meta;
          mixed = audioMixCacheRef.current.mixed;
        } else {
          setLoadingAudio(true);
          // Release previous big buffer BEFORE allocating new one so peak RAM never doubles!
          if (mode === 'episode') audioMixCacheRef.current = null;
          await preloadStaticImage('logo', '/branding/odlotek-logo.png');
          const useBabble = targetEpisode.demoVoiceMode === 'babble' ? 'babble' : 'silent';
          // Decode & resolve in fast parallel batches (babble runs in pure PCM ~0.4ms/scene!)
          const BATCH = useLightAudio ? 4 : 8;
          const resolved: ResolvedSceneAudio[] = new Array(targetEpisode.scenes.length);
          for (let i = 0; i < targetEpisode.scenes.length; i += BATCH) {
            if (playbackEpochRef.current !== epoch) {
              setLoadingAudio(false);
              return;
            }
            const slice = targetEpisode.scenes.slice(i, i + BATCH);
            const batchRes = await Promise.all(
              slice.map((sc) => resolveSceneAudio(sc, characters, useBabble, mixSampleRate))
            );
            for (let j = 0; j < batchRes.length; j++) resolved[i + j] = batchRes[j];
            if (slice.some((sc) => Boolean(sc.audioId))) {
              await new Promise<void>((r) => window.setTimeout(r, 0));
            }
          }
          const musicBed = await loadMusicBedForMix(targetEpisode);
          mixed = await mixFullEpisodeAudio(targetEpisode, resolved, iDur, oDur, mixSampleRate, mixChannels, { music: musicBed });
          // Immediately strip per-scene PCM AudioBuffers — keep ONLY tiny lip-sync metadata (~40 KB instead of ~65 MB!)
          meta = resolved.map((r) => ({
            totalDurationSec: r.totalDurationSec,
            speakDurationSec: r.speakDurationSec,
            isRealMic: r.isRealMic,
            lipEnvelope: r.lipEnvelope,
          }));
          resolved.length = 0;

          if (playbackEpochRef.current !== epoch) {
            setLoadingAudio(false);
            return;
          }
          if (mode === 'episode') {
            audioMixCacheRef.current = { key: cacheKey, meta, mixed, iDur, oDur };
          }
        }

        if (playbackEpochRef.current !== epoch) {
          setLoadingAudio(false);
          return;
        }

        const totalDur = mixed.duration;
        totalPlayDurRef.current = totalDur;

        // Compute optional start offset (exact timestamp or specific scene)
        const sceneBaseOffsetSec =
          mode === 'scene' && selectedScene
            ? estTimeline.segments.find((sg) => sg.id === selectedScene.id)?.start ?? 0
            : 0;
        let offsetSec = 0;
        if (mode === 'episode' && typeof startAtSec === 'number' && Number.isFinite(startAtSec)) {
          offsetSec = Math.max(0, Math.min(Math.max(0, totalDur - 0.05), startAtSec));
        } else if (mode === 'episode' && startAtSceneId) {
          let cur = iDur;
          for (let i = 0; i < targetEpisode.scenes.length; i++) {
            if (targetEpisode.scenes[i].id === startAtSceneId) {
              offsetSec = cur;
              break;
            }
            cur += meta[i].totalDurationSec;
          }
        }

        // Track exact current playing scene synchronously BEFORE first RAF frame (fixes rapid Pause right after Play!)
        if (mode === 'scene' && selectedScene) {
          currentPlaySceneIdRef.current = selectedScene.id;
        } else if (iDur > 0 && offsetSec < iDur) {
          currentPlaySceneIdRef.current = '__intro__';
        } else {
          let cur = iDur;
          let found: string | null = null;
          for (let i = 0; i < targetEpisode.scenes.length; i++) {
            if (offsetSec < cur + meta[i].totalDurationSec) {
              found = targetEpisode.scenes[i].id;
              pausedLocalTimeRef.current = Math.max(0, offsetSec - cur);
              break;
            }
            cur += meta[i].totalDurationSec;
          }
          currentPlaySceneIdRef.current = found ?? '__outro__';
        }
        preservePlayheadRef.current = true;

        // Re-ensure AudioContext is unlocked right before starting buffer (mobile Chrome can re-suspend after async work!)
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const src = ctx.createBufferSource();
        src.buffer = mixed;
        src.connect(ctx.destination);
        audioSrcRef.current = src;

        setTotalPlayDur(totalDur);
        setIsPlaying(true);
        setLoadingAudio(false);
        syncPlayheadDom(
          offsetSec,
          totalDur,
          true,
          mode === 'scene' ? sceneBaseOffsetSec + offsetSec : undefined
        );

        const startedAtCtx = ctx.currentTime - offsetSec;
        let startedAtWallMs = performance.now() - offsetSec * 1000;
        let lastCtxTime = ctx.currentTime;
        let lastCtxMovedMs = performance.now();
        let lastResumeAttemptMs = 0;
        src.start(0, offsetSec);

        // Optional Polish browser Web Speech preview for unrecorded lines
        let lastTtsScene = '';
        const triggerTtsIfNeeded = (sc: Scene, res: ResolvedSceneMeta) => {
          if (targetEpisode.demoVoiceMode !== 'tts' || res.isRealMic || lastTtsScene === sc.id) return;
          lastTtsScene = sc.id;
          if ('speechSynthesis' in window && sc.text.trim() && !/^\.+$/.test(sc.text.trim())) {
            try {
              window.speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance(sc.text);
              u.lang = 'pl-PL';
              // Preferuj polski głos — domyślny bywa angielski i czyta „ł” po angielsku.
              const polishVoice = window.speechSynthesis
                .getVoices()
                .find((voice) => voice.lang?.toLowerCase().startsWith('pl'));
              if (polishVoice) u.voice = polishVoice;
              const sem = sc.voiceEffects.pitchSemitones;
              u.pitch = Math.max(0.5, Math.min(1.8, 1 + sem * 0.06));
              u.rate = Math.max(0.85, Math.min(1.4, sc.voiceEffects.speed * 1.05));
              window.speechSynthesis.speak(u);
            } catch {}
          }
        };

        const veryLowRam = getVeryLowRamFlag();
        let lastDrawMs = -999;
        let lastTextMs = -999;
        let lastReportedSceneId = '';

        const mainChar = characters.find((c) => c.id === 'odlotek') ?? characters[0];

        const tick = (nowMs: number) => {
          if (playbackEpochRef.current !== epoch) return;

          // Hybrid AudioContext + monotonic wall-clock timer: prevents freezes if mobile Chrome stalls AudioContext,
          // AND re-anchors wall clock whenever AudioContext runs normally so tab-switches never drift!
          const curCtx = ctx.currentTime;
          const ctxElapsed = curCtx - startedAtCtx;
          if (Math.abs(curCtx - lastCtxTime) > 0.0005) {
            lastCtxTime = curCtx;
            lastCtxMovedMs = nowMs;
            startedAtWallMs = nowMs - ctxElapsed * 1000;
          } else if (nowMs - lastCtxMovedMs > 260 && nowMs - lastResumeAttemptMs > 800) {
            lastResumeAttemptMs = nowMs;
            if (ctx.state !== 'running') ctx.resume().catch(() => {});
          }
          const wallElapsed = (nowMs - startedAtWallMs) / 1000;
          const t = Math.max(0, nowMs - lastCtxMovedMs > 300 ? wallElapsed : ctxElapsed);

          if (t >= totalDur) {
            if (mode === 'scene' && selectedScene) {
              // Single-scene preview finished → return cleanly to the start of THIS scene (not 0:00!)
              preservePlayheadRef.current = false;
              pausedLocalTimeRef.current = null;
              syncPlayheadDom(sceneBaseOffsetSec, estTimeline.total, true);
              stopPlayback(false);
            } else {
              // Full episode finished → stop cleanly at 0:00 ready to replay
              stopPlayback(true);
            }
            return;
          }

          const shouldUpdateText = nowMs - lastTextMs >= 100;
          if (shouldUpdateText) lastTextMs = nowMs;
          if (!isScrubbingRef.current) {
            syncPlayheadDom(
              t,
              totalDur,
              shouldUpdateText,
              mode === 'scene' ? sceneBaseOffsetSec + t : undefined
            );
          }

          const isLiteNow = liteModeRef.current;
          // 24 fps cartoon cadence on <=4GB RAM devices, 30 fps in Lekki mode, uncapped in HD desktop!
          const minFrameIntervalMs = isLiteNow ? (veryLowRam ? 40 : 31) : 0;

          if (nowMs - lastDrawMs >= minFrameIntervalMs) {
            lastDrawMs = nowMs;
            const canvas = stageCanvasRef.current;
            if (canvas) {
              const resPreset: CanvasResolutionPreset = isLiteNow
                ? isFullscreenRef.current
                  ? '540p'
                  : '360p'
                : '720p';
              const { w, h } = getCanvasSize(episode.aspectRatio, resPreset);
              if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
              }
              const c2d = canvas.getContext('2d');
              if (c2d) {
                try {
                  if (iDur > 0 && t < iDur) {
                    currentPlaySceneIdRef.current = '__intro__';
                    pausedLocalTimeRef.current = t;
                    if (lastReportedSceneId !== '__intro__') {
                      lastReportedSceneId = '__intro__';
                      startTransition(() => setActivePlaySceneId('__intro__'));
                    }
                    renderIntroCard(c2d, targetEpisode, t);
                  } else {
                    let cursor = iDur;
                    let drewScene = false;
                    for (let i = 0; i < targetEpisode.scenes.length; i++) {
                      const sc = targetEpisode.scenes[i];
                      const res = meta[i];
                      if (t < cursor + res.totalDurationSec || (i === targetEpisode.scenes.length - 1 && oDur <= 0)) {
                        const localT = Math.max(0, t - cursor);
                        currentPlaySceneIdRef.current = sc.id;
                        pausedLocalTimeRef.current = localT;
                        if (lastReportedSceneId !== sc.id) {
                          lastReportedSceneId = sc.id;
                          const nextId = sc.id;
                          // Non-blocking React transition prevents inspector re-renders from stalling scene cuts!
                          startTransition(() => {
                            setActivePlaySceneId(nextId);
                            if (mode === 'episode' && !isFullscreenRef.current) {
                              setSelectedSceneId(nextId);
                            }
                          });
                        }
                        triggerTtsIfNeeded(sc, res);

                        let mouthOpen = 0;
                        if (localT <= res.speakDurationSec) {
                          if (res.lipEnvelope) {
                            const idx = Math.min(res.lipEnvelope.length - 1, Math.floor(localT * 60));
                            mouthOpen = res.lipEnvelope[idx] ?? 0;
                          } else {
                            mouthOpen = computeTextLipSync(sc.text, localT, res.speakDurationSec);
                          }
                        }
                        const prevScene = i > 0 ? targetEpisode.scenes[i - 1] : undefined;
                        const prevMeta = i > 0 ? meta[i - 1] : undefined;
                        renderSceneFrame(
                          c2d,
                          sc,
                          characters,
                          episode.aspectRatio,
                          episode.subtitleStyle,
                          episode.boilEnabled,
                          localT,
                          res.speakDurationSec,
                          mouthOpen,
                          true,
                          {
                            previewCache: true,
                            fastMode: isLiteNow,
                            ...(prevScene && prevMeta
                              ? { dissolveFrom: { scene: prevScene, speakDuration: prevMeta.speakDurationSec } }
                              : {}),
                          }
                        );
                        drewScene = true;
                        break;
                      }
                      cursor += res.totalDurationSec;
                    }
                    if (!drewScene) {
                      currentPlaySceneIdRef.current = '__outro__';
                      pausedLocalTimeRef.current = Math.max(0, t - cursor);
                      if (lastReportedSceneId !== '__outro__') {
                        lastReportedSceneId = '__outro__';
                        startTransition(() => setActivePlaySceneId('__outro__'));
                      }
                      renderOutroCard(c2d, targetEpisode, mainChar, Math.max(0, t - cursor));
                    }
                  }
                } catch (frameErr) {
                  console.warn('Frame render skip:', frameErr);
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        console.error(err);
        setLoadingAudio(false);
        setIsPlaying(false);
      }
    },
    [episode, characters, selectedScene, estTimeline, stopPlayback, syncPlayheadDom]
  );

  /** Resume cleanly from the exact paused/scrubbed playhead timestamp (restarts from 0:00 if at the end!) */
  const resumeOrPlayEpisode = useCallback(() => {
    const refDur = totalPlayDurRef.current > 0 ? totalPlayDurRef.current : estTimeline.total;
    const cur = playheadRef.current;
    const atEnd = refDur > 0.3 && cur >= refDur - 0.15;
    if (atEnd || cur <= 0.04) {
      startPlayback('episode', undefined, 0);
    } else {
      startPlayback('episode', undefined, cur);
    }
  }, [estTimeline.total, startPlayback]);

  // Seek / scrub helper used in Fullscreen player bar (live frame preview while dragging!)
  const isScrubbingRef = useRef(false);
  const handleFullscreenSeek = useCallback(
    (clientX: number, barEl: HTMLElement, commit: boolean) => {
      const rect = barEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const refDur = isPlaying && playMode === 'episode' && totalPlayDurRef.current > 0 ? totalPlayDurRef.current : estTimeline.total;
      const targetSec = ratio * refDur;
      isScrubbingRef.current = !commit;
      preservePlayheadRef.current = true;
      syncPlayheadDom(targetSec, refDur, true);
      bumpFsHud(true);

      if (!isPlaying) {
        drawFrameAtEpisodeSec(targetSec);
      }
      if (!commit) return;
      if (isPlaying) {
        startPlayback('episode', undefined, targetSec);
      } else {
        const hit =
          estTimeline.segments.find((seg) => targetSec >= seg.start && targetSec < seg.start + seg.dur) ??
          (targetSec < introDur ? episode.scenes[0] : episode.scenes[episode.scenes.length - 1]);
        if (hit) setSelectedSceneId(hit.id);
      }
    },
    [isPlaying, playMode, estTimeline, introDur, episode.scenes, syncPlayheadDom, bumpFsHud, drawFrameAtEpisodeSec, startPlayback]
  );

  const scrubToSec = useCallback(
    (targetSec: number, commit: boolean) => {
      const refDur = isPlaying && playMode === 'episode' && totalPlayDurRef.current > 0 ? totalPlayDurRef.current : estTimeline.total;
      const clamped = Math.max(0, Math.min(refDur, targetSec));
      isScrubbingRef.current = !commit;
      preservePlayheadRef.current = true;
      syncPlayheadDom(clamped, refDur, true);
      if (!isPlaying) {
        drawFrameAtEpisodeSec(clamped);
      }
      if (!commit) return;
      if (isPlaying) {
        startPlayback('episode', undefined, clamped);
      } else {
        const hit =
          estTimeline.segments.find((seg) => clamped >= seg.start && clamped < seg.start + seg.dur) ??
          (clamped < introDur ? episode.scenes[0] : episode.scenes[episode.scenes.length - 1]);
        if (hit) setSelectedSceneId(hit.id);
      }
    },
    [isPlaying, playMode, estTimeline, introDur, episode.scenes, syncPlayheadDom, drawFrameAtEpisodeSec, startPlayback]
  );

  // Snap playhead needle cleanly ONLY when explicitly selecting a scene (never overwrite paused/scrubbed timestamp!)
  useEffect(() => {
    if (isPlaying || preservePlayheadRef.current) return;
    const seg = estTimeline.segments.find((s) => s.id === selectedSceneId);
    if (seg) {
      syncPlayheadDom(seg.start, estTimeline.total, true);
    }
  }, [selectedSceneId, isPlaying, estTimeline, syncPlayheadDom]);

  const shortcutActionsRef = useRef<{
    addScene: () => void;
    duplicateSelected: () => void;
    deleteSelected: () => void;
    toggleRec: () => void;
    nextUnrecorded: () => void;
    copyStaging: () => void;
    pasteStaging: () => void;
    lipSync: () => void;
  }>({
    addScene: () => {},
    duplicateSelected: () => {},
    deleteSelected: () => {},
    toggleRec: () => {},
    lipSync: () => {},
    nextUnrecorded: () => {},
    copyStaging: () => {},
    pasteStaging: () => {},
  });

  // PC Keyboard shortcuts: Ctrl+Z/Y (Undo/Redo), Space (play/pause), Arrows (prev/next scene),
  // F (fullscreen), N (new scene), D (duplicate), T (teleprompter), R (record), Shift+Delete (delete), ? (help)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exportOpen || teleprompterOpen || trailerProject) return;
      const mod = e.ctrlKey || e.metaKey;

      // Allow Undo/Redo anywhere EXCEPT while focused inside a text input/textarea (keep native text undo there)
      const tag = (e.target as HTMLElement)?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (mod && e.key.toLowerCase() === 'z' && !inField) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y' && !inField) {
        e.preventDefault();
        handleRedo();
        return;
      }
      // Ctrl+Shift+C / Ctrl+Shift+V: schowek ustawienia sceny (nie tekstu).
      if (mod && e.shiftKey && e.code === 'KeyC' && selectedScene) {
        e.preventDefault();
        shortcutActionsRef.current.copyStaging();
        return;
      }
      if (mod && e.shiftKey && e.code === 'KeyV' && selectedScene) {
        e.preventDefault();
        shortcutActionsRef.current.pasteStaging();
        return;
      }

      // Ctrl/Cmd+K: paleta poleceń — działa też w polach tekstowych.
      if (mod && e.code === 'KeyK') {
        e.preventDefault();
        setPaletteOpen((open) => {
          if (!open) {
            setPaletteQuery('');
            setPaletteIndex(0);
          }
          return !open;
        });
        return;
      }

      if (inField) return;

      if (e.code === 'Escape') {
        if (paletteOpen) {
          e.preventDefault();
          setPaletteOpen(false);
          return;
        }
        if (helpOpen) {
          e.preventDefault();
          setHelpOpen(false);
        } else if (isFullscreenRef.current) {
          e.preventDefault();
          exitFullscreen();
        }
      } else if (e.code === 'Space' && !mod && !e.altKey) {
        e.preventDefault();
        if (isPlaying) stopPlayback(false);
        else resumeOrPlayEpisode();
      } else if (e.code === 'KeyF' && !mod && !e.altKey) {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.code === 'KeyN' && !mod && !e.altKey && e.shiftKey) {
        // Shift+N: skok do pierwszej sceny bez nagrania (szybkie nagrywanie po kolei).
        e.preventDefault();
        shortcutActionsRef.current.nextUnrecorded();
      } else if (e.code === 'KeyN' && !mod && !e.altKey) {
        e.preventDefault();
        shortcutActionsRef.current.addScene();
      } else if (e.code === 'KeyD' && !mod && !e.altKey && selectedScene) {
        e.preventDefault();
        shortcutActionsRef.current.duplicateSelected();
      } else if (e.code === 'KeyT' && !mod && !e.altKey) {
        e.preventDefault();
        stopPlayback();
        setTeleprompterStartId(selectedScene?.id);
        setTeleprompterOpen(true);
      } else if (e.code === 'KeyR' && !mod && !e.altKey && selectedScene) {
        e.preventDefault();
        shortcutActionsRef.current.toggleRec();
      } else if (mod && e.code === 'KeyL' && selectedScene) {
        // Ctrl+L: auto lip-sync dla bieżącej sceny.
        e.preventDefault();
        shortcutActionsRef.current.lipSync();
      } else if (e.code === 'KeyI' && !mod && !e.altKey) {
        // I: izolacja elementu, Shift+I: kolejny element sceny.
        e.preventDefault();
        if (e.shiftKey) {
          if (!selectedScene) return;
          setIsolateMode(true);
          setFocusedElement((prev) => cycleFocus(sceneFocusTargets(selectedScene), prev));
        } else {
          setIsolateMode((v) => !v);
        }
      } else if (e.key === '?' && !mod && !e.altKey) {
        e.preventDefault();
        setHelpTab('shortcuts');
        setHelpOpen((v) => !v);
      } else if (e.shiftKey && (e.code === 'Delete' || e.code === 'Backspace') && selectedScene && episode.scenes.length > 1) {
        e.preventDefault();
        shortcutActionsRef.current.deleteSelected();
      } else if (e.shiftKey && !mod && focusedElement && selectedScene && e.code.startsWith('Arrow')) {
        // Shift + strzałki: przesuwanie zaznaczonego elementu (Alt = drobno).
        e.preventDefault();
        const step = e.altKey ? 0.002 : 0.01;
        const dx = e.code === 'ArrowLeft' ? -step : e.code === 'ArrowRight' ? step : 0;
        const dy = e.code === 'ArrowUp' ? -step : e.code === 'ArrowDown' ? step : 0;
        const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
        const dedupe = `nudge:${selectedScene.id}:${focusedElement}`;
        if (focusedElement.startsWith('extra-')) {
          const idx = Number(focusedElement.slice(6));
          const target = selectedScene.extras[idx];
          if (target) {
            const next = [...selectedScene.extras];
            // Trasa idzie razem z postacią — inaczej suwaki X/Y nie ruszają tym, co widać.
            const keys = target.keys?.map((k) => ({ ...k, x: clamp01(k.x + dx), y: clamp01(k.y + dy) }));
            next[idx] = {
              ...target,
              x: clamp01((target.x ?? 0.5) + dx),
              y: clamp01((target.y ?? 0.8) + dy),
              ...(keys ? { keys } : {}),
            };
            updateScene(selectedScene.id, { extras: next }, dedupe);
          }
        } else if (focusedElement === 'speaker') {
          const base = selectedScene.speakerPosition ?? { x: 0.5, y: 0.86 };
          const keys = selectedScene.speakerKeys?.map((k) => ({ ...k, x: clamp01(k.x + dx), y: clamp01(k.y + dy) }));
          updateScene(
            selectedScene.id,
            {
              speakerPosition: { x: clamp01(base.x + dx), y: clamp01(base.y + dy) },
              ...(keys ? { speakerKeys: keys } : {}),
            },
            dedupe
          );
        } else if (focusedElement === 'prop' && selectedScene.prop) {
          updateScene(
            selectedScene.id,
            {
              prop: {
                ...selectedScene.prop,
                x: clamp01(selectedScene.prop.x + dx),
                y: clamp01(selectedScene.prop.y + dy),
                anchor: selectedScene.prop.anchor ?? 'free',
              },
            },
            dedupe
          );
        } else if (focusedElement === 'text') {
          updateScene(
            selectedScene.id,
            {
              textX: clamp01((selectedScene.textX ?? 0) + 0.5 + dx) - 0.5,
              textY: clamp01((selectedScene.textY ?? 0) + 0.5 + dy) - 0.5,
            },
            dedupe
          );
        }
      } else if (e.code === 'ArrowLeft' && !mod && !e.altKey && selectedSceneIndex > 0) {
        e.preventDefault();
        const prev = episode.scenes[selectedSceneIndex - 1].id;
        selectSceneAndSnap(prev);
        if (isPlaying) startPlayback('episode', prev);
        if (isFullscreenRef.current) bumpFsHud(true);
      } else if (
        e.code === 'ArrowRight' &&
        !mod &&
        !e.altKey &&
        selectedSceneIndex >= 0 &&
        selectedSceneIndex < episode.scenes.length - 1
      ) {
        e.preventDefault();
        const next = episode.scenes[selectedSceneIndex + 1].id;
        selectSceneAndSnap(next);
        if (isPlaying) startPlayback('episode', next);
        if (isFullscreenRef.current) bumpFsHud(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isPlaying,
    stopPlayback,
    startPlayback,
    resumeOrPlayEpisode,
    selectSceneAndSnap,
    exportOpen,
    trailerProject,
    teleprompterOpen,
    helpOpen,
    toggleFullscreen,
    exitFullscreen,
    selectedScene,
    selectedSceneIndex,
    episode.scenes,
    bumpFsHud,
    handleUndo,
    handleRedo,
    focusedElement,
    updateScene,
  ]);

  // ---- MICROPHONE RECORDING ----
  const beginMicCapture = async (sceneId: string) => {
    setMicError(null);
    stopPlayback(false, true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(getStudioMicConstraints(rawMicMode));
      const ctx = getAudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const { mime, options } = getStudioRecorderConfig();
      const recorder = new MediaRecorder(stream, options);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const doAutoTrim = autoTrimRec;
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mime || 'audio/webm' });
        if (blob.size < 200) return;
        try {
          const decoded = await decodeBlobToAudioBuffer(blob);
          const audioId = `rec-${sceneId}-${Date.now()}`;
          await saveAudioBlob(audioId, blob);
          onAudioSaved?.(audioId, blob);
          const bars = computeWaveformBars(decoded, 44);
          const bounds = doAutoTrim ? detectSpeechBounds(decoded) : { trimStart: 0, trimEnd: 0, savedSec: 0 };
          // `durationSec` idzie za nagraniem, nie za liczbą słów: inaczej napisy
          // i cięcia w osi czasu żyją własnym życiem („niezsynchronizowane nagrania”).
          const trimmedSec = Math.max(
            0.35,
            (bounds.trimEnd > bounds.trimStart ? bounds.trimEnd : decoded.duration) - bounds.trimStart
          );
          const recordedScene = episode.scenes.find((sc) => sc.id === sceneId);
          const speed = Math.max(0.65, Math.min(1.6, recordedScene?.voiceEffects?.speed || 1));
          updateScene(sceneId, {
            audioId,
            audioDurationSec: Number(decoded.duration.toFixed(2)),
            audioTrimStart: bounds.trimStart,
            audioTrimEnd: bounds.trimEnd,
            audioWaveform: bars,
            durationSec: Number((trimmedSec / speed).toFixed(2)),
          });
          if (bounds.savedSec >= 0.14) {
            showUndoToast(`✂️ Auto-trim przyciął ${bounds.savedSec.toFixed(2)}s ciszy`);
          }
        } catch (err) {
          console.error(err);
          setMicError('Nie udało się odczytać nagrania. Spróbuj nagrać ponownie.');
        }
      };

      const startMs = performance.now();
      recorder.start(100);
      setIsRecording(true);
      setRecSeconds(0);

      const timerId = window.setInterval(() => {
        setRecSeconds((performance.now() - startMs) / 1000);
      }, 100);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      let meterRaf = 0;
      const updateMeter = () => {
        analyser.getByteTimeDomainData(freqData);
        let peak = 0;
        for (let i = 0; i < freqData.length; i++) {
          const v = Math.abs(freqData[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setMicLevel(Math.min(1, peak * 1.9));
        meterRaf = requestAnimationFrame(updateMeter);
        if (recRef.current) recRef.current.meterRaf = meterRaf;
      };
      meterRaf = requestAnimationFrame(updateMeter);

      recRef.current = { recorder, stream, analyser, timerId, meterRaf, chunks, startMs, targetSceneId: sceneId };
    } catch (err: any) {
      setMicError(
        err?.name === 'NotAllowedError'
          ? 'Brak dostępu do mikrofonu — zezwól przeglądarce na mikrofon w pasku adresu.'
          : 'Nie wykryto mikrofonu lub przeglądarka blokuje nagrywanie.'
      );
    }
  };

  const handleToggleRecord = () => {
    if (!selectedScene) return;
    if (isRecording && recRef.current) {
      clearInterval(recRef.current.timerId);
      cancelAnimationFrame(recRef.current.meterRaf);
      if (recRef.current.recorder.state !== 'inactive') recRef.current.recorder.stop();
      recRef.current = null;
      setIsRecording(false);
      setMicLevel(0);
      return;
    }
    if (countdown !== null) {
      if (countdownRef.current) clearInterval(countdownRef.current);
      setCountdown(null);
      return;
    }
    if (useCountdown) {
      let c = 3;
      setCountdown(c);
      countdownRef.current = window.setInterval(() => {
        c -= 1;
        if (c <= 0) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          setCountdown(null);
          beginMicCapture(selectedScene.id);
        } else {
          setCountdown(c);
        }
      }, 650);
    } else {
      beginMicCapture(selectedScene.id);
    }
  };

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedScene) return;
    setMicError(null);
    try {
      const decoded = await decodeBlobToAudioBuffer(file);
      const audioId = `upl-${selectedScene.id}-${Date.now()}`;
      await saveAudioBlob(audioId, file);
      onAudioSaved?.(audioId, file);
      const bars = computeWaveformBars(decoded, 44);
      updateScene(selectedScene.id, {
        audioId,
        audioDurationSec: Number(decoded.duration.toFixed(2)),
        audioTrimStart: 0,
        audioTrimEnd: 0,
        audioWaveform: bars,
      });
    } catch {
      setMicError('Nieobsługiwany plik audio. Użyj WAV, MP3, OGG lub M4A.');
    }
    e.target.value = '';
  };

  const latestEpisodeRef = useRef(episode);
  latestEpisodeRef.current = episode;
  const latestUpdateSceneRef = useRef(updateScene);
  latestUpdateSceneRef.current = updateScene;

  const handleAutoTrimCurrentScene = async (targetScene: Scene | undefined = selectedScene) => {
    if (!targetScene?.audioId) return;
    try {
      const blob = await loadAudioBlob(targetScene.audioId);
      if (!blob) return;
      const decoded = await decodeBlobToAudioBuffer(blob);
      const bounds = detectSpeechBounds(decoded);
      if (bounds.savedSec < 0.14) {
        showUndoToast('✓ Ta scena jest już ciasno przycięta');
        return;
      }
      if (latestEpisodeRef.current.id !== episode.id || latestEpisodeRef.current.scenes.find((s) => s.id === targetScene.id)?.audioId !== targetScene.audioId) return;
      latestUpdateSceneRef.current(targetScene.id, {
        audioTrimStart: bounds.trimStart,
        audioTrimEnd: bounds.trimEnd,
      });
      showUndoToast(`✂️ Przycięto ${bounds.savedSec.toFixed(2)}s ciszy (Ctrl+Z cofa)`);
    } catch {
      setMicError('Nie udało się przeanalizować nagrania.');
    }
  };

  const handleAutoTrimAllScenes = async () => {
    const recScenes = episode.scenes.filter((s) => Boolean(s.audioId) && !isSceneLocked(s));
    if (recScenes.length === 0 || batchTrimming) return;
    stopPlayback(false);
    setBatchTrimming(true);
    try {
      let trimmedCount = 0;
      let totalSaved = 0;
      const patches = new Map<string, { audioTrimStart: number; audioTrimEnd: number }>();

      for (let i = 0; i < recScenes.length; i += 4) {
        const chunk = recScenes.slice(i, i + 4);
        await Promise.all(
          chunk.map(async (sc) => {
            if (!sc.audioId) return;
            const blob = await loadAudioBlob(sc.audioId);
            if (!blob) return;
            const decoded = await decodeBlobToAudioBuffer(blob);
            const b = detectSpeechBounds(decoded);
            if (b.savedSec >= 0.14) {
              patches.set(sc.id, { audioTrimStart: b.trimStart, audioTrimEnd: b.trimEnd });
              trimmedCount += 1;
              totalSaved += b.savedSec;
            }
          })
        );
        await new Promise<void>((r) => window.setTimeout(r, 0));
      }

      if (trimmedCount === 0) {
        showUndoToast('✓ Wszystkie nagrania są już ciasno przycięte!');
      } else {
        pushUndoSnapshot();
        onUpdateEpisode({
          ...episode,
          updatedAt: Date.now(),
          scenes: episode.scenes.map((s) => {
            const p = patches.get(s.id);
            return p ? { ...s, ...p } : s;
          }),
        });
        audioMixCacheRef.current = null;
        showUndoToast(`✂️ Przycięto ${trimmedCount} scen (−${totalSaved.toFixed(1)}s ciszy! Ctrl+Z cofa)`);
      }
    } catch (err) {
      console.error(err);
      setMicError('Błąd podczas auto-przycinania odcinka.');
    } finally {
      setBatchTrimming(false);
    }
  };

  const handleDeleteAudio = async () => {
    if (!selectedScene?.audioId) return;
    const oldId = selectedScene.audioId;
    const usedElsewhere = episodes.some((ep) =>
      ep.scenes.some(
        (sc) => sc.audioId === oldId && !(ep.id === episode.id && sc.id === selectedScene.id)
      )
    );
    if (!usedElsewhere) {
      await removeAudioBlob(oldId).catch(() => {});
      onAudioDeleted?.(oldId);
    }
    updateScene(selectedScene.id, {
      audioId: undefined,
      audioDurationSec: undefined,
      audioTrimStart: 0,
      audioTrimEnd: 0,
      audioWaveform: undefined,
    });
  };

  const handlePreviewProcessedVoice = async (preset?: 'original' | 'studio_pro', targetScene: Scene | undefined = selectedScene) => {
    if (!targetScene?.audioId) return;
    if (isPlaying || loadingAudio) stopPlayback();
    else stopVoicePreview();
    const epoch = ++voicePreviewEpochRef.current;
    setTestingVoice(true);
    setPreviewSceneId(targetScene.id);
    setPreviewPreset(preset ?? null);
    setMicError(null);
    try {
      // Resume synchronously in the click gesture, before loading/processing.
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      const blob = await loadAudioBlob(targetScene.audioId);
      if (!blob) throw new Error('Nagranie nie jest dostępne na tym urządzeniu.');
      const raw = await decodeBlobToAudioBuffer(blob);
      const processed = await processVoiceBuffer(raw, preset ? cloneVoicePreset(preset) : targetScene.voiceEffects, targetScene.audioTrimStart ?? 0, targetScene.audioTrimEnd ?? 0);
      if (epoch !== voicePreviewEpochRef.current) return;
      const src = ctx.createBufferSource();
      src.buffer = processed;
      src.connect(ctx.destination);
      voicePreviewSourceRef.current = src;
      src.onended = () => {
        if (voicePreviewSourceRef.current !== src) return;
        voicePreviewSourceRef.current = null;
        setTestingVoice(false);
        setPreviewSceneId(null);
        setPreviewPreset(null);
      };
      src.start();
    } catch (error) {
      if (epoch !== voicePreviewEpochRef.current) return;
      setTestingVoice(false);
      setPreviewSceneId(null);
      setPreviewPreset(null);
      const message = error instanceof Error ? error.message : 'Nie udało się odtworzyć nagrania.';
      setMicError(message);
      showUndoToast(message);
    }
  };

  const handleDownloadProcessedWav = async (targetScene: Scene | undefined = selectedScene) => {
    if (!targetScene?.audioId) return;
    const blob = await loadAudioBlob(targetScene.audioId);
    if (!blob) return;
    const raw = await decodeBlobToAudioBuffer(blob);
    const processed = await processVoiceBuffer(
      raw,
      targetScene.voiceEffects,
      targetScene.audioTrimStart ?? 0,
      targetScene.audioTrimEnd ?? 0
    );
    const wav = audioBufferToWavBlob(processed);
    const url = URL.createObjectURL(wav);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scena-${episode.scenes.findIndex((s) => s.id === targetScene.id) + 1}-odlotek.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ---- SCENE LIST ACTIONS ----
  const addSceneAfter = (afterScene?: Scene) => {
    const base = afterScene ?? selectedScene;
    const id = `sc-${Date.now()}`;
    const newSc: Scene = {
      id,
      speakerId: base?.speakerId ?? 'odlotek',
      text: 'Nowa kwestia — kliknij i wpisz puentę!',
      emotion: 'chill',
      armPose: 'rest',
      speakerSlot: 'center',
      speakerFlipX: false,
      speakerScale: 1,
      extras: [],
      background: base?.background ?? 'solid-blue',
      camera: 'static',
      overlay: 'none',
      durationSec: 2.6,
      pauseAfterSec: 0.25,
      voiceEffects: cloneVoicePreset(
        selectableVoicePreset(characters.find((c) => c.id === (base?.speakerId ?? 'odlotek'))?.defaultVoicePreset)
      ),
    };
    const baseIndex = base ? episode.scenes.findIndex((s) => s.id === base.id) : -1;
    const idx = baseIndex >= 0 ? baseIndex + 1 : episode.scenes.length;
    const next = [...episode.scenes];
    next.splice(idx, 0, newSc);
    patchEpisode({ scenes: next });
    setSelectedSceneId(id);
  };

  // Templates use the same scene model as existing projects; recordings are never copied.
  const addSceneTemplate = (kind: 'talk' | 'reaction' | 'dialogue') => {
    if (!selectedScene) return;
    const speakerId = selectedScene.speakerId === 'narrator' ? (characters[0]?.id ?? 'narrator') : selectedScene.speakerId;
    const second = characters.find((c) => c.id !== speakerId);
    const newSc: Scene = {
      ...selectedScene,
      id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text: '',
      audioId: undefined, audioDurationSec: undefined, audioWaveform: undefined,
      audioTrimStart: undefined, audioTrimEnd: undefined,
      collabNote: undefined, voiceNote: undefined,
      voiceEffects: { ...selectedScene.voiceEffects },
      extras: kind === 'dialogue' && second ? [{ characterId: second.id, slot: 'right', emotion: 'chill', armPose: 'rest', flipX: false, scale: 1 }] : [],
      speakerId,
      speakerSlot: kind === 'dialogue' && second ? 'left' : 'center',
      emotion: kind === 'reaction' ? 'shock' : 'chill',
      armPose: kind === 'reaction' ? 'both-up' : 'wave',
      camera: kind === 'reaction' ? 'punch-zoom' : 'static',
      overlay: kind === 'reaction' ? 'speed-lines' : 'none',
      prop: undefined,
      speakerPosition: undefined,
      motion: undefined,
    };
    const next = [...episode.scenes];
    next.splice(selectedSceneIndex + 1, 0, newSc);
    patchEpisode({ scenes: next });
    setSelectedSceneId(newSc.id);
    setSceneTemplatesOpen(false);
    setInspectorTab('voice');
    setMobileSheetTab('voice');
    setMobilePanelOpen(true);
  };

  // Quick 1-click single-color narrator/commentary card talking directly to viewers!
  const addNarratorCardAfter = () => {
    const palette: BackgroundId[] = [
      'solid-yellow',
      'solid-blue',
      'solid-cyan',
      'solid-orange',
      'solid-pink',
      'solid-green',
      'solid-purple',
      'solid-dark',
    ];
    const lastBg = selectedScene?.background;
    const picked =
      palette[(episode.scenes.length + (palette.indexOf(lastBg as BackgroundId) + 1)) % palette.length];
    const id = `sc-${Date.now()}`;
    const mainId = characters.find((c) => c.id === 'odlotek')?.id ?? characters[0]?.id ?? 'odlotek';
    const newSc: Scene = {
      id,
      speakerId: mainId,
      text: 'Komentarz prosto do Was, załoga — wpisz opis albo puentę!',
      voiceNote: 'Prosto do widza na czystym jednokolorowym tle',
      emotion: 'ironic',
      armPose: 'point',
      speakerSlot: 'closeup-center',
      speakerFlipX: false,
      speakerScale: 1.04,
      extras: [],
      background: picked,
      camera: 'slow-zoom',
      overlay: 'none',
      durationSec: 2.8,
      pauseAfterSec: 0.2,
      voiceEffects: cloneVoicePreset(
        selectableVoicePreset(characters.find((c) => c.id === mainId)?.defaultVoicePreset)
      ),
    };
    const idx = selectedSceneIndex >= 0 ? selectedSceneIndex + 1 : episode.scenes.length;
    const next = [...episode.scenes];
    next.splice(idx, 0, newSc);
    patchEpisode({ scenes: next });
    setSelectedSceneId(id);
  };

  const duplicateScene = (sc: Scene) => {
    const id = `sc-${Date.now()}`;
    const copy: Scene = {
      ...sc,
      id,
      audioId: undefined,
      audioDurationSec: undefined,
      audioWaveform: undefined,
      audioTrimStart: undefined,
      audioTrimEnd: undefined,
      // Kopia po zablokowanej scenie ma być edytowalna.
      locked: undefined,
      extras: sc.extras.map((e) => ({ ...e })),
      voiceEffects: { ...sc.voiceEffects },
    };
    const idx = episode.scenes.findIndex((x) => x.id === sc.id);
    const next = [...episode.scenes];
    next.splice(idx + 1, 0, copy);
    patchEpisode({ scenes: next });
    setSelectedSceneId(id);
  };

  const reorderScene = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= episode.scenes.length ||
      toIdx >= episode.scenes.length
    ) {
      return;
    }
    const next = [...episode.scenes];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    patchEpisode({ scenes: next });
    setSelectedSceneId(moved.id);
    showUndoToast(`Przeniesiono scenę na #${toIdx + 1}`);
  };

  const deleteScene = (sc: Scene) => {
    if (episode.scenes.length <= 1) return;
    if (isSceneLocked(sc)) {
      showUndoToast('🔒 Scena zablokowana — najpierw zdejmij kłódkę');
      return;
    }
    // Keep audio blob in IndexedDB so Ctrl+Z cleanly restores both scene and voice recording!
    const next = episode.scenes.filter((s) => s.id !== sc.id);
    patchEpisode({ scenes: next });
    if (selectedSceneId === sc.id) setSelectedSceneId(next[0].id);
    showUndoToast('Usunięto scenę (Ctrl+Z aby cofnąć)');
  };

  /** Zapisuje skład sceny jako grupę postaci (#8). */
  const saveCastGroup = useCallback(() => {
    const scene = selectedScene;
    if (!scene) return;
    const group = captureCastGroup(scene, castGroupName || `Grupa ${castGroups.length + 1}`);
    const next = addCastGroup(castGroups, group);
    setCastGroups(next);
    persistCastGroups(next);
    setCastGroupName('');
    showUndoToast(`👥 Zapisano grupę „${group.name}”`);
  }, [selectedScene, castGroupName, castGroups, showUndoToast]);

  const applyGroupToScene = useCallback(
    (group: CastGroup) => {
      const scene = selectedScene;
      if (!scene) return;
      if (isSceneLocked(scene)) {
        showUndoToast('Scena jest zablokowana — odblokuj ją, żeby wstawić grupę.');
        return;
      }
      updateScene(scene.id, applyCastGroup(group));
      showUndoToast(`👥 Wstawiono „${group.name}” do sceny ${selectedSceneIndex + 1}`);
    },
    [selectedScene, selectedSceneIndex, updateScene, showUndoToast]
  );

  /** Wgranie podkładu muzycznego (#11) — blob leży w IndexedDB, odcinek pamięta ustawienia. */
  const handleUploadMusicBed = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      const check = validateMusicFile(file);
      if (!check.ok) {
        showUndoToast(`🎵 ${check.error}`);
        return;
      }
      setMusicBusy(true);
      const saved = await saveMusicBed(episode.id, file);
      setMusicBusy(false);
      if (!saved) {
        showUndoToast('🎵 Nie udało się zapisać podkładu (brak miejsca?).');
        return;
      }
      patchEpisode({ bgmId: 'custom', bgmVolume: episode.bgmVolume || 0.5 });
      setMusicMeta({ size: file.size });
      showUndoToast(`🎵 Podkład wgrany (${formatMusicSize(file.size)}) — wejdzie do eksportu z duckingiem`);
    },
    [episode.id, episode.bgmVolume, patchEpisode, showUndoToast]
  );

  const handleRemoveMusicBed = useCallback(async () => {
    await removeMusicBed(episode.id);
    patchEpisode({ bgmId: 'none', bgmVolume: 0, bgmDucking: false });
    setMusicMeta(null);
    showUndoToast('🎵 Podkład usunięty');
  }, [episode.id, patchEpisode, showUndoToast]);

  /** Zapisuje obecny stan sceny jako wariant A/B (#4). */
  const saveVariant = useCallback(() => {
    const scene = selectedScene;
    if (!scene) return;
    const variant = snapshotVariant(scene, variantName || `Wariant ${(variants[scene.id]?.length ?? 0) + 1}`);
    const next = { ...variants, [scene.id]: addVariant(variants[scene.id] ?? [], variant) };
    setVariants(next);
    persistVariants(next);
    setVariantName('');
    showUndoToast(`🎬 Zapisano wariant „${variant.label}”`);
  }, [selectedScene, variantName, variants, showUndoToast]);

  /** Auto lip-sync (#14): krzywa ust z nagrania (albo tekstu) zapisana przy scenie. */
  const handleAutoLipSync = useCallback(() => {
    const scene = selectedScene;
    if (!scene) return;
    const built = buildSceneLipEnvelope(scene);
    if (!built) {
      showUndoToast('Ta scena nie ma ani nagrania, ani tekstu — nie ma z czego liczyć ust.');
      return;
    }
    updateScene(scene.id, { audioLipEnvelope: built.frames });
    setLipSyncBusy(false);
    const envelope = sceneEnvelope({ ...scene, audioLipEnvelope: built.frames });
    showUndoToast(`👄 Lip-sync gotowy — ${describeEnvelope(envelope)}`);
  }, [selectedScene, updateScene, showUndoToast]);

  shortcutActionsRef.current = {
    addScene: addSceneAfter,
    duplicateSelected: () => { if (selectedScene) duplicateScene(selectedScene); },
    deleteSelected: () => { if (selectedScene) deleteScene(selectedScene); },
    toggleRec: () => { handleToggleRecord(); },
    nextUnrecorded: () => goNextUnrecorded(),
    copyStaging: copyStagingToClipboard,
    pasteStaging: pasteStagingClipboard,
    lipSync: handleAutoLipSync,
  };

  // PALETA POLECEŃ (#29): lista z aktualnymi stanami + wykonanie polecenia.
  const paletteCommands = useMemo(() => {
    const base = buildStudioCommands();
    return base.map((command) => {
      if (command.id === 'scene.delete') return { ...command, disabled: !selectedScene || episode.scenes.length <= 1 || isSceneLocked(selectedScene) };
      if (command.id === 'scene.duplicate') return { ...command, disabled: !selectedScene };
      if (command.id === 'scene.lock') return { ...command, disabled: !selectedScene };
      if (command.id === 'scene.record') return { ...command, disabled: !selectedScene };
      if (command.id === 'scene.copyStaging') return { ...command, disabled: !selectedScene };
      if (command.id === 'scene.pasteStaging') return { ...command, disabled: !selectedScene || !hasStagingClipboard };
      if (command.id === 'scene.reframe') return { ...command, disabled: !selectedScene };
      if (command.id === 'playback.scene') return { ...command, disabled: !selectedScene };
      if (command.id === 'app.undo') return { ...command, disabled: historyCounts.undo === 0 };
      if (command.id === 'app.redo') return { ...command, disabled: historyCounts.redo === 0 };
      return command;
    });
  }, [episode.scenes.length, hasStagingClipboard, historyCounts.undo, historyCounts.redo, selectedScene]);

  const paletteMatches = useMemo(
    () => searchCommands(paletteCommands, paletteQuery, { recents: paletteRecents, limit: 12 }),
    [paletteCommands, paletteQuery, paletteRecents]
  );
  const paletteGroups = useMemo(() => groupMatches(paletteMatches), [paletteMatches]);

  const runPaletteCommand = (id: string) => {
    setPaletteOpen(false);
    setPaletteRecents((prev) => {
      const next = pushRecent(prev, id);
      persistRecents(next);
      return next;
    });
    switch (id) {
      case 'scene.add': addSceneAfter(); break;
      case 'scene.duplicate': if (selectedScene) duplicateScene(selectedScene); break;
      case 'scene.delete': if (selectedScene) deleteScene(selectedScene); break;
      case 'scene.lock': if (selectedScene) updateScene(selectedScene.id, { locked: isSceneLocked(selectedScene) ? undefined : true }); break;
      case 'scene.nextUnrecorded': goNextUnrecorded(); break;
      case 'scene.record': handleToggleRecord(); break;
      case 'scene.copyStaging': copyStagingToClipboard(); break;
      case 'scene.pasteStaging': pasteStagingClipboard(); break;
      case 'scene.reframe':
        if (selectedScene) {
          const plan = planSceneReframe(selectedScene);
          updateScene(selectedScene.id, plan.patch);
          showUndoToast('📱 Kadr dopasowany do pionu');
        }
        break;
      case 'view.tab.text': setInspectorTab('text'); setMobileSheetTab('text'); setMobilePanelOpen(true); setTabletInspectorOpen(true); break;
      case 'view.tab.voice': setInspectorTab('voice'); setMobileSheetTab('voice'); setMobilePanelOpen(true); setTabletInspectorOpen(true); break;
      case 'view.tab.scene': setInspectorTab('scene'); setMobileSheetTab('scene'); setMobilePanelOpen(true); setTabletInspectorOpen(true); break;
      case 'view.tab.motion': setInspectorTab('motion'); setMobileSheetTab('motion'); setMobilePanelOpen(true); setTabletInspectorOpen(true); break;
      case 'view.tab.background': setInspectorTab('background'); setMobileSheetTab('background'); setMobilePanelOpen(true); setTabletInspectorOpen(true); break;
      case 'view.tab.fx': setInspectorTab('fx'); setMobileSheetTab('fx'); setMobilePanelOpen(true); setTabletInspectorOpen(true); break;
      case 'view.tab.props': setInspectorTab('props'); setMobileSheetTab('props'); setMobilePanelOpen(true); setTabletInspectorOpen(true); break;
      case 'playback.toggle': if (isPlaying) stopPlayback(false); else resumeOrPlayEpisode(); break;
      case 'playback.scene': if (selectedScene) startPlayback('episode', selectedScene.id); break;
      case 'episode.export': stopPlayback(); setExportOpen(true); break;
      case 'episode.qa': stopPlayback(); setQaOpen(true); break;
      case 'episode.history': stopPlayback(); setHistoryOpen(true); break;
      case 'episode.teleprompter': stopPlayback(); setTeleprompterStartId(selectedScene?.id); setTeleprompterOpen(true); break;
      case 'episode.picker': stopPlayback(); setEpisodePickerOpen(true); break;
      case 'app.undo': handleUndo(); break;
      case 'app.redo': handleRedo(); break;
      case 'scene.lipSync': handleAutoLipSync(); break;
      case 'scene.isolate': setIsolateMode((value) => !value); break;
      case 'app.shortcuts': setHelpTab('shortcuts'); setHelpOpen(true); break;
      case 'app.changelog': setHelpTab('changelog'); setHelpOpen(true); break;
      case 'app.tutorial': setHelpTab('guide'); setHelpOpen(true); break;
      default: break;
    }
  };

  const handleUploadCustomBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedScene) return;
    const id = `bg-${Date.now()}`;
    await saveImageBlob(id, file);
    await preloadCustomImage(id);
    updateScene(selectedScene.id, { background: 'custom', customBgImageId: id });
    e.target.value = '';
  };

  const handleUploadCustomProp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedScene) return;
    const id = `prop-${Date.now()}`;
    await saveImageBlob(id, file);
    await preloadCustomImage(id);
    const defaultAnchor = getDefaultPropAnchor('custom', selectedScene.background, selectedScene.armPose);
    updateScene(selectedScene.id, {
      prop: {
        id: 'custom',
        customImageId: id,
        customLabel: file.name,
        x: defaultAnchor === 'surface' ? 0.5 : 0.72,
        y: defaultAnchor === 'surface' ? 0.72 : 0.44,
        scale: 0.9,
        rotation: 0,
        stickerOutline: defaultAnchor === 'badge' || defaultAnchor === 'free',
        anchor: defaultAnchor,
      },
    });
    e.target.value = '';
  };

  const recordedCount = episode.scenes.filter((s) => Boolean(s.audioId)).length;
  // Notatki do scen: licznik widoczny w pasku projektu i przycisk otwierający
  // panel na osi czasu (wcześniej licznik siedział tylko w ikonce osi czasu).
  const sceneNotesCount = episode.scenes.filter((s) => s.collabNote?.trim()).length;
  const [openNotesSignal, setOpenNotesSignal] = useState(0);
  const episodeRuntimeSec = useMemo(
    () => episode.scenes.reduce((total, scene) => total + (scene.audioDurationSec || scene.durationSec) + scene.pauseAfterSec, 0),
    [episode.scenes]
  );
  const recordingProgress = episode.scenes.length ? Math.round((recordedCount / episode.scenes.length) * 100) : 0;
  const selectedSceneRuntime = selectedScene
    ? (selectedScene.audioId && selectedScene.audioDurationSec ? selectedScene.audioDurationSec : selectedScene.durationSec) + selectedScene.pauseAfterSec
    : 0;

  const focusElement = (element: 'speaker' | 'prop' | 'text' | 'background' | `extra-${number}`) => {
    setFocusedElement(element);
    setStageEdit('none');
    const tab: InspectorTab = element === 'speaker' || element.startsWith('extra-') ? 'scene' : element === 'prop' ? 'props' : element === 'text' ? 'text' : 'background';
    setInspectorTab(tab);
    setMobileSheetTab(tab);
    setMobilePanelOpen(true);
    setTabletInspectorOpen(true);
  };

  const goPrevScene = () => {
    if (selectedSceneIndex > 0) {
      const target = episode.scenes[selectedSceneIndex - 1].id;
      selectSceneAndSnap(target);
      if (isPlaying) startPlayback('episode', target);
    }
  };

  const goNextScene = () => {
    if (selectedSceneIndex >= 0 && selectedSceneIndex < episode.scenes.length - 1) {
      const target = episode.scenes[selectedSceneIndex + 1].id;
      selectSceneAndSnap(target);
      if (isPlaying) startPlayback('episode', target);
    }
  };

  /** Skok do następnej sceny bez nagrania (zawija się na początek).
   *  Najszybszy przepływ nagrywania: nagraj → skok → nagraj, bez klikania osi czasu. */
  const goNextUnrecorded = () => {
    const total = episode.scenes.length;
    if (total === 0) return;
    for (let step = 1; step <= total; step += 1) {
      const candidate = episode.scenes[(selectedSceneIndex + step) % total];
      if (!candidate.audioId) {
        selectSceneAndSnap(candidate.id);
        return;
      }
    }
  };

  /**
   * Bank nagrań ogólnych: zapis nagrania ze sceny (bez kopiowania pliku —
   * w banku trzymamy ten sam `audioId`) i wstawienie nagrania do sceny.
   */
  const saveSceneRecordingToPool = useCallback(async (scene: Scene) => {
    if (!scene.audioId) return;
    let durationSec = scene.audioDurationSec || 0;
    try {
      if (!durationSec) {
        const blob = await loadAudioBlob(scene.audioId);
        if (blob) durationSec = (await decodeBlobToAudioBuffer(blob)).duration;
      }
    } catch {
      durationSec = scene.audioDurationSec || 0;
    }
    const index = episode.scenes.indexOf(scene) + 1;
    const snippet = (scene.text || '').trim().slice(0, 28);
    addGeneralRecording({
      audioId: scene.audioId,
      label: `Scena ${index}${snippet ? ` — ${snippet}` : ''}`,
      durationSec,
      source: 'scene',
    });
    showUndoToast('Zapisano w nagraniach ogólnych');
  }, [episode.scenes, showUndoToast]);

  const assignGeneralRecording = useCallback(async (rec: GeneralRecording) => {
    const scene = selectedScene;
    if (!scene) {
      showUndoToast('Najpierw wybierz scenę');
      return;
    }
    let waveform: number[] | undefined;
    try {
      const blob = await loadAudioBlob(rec.audioId);
      if (blob) waveform = computeWaveformBars(await decodeBlobToAudioBuffer(blob), 48);
    } catch {
      waveform = undefined;
    }
    updateScene(scene.id, {
      audioId: rec.audioId,
      audioDurationSec: rec.durationSec || scene.audioDurationSec,
      audioTrimStart: 0,
      audioTrimEnd: 0,
      audioWaveform: waveform,
    });
    showUndoToast(`Wstawiono do sceny ${selectedSceneIndex + 1} (Ctrl+Z aby cofnąć)`);
    setGeneralRecsOpen(false);
  }, [selectedScene, selectedSceneIndex, showUndoToast, updateScene]);

  /**
   * Usunięcie całego odcinka: potwierdzenie z liczbą nagrań, które znikną,
   * i blokada, gdy to ostatni odcinek (studia nie da się zostawić pustego).
   */
  const handleDeleteEpisode = async () => {
    if (!onDeleteEpisode || episodes.length <= 1) return;
    const recordings = episode.scenes.filter((scene) => scene.audioId).length;
    const accepted = await confirmDeleteEpisode({
      title: `Usunąć odcinek „${episode.title}”?`,
      description: (
        <>
          Zniknie {episode.scenes.length} scen
          {recordings > 0 ? <> i <strong>{recordings}</strong> {recordings === 1 ? 'nagranie' : recordings < 5 ? 'nagrania' : 'nagrań'}</> : null}.
          {' '}Tej operacji nie można cofnąć, więc jeśli chcesz mieć kopię — najpierw zrób backup projektu.
        </>
      ),
      confirmLabel: 'Usuń odcinek',
      tone: 'danger',
    });
    if (!accepted) return;
    stopPlayback();
    onDeleteEpisode(episode.id);
  };

  /** Karta odcinka w bocznym panelu — wspólna dla listy roboczej i sekcji „Wydane”. */
  const renderLibraryEpisode = (ep: Episode) => (
              <div
                key={ep.id}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setLibraryMenu({ episodeId: ep.id, x: event.clientX, y: event.clientY });
                }}
                className={`group flex items-center gap-1 rounded-xl border p-1.5 ${ep.id === episode.id ? 'border-[#ffe600]/40 bg-[#252a31]' : 'border-transparent hover:bg-white/[.04]'}`}
              >
                <button type="button" onClick={() => { stopPlayback(); onSelectEpisode(ep.id); }} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left" aria-current={ep.id === episode.id ? 'true' : undefined}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ep.id === episode.id ? 'bg-[#ffe600] text-[#171912]' : 'bg-[#202633] text-slate-400'}`}><Film className="h-4 w-4" /></span>
                  <span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-100">{ep.title}</span><span className="mt-1 flex items-center gap-1 text-[10px] text-slate-500">{ep.aspectRatio} · {ep.published ? 'Wydany' : `${ep.scenes.length} scen`}{ep.notes?.trim() ? <StickyNote className="h-2.5 w-2.5 text-[#ffe600]" aria-label="Ma notatki" /> : null}</span></span>
                </button>
                {/* Jedno „⋯” zamiast czterech ikon w rzędzie — wcześniej akcje
                    ściskały tytuł odcinka do „Naj…” i zasłaniały metadane.
                    Pełna lista akcji (short, notatki, duplikat, archiwum, usuń)
                    siedzi w menu pod prawym przyciskiem / tym przyciskiem. */}
                <button
                  type="button"
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setLibraryMenu({ episodeId: ep.id, x: Math.max(8, rect.right - 12), y: rect.bottom });
                  }}
                  title="Więcej opcji odcinka"
                  aria-label={`Więcej opcji: ${ep.title}`}
                  aria-haspopup="menu"
                  className={`relative rounded-lg p-1.5 text-slate-500 hover:bg-white/10 hover:text-white cursor-pointer ${
                    ep.id === episode.id ? 'opacity-100' : 'opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  <MoreHorizontal className="h-4 w-4" />
                  {ep.notes?.trim() ? <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#ffe600]" /> : null}
                </button>
              </div>
  );

  useEffect(() => {
    if (pendingProjectScene && episode.id === pendingProjectScene.episodeId) {
      selectSceneAndSnap(pendingProjectScene.sceneId); setPendingProjectScene(null);
    }
  }, [pendingProjectScene, episode.id, selectSceneAndSnap]);

  const renderProject = (ep: Episode) => <EpisodeProjectBranch key={ep.id} episode={ep} activeId={episode.id}
    cuts={projects.find(project => project.episode.id === ep.id)?.cuts || []}
    onSelect={id => { stopPlayback(); onSelectEpisode(id); setEpisodePickerOpen(false); }}
    onTrailer={target => { stopPlayback(); setEpisodePickerOpen(false); setTrailerExport(false); setTrailerProject(target); }}
    onCreateCut={target => { stopPlayback(); onSelectEpisode(target.id); setEpisodePickerOpen(false); setExportTab('render'); setExportClip(true); setExportOpen(true); }}
  >{renderLibraryEpisode(ep)}</EpisodeProjectBranch>;

  return (
    <div className={`studio-workspace-enter ${studioMotion ? 'studio-motion-enabled' : 'studio-motion-disabled'} flex flex-1 min-h-0 flex-col overflow-hidden bg-[#0d0f13] pb-0`}>
      {deleteEpisodeDialog}
      {/* KATEGORIE (działy aplikacji) na górze — jak zakładki w wersji desktopowej. */}
              {!isFullscreen && mobileNav && mobileNav.length > 0 && onNavigate && (
                <AppDock
                  entries={mobileNav}
                  activeId="studio"
                  onSelect={(id) => {
                    setMobilePanelOpen(false);
                    setMobileMoreOpen(false);
                    setMobileStoryboardOpen(false);
                    onNavigate(id);
                  }}
                />
              )}
      {/* MOBILE COMPACT 1-ROW TOOLBAR */}
      <div className="mobile-project-bar flex lg:hidden items-center gap-1.5 border-b border-[#242936] bg-[#13161d] px-2.5 py-1.5 shrink-0">
        {/* Wybór odcinka: własna lista zamiast systemowego <select>
            (na telefonie otwierała się domyślna, przeglądarkowa lista bez ikon,
            liczników scen i zarządzania odcinkiem). */}
        <button
          type="button"
          onClick={() => setEpisodePickerOpen(true)}
          aria-haspopup="dialog"
          aria-label={`Odcinek: ${episode.title}. Zmień odcinek`}
          className="flex min-h-9 min-w-0 flex-1 items-center gap-1 rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2 py-1.5 text-left text-xs font-bold text-white active:scale-[0.99]"
        >
          <span className="truncate">[{episode.aspectRatio}] {episode.title}</span>
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-slate-400" />
        </button>

        <button
          onClick={() => {
            const next = episode.aspectRatio === '9:16' ? '16:9' : '9:16';
            patchEpisode({
              aspectRatio: next,
              subtitleStyle: next === '9:16' && episode.subtitleStyle === 'classic' ? 'shorts-pop' : episode.subtitleStyle,
            });
          }}
          className={`shrink-0 rounded-lg px-2 py-1.5 font-mono text-[11px] font-extrabold active:scale-95 transition cursor-pointer ${
            episode.aspectRatio === '9:16'
              ? 'bg-[#00d8ff] text-[#0e1014]'
              : 'bg-[#ffe600] text-[#0e1014]'
          }`}
          aria-label="Przełącz format filmu"
          title="Przełącz 16:9 / 9:16"
        >
          {episode.aspectRatio}
        </button>

        <button
          type="button"
          onClick={() => {
            setMultiMode((mode) => {
              if (mode) setMultiSelected([]);
              return !mode;
            });
          }}
          aria-label="Wielokrotny wybór scen"
          aria-pressed={multiMode}
          title="Wielokrotny wybór scen (akcje na wielu scenach)"
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg active:scale-95 transition cursor-pointer ${multiMode ? 'bg-[#00d8ff] text-[#101319]' : 'bg-[#232838] text-slate-300'}`}
        >
          <ListChecks className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => { stopPlayback(); setHistoryOpen(true); }}
          aria-label="Historia wersji"
          title={`Historia wersji${episodeSnapshots.length ? ` (${episodeSnapshots.length})` : ''}`}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#232838] text-[#ffe600] active:scale-95 transition cursor-pointer"
        >
          <History className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => { stopPlayback(); setHelpTab(hasNews ? 'changelog' : 'guide'); setHelpOpen(true); }}
          aria-label="Pomoc: przewodnik, skróty, co nowego"
          title={hasNews ? 'Pomoc — jest coś nowego' : 'Pomoc: przewodnik, skróty, co nowego'}
          className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#232838] text-slate-200 active:scale-95 transition cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" />
          {hasNews && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#ffe600]" />}
        </button>

        <button
          type="button"
          onClick={() => { stopPlayback(); setQaOpen(true); }}
          aria-label="Kontrola jakości"
          title="Kontrola jakości przed eksportem"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#232838] text-[#00d8ff] active:scale-95 transition cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
        </button>

        <button
          onClick={() => {
            stopPlayback();
            setExportOpen(true);
          }}
          aria-label="Eksportuj MP4"
          title="Eksportuj MP4"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#ffe600] text-[#0e1014] active:scale-95 transition cursor-pointer"
        >
          <Film className="h-4 w-4" />
        </button>

        {/* Skrót do shorta 9:16. Na telefonie nie ma panelu „Odcinki”
            (jest `hidden lg:flex`), więc bez tego przycisku wycinanie
            shorta wymagało przejścia przez „MP4 → zakładka Zwiastun”. */}
        <button
          type="button"
          onClick={() => {
            stopPlayback();
            setExportTab('teaser');
            setExportOpen(true);
          }}
          title="Wytnij short 9:16 (TikTok / Reels)"
          aria-label="Wytnij short 9:16"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#ff3d1f]/15 text-[#ff8a75] active:scale-95 transition cursor-pointer"
        >
          <Scissors className="h-4 w-4" />
        </button>

        {/* Notatki odcinka — ta sama kartka co w panelu desktopowym. */}
        <button
          type="button"
          onClick={() => setNotesEpisodeId(episode.id)}
          title="Notatki do odcinka"
          aria-label="Notatki do odcinka"
          className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-lg active:scale-95 transition cursor-pointer ${
            episode.notes?.trim() ? 'bg-[#ffe600]/15 text-[#ffe600]' : 'bg-white/5 text-slate-400'
          }`}
        >
          <StickyNote className="h-4 w-4" />
          {episode.notes?.trim() ? (
            <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#ffe600]" />
          ) : null}
        </button>
      </div>

      {/* MOBILE EXPANDABLE EPISODE SETTINGS DRAWER */}
      <div className={`studio-settings-drawer ${mobileSettingsOpen ? 'is-open' : ''}`} aria-hidden={!mobileSettingsOpen} inert={!mobileSettingsOpen}>
        <div className="studio-settings-inner">
        <div className="max-h-[45vh] overflow-y-auto space-y-2 border-b border-[#2a3040] bg-[#161a24] px-4 py-3 text-xs lg:ml-auto lg:w-[440px] lg:rounded-b-xl lg:border lg:shadow-xl">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#101319] p-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-[#ffe600]" />
            <div className="min-w-0 flex-1"><span className="block text-xs font-bold text-white">Animacje</span></div>
            <button type="button" onClick={() => setMotionDemo(v => v + 1)} disabled={!studioMotion} aria-label="Sprawdź animację" title="Sprawdź animację" className="grid h-9 w-9 place-items-center rounded-lg bg-white/5 text-slate-200 disabled:opacity-40"><Play className="h-4 w-4" /></button>
            <span className="studio-motion-test-track" aria-hidden="true"><span key={motionDemo} className={motionDemo && studioMotion ? 'studio-motion-test-dot is-playing' : 'studio-motion-test-dot'} /></span>
            <button type="button" role="switch" aria-checked={studioMotion} onClick={toggleStudioMotion} aria-label="Animacje interfejsu" title="Animacje interfejsu" className={`grid h-9 w-9 place-items-center rounded-lg ${studioMotion ? 'bg-[#ffe600] text-[#101319]' : 'bg-[#252b38] text-slate-300'}`}><Sparkles className="h-4 w-4" /></button>
          </div>
          <div className="flex items-center gap-2 pb-1"><span className="text-xs font-bold text-white">Format filmu</span>{(['16:9', '9:16'] as const).map((ar) => <button key={ar} type="button" onClick={() => patchEpisode({ aspectRatio: ar, subtitleStyle: ar === '9:16' && episode.subtitleStyle === 'classic' ? 'shorts-pop' : episode.subtitleStyle })} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${episode.aspectRatio === ar ? 'bg-[#ffe600] text-[#111]' : 'bg-[#252b38] text-slate-300'}`}>{ar}</button>)}</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-[10px] font-bold uppercase text-slate-400">Napisy</span>
              <select
                value={episode.subtitleStyle}
                onChange={(e) => patchEpisode({ subtitleStyle: e.target.value as SubtitleStyle })}
                className="compact-select w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                <option value="shorts-pop">Shorts POP</option>
                <option value="classic">Klasyczne YT</option>
                <option value="bubble">Dymek komiksowy</option>
                <option value="none">Brak</option>
              </select>
            </div>
            <div>
              <span className="mb-1 block text-[10px] font-bold uppercase text-slate-400">Głos demo</span>
              <select
                value={episode.demoVoiceMode}
                onChange={(e) => patchEpisode({ demoVoiceMode: e.target.value as Episode['demoVoiceMode'] })}
                className="compact-select w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                <option value="babble">Kreskówkowy</option>
                <option value="tts">Lektor PL</option>
                <option value="silent">Cisza</option>
              </select>
            </div>
          </div>

          {/* Podkład muzyczny (#11): plik z dysku + automatyczny ducking pod mowę. */}
          <div className="rounded-xl border border-[#252a38] bg-[#101319] p-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Podkład muzyczny</span>
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${musicMeta ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-500'}`}>
                {musicMeta ? `${formatMusicSize(musicMeta.size)}` : 'brak pliku'}
              </span>
              {musicMeta && (
                <button
                  type="button"
                  onClick={() => void handleRemoveMusicBed()}
                  className="ml-auto rounded p-1 text-slate-500 hover:bg-red-500/15 hover:text-red-400"
                  title="Usuń podkład"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <label className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold ${musicBusy ? 'bg-[#232838] text-slate-500' : 'bg-[#232838] text-[#00d8ff] hover:bg-[#2c3345]'}`}>
                {musicBusy ? 'Wgrywam…' : musicMeta ? 'Zmień plik' : 'Wgraj mp3 / wav'}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  disabled={musicBusy}
                  onChange={(event) => {
                    void handleUploadMusicBed(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
              {musicMeta && (
                <>
                  <label className="flex items-center gap-1 text-[10px] text-slate-400">
                    Głośność
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((episode.bgmVolume ?? 0) * 100)}
                      onChange={(event) => patchEpisode({ bgmVolume: Number(event.target.value) / 100 })}
                      className="w-20 accent-[#00d8ff]"
                    />
                    <span className="w-7 text-right font-mono text-[10px] text-slate-300">{Math.round((episode.bgmVolume ?? 0) * 100)}%</span>
                  </label>
                  <label className="flex items-center gap-1 text-[10px] text-slate-400" title="Muzyka schodzi −18 dB, gdy ktoś mówi">
                    <input
                      type="checkbox"
                      checked={episode.bgmDucking}
                      onChange={(event) => patchEpisode({ bgmDucking: event.target.checked })}
                      className="accent-[#ffe600]"
                    />
                    Ducking
                  </label>
                </>
              )}
            </div>
            <p className="mt-1 text-[9.5px] leading-snug text-slate-500">
              {musicMeta
                ? `Wejdzie do eksportu${episode.bgmDucking ? ' ze ściszeniem −18 dB pod mową' : ' bez ściszania'}.`
                : 'Opcjonalnie. Bez pliku eksport jest czysto głosowy, jak dotąd.'}
            </p>
          </div>

          <div className="flex items-center justify-between pt-0.5 text-[11px] text-slate-300">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={episode.boilEnabled}
                onChange={(e) => patchEpisode({ boilEnabled: e.target.checked })}
                className="accent-[#ffe600]"
              />
              Żywa kreska (6 FPS)
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={episode.includeIntro && episode.includeOutro}
                onChange={(e) => patchEpisode({ includeIntro: e.target.checked, includeOutro: e.target.checked })}
                className="accent-[#ffe600]"
              />
              Intro / Outro
            </label>
            <span className="inline-flex items-center gap-1 text-slate-400" title={`${recordedCount}/${episode.scenes.length} nagranych`}>
              <Mic className="h-3.5 w-3.5" /> {recordedCount}/{episode.scenes.length}
            </span>
          </div>
        </div>
        </div>
      </div>

      {/* A single, quiet project bar. Less-used settings live in the expandable panel above. */}
      <div className="studio-desktop-toolbar hidden lg:flex shrink-0 items-center gap-3 border-b border-[#252a34] bg-[#11141a] px-4 py-2.5">
        <button type="button" onClick={() => { stopPlayback(); setShotOverviewOpen(true); }} aria-label="Storyboard ujęć" title="Storyboard ujęć" className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-[#252a35] hover:text-white"><LayoutGrid className="h-4 w-4" /></button>
        <button type="button" onClick={() => setStoryboardOpen(!storyboardOpen)} aria-pressed={storyboardOpen} aria-label="Odcinki" title="Odcinki" className={`grid h-9 w-9 place-items-center rounded-lg transition ${storyboardOpen ? 'bg-[#252a35] text-white' : 'text-slate-400 hover:bg-[#252a35] hover:text-white'}`}><FolderOpen className="h-4 w-4" /></button>
        <div className="h-5 w-px bg-[#303542]" />
        <div className="min-w-0 truncate px-2 text-sm font-semibold text-white" title={episode.title}>{episode.title}{episode.published && <span className="ml-2 text-xs font-normal text-slate-500">Wydany</span>}</div>
        <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-slate-500" title={`${episode.scenes.length} scen, ${recordedCount} nagranych`}><Mic className="h-3.5 w-3.5" />{recordedCount}/{episode.scenes.length}</span>
        {sceneNotesCount > 0 && (
          <button
            type="button"
            onClick={() => setOpenNotesSignal((n) => n + 1)}
            title={`Notatki do scen (${sceneNotesCount}) — przejdź do pierwszej notatki na osi`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2 py-1 text-xs font-bold text-violet-200 hover:bg-violet-500/25 cursor-pointer"
          >
            <StickyNote className="h-3.5 w-3.5" />
            {sceneNotesCount} {sceneNotesCount === 1 ? 'notatka' : 'notatek'}
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => setMobileSettingsOpen((v) => !v)} aria-expanded={mobileSettingsOpen} aria-label="Ustawienia" title="Ustawienia" className={`grid h-9 w-9 place-items-center rounded-lg ${mobileSettingsOpen ? 'bg-[#252a35] text-white' : 'text-slate-400 hover:bg-[#252a35] hover:text-white'}`}><Settings2 className="h-4 w-4" /></button>
          <button type="button" onClick={() => { stopPlayback(); setExportOpen(true); }} aria-label="Eksportuj" title="Eksportuj" className="grid h-9 w-9 place-items-center rounded-lg bg-[#ffe600] text-[#101319] hover:bg-[#ffed4a]"><Film className="h-4 w-4" /></button>
        </div>
      </div>

      {/* Main Responsive Workbench: CapCut stacked on mobile; BIG 2-col stage + inspector on lg+ with horizontal DesktopTimeline docked at bottom! */}
      <div className={`studio-workbench flex min-h-0 flex-1 flex-col lg:grid lg:grid-rows-[minmax(0,1fr)] overflow-hidden ${storyboardOpen && !isFullscreen ? 'studio-library-open' : ''} ${isFullscreen ? 'studio-workbench-fullscreen' : ''}`}>
        {/* Desktop episode library; mobile retains its scene list because the timeline is desktop-only. */}
        <aside className={`studio-episode-library order-first min-h-0 flex-col border-r border-[#242936] bg-[#11141b] hidden lg:flex ${storyboardOpen && !isFullscreen ? 'is-open' : ''}`} aria-label="Lista odcinków" aria-hidden={!storyboardOpen || isFullscreen} inert={!storyboardOpen || isFullscreen}>
          <div className="flex shrink-0 items-center justify-between border-b border-[#252a34] px-4 py-4">
            <div><h2 className="text-sm font-bold text-white">Odcinki</h2><p className="mt-1 text-[11px] text-slate-500">{projectRoots.filter((ep) => !ep.published).length} projektów w pracy · rozwiń materiały</p></div>
            <FolderOpen className="h-4 w-4 text-slate-500" />
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {projectRoots.filter((ep) => !ep.published).map(renderProject)}
            {projectRoots.every((ep) => ep.published) && <p className="px-3 py-4 text-xs leading-relaxed text-slate-500">Brak odcinków w pracy. Wydane znajdziesz w sekcji poniżej.</p>}

            {projectRoots.some((ep) => ep.published) && (
              <div className="mt-2 border-t border-[#252a34] pt-2">
                <button
                  type="button"
                  onClick={() => setShowPublishedEpisodes((v) => !v)}
                  aria-expanded={showPublishedEpisodes}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[11px] font-black uppercase tracking-wide text-slate-400 hover:bg-white/5 hover:text-white"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Wydane
                  <span className="rounded-full bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-normal">{projectRoots.filter((ep) => ep.published).length}</span>
                  <span className="ml-auto text-[10px] font-normal normal-case text-slate-500">{showPublishedEpisodes ? 'Zwiń' : 'Rozwiń'}</span>
                </button>
                {showPublishedEpisodes && (
                  <div className="space-y-1 pt-1">{projectRoots.filter((ep) => ep.published).map(renderProject)}</div>
                )}
              </div>
            )}
          </div>
          <div className="border-t border-[#252a34] p-3">
            {episode.published && <p className="text-[10px] text-slate-500">Otwarty odcinek jest oznaczony jako wydany — znajdziesz go w sekcji „Wydane”.</p>}
          </div>
        </aside>
        {!isFullscreen && <MobileStoryboard episode={episode} characters={characters} selectedId={selectedSceneId} expanded={mobileStoryboardOpen} templatesOpen={sceneTemplatesOpen} onToggle={() => setMobileStoryboardOpen(v => !v)} onSelect={(id) => { selectSceneAndSnap(id); if (isPlaying) startPlayback('episode', id); }} onOptions={(scene, x, y) => setSceneMenu({ sceneId: scene.id, x, y })} onAdd={() => addSceneAfter()} onTemplates={() => setSceneTemplatesOpen(v => !v)} onTemplate={(kind) => { addSceneTemplate(kind); setMobilePanelOpen(true); setMobileMoreOpen(false); }} onNarrator={() => { addNarratorCardAfter(); setSceneTemplatesOpen(false); }} />}

        {/* BIG LEFT STAGE (Desktop lg:col-span-8!) / PINNED TOP STAGE (Mobile): Live Canvas + Transport */}
        <section className={`studio-stage order-1 lg:order-1 lg:h-full flex min-h-0 flex-col bg-[#0a0c10] ${mobilePanelOpen ? 'mobile-panel-visible' : ''}`}>
          {/* Canvas viewport — compact pinned height on phone, full flex on desktop, OR clean non-overlapping fullscreen theater! */}
          <div
            ref={fsContainerRef}
            onMouseMove={() => {
              if (isFullscreen) bumpFsHud(true);
            }}
            className={
              isFullscreen
                ? 'fixed inset-0 z-[80] flex h-[100dvh] w-screen flex-col bg-black select-none overflow-hidden'
                  : 'studio-stage-preview relative flex min-h-0 flex-1 items-center justify-center p-2 lg:p-3 overflow-hidden group'
            }
          >
            {/* FULLSCREEN TOP BAR — docked ABOVE canvas when visible so it NEVER covers signs or watermark! */}
            {isFullscreen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`flex shrink-0 items-center justify-between gap-2 bg-black/95 border-b border-white/10 transition-all duration-200 overflow-hidden ${
                  fsHudVisible || !isPlaying
                    ? 'max-h-16 opacity-100 px-3 sm:px-5 pt-[max(0.45rem,env(safe-area-inset-top,0px))] pb-1.5'
                    : 'max-h-0 opacity-0 border-b-0 py-0 px-3 pointer-events-none'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="shrink-0 rounded-md bg-[#ffe600] px-2 py-0.5 text-[11px] font-black text-[#0e1014]">
                    {activePlaySceneId === '__intro__'
                      ? 'INTRO'
                      : activePlaySceneId === '__outro__'
                      ? 'OUTRO'
                      : `#${selectedSceneIndex + 1}/${episode.scenes.length}`}
                  </span>
                  <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                    {episode.title}
                  </span>
                  <span className="hidden sm:inline shrink-0 rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                    {episode.aspectRatio}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {episode.aspectRatio === '16:9' && isPortraitViewport && (
                    <span className="hidden xs:flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-[#00d8ff]">
                      <Smartphone className="h-3 w-3 rotate-90" /> Obróć
                    </span>
                  )}
                  <button
                    onClick={() => {
                      toggleLiteMode();
                      bumpFsHud(true);
                    }}
                    title={
                      liteMode
                        ? 'Tryb Lekki (540p, 24–30 fps, mało RAM — idealny na 3 GB RAM). Kliknij dla HD 720p.'
                        : 'Tryb HD (720p, pełna płynność). Kliknij, aby włączyć tryb Lekki dla słabszych urządzeń.'
                    }
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold active:scale-95 cursor-pointer ${
                      liteMode
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-[#00d8ff]/50 bg-[#00d8ff]/15 text-[#00d8ff]'
                    }`}
                  >
                    <Gauge className="h-3.5 w-3.5" />
                    <span>{liteMode ? 'Lekki' : 'HD'}</span>
                  </button>
                  <button
                    onClick={exitFullscreen}
                    className="flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 sm:px-3 py-1.5 text-xs font-extrabold text-white hover:border-[#ffe600] hover:text-[#ffe600] active:scale-95 cursor-pointer"
                    aria-label="Zamknij pełny ekran"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Wyjdź</span>
                  </button>
                </div>
              </div>
            )}

            {/* Video stage area — stays 100% unobstructed (NO play button covering faces or menu prices when paused!) */}
            <div
              className={
                isFullscreen
                  ? 'relative flex flex-1 min-h-0 w-full items-center justify-center bg-black overflow-hidden'
                  : 'relative flex h-full w-full items-center justify-center overflow-hidden'
              }
            >
              {!isFullscreen && !isPlaying && <button type="button" onClick={() => setMobileStageTools(v => !v)} aria-label="Narzędzia podglądu" aria-pressed={mobileStageTools} className="absolute right-2 top-2 z-20 flex h-9 w-9 items-center justify-center rounded-lg bg-[#151b26]/90 text-white lg:hidden"><Sliders className="h-4 w-4" /></button>}
              {!isFullscreen && !isPlaying && selectedScene && (
                <div className={`${mobileStageTools ? 'flex' : 'hidden lg:flex'} absolute left-3 top-3 z-10 max-w-[90%] flex-wrap gap-1 rounded-xl border border-white/10 bg-[#10151e]/95 p-1 shadow-lg`}>
                  {([['none', 'Podgląd'], ['speaker', '↖ Przeciągaj'], ['prop', '↖ Rekwizyt']] as const).map(([mode, label]) => (
                    <button key={mode} type="button" onClick={() => setStageEdit(mode)} disabled={mode === 'speaker' ? selectedScene.speakerId === 'narrator' : mode === 'prop' ? !selectedScene.prop || selectedScene.prop.id === 'none' : false} aria-pressed={stageEdit === mode} className={`rounded-lg px-2 py-1.5 text-[10px] font-bold disabled:opacity-35 ${stageEdit === mode ? 'bg-[#ffe600] text-[#101319]' : 'text-slate-300 hover:bg-white/10'}`}>{label}</button>
                  ))}
                  {stageEdit === 'speaker' && selectedScene.speakerPosition && <button type="button" onClick={() => updateScene(selectedScene.id, { speakerPosition: undefined })} className="rounded-lg px-2 text-[10px] text-slate-300 hover:text-white">Reset pozycji</button>}
                  {stageEdit !== 'none' && <span className="self-center px-1 text-[10px] text-slate-300">{selectedScene.camera !== 'static' ? 'Ustaw kamerę statyczną, aby przesuwać' : stageEdit === 'prop' && selectedScene.prop?.anchor && selectedScene.prop.anchor !== 'free' ? 'Wybierz „W powietrzu” w Rekwizytach' : stageEdit === 'speaker' ? 'Wskaż miejsce stóp postaci' : 'Wskaż środek rekwizytu'}</span>}
                  {stageEdit !== 'none' && selectedScene.camera !== 'static' && <button type="button" onClick={() => updateScene(selectedScene.id, { camera: 'static' })} className="rounded-lg bg-[#00d8ff]/15 px-2 py-1 text-[10px] font-bold text-[#00d8ff]">Ustaw statyczną</button>}
                  {stageEdit === 'prop' && selectedScene.prop && selectedScene.prop.anchor && selectedScene.prop.anchor !== 'free' && selectedScene.camera === 'static' && <button type="button" onClick={() => updateScene(selectedScene.id, { prop: { ...selectedScene.prop!, anchor: 'free' } })} className="rounded-lg bg-[#00d8ff]/15 px-2 py-1 text-[10px] font-bold text-[#00d8ff]">Odłącz rekwizyt</button>}
                </div>
              )}
              {!isFullscreen && !isPlaying && selectedScene && <div className={`${mobileStageTools ? 'flex' : 'hidden lg:flex'} absolute bottom-2 left-2 z-10 max-w-[95%] gap-1 overflow-x-auto rounded-lg bg-[#10151e]/90 p-1`} aria-label="Elementy sceny">
                {selectedScene.speakerId !== 'narrator' && <button type="button" onClick={() => focusElement('speaker')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">{characters.find(c => c.id === selectedScene.speakerId)?.name ?? 'Postać'}</button>}
                {selectedScene.extras.map((ex, i) => <button key={i} type="button" onClick={() => focusElement(`extra-${i}`)} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">{characters.find(c => c.id === ex.characterId)?.name ?? 'Postać'}</button>)}
                {selectedScene.prop && selectedScene.prop.id !== 'none' && <button type="button" onClick={() => focusElement('prop')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">Rekwizyt</button>}
                <button type="button" onClick={() => focusElement('text')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">Tekst</button>
                <button type="button" onClick={() => focusElement('background')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">Tło</button>
                <button
                  type="button"
                  onClick={() => setIsolateMode((value) => !value)}
                  aria-pressed={isolateMode}
                  title="Izolacja elementu (I) — przyciemnij wszystko poza zaznaczonym"
                  className={`ml-1 flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold ${isolateMode ? 'bg-[#ffe600] text-[#101319]' : 'text-slate-300 hover:bg-white/15'}`}
                >
                  <Scan className="h-3 w-3" /> Izolacja
                </button>
              </div>}
              {dragGuide && <div className="pointer-events-none fixed z-[90] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ffe600] bg-[#ffe600]/30 h-7 w-7 shadow-lg" style={{ left: dragGuide.x, top: dragGuide.y }} />}
              {isolateMode && focusedElement && !isFullscreen && (() => {
                const rect = focusRect(hitRegionsRef.current, focusedElement);
                if (!rect) return null;
                const style = veilStyle(rect);
                const name = focusedElement.startsWith('extra-')
                  ? characters.find((c) => c.id === selectedScene?.extras[Number(focusedElement.slice(6))]?.characterId)?.name
                  : focusedElement === 'speaker'
                    ? characters.find((c) => c.id === selectedScene?.speakerId)?.name
                    : undefined;
                return (
                  <div className="pointer-events-none absolute z-[86]" style={{ ...style, boxShadow: '0 0 0 9999px rgba(6,8,12,0.7)' }}>
                    <div className="absolute inset-0 rounded-lg border-2 border-[#ffe600]/80" />
                    <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-[#ffe600] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#101319]">
                      Izolacja: {describeFocus(focusedElement, name)}
                    </span>
                  </div>
                );
              })()}
              {snapLines?.x !== null && snapLines?.x !== undefined && (
                <div className="pointer-events-none absolute inset-y-0 z-[85] w-px bg-[#00d8ff]/70" style={{ left: `${snapLines.x * 100}%` }} />
              )}
              {snapLines?.y !== null && snapLines?.y !== undefined && (
                <div className="pointer-events-none absolute inset-x-0 z-[85] h-px bg-[#00d8ff]/70" style={{ top: `${snapLines.y * 100}%` }} />
              )}
              <canvas
                ref={stageCanvasRef}
                onContextMenu={(e) => { if (!isFullscreen && !isPlaying && selectedScene) { e.preventDefault(); setSceneMenu({ x: e.clientX, y: e.clientY, sceneId: selectedScene.id }); } }}
                width={episode.aspectRatio === '9:16' ? 720 : 1280}
                height={episode.aspectRatio === '9:16' ? 1280 : 720}
                onClick={(e) => {
                  if (!isFullscreen && !isPlaying && stageEdit === 'none') {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = (e.clientX - rect.left) / rect.width;
                    const y = (e.clientY - rect.top) / rect.height;
                    const hit = [...hitRegionsRef.current].reverse().find(r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
                    focusElement(hit?.kind === 'extra' ? `extra-${hit.index ?? 0}` : hit?.kind ?? 'background');
                  }
                  if (isFullscreen) {
                    if (isPlaying) {
                      if (fsHudVisible) setFsHudVisible(false);
                      else bumpFsHud(true);
                    } else {
                      resumeOrPlayEpisode();
                      bumpFsHud(true);
                    }
                  }
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || isFullscreen || isPlaying || stageEdit === 'none' || !selectedScene) return;
                  // Przy ruchomej kamerze współrzędne kadru nie pokrywają się ze sceną,
                  // więc najpierw trzeba ustawić kamerę statyczną (jest do tego przycisk).
                  if (selectedScene.camera !== 'static') return;
                  if (stageEdit === 'prop' && (!selectedScene.prop || selectedScene.prop.id === 'none' || (selectedScene.prop.anchor && selectedScene.prop.anchor !== 'free'))) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  if (stageEdit === 'speaker') {
                    // Trafienie w konkretną postać (mówiącą albo z obsady) —
                    // wcześniej dało się przeciągać tylko mówcę.
                    const rect = e.currentTarget.getBoundingClientRect();
                    const nx = (e.clientX - rect.left) / rect.width;
                    const ny = (e.clientY - rect.top) / rect.height;
                    const hit = [...hitRegionsRef.current].reverse().find(r => nx >= r.x && nx <= r.x + r.width && ny >= r.y && ny <= r.y + r.height);
                    if (hit?.kind === 'extra') {
                      dragTargetRef.current = { sceneId: selectedScene.id, mode: 'extra', extraIndex: hit.index ?? 0, pointerId: e.pointerId };
                      setDragGuide({ x: e.clientX, y: e.clientY });
                      return;
                    }
                    if (selectedScene.speakerId === 'narrator' || (hit && hit.kind !== 'speaker')) return;
                    dragTargetRef.current = { sceneId: selectedScene.id, mode: 'speaker', pointerId: e.pointerId };
                  } else {
                    dragTargetRef.current = { sceneId: selectedScene.id, mode: 'prop', pointerId: e.pointerId };
                  }
                  setDragGuide({ x: e.clientX, y: e.clientY });
                }}
                onPointerMove={(e) => {
                  if (dragTargetRef.current?.pointerId !== e.pointerId) return;
                  setDragGuide({ x: e.clientX, y: e.clientY });
                  // Podgląd przyciągania: pokazujemy linie, do których snapnie upuszczenie.
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width > 0 && rect.height > 0) {
                    const snapped = snapStagePoint(
                      (e.clientX - rect.left) / rect.width,
                      (e.clientY - rect.top) / rect.height
                    );
                    setSnapLines({ x: snapped.verticalLine, y: snapped.horizontalLine });
                  }
                }}
                onPointerUp={(e) => {
                  const drag = dragTargetRef.current;
                  if (!drag || drag.pointerId !== e.pointerId) return;
                  dragTargetRef.current = null;
                  setDragGuide(null);
                  setSnapLines(null);
                  if (!selectedScene || drag.sceneId !== selectedScene.id || isPlaying || isFullscreen) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  // Przyciąganie do środka/trzecich części kadru i do podłóg.
                  const snapped = snapStagePoint(
                    (e.clientX - rect.left) / rect.width,
                    (e.clientY - rect.top) / rect.height
                  );
                  const x = snapped.x;
                  const y = snapped.y;
                  lastUndoPushRef.current = { ts: 0, key: '' };
                  if (drag.mode === 'extra') {
                    const next = [...selectedScene.extras];
                    const index = drag.extraIndex ?? 0;
                    const target = next[index];
                    if (target) {
                      // Gdy postać ma trasę, przeciągnięcie poprawia najbliższy klucz
                      // (albo dokłada nowy w bieżącym momencie), a nie bazową pozycję —
                      // inaczej klucze natychmiast by ją nadpisały.
                      if (target.keys && target.keys.length > 0) {
                        const seg = estTimeline.segments[selectedSceneIndex];
                        const dur = Math.max(0.4, seg?.dur ?? getEffectiveSpeakDuration(selectedScene));
                        const t = Math.max(0, Math.min(1, sceneLocalTime() / dur));
                        const keys = [...target.keys];
                        const nearest = keys.reduce((best, k, ki) => (Math.abs(k.t - t) < Math.abs(keys[best].t - t) ? ki : best), 0);
                        if (Math.abs(keys[nearest].t - t) < 0.08) keys[nearest] = { ...keys[nearest], x, y };
                        else keys.push({ t, x, y, rotation: target.rotation ?? 0 });
                        keys.sort((a, b) => a.t - b.t);
                        next[index] = { ...target, x, y, keys };
                      } else {
                        next[index] = { ...target, x, y };
                      }
                      updateScene(selectedScene.id, { extras: next });
                    }
                  } else if (drag.mode === 'speaker') updateScene(selectedScene.id, { speakerPosition: { x, y } });
                  else if (selectedScene.prop && (!selectedScene.prop.anchor || selectedScene.prop.anchor === 'free')) updateScene(selectedScene.id, { prop: { ...selectedScene.prop, x, y, anchor: 'free' } });
                }}
                onPointerCancel={() => { dragTargetRef.current = null; setDragGuide(null); setSnapLines(null); }}
                onDoubleClick={() => { if (stageEdit === 'none') toggleFullscreen(); }}
                style={!isFullscreen && stageEdit !== 'none' ? { touchAction: 'none', cursor: 'crosshair' } : undefined}
                className={
                  isFullscreen
                    ? 'h-full w-full bg-black object-contain cursor-pointer'
                    : `rounded-xl border-2 border-[#252b38] bg-black shadow-2xl ${
                        episode.aspectRatio === '9:16'
                          ? 'h-full max-w-full w-auto aspect-[9/16] object-contain'
                          : 'max-h-full max-w-full w-auto h-auto aspect-video object-contain'
                      }`
                }
              />

              {/* Centered spinner ONLY while preparing audio mix */}
              {loadingAudio && isFullscreen && (
                <div className="pointer-events-none absolute flex items-center gap-2 rounded-full border border-white/20 bg-black/80 px-4 py-2 text-xs font-bold text-[#ffe600] shadow-xl">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#ffe600] border-t-transparent" />
                  Przygotowuję dźwięk...
                </div>
              )}
            </div>

            {!isFullscreen && (
              <button
                type="button"
                onClick={() => setTabletInspectorOpen((open) => !open)}
                className="tablet-inspector-toggle absolute right-3 top-3 z-20 hidden items-center gap-1.5 rounded-lg border-2 border-[#0e1014] bg-[#ffe600] px-3 py-2 text-[11px] font-extrabold text-[#0e1014] shadow-lg cursor-pointer active:scale-95"
                aria-expanded={tabletInspectorOpen}
                aria-label={tabletInspectorOpen ? 'Ukryj panel edycji' : 'Pokaż panel edycji'}
              >
                <Settings2 className="h-3.5 w-3.5" />
                {tabletInspectorOpen ? 'Zamknij edytor' : 'Edytuj scenę'}
              </button>
            )}

            {/* Floating quick Fullscreen button in normal studio view */}
            {!isFullscreen && !isRecording && countdown === null && (
              <button
                onClick={enterFullscreen}
                title="Obejrzyj na pełnym ekranie (F)"
                aria-label="Pełny ekran"
                className="absolute right-3 bottom-3 lg:right-4 lg:bottom-4 flex items-center gap-1 rounded-lg border border-white/15 bg-black/70 px-2 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm transition hover:border-[#ffe600] hover:text-[#ffe600] active:scale-95 cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Pełny ekran</span>
              </button>
            )}

            {/* FULLSCREEN BOTTOM BAR — docked BELOW canvas when visible so scrub track NEVER slices through subtitles! */}
            {isFullscreen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`shrink-0 bg-black/95 border-t border-white/10 transition-all duration-200 overflow-hidden ${
                  fsHudVisible || !isPlaying
                    ? 'max-h-28 opacity-100 space-y-1.5 px-3 sm:px-6 pt-1.5 pb-[max(0.55rem,env(safe-area-inset-bottom,0px))]'
                    : 'max-h-0 opacity-0 border-t-0 py-0 px-3 pointer-events-none'
                }`}
              >
                {/* Scrubbable progress track with scene tick marks */}
                <div
                  role="slider"
                  aria-label="Oś czasu odcinka"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(isPlaying ? totalPlayDur : estTimeline.total)}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    isScrubbingRef.current = true;
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {}
                    handleFullscreenSeek(e.clientX, e.currentTarget, false);
                  }}
                  onPointerMove={(e) => {
                    if (!isScrubbingRef.current) return;
                    handleFullscreenSeek(e.clientX, e.currentTarget, false);
                  }}
                  onPointerUp={(e) => {
                    if (!isScrubbingRef.current) return;
                    isScrubbingRef.current = false;
                    try {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    } catch {}
                    handleFullscreenSeek(e.clientX, e.currentTarget, true);
                  }}
                  onPointerCancel={() => {
                    isScrubbingRef.current = false;
                  }}
                  className="relative flex h-5 w-full cursor-pointer items-center touch-none"
                >
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                    <div
                      ref={fsProgressFillRef}
                      style={{
                        width: `${
                          estTimeline.total > 0
                            ? Math.min(
                                100,
                                ((isPlaying
                                  ? playheadRef.current
                                  : estTimeline.segments[selectedSceneIndex]?.start ?? 0) /
                                  (isPlaying && totalPlayDur > 0 ? totalPlayDur : estTimeline.total)) *
                                  100
                              )
                            : 0
                        }%`,
                      }}
                      className="h-full rounded-full bg-[#ffe600] shadow-[0_0_8px_#ffe600]"
                    />
                    {estTimeline.segments.map((seg) => (
                      <span
                        key={seg.id}
                        style={{ left: `${(seg.start / estTimeline.total) * 100}%` }}
                        className="pointer-events-none absolute top-0 bottom-0 w-px bg-black/50"
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      disabled={loadingAudio}
                      onClick={() => {
                        startPlayback('episode');
                        bumpFsHud(true);
                      }}
                      title="Od początku"
                      aria-label="Od początku"
                      className="rounded-lg border border-white/15 bg-white/10 p-1.5 sm:p-2 text-white hover:bg-white/20 active:scale-95 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>
                    <button
                      disabled={selectedSceneIndex <= 0}
                      onClick={() => {
                        goPrevScene();
                        bumpFsHud(true);
                      }}
                      title="Poprzednia scena (←)"
                      aria-label="Poprzednia scena"
                      className="rounded-lg border border-white/15 bg-white/10 p-1.5 sm:p-2 text-white disabled:opacity-30 hover:bg-white/20 active:scale-95 cursor-pointer"
                    >
                      <SkipBack className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>
                    <button
                      disabled={loadingAudio}
                      onClick={() => {
                        if (isPlaying) {
                          stopPlayback(false);
                        } else {
                          resumeOrPlayEpisode();
                          bumpFsHud(true);
                        }
                      }}
                      className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 sm:py-2 text-xs font-black active:scale-95 cursor-pointer ${
                        isPlaying ? 'bg-[#ff3d1f] text-white' : 'bg-[#ffe600] text-[#0e1014]'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" /> Pauza
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" /> {loadingAudio ? '...' : 'Graj'}
                        </>
                      )}
                    </button>
                    <button
                      disabled={selectedSceneIndex >= episode.scenes.length - 1}
                      onClick={() => {
                        goNextScene();
                        bumpFsHud(true);
                      }}
                      title="Następna scena (→)"
                      aria-label="Następna scena"
                      className="rounded-lg border border-white/15 bg-white/10 p-1.5 sm:p-2 text-white disabled:opacity-30 hover:bg-white/20 active:scale-95 cursor-pointer"
                    >
                      <SkipForward className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>
                    <button
                      disabled={loadingAudio || !selectedScene}
                      onClick={() => {
                        if (isPlaying && playMode === 'scene') stopPlayback(false);
                        else startPlayback('scene');
                        bumpFsHud(true);
                      }}
                      className={`hidden sm:flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold active:scale-95 cursor-pointer ${
                        isPlaying && playMode === 'scene'
                          ? 'border-[#00d8ff] bg-[#00d8ff] text-[#0e1014]'
                          : 'border-white/20 bg-white/10 text-slate-100 hover:border-[#00d8ff]'
                      }`}
                    >
                      Ta scena
                    </button>
                  </div>

                  <div className="flex items-center gap-1 font-mono text-[11px] sm:text-xs text-slate-200 shrink-0">
                    <span ref={fsTimeRef} className="font-bold text-[#ffe600]">
                      {formatTime(
                        isPlaying || preservePlayheadRef.current
                          ? playheadRef.current
                          : estTimeline.segments[selectedSceneIndex]?.start ?? 0
                      )}
                    </span>
                    <span className="text-white/40">/</span>
                    <span>{formatTime(isPlaying && playMode === 'episode' && totalPlayDur > 0 ? totalPlayDur : estTimeline.total)}</span>
                  </div>
                </div>
              </div>
            )}

            {isRecording && (
              <div className="absolute top-3 lg:top-5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-red-500/60 bg-red-600/95 px-3 py-1 text-[11px] font-extrabold text-white shadow-xl">
                <span className="h-2 w-2 rounded-full bg-white animate-rec" />
                REC • {recSeconds.toFixed(1)}s
              </div>
            )}
            {countdown !== null && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                <span className="font-mono text-6xl lg:text-7xl font-black text-[#ffe600] drop-shadow-lg">{countdown}</span>
              </div>
            )}
          </div>

          {/* Transport Bar */}
          <div className="studio-transport flex items-center justify-between gap-1.5 border-t border-[#202533] bg-[#13161d] px-2.5 lg:px-3 py-1.5 lg:py-2">
            <div className="flex items-center gap-1 lg:gap-2">
              <button
                onClick={goPrevScene}
                disabled={selectedSceneIndex <= 0}
                className="lg:hidden grid h-10 w-10 place-items-center rounded-lg border border-[#2d3446] bg-[#1b1f29] text-slate-200 disabled:opacity-30 active:scale-95"
                aria-label="Poprzednia scena"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                disabled={loadingAudio}
                onClick={() => startPlayback('episode', undefined, 0)}
                title="Od początku (0:00)"
                aria-label="Od początku"
                className="hidden sm:block rounded-xl border border-[#2d3446] bg-[#1b1f29] p-1.5 lg:p-2 text-slate-300 hover:border-[#ffe600] hover:text-white active:scale-95 cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                disabled={loadingAudio}
                onClick={() => (isPlaying && playMode === 'episode' ? stopPlayback(false) : resumeOrPlayEpisode())}
                title="Spacja: Graj / Pauza dokładnie w tym miejscu"
                aria-label={isPlaying && playMode === 'episode' ? 'Pauza' : 'Graj'}
                className={`grid h-10 w-10 place-items-center rounded-xl transition active:scale-95 cursor-pointer ${
                  isPlaying && playMode === 'episode'
                    ? 'bg-[#ff3d1f] text-white'
                    : 'bg-[#ffe600] text-[#0e1014] hover:bg-[#ffed4a]'
                }`}
              >
                {isPlaying && playMode === 'episode' ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : loadingAudio ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0e1014] border-t-transparent" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>
              <button
                disabled={loadingAudio || !selectedScene}
                onClick={() => (isPlaying && playMode === 'scene' ? stopPlayback(false) : startPlayback('scene'))}
                title="Odtwórz tylko tę scenę"
                aria-label="Odtwórz tylko tę scenę"
                className={`hidden sm:grid h-10 w-10 place-items-center rounded-xl border transition active:scale-95 cursor-pointer ${
                  isPlaying && playMode === 'scene'
                    ? 'border-[#00d8ff] bg-[#00d8ff] text-[#0e1014]'
                    : 'border-[#2d3446] bg-[#1b1f29] text-slate-200 hover:border-[#00d8ff]'
                }`}
              >
                <Clapperboard className="h-4 w-4" />
              </button>
              <button
                onClick={goNextScene}
                disabled={selectedSceneIndex >= episode.scenes.length - 1}
                className="lg:hidden grid h-10 w-10 place-items-center rounded-lg border border-[#2d3446] bg-[#1b1f29] text-slate-200 disabled:opacity-30 active:scale-95"
                aria-label="Następna scena"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-1 font-mono text-[11px] lg:text-xs text-slate-300">
                <span ref={inlineTimeRef} className="text-[#00d8ff] font-bold">
                  {formatTime(
                    isPlaying || preservePlayheadRef.current
                      ? playheadRef.current
                      : estTimeline.segments[selectedSceneIndex]?.start ?? 0
                  )}
                </span>
                <span className="text-slate-600">/</span>
                <span>{formatTime(isPlaying && playMode === 'episode' && totalPlayDur > 0 ? totalPlayDur : estTimeline.total)}</span>
              </div>
              <button
                onClick={toggleLiteMode}
                title={
                  liteMode
                    ? 'Podgląd Lekki (mało RAM, 24–30 fps, eksport nadal HD/FullHD). Kliknij dla HD.'
                    : 'Podgląd HD (720p). Kliknij, aby włączyć tryb Lekki na słabsze urządzenia (np. 3 GB RAM).'
                }
                aria-label="Tryb jakości podglądu"
                className={`hidden sm:flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-extrabold active:scale-95 cursor-pointer ${
                  liteMode
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#2d3446] bg-[#1b1f29] text-slate-300 hover:border-[#00d8ff]'
                }`}
              >
                <Gauge className="h-3 w-3" />
                {liteMode ? 'Lekki' : 'HD'}
              </button>
              <button
                onClick={enterFullscreen}
                title="Pełny ekran (F)"
                aria-label="Pełny ekran"
                className="grid h-10 w-10 place-items-center rounded-lg border border-[#2d3446] bg-[#1b1f29] text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] active:scale-95 cursor-pointer lg:h-auto lg:w-auto lg:p-1.5"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

        </section>

        {!isFullscreen && <>
          {mobileMoreOpen && (
            <div className="mobile-more-panel lg:hidden" role="group" aria-label="Więcej narzędzi">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-sm font-bold text-white">Więcej</span>
                <button type="button" onClick={() => setMobileMoreOpen(false)} aria-label="Zamknij" className="grid h-10 w-10 place-items-center text-slate-300"><X className="h-4 w-4" /></button>
              </div>
              {/* Kafelki: ikona + jedno słowo. Wcześniej 11 przycisków z pełnymi
                  nazwami w dwóch kolumnach — trzeba było czytać i przewijać. */}
              <div className="grid grid-cols-4 gap-2">
                {([
                  ['Animacja', Sparkles, () => { setFocusedElement(null); setInspectorTab('motion'); setMobileSheetTab('motion'); setMobilePanelOpen(true); setMobileMoreOpen(false); }],
                  ['Kamera', Camera, () => { setFocusedElement(null); setInspectorTab('fx'); setMobileSheetTab('fx'); setMobilePanelOpen(true); setMobileMoreOpen(false); }],
                  ['Rekwizyty', Package, () => { setFocusedElement(null); setInspectorTab('props'); setMobileSheetTab('props'); setMobilePanelOpen(true); setMobileMoreOpen(false); }],
                  ['Teleprompter', Radio, () => { setMobileMoreOpen(false); stopPlayback(); setTeleprompterStartId(selectedScene?.id); setTeleprompterOpen(true); }],
                  ['Plansza', Plus, () => { setMobileMoreOpen(false); addNarratorCardAfter(); }],
                  ['Ponów', Redo2, () => { handleRedo(); setMobileMoreOpen(false); }],
                  [isPlaying && playMode === 'scene' ? 'Stop' : 'Scena', Play, () => { setMobileMoreOpen(false); if (isPlaying && playMode === 'scene') stopPlayback(false); else startPlayback('scene'); }],
                  ['Od nowa', RotateCcw, () => { setMobileMoreOpen(false); startPlayback('episode', undefined, 0); }],
                  [`Podgląd ${liteMode ? 'lekki' : 'HD'}`, Gauge, toggleLiteMode],
                  ['Nagrania', Library, () => { setMobileMoreOpen(false); setGeneralRecsOpen(true); }],
                  ['Odcinek', Settings2, () => { setMobileMoreOpen(false); setMobileSettingsOpen(v => !v); }],
                ] as const).map(([label, Icon, action]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={action}
                    disabled={label === 'Ponów' && !historyCounts.redo}
                    className="flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl bg-white/5 px-1 text-center text-[11px] font-semibold leading-tight text-slate-200 active:bg-white/15 disabled:opacity-35"
                  >
                    <Icon className="h-5 w-5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              {onDeleteEpisode && episodes.length > 1 && (
                <button
                  type="button"
                  onClick={() => { setMobileMoreOpen(false); void handleDeleteEpisode(); }}
                  className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-[#ff3d1f]/12 px-3 text-left text-xs font-bold text-[#ff8a75] active:bg-[#ff3d1f]/20"
                >
                  <Trash2 className="h-4 w-4" />
                  Usuń cały odcinek
                  <span className="ml-auto font-mono text-[10px] font-normal text-slate-500">{episode.scenes.length} scen</span>
                </button>
              )}
            </div>
          )}
          {!isFullscreen && (
            <MobileEditorDock activeTab={mobileSheetTab} panelOpen={mobilePanelOpen} moreOpen={mobileMoreOpen} storyboardOpen={mobileStoryboardOpen} onScenes={() => { if (mobilePanelOpen || mobileMoreOpen) { setMobilePanelOpen(false); setMobileMoreOpen(false); setMobileStoryboardOpen(true); } else setMobileStoryboardOpen(v => !v); }} onTab={(id) => { setMobileMoreOpen(false); setFocusedElement(null); if (mobilePanelOpen && mobileSheetTab === id) setMobilePanelOpen(false); else { setInspectorTab(id); setMobileSheetTab(id); setMobilePanelOpen(true); setMobilePanelExpanded(false); } }} onMore={() => { setMobilePanelOpen(false); setMobileMoreOpen(v => !v); }} />
          )}
        </>}

        {!isFullscreen && tabletInspectorOpen && (
          <button type="button" className="studio-tablet-inspector-backdrop" onClick={() => setTabletInspectorOpen(false)} aria-label="Zamknij edytor sceny" />
        )}

        {/* RIGHT (Desktop) / TABS 'voice' | 'scene' | 'fx' (Mobile): Scene Inspector (hidden during fullscreen to save GPU/RAM!) */}
        <aside
          className={`studio-tablet-inspector order-3 min-h-0 flex-1 lg:flex-none lg:h-full flex-col lg:flex-row bg-[#11141b] lg:border-l lg:border-[#242936] ${
            isFullscreen ? 'hidden' : mobilePanelOpen && mobileSheetTab !== 'scenes' ? 'flex' : 'hidden lg:flex'
          } ${tabletInspectorOpen ? 'studio-tablet-inspector-open' : ''} ${mobilePanelExpanded ? 'mobile-panel-expanded' : ''}`}
        >
          {tabletInspectorOpen && (
            <button
              type="button"
              onClick={() => setTabletInspectorOpen(false)}
              className="tablet-inspector-close absolute right-2 top-2 z-30 hidden h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#111722]/95 text-slate-200 hover:border-[#ff3d1f] hover:text-white cursor-pointer"
              aria-label="Zamknij panel edycji"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className="mobile-panel-handle lg:hidden shrink-0 border-b border-white/5" onTouchStart={(e) => { e.currentTarget.dataset.startY = String(e.touches[0].clientY); }} onTouchEnd={(e) => { const start = Number(e.currentTarget.dataset.startY); const delta = e.changedTouches[0].clientY - start; if (Number.isFinite(start) && delta < -45) setMobilePanelExpanded(true); if (Number.isFinite(start) && delta > 45) { if (mobilePanelExpanded) setMobilePanelExpanded(false); else setMobilePanelOpen(false); } }}>
            <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-slate-600" />
            <div className="flex items-center justify-between px-3 py-1"><div><p className="text-[10px] font-bold uppercase text-slate-400">Scena {selectedSceneIndex + 1}</p><p className="text-sm font-bold text-white">{({ text: 'Tekst', voice: 'Głos', scene: 'Postacie', motion: 'Animacja', background: 'Tło', fx: 'Kamera', props: 'Rekwizyty' } as const)[inspectorTab]}</p></div><div className="flex"><button type="button" onClick={() => setMobilePanelExpanded(v => !v)} aria-label={mobilePanelExpanded ? 'Zmniejsz panel' : 'Powiększ panel'} className="grid h-10 w-10 place-items-center rounded-lg text-slate-300">{mobilePanelExpanded ? <ChevronDown className="h-5 w-5" /> : <Maximize2 className="h-4 w-4" />}</button><button type="button" onClick={() => setMobilePanelOpen(false)} aria-label="Zamknij panel" className="grid h-10 w-10 place-items-center rounded-lg text-slate-300"><X className="h-5 w-5" /></button></div></div>
          </div>
          {/* PIONOWY PASEK NARZĘDZI (desktop)
              Wcześniej był tu rozwijany poziomy pasek z podpisami pod ikonami:
              zajmował wysokość, dublował nazwy z nagłówka panelu i wyglądał
              ciasno. Teraz to wąski rail z same ikony — podpis pojawia się jako
              tooltip, a aktywna pozycja ma wyraźne tło i kreskę z lewej. */}
          <nav
            aria-label="Narzędzia sceny"
            className="studio-tool-rail hidden shrink-0 flex-col gap-1 border-l border-[#242936] bg-[#0d1015] p-1.5 lg:flex lg:order-last"
          >
            {([['text', 'Tekst', Pencil], ['voice', 'Głos', Mic], ['scene', 'Postacie', Users], ['motion', 'Animacja', Sparkles], ['background', 'Tło', Image], ['fx', 'Kamera', Camera], ['props', 'Rekwizyty', Package]] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => { setFocusedElement(null); setInspectorTab(id); }}
                aria-pressed={inspectorTab === id}
                aria-label={label}
                title={label}
                className={`studio-tool-rail-btn relative grid h-10 w-10 place-items-center rounded-xl transition ${inspectorTab === id ? 'bg-[#ffe600] text-[#0e1014] shadow-[0_2px_10px_rgba(255,230,0,.22)]' : 'text-slate-500 hover:bg-white/[.06] hover:text-white'}`}
              >
                <Icon className="h-[18px] w-[18px]" />
              </button>
            ))}
            <div className="my-1 h-px w-6 self-center bg-[#242936]" />
            <button
              type="button"
              onClick={() => { stopPlayback(); setTeleprompterStartId(selectedScene?.id); setTeleprompterOpen(true); }}
              aria-label="Teleprompter"
              title="Teleprompter"
              className="studio-tool-rail-btn grid h-10 w-10 place-items-center rounded-xl text-emerald-400/80 transition hover:bg-emerald-500/10 hover:text-emerald-300"
            >
              <Radio className="h-[18px] w-[18px]" />
            </button>
          </nav>

          {selectedScene && (
            <div key={`${selectedScene.id}-${inspectorTab}-${focusedElement ?? 'all'}`} className="studio-inspector-reveal min-w-0 flex-1 space-y-4 overflow-y-auto p-4 pb-8 lg:p-5">
              <div className="hidden lg:flex items-center justify-between border-b border-white/[.06] pb-4">
                <div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-500">Scena {selectedSceneIndex + 1}</p><h2 className="mt-1 text-base font-bold text-white">{focusedElement === 'speaker' ? (characters.find(c => c.id === selectedScene.speakerId)?.name ?? 'Postać') : focusedElement?.startsWith('extra-') ? (characters.find(c => c.id === selectedScene.extras[Number(focusedElement.slice(6))]?.characterId)?.name ?? 'Postać') : ({ text: 'Tekst', voice: 'Głos', scene: 'Postacie', motion: 'Animacja', background: 'Tło', fx: 'Kamera', props: 'Rekwizyty' } as const)[inspectorTab]}</h2></div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateScene(selectedScene.id, { locked: isSceneLocked(selectedScene) ? undefined : true })}
                    title={isSceneLocked(selectedScene) ? 'Odblokuj scenę' : 'Zablokuj scenę (nic jej nie ruszy przez pomyłkę)'}
                    aria-label={isSceneLocked(selectedScene) ? 'Odblokuj scenę' : 'Zablokuj scenę'}
                    aria-pressed={isSceneLocked(selectedScene)}
                    className={`grid h-7 w-7 place-items-center rounded-full transition cursor-pointer ${isSceneLocked(selectedScene) ? 'bg-[#ffe600] text-[#101319]' : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'}`}
                  >
                    {isSceneLocked(selectedScene) ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                  </button>
                  <span className={`grid h-7 w-7 place-items-center rounded-full ${selectedScene.audioId ? 'bg-emerald-500/10 text-emerald-300' : 'bg-white/5 text-slate-400'}`} title={selectedScene.audioId ? 'Nagrano' : 'Demo'} aria-label={selectedScene.audioId ? 'Nagrano' : 'Demo'}>{selectedScene.audioId ? <Mic className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}</span>
                </div>
              </div>

              {/* Kłódka: pasek widoczny na każdej szerokości, także w telefonie. */}
              <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${isSceneLocked(selectedScene) ? 'border-[#ffe600]/40 bg-[#ffe600]/10 text-[#ffe600]' : 'border-[#252c3d] bg-[#12161f] text-slate-400'}`}>
                {isSceneLocked(selectedScene) ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <LockOpen className="h-3.5 w-3.5 shrink-0" />}
                <span className="min-w-0 flex-1">
                  {isSceneLocked(selectedScene)
                    ? 'Scena zablokowana — tekst, głos i ustawienie są zamrożone.'
                    : `Scena odblokowana. Zablokowanych w odcinku: ${lockedSceneCount(episode.scenes)}.`}
                </span>
                <button
                  type="button"
                  onClick={() => updateScene(selectedScene.id, { locked: isSceneLocked(selectedScene) ? undefined : true })}
                  className="shrink-0 rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-extrabold text-slate-200 hover:bg-[#2c3345]"
                >
                  {isSceneLocked(selectedScene) ? 'Odblokuj' : 'Zablokuj'}
                </button>
                {isSceneLocked(selectedScene) && lockedSceneCount(episode.scenes) > 1 && (
                  <button
                    type="button"
                    onClick={() => { patchEpisode({ scenes: unlockAllScenes(episode.scenes) }); showUndoToast('🔓 Odblokowano wszystkie sceny'); }}
                    className="shrink-0 rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-extrabold text-[#00d8ff] hover:bg-[#2c3345]"
                  >
                    Wszystkie
                  </button>
                )}
              </div>
              {inspectorTab === 'voice' && <div className="flex gap-2 lg:hidden">
                <button type="button" onClick={handleToggleRecord} className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold text-white ${isRecording ? 'bg-red-700' : 'bg-[#ff3d1f]'}`}><Mic className="h-4 w-4" />{isRecording ? `Zatrzymaj ${recSeconds.toFixed(1)}s` : countdown !== null ? `Anuluj ${countdown}` : selectedScene.audioId ? 'Nagraj ponownie' : 'Nagraj'}</button>
                <button type="button" disabled={!selectedScene.audioId} onClick={() => testingVoice ? stopVoicePreview() : handlePreviewProcessedVoice()} aria-label={testingVoice ? 'Stop' : 'Odsłuch'} title={testingVoice ? 'Stop' : 'Odsłuch'} className="grid min-h-12 w-12 place-items-center rounded-xl bg-[#222a39] text-white disabled:opacity-40">{testingVoice ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
                <button type="button" onClick={goNextUnrecorded} aria-label="Następna scena bez nagrania" title="Następna scena bez nagrania" className="grid min-h-12 w-12 place-items-center rounded-xl bg-[#222a39] text-[#ffe600]"><SkipForward className="h-4 w-4" /></button>
              </div>}
              {/* Osobne narzędzia tekstu i nagrań, bez zmiany danych sceny. */}
              {(inspectorTab === 'voice' || inspectorTab === 'text') && (
                <>
                  {inspectorTab === 'voice' && <>
                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                        Postać
                      </label>
                      <select
                        value={selectedScene.speakerId}
                        onChange={(e) => {
                          const sp = e.target.value;
                          const ch = characters.find((c) => c.id === sp);
                          updateScene(selectedScene.id, {
                            speakerId: sp,
                            voiceEffects: ch ? cloneVoicePreset(selectableVoicePreset(ch.defaultVoicePreset)) : selectedScene.voiceEffects,
                          });
                        }}
                        className="w-full rounded-lg border border-[#2d3446] bg-[#181c25] px-2.5 py-1.5 text-xs font-semibold text-white"
                      >
                        {characters.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                        <option value="narrator">📋 Plansza / Narrator</option>
                      </select>
                    </div>
                  </div>

                  {selectedScene.voiceNote && (
                    <details className="rounded-lg bg-white/[.03] px-3 py-2 text-xs text-slate-400"><summary className="cursor-pointer font-semibold text-slate-300">Wskazówka do nagrania</summary><div className="mt-2 leading-relaxed">
                      <span className="shrink-0">🎬</span>
                      <span>

                        <span>{selectedScene.voiceNote}</span>
                      </span>
                    </div></details>
                  )}

                  </>}
                  {inspectorTab === 'text' && <>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold uppercase text-slate-400">
                        Tekst sceny
                      </label>
                    </div>
                    <textarea
                      rows={3}
                      value={selectedScene.text}
                      onChange={(e) => {
                        const txt = e.target.value;
                        updateScene(selectedScene.id, {
                          text: txt,
                          ...(selectedScene.audioId ? {} : { durationSec: estimatePolishDuration(txt) }),
                        });
                      }}
                      className="w-full rounded-xl border border-[#2d3446] bg-[#181c25] p-2.5 text-sm leading-snug text-white focus:border-[#ffe600] focus:outline-none"
                    />
                    {/* DRUGA ŚCIEŻKA JĘZYKOWA (#13): tłumaczenie tej kwestii. */}
                    <details className="mt-1.5 rounded-xl border border-[#252a38] bg-[#161a24] p-2">
                      <summary className="flex cursor-pointer items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        🌍 Druga ścieżka ({resolveAltLanguage(episode).label})
                        <span className="ml-auto font-mono text-[10px] text-slate-500">{altCoverage(episode.scenes).translated}/{altCoverage(episode.scenes).total}</span>
                      </summary>
                      <div className="mt-1.5 space-y-1.5">
                        <select
                          value={resolveAltLanguage(episode).code}
                          onChange={(e) => patchEpisode({ altLanguageCode: e.target.value })}
                          aria-label="Język drugiej ścieżki"
                          className="w-full rounded-lg border border-[#35405a] bg-[#101319] p-1.5 text-[11px] text-white"
                        >
                          {ALT_LANGUAGES.map((lang) => (
                            <option key={lang.code} value={lang.code}>{lang.label} ({lang.code})</option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={selectedScene.textAlt ?? ''}
                          onChange={(e) => updateScene(selectedScene.id, withAltText(selectedScene, e.target.value))}
                          placeholder={`Tłumaczenie po ${resolveAltLanguage(episode).label.toLocaleLowerCase('pl-PL')} — puste zostawia scenę bez napisów`}
                          aria-label="Tłumaczenie kwestii"
                          className="w-full rounded-lg border border-[#2d3446] bg-[#101319] p-2 text-[11px] leading-snug text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const nextId = nextUntranslatedSceneId(episode.scenes, selectedSceneIndex + 1);
                              if (!nextId) { showUndoToast('✓ Wszystkie kwestie przetłumaczone'); return; }
                              selectSceneAndSnap(nextId);
                            }}
                            className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#00d8ff] hover:bg-[#2c3345]"
                          >
                            Następna bez tłumaczenia
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const content = buildAltSubtitleFile(episode, 'srt');
                              if (!content) { showUndoToast('Brak tłumaczeń — nie ma czego pobrać'); return; }
                              const blob = new Blob([content], { type: 'application/x-subrip;charset=utf-8' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = altSubtitleFilename(episode.title, resolveAltLanguage(episode).code, 'srt');
                              a.click();
                              URL.revokeObjectURL(url);
                              showUndoToast('⬇️ Pobrano napisy drugiej ścieżki');
                            }}
                            className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#ffe600] hover:bg-[#2c3345]"
                          >
                            Pobierz .SRT
                          </button>
                        </div>
                      </div>
                    </details>

                    {/* Napis jak element w CapCucie: położenie, skala, wejście. */}
                    <div className="mt-1.5 space-y-1.5 rounded-xl border border-[#252a38] bg-[#161a24] p-2">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-bold uppercase tracking-wider">Napis na ekranie</span>
                        {((selectedScene.textX ?? 0) !== 0 || (selectedScene.textY ?? 0) !== 0 || (selectedScene.textScale ?? 1) !== 1 || (selectedScene.textMotion ?? 'none') !== 'none') && (
                          <button
                            type="button"
                            onClick={() => updateScene(selectedScene.id, { textX: undefined, textY: undefined, textScale: undefined, textMotion: undefined })}
                            className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="text-[10px] text-slate-400">W bok: {((selectedScene.textX ?? 0) * 100).toFixed(0)}%
                          <input type="range" min="-0.35" max="0.35" step="0.01" value={selectedScene.textX ?? 0} onChange={(e) => updateScene(selectedScene.id, { textX: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="text-[10px] text-slate-400">W górę/dół: {((selectedScene.textY ?? 0) * 100).toFixed(0)}%
                          <input type="range" min="-0.35" max="0.35" step="0.01" value={selectedScene.textY ?? 0} onChange={(e) => updateScene(selectedScene.id, { textY: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="text-[10px] text-slate-400">Wielkość: {(selectedScene.textScale ?? 1).toFixed(2)}×
                          <input type="range" min="0.6" max="1.8" step="0.05" value={selectedScene.textScale ?? 1} onChange={(e) => updateScene(selectedScene.id, { textScale: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="text-[10px] text-slate-400">Wejście
                          <select
                            value={selectedScene.textMotion ?? 'none'}
                            onChange={(e) => updateScene(selectedScene.id, { textMotion: e.target.value as Scene['textMotion'] })}
                            className="mt-1 w-full rounded bg-[#181c25] p-1.5 text-xs text-white"
                          >
                            <option value="none">Bez efektu</option>
                            <option value="pop">Wskok</option>
                            <option value="rise">Wjazd z dołu</option>
                            <option value="fade">Płynne pojawienie</option>
                          </select>
                        </label>
                      </div>
                      {/* Napis też ma swój czas na ekranie. */}
                      <div className="rounded-lg bg-[#12151c] p-1.5 text-[10px] text-slate-400">
                        <div className="mb-1 flex items-center justify-between">
                          <span>Na ekranie: {((selectedScene.textEnterAt ?? 0) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s – {((selectedScene.textExitAt ?? 1) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s</span>
                          {(selectedScene.textEnterAt !== undefined || selectedScene.textExitAt !== undefined) && (
                            <button type="button" onClick={() => updateScene(selectedScene.id, { textEnterAt: undefined, textExitAt: undefined })} className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer">Cała scena</button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <label>Wchodzi
                            <input type="range" min="0" max="1" step="0.01" value={selectedScene.textEnterAt ?? 0} onChange={(e) => { const v = Number(e.target.value); updateScene(selectedScene.id, { textEnterAt: v, textExitAt: selectedScene.textExitAt === undefined ? undefined : Math.max(v + 0.01, selectedScene.textExitAt) }, `sc:${selectedScene.id}:textTiming`); }} className="w-full" />
                          </label>
                          <label>Znika
                            <input type="range" min="0" max="1" step="0.01" value={selectedScene.textExitAt ?? 1} onChange={(e) => { const v = Number(e.target.value); updateScene(selectedScene.id, { textExitAt: v, textEnterAt: selectedScene.textEnterAt === undefined ? undefined : Math.min(selectedScene.textEnterAt, v - 0.01) }, `sc:${selectedScene.id}:textTiming`); }} className="w-full" />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>

                  <details className="rounded-xl border border-white/[.07] bg-white/[.02] p-3 text-xs text-slate-300">
                    <summary className="cursor-pointer font-semibold">Dodatkowe informacje{selectedScene.collabNote?.trim() ? ' • notatka' : ''}</summary>
                    <div className="mt-3 space-y-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                        Napis u góry (opcjonalnie)
                      </label>
                      <input
                        value={selectedScene.bannerText ?? ''}
                        placeholder="np. 23:14 • BLOK"
                        onChange={(e) => updateScene(selectedScene.id, { bannerText: e.target.value || undefined })}
                        className="w-full rounded-lg border border-[#2d3446] bg-[#181c25] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-violet-300">
                        <MessageSquareText className="h-3 w-3" />
                        Notatka do współpracy
                      </label>
                      {selectedScene.collabNote?.trim() && (
                        <button
                          type="button"
                          onClick={() => updateScene(selectedScene.id, { collabNote: undefined })}
                          title="Zmiana jest zrobiona — usuń zamkniętą notatkę z chmury"
                          className="rounded-md border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300 transition hover:bg-emerald-500/20 cursor-pointer"
                        >
                          ✓ Zrobione — usuń
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={350}
                      value={selectedScene.collabNote ?? ''}
                      onChange={(e) =>
                        updateScene(selectedScene.id, {
                          collabNote: e.target.value || undefined,
                        })
                      }
                      placeholder="Krótka rzecz do poprawy w tej scenie…"
                      className="w-full rounded-lg border border-violet-500/30 bg-[#12151f] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                    />
                  </div>

                    </div>
                  </details>

                  </>}
                  {inspectorTab === 'voice' && <>
                  {/* MICROPHONE RECORDER CARD */}
                  <div className="space-y-2.5 rounded-xl border border-[#2d3446] bg-[#161a24] p-3">
                    <div className="flex items-center justify-between"><span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white"><Mic className="h-4 w-4 text-[#ff3d1f]" />Nagranie</span><button type="button" onClick={goNextUnrecorded} aria-label="Następna scena bez nagrania" title="Następna scena bez nagrania" className="grid h-9 w-9 place-items-center rounded-lg bg-[#222a39] text-[#ffe600]"><SkipForward className="h-4 w-4" /></button></div>
                    <details className="text-xs text-slate-400"><summary className="cursor-pointer">Opcje mikrofonu</summary><div className="mt-2 space-y-2">                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <Mic className="h-4 w-4 text-[#ff3d1f]" />
                        Mikrofon (auto lip-sync)
                      </span>
                      <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useCountdown}
                          onChange={(e) => setUseCountdown(e.target.checked)}
                          className="accent-[#ffe600]"
                        />
                        Odliczaj 3-2-1
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1.5 text-[10px]">
                      <label
                        className="flex items-center gap-1.5 font-semibold text-emerald-300 cursor-pointer"
                        title="Wyłącza tłumiące filtry rozmów Chrome (echoCancellation/noiseSuppression) i nagrywa surowe 48 kHz / 192 kbps z mikrofonu USB np. Fifine Q6. Wyłącz tylko jeśli nagrywasz na głośnikach bez słuchawek."
                      >
                        <input
                          type="checkbox"
                          checked={rawMicMode}
                          onChange={(e) => {
                            const v = e.target.checked;
                            setRawMicMode(v);
                            try { localStorage.setItem(RAW_MIC_STORAGE_KEY, v ? '1' : '0'); } catch {}
                          }}
                          className="accent-emerald-400"
                        />
                        Tryb Studio USB (48kHz / 192k)
                      </label>
                      <label
                        className="flex items-center gap-1 text-slate-300 cursor-pointer"
                        title="Po nagraniu automatycznie przycina pustą ciszę z początku i końca (cały surowy plik zostaje zachowany)."
                      >
                        <input
                          type="checkbox"
                          checked={autoTrimRec}
                          onChange={(e) => {
                            const v = e.target.checked;
                            setAutoTrimRec(v);
                            try { localStorage.setItem(AUTO_TRIM_REC_STORAGE_KEY, v ? '1' : '0'); } catch {}
                          }}
                          className="accent-[#00d8ff]"
                        />
                        Auto-trim ciszy
                      </label>
                    </div>

                    </div></details>

                    <div className="flex gap-2">
                      <button
                        onClick={handleToggleRecord}
                        className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
                          isRecording
                            ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                            : 'bg-[#ff3d1f] text-white hover:bg-[#ff5238]'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="h-3.5 w-3.5 fill-current" /> Zatrzymaj ({recSeconds.toFixed(1)}s)
                          </>
                        ) : countdown !== null ? (
                          <>Anuluj ({countdown}...)</>
                        ) : (
                          <>
                            <Mic className="h-4 w-4" />
                            {selectedScene.audioId ? 'Nagraj ponownie' : 'Nagraj mikrofonem'}
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => audioUploadRef.current?.click()}
                        className="flex items-center gap-1 rounded-xl border border-[#2d3446] bg-[#1f2533] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#2a3144] cursor-pointer"
                        title="Wgraj gotowy plik WAV/MP3"
                      >
                        <Upload className="h-3.5 w-3.5" /> Plik
                      </button>
                      <input ref={audioUploadRef} type="file" accept="audio/*" onChange={handleUploadAudio} className="hidden" />
                    </div>

                    {/* Live input dB bar while recording */}
                    {isRecording && (
                      <div className="space-y-1">
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0c0e13]">
                          <div
                            className={`h-full transition-all duration-75 ${
                              micLevel > 0.85 ? 'bg-red-500' : micLevel > 0.55 ? 'bg-[#ffe600]' : 'bg-emerald-400'
                            }`}
                            style={{ width: `${Math.max(4, micLevel * 100)}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Poziom mikrofonu — celuj w zielony/żółty, unikaj czerwonego przesteru.
                        </p>
                      </div>
                    )}

                    {micError && (
                      <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-[11px] text-red-200">
                        {micError}
                      </div>
                    )}

                    {/* Waveform & trim when recorded */}
                    {selectedScene.audioId && selectedScene.audioWaveform && (
                      <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-[#0e1218] p-2.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-emerald-400">
                            ✓ Nagrano ({(selectedScene.audioDurationSec ?? 0).toFixed(2)}s)
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handlePreviewProcessedVoice()}
                              disabled={testingVoice}
                              className="flex items-center gap-1 rounded bg-[#00d8ff] px-2 py-0.5 font-bold text-[#0e1014] cursor-pointer"
                            >
                              <Volume2 className="h-3 w-3" /> {testingVoice ? 'Gra...' : 'Odsłuchaj FX'}
                            </button>
                            <button
                              onClick={() => handleAutoTrimCurrentScene()}
                              className="flex items-center gap-0.5 rounded bg-[#1e2330] px-1.5 py-0.5 text-slate-200 hover:bg-[#2a3245] hover:text-[#ffe600] cursor-pointer"
                              title="Automatycznie przytnij pustą ciszę na początku i końcu tego nagrania"
                            >
                              <Scissors className="h-3 w-3" /> Cisza
                            </button>
                            <button
                              onClick={handleAutoLipSync}
                              disabled={lipSyncBusy}
                              className="flex items-center gap-0.5 rounded bg-[#1e2330] px-1.5 py-0.5 text-slate-200 hover:bg-[#2a3245] hover:text-[#00d8ff] cursor-pointer disabled:opacity-50"
                              title="Auto lip-sync (Ctrl+L): przelicz krzywą ruchu ust z nagrania"
                            >
                              <Scan className="h-3 w-3" /> Usta
                            </button>
                            <button
                              onClick={() => handleDownloadProcessedWav()}
                              className="rounded bg-[#1e2330] p-1 text-slate-300 hover:text-white cursor-pointer"
                              title="Pobierz przetworzony WAV"
                            >
                              <Download className="h-3 w-3" />
                            </button>
                            <button
                              onClick={handleDeleteAudio}
                              className="rounded bg-[#1e2330] p-1 text-red-400 hover:bg-red-500/20 cursor-pointer"
                              title="Usuń nagranie"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <div className="flex h-10 items-center gap-[2px]">
                          {selectedScene.audioWaveform.map((bar, i) => {
                            const total = Math.max(0.1, selectedScene.audioDurationSec ?? 1);
                            const barTime = ((i + 0.5) / selectedScene.audioWaveform!.length) * total;
                            const tStart = selectedScene.audioTrimStart ?? 0;
                            const tEnd =
                              selectedScene.audioTrimEnd && selectedScene.audioTrimEnd > tStart
                                ? selectedScene.audioTrimEnd
                                : total;
                            const isTrimmedOut = barTime < tStart || barTime > tEnd;
                            return (
                              <div
                                key={i}
                                className={`flex-1 rounded-full transition-colors ${
                                  isTrimmedOut ? 'bg-slate-600/35' : 'bg-[#00d8ff]'
                                }`}
                                style={{ height: `${Math.max(10, bar * 100)}%` }}
                              />
                            );
                          })}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                          <div>
                            <span>Przytnij start: {(selectedScene.audioTrimStart ?? 0).toFixed(2)}s</span>
                            <input
                              type="range"
                              min={0}
                              max={Math.max(0, (selectedScene.audioDurationSec ?? 1) - 0.3)}
                              step={0.05}
                              value={selectedScene.audioTrimStart ?? 0}
                              onChange={(e) => updateScene(selectedScene.id, { audioTrimStart: Number(e.target.value) })}
                              className="w-full"
                            />
                          </div>
                          <div>
                            <span>
                              Koniec: {selectedScene.audioTrimEnd ? `${selectedScene.audioTrimEnd.toFixed(2)}s` : 'całość'}
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={selectedScene.audioDurationSec ?? 1}
                              step={0.05}
                              value={selectedScene.audioTrimEnd ?? 0}
                              onChange={(e) => updateScene(selectedScene.id, { audioTrimEnd: Number(e.target.value) })}
                              className="w-full"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Timing controls */}
                    <details className="text-xs text-slate-400"><summary className="cursor-pointer">Czas i pauza</summary>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-slate-400 pt-0.5">
                      <div>
                        <span>
                          {selectedScene.audioId ? 'Czas demo (nieaktywny)' : `Czas kwestii: ${selectedScene.durationSec.toFixed(1)}s`}
                        </span>
                        <input
                          type="range"
                          disabled={Boolean(selectedScene.audioId)}
                          min={0.8}
                          max={12}
                          step={0.1}
                          value={selectedScene.durationSec}
                          onChange={(e) => updateScene(selectedScene.id, { durationSec: Number(e.target.value) })}
                          className="w-full disabled:opacity-35"
                        />
                      </div>
                      <div>
                        <span>Pauza po puencie: {selectedScene.pauseAfterSec.toFixed(2)}s</span>
                        <input
                          type="range"
                          min={0}
                          max={2.2}
                          step={0.05}
                          value={selectedScene.pauseAfterSec}
                          onChange={(e) => updateScene(selectedScene.id, { pauseAfterSec: Number(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                    </div>
                    </details>
                  </div>

                  {/* Simple voice processing: audition either option without changing the selection. */}
                  <div className="space-y-2 rounded-xl border border-white/[.07] bg-white/[.02] p-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-white"><Volume2 className="h-4 w-4 text-[#00d8ff]" /> Brzmienie głosu</div>
                    {!AVAILABLE_VOICE_PRESETS.some(id => id === selectedScene.voiceEffects.presetId) && <p className="text-[11px] text-amber-300">Ta scena ma wcześniej zapisany efekt. Wybierz nowe brzmienie, aby go zastąpić.</p>}
                    <div className="grid grid-cols-1 gap-2">
                      {AVAILABLE_VOICE_PRESETS.map(pid => (
                        <div key={pid} className={`flex items-center gap-2 rounded-xl border p-2 ${selectedScene.voiceEffects.presetId === pid ? 'border-[#ffe600]/70 bg-[#ffe600]/10' : 'border-white/10 bg-[#101319]'}`}>
                          <button type="button" onClick={() => { stopVoicePreview(); updateScene(selectedScene.id, { voiceEffects: cloneVoicePreset(pid) }); }} aria-pressed={selectedScene.voiceEffects.presetId === pid} className="min-w-0 flex-1 text-left"><span className="block text-xs font-bold text-white">{VOICE_PRESETS[pid].label}</span><span className="block text-[10px] text-slate-400">{VOICE_PRESETS[pid].desc}</span></button>
                          <button type="button" disabled={!selectedScene.audioId} onClick={() => previewPreset === pid && testingVoice ? stopVoicePreview() : handlePreviewProcessedVoice(pid)} aria-label={`${previewPreset === pid && testingVoice ? 'Zatrzymaj odsłuch' : 'Odsłuchaj'} ${VOICE_PRESETS[pid].label}`} className="shrink-0 rounded-lg bg-[#00d8ff]/15 px-2.5 py-2 text-[11px] font-bold text-[#7ceeff] hover:bg-[#00d8ff]/25 disabled:opacity-35">{previewPreset === pid && testingVoice ? '■ Stop' : '▶ Odsłuchaj'}</button>
                        </div>
                      ))}
                    </div>
                    {!selectedScene.audioId && <p className="text-[11px] text-slate-400">Nagraj lub wgraj głos w tej scenie, aby porównać oba brzmienia.</p>}

                    {/* MOJE BRZMIENIA (#12): zapisane efekty, jeden klik na kolejną scenę. */}
                    <div className="rounded-xl border border-white/10 bg-[#101319] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">Moje brzmienia</span>
                        <span className="font-mono text-[10px] text-slate-600">{voiceBank.length}/24</span>
                      </div>
                      <div className="mt-2 flex gap-1.5">
                        <input
                          value={voicePresetName}
                          onChange={(e) => setVoicePresetName(e.target.value)}
                          placeholder="nazwa np. menel nosowy"
                          aria-label="Nazwa własnego brzmienia"
                          className="min-w-0 flex-1 rounded-lg border border-[#30394e] bg-[#0c1018] px-2 py-1.5 text-[11px] font-semibold text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const preset = captureVoicePreset(selectedScene.voiceEffects, voicePresetName);
                            const next = addVoicePreset(voiceBank, preset);
                            setVoiceBank(next);
                            persistVoicePresets(next);
                            setVoicePresetName('');
                            showUndoToast(`💾 Zapisano brzmienie „${preset.name}”`);
                          }}
                          className="shrink-0 rounded-lg bg-[#00d8ff]/20 px-2.5 py-1.5 text-[11px] font-extrabold text-[#7ceeff] hover:bg-[#00d8ff]/30"
                        >
                          Zapisz
                        </button>
                      </div>
                      {voiceBank.length === 0 ? (
                        <p className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
                          Ustaw suwaki niżej albo wybierz gotowiec, wpisz nazwę i zapisz — brzmienie wróci jednym klikiem.
                        </p>
                      ) : (
                        <div className="mt-2 space-y-1.5">
                          {voiceBank.map((preset) => (
                            <div key={preset.id} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0d1119] px-2 py-1.5">
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[11px] font-bold text-slate-100">{preset.name}</p>
                                <p className="truncate font-mono text-[9.5px] text-slate-500">
                                  {preset.effects.pitchSemitones > 0 ? '+' : ''}{preset.effects.pitchSemitones}st · x{preset.effects.speed} · gain {preset.effects.gain}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  stopVoicePreview();
                                  updateScene(selectedScene.id, { voiceEffects: applyVoicePreset(preset) });
                                  showUndoToast(`🎚️ Brzmienie „${preset.name}” nałożone`);
                                }}
                                className="shrink-0 rounded-lg bg-[#ffe600] px-2 py-1 text-[10px] font-black text-[#101319] hover:bg-[#fff06b]"
                              >
                                Użyj
                              </button>
                              <button
                                type="button"
                                title={`Nałóż na wszystkie sceny postaci ${characters.find((c) => c.id === selectedScene.speakerId)?.name ?? selectedScene.speakerId}`}
                                onClick={() => {
                                  const targets = scenesWithSpeaker(episode.scenes, selectedScene.speakerId).filter((sc) => !isSceneLocked(sc));
                                  if (targets.length === 0) {
                                    showUndoToast('🔒 Brak odblokowanych scen tej postaci');
                                    return;
                                  }
                                  const effects = applyVoicePreset(preset);
                                  pushUndoSnapshot();
                                  onUpdateEpisode({
                                    ...episode,
                                    updatedAt: Date.now(),
                                    scenes: episode.scenes.map((sc) =>
                                      targets.some((t) => t.id === sc.id) ? { ...sc, voiceEffects: { ...effects } } : sc
                                    ),
                                  });
                                  audioMixCacheRef.current = null;
                                  clearVoiceProcessingCache();
                                  showUndoToast(`🎚️ „${preset.name}” na ${targets.length} scenach`);
                                }}
                                className="shrink-0 rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-[#2c3345]"
                              >
                                Wszystkie
                              </button>
                              <button
                                type="button"
                                title="Usuń brzmienie"
                                onClick={() => {
                                  const next = removeVoicePreset(voiceBank, preset.id);
                                  setVoiceBank(next);
                                  persistVoicePresets(next);
                                }}
                                className="shrink-0 rounded-lg p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {selectedScene.audioId && <button type="button" disabled={batchTrimming} onClick={handleAutoTrimAllScenes} className="text-[11px] text-slate-400 hover:text-white disabled:opacity-50"><Scissors className="mr-1 inline h-3 w-3" />{batchTrimming ? 'Przycinam...' : 'Przytnij ciszę w całym odcinku'}</button>}
                  </div>
                  </>}
                </>
              )}

              {inspectorTab === 'motion' && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-[#ffe600]/20 bg-[#ffe600]/5 p-3">
                    <div className="text-sm font-bold text-white">Ujęcie jednym kliknięciem</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">Wybierz nastrój. Zestaw ustawi pozę, emocję i ruch kamery w tej scenie. Zmiany możesz cofnąć.</p>
                  </div>
                  <div className="rounded-xl border border-[#30394d] bg-[#1a202c] p-3 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-white"><Play className="h-4 w-4 text-[#ffe600]" /> Wejście i wyjście postaci</div>
                    <p className="text-xs text-slate-400">Ruch dotyczy głównej postaci. Odtwórz scenę, aby zobaczyć animację.</p>
                    <div className="grid grid-cols-2 gap-2">
                      {(['enter', 'exit'] as const).map((key) => (
                        <label key={key} className="text-xs font-bold text-slate-300">{key === 'enter' ? 'Wejście' : 'Wyjście'}
                          <select value={selectedScene.motion?.[key] ?? 'none'} onChange={(e) => updateScene(selectedScene.id, { motion: { enter: selectedScene.motion?.enter ?? 'none', exit: selectedScene.motion?.exit ?? 'none', [key]: e.target.value as 'none' | 'left' | 'right' | 'pop' } })} className="mt-1 w-full rounded-lg border border-[#35405a] bg-[#101319] p-2 text-xs text-white">
                            <option value="none">Bez ruchu</option><option value="left">Z lewej / w lewo</option><option value="right">Z prawej / w prawo</option><option value="pop">Pojawienie / zniknięcie</option>
                          </select>
                        </label>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-500">Wyjście następuje na końcu sceny, także po pauzie.</p>
                  </div>
                  {selectedScene.speakerId === 'narrator' && <p className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200">To plansza narratora — poza i emocja będą widoczne po wybraniu postaci w panelu Głos.</p>}
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { icon: '💬', title: 'Rozmowa', hint: 'Spokojne ujęcie', patch: { emotion: 'chill', armPose: 'wave', camera: 'static', overlay: 'none' } },
                      { icon: '👋', title: 'Do widza', hint: 'Poza powitania i zbliżenie', patch: { emotion: 'smile', armPose: 'wave', camera: 'slow-zoom', overlay: 'none' } },
                      { icon: '😲', title: 'Zaskoczenie', hint: 'Szok i szybkie zbliżenie', patch: { emotion: 'shock', armPose: 'both-up', camera: 'punch-zoom', overlay: 'speed-lines' } },
                      { icon: '😂', title: 'Śmiech', hint: 'Radosna reakcja', patch: { emotion: 'laugh', armPose: 'both-up', camera: 'micro-shake', overlay: 'none' } },
                      { icon: '🤷', title: 'Niezręcznie', hint: 'Wzruszenie ramion', patch: { emotion: 'awkward', armPose: 'shrug', camera: 'slow-zoom', overlay: 'none' } },
                      { icon: '😱', title: 'Panika', hint: 'Drżenie i linie akcji', patch: { emotion: 'panic', armPose: 'both-up', camera: 'shake', overlay: 'speed-lines' } },
                    ] as { icon: string; title: string; hint: string; patch: Partial<Scene> }[]).map((preset) => (
                      <button type="button" key={preset.title} onClick={() => updateScene(selectedScene.id, preset.patch)} className="rounded-xl border border-[#30394d] bg-[#1a202c] p-3 text-left transition hover:border-[#ffe600]/60 hover:bg-[#232a39] focus-visible:outline-2 focus-visible:outline-[#ffe600]">
                        <span className="text-2xl" aria-hidden="true">{preset.icon}</span>
                        <span className="mt-2 block text-xs font-bold text-white">{preset.title}</span>
                        <span className="mt-1 block text-[11px] leading-snug text-slate-400">{preset.hint}</span>
                      </button>
                    ))}
                  </div>
                  <div className="text-xs text-slate-400">Naciśnij „Ta scena” pod podglądem, aby zobaczyć efekt w ruchu. Szczegóły zmienisz w panelach Postacie i Kamera.</div>
                </div>
              )}

              {/* TAB 2: CHARACTERS & BACKGROUND */}
              {inspectorTab === 'scene' && (
                <>
                  {/* AUTO-REFRAMING 9:16 (#25): przestawienie kadru bez ręcznego klikania. */}
                  <div className="space-y-1.5 rounded-xl border border-[#00d8ff]/25 bg-[#00d8ff]/5 p-2.5">
                    <div className="flex items-center gap-2 text-[11px] font-extrabold text-[#7ceeff]">
                      <Smartphone className="h-3.5 w-3.5" /> Kadr pod pion 9:16
                    </div>
                    <p className="text-[10.5px] leading-relaxed text-slate-400">
                      {describeReframePlan({ plans: [planSceneReframe(selectedScene)], atRisk: [] })}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const plan = planSceneReframe(selectedScene);
                          updateScene(selectedScene.id, plan.patch);
                          showUndoToast(`📱 Kadr sceny dopasowany${plan.notes.length ? ` (${plan.notes.length} zmian)` : ''}`);
                        }}
                        className="rounded-lg bg-[#00d8ff] px-2 py-1 text-[10px] font-black text-[#101319] hover:bg-[#5ce7ff]"
                      >
                        Ta scena
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const plan = planEpisodeReframe(episode);
                          const next = applyReframePlan(episode, plan);
                          pushUndoSnapshot();
                          onUpdateEpisode({ ...next, published: episode.published });
                          showUndoToast(`📱 ${describeReframePlan(plan)}`);
                        }}
                        className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-[#2c3345]"
                      >
                        Cały odcinek
                      </button>
                    </div>
                  </div>

                  {selectedScene.speakerId !== 'narrator' && (!focusedElement || focusedElement === 'speaker') && (
                    <>
                      <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#ffe600]">
                          Mina mówiącego
                        </span>
                        <div className="grid grid-cols-3 gap-1">
                          {EMOTIONS.map((em) => (
                            <button
                              key={em.id}
                              onClick={() => updateScene(selectedScene.id, { emotion: em.id })}
                              className={`rounded-lg px-2 py-1.5 text-left text-[10px] font-semibold transition cursor-pointer ${
                                selectedScene.emotion === em.id
                                  ? 'bg-[#ffe600] text-[#0e1014] font-extrabold'
                                  : 'bg-[#101319] text-slate-300 hover:bg-[#222838]'
                              }`}
                            >
                              <div className="truncate">{em.label.split(' ')[0]}</div>
                              <div className="font-mono text-[9px] opacity-75">{em.badge}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#00d8ff]">
                          Pozycja i ręce
                        </span>
                        {!selectedScene.speakerPosition && (
                          <button
                            type="button"
                            onClick={() => updateScene(selectedScene.id, { speakerPosition: { x: 0.5, y: 0.86 } })}
                            className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-[10px] font-semibold text-[#ffe600] hover:border-[#ffe600] cursor-pointer"
                          >
                            Ustaw pozycję mówiącego ręcznie (suwaki X/Y)
                          </button>
                        )}
                        <label className="flex items-center gap-1.5 cursor-pointer text-[10px] text-slate-300">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedScene.speakerBehindExtras)}
                            onChange={(e) => updateScene(selectedScene.id, { speakerBehindExtras: e.target.checked })}
                            className="accent-[#ffe600]"
                          />
                          Mówiący z tyłu (obsada zasłania go z przodu)
                        </label>
                        {/* Okno obecności mówiącego. */}
                        <div className="rounded-lg bg-[#101319] p-2">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>Na scenie: {((selectedScene.speakerEnterAt ?? 0) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s – {((selectedScene.speakerExitAt ?? 1) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s</span>
                            {(selectedScene.speakerEnterAt !== undefined || selectedScene.speakerExitAt !== undefined) && (
                              <button type="button" onClick={() => updateScene(selectedScene.id, { speakerEnterAt: undefined, speakerExitAt: undefined })} className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer">Cała scena</button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="text-[9.5px] text-slate-400">Wchodzi
                              <input type="range" min="0" max="1" step="0.01" value={selectedScene.speakerEnterAt ?? 0} onChange={(e) => { const v = Number(e.target.value); updateScene(selectedScene.id, { speakerEnterAt: v, speakerExitAt: selectedScene.speakerExitAt === undefined ? undefined : Math.max(v + 0.01, selectedScene.speakerExitAt) }); }} className="w-full" />
                            </label>
                            <label className="text-[9.5px] text-slate-400">Znika
                              <input type="range" min="0" max="1" step="0.01" value={selectedScene.speakerExitAt ?? 1} onChange={(e) => { const v = Number(e.target.value); updateScene(selectedScene.id, { speakerExitAt: v, speakerEnterAt: selectedScene.speakerEnterAt === undefined ? undefined : Math.min(selectedScene.speakerEnterAt, v - 0.01) }); }} className="w-full" />
                            </label>
                          </div>
                        </div>
                        {/* Trasa mówiącego: własne klucze w czasie sceny. */}
                        <div className="rounded-lg bg-[#101319] p-2">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>Trasa mówiącego: {selectedScene.speakerKeys?.length ?? 0}</span>
                            <div className="flex items-center gap-1">
                              <button type="button" onClick={addSpeakerKey} className="rounded bg-[#232838] px-1.5 py-0.5 text-[9.5px] font-bold text-[#ffe600] hover:bg-[#31384e] cursor-pointer">+ Klucz tutaj</button>
                              {(selectedScene.speakerKeys?.length ?? 0) > 0 && (
                                <button type="button" onClick={() => updateScene(selectedScene.id, { speakerKeys: undefined })} className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer">Wyczyść</button>
                              )}
                            </div>
                          </div>
                          {(selectedScene.speakerKeys?.length ?? 0) > 0 && (
                            <div className="mt-1 space-y-1">
                              {selectedScene.speakerKeys!.map((k, ki) => (
                                <div key={ki} className="flex items-center gap-1 rounded bg-[#181c25] p-1 text-[9.5px] text-slate-300">
                                  <span className="rounded bg-[#0f1218] px-1 py-0.5 font-mono text-[9px] text-[#00d8ff]">{(k.t * Math.max(0.4, estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s</span>
                                  <input type="range" min="0" max="1" step="0.01" value={k.t} onChange={(e) => updateSpeakerKey(ki, { t: Number(e.target.value) })} className="w-14" title="Kiedy" />
                                  <input type="range" min="0" max="1" step="0.01" value={k.x} onChange={(e) => updateSpeakerKey(ki, { x: Number(e.target.value) })} className="flex-1" title={`X: ${k.x.toFixed(2)}`} />
                                  <input type="range" min="0.35" max="1" step="0.01" value={k.y} onChange={(e) => updateSpeakerKey(ki, { y: Number(e.target.value) })} className="flex-1" title={`Y: ${k.y.toFixed(2)}`} />
                                  <button type="button" onClick={() => updateScene(selectedScene.id, { speakerKeys: selectedScene.speakerKeys!.filter((_, i) => i !== ki) })} className="rounded px-1 text-slate-400 hover:text-red-400 cursor-pointer" title="Usuń klucz">×</button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        {selectedScene.speakerPosition && <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#101319] p-2">
                          {(['x', 'y'] as const).map((axis) => <label key={axis} className="text-[10px] text-slate-300">{axis === 'x' ? 'Pozycja pozioma' : 'Pozycja pionowa'}
                            <input type="range" min={0} max={1} step={0.01} value={selectedScene.speakerPosition![axis]} onChange={(e) => updateScene(selectedScene.id, { speakerPosition: { ...selectedScene.speakerPosition!, [axis]: Number(e.target.value) } })} className="mt-1 w-full" />
                          </label>)}
                          <button type="button" onClick={() => updateScene(selectedScene.id, { speakerPosition: undefined })} className="col-span-2 text-left text-[10px] text-[#ffe600]">Przywróć pozycję kadru</button>
                        </div>}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="mb-1 block text-[10px] text-slate-400">Kadr</span>
                            <select
                              value={selectedScene.speakerSlot}
                              onChange={(e) => updateScene(selectedScene.id, { speakerSlot: e.target.value as StageSlot, speakerPosition: undefined })}
                              className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                            >
                              {SLOT_OPTIONS.map((s) => (
                                <option key={s.id} value={s.id}>{s.label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <span className="mb-1 block text-[10px] text-slate-400">Poza rąk</span>
                            <select
                              value={selectedScene.armPose}
                              onChange={(e) => updateScene(selectedScene.id, { armPose: e.target.value as ArmPose })}
                              className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                            >
                              {ARM_POSES.map((p) => (
                                <option key={p.id} value={p.id}>{p.label}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-[10px] text-slate-300 pt-1">
                          <div className="flex-1">
                            <span>Skala: {selectedScene.speakerScale.toFixed(2)}×</span>
                            <input
                              type="range"
                              min={0.6}
                              max={1.6}
                              step={0.05}
                              value={selectedScene.speakerScale}
                              onChange={(e) => updateScene(selectedScene.id, { speakerScale: Number(e.target.value) })}
                              className="w-full"
                            />
                          </div>
                          <label className="flex items-center gap-1.5 cursor-pointer pt-2">
                            <input
                              type="checkbox"
                              checked={selectedScene.speakerFlipX}
                              onChange={(e) => updateScene(selectedScene.id, { speakerFlipX: e.target.checked })}
                              className="accent-[#ffe600]"
                            />
                            Odbij lustro
                          </label>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Warianty A/B sceny (#4) — dwie wersje tej samej kwestii. */}
                  {selectedScene && (
                    <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Warianty A/B</span>
                        <span className="text-[9.5px] text-slate-500">{(variants[selectedScene.id] ?? []).length}/4</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          value={variantName}
                          onChange={(event) => setVariantName(event.target.value.slice(0, 40))}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') saveVariant();
                          }}
                          placeholder="nazwa, np. wersja troll"
                          className="min-w-0 flex-1 rounded border border-[#333b4d] bg-[#181c25] px-1.5 py-1 text-[10px] text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={saveVariant}
                          className="rounded bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#ffe600] hover:bg-[#31384e]"
                        >
                          Zapisz stan
                        </button>
                      </div>
                      {(variants[selectedScene.id] ?? []).length === 0 ? (
                        <p className="text-[10px] leading-snug text-slate-500">
                          Zmień minę / kamerę / tekst, zapisz jako wariant i przełączaj się między wersjami, zanim wybierzesz lepszą.
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {(variants[selectedScene.id] ?? []).map((variant) => {
                            const active = variantMatches(selectedScene, variant);
                            const diff = variantChanges(selectedScene, variant);
                            return (
                              <div
                                key={variant.id}
                                className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 ${
                                  active ? 'border-[#00d8ff]/50 bg-[#00d8ff]/10' : 'border-[#2a3040] bg-[#101319]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isSceneLocked(selectedScene)) {
                                      showUndoToast('Scena jest zablokowana — odblokuj ją, żeby zmieniać warianty.');
                                      return;
                                    }
                                    updateScene(selectedScene.id, applyVariant(selectedScene, variant));
                                    showUndoToast(`🎬 Wariant „${variant.label}” w scenie ${selectedSceneIndex + 1}`);
                                  }}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <span className="block truncate text-[10.5px] font-bold text-white">
                                    {active ? '● ' : '○ '}{variant.label}
                                  </span>
                                  <span className="block truncate text-[9.5px] text-slate-500">
                                    {diff.length > 0 ? `zmieni: ${diff.join(', ')}` : 'taki jak teraz'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = { ...variants, [selectedScene.id]: removeVariant(variants[selectedScene.id] ?? [], variant.id) };
                                    setVariants(next);
                                    persistVariants(next);
                                  }}
                                  title="Usuń wariant"
                                  className="rounded p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Extra listeners */}
                  {focusedElement !== 'speaker' && <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        Postacie w scenie ({selectedScene.extras.length}/8)
                      </span>
                      {!focusedElement && selectedScene.extras.length < 8 && (
                        <button
                          onClick={() => {
                            const fallback = characters.find((c) => c.id !== selectedScene.speakerId) ?? characters[0];
                            updateScene(selectedScene.id, {
                              extras: [
                                ...selectedScene.extras,
                                {
                                  characterId: fallback.id,
                                  slot: selectedScene.speakerSlot === 'right' ? 'left' : 'right',
                                  emotion: 'deadpan',
                                  armPose: 'rest',
                                  flipX: selectedScene.speakerSlot !== 'right',
                                  scale: 0.96,
                                },
                              ],
                            });
                          }}
                          className="flex items-center gap-1 rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#ffe600] hover:bg-[#31384e] cursor-pointer"
                        >
                          <UserPlus className="h-3 w-3" /> Dodaj postać
                        </button>
                      )}
                    </div>
                    {/* Grupy postaci (#8) — zapisany skład, wstawiany jednym klikiem. */}
                    {!focusedElement && (
                      <div className="rounded-lg border border-[#2a3040] bg-[#101319] p-2">
                        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <Users className="h-3 w-3" /> Grupy postaci
                          <span className="ml-auto text-[9px] font-normal normal-case text-slate-600">{castGroups.length}/10</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            value={castGroupName}
                            onChange={(event) => setCastGroupName(event.target.value.slice(0, 40))}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') saveCastGroup();
                            }}
                            placeholder="nazwa, np. ławka z menelami"
                            className="min-w-0 flex-1 rounded border border-[#333b4d] bg-[#181c25] px-1.5 py-1 text-[10px] text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={saveCastGroup}
                            title="Zapisz obecny skład sceny jako grupę"
                            className="rounded bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#ffe600] hover:bg-[#31384e]"
                          >
                            Zapisz
                          </button>
                        </div>
                        {castGroups.length > 0 && (
                          <div className="mt-1.5 space-y-1">
                            {castGroups.map((group) => {
                              const active = selectedScene ? groupMatchesScene(group, selectedScene) : false;
                              return (
                                <div
                                  key={group.id}
                                  className={`flex items-center gap-1 rounded border px-1.5 py-1 ${
                                    active ? 'border-[#00d8ff]/50 bg-[#00d8ff]/10' : 'border-[#2a3040] bg-[#0d1118]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => applyGroupToScene(group)}
                                    className="min-w-0 flex-1 text-left"
                                    title={`Wstaw „${group.name}” do tej sceny`}
                                  >
                                    <span className="block truncate text-[10.5px] font-bold text-white">{active ? '● ' : '○ '}{group.name}</span>
                                    <span className="block truncate text-[9px] text-slate-500">
                                      {describeCastGroup(
                                        group,
                                        Object.fromEntries(characters.map((c) => [c.id, c.name])),
                                      )}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = removeCastGroup(castGroups, group.id);
                                      setCastGroups(next);
                                      persistCastGroups(next);
                                    }}
                                    title="Usuń grupę"
                                    className="rounded p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {!focusedElement && (
                      <div className="rounded-lg border border-[#2a3040] bg-[#101319] p-2">
                        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <BookmarkPlus className="h-3 w-3" /> Moje presety
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            value={presetNameDraft}
                            onChange={(e) => setPresetNameDraft(e.target.value.slice(0, MAX_STAGING_NAME))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveCurrentStagingAsPreset();
                            }}
                            placeholder={`Nazwa, np. „ławka z menelami”`}
                            className="min-w-0 flex-1 rounded border border-[#333b4d] bg-[#181c25] px-1.5 py-1 text-[10px] text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={saveCurrentStagingAsPreset}
                            title="Zapisz obecne ustawienie obsady jako preset"
                            className="rounded bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#ffe600] hover:bg-[#31384e] cursor-pointer"
                          >
                            Zapisz
                          </button>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <button type="button" onClick={copyStagingToClipboard} className="rounded border border-[#333b4d] bg-[#1b2029] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer">Kopiuj</button>
                          <button type="button" onClick={pasteStagingClipboard} disabled={!hasStagingClipboard} className={`rounded border px-1.5 py-0.5 text-[9.5px] font-semibold cursor-pointer ${hasStagingClipboard ? 'border-[#333b4d] bg-[#1b2029] text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600]' : 'border-[#2a3040] bg-[#151922] text-slate-600 cursor-not-allowed'}`}>Wklej</button>
                          <button type="button" onClick={copyStagingFromPreviousScene} title="Nałóż ustawienie z poprzedniej sceny" className="rounded border border-[#333b4d] bg-[#1b2029] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer">Z poprzedniej sceny</button>
                        </div>
                        {stagingPresets.length === 0 ? (
                          <p className="mt-1 text-[9.5px] leading-tight text-slate-500">Ustaw obsadę raz i zapisz — potem jedno kliknięcie w każdej scenie.</p>
                        ) : (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {stagingPresets.map((p) => (
                              <span key={p.id} className="flex items-center overflow-hidden rounded-lg border border-[#333b4d] bg-[#1b2029]">
                                <button
                                  type="button"
                                  onClick={() => loadPresetIntoScene(p)}
                                  title={`Nałóż preset na tę scenę (${p.cast.length} postaci)`}
                                  className="px-2 py-1 text-[10px] font-semibold text-slate-200 hover:text-[#ffe600] cursor-pointer"
                                >
                                  {p.name}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteStagingPreset(p.id)}
                                  title="Usuń preset"
                                  className="px-1 py-1 text-[10px] text-slate-500 hover:text-red-400 cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {!focusedElement && (
                      <div className="rounded-lg border border-[#2a3040] bg-[#101319] p-2">
                        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <LayoutTemplate className="h-3 w-3" /> Szablony ustawienia
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {SCENE_TEMPLATES.map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              title={tpl.hint}
                              onClick={() => {
                                if (selectedScene.extras.length === 0) {
                                  showUndoToast('Ten szablon potrzebuje obsady — dodaj postać i kliknij ponownie.');
                                  return;
                                }
                                updateScene(selectedScene.id, applySceneTemplate(tpl, selectedScene));
                                showUndoToast(`🎬 Szablon „${tpl.label}” ustawiony`);
                              }}
                              className="rounded-lg border border-[#333b4d] bg-[#1b2029] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer"
                            >
                              {tpl.emoji} {tpl.label}
                            </button>
                          ))}
                        </div>
                        <p className="mt-1 text-[9.5px] leading-tight text-slate-500">Ustawia tylko miejsca i ruch — postacie, emocje i głos zostają.</p>
                      </div>
                    )}
                    {selectedScene.extras.map((ex, i) => (!focusedElement || focusedElement === `extra-${i}`) && (
                      <div key={i} className="space-y-1.5 rounded-lg border border-[#2a3040] bg-[#101319] p-2">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={ex.characterId}
                            onChange={(e) => {
                              const next = [...selectedScene.extras];
                              next[i] = { ...ex, characterId: e.target.value };
                              updateScene(selectedScene.id, { extras: next });
                            }}
                            className="flex-1 rounded bg-[#181c25] px-1.5 py-1 text-[11px] text-white"
                          >
                            {characters.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                          <select
                            value={ex.emotion}
                            onChange={(e) => {
                              const next = [...selectedScene.extras];
                              next[i] = { ...ex, emotion: e.target.value as Emotion };
                              updateScene(selectedScene.id, { extras: next });
                            }}
                            className="rounded bg-[#181c25] px-1.5 py-1 text-[11px] text-white"
                          >
                            {EMOTIONS.map((em) => (
                              <option key={em.id} value={em.id}>{em.label.split(' ')[0]}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => {
                              updateScene(selectedScene.id, { extras: selectedScene.extras.filter((_, idx) => idx !== i) });
                              setFocusedElement(null);
                            }}
                            className="p-1 text-red-400 hover:bg-red-500/15 rounded cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <label className="block text-[10px] text-slate-400">Poza rąk
                          <select value={ex.armPose} onChange={e => { const next = [...selectedScene.extras]; next[i] = { ...ex, armPose: e.target.value as ArmPose }; updateScene(selectedScene.id, { extras: next }); }} className="mt-1 w-full rounded bg-[#181c25] p-1.5 text-xs text-white">{ARM_POSES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
                        </label>
                        <label className="block text-[10px] text-slate-400">Skala: {ex.scale.toFixed(2)}×<input type="range" min="0.6" max="1.8" step="0.05" value={ex.scale} onChange={e => { const next = [...selectedScene.extras]; next[i] = { ...ex, scale: Number(e.target.value) }; updateScene(selectedScene.id, { extras: next }); }} className="w-full" /></label>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                          <select
                            value={ex.slot}
                            onChange={(e) => {
                              const next = [...selectedScene.extras];
                              next[i] = { ...ex, slot: e.target.value as StageSlot };
                              updateScene(selectedScene.id, { extras: next });
                            }}
                            className="rounded bg-[#181c25] px-1.5 py-0.5 text-[10px] text-white"
                          >
                            {SLOT_OPTIONS.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={ex.flipX}
                              onChange={(e) => {
                                const next = [...selectedScene.extras];
                                next[i] = { ...ex, flipX: e.target.checked };
                                updateScene(selectedScene.id, { extras: next });
                              }}
                              className="accent-[#ffe600]"
                            />
                            Lustro
                          </label>
                        </div>
                        {/* Swobodne układanie: X/Y ustawiają stopy postaci w kadrze
                            (0..1). Bez wpisanych wartości decyduje slot. */}
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="text-[10px] text-slate-400">Pozycja X: {ex.x === undefined ? 'auto' : ex.x.toFixed(2)}
                            <input type="range" min="0" max="1" step="0.01" value={ex.x ?? 0.5} onChange={e => { const next = [...selectedScene.extras]; next[i] = { ...ex, x: Number(e.target.value) }; updateScene(selectedScene.id, { extras: next }); }} className="w-full" />
                          </label>
                          <label className="text-[10px] text-slate-400">Stopy Y: {ex.y === undefined ? 'auto' : ex.y.toFixed(2)}
                            <input type="range" min="0.35" max="1" step="0.01" value={ex.y ?? 0.8} onChange={e => { const next = [...selectedScene.extras]; next[i] = { ...ex, y: Number(e.target.value) }; updateScene(selectedScene.id, { extras: next }); }} className="w-full" />
                          </label>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="flex-1 text-[10px] text-slate-400">Obrót: {(ex.rotation ?? 0).toFixed(0)}°
                            <input type="range" min="-30" max="30" step="1" value={ex.rotation ?? 0} onChange={e => { const next = [...selectedScene.extras]; next[i] = { ...ex, rotation: Number(e.target.value) }; updateScene(selectedScene.id, { extras: next }); }} className="w-full" />
                          </label>
                          {(ex.x !== undefined || ex.y !== undefined || ex.rotation) && (
                            <button type="button" onClick={() => { const next = [...selectedScene.extras]; next[i] = { ...ex, x: undefined, y: undefined, rotation: undefined }; updateScene(selectedScene.id, { extras: next }); }} className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer">Do slotu</button>
                          )}
                        </div>
                        <label className="block text-[10px] text-slate-400">Ruch
                          <select value={ex.motion ?? 'none'} onChange={e => { const next = [...selectedScene.extras]; next[i] = { ...ex, motion: e.target.value as Scene['extras'][number]['motion'] }; updateScene(selectedScene.id, { extras: next }); }} className="mt-1 w-full rounded bg-[#181c25] p-1.5 text-xs text-white">
                            {CAST_MOTIONS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                          </select>
                        </label>
                        {/* Warstwa: kto zasłania kogo, gdy postacie na siebie zachodzą. */}
                        <div className="flex items-center gap-1 text-[10px] text-slate-400">
                          <span className="mr-auto">Warstwa</span>
                          <button type="button" title="Cofnij za inne postacie" onClick={() => moveCastLayer(i, -1)} className="flex items-center gap-0.5 rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer"><ArrowDown className="h-3 w-3" /> W tył</button>
                          <button type="button" title="Wysuń przed inne postacie" onClick={() => moveCastLayer(i, 1)} className="flex items-center gap-0.5 rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer"><ArrowUp className="h-3 w-3" /> W przód</button>
                        </div>
                        {/* Okno obecności: kiedy postać wchodzi, a kiedy schodzi. */}
                        <div className="rounded-lg bg-[#12151c] p-1.5">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>
                              Na scenie: {((ex.enterAt ?? 0) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s – {((ex.exitAt ?? 1) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s
                            </span>
                            {(ex.enterAt !== undefined || ex.exitAt !== undefined) && (
                              <button type="button" onClick={() => { const next = [...selectedScene.extras]; next[i] = { ...ex, enterAt: undefined, exitAt: undefined }; updateScene(selectedScene.id, { extras: next }); }} className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer">Cała scena</button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="text-[9.5px] text-slate-400">Wchodzi
                              <input type="range" min="0" max="1" step="0.01" value={ex.enterAt ?? 0} onChange={(e) => { const v = Number(e.target.value); const next = [...selectedScene.extras]; next[i] = { ...ex, enterAt: v, exitAt: ex.exitAt === undefined ? undefined : Math.max(v + 0.01, ex.exitAt) }; updateScene(selectedScene.id, { extras: next }); }} className="w-full" />
                            </label>
                            <label className="text-[9.5px] text-slate-400">Znika
                              <input type="range" min="0" max="1" step="0.01" value={ex.exitAt ?? 1} onChange={(e) => { const v = Number(e.target.value); const next = [...selectedScene.extras]; next[i] = { ...ex, exitAt: v, enterAt: ex.enterAt === undefined ? undefined : Math.min(ex.enterAt, v - 0.01) }; updateScene(selectedScene.id, { extras: next }); }} className="w-full" />
                            </label>
                          </div>
                        </div>
                        {/* Klucze: własna trasa postaci w czasie sceny. */}
                        <div className="rounded-lg bg-[#12151c] p-1.5">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>Trasa: {ex.keys?.length ?? 0} {(ex.keys?.length ?? 0) === 1 ? 'klucz' : 'kluczy'}</span>
                            <div className="flex items-center gap-1">
                              <button type="button" onClick={() => addCastKey(i)} className="rounded bg-[#232838] px-1.5 py-0.5 text-[9.5px] font-bold text-[#ffe600] hover:bg-[#31384e] cursor-pointer">+ Klucz tutaj</button>
                              {(ex.keys?.length ?? 0) > 0 && (
                                <button type="button" onClick={() => { const next = [...selectedScene.extras]; next[i] = { ...ex, keys: undefined }; updateScene(selectedScene.id, { extras: next }); }} className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer">Wyczyść</button>
                              )}
                            </div>
                          </div>
                          {(ex.keys?.length ?? 0) > 0 && (
                            <div className="mt-1 space-y-1">
                              {ex.keys!.map((k, ki) => (
                                <div key={ki} className="rounded bg-[#181c25] p-1">
                                  <div className="flex items-center gap-1 text-[9.5px] text-slate-300">
                                    <span className="rounded bg-[#0f1218] px-1 py-0.5 font-mono text-[9px] text-[#00d8ff]">{(k.t * Math.max(0.4, estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s</span>
                                    <input type="range" min="0" max="1" step="0.01" value={k.t} onChange={(e) => updateCastKey(i, ki, { t: Number(e.target.value) })} className="w-14" title="Kiedy klucz się dzieje (oś sceny)" />
                                    <input type="range" min="0" max="1" step="0.01" value={k.x} onChange={(e) => updateCastKey(i, ki, { x: Number(e.target.value) })} className="flex-1" title={`X: ${k.x.toFixed(2)}`} />
                                    <input type="range" min="0.35" max="1" step="0.01" value={k.y} onChange={(e) => updateCastKey(i, ki, { y: Number(e.target.value) })} className="flex-1" title={`Y: ${k.y.toFixed(2)}`} />
                                    <button type="button" onClick={() => removeCastKey(i, ki)} className="rounded px-1 text-slate-400 hover:text-red-400 cursor-pointer" title="Usuń klucz">×</button>
                                  </div>
                                </div>
                              ))}
                              <p className="text-[9px] leading-tight text-slate-500">Suwak czasu → zmień X/Y, aby dopisać kolejny punkt trasy.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>}
                  {focusedElement === 'speaker' && <button type="button" onClick={() => setInspectorTab('motion')} className="w-full rounded-lg bg-[#ffe600]/10 p-2 text-xs font-bold text-[#ffe600]">Animacja postaci →</button>}
                </>
              )}

              {inspectorTab === 'background' && (
                <>
                  {/* Background picker */}
                  <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        Tło sceny
                      </span>
                      <button
                        onClick={() => bgUploadRef.current?.click()}
                        className="flex items-center gap-1 rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#31384e] cursor-pointer"
                      >
                        <ImagePlus className="h-3 w-3 text-[#ffe600]" /> Własne tło
                      </button>
                      <input ref={bgUploadRef} type="file" accept="image/*" onChange={handleUploadCustomBg} className="hidden" />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {BACKGROUNDS.filter((b) => b.group === 'flat').map((b) => (
                        <button
                          key={b.id}
                          onClick={() => updateScene(selectedScene.id, { background: b.id, customBgColor: undefined })}
                          style={{ backgroundColor: b.swatch }}
                          className={`h-7 w-7 rounded-lg border-2 cursor-pointer ${
                            selectedScene.background === b.id ? 'border-white scale-110 shadow' : 'border-black/40'
                          }`}
                          title={b.label}
                          aria-label={b.label}
                          aria-pressed={selectedScene.background === b.id}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1 pt-1">
                      {BACKGROUNDS.filter((b) => b.group === 'scene').map((b) => (
                        <button
                          key={b.id}
                          onClick={() => updateScene(selectedScene.id, { background: b.id as BackgroundId })}
                          className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-semibold cursor-pointer ${
                            selectedScene.background === b.id
                              ? 'bg-[#ffe600] text-[#0e1014] font-bold'
                              : 'bg-[#101319] text-slate-300 hover:bg-[#222838]'
                          }`}
                        >
                          <span className="h-3 w-3 rounded-sm border border-black/40 shrink-0" style={{ backgroundColor: b.swatch }} />
                          <span className="truncate">{b.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* TAB 3: CAMERA & PROP */}
              {inspectorTab === 'fx' && (
                <>
                  <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                    <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#00d8ff]">
                      <Camera className="h-3.5 w-3.5" /> Ruch kamery & efekt ekranu
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {CAMERA_MOVES.map((cm) => (
                        <button
                          key={cm.id}
                          onClick={() => updateScene(selectedScene.id, { camera: cm.id as CameraMove })}
                          className={`rounded-lg px-2 py-1.5 text-left text-[10px] font-semibold cursor-pointer ${
                            selectedScene.camera === cm.id
                              ? 'bg-[#00d8ff] text-[#0e1014] font-extrabold'
                              : 'bg-[#101319] text-slate-300 hover:bg-[#222838]'
                          }`}
                        >
                          {cm.label}
                        </button>
                      ))}
                    </div>
                    <select
                      value={selectedScene.overlay}
                      onChange={(e) => updateScene(selectedScene.id, { overlay: e.target.value as OverlayEffect })}
                      className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1.5 text-xs text-white"
                    >
                      {OVERLAY_EFFECTS.map((ov) => (
                        <option key={ov.id} value={ov.id}>Efekt: {ov.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                    <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#00d8ff]">
                      <Clapperboard className="h-3.5 w-3.5" /> Przejście sceny
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] text-slate-400">Wejście
                        <select
                          value={selectedScene.transitionIn ?? 'none'}
                          onChange={(e) => updateScene(selectedScene.id, { transitionIn: e.target.value as Scene['transitionIn'] })}
                          className="mt-1 w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                        >
                          <option value="none">Cięcie</option>
                          <option value="fade">Przenikanie z czerni</option>
                          <option value="dissolve">Z poprzedniej sceny</option>
                        </select>
                      </label>
                      <label className="text-[10px] text-slate-400">Wyjście
                        <select
                          value={selectedScene.transitionOut ?? 'none'}
                          onChange={(e) => updateScene(selectedScene.id, { transitionOut: e.target.value as Scene['transitionOut'] })}
                          className="mt-1 w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                        >
                          <option value="none">Cięcie</option>
                          <option value="fade">Przenikanie do czerni</option>
                        </select>
                      </label>
                    </div>
                    <p className="text-[9.5px] leading-tight text-slate-500">Widać w podglądzie odtwarzania i w wyeksportowanym filmie; w pauzie kadr jest czysty do ustawiania.</p>
                    {selectedScene.transitionIn === 'dissolve' && selectedSceneIndex === 0 && (
                      <p className="text-[9.5px] leading-tight text-amber-400">To pierwsza scena odcinka — nie ma poprzedniej, więc zadziała jak cięcie.</p>
                    )}
                  </div>

                </>
              )}

              {inspectorTab === 'props' && (
                <>
                  {/* Props (including custom photo upload!) */}
                  <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#ff7a00]">
                        Rekwizyt / fotka memowa
                      </span>
                      <button
                        onClick={() => propUploadRef.current?.click()}
                        className="flex items-center gap-1 rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#31384e] cursor-pointer"
                      >
                        <ImagePlus className="h-3 w-3 text-[#ffe600]" /> Wgraj PNG/JPG
                      </button>
                      <input ref={propUploadRef} type="file" accept="image/*" onChange={handleUploadCustomProp} className="hidden" />
                    </div>
                    <select
                      value={selectedScene.prop?.id ?? 'none'}
                      onChange={(e) => {
                        const v = e.target.value as BuiltinPropId | 'custom';
                        if (v === 'none') updateScene(selectedScene.id, { prop: undefined });
                        else {
                          const anchor =
                            selectedScene.prop?.anchor ??
                            getDefaultPropAnchor(v, selectedScene.background, selectedScene.armPose);
                          updateScene(selectedScene.id, {
                            prop: {
                              id: v,
                              customImageId: selectedScene.prop?.customImageId,
                              x: selectedScene.prop?.x ?? (anchor === 'surface' ? 0.5 : 0.72),
                              y: selectedScene.prop?.y ?? (anchor === 'surface' ? 0.72 : 0.44),
                              scale: selectedScene.prop?.scale ?? (anchor === 'hand' ? 0.78 : 0.9),
                              rotation: selectedScene.prop?.rotation ?? (anchor === 'surface' ? 0 : -6),
                              stickerOutline: selectedScene.prop?.stickerOutline ?? (anchor === 'badge' || anchor === 'free'),
                              anchor,
                            },
                          });
                        }
                      }}
                      className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1.5 text-xs text-white"
                    >
                      {BUILTIN_PROPS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                      {selectedScene.prop?.customImageId && (
                        <option value="custom">Własny obrazek ({selectedScene.prop.customLabel ?? 'PNG'})</option>
                      )}
                    </select>
                    {selectedScene.prop && selectedScene.prop.id !== 'none' && (() => {
                      const curAnchor: PropAnchor = selectedScene.prop.anchor ?? 'free';
                      const anchorBtns: Array<{ id: PropAnchor; label: string; tip: string }> = [
                        { id: 'surface', label: '🪑 Na stole', tip: 'Postaw stabilnie na stole, ladzie, biurku lub podłodze z cieniem' },
                        { id: 'hand', label: '✋ W dłoni', tip: 'Przypnij bezpośrednio do dłoni mówiącej postaci' },
                        { id: 'badge', label: '💬 Kółko', tip: 'Komiksowa wstawka w okrągłym kadrze (np. do narracji)' },
                        { id: 'free', label: '✨ W powietrzu', tip: 'Dowolna pozycja X/Y — na kolorowym tle narratora delikatnie unosi się obok postaci' },
                      ];
                      return (
                        <div className="space-y-2">
                          <div className="grid grid-cols-4 gap-1">
                            {anchorBtns.map((ab) => (
                              <button
                                key={ab.id}
                                type="button"
                                title={ab.tip}
                                onClick={() => {
                                  const patch: Partial<Scene> = {
                                    prop: {
                                      ...selectedScene.prop!,
                                      anchor: ab.id,
                                      rotation: ab.id === 'surface' ? 0 : selectedScene.prop!.rotation,
                                      stickerOutline: ab.id === 'badge' || ab.id === 'free',
                                    },
                                  };
                                  if (ab.id === 'hand' && selectedScene.armPose === 'rest') {
                                    patch.armPose = 'hold';
                                  }
                                  updateScene(selectedScene.id, patch);
                                }}
                                className={`rounded-lg border px-1 py-1 text-[10px] font-bold transition cursor-pointer ${
                                  curAnchor === ab.id
                                    ? 'border-[#ff7a00] bg-[#ff7a00]/20 text-[#ffb067]'
                                    : 'border-[#252b3b] bg-[#101319] text-slate-400 hover:text-white'
                                }`}
                              >
                                {ab.label}
                              </button>
                            ))}
                          </div>
                          {(curAnchor === 'hand' || selectedScene.prop.id === 'hajs' || selectedScene.prop.action === 'money-rain') && (
                            <div className="mb-2 flex flex-wrap items-center gap-1">
                              <span className="text-[10px] font-semibold text-slate-400 mr-1">Akcja:</span>
                              {([
                                { id: 'none', label: 'Brak / zwykłe', forAll: true },
                                { id: 'money-rain', label: '💸 Deszcz kasy + kupa', forAll: true },
                                { id: 'dip-and-eat', label: '🥢 Maczaj + zjedz', forAll: false },
                                { id: 'stuff-mouth', label: '🍣 Wpychaj w usta!', forAll: false },
                                { id: 'hover-mouth', label: '😬 Drży przy ustach', forAll: false },
                              ] as const)
                                .filter((act) => curAnchor === 'hand' || act.forAll)
                                .map((act) => {
                                  const curAct = selectedScene.prop?.action ?? 'none';
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() =>
                                        updateScene(selectedScene.id, {
                                          ...(act.id !== 'none' && act.id !== 'money-rain' ? { armPose: 'hold' as const } : {}),
                                          prop: {
                                            ...selectedScene.prop!,
                                            ...(act.id === 'money-rain' ? { anchor: 'free' as const } : {}),
                                            action: act.id === 'none' ? undefined : act.id,
                                          },
                                        })
                                      }
                                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                                        curAct === act.id
                                          ? 'border-[#ffe600] bg-[#ffe600]/20 text-[#ffe600]'
                                          : 'border-[#252b3b] bg-[#101319] text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      {act.label}
                                    </button>
                                  );
                                })}
                            </div>
                          )}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-slate-400">
                            <div className={curAnchor === 'hand' ? 'opacity-40' : ''}>
                              <span>{curAnchor === 'surface' ? 'Pozycja X' : 'X'}</span>
                              <input
                                type="range"
                                min={0.08}
                                max={0.92}
                                step={0.02}
                                disabled={curAnchor === 'hand'}
                                value={selectedScene.prop.x}
                                onChange={(e) => updateScene(selectedScene.id, { prop: { ...selectedScene.prop!, x: Number(e.target.value) } })}
                                className="w-full"
                              />
                            </div>
                            <div className={curAnchor === 'hand' || curAnchor === 'surface' ? 'opacity-40' : ''}>
                              <span>{curAnchor === 'surface' ? 'Y (auto)' : curAnchor === 'hand' ? 'Y (dłoń)' : 'Y'}</span>
                              <input
                                type="range"
                                min={0.12}
                                max={0.9}
                                step={0.02}
                                disabled={curAnchor === 'hand' || curAnchor === 'surface'}
                                value={selectedScene.prop.y}
                                onChange={(e) => updateScene(selectedScene.id, { prop: { ...selectedScene.prop!, y: Number(e.target.value) } })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <span>Skala</span>
                              <input
                                type="range"
                                min={0.35}
                                max={1.8}
                                step={0.05}
                                value={selectedScene.prop.scale}
                                onChange={(e) => updateScene(selectedScene.id, { prop: { ...selectedScene.prop!, scale: Number(e.target.value) } })}
                                className="w-full"
                              />
                            </div>
                            <div>
                              <span>Obrót</span>
                              <input
                                type="range"
                                min={-45}
                                max={45}
                                value={selectedScene.prop.rotation}
                                onChange={(e) => updateScene(selectedScene.id, { prop: { ...selectedScene.prop!, rotation: Number(e.target.value) } })}
                                className="w-full"
                              />
                            </div>
                          </div>
                          {/* Rekwizyt też ma swój czas na scenie. */}
                          <div className="mt-2 rounded-lg bg-[#101319] p-2 text-[10px] text-slate-400">
                            <div className="mb-1 flex items-center justify-between">
                              <span>
                                Na scenie: {((selectedScene.propEnterAt ?? 0) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s – {((selectedScene.propExitAt ?? 1) * (estTimeline.segments[selectedSceneIndex]?.dur ?? 1)).toFixed(1)}s
                              </span>
                              {(selectedScene.propEnterAt !== undefined || selectedScene.propExitAt !== undefined) && (
                                <button type="button" onClick={() => updateScene(selectedScene.id, { propEnterAt: undefined, propExitAt: undefined })} className="rounded border border-[#3a4152] px-1.5 py-0.5 text-[9.5px] text-slate-300 hover:text-white cursor-pointer">Cała scena</button>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <label>Wchodzi
                                <input type="range" min="0" max="1" step="0.01" value={selectedScene.propEnterAt ?? 0} onChange={(e) => { const v = Number(e.target.value); updateScene(selectedScene.id, { propEnterAt: v, propExitAt: selectedScene.propExitAt === undefined ? undefined : Math.max(v + 0.01, selectedScene.propExitAt) }, `sc:${selectedScene.id}:propTiming`); }} className="w-full" />
                              </label>
                              <label>Znika
                                <input type="range" min="0" max="1" step="0.01" value={selectedScene.propExitAt ?? 1} onChange={(e) => { const v = Number(e.target.value); updateScene(selectedScene.id, { propExitAt: v, propEnterAt: selectedScene.propEnterAt === undefined ? undefined : Math.min(selectedScene.propEnterAt, v - 0.01) }, `sc:${selectedScene.id}:propTiming`); }} className="w-full" />
                              </label>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                </>
              )}


            </div>
          )}
        </aside>
      </div>
      {/* DESKTOP CAPCUT-STYLE BOTTOM MULTI-TRACK TIMELINE */}
      {!isFullscreen && (
        <DesktopTimeline
          episode={episode}
          characters={characters}
          segments={estTimeline.segments}
          introDur={introDur}
          outroDur={outroDur}
          totalSec={estTimeline.total}
          selectedSceneId={selectedScene?.id ?? ''}
          activePlaySceneId={activePlaySceneId}
          isPlaying={isPlaying}
          canUndo={historyCounts.undo > 0}
          canRedo={historyCounts.redo > 0}
          playheadRef={desktopTimelinePlayheadRef}
          openNotesSignal={openNotesSignal}
          onSceneContextMenu={(id, x, y) => { setVoiceMenu(null); setSceneMenu({ sceneId: id, x, y }); }}
          onVoiceContextMenu={(id, x, y) => { setSceneMenu(null); setVoiceMenu({ sceneId: id, x, y }); }}
          onLayoutChange={handleTimelineLayoutChange}
          onSelectScene={(id) => {
            if (multiMode) {
              setMultiSelected((prev) => toggleSelected(prev, id));
              return;
            }
            selectSceneAndSnap(id);
            if (isPlaying) startPlayback('episode', id);
          }}
          onSelectSceneAudio={(id) => {
            selectSceneAndSnap(id);
            setInspectorTab('voice');
          }}
          onScrubSec={(sec, commit) => scrubToSec(sec, commit)}
          onAddScene={() => addSceneAfter()}
          onAddNarratorCard={addNarratorCardAfter}
          onAddSceneTemplate={addSceneTemplate}
          onDuplicateScene={duplicateScene}
          onDeleteScene={deleteScene}
          onReorderScene={reorderScene}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onUpdateScene={updateScene}
          episodeNotes={episode.notes}
          onEpisodeNotesChange={(notes) => patchEpisode({ notes })}
        />
      )}

      {voiceMenu && (() => {
        const scene = episode.scenes.find((s) => s.id === voiceMenu.sceneId);
        if (!scene) return null;
        const index = episode.scenes.indexOf(scene);
        const openVoice = () => { selectSceneAndSnap(scene.id); setInspectorTab('voice'); setMobileSheetTab('voice'); setMobilePanelOpen(true); setTabletInspectorOpen(true); };
        return <StudioContextMenu x={voiceMenu.x} y={voiceMenu.y} title={`Głos • scena ${index + 1}`} onClose={() => setVoiceMenu(null)} items={[
          { label: scene.audioId ? 'Edytuj nagranie' : 'Nagraj lub wgraj głos', icon: <Mic />, action: openVoice },
          { label: 'Odsłuchaj ten głos', icon: <Volume2 />, disabled: !scene.audioId, action: () => { void handlePreviewProcessedVoice(undefined, scene); } },
          { label: 'Zatrzymaj odsłuch', icon: <Square />, disabled: !testingVoice || previewSceneId !== scene.id, action: stopVoicePreview },
          { label: 'Przytnij ciszę', icon: <Scissors />, disabled: !scene.audioId, action: () => { void handleAutoTrimCurrentScene(scene); } },
          { label: 'Przywróć pełne nagranie', icon: <RotateCcw />, disabled: !scene.audioId || !(scene.audioTrimStart || scene.audioTrimEnd), action: () => updateScene(scene.id, { audioTrimStart: 0, audioTrimEnd: 0 }) },
          { label: 'Pobierz głos jako WAV', icon: <Download />, disabled: !scene.audioId, action: () => { void handleDownloadProcessedWav(scene).catch(() => showUndoToast('Nie udało się pobrać nagrania')); } },
          { label: 'Zapisz do nagrań ogólnych', icon: <Library />, disabled: !scene.audioId, action: () => { void saveSceneRecordingToPool(scene); } },
          { label: 'Usuń głos ze sceny', icon: <Trash2 />, danger: true, disabled: !scene.audioId, hint: 'Ctrl+Z', action: () => { if (previewSceneId === scene.id) stopVoicePreview(); updateScene(scene.id, { audioId: undefined, audioDurationSec: undefined, audioTrimStart: 0, audioTrimEnd: 0, audioWaveform: undefined }); showUndoToast('Usunięto głos ze sceny (Ctrl+Z aby cofnąć)'); } },
        ]} />;
      })()}

      {sceneMenu && (() => {
        const scene = episode.scenes.find((s) => s.id === sceneMenu.sceneId);
        if (!scene) return null;
        const idx = episode.scenes.indexOf(scene);
        const openTab = (tab: InspectorTab) => { selectSceneAndSnap(scene.id); setInspectorTab(tab); setMobileSheetTab(tab); setMobilePanelOpen(true); setTabletInspectorOpen(true); };
        return <StudioContextMenu x={sceneMenu.x} y={sceneMenu.y} title={`Scena ${idx + 1}`} onClose={() => setSceneMenu(null)} items={[
          { label: 'Wybierz scenę', icon: <Film />, action: () => selectSceneAndSnap(scene.id) },
          { label: 'Odtwórz od tej sceny', icon: <Play />, action: () => startPlayback('episode', scene.id) },
          { label: 'Tekst', icon: <Pencil />, action: () => openTab('text') },
          { label: 'Głos', icon: <Mic />, action: () => openTab('voice') },
          { label: 'Postacie i kadr', icon: <Users />, action: () => openTab('scene') },
          { label: 'Tło i kamera', icon: <Image />, action: () => openTab('background') },
          { label: 'Dodaj scenę po tej', icon: <Plus />, action: () => addSceneAfter(scene) },
          { label: 'Duplikuj scenę', icon: <Copy />, action: () => duplicateScene(scene), hint: 'bez nagrania' },
          {
            label: isSceneLocked(scene) ? 'Odblokuj scenę' : 'Zablokuj scenę',
            icon: isSceneLocked(scene) ? <LockOpen /> : <Lock />,
            action: () => updateScene(scene.id, { locked: isSceneLocked(scene) ? undefined : true }),
            hint: isSceneLocked(scene) ? 'znów edytowalna' : 'nic jej nie ruszy',
          },
          { label: 'Przesuń w lewo', icon: <ArrowUp />, disabled: idx === 0, action: () => reorderScene(idx, idx - 1) },
          { label: 'Przesuń w prawo', icon: <ArrowDown />, disabled: idx === episode.scenes.length - 1, action: () => reorderScene(idx, idx + 1) },
          { label: scene.collabNote?.trim() ? 'Edytuj notatkę sceny…' : 'Dodaj notatkę do sceny…', icon: <StickyNote />, action: () => { selectSceneAndSnap(scene.id); setNoteSceneId(scene.id); } },
          { label: 'Usuń notatkę sceny', icon: <Trash2 />, danger: true, disabled: !scene.collabNote?.trim(), hint: 'Ctrl+Z', action: () => updateScene(scene.id, { collabNote: undefined }) },
          { label: 'Nagrania ogólne…', icon: <Library />, action: () => { selectSceneAndSnap(scene.id); setGeneralRecsOpen(true); } },
          { label: 'Usuń scenę', icon: <Trash2 />, danger: true, disabled: episode.scenes.length <= 1 || isSceneLocked(scene), action: () => deleteScene(scene), hint: isSceneLocked(scene) ? '🔒 zablokowana' : 'Ctrl+Z' },
        ]} />;
      })()}

      {/* PASEK WYBORU WIELOKROTNEGO (#1) */}
      {multiMode && (
        <div className="fixed bottom-24 left-1/2 z-40 w-[min(96vw,720px)] -translate-x-1/2 rounded-2xl border border-[#2b3244] bg-[#12161f]/97 px-3 py-2 shadow-2xl backdrop-blur">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-black text-[#00d8ff]">{describeSelection(multiStats)}</span>
            <button type="button" onClick={() => setMultiSelected(selectAll(episode.scenes.map((sc) => sc.id)))} className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-[#2c3345]">Wszystkie</button>
            <button type="button" onClick={() => setMultiSelected([])} className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-[#2c3345]">Wyczyść</button>
            <button
              type="button"
              onClick={() => applyBulk({ locked: true }, '🔒 Zablokowano')}
              className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#ffe600] hover:bg-[#2c3345]"
            >Zablokuj</button>
            <button
              type="button"
              onClick={() => applyBulk({ locked: undefined }, '🔓 Odblokowano')}
              className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-[#2c3345]"
            >Odblokuj</button>
            <select
              defaultValue=""
              onChange={(e) => { if (e.target.value) applyBulk({ emotion: e.target.value as Scene['emotion'] }, `🎭 Mina → ${e.target.value}`); e.target.value = ''; }}
              aria-label="Mina dla zaznaczonych scen"
              className="rounded-lg border border-[#30394e] bg-[#0c1018] px-1.5 py-1 text-[10px] font-bold text-slate-200"
            >
              <option value="">Mina…</option>
              {EMOTIONS.map((em) => <option key={em.id} value={em.id}>{em.label ?? em.id}</option>)}
            </select>
            <label className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
              Czas
              <input
                type="number"
                min={0.5}
                max={30}
                step={0.5}
                defaultValue={3}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  if (!Number.isFinite(value) || value <= 0) return;
                  applyBulk({ durationSec: Math.min(30, Math.max(0.5, value)) }, '⏱️ Ustawiono czas');
                }}
                className="w-14 rounded border border-[#30394e] bg-[#0c1018] px-1 py-0.5 text-[10px] text-white"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const result = removeSelected(episode.scenes, multiSelected);
                if (result.blocked) { showUndoToast('Nie można usunąć wszystkich scen'); return; }
                patchEpisode({ scenes: result.scenes });
                setMultiSelected([]);
                showUndoToast(`🗑️ Usunięto ${result.removed} scen (Ctrl+Z cofa)`);
              }}
              className="ml-auto rounded-lg bg-red-500/15 px-2 py-1 text-[10px] font-extrabold text-red-300 hover:bg-red-500/25"
            >Usuń</button>
            <button
              type="button"
              onClick={() => { setMultiMode(false); setMultiSelected([]); }}
              className="rounded-lg bg-[#ffe600] px-2 py-1 text-[10px] font-black text-[#101319] hover:bg-[#fff06b]"
            >Gotowe</button>
          </div>
          <p className="mt-1 text-[9.5px] text-slate-600">Klikaj sceny na osi czasu, żeby je zaznaczać. Akcje działają na wszystkich zaznaczonych.</p>
        </div>
      )}

      {/* Floating undo / reorder feedback toast */}
      {undoToast && (
        <div className="pointer-events-none fixed bottom-20 lg:bottom-[215px] left-1/2 -translate-x-1/2 z-50 rounded-full border border-[#ffe600]/45 bg-[#121620]/95 px-4 py-1.5 text-xs font-extrabold text-[#ffe600] shadow-xl">
          {undoToast}
        </div>
      )}

      {episodePickerOpen && (() => {
        const query = episodeQuery.trim().toLocaleLowerCase('pl-PL');
        const matches = (ep: Episode) => !query || ep.title.toLocaleLowerCase('pl-PL').includes(query);
        const work = projectRoots.filter((ep) => !ep.published && (matches(ep) || episodes.some(c => c.parentEpisodeId === ep.id && matches(c))));
        const published = projectRoots.filter((ep) => ep.published && (matches(ep) || episodes.some(c => c.parentEpisodeId === ep.id && matches(c))));
        const close = () => { setEpisodePickerOpen(false); setEpisodeQuery(''); };
        return (
          <div className="fixed inset-0 z-[94] flex items-end justify-center bg-black/65 backdrop-blur-sm lg:hidden" role="dialog" aria-modal="true" aria-label="Wybierz odcinek">
            <div className="flex max-h-[82vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#2a3345] bg-[#10141c]">
              <div className="flex items-center gap-2 border-b border-[#242b3a] px-4 py-3">
                <Film className="h-5 w-5 text-[#ffe600]" />
                <h2 className="text-sm font-black text-white">Odcinki</h2>
                <span className="rounded-full bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">{episodes.filter((ep) => !ep.published).length} w pracy</span>
                <button type="button" onClick={close} aria-label="Zamknij" className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-slate-300 active:bg-white/10">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="border-b border-[#242b3a] px-3 py-2">
                <input
                  value={episodeQuery}
                  onChange={(event) => setEpisodeQuery(event.target.value)}
                  placeholder="Szukaj odcinka…"
                  className="w-full rounded-lg border border-[#2d3446] bg-[#0d1119] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-[#ffe600] focus:outline-none"
                />
              </div>
              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-2">
                {work.map(renderProject)}
                {work.length === 0 && <p className="px-2 py-3 text-xs text-slate-500">Brak odcinków w pracy.</p>}
                {published.length > 0 && (
                  <div className="mt-2 border-t border-[#242b3a] pt-2">
                    <p className="px-2 pb-1 text-[10px] font-black uppercase tracking-wide text-slate-500">Wydane odcinki ({published.length})</p>
                    <div className="space-y-1">{published.map(renderProject)}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {libraryMenu && (() => {
        const target = episodes.find((item) => item.id === libraryMenu.episodeId);
        if (!target) return null;
        const close = () => setLibraryMenu(null);
        return (
          <StudioContextMenu
            x={libraryMenu.x}
            y={libraryMenu.y}
            title={target.title}
            onClose={close}
            items={[
              { label: 'Otwórz w studiu', icon: <Film />, action: () => { stopPlayback(); onSelectEpisode(target.id); close(); } },
              { label: 'Zmień tytuł…', icon: <Pencil />, action: () => { setLibraryRename({ episodeId: target.id, value: target.title }); close(); } },
              { label: 'Wytnij short 9:16', icon: <Scissors />, hint: 'TikTok / Reels', action: () => { close(); stopPlayback(); onSelectEpisode(target.id); setExportTab('teaser'); setExportOpen(true); } },
              { label: target.notes?.trim() ? 'Notatki (są)' : 'Notatki do odcinka', icon: <StickyNote />, action: () => { close(); stopPlayback(); onSelectEpisode(target.id); setNotesEpisodeId(target.id); } },
              { label: 'Duplikuj odcinek', icon: <CopyPlus />, hint: 'z nagraniami', action: () => {
                if (!onCreateEpisode) return;
                const stamp = Date.now().toString(36);
                onCreateEpisode({
                  ...target,
                  id: `${target.id}-kopia-${stamp}`,
                  title: `${target.title} (kopia)`,
                  published: false,
                  updatedAt: Date.now(),
                  scenes: target.scenes.map((scene, index) => ({ ...scene, id: `${scene.id}-kopia-${stamp}-${index}` })),
                });
                close();
              } },
              { label: target.published ? 'Przywróć do pracy' : 'Oznacz jako wydany', icon: target.published ? <ArchiveRestore /> : <Archive />, action: () => { onUpdateEpisode({ ...target, published: !target.published, updatedAt: Date.now() }); close(); } },
              { label: 'Usuń odcinek', icon: <Trash2 />, danger: true, disabled: episodes.length <= 1 || !onDeleteEpisode, hint: 'nieodwracalne', action: () => {
                close();
                if (!onDeleteEpisode) return;
                void confirmDeleteEpisode({
                  title: `Usunąć odcinek „${target.title}”?`,
                  description: <>Zniknie {target.scenes.length} scen i wszystkie jego nagrania. Tej operacji nie można cofnąć.</>,
                  confirmLabel: 'Usuń odcinek',
                  tone: 'danger',
                }).then((accepted) => {
                  if (!accepted) return;
                  stopPlayback();
                  onDeleteEpisode(target.id);
                });
              } },
            ]}
          />
        );
      })()}

      {libraryRename && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Zmień tytuł odcinka">
          <div className="w-full max-w-sm rounded-2xl border border-[#2a3345] bg-[#10141c] p-4 shadow-2xl">
            <h2 className="text-sm font-black text-white">Zmień tytuł odcinka</h2>
            <input
              autoFocus
              value={libraryRename.value}
              onChange={(event) => setLibraryRename({ ...libraryRename, value: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setLibraryRename(null);
                if (event.key !== 'Enter') return;
                const target = episodes.find((item) => item.id === libraryRename.episodeId);
                const title = libraryRename.value.trim();
                if (target && title) onUpdateEpisode({ ...target, title, updatedAt: Date.now() });
                setLibraryRename(null);
              }}
              className="mt-3 w-full rounded-xl border border-[#2f394d] bg-[#0d1119] px-3 py-2 text-sm text-white focus:border-[#ffe600] focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setLibraryRename(null)} className="min-h-10 rounded-xl px-3 text-xs font-bold text-slate-300 hover:bg-white/10">Anuluj</button>
              <button
                type="button"
                onClick={() => {
                  const target = episodes.find((item) => item.id === libraryRename.episodeId);
                  const title = libraryRename.value.trim();
                  if (target && title) onUpdateEpisode({ ...target, title, updatedAt: Date.now() });
                  setLibraryRename(null);
                }}
                className="min-h-10 rounded-xl bg-[#ffe600] px-4 text-xs font-extrabold text-[#101319] active:scale-95"
              >
                Zapisz
              </button>
            </div>
          </div>
        </div>
      )}

      {(() => {
        const scene = noteSceneId ? episode.scenes.find((item) => item.id === noteSceneId) : null;
        if (!scene) return null;
        const index = episode.scenes.indexOf(scene) + 1;
        return (
          <SceneNoteModal
            open
            sceneLabel={`Scena ${index}`}
            initialNote={scene.collabNote}
            onClose={() => setNoteSceneId(null)}
            onSave={(note) => {
              updateScene(scene.id, { collabNote: note || undefined });
              showUndoToast(note ? 'Zapisano notatkę sceny' : 'Usunięto notatkę sceny (Ctrl+Z aby cofnąć)');
              setNoteSceneId(null);
            }}
          />
        );
      })()}

      <GeneralRecordingsModal
        open={generalRecsOpen}
        onClose={() => setGeneralRecsOpen(false)}
        onAssign={assignGeneralRecording}
        onUploaded={onAudioSaved}
        sceneLabel={selectedScene ? `Scena ${selectedSceneIndex + 1}` : undefined}
      />

      {shotOverviewOpen && <StoryboardView episode={episode} characters={characters} selectedId={selectedSceneId}
        onClose={() => setShotOverviewOpen(false)} onSelect={selectSceneAndSnap}
        onPlay={(id) => { selectSceneAndSnap(id); startPlayback('scene', id); }}
        onRecord={(id) => { stopPlayback(); setTeleprompterStartId(id); setTeleprompterOpen(true); }}
        onReorder={reorderScene} />}

      {/* Batch Voice Teleprompter Modal */}
      {teleprompterOpen && (
        <TeleprompterModal
          episode={episode}
          characters={characters}
          initialSceneId={teleprompterStartId}
          onUpdateScene={updateScene}
          onApplyContinuousTake={applyContinuousNarrationTake}
          onAudioSaved={onAudioSaved}
          onAudioDeleted={onAudioDeleted}
          onClose={() => setTeleprompterOpen(false)}
        />
      )}

      {/* PALETA POLECEŃ (#29) — Ctrl/Cmd+K. */}
      {paletteOpen && (
        <div
          onClick={() => setPaletteOpen(false)}
          className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-[12vh] backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Paleta poleceń"
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#2b3244] bg-[#12161f] shadow-2xl"
          >
            <div className="flex items-center gap-2 border-b border-[#252c3d] px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-slate-500" />
              <input
                autoFocus
                value={paletteQuery}
                onChange={(e) => { setPaletteQuery(e.target.value); setPaletteIndex(0); }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setPaletteIndex((index) => moveSelection(index, 1, paletteMatches.length));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setPaletteIndex((index) => moveSelection(index, -1, paletteMatches.length));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const pick = paletteMatches[paletteIndex]?.command;
                    if (pick && !pick.disabled) runPaletteCommand(pick.id);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setPaletteOpen(false);
                  }
                }}
                placeholder="Co chcesz zrobić? np. zablokuj scenę, eksport, pion"
                aria-label="Szukaj polecenia"
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-white placeholder:text-slate-600 focus:outline-none"
              />
              <kbd className="shrink-0 rounded bg-[#1b2231] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">Esc</kbd>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-1.5">
              {paletteMatches.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-500">Nic nie pasuje. Spróbuj „scena”, „głos”, „eksport”.</p>
              ) : (
                paletteGroups.map((group) => (
                  <div key={group.group} className="mb-1">
                    <p className="px-2 py-1 text-[9.5px] font-black uppercase tracking-wide text-slate-600">{group.group}</p>
                    {group.items.map((match) => {
                      const index = paletteMatches.indexOf(match);
                      return (
                        <button
                          key={match.command.id}
                          type="button"
                          disabled={match.command.disabled}
                          onMouseEnter={() => setPaletteIndex(index)}
                          onClick={() => runPaletteCommand(match.command.id)}
                          className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                            index === paletteIndex ? 'bg-[#232838] text-white' : 'text-slate-300 hover:bg-[#1b2231]'
                          } ${match.command.disabled ? 'opacity-40' : ''}`}
                        >
                          <span className="min-w-0 flex-1 truncate text-xs font-semibold">{match.command.label}</span>
                          {match.command.hint && <span className="shrink-0 text-[10px] text-slate-500">{match.command.hint}</span>}
                          {match.command.shortcut && (
                            <span className="shrink-0 rounded bg-[#0d1119] px-1.5 py-0.5 font-mono text-[9.5px] text-slate-500">{match.command.shortcut}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
            <p className="border-t border-[#252c3d] px-3 py-1.5 text-[10px] text-slate-600">↑↓ wybór · Enter uruchamia · Ctrl+K zamyka</p>
          </div>
        </div>
      )}

      {/* HISTORIA WERSJI (#15) — migawki odcinka, przywracanie jednym klikiem. */}
      {historyOpen && (
        <div
          onClick={() => setHistoryOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2b3244] bg-[#141822] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#ffe600]" />
                <h3 className="text-sm font-bold text-white">Historia wersji</h3>
              </div>
              <button onClick={() => setHistoryOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-3 flex gap-1.5">
              <input
                value={historyLabel}
                onChange={(e) => setHistoryLabel(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') saveSnapshot(); }}
                placeholder="np. przed przepisaniem puenty"
                aria-label="Nazwa wersji"
                className="min-w-0 flex-1 rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#ffe600] focus:outline-none"
              />
              <button
                type="button"
                onClick={saveSnapshot}
                className="shrink-0 rounded-xl bg-[#ffe600] px-3 py-2 text-xs font-black text-[#101319] hover:bg-[#fff06b]"
              >
                Zapisz wersję
              </button>
            </div>
            {episodeSnapshots.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#35405a] bg-[#0d1119] px-3 py-5 text-center text-xs text-slate-500">
                Brak zapisanych wersji tego odcinka. Zapisz stan przed większą zmianą — wrócisz jednym klikiem.
              </p>
            ) : (
              <div className="space-y-1.5">
                {episodeSnapshots.map((snapshot) => {
                  const diff = diffEpisodes(snapshot.episode, episode);
                  return (
                    <div key={snapshot.id} className="rounded-xl border border-[#252c3d] bg-[#0d1119] p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-xs font-bold text-white">{snapshot.label}</span>
                        <span className="font-mono text-[10px] text-slate-500">{new Date(snapshot.createdAt).toLocaleString('pl-PL')}</span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {snapshot.sceneCount} scen · {snapshot.recordedCount} z głosem · od zapisu: {describeDiff(diff)}
                      </p>
                      <div className="mt-1.5 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => restoreVersion(snapshot)}
                          className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-extrabold text-[#00d8ff] hover:bg-[#2c3345]"
                        >
                          Przywróć
                        </button>
                        <button
                          type="button"
                          onClick={() => commitHistory(removeSnapshot(history, snapshot.id))}
                          className="rounded-lg p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                          title="Usuń wersję"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
              Migawka to kopia odcinka w tym przeglądaniu. Nagrania zostają w pamięci przeglądarki (ten sam identyfikator audio), więc przywrócenie nie dubluje plików.
            </p>
          </div>
        </div>
      )}

      {/* PC Keyboard Shortcuts Modal */}
      {/* KONTROLA JAKOŚCI — raport przed eksportem, klik przenosi do sceny. */}
      {qaOpen && qaReport && (
        <div
          onClick={() => setQaOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2b3244] bg-[#141822] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#00d8ff]" />
                <h3 className="text-sm font-bold text-white">Kontrola jakości</h3>
              </div>
              <button onClick={() => setQaOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-3 flex flex-wrap gap-2 text-[11px] font-bold">
              <span className={`rounded-full px-2 py-0.5 ${qaReport.errors ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                {qaReport.errors} błędów
              </span>
              <span className={`rounded-full px-2 py-0.5 ${qaReport.warnings ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                {qaReport.warnings} ostrzeżeń
              </span>
              <span className="rounded-full bg-slate-500/20 px-2 py-0.5 text-slate-300">{qaReport.infos} uwag</span>
              <span className="ml-auto rounded-full bg-[#1d2433] px-2 py-0.5 text-slate-400">
                {episode.scenes.length} scen · {Math.round(estTimeline.total)}s
              </span>
            </div>
            {qaReport.issues.length === 0 ? (
              <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                Nic nie znalazłem — odcinek wygląda gotowo do eksportu.
              </p>
            ) : (
              <div className="space-y-1.5">
                {qaReport.issues.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => {
                      if (issue.sceneId) {
                        setQaOpen(false);
                        selectSceneAndSnap(issue.sceneId);
                      }
                    }}
                    className={`w-full rounded-xl border p-2 text-left cursor-pointer ${
                      issue.severity === 'error'
                        ? 'border-red-500/40 bg-red-500/10 hover:bg-red-500/15'
                        : issue.severity === 'warn'
                          ? 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15'
                          : 'border-[#2b3244] bg-[#10131b] hover:bg-[#191e29]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {issue.severity === 'error' ? 'BŁĄD' : issue.severity === 'warn' ? 'UWAGA' : 'INFO'}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-white">{issue.title}</p>
                        <p className="text-[11px] leading-tight text-slate-400">{issue.detail}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
            {retentionReport && (
              <div className="mt-4 rounded-xl border border-[#2b3244] bg-[#10131b] p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <TrendingUp className="h-3.5 w-3.5 text-[#ffe600]" />
                  <p className="text-[11px] font-black text-white">Retencja — tempo odcinka</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      retentionReport.score >= 85
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : retentionReport.score >= 65
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-red-500/15 text-red-300'
                    }`}
                  >
                    {retentionReport.score}/100
                  </span>
                  <span className="text-[10px] text-slate-400">{describeRetentionScore(retentionReport.score)}</span>
                </div>
                <p className="mb-2 text-[10px] text-slate-500">
                  Hook {retentionReport.stats.hookSec.toFixed(1)} s · średnio{' '}
                  {retentionReport.stats.averageSceneSec.toFixed(2)} s/scena · najdłuższa{' '}
                  {retentionReport.stats.longestSceneSec.toFixed(1)} s · {retentionReport.stats.totalSec.toFixed(1)} s całości
                </p>
                {retentionReport.tips.length === 0 ? (
                  <p className="text-[11px] text-emerald-300">Tempo bez zarzutu — nic bym nie ruszał.</p>
                ) : (
                  <div className="space-y-1">
                    {retentionReport.tips.map((tip) => (
                      <button
                        key={tip.id}
                        type="button"
                        onClick={() => {
                          if (tip.sceneId) {
                            setQaOpen(false);
                            selectSceneAndSnap(tip.sceneId);
                          }
                        }}
                        className="w-full rounded-lg border border-[#232838] bg-[#0d1119] p-2 text-left cursor-pointer hover:bg-[#191e29]"
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={`mt-0.5 shrink-0 rounded px-1 text-[9px] font-extrabold uppercase ${
                              tip.severity === 'high'
                                ? 'bg-red-500/20 text-red-300'
                                : tip.severity === 'medium'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-slate-500/20 text-slate-300'
                            }`}
                          >
                            {tip.severity === 'high' ? 'KRYTYCZNE' : tip.severity === 'medium' ? 'TEMPO' : 'DROBIAZG'}
                          </span>
                          <div>
                            <p className="text-[11px] font-bold text-white">{tip.title}</p>
                            <p className="text-[10px] leading-tight text-slate-400">{tip.detail}</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <p className="mt-3 text-[10px] text-slate-500">Klik w pozycję ze sceną przenosi do niej na osi czasu. Panel nie blokuje eksportu — to podpowiedzi, nie wyroki.</p>
          </div>
        </div>
      )}

      <HelpCenter
        open={helpOpen}
        initialTab={helpTab}
        autoStart
        onClose={() => {
          setHelpOpen(false);
          setHasNews(hasUnseenChanges(loadChangelogSeen()));
        }}
      />

      {/* NOTATKI DO ODCINKA — lekki modal, ta sama estetyka co reszta studia.
          `collabNote` przy scenie zostaje osobno (notatka do konkretnego ujęcia),
          to jest kartka na cały odcinek. Escape zamyka, klik w tło też. */}
      {notesEpisodeId && (() => {
        const noteEpisode = episodes.find((ep) => ep.id === notesEpisodeId);
        if (!noteEpisode) return null;
        return (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Notatki do odcinka" onClick={() => setNotesEpisodeId(null)}>
            <div className="w-full max-w-lg rounded-2xl border border-[#2a3040] bg-[#11141b] p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">Notatki do odcinka</p>
                  <h2 className="mt-1 truncate text-sm font-bold text-white">{noteEpisode.title}</h2>
                </div>
                <button type="button" onClick={() => setNotesEpisodeId(null)} aria-label="Zamknij notatki" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <textarea
                autoFocus
                value={noteEpisode.notes ?? ''}
                onChange={(e) => onUpdateEpisode({ ...noteEpisode, notes: e.target.value, updatedAt: Date.now() })}
                onKeyDown={(e) => { if (e.key === 'Escape') setNotesEpisodeId(null); }}
                rows={7}
                maxLength={4000}
                placeholder="Co trzeba pamiętać przed nagraniem? Np. „nagraj w piątek”, „kolega prosił o zmianę nicku”, „puenta za słaba”."
                className="w-full resize-y rounded-xl border border-[#2d3446] bg-[#0d1015] p-3 text-sm leading-relaxed text-slate-100 outline-none placeholder:text-slate-600 focus:border-[#ffe600]"
              />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[10px] font-mono text-slate-500">{(noteEpisode.notes ?? '').length}/4000</span>
                <button type="button" onClick={() => setNotesEpisodeId(null)} className="rounded-lg bg-[#ffe600] px-3 py-1.5 text-xs font-black text-[#0e1014] hover:bg-[#ffed4a] cursor-pointer">Gotowe</button>
              </div>
            </div>
          </div>
        );
      })()}

      {trailerProject && <div className="fixed inset-0 z-[45] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Projekt zwiastuna">
        <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#30394e] bg-[#111722] p-5 shadow-2xl">
          <div className="flex items-center gap-3"><Scissors className="h-5 w-5 text-cyan-300" /><h2 className="flex-1 text-lg font-bold text-white">Zwiastun <span className="text-sm text-cyan-300">9:16</span></h2><button type="button" autoFocus onClick={() => { setTrailerProject(null); setTrailerExport(false); }} aria-label="Zamknij projekt zwiastuna" className="rounded-lg p-2 text-slate-400 hover:bg-white/10"><X className="h-5 w-5" /></button></div>
          <p className="mt-2 text-sm text-slate-400">↳ {trailerProject.title}</p>
          <MonteTrailerPreview episode={episodes.find(ep => ep.id === trailerProject.id) || trailerProject} characters={characters} active={!trailerExport} />
          <div className="my-5 rounded-xl border border-cyan-300/20 bg-cyan-300/5 p-4 text-sm text-slate-300"><p className="font-semibold text-cyan-200">Połączony z filmem głównym</p><p className="mt-2">Oryginalny film 16:9 na środku, ruchome rozmyte tło w pionie. Od początku do „A co z Andrzejem Cieślikiem?”. Bez intro, outro i dodatkowych plansz reklamowych.</p><p className="mt-2 text-xs text-slate-500">Korzysta z aktualnych scen i nagrań źródła. Nie jest kopią odcinka ani gotowym MP4.</p></div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Sceny źródłowe · kliknij, aby obejrzeć w edytorze</h3>
          <div className="max-h-52 space-y-1 overflow-auto">{trailerProject.scenes.slice(0, trailerProject.scenes.findIndex(sc => sc.id === MONTE_TRAILER_END) + 1).map((sc, i) => <button type="button" key={sc.id} onClick={() => { setPendingProjectScene({episodeId:trailerProject.id,sceneId:sc.id}); onSelectEpisode(trailerProject.id); setTrailerProject(null); }} className="flex w-full gap-3 rounded-lg px-3 py-2 text-left text-xs text-slate-300 hover:bg-white/5"><span className="font-mono text-slate-500">{i + 1}</span><span className="truncate">{sc.text || 'Scena bez tekstu'}</span></button>)}</div>
          <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { onSelectEpisode(trailerProject.id); setTrailerProject(null); }} className="rounded-lg bg-white/5 px-4 py-2 text-xs text-slate-300">Otwórz film główny</button><button type="button" onClick={() => { setTrailerExport(true); }} className="rounded-lg bg-yellow-300 px-4 py-2 text-xs font-bold text-slate-950">Eksportuj zwiastun</button></div>
        </div>
      </div>}
      {trailerProject && <ExportModal key={`trailer-${trailerProject.id}`} open={trailerExport} onClose={() => setTrailerExport(false)} episode={prepareMonteTrailer(episodes.find(ep => ep.id === trailerProject.id) || trailerProject)} characters={characters} branding={branding} trailerOnly />}

      <ExportModal
        key={episode.id}
        open={exportOpen}
        onClose={() => { setExportOpen(false); setExportClip(false); }}
        episode={episode}
        characters={characters}
        branding={branding}
        thumbnailConfig={thumbnailConfig}
        selectedSceneId={selectedScene?.id}
        onCreateShortEpisode={onCreateEpisode}
        initialTab={exportTab}
        initialClip={exportClip}
      />
    </div>
  );
};
