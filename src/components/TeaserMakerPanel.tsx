import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Film,
  Loader2,
  Plus,
  RefreshCw,
  Rewind,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Youtube,
} from 'lucide-react';
import type { BrandingConfig, CharacterConfig, Episode, ThumbnailConfig } from '../types/studio';
import { getSocials } from '../data/socials';
import { preloadCustomImage, preloadStaticImage } from '../lib/audioStore';
import { renderThumbnail, renderYouTubeTrailerOutro } from '../lib/drawScene';
import {
  buildYouTubeTeaserCopy,
  estimateTeaserDuration,
  suggestYouTubeTeaser,
  type TeaserStyle,
} from '../lib/publishKit';
import { exportEpisodeVideo, type ExportThermalMode } from '../lib/videoExporter';

interface TeaserMakerPanelProps {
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
  onMarkReady?: () => void;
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

export const TeaserMakerPanel: React.FC<TeaserMakerPanelProps> = ({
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
  onMarkReady,
}) => {
  const socials = useMemo(() => getSocials(branding), [branding]);
  const [style, setStyle] = useState<TeaserStyle>('flash-forward');
  const basePlan = useMemo(
    () => suggestYouTubeTeaser(episode, style, branding),
    [episode, style, branding]
  );

  const [sceneIndices, setSceneIndices] = useState<number[]>(() => basePlan.sceneIndices);
  const [useRewind, setUseRewind] = useState<boolean>(() => basePlan.rewindAfterPos !== undefined);
  const [rewindAfterPos, setRewindAfterPos] = useState<number>(() => basePlan.rewindAfterPos ?? 0);
  const [rewindText, setRewindText] = useState<string>(() => basePlan.rewindText);
  const [headline, setHeadline] = useState<string>('CAŁOŚĆ NA YOUTUBE!');
  const [subText, setSubText] = useState<string>('Zobacz co było dalej — bez cięć!');
  const [searchQuery, setSearchQuery] = useState<string>(() => basePlan.searchQuery);
  const [showTopPill, setShowTopPill] = useState<boolean>(true);
  const [fastPacing, setFastPacing] = useState<boolean>(true);
  const [addSceneIdx, setAddSceneIdx] = useState<number>(0);

  const [rendering, setRendering] = useState(false);
  const [pct, setPct] = useState(0);
  const [stage, setStage] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [blobInfo, setBlobInfo] = useState<{
    url: string;
    filename: string;
    ext: string;
    sizeMb: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [queueSaving, setQueueSaving] = useState<'tiktok' | 'instagram' | null>(null);
  const [queueMsg, setQueueMsg] = useState<string | null>(null);

  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    onBusyChange(rendering);
  }, [rendering, onBusyChange]);

  const clearBlob = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setBlobInfo(null);
  };

  // Sync preset when episode or teaser style switches
  useEffect(() => {
    setSceneIndices(basePlan.sceneIndices);
    setUseRewind(basePlan.rewindAfterPos !== undefined);
    setRewindAfterPos(basePlan.rewindAfterPos ?? 0);
    setRewindText(basePlan.rewindText);
    setSearchQuery(basePlan.searchQuery);
    clearBlob();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode.id, style]);

  useEffect(() => {
    clearBlob();
  }, [
    sceneIndices,
    useRewind,
    rewindAfterPos,
    rewindText,
    headline,
    subText,
    searchQuery,
    showTopPill,
    fastPacing,
    resolution,
    fps,
    onTwos,
  ]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      clearBlob();
    };
  }, []);

  // Live preview of the 9:16 YouTube outro card containing the ACTUAL 16:9 thumbnail!
  useEffect(() => {
    let alive = true;
    const draw = async () => {
      await preloadStaticImage('logo', '/branding/odlotek-logo.png').catch(() => {});
      if (thumbnailConfig?.propId === 'custom' && thumbnailConfig.customPropImageId) {
        await preloadCustomImage(thumbnailConfig.customPropImageId).catch(() => {});
      }
      if (!alive || !previewRef.current) return;
      const ctx = previewRef.current.getContext('2d');
      if (!ctx) return;

      let thumbCanvas: HTMLCanvasElement | null = null;
      if (thumbnailConfig) {
        thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = 480;
        thumbCanvas.height = 270;
        const tctx = thumbCanvas.getContext('2d');
        if (tctx) {
          renderThumbnail(tctx, { ...thumbnailConfig, aspectRatio: '16:9' }, characters, {
            showSafeZones: false,
          });
        }
      }

      ctx.fillStyle = '#0e1017';
      ctx.fillRect(0, 0, previewRef.current.width, previewRef.current.height);
      renderYouTubeTrailerOutro(
        ctx,
        '9:16',
        {
          headline,
          subText,
          episodeTitle: episode.title,
          fullDurationLabel: basePlan.fullEpisodeDurationLabel,
          youtubeHandle: socials.youtube.handle,
          searchQuery,
          thumbCanvas,
        },
        0.9
      );
    };
    draw();
    return () => {
      alive = false;
    };
  }, [
    thumbnailConfig,
    characters,
    headline,
    subText,
    episode.title,
    basePlan.fullEpisodeDurationLabel,
    socials.youtube.handle,
    searchQuery,
  ]);

  const activeRewindPos =
    useRewind && sceneIndices.length >= 2
      ? Math.max(0, Math.min(sceneIndices.length - 2, rewindAfterPos))
      : undefined;

  const estSec = useMemo(
    () =>
      estimateTeaserDuration(episode, sceneIndices, {
        hasRewind: activeRewindPos !== undefined,
        hasYtOutro: true,
        tightenPausesSec: fastPacing ? 0.14 : 99,
      }),
    [episode, sceneIndices, activeRewindPos, fastPacing]
  );

  const copyPack = useMemo(
    () => buildYouTubeTeaserCopy(episode, style, branding, searchQuery),
    [episode, style, branding, searchQuery]
  );

  const copyBtn = (key: string, txt: string) => {
    safeCopy(txt);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
  };

  const handleRender = async () => {
    if (blobInfo) {
      const a = document.createElement('a');
      a.href = blobInfo.url;
      a.download = blobInfo.filename;
      a.click();
      return;
    }
    if (rendering || sceneIndices.length === 0) return;
    setErr(null);
    setRendering(true);
    setPct(2);
    setStage('Składanie zwiastuna 9:16...');
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await exportEpisodeVideo(episode, characters, {
        resolution,
        fps,
        onTwos,
        thermalMode,
        preferMp4,
        includeDemoAudio,
        aspectRatioOverride: '9:16',
        subtitleStyleOverride: 'shorts-pop',
        sceneIndices,
        tightenPausesSec: fastPacing ? 0.14 : undefined,
        rewindInsert:
          activeRewindPos !== undefined
            ? { afterIndex: activeRewindPos, text: rewindText }
            : undefined,
        partOverlay: {
          partNumber: 1,
          totalParts: 1,
          showBadge: showTopPill,
          badgeText: `CAŁOŚĆ NA YT • ${socials.youtube.handle}`,
          ytPromoOutro: {
            headline,
            subText,
            episodeTitle: episode.title,
            fullDurationLabel: basePlan.fullEpisodeDurationLabel,
            youtubeHandle: socials.youtube.handle,
            searchQuery,
            thumbnailConfig,
          },
        },
        onProgress: (p, st) => {
          setPct(p);
          setStage(st);
        },
        signal: ac.signal,
      });

      const url = URL.createObjectURL(res.blob);
      blobUrlRef.current = url;
      const filename = `ODLOTek-${safeSlug}-zwiastun-${style}-9x16.${res.ext}`;
      setBlobInfo({
        url,
        filename,
        ext: res.ext.toUpperCase(),
        sizeMb: (res.blob.size / (1024 * 1024)).toFixed(1),
      });
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      onMarkReady?.();
    } catch (e: any) {
      if (e?.message !== 'Anulowano eksport') {
        setErr(e?.message || 'Nie udało się wyrenderować zwiastuna.');
      }
    } finally {
      setRendering(false);
    }
  };

  const handleSaveToQueue = async (platform: 'tiktok' | 'instagram') => {
    setQueueSaving(platform);
    setQueueMsg(null);
    try {
      const r = await fetch('/api/admin/publish?action=save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform,
          kind: platform === 'instagram' ? 'reel' : 'teaser',
          status: 'draft',
          episodeId: episode.id,
          partLabel: `Zwiastun YT (~${Math.round(estSec)} s)`,
          title: `Zwiastun: ${episode.title}`,
          caption: platform === 'instagram' ? copyPack.instagramCaption : copyPack.tiktokCaption,
          pinnedComment: copyPack.pinnedComment,
          tags: copyPack.hashtags.replace(/#/g, '').split(/\s+/).join(', '),
          visibility: 'draft',
          notes: `Tryb: ${style}. Szukaj na YT: "${searchQuery}". Sceny: ${sceneIndices.map((i) => `#${i + 1}`).join(', ')}.`,
        }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j?.error || `HTTP ${r.status}`);
      }
      setQueueMsg(
        `Zapisano szkic ${platform === 'tiktok' ? 'TikTok' : 'IG Reels'} w /panel#kolejka!`
      );
    } catch (e: any) {
      setQueueMsg(`Błąd zapisu: ${e?.message || 'spróbuj ponownie'}`);
    } finally {
      setQueueSaving(null);
    }
  };

  const dimsLabel = resolution === '1080p' ? '1080×1920' : '720×1280';

  return (
    <div className="space-y-3.5">
      {/* Header explainer */}
      <div className="rounded-xl border border-[#ff3d1f]/35 bg-gradient-to-br from-[#ff3d1f]/12 via-[#181c26] to-[#ffe600]/10 p-3.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-white">
            <Youtube className="h-4 w-4 text-[#ff3d1f]" />
            Zwiastun na TikTok / IG → ciągnie na YouTube
          </h3>
          <button
            type="button"
            disabled={rendering}
            onClick={onOpenQualityTab}
            className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#7cecff] hover:text-white cursor-pointer"
          >
            <SlidersHorizontal className="h-3 w-3" />
            {dimsLabel} • {fps} FPS
          </button>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-300">
          Krótki pionowy trailer <strong>9:16</strong> z mocnym haczykiem, ucięciem przed puentą i{' '}
          <strong className="text-[#ffe600]">kartą końcową z Twoją miniaturą 16:9</strong> oraz
          paskiem wyszukiwania YT (działa nawet przy &lt;1000 obs. bez linku w bio!).
        </p>
      </div>

      {/* 3 Teaser style selector */}
      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            { id: 'flash-forward', title: 'Flash-forward', sub: 'Haczyk + rewind' },
            { id: 'gag-shot', title: 'Mikro-szot', sub: '12–16 s gag' },
            { id: 'direct-hook', title: 'Mocny start', sub: 'Od sceny #1' },
          ] as const
        ).map((it) => {
          const active = style === it.id;
          return (
            <button
              key={it.id}
              type="button"
              disabled={rendering}
              onClick={() => setStyle(it.id)}
              className={`rounded-xl border px-2 py-2 text-center transition cursor-pointer ${
                active
                  ? 'border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600]'
                  : 'border-[#2b3245] bg-[#161a24] text-slate-300 hover:border-slate-500'
              }`}
            >
              <div className="text-[11.5px] font-black">{it.title}</div>
              <div className="text-[9.5px] opacity-80">{it.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Card settings + Live End-Card Mini Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-[#2a3142] bg-[#181c26] p-3 items-start">
        <div className="sm:col-span-4 flex flex-col items-center">
          <span className="mb-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
            Podgląd końca (2.6 s)
          </span>
          <div className="w-[124px] sm:w-full max-w-[165px] overflow-hidden rounded-xl border border-[#343c52] bg-black aspect-[9/16] shadow-xl">
            <canvas ref={previewRef} width={360} height={640} className="block h-full w-full" />
          </div>
        </div>

        <div className="sm:col-span-8 space-y-2.5 text-[11px]">
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Hasło do wpisania w YouTube (pasek 🔍)
            </label>
            <input
              type="text"
              disabled={rendering}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="np. ODLOTek sushi"
              className="w-full rounded-lg border border-[#2d3548] bg-[#10131a] px-2.5 py-1.5 text-xs font-bold text-[#ffe600] focus:border-[#00d8ff] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Nagłówek karty końcowej
            </label>
            <div className="flex flex-wrap gap-1 mb-1">
              {['CAŁOŚĆ NA YOUTUBE!', 'CO BYŁO DALEJ? → YT', 'PEŁNY ODCINEK NA YT'].map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={rendering}
                  onClick={() => setHeadline(p)}
                  className={`rounded-md px-2 py-0.5 text-[9.5px] font-extrabold cursor-pointer ${
                    headline === p ? 'bg-[#ff3d1f] text-white' : 'bg-[#10131a] text-slate-300'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <input
              type="text"
              disabled={rendering}
              value={subText}
              onChange={(e) => setSubText(e.target.value)}
              placeholder="Podtytuł pod nagłówkiem"
              className="w-full rounded-lg border border-[#2d3548] bg-[#10131a] px-2.5 py-1.5 text-[11px] text-slate-200 focus:border-[#ffe600] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <label className="flex items-center gap-1.5 rounded-lg bg-[#10131a] px-2 py-1.5 cursor-pointer text-[10.5px] text-slate-200">
              <input
                type="checkbox"
                checked={showTopPill}
                disabled={rendering}
                onChange={(e) => setShowTopPill(e.target.checked)}
                className="accent-[#ffe600]"
              />
              Belka YT u góry
            </label>
            <label className="flex items-center gap-1.5 rounded-lg bg-[#10131a] px-2 py-1.5 cursor-pointer text-[10.5px] text-slate-200">
              <input
                type="checkbox"
                checked={fastPacing}
                disabled={rendering}
                onChange={(e) => setFastPacing(e.target.checked)}
                className="accent-[#00d8ff]"
              />
              Szybkie cięcia
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#10131a] px-2.5 py-1.5">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[10.5px] text-slate-200">
              <input
                type="checkbox"
                checked={useRewind}
                disabled={rendering || sceneIndices.length < 2}
                onChange={(e) => setUseRewind(e.target.checked)}
                className="accent-[#00d8ff]"
              />
              <Rewind className="h-3 w-3 text-[#00d8ff]" />
              Plansza „rewind”
            </label>
            {useRewind && (
              <input
                type="text"
                disabled={rendering}
                value={rewindText}
                onChange={(e) => setRewindText(e.target.value)}
                className="min-w-0 flex-1 rounded border border-[#2d3548] bg-[#171b24] px-2 py-0.5 text-[10.5px] font-bold text-[#ffe600]"
              />
            )}
          </div>
        </div>
      </div>

      {/* Sequence of picked scenes (editable!) */}
      <div className="rounded-xl border border-[#2a3142] bg-[#181c26] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-white">
            Kolejność scen w zwiastunie ({sceneIndices.length} scen •{' '}
            <span className={estSec <= 35 ? 'text-emerald-300 font-mono' : 'text-amber-300 font-mono'}>
              ~{estSec.toFixed(1)} s
            </span>
            )
          </span>
          <button
            type="button"
            disabled={rendering}
            onClick={() => {
              setSceneIndices(basePlan.sceneIndices);
              setUseRewind(basePlan.rewindAfterPos !== undefined);
              setRewindAfterPos(basePlan.rewindAfterPos ?? 0);
            }}
            className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#ffe600] hover:underline cursor-pointer"
          >
            <Sparkles className="h-3 w-3" /> Auto-dobór
          </button>
        </div>

        <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
          {sceneIndices.map((scIdx, pos) => {
            const sc = episode.scenes[scIdx];
            if (!sc) return null;
            const isHook = activeRewindPos !== undefined && pos <= activeRewindPos;
            const isLast = pos === sceneIndices.length - 1;
            return (
              <React.Fragment key={`${pos}-${scIdx}`}>
                <div className="flex items-center gap-2 rounded-lg border border-[#252b3b] bg-[#10131a] px-2.5 py-1.5 text-[11px]">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-black ${
                      isHook
                        ? 'bg-[#ff3d1f]/25 text-[#ff937d]'
                        : isLast
                        ? 'bg-[#ffe600]/20 text-[#ffe600]'
                        : 'bg-[#222838] text-slate-300'
                    }`}
                  >
                    #{scIdx + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-slate-200">{sc.text}</span>
                  <button
                    type="button"
                    disabled={rendering || sceneIndices.length <= 1}
                    onClick={() =>
                      setSceneIndices((prev) => prev.filter((_, i) => i !== pos))
                    }
                    className="shrink-0 text-slate-500 hover:text-red-400 cursor-pointer disabled:opacity-25"
                    aria-label="Usuń scenę ze zwiastuna"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {activeRewindPos === pos && (
                  <div className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-[#00d8ff]/45 bg-[#00d8ff]/10 py-1 text-[10px] font-black text-[#7cecff]">
                    <Rewind className="h-3 w-3" />
                    {rewindText.toUpperCase()} (1.0 s + scratch SFX)
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Add another scene */}
        <div className="flex items-center gap-1.5 pt-1">
          <select
            disabled={rendering}
            value={addSceneIdx}
            onChange={(e) => setAddSceneIdx(Number(e.target.value))}
            className="min-w-0 flex-1 rounded-lg border border-[#2d3548] bg-[#10131a] px-2 py-1.5 text-[11px] text-slate-200"
          >
            {episode.scenes.map((sc, i) => (
              <option key={sc.id} value={i}>
                #{i + 1}: {sc.text.slice(0, 48)}
                {sc.text.length > 48 ? '…' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={rendering}
            onClick={() => setSceneIndices((prev) => [...prev, addSceneIdx])}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#23293a] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#2f374d] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Dodaj
          </button>
        </div>
      </div>

      {/* Render + Queue + Copy actions */}
      <div className="space-y-2.5 rounded-xl border border-[#2a3142] bg-[#181c26] p-3">
        <div className="flex flex-wrap items-center gap-2">
          {rendering ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff3d1f] px-4 py-2.5 text-xs font-black text-white cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Anuluj ({pct}%)
            </button>
          ) : (
            <button
              type="button"
              disabled={sceneIndices.length === 0}
              onClick={handleRender}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition cursor-pointer disabled:opacity-40 ${
                blobInfo
                  ? 'bg-emerald-500 text-[#08130d] hover:bg-emerald-400'
                  : 'bg-[#ffe600] text-[#0e1014] hover:bg-[#ffed4a]'
              }`}
            >
              {blobInfo ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Pobierz zwiastun .{blobInfo.ext} ({blobInfo.sizeMb} MB)
                </>
              ) : (
                <>
                  <Film className="h-4 w-4" />
                  Renderuj zwiastun 9:16 (~{Math.round(estSec)} s)
                </>
              )}
            </button>
          )}
          {blobInfo && !rendering && (
            <button
              type="button"
              onClick={clearBlob}
              className="rounded-xl border border-[#2e364a] bg-[#11151d] p-2.5 text-slate-300 hover:text-white cursor-pointer"
              title="Przerenderuj"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
        </div>

        {rendering && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px] text-[#7cecff]">
              <span className="flex items-center gap-1.5 truncate">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                {stage}
              </span>
              <span className="font-mono font-bold">{pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#10131a]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#ff3d1f] to-[#ffe600] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {err && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-[11px] text-red-200">
            {err}
          </div>
        )}

        {/* Quick copy + Send draft to /panel queue */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#242a3a]">
          <button
            type="button"
            onClick={() => copyBtn('tt', copyPack.tiktokCaption)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2d3548] bg-[#10131a] px-2.5 py-1.5 text-[10.5px] font-bold text-slate-200 hover:border-[#00f2ea] cursor-pointer"
          >
            {copiedKey === 'tt' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            Opis TT
          </button>
          <button
            type="button"
            onClick={() => copyBtn('ig', copyPack.instagramCaption)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2d3548] bg-[#10131a] px-2.5 py-1.5 text-[10.5px] font-bold text-slate-200 hover:border-[#f472b6] cursor-pointer"
          >
            {copiedKey === 'ig' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            Opis IG
          </button>
          <button
            type="button"
            onClick={() => copyBtn('pin', copyPack.pinnedComment)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2d3548] bg-[#10131a] px-2.5 py-1.5 text-[10.5px] font-bold text-slate-200 hover:border-[#ffe600] cursor-pointer"
          >
            {copiedKey === 'pin' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            Komentarz
          </button>

          <button
            type="button"
            disabled={queueSaving !== null}
            onClick={() => handleSaveToQueue('tiktok')}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-[#00d8ff]/40 bg-[#00d8ff]/12 px-2.5 py-1.5 text-[10.5px] font-bold text-[#7cecff] hover:bg-[#00d8ff]/20 cursor-pointer disabled:opacity-40"
            title="Zapisz opis i plan w prywatnej kolejce /panel#kolejka (nic nie publikuje!)"
          >
            <Send className="h-3 w-3" />
            {queueSaving === 'tiktok' ? '...' : 'Do kolejki TT'}
          </button>
          <button
            type="button"
            disabled={queueSaving !== null}
            onClick={() => handleSaveToQueue('instagram')}
            className="inline-flex items-center gap-1 rounded-lg border border-pink-500/40 bg-pink-500/12 px-2.5 py-1.5 text-[10.5px] font-bold text-pink-300 hover:bg-pink-500/20 cursor-pointer disabled:opacity-40"
          >
            <Download className="h-3 w-3 rotate-180" />
            {queueSaving === 'instagram' ? '...' : 'IG'}
          </button>
        </div>

        {queueMsg && (
          <p className="text-[10.5px] font-semibold text-emerald-300">{queueMsg}</p>
        )}
      </div>
    </div>
  );
};
