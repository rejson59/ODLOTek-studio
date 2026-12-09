import type { SceneHitRegion } from '../lib/drawScene';
import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  FolderOpen,
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Gauge,
  ImagePlus,
  Image,
  Package,
  Keyboard,
  ListVideo,
  Maximize2,
  MessageSquareText,
  Mic,
  Minimize2,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  Redo2,
  RotateCcw,
  Scissors,
  Settings2,
  SkipBack,
  SkipForward,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {
  ARM_POSES,
  BACKGROUNDS,
  BGM_LIST,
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
  BgmId,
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
import { CharacterPreview } from './CharacterPreview';
import { SceneThumbnail } from './SceneThumbnail';
import { ExportModal } from './ExportModal';
import { DesktopTimeline, type TimelineLayout } from './DesktopTimeline';
import { TeleprompterModal } from './TeleprompterModal';

interface StudioTabProps {
  episodes: Episode[];
  episode: Episode;
  characters: CharacterConfig[];
  branding?: BrandingConfig;
  thumbnailConfig?: ThumbnailConfig;
  onSelectEpisode: (id: string) => void;
  onUpdateEpisode: (ep: Episode) => void;
  onCreateEpisode?: (ep: Episode) => void;
  onAudioSaved?: (audioId: string, blob: Blob) => void;
  onAudioDeleted?: (audioId: string) => void;
}

type InspectorTab = 'voice' | 'scene' | 'motion' | 'background' | 'fx' | 'props' | 'sound';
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
  onCreateEpisode,
  onAudioSaved,
  onAudioDeleted,
}) => {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(episode.scenes[0]?.id ?? '');
  const hitRegionsRef = useRef<SceneHitRegion[]>([]);
  const [focusedElement, setFocusedElement] = useState<'speaker' | 'prop' | 'text' | 'background' | `extra-${number}` | null>(null);
  const [toolsOpen, setToolsOpen] = useState(true);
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
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [storyboardOpen, setStoryboardOpen] = useState(true);
  const [showPublishedEpisodes, setShowPublishedEpisodes] = useState(false);
  const [sceneTemplatesOpen, setSceneTemplatesOpen] = useState(false);
  const [stageEdit, setStageEdit] = useState<'none' | 'speaker' | 'prop'>('none');
  const [dragGuide, setDragGuide] = useState<{ x: number; y: number } | null>(null);
  const dragTargetRef = useRef<{ sceneId: string; mode: 'speaker' | 'prop'; pointerId: number } | null>(null);
  const [tabletInspectorOpen, setTabletInspectorOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const [teleprompterStartId, setTeleprompterStartId] = useState<string | undefined>(undefined);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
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
    (sceneId: string, patch: Partial<Scene>) => {
      const keys = Object.keys(patch);
      const isContinuous =
        keys.every((k) =>
          ['text', 'durationSec', 'pauseAfterSec', 'voiceNote', 'collabNote', 'bannerText', 'speakerScale', 'speakerPosition', 'prop', 'voiceEffects'].includes(k)
        );
      pushUndoSnapshot(isContinuous ? `sc:${sceneId}:${keys.join(',')}` : undefined);
      onUpdateEpisode({
        ...episode,
        updatedAt: Date.now(),
        scenes: episode.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
      });
    },
    [episode, onUpdateEpisode, pushUndoSnapshot]
  );

  const applyContinuousNarrationTake = useCallback(
    (patches: Array<{ sceneId: string; patch: Partial<Scene> }>) => {
      const bySceneId = new Map(patches.map((entry) => [entry.sceneId, entry.patch]));
      pushUndoSnapshot();
      onUpdateEpisode({
        ...episode,
        updatedAt: Date.now(),
        scenes: episode.scenes.map((item) => {
          const patch = bySceneId.get(item.id);
          return patch ? { ...item, ...patch } : item;
        }),
      });
      audioMixCacheRef.current = null;
      clearVoiceProcessingCache();
    },
    [episode, onUpdateEpisode, pushUndoSnapshot]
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
    (resetHead = false) => {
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
      setLoadingAudio(false);
      setTestingVoice(false);

      if (resetHead) {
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
    [syncPlayheadDom, estTimeline, episode.scenes]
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
          mixed = await mixFullEpisodeAudio(targetEpisode, resolved, iDur, oDur, mixSampleRate, mixChannels);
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
                          { previewCache: true, fastMode: isLiteNow }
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
  }>({
    addScene: () => {},
    duplicateSelected: () => {},
    deleteSelected: () => {},
    toggleRec: () => {},
  });

  // PC Keyboard shortcuts: Ctrl+Z/Y (Undo/Redo), Space (play/pause), Arrows (prev/next scene),
  // F (fullscreen), N (new scene), D (duplicate), T (teleprompter), R (record), Shift+Delete (delete), ? (help)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exportOpen || teleprompterOpen) return;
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

      if (inField) return;

      if (e.code === 'Escape') {
        if (shortcutsOpen) {
          e.preventDefault();
          setShortcutsOpen(false);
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
      } else if (e.key === '?' && !mod && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.shiftKey && (e.code === 'Delete' || e.code === 'Backspace') && selectedScene && episode.scenes.length > 1) {
        e.preventDefault();
        shortcutActionsRef.current.deleteSelected();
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
    teleprompterOpen,
    shortcutsOpen,
    toggleFullscreen,
    exitFullscreen,
    selectedScene,
    selectedSceneIndex,
    episode.scenes,
    bumpFsHud,
    handleUndo,
    handleRedo,
  ]);

  // ---- MICROPHONE RECORDING ----
  const beginMicCapture = async (sceneId: string) => {
    setMicError(null);
    stopPlayback();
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
          updateScene(sceneId, {
            audioId,
            audioDurationSec: Number(decoded.duration.toFixed(2)),
            audioTrimStart: bounds.trimStart,
            audioTrimEnd: bounds.trimEnd,
            audioWaveform: bars,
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

  const handleAutoTrimCurrentScene = async () => {
    if (!selectedScene?.audioId) return;
    try {
      const blob = await loadAudioBlob(selectedScene.audioId);
      if (!blob) return;
      const decoded = await decodeBlobToAudioBuffer(blob);
      const bounds = detectSpeechBounds(decoded);
      if (bounds.savedSec < 0.14) {
        showUndoToast('✓ Ta scena jest już ciasno przycięta');
        return;
      }
      updateScene(selectedScene.id, {
        audioTrimStart: bounds.trimStart,
        audioTrimEnd: bounds.trimEnd,
      });
      showUndoToast(`✂️ Przycięto ${bounds.savedSec.toFixed(2)}s ciszy (Ctrl+Z cofa)`);
    } catch {
      setMicError('Nie udało się przeanalizować nagrania.');
    }
  };

  const handleAutoTrimAllScenes = async () => {
    const recScenes = episode.scenes.filter((s) => Boolean(s.audioId));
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

  const handleApplyStudioMasteringToEpisode = (mode: 'studio_pro' | 'current') => {
    if (!selectedScene) return;
    stopPlayback(false);
    pushUndoSnapshot();
    const srcFx = selectedScene.voiceEffects;
    onUpdateEpisode({
      ...episode,
      updatedAt: Date.now(),
      scenes: episode.scenes.map((s) => {
        // Preserve each scene's custom pitch/speed/special filter (e.g. Koleżanka +1 st, Ziomek +2 st)!
        const keepPreset =
          mode === 'studio_pro' && s.voiceEffects.pitchSemitones === 0 && s.voiceEffects.filterMode === 'none'
            ? ('studio_pro' as VoicePresetId)
            : s.voiceEffects.presetId;
        return {
          ...s,
          voiceEffects: {
            ...s.voiceEffects,
            presetId: keepPreset,
            noiseGate: mode === 'studio_pro' ? true : srcFx.noiseGate,
            compressor: mode === 'studio_pro' ? true : srcFx.compressor,
            normalize: mode === 'studio_pro' ? true : srcFx.normalize,
            studioEnhance: mode === 'studio_pro' ? true : srcFx.studioEnhance !== false,
            deEsser: mode === 'studio_pro' ? true : srcFx.deEsser !== false,
            gain: mode === 'studio_pro' && s.voiceEffects.gain < 1.08 ? 1.1 : s.voiceEffects.gain,
          },
        };
      }),
    });
    audioMixCacheRef.current = null;
    clearVoiceProcessingCache();
    showUndoToast(
      mode === 'studio_pro'
        ? '🎙️ Studio Pro (Fifine Q6) włączone dla całego odcinka! (ton postaci zachowany)'
        : '✨ Zastosowano obróbkę do wszystkich scen (ton postaci zachowany)'
    );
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

  const handlePreviewProcessedVoice = async () => {
    if (!selectedScene?.audioId) return;
    stopPlayback();
    setTestingVoice(true);
    try {
      const blob = await loadAudioBlob(selectedScene.audioId);
      if (!blob) return;
      const raw = await decodeBlobToAudioBuffer(blob);
      const processed = await processVoiceBuffer(
        raw,
        selectedScene.voiceEffects,
        selectedScene.audioTrimStart ?? 0,
        selectedScene.audioTrimEnd ?? 0
      );
      const ctx = getAudioContext();
      const src = ctx.createBufferSource();
      src.buffer = processed;
      src.connect(ctx.destination);
      audioSrcRef.current = src;
      src.onended = () => setTestingVoice(false);
      src.start();
    } catch {
      setTestingVoice(false);
    }
  };

  const handleDownloadProcessedWav = async () => {
    if (!selectedScene?.audioId) return;
    const blob = await loadAudioBlob(selectedScene.audioId);
    if (!blob) return;
    const raw = await decodeBlobToAudioBuffer(blob);
    const processed = await processVoiceBuffer(
      raw,
      selectedScene.voiceEffects,
      selectedScene.audioTrimStart ?? 0,
      selectedScene.audioTrimEnd ?? 0
    );
    const wav = audioBufferToWavBlob(processed);
    const url = URL.createObjectURL(wav);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scena-${selectedSceneIndex + 1}-odlotek.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ---- SCENE LIST ACTIONS ----
  const addSceneAfter = () => {
    const base = selectedScene;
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
        characters.find((c) => c.id === (base?.speakerId ?? 'odlotek'))?.defaultVoicePreset ?? 'clean'
      ),
    };
    const idx = selectedSceneIndex >= 0 ? selectedSceneIndex + 1 : episode.scenes.length;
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
        characters.find((c) => c.id === mainId)?.defaultVoicePreset ?? 'clean'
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
      extras: sc.extras.map((e) => ({ ...e })),
      voiceEffects: { ...sc.voiceEffects },
    };
    const idx = episode.scenes.findIndex((x) => x.id === sc.id);
    const next = [...episode.scenes];
    next.splice(idx + 1, 0, copy);
    patchEpisode({ scenes: next });
    setSelectedSceneId(id);
  };

  const moveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= episode.scenes.length) return;
    const next = [...episode.scenes];
    [next[idx], next[target]] = [next[target], next[idx]];
    patchEpisode({ scenes: next });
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
    // Keep audio blob in IndexedDB so Ctrl+Z cleanly restores both scene and voice recording!
    const next = episode.scenes.filter((s) => s.id !== sc.id);
    patchEpisode({ scenes: next });
    if (selectedSceneId === sc.id) setSelectedSceneId(next[0].id);
    showUndoToast('Usunięto scenę (Ctrl+Z aby cofnąć)');
  };

  shortcutActionsRef.current = {
    addScene: addSceneAfter,
    duplicateSelected: () => { if (selectedScene) duplicateScene(selectedScene); },
    deleteSelected: () => { if (selectedScene) deleteScene(selectedScene); },
    toggleRec: () => { handleToggleRecord(); },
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
    const tab: InspectorTab = element === 'speaker' || element.startsWith('extra-') ? 'scene' : element === 'prop' ? 'props' : element === 'text' ? 'voice' : 'background';
    setInspectorTab(tab);
    setMobileSheetTab(tab);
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

  return (
    <div className={`studio-workspace-enter ${studioMotion ? 'studio-motion-enabled' : 'studio-motion-disabled'} flex flex-1 min-h-0 flex-col overflow-hidden bg-[#0d0f13] pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0`}>
      {/* MOBILE COMPACT 1-ROW TOOLBAR */}
      <div className="flex lg:hidden items-center gap-1.5 border-b border-[#242936] bg-[#13161d] px-2.5 py-1.5 shrink-0">
        <select
          value={episode.id}
          onChange={(e) => {
            stopPlayback();
            onSelectEpisode(e.target.value);
          }}
          className="compact-select min-w-0 flex-1 truncate rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2 py-1.5 text-xs font-bold text-white focus:border-[#ffe600] focus:outline-none"
        >
          {episodes.filter((ep) => !ep.published || ep.id === episode.id).map((ep) => (
            <option key={ep.id} value={ep.id}>
              [{ep.aspectRatio}] {ep.title}
            </option>
          ))}
        </select>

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
          title="Przełącz 16:9 / 9:16"
        >
          {episode.aspectRatio}
        </button>

        {historyCounts.undo > 0 && (
          <button
            onClick={handleUndo}
            className="shrink-0 rounded-lg border border-[#2d3446] bg-[#1b1f29] p-1.5 text-slate-300 active:scale-95 transition cursor-pointer"
            title="Cofnij zmianę"
            aria-label="Cofnij"
          >
            <Undo2 className="h-4 w-4" />
          </button>
        )}

        <button
          onClick={() => {
            stopPlayback();
            setTeleprompterStartId(selectedScene?.id);
            setTeleprompterOpen(true);
          }}
          className="shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/15 p-1.5 text-emerald-300 active:scale-95 transition cursor-pointer"
          title="Teleprompter (szybkie nagrywanie)"
          aria-label="Teleprompter"
        >
          <Radio className="h-4 w-4" />
        </button>

        <button
          onClick={() => setMobileSettingsOpen((v) => !v)}
          className={`shrink-0 rounded-lg border p-1.5 transition active:scale-95 cursor-pointer ${
            mobileSettingsOpen
              ? 'border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600]'
              : 'border-[#2d3446] bg-[#1b1f29] text-slate-300'
          }`}
          title="Ustawienia odcinka i muzyki"
          aria-label="Ustawienia odcinka"
        >
          {mobileSettingsOpen ? <X className="h-4 w-4" /> : <Settings2 className="h-4 w-4" />}
        </button>

        <button
          onClick={() => {
            stopPlayback();
            setExportOpen(true);
          }}
          className="flex shrink-0 items-center gap-1 rounded-lg bg-[#ffe600] px-2.5 py-1.5 text-[11px] font-extrabold text-[#0e1014] active:scale-95 transition cursor-pointer"
        >
          <Film className="h-3.5 w-3.5" />
          MP4
        </button>
      </div>

      {/* MOBILE EXPANDABLE EPISODE SETTINGS DRAWER */}
      <div className={`studio-settings-drawer ${mobileSettingsOpen ? 'is-open' : ''}`} aria-hidden={!mobileSettingsOpen} inert={!mobileSettingsOpen}>
        <div className="studio-settings-inner">
        <div className="max-h-[45vh] overflow-y-auto space-y-2 border-b border-[#2a3040] bg-[#161a24] px-4 py-3 text-xs lg:ml-auto lg:w-[440px] lg:rounded-b-xl lg:border lg:shadow-xl">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#101319] p-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-[#ffe600]" />
            <div className="min-w-0 flex-1"><span className="block text-xs font-bold text-white">Animacje interfejsu</span><span className="block text-[10px] text-slate-400">{studioMotion ? 'Włączone także przy ograniczeniu ruchu' : 'Wyłączone'}</span></div>
            <button type="button" role="switch" aria-checked={studioMotion} onClick={toggleStudioMotion} className={`rounded-lg px-3 py-2 text-xs font-bold ${studioMotion ? 'bg-[#ffe600] text-[#101319]' : 'bg-[#252b38] text-slate-300'}`}>{studioMotion ? 'Włączone' : 'Wyłączone'}</button>
          </div>
          <div className="flex items-center gap-2 px-1"><button type="button" onClick={() => setMotionDemo(v => v + 1)} disabled={!studioMotion} className="rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-slate-200 disabled:opacity-40">▶ Sprawdź animację</button><span className="studio-motion-test-track" aria-hidden="true"><span key={motionDemo} className={motionDemo && studioMotion ? 'studio-motion-test-dot is-playing' : 'studio-motion-test-dot'} /></span></div>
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

          <div className="flex flex-wrap items-center gap-2">
            <Music className="h-3.5 w-3.5 text-[#00d8ff] shrink-0" />
            <select
              value={episode.bgmId}
              onChange={(e) => patchEpisode({ bgmId: e.target.value as BgmId })}
              className="compact-select flex-1 rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1 text-xs text-white"
            >
              {BGM_LIST.map((b) => (
                <option key={b.id} value={b.id}>
                  Muzyka: {b.label}
                </option>
              ))}
            </select>
            {episode.bgmId !== 'none' && (
              <div className="flex w-full items-center gap-2">
                <input
                  type="range"
                  min={0.02}
                  max={0.45}
                  step={0.01}
                  value={episode.bgmVolume}
                  onChange={(e) => patchEpisode({ bgmVolume: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="font-mono text-[11px] text-slate-300 w-8 text-right">
                  {Math.round(episode.bgmVolume * 100)}%
                </span>
                <label className="flex items-center gap-1 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={episode.bgmDucking}
                    onChange={(e) => patchEpisode({ bgmDucking: e.target.checked })}
                    className="accent-[#00d8ff]"
                  />
                  Auto-cisz
                </label>
              </div>
            )}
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
            <span className="text-slate-400">
              🎙️ {recordedCount}/{episode.scenes.length}
            </span>
          </div>
        </div>
        </div>
      </div>

      {/* A single, quiet project bar. Less-used settings live in the expandable panel above. */}
      <div className="studio-desktop-toolbar hidden lg:flex shrink-0 items-center gap-3 border-b border-[#252a34] bg-[#11141a] px-4 py-2.5">
        <button type="button" onClick={() => setStoryboardOpen(!storyboardOpen)} aria-pressed={storyboardOpen} title="Pokaż lub ukryj odcinki" className={`flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition ${storyboardOpen ? 'bg-[#252a35] text-white' : 'text-slate-400 hover:bg-[#252a35] hover:text-white'}`}><FolderOpen className="h-4 w-4" /> Odcinki</button>
        <div className="h-5 w-px bg-[#303542]" />
        <div className="min-w-0 truncate px-2 text-sm font-semibold text-white" title={episode.title}>{episode.title}{episode.published && <span className="ml-2 text-xs font-normal text-slate-500">Wydany</span>}</div>
        <span className="hidden xl:inline text-xs text-slate-500">{episode.scenes.length} scen · {recordedCount} nagranych</span>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => setMobileSettingsOpen((v) => !v)} aria-expanded={mobileSettingsOpen} className={`flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold ${mobileSettingsOpen ? 'bg-[#252a35] text-white' : 'text-slate-400 hover:bg-[#252a35] hover:text-white'}`}><Settings2 className="h-4 w-4" /> Ustawienia</button>
          <button type="button" onClick={() => { stopPlayback(); setTeleprompterStartId(selectedScene?.id); setTeleprompterOpen(true); }} title="Nagrywaj kwestie" className="flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-300 hover:bg-[#252a35] hover:text-white"><Mic className="h-4 w-4" /> Nagraj</button>
          <button type="button" onClick={() => { stopPlayback(); setExportOpen(true); }} className="flex h-9 items-center gap-2 rounded-lg bg-[#ffe600] px-4 text-xs font-bold text-[#101319] hover:bg-[#ffed4a]"><Film className="h-4 w-4" /> Eksportuj</button>
        </div>
      </div>

      {/* Main Responsive Workbench: CapCut stacked on mobile; BIG 2-col stage + inspector on lg+ with horizontal DesktopTimeline docked at bottom! */}
      <div className={`studio-workbench flex min-h-0 flex-1 flex-col lg:grid lg:grid-rows-[minmax(0,1fr)] overflow-hidden ${storyboardOpen && !isFullscreen ? 'studio-library-open' : ''} ${isFullscreen ? 'studio-workbench-fullscreen' : ''}`}>
        {/* Desktop episode library; mobile retains its scene list because the timeline is desktop-only. */}
        <aside className={`studio-episode-library order-first min-h-0 flex-col border-r border-[#242936] bg-[#11141b] hidden lg:flex ${storyboardOpen && !isFullscreen ? 'is-open' : ''}`} aria-label="Lista odcinków" aria-hidden={!storyboardOpen || isFullscreen} inert={!storyboardOpen || isFullscreen}>
          <div className="flex shrink-0 items-center justify-between border-b border-[#252a34] px-4 py-4">
            <div><h2 className="text-sm font-bold text-white">Odcinki</h2><p className="mt-1 text-[11px] text-slate-500">{episodes.filter((ep) => !ep.published).length} w pracy</p></div>
            <FolderOpen className="h-4 w-4 text-slate-500" />
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {episodes.filter((ep) => !ep.published || showPublishedEpisodes).map((ep) => (
              <div key={ep.id} className={`group flex items-center gap-1 rounded-xl border p-1.5 ${ep.id === episode.id ? 'border-[#ffe600]/40 bg-[#252a31]' : 'border-transparent hover:bg-white/[.04]'}`}>
                <button type="button" onClick={() => { stopPlayback(); onSelectEpisode(ep.id); }} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left" aria-current={ep.id === episode.id ? 'true' : undefined}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ep.id === episode.id ? 'bg-[#ffe600] text-[#171912]' : 'bg-[#202633] text-slate-400'}`}><Film className="h-4 w-4" /></span>
                  <span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-100">{ep.title}</span><span className="mt-1 block text-[10px] text-slate-500">{ep.aspectRatio} · {ep.published ? 'Wydany' : `${ep.scenes.length} scen`}</span></span>
                </button>
                <button type="button" onClick={() => onUpdateEpisode({ ...ep, published: !ep.published, updatedAt: Date.now() })} title={ep.published ? 'Przywróć do odcinków w pracy' : 'Oznacz jako wydany i ukryj'} aria-label={`${ep.published ? 'Przywróć' : 'Oznacz jako wydany'}: ${ep.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-white"><span className="sr-only">{ep.published ? 'Przywróć' : 'Wydany'}</span>{ep.published ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}</button>
              </div>
            ))}
            {episodes.every((ep) => ep.published) && !showPublishedEpisodes && <p className="px-3 py-4 text-xs leading-relaxed text-slate-500">Brak odcinków w pracy. Wydane znajdziesz poniżej.</p>}
          </div>
          <div className="border-t border-[#252a34] p-3">
            {episode.published && !showPublishedEpisodes && <p className="mb-2 text-[10px] text-slate-500">Otwarty odcinek jest oznaczony jako wydany.</p>}
            <button type="button" onClick={() => setShowPublishedEpisodes((v) => !v)} aria-pressed={showPublishedEpisodes} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-400 hover:bg-white/5 hover:text-white"><Archive className="h-4 w-4" /> {showPublishedEpisodes ? 'Ukryj wydane' : 'Pokaż wydane'} <span className="ml-auto text-slate-500">{episodes.filter((ep) => ep.published).length}</span></button>
          </div>
        </aside>
        {/* MOBILE ONLY TAB 'scenes': Scene / Script List (on PC replaced by horizontal multi-track DesktopTimeline at the bottom!) */}
        <aside
          key={mobileSheetTab === 'scenes' ? 'mobile-scenes-open' : 'mobile-scenes-closed'}
          className={`studio-mobile-sheet order-3 min-h-0 flex-1 flex-col bg-[#11141b] lg:!hidden ${
            isFullscreen ? 'hidden' : mobileSheetTab === 'scenes' ? 'flex' : 'hidden'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202533] px-3 py-2 shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Sceny ({episode.scenes.length})
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <button
                onClick={addNarratorCardAfter}
                title="Dodaj szybką scenę narracji do widzów na czystym jednokolorowym tle"
                className="flex items-center gap-1 rounded-lg border border-[#00d8ff]/35 bg-[#00d8ff]/10 px-2 py-1 text-[10px] font-bold text-[#00d8ff] hover:bg-[#00d8ff]/20 active:scale-95 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Narracja
              </button>
              <button
                onClick={() => setSceneTemplatesOpen((v) => !v)}
                aria-expanded={sceneTemplatesOpen}
                title="Wybierz szablon sceny"
                className="flex items-center gap-1 rounded-lg border border-[#ffe600]/30 bg-[#ffe600]/10 px-2 py-1 text-[10px] font-bold text-[#ffe600]"
              ><Sparkles className="h-3 w-3" /> Szablony</button>
              <button
                onClick={addSceneAfter}
                className="flex items-center gap-1 rounded-lg bg-[#232838] px-2.5 py-1 text-[11px] font-bold text-[#ffe600] hover:bg-[#2f364c] active:scale-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Scena
              </button>
            </div>
          </div>
          {sceneTemplatesOpen && <div className="grid grid-cols-3 gap-1 border-b border-[#30394d] p-2">
            {([['talk', '💬', 'Rozmowa'], ['dialogue', '🎭', 'Dwie osoby'], ['reaction', '😲', 'Reakcja']] as const).map(([id, icon, label]) => (
              <button key={id} type="button" onClick={() => addSceneTemplate(id)} className="rounded-lg border border-[#30394d] bg-[#1a202c] p-2 text-center hover:border-[#ffe600]/60"><span className="block text-lg">{icon}</span><span className="text-[10px] font-bold text-slate-200">{label}</span></button>
            ))}
            <p className="col-span-3 text-[10px] text-slate-500">Nowa scena pojawi się po zaznaczonej, bez kopiowania nagrania.</p>
          </div>}
          <div className="flex-1 space-y-2 overflow-y-auto p-2 pb-4">
            {episode.scenes.map((sc, idx) => {
              const ch = characters.find((c) => c.id === sc.speakerId);
              const isSel = sc.id === selectedScene?.id;
              const isLive = activePlaySceneId === sc.id;
              const dur = (sc.audioId && sc.audioDurationSec ? sc.audioDurationSec : sc.durationSec) + sc.pauseAfterSec;
              return (
                <div
                  key={sc.id}
                  onClick={() => {
                    if (!isPlaying) selectSceneAndSnap(sc.id);
                    else startPlayback('episode', sc.id);
                  }}
                  className={`group relative rounded-xl border p-2 transition cursor-pointer ${
                    isLive
                      ? 'border-[#00d8ff] bg-[#00d8ff]/10'
                      : isSel
                      ? 'border-[#ffe600] bg-[#1e2331]'
                      : 'border-transparent bg-[#161a23] hover:border-[#2e3548]'
                  }`}
                >
                  <div className="mb-2"><SceneThumbnail scene={sc} characters={characters} aspect={episode.aspectRatio} /></div>
                  <div className="flex gap-2">
                    <div className="flex flex-col items-center gap-1">
                      <span className="font-mono text-[10px] font-bold text-slate-500">{idx + 1}</span>
                      {ch ? (
                        <CharacterPreview
                          character={ch}
                          size={38}
                          emotion={sc.emotion}
                          bgColor={ch.tagColor}
                          closeup
                          className="rounded-md border border-black/40"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0d0f14] text-[10px] font-black text-[#ffe600] border border-[#ffe600]/40">
                          TXT
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[11px] font-bold text-white">
                          {ch ? ch.name : 'Plansza / Narrator'}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {sc.audioId ? (
                            <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold text-emerald-300" title="Nagrane mikrofonem">
                              🎙️ OK
                            </span>
                          ) : (
                            <span className="rounded bg-slate-700/60 px-1 py-0.5 text-[9px] text-slate-400">
                              demo
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-slate-400">{dur.toFixed(1)}s</span>
                        </div>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs lg:text-[11px] leading-snug text-slate-300">
                        {sc.text || '(pusta kwestia)'}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span className="rounded bg-[#101319] px-1.5 py-0.5 text-[9px] text-slate-400">
                          {EMOTIONS.find((e) => e.id === sc.emotion)?.label.split(' ')[0]}
                        </span>
                        {sc.camera !== 'static' && (
                          <span className="rounded bg-[#101319] px-1.5 py-0.5 text-[9px] text-[#00d8ff]">
                            {sc.camera}
                          </span>
                        )}
                        {sc.muteBgm && (
                          <span className="rounded bg-[#ff3d1f]/20 px-1 py-0.5 text-[9px] text-[#ff7661]" title="Nagła cisza BGM">
                            🔇
                          </span>
                        )}
                      </div>
                    </div>
                    {/* Desktop hover actions */}
                    <div
                      className="hidden lg:group-hover:flex flex-col justify-center gap-0.5 pl-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button onClick={() => moveScene(idx, -1)} className="rounded p-0.5 text-slate-400 hover:bg-[#2a3144] hover:text-white" title="W górę">
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button onClick={() => duplicateScene(sc)} className="rounded p-0.5 text-slate-400 hover:bg-[#2a3144] hover:text-white" title="Duplikuj">
                        <Copy className="h-3 w-3" />
                      </button>
                      <button onClick={() => moveScene(idx, 1)} className="rounded p-0.5 text-slate-400 hover:bg-[#2a3144] hover:text-white" title="W dół">
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      {episode.scenes.length > 1 && (
                        <button onClick={() => deleteScene(sc)} className="rounded p-0.5 text-slate-500 hover:bg-red-500/20 hover:text-red-400" title="Usuń">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Mobile always-visible touch action bar on active scene */}
                  {isSel && (
                    <div
                      className="mt-2 flex lg:hidden items-center justify-between gap-1 border-t border-[#2c3347] pt-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => {
                          setInspectorTab('voice');
                          setMobileSheetTab('voice');
                        }}
                        className="flex items-center gap-1 rounded-lg bg-[#ff3d1f] px-2.5 py-1 text-[10px] font-extrabold text-white active:scale-95"
                      >
                        <Mic className="h-3 w-3" /> Nagraj / Edytuj
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => moveScene(idx, -1)}
                          disabled={idx === 0}
                          className="rounded-lg bg-[#141822] p-1.5 text-slate-200 disabled:opacity-30 active:scale-95"
                          aria-label="Przesuń w górę"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => moveScene(idx, 1)}
                          disabled={idx === episode.scenes.length - 1}
                          className="rounded-lg bg-[#141822] p-1.5 text-slate-200 disabled:opacity-30 active:scale-95"
                          aria-label="Przesuń w dół"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => duplicateScene(sc)}
                          className="rounded-lg bg-[#141822] p-1.5 text-slate-200 active:scale-95"
                          aria-label="Duplikuj"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {episode.scenes.length > 1 && (
                          <button
                            onClick={() => deleteScene(sc)}
                            className="rounded-lg bg-red-500/15 p-1.5 text-red-400 active:scale-95"
                            aria-label="Usuń scenę"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* BIG LEFT STAGE (Desktop lg:col-span-8!) / PINNED TOP STAGE (Mobile): Live Canvas + Transport */}
        <section className="studio-stage order-1 lg:order-1 lg:h-full flex shrink-0 lg:shrink lg:min-h-0 flex-col bg-[#0a0c10]">
          {/* Canvas viewport — compact pinned height on phone, full flex on desktop, OR clean non-overlapping fullscreen theater! */}
          <div
            ref={fsContainerRef}
            onMouseMove={() => {
              if (isFullscreen) bumpFsHud(true);
            }}
            className={
              isFullscreen
                ? 'fixed inset-0 z-[80] flex h-[100dvh] w-screen flex-col bg-black select-none overflow-hidden'
                  : 'studio-stage-preview relative flex h-[30dvh] min-h-[168px] max-h-[280px] lg:h-auto lg:min-h-0 lg:max-h-none lg:flex-1 items-center justify-center p-2 lg:p-3 overflow-hidden group'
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
              {!isFullscreen && !isPlaying && selectedScene && (
                <div className="absolute left-3 top-3 z-10 flex max-w-[90%] flex-wrap gap-1 rounded-xl border border-white/10 bg-[#10151e]/95 p-1 shadow-lg">
                  {([['none', 'Podgląd'], ['speaker', '↖ Postać'], ['prop', '↖ Rekwizyt']] as const).map(([mode, label]) => (
                    <button key={mode} type="button" onClick={() => setStageEdit(mode)} disabled={mode === 'speaker' ? selectedScene.speakerId === 'narrator' : mode === 'prop' ? !selectedScene.prop || selectedScene.prop.id === 'none' : false} aria-pressed={stageEdit === mode} className={`rounded-lg px-2 py-1.5 text-[10px] font-bold disabled:opacity-35 ${stageEdit === mode ? 'bg-[#ffe600] text-[#101319]' : 'text-slate-300 hover:bg-white/10'}`}>{label}</button>
                  ))}
                  {stageEdit === 'speaker' && selectedScene.speakerPosition && <button type="button" onClick={() => updateScene(selectedScene.id, { speakerPosition: undefined })} className="rounded-lg px-2 text-[10px] text-slate-300 hover:text-white">Reset pozycji</button>}
                  {stageEdit !== 'none' && <span className="self-center px-1 text-[10px] text-slate-300">{selectedScene.camera !== 'static' ? 'Ustaw kamerę statyczną, aby przesuwać' : stageEdit === 'prop' && selectedScene.prop?.anchor && selectedScene.prop.anchor !== 'free' ? 'Wybierz „W powietrzu” w Rekwizytach' : stageEdit === 'speaker' ? 'Wskaż miejsce stóp postaci' : 'Wskaż środek rekwizytu'}</span>}
                  {stageEdit !== 'none' && selectedScene.camera !== 'static' && <button type="button" onClick={() => updateScene(selectedScene.id, { camera: 'static' })} className="rounded-lg bg-[#00d8ff]/15 px-2 py-1 text-[10px] font-bold text-[#00d8ff]">Ustaw statyczną</button>}
                  {stageEdit === 'prop' && selectedScene.prop && selectedScene.prop.anchor && selectedScene.prop.anchor !== 'free' && selectedScene.camera === 'static' && <button type="button" onClick={() => updateScene(selectedScene.id, { prop: { ...selectedScene.prop!, anchor: 'free' } })} className="rounded-lg bg-[#00d8ff]/15 px-2 py-1 text-[10px] font-bold text-[#00d8ff]">Odłącz rekwizyt</button>}
                </div>
              )}
              {!isFullscreen && !isPlaying && selectedScene && <div className="absolute bottom-2 left-2 z-10 flex max-w-[95%] gap-1 overflow-x-auto rounded-lg bg-[#10151e]/90 p-1" aria-label="Elementy sceny">
                {selectedScene.speakerId !== 'narrator' && <button type="button" onClick={() => focusElement('speaker')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">{characters.find(c => c.id === selectedScene.speakerId)?.name ?? 'Postać'}</button>}
                {selectedScene.extras.map((ex, i) => <button key={i} type="button" onClick={() => focusElement(`extra-${i}`)} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">{characters.find(c => c.id === ex.characterId)?.name ?? 'Postać'}</button>)}
                {selectedScene.prop && selectedScene.prop.id !== 'none' && <button type="button" onClick={() => focusElement('prop')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">Rekwizyt</button>}
                <button type="button" onClick={() => focusElement('text')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">Tekst</button>
                <button type="button" onClick={() => focusElement('background')} className="rounded px-2 py-1 text-[10px] text-white hover:bg-white/15">Tło</button>
              </div>}
              {dragGuide && <div className="pointer-events-none fixed z-[90] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ffe600] bg-[#ffe600]/30 h-7 w-7 shadow-lg" style={{ left: dragGuide.x, top: dragGuide.y }} />}
              <canvas
                ref={stageCanvasRef}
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
                  if (isFullscreen || isPlaying || stageEdit === 'none' || !selectedScene || selectedScene.camera !== 'static') return;
                  if (stageEdit === 'speaker' && selectedScene.speakerId === 'narrator') return;
                  if (stageEdit === 'prop' && (!selectedScene.prop || selectedScene.prop.id === 'none' || (selectedScene.prop.anchor && selectedScene.prop.anchor !== 'free'))) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragTargetRef.current = { sceneId: selectedScene.id, mode: stageEdit, pointerId: e.pointerId };
                  setDragGuide({ x: e.clientX, y: e.clientY });
                }}
                onPointerMove={(e) => { if (dragTargetRef.current?.pointerId === e.pointerId) setDragGuide({ x: e.clientX, y: e.clientY }); }}
                onPointerUp={(e) => {
                  const drag = dragTargetRef.current;
                  if (!drag || drag.pointerId !== e.pointerId) return;
                  dragTargetRef.current = null;
                  setDragGuide(null);
                  if (!selectedScene || drag.sceneId !== selectedScene.id || isPlaying || isFullscreen) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                  lastUndoPushRef.current = { ts: 0, key: '' };
                  if (drag.mode === 'speaker') updateScene(selectedScene.id, { speakerPosition: { x, y } });
                  else if (selectedScene.prop && (!selectedScene.prop.anchor || selectedScene.prop.anchor === 'free')) updateScene(selectedScene.id, { prop: { ...selectedScene.prop, x, y, anchor: 'free' } });
                }}
                onPointerCancel={() => { dragTargetRef.current = null; setDragGuide(null); }}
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
                className="tablet-inspector-toggle absolute right-3 top-3 z-20 hidden items-center gap-1.5 rounded-lg border border-white/15 bg-[#111722]/90 px-3 py-2 text-[11px] font-extrabold text-white shadow-lg backdrop-blur hover:border-[#00d8ff] hover:text-[#8ceeff] cursor-pointer"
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
                className="lg:hidden rounded-lg border border-[#2d3446] bg-[#1b1f29] p-1.5 text-slate-200 disabled:opacity-30 active:scale-95"
                aria-label="Poprzednia scena"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                disabled={loadingAudio}
                onClick={() => startPlayback('episode', undefined, 0)}
                title="Od początku (0:00)"
                aria-label="Od początku"
                className="rounded-xl border border-[#2d3446] bg-[#1b1f29] p-1.5 lg:p-2 text-slate-300 hover:border-[#ffe600] hover:text-white active:scale-95 cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                disabled={loadingAudio}
                onClick={() => (isPlaying && playMode === 'episode' ? stopPlayback(false) : resumeOrPlayEpisode())}
                title="Spacja: Graj / Pauza dokładnie w tym miejscu"
                className={`flex items-center gap-1.5 rounded-xl px-3 lg:px-3.5 py-1.5 lg:py-2 text-xs font-extrabold transition active:scale-95 cursor-pointer ${
                  isPlaying && playMode === 'episode'
                    ? 'bg-[#ff3d1f] text-white'
                    : 'bg-[#ffe600] text-[#0e1014] hover:bg-[#ffed4a]'
                }`}
              >
                {isPlaying && playMode === 'episode' ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" /> Pauza
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span className="hidden sm:inline">{loadingAudio ? 'Ładuję...' : 'Graj / Wznów'}</span>
                    <span className="sm:hidden">{loadingAudio ? '...' : 'Graj'}</span>
                  </>
                )}
              </button>
              <button
                disabled={loadingAudio || !selectedScene}
                onClick={() => (isPlaying && playMode === 'scene' ? stopPlayback(false) : startPlayback('scene'))}
                className={`flex items-center gap-1 rounded-xl border px-2.5 lg:px-3 py-1.5 lg:py-2 text-xs font-bold transition active:scale-95 cursor-pointer ${
                  isPlaying && playMode === 'scene'
                    ? 'border-[#00d8ff] bg-[#00d8ff] text-[#0e1014]'
                    : 'border-[#2d3446] bg-[#1b1f29] text-slate-200 hover:border-[#00d8ff]'
                }`}
              >
                <Play className="h-3 w-3 fill-current" />
                <span className="hidden sm:inline">Ta scena</span>
                <span className="sm:hidden">Scena</span>
              </button>
              <button
                onClick={goNextScene}
                disabled={selectedSceneIndex >= episode.scenes.length - 1}
                className="lg:hidden rounded-lg border border-[#2d3446] bg-[#1b1f29] p-1.5 text-slate-200 disabled:opacity-30 active:scale-95"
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
                className="rounded-lg border border-[#2d3446] bg-[#1b1f29] p-1.5 text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] active:scale-95 cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Visual Timeline Strip (mobile only — on PC replaced by full-width multi-track DesktopTimeline at bottom!) + compact BGM bar on desktop */}
          <div className="space-y-2 border-t border-[#202533] bg-[#101319] px-2.5 lg:px-3 py-1.5 lg:py-1.5">
            <div className="relative flex lg:hidden h-6 w-full overflow-hidden rounded-lg border border-[#252b38] bg-[#0b0d12]">
              {introDur > 0 && (
                <div
                  style={{ width: `${(introDur / estTimeline.total) * 100}%` }}
                  className="flex items-center justify-center border-r border-black/50 bg-[#272c3a] text-[8px] lg:text-[9px] font-bold text-[#ffe600] truncate px-0.5"
                  title="Intro ODLOTek"
                >
                  IN
                </div>
              )}
              {estTimeline.segments.map((seg, i) => {
                const sc = episode.scenes[i];
                const ch = characters.find((c) => c.id === sc.speakerId);
                const isSel = sc.id === selectedScene?.id;
                const widthPct = Math.max(1.5, (seg.dur / estTimeline.total) * 100);
                return (
                  <button
                    key={seg.id}
                    onClick={() => {
                      selectSceneAndSnap(sc.id);
                      if (isPlaying) startPlayback('episode', sc.id);
                    }}
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: ch ? `${ch.tagColor}30` : '#252a38',
                      borderBottomColor: ch?.tagColor ?? '#ffe600',
                    }}
                    className={`relative flex h-full flex-col items-center justify-center border-r border-black/60 border-b-[3px] px-0.5 text-[8px] lg:text-[9px] font-bold transition cursor-pointer ${
                      isSel ? 'ring-2 ring-inset ring-[#ffe600] brightness-125' : 'hover:brightness-110'
                    }`}
                    title={`#${i + 1} ${ch?.name ?? 'Narrator'}: ${sc.text}`}
                  >
                    <span className="text-white/90">{i + 1}</span>
                    {sc.audioId && <span className="hidden lg:block h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                  </button>
                );
              })}
              {outroDur > 0 && (
                <div
                  style={{ width: `${(outroDur / estTimeline.total) * 100}%` }}
                  className="flex items-center justify-center bg-[#272c3a] text-[8px] lg:text-[9px] font-bold text-[#ff3d1f] truncate px-0.5"
                  title="Outro ODLOTek"
                >
                  OUT
                </div>
              )}
              {/* Moving playhead line (updated directly via ref for zero React lag!) */}
              {isPlaying && playMode === 'episode' && totalPlayDur > 0 && (
                <div
                  ref={playheadLineRef}
                  style={{ left: `${Math.min(100, (playheadRef.current / totalPlayDur) * 100)}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_#00d8ff]"
                />
              )}
            </div>

          </div>
        </section>

        {/* MOBILE 4-TAB TOOL SWITCHER (right under the pinned canvas stage!) */}
        <div className="order-2 lg:hidden shrink-0 flex gap-1 overflow-x-auto border-y border-[#242936] bg-[#14171e] p-1" aria-label="Narzędzia sceny">
          {([
            ['scenes', `Sceny (${episode.scenes.length})`, ListVideo],
            ['voice', 'Głos', Mic],
            ['scene', 'Postacie', Users],
            ['motion', 'Animacja', Sparkles],
            ['background', 'Tło', Image],
            ['fx', 'Kamera', Camera],
            ['props', 'Rekwizyty', Package],
            ['sound', 'Dźwięk', Music],
          ] as const).map(([id, label, Icon]) => {
            const active = mobileSheetTab === id;
            return (
              <button
                key={id}
                aria-pressed={active}
                onClick={() => {
                  setFocusedElement(null);
                  setMobileSheetTab(id);
                  if (id !== 'scenes') setInspectorTab(id);
                }}
                className={`flex min-w-[72px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-[10px] font-extrabold transition active:scale-95 cursor-pointer ${
                  active
                    ? 'bg-[#ffe600] text-[#0e1014]'
                    : 'bg-[#1b1f29]/60 text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* RIGHT (Desktop) / TABS 'voice' | 'scene' | 'fx' (Mobile): Scene Inspector (hidden during fullscreen to save GPU/RAM!) */}
        <aside
          className={`studio-tablet-inspector order-3 min-h-0 flex-1 lg:flex-none lg:h-full flex-col bg-[#11141b] lg:border-l lg:border-[#242936] ${
            isFullscreen ? 'hidden' : mobileSheetTab !== 'scenes' ? 'flex' : 'hidden lg:flex'
          } ${tabletInspectorOpen ? 'studio-tablet-inspector-open' : ''}`}
        >
          {tabletInspectorOpen && (
            <button
              type="button"
              onClick={() => setTabletInspectorOpen(false)}
              className="tablet-inspector-close absolute right-2 top-2 z-30 hidden h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#111722]/95 text-slate-200 hover:border-[#ff3d1f] hover:text-white cursor-pointer"
              aria-label="Zamknij panel edycji"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {/* Horizontal, collapsible tools */}
          <div className="hidden lg:block shrink-0 border-b border-[#252a34] bg-[#101318]">
            <button type="button" onClick={() => setToolsOpen(v => !v)} aria-expanded={toolsOpen} className="flex w-full items-center justify-between px-3 py-2 text-xs font-bold text-slate-300 hover:text-white"><span>Narzędzia</span><ChevronDown className={`h-4 w-4 transition-transform duration-300 ${toolsOpen ? 'rotate-180' : ''}`} /></button>
            <div className={`studio-tools-drawer ${toolsOpen ? 'is-open' : ''}`} aria-hidden={!toolsOpen} inert={!toolsOpen}><div className="studio-tools-inner"><div className="flex gap-1 overflow-x-auto px-2 pb-2" aria-label="Narzędzia sceny">
              {([['voice', 'Tekst', Mic], ['scene', 'Postacie', Users], ['motion', 'Animacja', Sparkles], ['background', 'Tło', Image], ['fx', 'Kamera', Camera], ['props', 'Rekwizyty', Package], ['sound', 'Dźwięk', Music]] as const).map(([id, label, Icon]) => (
                <button key={id} type="button" onClick={() => { setFocusedElement(null); setInspectorTab(id); }} aria-pressed={inspectorTab === id} title={label} className={`flex shrink-0 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[9px] font-bold transition ${inspectorTab === id ? 'bg-[#ffe600] text-[#0e1014]' : 'text-slate-400 hover:bg-[#1e2330] hover:text-white'}`}><Icon className="h-4 w-4" /><span>{label}</span></button>
              ))}
            </div></div></div>
          </div>

          {selectedScene && (
            <div key={`${selectedScene.id}-${inspectorTab}-${focusedElement ?? 'all'}`} className="studio-inspector-reveal min-w-0 flex-1 space-y-4 overflow-y-auto p-4 lg:p-5 pb-8">
              <div className="flex items-center justify-between border-b border-white/[.06] pb-4">
                <div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-500">Scena {selectedSceneIndex + 1}</p><h2 className="mt-1 text-base font-bold text-white">{focusedElement === 'speaker' ? (characters.find(c => c.id === selectedScene.speakerId)?.name ?? 'Postać') : focusedElement?.startsWith('extra-') ? (characters.find(c => c.id === selectedScene.extras[Number(focusedElement.slice(6))]?.characterId)?.name ?? 'Postać') : ({ voice: 'Tekst i głos', scene: 'Postacie', motion: 'Animacja', background: 'Tło', fx: 'Kamera', props: 'Rekwizyty', sound: 'Dźwięk' } as const)[inspectorTab]}</h2></div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${selectedScene.audioId ? 'bg-emerald-500/10 text-emerald-300' : 'bg-white/5 text-slate-400'}`}>{selectedScene.audioId ? 'Nagrano' : 'Demo'}</span>
              </div>
              {/* TAB 1: VOICE & SCRIPT */}
              {inspectorTab === 'voice' && (
                <>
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
                            voiceEffects: ch ? cloneVoicePreset(ch.defaultVoicePreset) : selectedScene.voiceEffects,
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

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold uppercase text-slate-400">
                        Tekst sceny
                      </label>
                      {selectedScene.muteBgm && (
                        <span className="rounded bg-[#ff3d1f]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#ff7661]">
                          🔇 Nagła cisza BGM
                        </span>
                      )}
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

                  {/* MICROPHONE RECORDER CARD */}
                  <div className="space-y-2.5 rounded-xl border border-[#2d3446] bg-[#161a24] p-3">
                    <div className="flex items-center justify-between"><span className="text-sm font-semibold text-white">Nagranie</span></div>
                    <details className="text-xs text-slate-400"><summary className="cursor-pointer">Opcje mikrofonu</summary><div className="mt-2 space-y-2">                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <Mic className="h-4 w-4 text-[#ff3d1f]" />
                        Twój mikrofon (auto lip-sync!)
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
                              onClick={handlePreviewProcessedVoice}
                              disabled={testingVoice}
                              className="flex items-center gap-1 rounded bg-[#00d8ff] px-2 py-0.5 font-bold text-[#0e1014] cursor-pointer"
                            >
                              <Volume2 className="h-3 w-3" /> {testingVoice ? 'Gra...' : 'Odsłuchaj FX'}
                            </button>
                            <button
                              onClick={handleAutoTrimCurrentScene}
                              className="flex items-center gap-0.5 rounded bg-[#1e2330] px-1.5 py-0.5 text-slate-200 hover:bg-[#2a3245] hover:text-[#ffe600] cursor-pointer"
                              title="Automatycznie przytnij pustą ciszę na początku i końcu tego nagrania"
                            >
                              <Scissors className="h-3 w-3" /> Cisza
                            </button>
                            <button
                              onClick={handleDownloadProcessedWav}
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

                  {/* VOICE CHANGER / DSP */}
                  <details className="rounded-xl border border-white/[.07] bg-white/[.02] p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-300">Efekty głosu</summary>
                  <div className="mt-3 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#00d8ff]">
                      <Sliders className="h-3.5 w-3.5" />
                      Zmieniacz głosu & obróbka YouTube
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(VOICE_PRESETS) as VoicePresetId[]).map((pid) => (
                        <button
                          key={pid}
                          onClick={() => updateScene(selectedScene.id, { voiceEffects: cloneVoicePreset(pid) })}
                          className={`rounded-lg px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                            selectedScene.voiceEffects.presetId === pid
                              ? 'bg-[#00d8ff] text-[#0e1014]'
                              : 'bg-[#101319] text-slate-300 hover:bg-[#222838]'
                          }`}
                          title={VOICE_PRESETS[pid].desc}
                        >
                          {VOICE_PRESETS[pid].label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-[10px] text-slate-400">
                      <div>
                        <span>
                          Ton (bez przyspieszania):{' '}
                          <strong className="text-white">
                            {selectedScene.voiceEffects.pitchSemitones > 0 ? '+' : ''}
                            {selectedScene.voiceEffects.pitchSemitones} st
                          </strong>
                        </span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={selectedScene.voiceEffects.pitchSemitones}
                          onChange={(e) => updateVoiceFx({ pitchSemitones: Number(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <span>
                          Prędkość: <strong className="text-white">{selectedScene.voiceEffects.speed.toFixed(2)}×</strong>
                        </span>
                        <input
                          type="range"
                          min={0.7}
                          max={1.45}
                          step={0.02}
                          value={selectedScene.voiceEffects.speed}
                          onChange={(e) => updateVoiceFx({ speed: Number(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <span>Echo: {Math.round(selectedScene.voiceEffects.echoAmount * 100)}%</span>
                        <input
                          type="range"
                          min={0}
                          max={0.8}
                          step={0.04}
                          value={selectedScene.voiceEffects.echoAmount}
                          onChange={(e) => updateVoiceFx({ echoAmount: Number(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <span>Pogłos (myśli): {Math.round(selectedScene.voiceEffects.reverbAmount * 100)}%</span>
                        <input
                          type="range"
                          min={0}
                          max={0.8}
                          step={0.04}
                          value={selectedScene.voiceEffects.reverbAmount}
                          onChange={(e) => updateVoiceFx({ reverbAmount: Number(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
                      <select
                        value={selectedScene.voiceEffects.filterMode}
                        onChange={(e) => updateVoiceFx({ filterMode: e.target.value as VoiceFilterMode })}
                        className="rounded-md border border-[#2d3446] bg-[#101319] px-2 py-1 text-[10px] text-white"
                      >
                        <option value="none">Filtr: Czysty głos</option>
                        <option value="phone">Filtr: Telefon</option>
                        <option value="megaphone">Filtr: Megafon</option>
                        <option value="radio">Filtr: Stare radio</option>
                        <option value="muffled">Filtr: Zza ściany</option>
                      </select>
                      <label className="flex items-center gap-1 cursor-pointer" title="Adaptacyjny expander — wycisza szum pokoju i wentylatora bez ucinania cichych spółgłosek">
                        <input
                          type="checkbox"
                          checked={selectedScene.voiceEffects.noiseGate}
                          onChange={(e) => updateVoiceFx({ noiseGate: e.target.checked })}
                          className="accent-[#ffe600]"
                        />
                        Odszumianie
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer" title="Dwustopniowy kompresor YouTube + wyrównanie głośności między scenami">
                        <input
                          type="checkbox"
                          checked={selectedScene.voiceEffects.compressor}
                          onChange={(e) => updateVoiceFx({ compressor: e.target.checked })}
                          className="accent-[#ffe600]"
                        />
                        Kompresor
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer" title="Radiowe EQ: filtr 82 Hz, ciepło 148 Hz, wycięcie dudnienia pokoju 315 Hz, wyrazistość 3.3 kHz i air 10 kHz">
                        <input
                          type="checkbox"
                          checked={selectedScene.voiceEffects.studioEnhance !== false}
                          onChange={(e) => updateVoiceFx({ studioEnhance: e.target.checked })}
                          className="accent-emerald-400"
                        />
                        Studio EQ
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer" title="Dynamicznie łagodzi ostre polskie s / ś / sz / c z mikrofonów pojemnościowych USB">
                        <input
                          type="checkbox"
                          checked={selectedScene.voiceEffects.deEsser !== false}
                          onChange={(e) => updateVoiceFx({ deEsser: e.target.checked })}
                          className="accent-emerald-400"
                        />
                        De-esser
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedScene.voiceEffects.subLayer}
                          onChange={(e) => updateVoiceFx({ subLayer: e.target.checked })}
                          className="accent-[#ff3d1f]"
                        />
                        Sub-bas
                      </label>
                    </div>

                    {/* Batch studio tools for already-recorded episodes (1-click, Ctrl+Z undoable!) */}
                    {episode.scenes.some((s) => Boolean(s.audioId)) && (
                      <div className="grid grid-cols-2 gap-1.5 border-t border-[#252a38] pt-2">
                        <button
                          type="button"
                          onClick={() => handleApplyStudioMasteringToEpisode('studio_pro')}
                          className="flex items-center justify-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-1.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                          title="Włącza mastering Studio Pro (Fifine Q6) dla wszystkich scen, zachowując własne tony postaci (np. +1/+2 st)"
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          Studio Pro (cały odc.)
                        </button>
                        <button
                          type="button"
                          disabled={batchTrimming}
                          onClick={handleAutoTrimAllScenes}
                          className="flex items-center justify-center gap-1 rounded-lg border border-[#00d8ff]/35 bg-[#00d8ff]/10 px-2 py-1.5 text-[10px] font-bold text-[#7ceeff] hover:bg-[#00d8ff]/20 disabled:opacity-50 cursor-pointer"
                          title="Automatycznie przycina pustą ciszę przed i po kwestii we wszystkich nagranych scenach (Ctrl+Z cofa!)"
                        >
                          <Scissors className="h-3 w-3 shrink-0" />
                          {batchTrimming ? 'Przycinam...' : 'Auto-trim ciszy (odc.)'}
                        </button>
                      </div>
                    )}
                  </div>
                  </details>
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
                  {selectedScene.speakerId === 'narrator' && <p className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200">To plansza narratora — poza i emocja będą widoczne po wybraniu postaci w panelu Głos i tekst.</p>}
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

                  {/* Extra listeners */}
                  {focusedElement !== 'speaker' && <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#161a24] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        Słuchacze w kadrze ({selectedScene.extras.length}/2)
                      </span>
                      {!focusedElement && selectedScene.extras.length < 2 && (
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
                        </div>
                      );
                    })()}
                  </div>

                </>
              )}

              {inspectorTab === 'sound' && (
                <>
                  <div className="rounded-xl border border-[#30394d] bg-[#1a202c] p-3 text-xs leading-relaxed text-slate-300">Muzykę całego odcinka ustawisz pod podglądem. Tutaj możesz wyciszyć ją w wybranej scenie.</div>
                  {/* Dramatic sudden silence toggle */}
                  <label className="flex items-center justify-between gap-2 rounded-xl border border-[#252a38] bg-[#161a24] px-3 py-2.5 text-xs text-slate-200 cursor-pointer">
                    <div>
                      <span className="font-bold text-white">🔇 Nagła cisza (wycisz muzykę BGM)</span>
                      <span className="block text-[10px] text-slate-400">
                        Idealne na dramatyczny szept albo niezręczną puentę!
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedScene.muteBgm)}
                      onChange={(e) => updateScene(selectedScene.id, { muteBgm: e.target.checked || undefined })}
                      className="h-4 w-4 accent-[#ff3d1f] shrink-0"
                    />
                  </label>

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
          onLayoutChange={handleTimelineLayoutChange}
          onSelectScene={(id) => {
            selectSceneAndSnap(id);
            if (isPlaying) startPlayback('episode', id);
          }}
          onSelectSceneAudio={(id) => {
            selectSceneAndSnap(id);
            setInspectorTab('voice');
          }}
          onOpenTeleprompter={(sceneId) => {
            stopPlayback();
            setTeleprompterStartId(sceneId ?? selectedScene?.id);
            setTeleprompterOpen(true);
          }}
          onScrubSec={(sec, commit) => scrubToSec(sec, commit)}
          onAddScene={addSceneAfter}
          onAddNarratorCard={addNarratorCardAfter}
          onAddSceneTemplate={addSceneTemplate}
          onDuplicateScene={duplicateScene}
          onDeleteScene={deleteScene}
          onReorderScene={reorderScene}
          onUndo={handleUndo}
          onRedo={handleRedo}
        />
      )}

      {/* Floating undo / reorder feedback toast */}
      {undoToast && (
        <div className="pointer-events-none fixed bottom-20 lg:bottom-[215px] left-1/2 -translate-x-1/2 z-50 rounded-full border border-[#ffe600]/45 bg-[#121620]/95 px-4 py-1.5 text-xs font-extrabold text-[#ffe600] shadow-xl">
          {undoToast}
        </div>
      )}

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

      {/* PC Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          onClick={() => setShortcutsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#2d3548] bg-[#141822] p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#ffe600]" />
                Skróty klawiszowe PC
              </h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-xs">
              {[
                ['Spacja', 'Odtwórz / Pauza od bieżącej sceny'],
                ['← / →', 'Poprzednia / następna scena'],
                ['Ctrl + Z', 'Cofnij ostatnią zmianę (do 45 kroków)'],
                ['Ctrl + Shift + Z', 'Ponów cofniętą zmianę'],
                ['T', 'Otwórz tryb Telepromptera (szybkie nagrywanie)'],
                ['R', 'Nagraj / Stop mikrofon dla wybranej sceny'],
                ['N', 'Dodaj nową scenę po aktywnej'],
                ['D', 'Duplikuj aktywną scenę'],
                ['Shift + Delete', 'Usuń aktywną scenę (można cofnąć Ctrl+Z)'],
                ['F', 'Pełny ekran (Esc zamyka)'],
                ['Kółko myszy', 'Przewijanie poziome na timeline (Ctrl + kółko = zoom)'],
                ['?', 'Pokaż / ukryj tę listę skrótów'],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#10131b] px-3 py-1.5 border border-[#202636]"
                >
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="shrink-0 rounded-md border border-[#313a50] bg-[#1c2231] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#ffe600]">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        episode={episode}
        characters={characters}
        branding={branding}
        thumbnailConfig={thumbnailConfig}
        selectedSceneId={selectedScene?.id}
        onCreateShortEpisode={onCreateEpisode}
      />
    </div>
  );
};
