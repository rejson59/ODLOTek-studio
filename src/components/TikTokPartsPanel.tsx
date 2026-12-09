import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Flame,
  FolderPlus,
  Loader2,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import type { BrandingConfig, CharacterConfig, Episode, ThumbnailConfig } from '../types/studio';
import { getSocials } from '../data/socials';
import { useConfirm } from './ConfirmDialog';
import {
  buildSceneTimings,
  buildTikTokPartsPlan,
  createTikTokPartEpisode,
  fmtYtTimestamp,
  generateSubtitlesFile,
  scoreCliffhangerCut,
  suggestTikTokPartCount,
  suggestTikTokPartCuts,
  suggestYouTubeSearchQuery,
  triggerTextDownload,
  type TikTokPartPlan,
} from '../lib/publishKit';
import {
  exportEpisodeVideo,
  type ExportResult,
  type ExportThermalMode,
} from '../lib/videoExporter';

interface TikTokPartsPanelProps {
  episode: Episode;
  characters: CharacterConfig[];
  branding?: BrandingConfig;
  thumbnailConfig?: ThumbnailConfig;
  safeSlug: string;
  resolution: '720p' | '1080p';
  fps: 24 | 30 | 60;
  thermalMode: ExportThermalMode;
  onTwos: boolean;
  preferMp4: boolean;
  includeDemoAudio: boolean;
  onBusyChange: (busy: boolean) => void;
  onOpenQualityTab: () => void;
  onCreateShortEpisode?: (shortEp: Episode) => void;
  onMarkTikTokReady?: () => void;
}

interface RenderedPartCache {
  url: string;
  ext: 'mp4' | 'webm';
  sizeBytes: number;
  durationSec: number;
  elapsedSec: number;
  filename: string;
}

function fmtSizeMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
}

function fmtSec(sec: number): string {
  if (sec < 60) return `${sec.toFixed(1)} s`;
  const m = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function safeCopy(text: string): void {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text: string): void {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch {}
}

function triggerBlobDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

const pauseMs = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

export const TikTokPartsPanel: React.FC<TikTokPartsPanelProps> = ({
  episode,
  characters,
  branding,
  thumbnailConfig,
  safeSlug,
  resolution,
  fps,
  thermalMode,
  onTwos,
  preferMp4,
  includeDemoAudio,
  onBusyChange,
  onOpenQualityTab,
  onCreateShortEpisode,
  onMarkTikTokReady,
}) => {
  const socials = useMemo(() => getSocials(branding), [branding]);
  const maxParts = Math.max(1, Math.min(6, Math.floor(episode.scenes.length / 2)));
  const recommendedParts = useMemo(() => suggestTikTokPartCount(episode), [episode]);

  const [partCount, setPartCount] = useState<number>(() => recommendedParts);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [cutEnds, setCutEnds] = useState<number[]>(() =>
    suggestTikTokPartCuts(episode, recommendedParts)
  );
  const [forceVertical, setForceVertical] = useState<boolean>(true);
  const [showPartBadge, setShowPartBadge] = useState<boolean>(true);
  const [useCliffhangerCard, setUseCliffhangerCard] = useState<boolean>(true);
  const [cliffTarget, setCliffTarget] = useState<'tiktok' | 'youtube'>('tiktok');
  const [useFinalOutro, setUseFinalOutro] = useState<boolean>(true);
  const [cliffHeadline, setCliffHeadline] = useState<string>('CDN...');
  const ytSearchQuery = useMemo(() => suggestYouTubeSearchQuery(episode), [episode]);
  const fullDurLabel = useMemo(
    () => fmtYtTimestamp(buildSceneTimings(episode).totalDurationSec),
    [episode]
  );

  const [expandedCaption, setExpandedCaption] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedEpisodesMsg, setSavedEpisodesMsg] = useState<string | null>(null);

  // Per-part rendered cache (keyed by partNumber 1..K)
  const [rendered, setRendered] = useState<Record<number, RenderedPartCache>>({});
  const renderedRef = useRef<Record<number, RenderedPartCache>>({});

  // Render queue status
  const [activePartNum, setActivePartNum] = useState<number | null>(null);
  const [batchMode, setBatchMode] = useState<boolean>(false);
  const [batchDoneCount, setBatchDoneCount] = useState<number>(0);
  const [partPct, setPartPct] = useState<number>(0);
  const [partStage, setPartStage] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isBusy = activePartNum !== null;

  useEffect(() => {
    onBusyChange(isBusy);
  }, [isBusy, onBusyChange]);

  const clearRenderedCache = () => {
    const cur = renderedRef.current;
    for (const k of Object.keys(cur)) {
      URL.revokeObjectURL(cur[Number(k)].url);
    }
    renderedRef.current = {};
    setRendered({});
  };

  // Re-initialize cuts when switching episode
  useEffect(() => {
    const rec = suggestTikTokPartCount(episode);
    setPartCount(rec);
    setCutEnds(suggestTikTokPartCuts(episode, rec));
    setExpandedCaption(null);
    setSavedEpisodesMsg(null);
    clearRenderedCache();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode.id, episode.scenes.length]);

  // Invalidate cached blobs when visual/export settings change so downloads always match UI
  useEffect(() => {
    clearRenderedCache();
  }, [
    forceVertical,
    showPartBadge,
    useCliffhangerCard,
    cliffTarget,
    useFinalOutro,
    cliffHeadline,
    resolution,
    fps,
    onTwos,
    preferMp4,
    includeDemoAudio,
  ]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      clearRenderedCache();
    };
  }, []);

  const partsPlan = useMemo<TikTokPartPlan[]>(
    () =>
      buildTikTokPartsPlan(episode, cutEnds, branding, {
        includeCliffhangerCard: useCliffhangerCard,
        includeFinalOutro: useFinalOutro,
      }),
    [episode, cutEnds, branding, useCliffhangerCard, useFinalOutro]
  );

  // Pre-compute tension score for each scene boundary so dropdown shows 🔥 ratings!
  const boundaryRatings = useMemo(() => {
    const out = new Array<ReturnType<typeof scoreCliffhangerCut>>(episode.scenes.length);
    for (let i = 0; i < episode.scenes.length; i++) {
      out[i] = scoreCliffhangerCut(episode.scenes[i], episode.scenes[i + 1]);
    }
    return out;
  }, [episode.scenes]);

  const handleSelectPartCount = (k: number) => {
    if (isBusy) return;
    setPartCount(k);
    setCutEnds(suggestTikTokPartCuts(episode, k));
    clearRenderedCache();
  };

  const handleAutoOptimize = () => {
    if (isBusy) return;
    setCutEnds(suggestTikTokPartCuts(episode, partCount));
    clearRenderedCache();
  };

  const handleUpdateCut = (cutIndex: number, nextEndIdx: number) => {
    if (isBusy) return;
    setCutEnds((prev) => {
      const copy = [...prev];
      const minAllowed = cutIndex === 0 ? 0 : copy[cutIndex - 1] + 1;
      const maxAllowed =
        cutIndex === copy.length - 1 ? episode.scenes.length - 2 : copy[cutIndex + 1] - 1;
      const clamped = Math.max(minAllowed, Math.min(maxAllowed, nextEndIdx));
      if (clamped === copy[cutIndex]) return prev;
      copy[cutIndex] = clamped;
      return copy;
    });
    clearRenderedCache();
  };

  const copyWithFeedback = (key: string, txt: string) => {
    safeCopy(txt);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
  };

  const renderSinglePartInternal = async (
    part: TikTokPartPlan,
    signal: AbortSignal,
    autoDownload: boolean
  ): Promise<RenderedPartCache> => {
    setActivePartNum(part.partNumber);
    setPartPct(2);
    setPartStage(`Przygotowanie Part ${part.partNumber}/${part.totalParts}...`);

    const targetAspect = forceVertical ? '9:16' : episode.aspectRatio;
    const res: ExportResult = await exportEpisodeVideo(episode, characters, {
      resolution,
      fps,
      onTwos,
      thermalMode,
      preferMp4,
      includeDemoAudio,
      aspectRatioOverride: targetAspect,
      subtitleStyleOverride: forceVertical ? 'shorts-pop' : episode.subtitleStyle,
      sceneRange: {
        startIdx: part.startIdx,
        endIdx: part.endIdx,
        includeIntro: false, // 0.0s hook for peak TikTok retention!
        includeOutro: part.isFinal ? useFinalOutro : false,
      },
      partOverlay: {
        partNumber: part.partNumber,
        totalParts: part.totalParts,
        showBadge: showPartBadge,
        badgeText: part.isFinal
          ? `PART ${part.partNumber}/${part.totalParts} • FINAŁ`
          : `PART ${part.partNumber}/${part.totalParts}`,
        cliffhangerCard:
          !part.isFinal && useCliffhangerCard && cliffTarget === 'tiktok'
            ? {
                headline: cliffHeadline.trim() || 'CDN...',
                ctaText: `PART ${part.partNumber + 1}/${part.totalParts} → NA PROFILU!`,
                subText: 'Obserwuj, żeby zobaczyć co było dalej ↓',
                handle: socials.tiktok.handle,
              }
            : undefined,
        ytPromoOutro:
          !part.isFinal && useCliffhangerCard && cliffTarget === 'youtube'
            ? {
                headline: 'CAŁOŚĆ JUŻ NA YT!',
                subText: `Nie czekaj na Part ${part.partNumber + 1} — obejrzyj bez cięć!`,
                episodeTitle: episode.title,
                fullDurationLabel: fullDurLabel,
                youtubeHandle: socials.youtube.handle,
                searchQuery: ytSearchQuery,
                thumbnailConfig,
              }
            : undefined,
      },
      onProgress: (pct, st) => {
        setPartPct(pct);
        setPartStage(st);
      },
      signal,
    });

    const aspectSlug = targetAspect.replace(':', 'x');
    const filename = `ODLOTek-${safeSlug}-part${part.partNumber}z${part.totalParts}-${aspectSlug}.${res.ext}`;
    const url = URL.createObjectURL(res.blob);
    const entry: RenderedPartCache = {
      url,
      ext: res.ext,
      sizeBytes: res.blob.size,
      durationSec: res.durationSec,
      elapsedSec: res.elapsedSec,
      filename,
    };

    if (renderedRef.current[part.partNumber]) {
      URL.revokeObjectURL(renderedRef.current[part.partNumber].url);
    }
    renderedRef.current = { ...renderedRef.current, [part.partNumber]: entry };
    setRendered({ ...renderedRef.current });

    if (autoDownload) {
      triggerBlobDownload(url, filename);
    }
    return entry;
  };

  const handleRenderOne = async (part: TikTokPartPlan, forceRerender = false) => {
    const cached = renderedRef.current[part.partNumber];
    if (cached && !forceRerender) {
      triggerBlobDownload(cached.url, cached.filename);
      return;
    }
    if (isBusy) return;
    setRenderError(null);
    setBatchMode(false);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      await renderSinglePartInternal(part, ac.signal, true);
      onMarkTikTokReady?.();
    } catch (err: any) {
      if (err?.message !== 'Anulowano eksport') {
        setRenderError(
          `Part ${part.partNumber}: ${err?.message || 'Nie udało się wyrenderować wideo.'}`
        );
      }
    } finally {
      setActivePartNum(null);
      setPartPct(0);
      setPartStage('');
    }
  };

  const handleRenderAll = async () => {
    if (isBusy || partsPlan.length === 0) return;
    setRenderError(null);
    setBatchMode(true);
    setBatchDoneCount(0);
    const ac = new AbortController();
    abortRef.current = ac;
    let done = 0;
    try {
      for (const part of partsPlan) {
        if (ac.signal.aborted) break;
        const cached = renderedRef.current[part.partNumber];
        if (cached) {
          triggerBlobDownload(cached.url, cached.filename);
        } else {
          await renderSinglePartInternal(part, ac.signal, true);
        }
        done++;
        setBatchDoneCount(done);
        if (done < partsPlan.length && !ac.signal.aborted) {
          // Brief breather so browser saves each file cleanly & laptop stays cool
          await pauseMs(thermalMode === 'quiet' ? 1100 : 550);
        }
      }
      if (!ac.signal.aborted) {
        onMarkTikTokReady?.();
      }
    } catch (err: any) {
      if (err?.message !== 'Anulowano eksport') {
        setRenderError(err?.message || 'Przerwano serię renderów.');
      }
    } finally {
      setActivePartNum(null);
      setBatchMode(false);
      setPartPct(0);
      setPartStage('');
    }
  };

  const handleAbort = () => {
    abortRef.current?.abort();
  };

  const handleDownloadPartSrt = (part: TikTokPartPlan) => {
    const srt = generateSubtitlesFile(episode, characters, 'srt', {
      range: {
        startIdx: part.startIdx,
        endIdx: part.endIdx,
        includeIntro: false,
        includeOutro: false,
      },
    });
    triggerTextDownload(
      `ODLOTek-${safeSlug}-part${part.partNumber}z${part.totalParts}.srt`,
      srt,
      'application/x-subrip;charset=utf-8'
    );
  };

  const handleSaveAsEpisodes = async () => {
    if (!onCreateShortEpisode || isBusy) return;
    const accepted = await confirm({
      title: `Dodać ${partsPlan.length} odcinków?`,
      description: `Gotowe party (${forceVertical ? '9:16' : episode.aspectRatio}) trafią do „Odcinki & Pasty”. Nagrania głosu zostaną podpięte automatycznie, bez duplikowania plików audio.`,
      confirmLabel: `Dodaj ${partsPlan.length}`,
      tone: 'default',
    });
    if (!accepted) return;
    // Reverse order so Part 1 ends up at the top of the list
    for (const part of [...partsPlan].reverse()) {
      const epCopy = createTikTokPartEpisode(episode, part, branding, {
        forceVertical,
      });
      onCreateShortEpisode(epCopy);
    }
    setSavedEpisodesMsg(
      `Zapisano ${partsPlan.length} partów w zakładce „Odcinki & Pasty” (oryginał bez zmian!).`
    );
  };

  if (episode.scenes.length < 4) {
    return (
      <>
        {confirmDialog}
        <div className="rounded-xl border border-[#2a3040] bg-[#1a1f2b] p-5 text-center text-xs text-slate-300">
          Ten odcinek ma tylko <strong>{episode.scenes.length}</strong> scen — do podziału na party
          potrzebne są co najmniej 4 sceny.
        </div>
      </>
    );
  }

  const readyCount = partsPlan.filter((p) => Boolean(rendered[p.partNumber])).length;
  const targetDims = forceVertical
    ? resolution === '1080p'
      ? '1080×1920'
      : '720×1280'
    : resolution === '1080p'
    ? '1920×1080'
    : '1280×720';
  const thermalLabel =
    thermalMode === 'quiet' ? 'Cichy' : thermalMode === 'turbo' ? 'Turbo' : 'Zbalansowany';

  const overallBatchPct =
    batchMode && partsPlan.length > 0
      ? Math.min(100, Math.round(((batchDoneCount + partPct / 100) / partsPlan.length) * 100))
      : partPct;

  return (
    <>
      {confirmDialog}
    <div className="space-y-3.5">
      {/* Intro explainer */}
      <div className="rounded-xl border border-[#ffe600]/30 bg-gradient-to-br from-[#ffe600]/10 via-[#181c26] to-[#ff3d1f]/10 p-3.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-white">
              <Flame className="h-4 w-4 text-[#ffe600]" />
              Dzielenie na party z cliffhangerem (TikTok / Reels / Shorts)
            </h3>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
              Automat szuka najmocniejszych momentów napięcia (<code className="text-[#ffe600]">:</code>{' '}
              przed puentą, <code className="text-[#ffe600]">...</code>, otwarte pytania i zwroty
              akcji), żeby widz musiał kliknąć kolejny part. Każdą granicę przesuniesz jednym klikiem.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10.5px] text-slate-400">
          <span>
            Jakość: <strong className="text-slate-200">{targetDims}</strong> •{' '}
            <strong className="text-slate-200">{fps} FPS</strong>
            {onTwos ? ' • co 2. kl.' : ''} •{' '}
            <strong className="text-slate-200">{thermalLabel}</strong>
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={onOpenQualityTab}
            className="inline-flex items-center gap-1 font-bold text-[#7cecff] hover:text-white cursor-pointer disabled:opacity-40"
          >
            <SlidersHorizontal className="h-3 w-3" />
            Zmień jakość
          </button>
        </div>
      </div>

      {/* Controls bar: part count + options */}
      <div className="rounded-xl border border-[#2a3040] bg-[#191e29] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Na ile partów podzielić?
            </span>
            <div className="flex items-center gap-1">
              {[2, 3, 4, 5, 6].map((k) => {
                const disabled = k > maxParts || isBusy;
                const active = partCount === k;
                const isRec = k === recommendedParts;
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectPartCount(k)}
                    className={`relative rounded-lg px-3 py-1.5 text-xs font-black transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-[#ffe600] text-[#0e1014]'
                        : 'bg-[#10131a] text-slate-300 hover:bg-[#242a3a]'
                    }`}
                    title={isRec ? 'Zalecana liczba partów pod ~45–55 s' : `Podziel na ${k} party`}
                  >
                    {k}
                    {isRec && (
                      <span
                        className={`ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                          active ? 'bg-[#ff3d1f]' : 'bg-[#00d8ff]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleAutoOptimize}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#ffe600]/40 bg-[#ffe600]/10 px-2.5 py-1.5 text-[11px] font-extrabold text-[#ffe600] hover:bg-[#ffe600]/20 transition cursor-pointer disabled:opacity-40"
            title="Ponownie znajdź najlepsze ucięcia pod napięcie"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-cięcia
          </button>
        </div>

        {/* Format switch */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setForceVertical(true)}
            className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-extrabold transition cursor-pointer disabled:opacity-50 ${
              forceVertical
                ? 'border-[#00d8ff] bg-[#00d8ff]/18 text-[#7cecff]'
                : 'border-[#2b3245] bg-[#10131a] text-slate-300 hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            9:16 Pion (TikTok)
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setForceVertical(false)}
            className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-extrabold transition cursor-pointer disabled:opacity-50 ${
              !forceVertical
                ? 'border-[#ffe600] bg-[#ffe600]/18 text-[#ffe600]'
                : 'border-[#2b3245] bg-[#10131a] text-slate-300 hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Oryginał ({episode.aspectRatio})
          </button>
        </div>

        {/* Viral overlay checkboxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-200">
          <label className="flex items-center gap-2 rounded-lg bg-[#11151d] px-2.5 py-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={isBusy}
              checked={showPartBadge}
              onChange={(e) => setShowPartBadge(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#ffe600]"
            />
            <span>
              Napis u góry <strong className="text-[#ffe600]">PART 1/{partCount}</strong>
            </span>
          </label>
          <label className="flex items-center gap-2 rounded-lg bg-[#11151d] px-2.5 py-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={isBusy}
              checked={useCliffhangerCard}
              onChange={(e) => setUseCliffhangerCard(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#ff3d1f]"
            />
            <span>
              Stop-klatka <strong className="text-[#ff7b66]">„CDN...” + boom/scratch</strong>
            </span>
          </label>
        </div>

        {useCliffhangerCard && (
          <div className="space-y-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400">Kieruj widza na:</span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setCliffTarget('tiktok')}
                className={`rounded-md px-2 py-0.5 text-[10.5px] font-black cursor-pointer transition ${
                  cliffTarget === 'tiktok'
                    ? 'bg-[#ffe600] text-[#0e1014]'
                    : 'bg-[#10131a] text-slate-300 hover:bg-[#232938]'
                }`}
              >
                Part +1 na profilu
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setCliffTarget('youtube')}
                className={`rounded-md px-2 py-0.5 text-[10.5px] font-black cursor-pointer transition ${
                  cliffTarget === 'youtube'
                    ? 'bg-[#ff3d1f] text-white'
                    : 'bg-[#10131a] text-slate-300 hover:bg-[#232938]'
                }`}
                title="Pokazuje Twoją miniaturę 16:9 i pasek wyszukiwania YT na końcu każdego partu!"
              >
                Całość na YT ({socials.youtube.handle})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {cliffTarget === 'tiktok' && (
                <>
                  <span className="text-slate-400">Tekst:</span>
                  <div className="flex flex-wrap gap-1">
                    {['CDN...', 'CO DALEJ?!', 'STOP!'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setCliffHeadline(preset)}
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-black cursor-pointer transition ${
                          cliffHeadline === preset
                            ? 'bg-[#ff3d1f] text-white'
                            : 'bg-[#10131a] text-slate-300 hover:bg-[#232938]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <label className="ml-auto flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isBusy}
                  checked={useFinalOutro}
                  onChange={(e) => setUseFinalOutro(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#00d8ff]"
                />
                Outro na finale
              </label>
            </div>
          </div>
        )}

        {/* Primary batch download + save-as-episodes */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
          {isBusy ? (
            <button
              type="button"
              onClick={handleAbort}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff3d1f] px-4 py-2.5 text-xs font-black text-white hover:bg-[#ff5238] transition cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Przerwij render (Part {activePartNum}/{partsPlan.length})
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRenderAll}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ffe600] px-4 py-2.5 text-xs font-black text-[#0e1014] hover:bg-[#ffed4a] active:scale-[0.99] transition cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {readyCount === partsPlan.length
                ? `Pobierz wszystkie ponownie (${partsPlan.length} pliki)`
                : readyCount > 0
                ? `Dokończ i pobierz wszystkie (${readyCount}/${partsPlan.length} gotowe)`
                : `Wyrenderuj i pobierz wszystkie (${partsPlan.length} party)`}
            </button>
          )}

          {onCreateShortEpisode && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleSaveAsEpisodes}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2f374c] bg-[#121620] px-3 py-2.5 text-[11px] font-bold text-slate-200 hover:border-[#00d8ff] hover:text-[#7cecff] transition cursor-pointer disabled:opacity-40"
              title="Zapisuje każdy part jako osobny odcinek w zakładce Odcinki & Pasty, żeby móc go jeszcze ręcznie przerobić"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Zapisz jako odcinki
            </button>
          )}
        </div>

        {/* Live progress bar */}
        {isBusy && (
          <div className="space-y-1.5 rounded-lg border border-[#00d8ff]/35 bg-[#0f131b] p-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-bold text-[#7cecff] truncate">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                {batchMode
                  ? `Seria ${batchDoneCount + 1}/${partsPlan.length} • ${partStage}`
                  : `Part ${activePartNum}/${partsPlan.length} • ${partStage}`}
              </span>
              <span className="font-mono font-black text-white shrink-0">{overallBatchPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1e2433]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#ffe600] to-[#00d8ff] transition-all duration-150"
                style={{ width: `${overallBatchPct}%` }}
              />
            </div>
          </div>
        )}

        {renderError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/12 px-3 py-2 text-[11px] text-red-200">
            {renderError}
          </div>
        )}

        {savedEpisodesMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-2 text-[11px] text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{savedEpisodesMsg}</span>
          </div>
        )}
      </div>

      {/* Per-part cliffhanger cards */}
      <div className="space-y-2.5">
        {partsPlan.map((part, idx) => {
          const cached = rendered[part.partNumber];
          const isThisRendering = activePartNum === part.partNumber;
          const under60 = part.durationSec <= 60;
          const cutIndex = idx; // boundary right after this part
          const minCut = cutIndex === 0 ? 0 : cutEnds[cutIndex - 1] + 1;
          const maxCut =
            cutIndex === cutEnds.length - 1
              ? episode.scenes.length - 2
              : cutEnds[cutIndex + 1] - 1;
          const captionOpen = expandedCaption === part.partNumber;

          return (
            <div
              key={part.partNumber}
              className={`rounded-xl border p-3 space-y-2.5 transition ${
                isThisRendering
                  ? 'border-[#00d8ff] bg-[#131b28]'
                  : cached
                  ? 'border-emerald-500/40 bg-[#141d1b]'
                  : 'border-[#2a3142] bg-[#181c26]'
              }`}
            >
              {/* Header row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-black ${
                      part.isFinal
                        ? 'bg-[#00d8ff] text-[#0e1014]'
                        : 'bg-[#ffe600] text-[#0e1014]'
                    }`}
                  >
                    PART {part.partNumber}/{part.totalParts}
                    {part.isFinal ? ' • FINAŁ' : ''}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-300">
                    Sceny {part.startIdx + 1}–{part.endIdx + 1}{' '}
                    <span className="text-slate-500">({part.sceneCount})</span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                      under60
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                    }`}
                    title={
                      under60
                        ? 'Mieści się w 60 s — wejdzie na TikTok, YT Shorts i IG Reels!'
                        : 'Ponad 60 s — idealne pod dłuższy TikTok / IG Reels (YT Shorts akceptuje do 3 min)'
                    }
                  >
                    {fmtSec(part.durationSec)}
                  </span>
                </div>

                {part.cliffhanger ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      part.cliffhanger.heat >= 4
                        ? 'bg-[#ff3d1f]/20 text-[#ff937d] border border-[#ff3d1f]/40'
                        : part.cliffhanger.heat === 3
                        ? 'bg-[#ffe600]/15 text-[#ffe600] border border-[#ffe600]/30'
                        : 'bg-[#232938] text-slate-300'
                    }`}
                    title={part.cliffhanger.reason}
                  >
                    {part.cliffhanger.tag}
                    <span className="tracking-tighter">
                      {'🔥'.repeat(Math.min(3, Math.max(1, Math.ceil(part.cliffhanger.heat / 1.7))))}
                    </span>
                  </span>
                ) : (
                  <span className="rounded-full border border-[#00d8ff]/35 bg-[#00d8ff]/12 px-2 py-0.5 text-[10px] font-bold text-[#7cecff]">
                    Zakończenie historii
                  </span>
                )}
              </div>

              {/* Exact cliffhanger cut preview + ±1 scene adjuster */}
              <div className="rounded-lg border border-[#242a3a] bg-[#10131a] p-2.5 space-y-1.5 text-[11px]">
                <div className="text-slate-200 leading-snug">
                  <span className="font-bold uppercase tracking-wider text-[9.5px] text-[#ffe600] mr-1.5">
                    {part.isFinal ? 'Ostatnia kwestia:' : 'Ucięcie po:'}
                  </span>
                  <span className="italic">„{part.lastLine}”</span>
                </div>
                {part.nextHookLine && (
                  <div className="text-slate-400 leading-snug">
                    <span className="inline-flex items-center gap-0.5 font-bold uppercase tracking-wider text-[9.5px] text-[#7cecff] mr-1.5">
                      <Zap className="h-2.5 w-2.5" />
                      Part {part.partNumber + 1} zaczyna od:
                    </span>
                    <span className="italic text-slate-300">„{part.nextHookLine}”</span>
                  </div>
                )}

                {!part.isFinal && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1c2130]">
                    <span className="text-[10px] font-semibold text-slate-500">Przesuń cięcie:</span>
                    <button
                      type="button"
                      disabled={isBusy || part.endIdx <= minCut}
                      onClick={() => handleUpdateCut(cutIndex, part.endIdx - 1)}
                      className="inline-flex items-center gap-0.5 rounded-md border border-[#2c3347] bg-[#171b24] px-2 py-1 text-[10.5px] font-bold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="h-3 w-3" /> −1
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || part.endIdx >= maxCut}
                      onClick={() => handleUpdateCut(cutIndex, part.endIdx + 1)}
                      className="inline-flex items-center gap-0.5 rounded-md border border-[#2c3347] bg-[#171b24] px-2 py-1 text-[10.5px] font-bold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      +1 <ChevronRight className="h-3 w-3" />
                    </button>
                    <select
                      disabled={isBusy}
                      value={part.endIdx}
                      onChange={(e) => handleUpdateCut(cutIndex, Number(e.target.value))}
                      aria-label={`Ostatnia scena dla partu ${part.partNumber}`}
                      className="min-w-0 flex-1 rounded-md border border-[#2c3347] bg-[#141821] px-2 py-1 text-[10.5px] text-slate-200 focus:border-[#ffe600] focus:outline-none"
                    >
                      {episode.scenes.map((sc, sIdx) => {
                        if (sIdx < minCut || sIdx > maxCut) return null;
                        const r = boundaryRatings[sIdx];
                        const fire = r.heat >= 5 ? '🔥🔥 ' : r.heat >= 4 ? '🔥 ' : '';
                        const txt = sc.text.trim();
                        return (
                          <option key={sc.id} value={sIdx}>
                            {fire}#{sIdx + 1}: {txt.slice(0, 44)}
                            {txt.length > 44 ? '…' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>

              {/* Per-part actions */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isBusy && !isThisRendering}
                  onClick={() => handleRenderOne(part, false)}
                  className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer disabled:opacity-40 ${
                    cached
                      ? 'bg-emerald-500 text-[#0b1410] hover:bg-emerald-400'
                      : 'bg-[#ffe600] text-[#0e1014] hover:bg-[#ffed4a]'
                  }`}
                >
                  {isThisRendering ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {partPct}%
                    </>
                  ) : cached ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Pobierz .{cached.ext.toUpperCase()} ({fmtSizeMb(cached.sizeBytes)})
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      Pobierz Part {part.partNumber}
                    </>
                  )}
                </button>

                {cached && !isBusy && (
                  <button
                    type="button"
                    onClick={() => handleRenderOne(part, true)}
                    className="inline-flex items-center justify-center rounded-lg border border-[#2c3347] bg-[#121620] p-1.5 text-slate-300 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer"
                    title="Wyrenderuj ten part jeszcze raz"
                    aria-label="Przerenderuj part"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleDownloadPartSrt(part)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2c3347] bg-[#121620] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#00d8ff] hover:text-[#7cecff] cursor-pointer"
                  title="Pobierz napisy .SRT dopasowane czasowo do tego partu"
                >
                  <FileText className="h-3.5 w-3.5" />
                  .SRT
                </button>

                <button
                  type="button"
                  onClick={() =>
                    copyWithFeedback(`cap-${part.partNumber}`, part.caption)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2c3347] bg-[#121620] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer"
                >
                  {copiedKey === `cap-${part.partNumber}` ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Skopiowano
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Opis TT
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedCaption(captionOpen ? null : part.partNumber)
                  }
                  className="ml-auto inline-flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-[10.5px] font-bold text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Podgląd opisu i komentarza"
                >
                  {captionOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {/* Optional expanded TikTok caption + pinned comment */}
              {captionOpen && (
                <div className="space-y-2 rounded-lg border border-[#252c3e] bg-[#0e1118] p-2.5 text-[11px]">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Opis na TikTok / Reels / Shorts
                      </span>
                      <button
                        type="button"
                        onClick={() => copyWithFeedback(`cap2-${part.partNumber}`, part.caption)}
                        className="text-[10.5px] font-bold text-[#ffe600] hover:underline cursor-pointer"
                      >
                        {copiedKey === `cap2-${part.partNumber}` ? '✓ Skopiowano' : 'Kopiuj'}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-200">
                      {part.caption}
                    </pre>
                  </div>
                  <div className="border-t border-[#1e2433] pt-2">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Przypięty komentarz pod filmem
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyWithFeedback(`pin-${part.partNumber}`, part.pinnedComment)
                        }
                        className="text-[10.5px] font-bold text-[#7cecff] hover:underline cursor-pointer"
                      >
                        {copiedKey === `pin-${part.partNumber}` ? '✓ Skopiowano' : 'Kopiuj'}
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      {part.pinnedComment}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-center text-[10.5px] text-slate-500">
        Pliki zapisują się tylko na Twoim urządzeniu — nic samo się nigdzie nie publikuje. Jeśli
        przeglądarka zablokuje kilka pobrań naraz, każdy gotowy part ma własny zielony przycisk
        pobrania (bez ponownego renderu).
      </p>
    </div>
    </>
  );
};
