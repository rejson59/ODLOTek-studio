import { MONTE_EPISODE_ID } from '../lib/monteTrailer';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Film,
  Flame,
  Gauge,
  Instagram,
  Leaf,
  Loader2,
  Megaphone,
  Rocket,
  Scissors,
  Sparkles,
  Square,
  X,
  Youtube,
} from 'lucide-react';
import type { BrandingConfig, CharacterConfig, Episode, ThumbnailConfig } from '../types/studio';
import { getDaysUntilTikTokRename, getSocials } from '../data/socials';
import {
  buildPublishKit,
  buildSceneTimings,
  createShortEpisodeFromRange,
  generateSubtitlesFile,
  suggestShortRange,
  triggerTextDownload,
  type RangeSlice,
} from '../lib/publishKit';
import { altSubtitleFilename, buildAltSubtitleFile, resolveAltLanguage } from '../lib/altLanguage';
import { exportEpisodeVideo, type ExportResult, type ExportThermalMode } from '../lib/videoExporter';
import { TikTokPartsPanel } from './TikTokPartsPanel';
import { TeaserMakerPanel } from './TeaserMakerPanel';
import { useConfirm } from './ConfirmDialog';

interface ExportModalProps {
  trailerOnly?: boolean;
  initialClip?: boolean;
  open: boolean;
  onClose: () => void;
  episode: Episode;
  characters: CharacterConfig[];
  branding?: BrandingConfig;
  thumbnailConfig?: ThumbnailConfig;
  selectedSceneId?: string;
  onCreateShortEpisode?: (shortEp: Episode) => void;
  /**
   * Zakładka, na której modal ma się otworzyć. Bez tego lista odcinków
   * musiała otworzyć Eksport i kazać użytkownikowi klikać dalej, żeby
   * trafić w zwiastun 9:16 — trzy kliknięcia na jedną czynność.
   */
  initialTab?: 'render' | 'teaser' | 'parts' | 'publish';
}

type ModalTab = 'render' | 'teaser' | 'parts' | 'publish';
type SocialPlatform = 'youtube' | 'tiktok' | 'instagram';

const THERMAL_STORAGE_KEY = 'odlotek_v1_export_thermal';
const ON_TWOS_STORAGE_KEY = 'odlotek_v1_export_ontwos';
const CHECKLIST_PREFIX = 'odlotek_v1_pubcheck_';

const CHECKLIST_ITEMS: Array<{ id: string; label: string }> = [
  { id: 'mp4', label: 'Wyrenderowano i sprawdzono MP4' },
  { id: 'thumb', label: 'Pobrano miniaturę PNG' },
  { id: 'srt', label: 'Pobrano napisy .SRT (pod YouTube CC / SEO)' },
  { id: 'yt', label: 'Wrzucono na YouTube' },
  { id: 'tt', label: 'Wrzucono klip na TikToka' },
  { id: 'ig', label: 'Wrzucono Rolkę na Instagrama' },
];

function loadSavedThermal(): ExportThermalMode {
  try {
    const v = localStorage.getItem(THERMAL_STORAGE_KEY);
    if (v === 'quiet' || v === 'balanced' || v === 'turbo') return v;
  } catch {}
  return 'balanced';
}

function loadSavedOnTwos(): boolean {
  try {
    return localStorage.getItem(ON_TWOS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function loadChecklist(episodeId: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`${CHECKLIST_PREFIX}${episodeId}`);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function fmtElapsed(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m} min ${rem < 10 ? '0' : ''}${rem} s`;
}

function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'odlotek-odcinek'
  );
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  episode,
  characters,
  branding,
  thumbnailConfig,
  selectedSceneId,
  onCreateShortEpisode,
  initialTab,
  trailerOnly = false,
  initialClip = false,
}) => {
  const [modalTab, setModalTab] = useState<ModalTab>(initialTab ?? 'render');
  useEffect(() => { if (open) setModalTab(initialTab ?? 'render'); }, [open, initialTab]);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [platform, setPlatform] = useState<SocialPlatform>('youtube');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [srtSpeakerNames, setSrtSpeakerNames] = useState(false);

  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [thermalMode, setThermalMode] = useState<ExportThermalMode>(loadSavedThermal);
  const [onTwos, setOnTwos] = useState<boolean>(loadSavedOnTwos);
  const [preferMp4, setPreferMp4] = useState(true);
  const [includeDemoAudio, setIncludeDemoAudio] = useState(!trailerOnly);

  // Scene range (optional partial export / Short slicer)
  const [useRange, setUseRange] = useState(false);
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(Math.max(0, episode.scenes.length - 1));
  const [rangeIntro, setRangeIntro] = useState(false);
  const [rangeOutro, setRangeOutro] = useState(false);

  useEffect(() => {
    if (open && initialClip) {
      setUseRange(true); setRangeStart(0); setRangeEnd(suggestShortRange(episode, 0).endIdx);
      setRangeIntro(false); setRangeOutro(true);
    }
  }, [open, initialClip, episode.id]);

  const [exporting, setExporting] = useState(false);
  const [partsBusy, setPartsBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [hwAccel, setHwAccel] = useState<boolean | undefined>(undefined);
  const [latencyMode, setLatencyMode] = useState<LatencyMode | undefined>(undefined);
  const [fpsRate, setFpsRate] = useState<number | undefined>(undefined);
  const [realtimeFactor, setRealtimeFactor] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [resultIsTrailer, setResultIsTrailer] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => loadChecklist(episode.id));

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const lastIdx = Math.max(0, episode.scenes.length - 1);
    setRangeStart((prev) => Math.min(prev, lastIdx));
    setRangeEnd((prev) => Math.min(Math.max(prev, 0), lastIdx));
    setChecklist(loadChecklist(episode.id));
  }, [episode.id, episode.scenes.length]);

  useEffect(() => {
    try {
      localStorage.setItem(THERMAL_STORAGE_KEY, thermalMode);
    } catch {}
  }, [thermalMode]);

  useEffect(() => {
    try {
      localStorage.setItem(ON_TWOS_STORAGE_KEY, onTwos ? '1' : '0');
    } catch {}
  }, [onTwos]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const activeRange: RangeSlice | undefined = useMemo(() => {
    if (!useRange || episode.scenes.length === 0) return undefined;
    const s = Math.max(0, Math.min(episode.scenes.length - 1, rangeStart));
    const e = Math.max(s, Math.min(episode.scenes.length - 1, rangeEnd));
    return {
      startIdx: s,
      endIdx: e,
      includeIntro: rangeIntro,
      includeOutro: rangeOutro,
    };
  }, [useRange, episode.scenes.length, rangeStart, rangeEnd, rangeIntro, rangeOutro]);

  const timingSummary = useMemo(
    () => buildSceneTimings(episode, activeRange),
    [episode, activeRange]
  );

  const publishKit = useMemo(
    () => buildPublishKit(episode, branding, activeRange),
    [episode, branding, activeRange]
  );

  const socials = useMemo(() => getSocials(branding), [branding]);
  const ttDaysLeft = getDaysUntilTikTokRename();

  if (!open) return null;

  const sliceScenes = activeRange
    ? episode.scenes.slice(activeRange.startIdx, activeRange.endIdx + 1)
    : episode.scenes;
  const recordedCount = sliceScenes.filter((s) => Boolean(s.audioId)).length;
  const totalEstSec = timingSummary.totalDurationSec;
  const estFrames = Math.ceil(totalEstSec * fps);
  const safeSlug = slugifyTitle(episode.title);

  const dimsLabel =
    episode.aspectRatio === '9:16'
      ? resolution === '1080p'
        ? '1080 × 1920 (Shorts Full HD)'
        : '720 × 1280 (Shorts HD)'
      : resolution === '1080p'
      ? '1920 × 1080 (YouTube Full HD)'
      : '1280 × 720 (YouTube HD)';

  const copyText = (key: string, txt: string) => {
    navigator.clipboard?.writeText(txt).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
  };

  const toggleCheck = (id: string) => {
    setChecklist((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(`${CHECKLIST_PREFIX}${episode.id}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleEnableShortPreset = () => {
    const curIdx = selectedSceneId
      ? Math.max(0, episode.scenes.findIndex((s) => s.id === selectedSceneId))
      : 0;
    const sug = suggestShortRange(episode, curIdx);
    setUseRange(true);
    setRangeStart(sug.startIdx);
    setRangeEnd(sug.endIdx);
    setRangeIntro(false);
    setRangeOutro(false);
  };

  const handleCreateShort = () => {
    if (!onCreateShortEpisode || episode.scenes.length === 0) return;
    const s = activeRange ? activeRange.startIdx : 0;
    const e = activeRange ? activeRange.endIdx : suggestShortRange(episode, 0).endIdx;
    const shortEp = createShortEpisodeFromRange(episode, s, e, branding);
    onCreateShortEpisode(shortEp);
    onClose();
  };

  const handleDownloadSubs = (format: 'srt' | 'vtt') => {
    const content = generateSubtitlesFile(episode, characters, format, {
      range: activeRange,
      includeSpeakerNames: srtSpeakerNames,
    });
    const suffix = resultIsTrailer ? '-zwiastun' : activeRange ? `-sc${activeRange.startIdx + 1}-${activeRange.endIdx + 1}` : '';
    triggerTextDownload(
      `ODLOTek-${safeSlug}${suffix}.${format}`,
      content,
      format === 'vtt' ? 'text/vtt;charset=utf-8' : 'application/x-subrip;charset=utf-8'
    );
    if (!checklist.srt) toggleCheck('srt');
  };

  /** Napisy drugiej ścieżki językowej (#13) — te same czasy, inny tekst. */
  const handleDownloadAltSubs = (format: 'srt' | 'vtt') => {
    const content = buildAltSubtitleFile(episode, format);
    if (!content) return;
    triggerTextDownload(
      altSubtitleFilename(episode.title, resolveAltLanguage(episode).code, format),
      content,
      format === 'vtt' ? 'text/vtt;charset=utf-8' : 'application/x-subrip;charset=utf-8'
    );
  };

  const handleStart = async (monteTrailer = trailerOnly) => {
    setError(null);
    setResult(null);
    setHwAccel(undefined);
    setLatencyMode(undefined);
    setFpsRate(undefined);
    setRealtimeFactor(undefined);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setExporting(true);
    setProgress(2);
    setStage('Przygotowywanie renderu...');
    try {
      const res = await exportEpisodeVideo(episode, characters, {
        monteTrailer,
        resolution,
        fps,
        onTwos,
        thermalMode,
        preferMp4,
        includeDemoAudio,
        sceneRange: activeRange,
        onProgress: (pct, st, meta) => {
          setProgress(pct);
          setStage(st);
          if (meta?.hwAccelerated !== undefined) setHwAccel(meta.hwAccelerated);
          if (meta?.latencyMode !== undefined) setLatencyMode(meta.latencyMode);
          if (meta?.fpsRate !== undefined) setFpsRate(meta.fpsRate);
          if (meta?.realtimeFactor !== undefined) setRealtimeFactor(meta.realtimeFactor);
        },
        signal: ac.signal,
      });
      setResult(res);
      setResultIsTrailer(monteTrailer);
      setHwAccel(res.hwAccelerated);
      setLatencyMode(res.latencyMode);
      setPreviewUrl(URL.createObjectURL(res.blob));
      if (!checklist.mp4) toggleCheck('mp4');
    } catch (err: any) {
      if (err?.message !== 'Anulowano eksport') {
        setError(err?.message || 'Nie udało się wyrenderować wideo.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCancel = async () => {
    if (exporting) {
      abortRef.current?.abort();
      setExporting(false);
      setStage('Anulowano.');
      return;
    }
    if (partsBusy) {
      const accepted = await confirm({
        title: 'Przerwać renderowanie partów?',
        description: 'Gotowe party zostaną na dysku, ale bieżący render przepadnie.',
        confirmLabel: 'Przerwij i zamknij',
        tone: 'warning',
      });
      if (accepted) {
        setPartsBusy(false);
        onClose();
      }
      return;
    }
    onClose();
  };

  const handleDownload = () => {
    if (!result || !previewUrl) return;
    const suffix = activeRange ? `-sc${activeRange.startIdx + 1}-${activeRange.endIdx + 1}` : '';
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `ODLOTek-${safeSlug}${suffix}-${resultIsTrailer ? '9x16' : episode.aspectRatio.replace(':', 'x')}.${result.ext}`;
    a.click();
  };

  const thermalHint =
    thermalMode === 'quiet'
      ? 'Najcichszy • krótkie przerwy chłodzące + cache teł/napisów + szybki GPU H.264 — pełna ostrość obrazu.'
      : thermalMode === 'balanced'
      ? 'Zalecany • szybki render z cache teł, napisów i watermarku oraz łagodnym chłodzeniem.'
      : 'Maksymalna prędkość bez przerw chłodzących (MessageChannel + dequeue, zero ciężkiego bluru CPU).';

  const engineBadge = (hw?: boolean, lm?: LatencyMode) => {
    const base = hw ? 'GPU H.264' : 'CPU H.264';
    return lm === 'realtime' ? `${base} • fast` : base;
  };

  const rangeIdealForShort = totalEstSec >= 12 && totalEstSec <= 59;
  const doneCheckCount = CHECKLIST_ITEMS.filter((it) => checklist[it.id]).length;

  return (
    <>
      {confirmDialog}
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-2xl sm:rounded-2xl border border-[#2d3446] bg-[#14171e] shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#252a38] px-4 sm:px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ffe600] text-[#0e1014]">
              {modalTab === 'render' ? (
                <Film className="h-5 w-5" />
              ) : modalTab === 'teaser' ? (
                <Youtube className="h-5 w-5" />
              ) : modalTab === 'parts' ? (
                <Flame className="h-5 w-5" />
              ) : (
                <Megaphone className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-white">{trailerOnly ? 'Eksport zwiastuna • 9:16' : 'Eksport i publikacja'}</h2>
              <p className="truncate text-xs text-slate-400">
                {episode.title} • {trailerOnly ? '9:16 · oryginał 16:9 + tło' : episode.aspectRatio} • ok. {fmtElapsed(totalEstSec + (trailerOnly ? 2.6 : 0))}
                {activeRange
                  ? ` (sceny ${activeRange.startIdx + 1}–${activeRange.endIdx + 1})`
                  : ` (${episode.scenes.length} scen • ${estFrames.toLocaleString('pl-PL')} kl.)`}
              </p>
              <p className="mt-0.5 text-[10px] font-bold text-emerald-300/90">
                Głośność wyrównana do −14 LUFS (norma YouTube) — tak samo w podglądzie
              </p>
            </div>
          </div>
          <button
            onClick={handleCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#232836] hover:text-white transition cursor-pointer"
            title="Zamknij"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode tabs */}
        <div style={trailerOnly ? {display:'none'} : undefined} className="grid grid-cols-4 shrink-0 gap-1 border-b border-[#252a38] bg-[#10131a] px-2.5 sm:px-5 py-2">
          <button
            type="button"
            disabled={exporting || partsBusy}
            onClick={() => setModalTab('render')}
            className={`flex items-center justify-center gap-1 rounded-xl px-1.5 sm:px-2 py-2 text-[10.5px] sm:text-xs font-extrabold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              modalTab === 'render'
                ? 'bg-[#ffe600] text-[#0e1014]'
                : 'bg-[#1a1f2b] text-slate-300 hover:bg-[#232938]'
            }`}
          >
            <Film className="h-3.5 w-3.5 shrink-0 hidden sm:inline" />
            <span className="truncate">Cały MP4</span>
          </button>
          <button
            type="button"
            disabled={exporting || partsBusy}
            onClick={() => setModalTab('teaser')}
            className={`flex items-center justify-center gap-1 rounded-xl px-1.5 sm:px-2 py-2 text-[10.5px] sm:text-xs font-extrabold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              modalTab === 'teaser'
                ? 'bg-[#ff3d1f] text-white'
                : 'bg-[#1a1f2b] text-slate-300 hover:bg-[#232938]'
            }`}
          >
            <Youtube className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Zwiastun</span>
          </button>
          <button
            type="button"
            disabled={exporting || partsBusy}
            onClick={() => setModalTab('parts')}
            className={`flex items-center justify-center gap-1 rounded-xl px-1.5 sm:px-2 py-2 text-[10.5px] sm:text-xs font-extrabold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              modalTab === 'parts'
                ? 'bg-amber-400 text-[#0e1014]'
                : 'bg-[#1a1f2b] text-slate-300 hover:bg-[#232938]'
            }`}
          >
            <Flame className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Party</span>
          </button>
          <button
            type="button"
            disabled={exporting || partsBusy}
            onClick={() => setModalTab('publish')}
            className={`flex items-center justify-center gap-1 rounded-xl px-1.5 sm:px-2 py-2 text-[10.5px] sm:text-xs font-extrabold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              modalTab === 'publish'
                ? 'bg-[#00d8ff] text-[#0e1014]'
                : 'bg-[#1a1f2b] text-slate-300 hover:bg-[#232938]'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Opisy</span>
            <span
              className={`hidden sm:inline rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                modalTab === 'publish' ? 'bg-[#0e1014]/20 text-[#0e1014]' : 'bg-[#2a3245] text-slate-300'
              }`}
            >
              {doneCheckCount}/{CHECKLIST_ITEMS.length}
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto space-y-3.5 p-3.5 sm:p-5">
          {modalTab === 'teaser' ? (
            <TeaserMakerPanel
              episode={episode}
              characters={characters}
              branding={branding}
              thumbnailConfig={thumbnailConfig}
              safeSlug={safeSlug}
              resolution={resolution}
              fps={fps}
              thermalMode={thermalMode}
              onTwos={onTwos}
              preferMp4={preferMp4}
              includeDemoAudio={includeDemoAudio}
              onBusyChange={setPartsBusy}
              onOpenQualityTab={() => setModalTab('render')}
              onMarkReady={() => {
                if (!checklist.mp4) toggleCheck('mp4');
              }}
            />
          ) : modalTab === 'parts' ? (
            <TikTokPartsPanel
              episode={episode}
              characters={characters}
              branding={branding}
              thumbnailConfig={thumbnailConfig}
              safeSlug={safeSlug}
              resolution={resolution}
              fps={fps}
              thermalMode={thermalMode}
              onTwos={onTwos}
              preferMp4={preferMp4}
              includeDemoAudio={includeDemoAudio}
              onBusyChange={setPartsBusy}
              onOpenQualityTab={() => setModalTab('render')}
              onCreateShortEpisode={onCreateShortEpisode}
              onMarkTikTokReady={() => {
                if (!checklist.mp4) toggleCheck('mp4');
              }}
            />
          ) : modalTab === 'render' ? (
            <>
              <div className="rounded-2xl border border-[#30394d] bg-[#151b26] p-4">
                <div className="flex items-center gap-2 text-sm font-extrabold text-white"><CheckCircle2 className="h-4 w-4 text-[#ffe600]" /> Przed eksportem</div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl bg-[#0d1119] p-3"><span className="block text-slate-500">Format filmu</span><strong className="mt-1 block text-white">{trailerOnly ? '9:16' : episode.aspectRatio} · {resolution}</strong></div>
                  <div className="rounded-xl bg-[#0d1119] p-3"><span className="block text-slate-500">Nagrania w zakresie</span><strong className={`mt-1 block ${recordedCount === sliceScenes.length ? 'text-emerald-300' : 'text-amber-300'}`}>{recordedCount} / {sliceScenes.length}</strong></div>
                  <div className="rounded-xl bg-[#0d1119] p-3"><span className="block text-slate-500">Bez nagrania</span><strong className="mt-1 block text-white">{trailerOnly ? 'Eksport wymaga nagrań' : includeDemoAudio ? 'Głos testowy*' : 'Cisza'}</strong></div>
                </div>
                {recordedCount < sliceScenes.length && <p className="mt-2 text-[11px] text-amber-200">Bez nagrania: {sliceScenes.map((scene, i) => !scene.audioId ? (activeRange?.startIdx ?? 0) + i + 1 : null).filter((n) => n !== null).join(', ')}. *Zależy od ustawienia głosu demo w odcinku.</p>}
                <p className="mt-2 text-[11px] text-slate-500">Status oznacza przypisane nagranie; przed publikacją odsłuchaj cały film.</p>
              </div>
              {recordedCount < sliceScenes.length && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    Nagrano mikrofonem <strong>{recordedCount} z {sliceScenes.length}</strong> scen w tym zakresie.
                    {trailerOnly ? 'Uzupełnij oryginalne nagrania — zwiastun nie używa głosu testowego.' : 'Dla pozostałych możesz wyeksportować testowe dźwięki mowy albo ciszę.'}
                  </div>
                </div>
              )}

              {!result && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Scene range & Short slicer */}
                  {!trailerOnly && episode.scenes.length > 1 && (
                    <div className="sm:col-span-2 rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Zakres scen (cały film lub szybki klip)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={exporting}
                            onClick={() => setUseRange(false)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                              !useRange
                                ? 'bg-[#ffe600] text-[#0e1014]'
                                : 'bg-[#12151c] text-slate-300 hover:bg-[#252b3b]'
                            }`}
                          >
                            Cały ({episode.scenes.length})
                          </button>
                          <button
                            type="button"
                            disabled={exporting}
                            onClick={() => {
                              if (!useRange) handleEnableShortPreset();
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                              useRange
                                ? 'bg-[#00d8ff] text-[#0e1014]'
                                : 'bg-[#12151c] text-slate-300 hover:bg-[#252b3b]'
                            }`}
                          >
                            <Scissors className="h-3 w-3" />
                            Wybrany fragment
                          </button>
                          <button
                            type="button"
                            disabled={exporting}
                            onClick={() => setModalTab('parts')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#ff3d1f]/40 bg-[#ff3d1f]/12 px-2.5 py-1 text-[11px] font-bold text-[#ff8e78] hover:bg-[#ff3d1f]/25 transition cursor-pointer"
                            title="Podziel cały odcinek na kilka partów TikTok z automatycznymi cliffhangerami"
                          >
                            <Flame className="h-3 w-3" />
                            Party TikTok
                          </button>
                        </div>
                      </div>

                      {useRange && (
                        <div className="space-y-2 pt-0.5">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="mb-1 block text-[10px] font-semibold text-slate-400">Od sceny</span>
                              <select
                                disabled={exporting}
                                value={rangeStart}
                                onChange={(e) => {
                                  const nextS = Number(e.target.value);
                                  setRangeStart(nextS);
                                  if (rangeEnd < nextS) setRangeEnd(nextS);
                                }}
                                className="w-full rounded-lg border border-[#2d3548] bg-[#101319] px-2 py-1.5 text-[11px] text-white focus:border-[#00d8ff] focus:outline-none"
                              >
                                {episode.scenes.map((sc, i) => (
                                  <option key={sc.id} value={i}>
                                    #{i + 1} — {sc.text.slice(0, 32)}{sc.text.length > 32 ? '…' : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <span className="mb-1 block text-[10px] font-semibold text-slate-400">Do sceny</span>
                              <select
                                disabled={exporting}
                                value={rangeEnd}
                                onChange={(e) => {
                                  const nextE = Number(e.target.value);
                                  setRangeEnd(nextE);
                                  if (rangeStart > nextE) setRangeStart(nextE);
                                }}
                                className="w-full rounded-lg border border-[#2d3548] bg-[#101319] px-2 py-1.5 text-[11px] text-white focus:border-[#00d8ff] focus:outline-none"
                              >
                                {episode.scenes.map((sc, i) => (
                                  <option key={sc.id} value={i} disabled={i < rangeStart}>
                                    #{i + 1} — {sc.text.slice(0, 32)}{sc.text.length > 32 ? '…' : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-3 text-slate-300">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={rangeIntro}
                                  disabled={exporting}
                                  onChange={(e) => setRangeIntro(e.target.checked)}
                                  className="h-3.5 w-3.5 accent-[#00d8ff]"
                                />
                                Intro
                              </label>
                              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={rangeOutro}
                                  disabled={exporting}
                                  onChange={(e) => setRangeOutro(e.target.checked)}
                                  className="h-3.5 w-3.5 accent-[#00d8ff]"
                                />
                                Outro
                              </label>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  rangeIdealForShort
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                                    : 'bg-[#12151c] text-slate-300'
                                }`}
                              >
                                {sliceScenes.length} scen • {totalEstSec.toFixed(1)}s
                                {rangeIdealForShort ? ' (idealny Short!)' : ''}
                              </span>
                            </div>

                            {onCreateShortEpisode && episode.aspectRatio === '16:9' && (
                              <button
                                type="button"
                                disabled={exporting}
                                onClick={handleCreateShort}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#00d8ff]/45 bg-[#00d8ff]/15 px-2.5 py-1 text-[11px] font-extrabold text-[#7cecff] hover:bg-[#00d8ff]/25 transition cursor-pointer"
                                title="Klonuje te sceny razem z nagranym głosem jako nowy odcinek 9:16 pod Shorts/TikTok/Reels"
                              >
                                <Scissors className="h-3 w-3" />
                                Zapisz jako Shorta 9:16
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3">
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Rozdzielczość
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['720p', '1080p'] as const).map((r) => (
                        <button
                          key={r}
                          disabled={exporting}
                          onClick={() => setResolution(r)}
                          className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${
                            resolution === r
                              ? 'bg-[#ffe600] text-[#0e1014]'
                              : 'bg-[#12151c] text-slate-300 hover:bg-[#252b3b]'
                          }`}
                        >
                          {r === '1080p' ? '1080p FHD' : '720p HD'}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-400">{dimsLabel}</p>
                  </div>

                  <div className="rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3">
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Płynność (FPS)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([24, 30, 60] as const).map((f) => (
                        <button
                          key={f}
                          disabled={exporting}
                          onClick={() => setFps(f)}
                          className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${
                            fps === f
                              ? 'bg-[#00d8ff] text-[#0e1014]'
                              : 'bg-[#12151c] text-slate-300 hover:bg-[#252b3b]'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {fps === 24
                        ? '24 FPS = klasyk animacji (20% szybciej!)'
                        : fps === 30
                        ? '30 FPS = złoty środek na YouTube'
                        : '60 FPS = 2× więcej klatek (dłuższy render)'}
                    </p>
                  </div>

                  {episode.id === MONTE_EPISODE_ID && (
                    <div className="sm:col-span-2 rounded-xl border border-yellow-300/40 bg-yellow-300/5 p-3">
                      <h3 className="text-sm font-bold text-yellow-300">Zwiastun Monte Casino • oryginalny obraz + rozmyte tło</h3>
                      <p className="my-2 text-xs text-slate-300">Od początku do „A co z Andrzejem Cieślikiem?” włącznie. Pionowy plik 9:16 z nieprzyciętym filmem 16:9 na środku i ruchomym rozmytym tłem. Zachęta do ODLOTek tylko na końcu. Oryginalne nagrania, bez głosu testowego i bez zmiany odcinka.</p>
                      <button type="button" disabled={exporting} onClick={() => handleStart(true)} className="rounded-lg bg-yellow-300 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50">Eksportuj zwiastun Monte</button>
                      <p className="mt-2 text-[11px] text-slate-400">Używa wybranej rozdzielczości i FPS. Wymaga nagrań; limit 3 min z planszą końcową. Gotowy plik pojawi się do pobrania po eksporcie.</p>
                    </div>
                  )}

                  <div className="sm:col-span-2 rounded-xl border border-cyan-400/30 bg-cyan-400/5 p-3">
                    <button type="button" disabled={exporting} onClick={() => {setResolution('1080p'); setFps(30); setPreferMp4(true); setThermalMode('turbo'); setOnTwos(false);}} className="cursor-pointer rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50">
                      Szybki MP4 • Full HD / 30 FPS
                    </button>
                    <p className="mt-2 text-[11px] text-slate-400">Pełne klatki, bez obniżania jakości. Turbo ogranicza przerwy chłodzenia — laptop może pracować głośniej. Rzeczywista szybkość zależy od sprzętu.</p>
                  </div>

                  <div className="sm:col-span-2 rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3">
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Chłodzenie / prędkość laptopa
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'quiet', label: 'Cichy', icon: Leaf, activeCls: 'bg-emerald-400 text-[#0e1014]' },
                          { id: 'balanced', label: 'Normalny', icon: Gauge, activeCls: 'bg-[#ffe600] text-[#0e1014]' },
                          { id: 'turbo', label: 'Turbo', icon: Rocket, activeCls: 'bg-[#ff3d1f] text-white' },
                        ] as const
                      ).map((m) => {
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.id}
                            disabled={exporting}
                            onClick={() => setThermalMode(m.id)}
                            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${
                              thermalMode === m.id
                                ? m.activeCls
                                : 'bg-[#12151c] text-slate-300 hover:bg-[#252b3b]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-400">{thermalHint}</p>
                  </div>

                  <label className="sm:col-span-2 flex items-center justify-between gap-3 rounded-xl border border-[#2a3040] bg-[#1b1f29] px-3.5 py-2.5 text-xs cursor-pointer">
                    <div>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                        <Sparkles className="h-3.5 w-3.5 text-[#00d8ff]" />
                        Animacja „na dwójkach” (~2× szybciej i chłodniej)
                      </span>
                      <p className="text-[11px] text-slate-400">
                        Rysuje co 2. klatkę ({Math.round(fps / 2)} rys./s w pliku {fps} FPS, ostre cięcia scen) — klasyczny styl YT/anime
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={onTwos}
                      disabled={exporting}
                      onChange={(e) => setOnTwos(e.target.checked)}
                      className="h-4 w-4 accent-[#00d8ff]"
                    />
                  </label>

                  <label className="sm:col-span-2 flex items-center justify-between gap-3 rounded-xl border border-[#2a3040] bg-[#1b1f29] px-3.5 py-2.5 text-xs cursor-pointer">
                    <div>
                      <span className="font-semibold text-white">Format MP4 (H.264 + AAC)</span>
                      <p className="text-[11px] text-slate-400">
                        Szybki tryb sprzętowy GPU H.264 (w tym Level 4.2 dla 1080p60) • backup do WebM
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferMp4}
                      disabled={exporting}
                      onChange={(e) => setPreferMp4(e.target.checked)}
                      className="h-4 w-4 accent-[#ffe600]"
                    />
                  </label>

                  {!trailerOnly && recordedCount < sliceScenes.length && (
                    <label className="sm:col-span-2 flex items-center justify-between gap-3 rounded-xl border border-[#2a3040] bg-[#1b1f29] px-3.5 py-2.5 text-xs cursor-pointer">
                      <div>
                        <span className="font-semibold text-white">Dźwięk demo dla nienagranych kwestii</span>
                        <p className="text-[11px] text-slate-400">
                          Syntetyczne dźwięki kreskówkowej mowy tam, gdzie jeszcze nie ma nagrania z mikrofonu
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={includeDemoAudio}
                        disabled={exporting}
                        onChange={(e) => setIncludeDemoAudio(e.target.checked)}
                        className="h-4 w-4 accent-[#ffe600]"
                      />
                    </label>
                  )}
                </div>
              )}

              {exporting && (
                <div className="space-y-2 rounded-xl border border-[#2a3040] bg-[#101319] p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-medium text-white min-w-0 truncate">
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#ffe600]" />
                      <span className="truncate">{stage}</span>
                    </span>
                    <span className="shrink-0 font-mono font-bold text-[#ffe600]">{progress}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1e2330]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#ffe600] via-[#ff7a00] to-[#00d8ff] transition-all duration-150"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Cpu className="h-3 w-3 text-[#00d8ff]" />
                      {hwAccel !== undefined ? engineBadge(hwAccel, latencyMode) : 'Przygotowanie audio...'}
                      {onTwos && ' • 2× na dwójkach'}
                    </span>
                    {fpsRate !== undefined && realtimeFactor !== undefined ? (
                      <span
                        className={`font-mono font-semibold ${
                          realtimeFactor >= 1.5
                            ? 'text-emerald-400'
                            : realtimeFactor >= 0.8
                            ? 'text-[#ffe600]'
                            : 'text-amber-400'
                        }`}
                      >
                        {Math.round(fpsRate)} kl./s ({realtimeFactor.toFixed(1)}×)
                      </span>
                    ) : (
                      <span>Nie minimalizuj okna dla max prędkości</span>
                    )}
                  </div>
                  {realtimeFactor !== undefined && realtimeFactor < 0.7 && (
                    <p className="text-[10px] text-amber-300/90">
                      Tip: jeśli render idzie wolniej niż 1×, zostaw kartę otwartą na wierzchu albo włącz „Animację na dwójkach” / 24 FPS.
                    </p>
                  )}
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                  {error}
                </div>
              )}

              {result && previewUrl && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>
                      Wyrenderowano <strong>.{result.ext.toUpperCase()}</strong> w{' '}
                      <strong>{fmtElapsed(result.elapsedSec)}</strong> ({(result.blob.size / (1024 * 1024)).toFixed(2)} MB •{' '}
                      {result.durationSec.toFixed(1)}s
                      {result.hwAccelerated !== undefined ? ` • ${engineBadge(result.hwAccelerated, result.latencyMode)}` : ''})!
                    </span>
                  </div>
                  <video
                    src={previewUrl}
                    controls
                    className="max-h-64 w-full rounded-xl border border-[#2a3040] bg-black object-contain"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2a3040] bg-[#1b1f29] px-3.5 py-2.5">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Gotowy do ręcznej wrzutki (nic się samo nie postuje):
                    </span>
                    <button
                      type="button"
                      onClick={() => setModalTab('publish')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#00d8ff] px-3 py-1.5 text-[11px] font-black text-[#0e1014] hover:bg-[#38e2ff] transition cursor-pointer"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      Otwórz opisy, hashtagi i .SRT →
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* ================= TAB 2: PAKIET PUBLIKACJI (YT / TIKTOK / IG + .SRT) ================= */
            <div className="space-y-3.5">
              {/* Subtitles export bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <FileText className="h-4 w-4 text-[#ffe600]" />
                    Napisy CC (z prawdziwymi czasami Twoich nagrań)
                  </div>
                  <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={srtSpeakerNames}
                      onChange={(e) => setSrtSpeakerNames(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#ffe600]"
                    />
                    Dodaj imię postaci przed kwestią (np. „Ziomek: …”)
                  </label>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadSubs('srt')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#ffe600] px-3 py-1.5 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .SRT (YT)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSubs('vtt')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2d3446] bg-[#12151c] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-[#00d8ff] transition cursor-pointer"
                  >
                    .VTT
                  </button>
                  {buildAltSubtitleFile(episode, 'srt') && (
                    <button
                      type="button"
                      onClick={() => handleDownloadAltSubs('srt')}
                      title={`Napisy w drugiej ścieżce (${resolveAltLanguage(episode).label}) — te same czasy`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#00d8ff]/40 bg-[#00d8ff]/10 px-2.5 py-1.5 text-xs font-bold text-[#7ceeff] hover:bg-[#00d8ff]/20 transition cursor-pointer"
                    >
                      .SRT {resolveAltLanguage(episode).code.toUpperCase()}
                    </button>
                  )}
                </div>
              </div>

              {/* Short slicer quick CTA on 16:9 */}
              {onCreateShortEpisode && episode.aspectRatio === '16:9' && episode.scenes.length > 2 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#00d8ff]/30 bg-[#00d8ff]/8 px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-200">
                    <strong className="text-[#7cecff]">Chcesz promować ten film na TikToku / Reels / Shorts?</strong>{' '}
                    Wytnij fragment 9:16 z zachowaniem nagranego głosu!
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!useRange) handleEnableShortPreset();
                      setModalTab('render');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#00d8ff] px-2.5 py-1 text-[11px] font-black text-[#0e1014] hover:bg-[#38e2ff] transition cursor-pointer shrink-0"
                  >
                    <Scissors className="h-3 w-3" />
                    Wybierz sceny na Shorta
                  </button>
                </div>
              )}

              {/* Platform selector */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlatform('youtube')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold transition cursor-pointer ${
                    platform === 'youtube'
                      ? 'border-[#ff3d1f] bg-[#ff3d1f]/15 text-white'
                      : 'border-[#2a3040] bg-[#1b1f29] text-slate-400 hover:text-white'
                  }`}
                >
                  <Youtube className="h-4 w-4 text-[#ff3d1f]" />
                  YouTube
                </button>
                <button
                  type="button"
                  onClick={() => setPlatform('tiktok')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold transition cursor-pointer ${
                    platform === 'tiktok'
                      ? 'border-[#00f2ea] bg-[#00f2ea]/15 text-white'
                      : 'border-[#2a3040] bg-[#1b1f29] text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="font-black text-[#00f2ea]">TT</span>
                  TikTok
                </button>
                <button
                  type="button"
                  onClick={() => setPlatform('instagram')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold transition cursor-pointer ${
                    platform === 'instagram'
                      ? 'border-[#e1306c] bg-[#e1306c]/15 text-white'
                      : 'border-[#2a3040] bg-[#1b1f29] text-slate-400 hover:text-white'
                  }`}
                >
                  <Instagram className="h-4 w-4 text-[#f472b6]" />
                  Instagram
                </button>
              </div>

              {platform === 'youtube' && (
                <div className="space-y-3 rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Propozycje tytułów • <span className="font-mono text-[#ff6b52]">{socials.youtube.handle}</span>
                    </span>
                    <a
                      href={socials.youtube.uploadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#ff3d1f]/45 bg-[#ff3d1f]/15 px-2.5 py-1 text-[10.5px] font-bold text-[#ff8672] hover:bg-[#ff3d1f]/25 transition"
                    >
                      YouTube Studio
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="space-y-1.5">
                    {publishKit.youtube.titleIdeas.map((t, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#101319] px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <span className="truncate">{t}</span>
                        <button
                          type="button"
                          onClick={() => copyText(`yt-t-${i}`, t)}
                          className="shrink-0 inline-flex items-center gap-1 rounded bg-[#1f2533] px-2 py-0.5 text-[10px] font-bold text-[#ffe600] hover:bg-[#2a3245] cursor-pointer"
                        >
                          {copiedKey === `yt-t-${i}` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedKey === `yt-t-${i}` ? 'OK' : 'Kopiuj'}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-bold text-white">
                      Opis odcinka {publishKit.chapters.length >= 3 ? `(+ ${publishKit.chapters.length} rozdziałów)` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('yt-desc', publishKit.youtube.description)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#12151c] px-2.5 py-1 text-[11px] font-bold text-[#ffe600] hover:bg-[#252b3b] cursor-pointer"
                    >
                      {copiedKey === 'yt-desc' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'yt-desc' ? 'Skopiowano!' : 'Kopiuj opis'}
                    </button>
                  </div>
                  <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#101319] p-3 font-sans text-[11px] leading-relaxed text-slate-300">
                    {publishKit.youtube.description}
                  </pre>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-xs font-bold text-white">Tagi SEO</span>
                    <button
                      type="button"
                      onClick={() => copyText('yt-tags', publishKit.youtube.tags)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#12151c] px-2.5 py-1 text-[11px] font-bold text-[#00d8ff] hover:bg-[#252b3b] cursor-pointer"
                    >
                      {copiedKey === 'yt-tags' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'yt-tags' ? 'Skopiowano!' : 'Kopiuj tagi'}
                    </button>
                  </div>
                  <p className="rounded-xl bg-[#101319] p-2.5 font-mono text-[10px] leading-relaxed text-slate-400">
                    {publishKit.youtube.tags}
                  </p>
                </div>
              )}

              {platform === 'tiktok' && (
                <div className="space-y-2.5 rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Opis TikTok • <span className="font-mono text-[#00f2ea]">{socials.tiktok.handle}</span>
                    </span>
                    <a
                      href={socials.tiktok.uploadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#00f2ea]/45 bg-[#00f2ea]/15 px-2.5 py-1 text-[10.5px] font-bold text-[#7ef9f4] hover:bg-[#00f2ea]/25 transition"
                    >
                      TikTok Studio
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  {socials.isTempTikTok && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-[#00d8ff]/30 bg-[#00d8ff]/10 px-2.5 py-1.5 text-[10.5px] text-[#a3f0ff]">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                      {ttDaysLeft <= 0
                        ? 'Możesz już zmienić nick @rejson059 na TikToku (od 12.12), a potem zaktualizować go w zakładce Branding!'
                        : `Tymczasowy nick @rejson059 — za ${ttDaysLeft} ${ttDaysLeft === 1 ? 'dzień' : 'dni'} (12.12) dostaniesz przypomnienie o zmianie nazwy.`}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => copyText('tt-cap', publishKit.tiktok.caption)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#12151c] px-2.5 py-1 text-[11px] font-bold text-[#00f2ea] hover:bg-[#252b3b] cursor-pointer"
                    >
                      {copiedKey === 'tt-cap' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'tt-cap' ? 'Skopiowano!' : 'Kopiuj opis + hashtagi'}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-xl bg-[#101319] p-3 font-sans text-[11px] leading-relaxed text-slate-300">
                    {publishKit.tiktok.caption}
                  </pre>
                </div>
              )}

              {platform === 'instagram' && (
                <div className="space-y-2.5 rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Opis Instagram Reels • <span className="font-mono text-[#f472b6]">{socials.instagram.handle}</span>
                    </span>
                    <a
                      href={socials.instagram.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e1306c]/45 bg-[#e1306c]/15 px-2.5 py-1 text-[10.5px] font-bold text-[#f9a8d4] hover:bg-[#e1306c]/25 transition"
                    >
                      Otwórz Instagram
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => copyText('ig-cap', publishKit.instagram.caption)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#12151c] px-2.5 py-1 text-[11px] font-bold text-[#f472b6] hover:bg-[#252b3b] cursor-pointer"
                    >
                      {copiedKey === 'ig-cap' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'ig-cap' ? 'Skopiowano!' : 'Kopiuj opis + hashtagi'}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-xl bg-[#101319] p-3 font-sans text-[11px] leading-relaxed text-slate-300">
                    {publishKit.instagram.caption}
                  </pre>
                </div>
              )}

              {/* Per-episode local launch checklist */}
              <div className="rounded-xl border border-[#2a3040] bg-[#1b1f29] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Checklista publikacji (lokalna — nic nie publikuje)
                  </span>
                  <span className="font-mono text-[10.5px] font-bold text-emerald-400">
                    {doneCheckCount}/{CHECKLIST_ITEMS.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {CHECKLIST_ITEMS.map((item) => {
                    const checked = Boolean(checklist[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleCheck(item.id)}
                        className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition cursor-pointer ${
                          checked
                            ? 'bg-emerald-500/12 text-emerald-200 line-through decoration-emerald-400/60'
                            : 'bg-[#101319] text-slate-300 hover:bg-[#222836]'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Square className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        )}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#252a38] bg-[#11141b] px-4 sm:px-5 py-3">
          <button
            onClick={handleCancel}
            className="rounded-xl border border-[#2d3446] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#1f2430] transition cursor-pointer"
          >
            {exporting ? 'Anuluj render' : 'Zamknij'}
          </button>
          {modalTab === 'render' ? (
            result ? (
              <>
                <button
                  onClick={() => setResult(null)}
                  className="rounded-xl border border-[#2d3446] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1f2430] transition cursor-pointer"
                >
                  Zmień ustawienia
                </button>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-2 rounded-xl bg-[#ffe600] px-5 py-2 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] transition cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Pobierz .{result.ext.toUpperCase()}
                </button>
              </>
            ) : (
              <button
                disabled={exporting}
                onClick={() => handleStart(trailerOnly)}
                className="flex items-center gap-2 rounded-xl bg-[#ffe600] px-5 py-2 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 transition cursor-pointer"
              >
                <Film className="h-4 w-4" />
                {exporting
                  ? 'Renderowanie...'
                  : activeRange
                  ? `Renderuj sceny ${activeRange.startIdx + 1}–${activeRange.endIdx + 1}`
                  : trailerOnly ? 'Renderuj zwiastun 9:16' : 'Start renderu'}
              </button>
            )
          ) : modalTab === 'parts' || modalTab === 'teaser' ? (
            <button
              type="button"
              disabled={partsBusy}
              onClick={() => setModalTab('render')}
              className="flex items-center gap-2 rounded-xl border border-[#2d3446] bg-[#1a1f2b] px-4 py-2 text-xs font-bold text-slate-200 hover:bg-[#242b3b] disabled:opacity-40 transition cursor-pointer"
            >
              <Film className="h-3.5 w-3.5" />
              Jakość / pełny MP4
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setModalTab('render')}
              className="flex items-center gap-2 rounded-xl bg-[#ffe600] px-5 py-2 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] transition cursor-pointer"
            >
              <Film className="h-4 w-4" />
              Wróć do renderu MP4
            </button>
          )}
        </div>
      </div>
    </div>
    </>
  );
};
