import { prepareMonteTrailer, paintPortraitTrailer } from './monteTrailer';
import { exportFrameClock, exportFrameRest } from './exportFrameClock';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { AspectRatio, CharacterConfig, Episode, SubtitleStyle, ThumbnailConfig } from '../types/studio';
import {
  computeTextLipSync,
  getAudioContext,
  mixFullEpisodeAudio,
  resolveSceneAudio,
  type ResolvedSceneAudio,
} from './audioEngine';
import { preloadCustomImage, preloadStaticImage } from './audioStore';
import { LIP_FPS } from './lipSync';
import { loadMusicBedForMix } from './musicBed';
import {
  clearBackgroundCache,
  CLIFFHANGER_DURATION_SEC,
  drawPartBadgeOverlay,
  getCanvasSize,
  INTRO_DURATION_SEC,
  OUTRO_DURATION_SEC,
  renderCliffhangerCard,
  renderIntroCard,
  renderOutroCard,
  renderRewindIntertitle,
  renderSceneFrame,
  renderThumbnail,
  renderYouTubeTrailerOutro,
  REWIND_CARD_DURATION_SEC,
  YT_PROMO_OUTRO_DURATION_SEC,
  type CliffhangerCardOptions,
  type YouTubePromoOutroOptions,
} from './drawScene';

export interface ExportPartOverlay {
  partNumber: number;
  totalParts: number;
  /** Draws bold comic "PART X/Y" pill safely near top-center (9:16) or top-left (16:9) */
  showBadge?: boolean;
  badgeText?: string;
  /** Replaces normal outro with a dramatic freeze-frame "CDN... PART X+1" cliffhanger card + record-scratch/boom audio cut! */
  cliffhangerCard?: CliffhangerCardOptions;
  /** Replaces normal outro with a high-converting YouTube teaser card featuring the REAL 16:9 thumbnail! */
  ytPromoOutro?: Omit<YouTubePromoOutroOptions, 'thumbCanvas'> & {
    thumbnailConfig?: ThumbnailConfig;
  };
}

interface InternalTimelineExtras {
  portraitSource?: HTMLCanvasElement;
  rewindWindow?: { startSec: number; endSec: number; text: string };
  thumbCanvas?: HTMLCanvasElement | null;
}

export type ExportThermalMode = 'quiet' | 'balanced' | 'turbo';

export interface ExportProgressMeta {
  hwAccelerated?: boolean;
  latencyMode?: LatencyMode;
  etaSec?: number;
  fpsRate?: number;
  realtimeFactor?: number;
}

export interface ExportSceneRange {
  startIdx: number;
  endIdx: number;
  includeIntro?: boolean;
  includeOutro?: boolean;
}

export interface ExportOptions {
  /** Original 16:9 Monte excerpt within a portrait moving-blur canvas; CTA at end only. */
  monteTrailer?: boolean;
  resolution: '720p' | '1080p';
  fps: 24 | 30 | 60;
  preferMp4: boolean;
  includeDemoAudio: boolean;
  /** Optional 0-based inclusive scene slice (for quick 3-second test renders or exporting a clip!) */
  sceneRange?: ExportSceneRange;
  /** Optional arbitrary non-contiguous 0-based scene indices in playback order (for Flash-Forward YT trailers!) */
  sceneIndices?: number[];
  /** Optional cap on pauseAfterSec per scene for brisk TikTok/Reels teaser pacing */
  tightenPausesSec?: number;
  /** Optional rewind flashback card inserted right after the given 0-based position in the exported scene list */
  rewindInsert?: { afterIndex: number; text: string };
  /** Optional non-destructive aspect-ratio override (e.g. export a 16:9 episode directly as 9:16 TikTok parts!) */
  aspectRatioOverride?: AspectRatio;
  /** Optional subtitle style override (e.g. punchy 'shorts-pop' on 9:16 TikTok parts) */
  subtitleStyleOverride?: SubtitleStyle;
  /** Optional TikTok multi-part overlay: top PART X/Y pill + freeze-frame cliffhanger end card */
  partOverlay?: ExportPartOverlay;
  /** Render unique drawings "on twos" (every 2nd frame, exact scene cuts preserved) — classic cartoon feel, ~2× faster & cooler! */
  onTwos?: boolean;
  /** Controls CPU/GPU cooling pauses & queue depth so laptop fans stay calm without losing video quality */
  thermalMode?: ExportThermalMode;
  onProgress?: (pct: number, stage: string, meta?: ExportProgressMeta) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  mimeType: string;
  durationSec: number;
  elapsedSec: number;
  engine: 'webcodecs-mp4' | 'mediarecorder-mp4' | 'ffmpeg-mp4' | 'mediarecorder-webm';
  hwAccelerated?: boolean;
  latencyMode?: LatencyMode;
}

const rawSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Unthrottled scheduler:
 * - Main-thread window.setTimeout() gets clamped to 1,000 ms/call in background tabs (which turned a 30s export into >10 min!).
 * - Dedicated Web Worker timers avoid foreground-window clamping, and MessageChannel yields immediately without timer overhead.
 */
interface Scheduler {
  sleep: (ms: number) => Promise<void>;
  yieldNow: () => Promise<void>;
  dispose: () => void;
}

function createUnthrottledScheduler(): Scheduler {
  let worker: Worker | null = null;
  let workerUrl: string | null = null;
  let nextId = 1;
  const pending = new Map<number, () => void>();

  try {
    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      const code = `self.onmessage=function(e){var d=e.data;setTimeout(function(){self.postMessage(d.id);},d.ms);};`;
      workerUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      worker = new Worker(workerUrl);
      worker.onmessage = (ev: MessageEvent<number>) => {
        const cb = pending.get(ev.data);
        if (cb) {
          pending.delete(ev.data);
          cb();
        }
      };
      worker.onerror = () => {
        // Gracefully flush any waiting callbacks and fall back to setTimeout
        for (const cb of pending.values()) cb();
        pending.clear();
        try {
          worker?.terminate();
        } catch {}
        worker = null;
      };
    }
  } catch {
    worker = null;
  }

  let mc: MessageChannel | null = null;
  let mcQueue: Array<() => void> = [];
  try {
    if (typeof MessageChannel !== 'undefined') {
      mc = new MessageChannel();
      mc.port1.onmessage = () => {
        const q = mcQueue;
        mcQueue = [];
        for (let i = 0; i < q.length; i++) q[i]();
      };
    }
  } catch {
    mc = null;
  }

  const sleep = (ms: number): Promise<void> => {
    if (ms <= 0) return yieldNow();
    if (worker) {
      return new Promise<void>((resolve) => {
        const id = nextId++;
        pending.set(id, resolve);
        worker!.postMessage({ id, ms });
      });
    }
    return rawSleep(ms);
  };

  const yieldNow = (): Promise<void> => {
    if (mc) {
      return new Promise<void>((resolve) => {
        mcQueue.push(resolve);
        if (mcQueue.length === 1) mc!.port2.postMessage(0);
      });
    }
    return sleep(1);
  };

  const dispose = () => {
    for (const cb of pending.values()) cb();
    pending.clear();
    if (worker) {
      try {
        worker.terminate();
      } catch {}
      worker = null;
    }
    if (workerUrl) {
      try {
        URL.revokeObjectURL(workerUrl);
      } catch {}
      workerUrl = null;
    }
    if (mc) {
      try {
        mc.port1.close();
        mc.port2.close();
      } catch {}
      mc = null;
    }
    const q = mcQueue;
    mcQueue = [];
    for (let i = 0; i < q.length; i++) q[i]();
  };

  return { sleep, yieldNow, dispose };
}

/** Event-driven backpressure using WebCodecs 'dequeue' (zero polling delay in both foreground & background tabs!) */
function waitForEncoderSlot(
  encoder: VideoEncoder | AudioEncoder,
  maxQueue: number,
  scheduler: Scheduler,
  signal: AbortSignal | undefined,
  getError: () => Error | null
): Promise<void> {
  if (encoder.encodeQueueSize <= maxQueue) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      try {
        encoder.removeEventListener('dequeue', onCheck);
      } catch {}
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(new Error('Anulowano eksport'));
    };
    const onCheck = () => {
      const err = getError();
      if (err) {
        cleanup();
        reject(err);
        return;
      }
      if (encoder.state === 'closed' || encoder.encodeQueueSize <= maxQueue) {
        cleanup();
        resolve();
      }
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      encoder.addEventListener('dequeue', onCheck);
    } catch {
      // Fallback for older browsers without EventTarget dequeue
      (async () => {
        while (!settled && encoder.encodeQueueSize > maxQueue && encoder.state !== 'closed') {
          await scheduler.sleep(4);
          if (signal?.aborted) return onAbort();
          const err = getError();
          if (err) {
            cleanup();
            return reject(err);
          }
        }
        cleanup();
        resolve();
      })();
      return;
    }
    // Check immediately in case dequeue fired between guard and addEventListener
    onCheck();
  });
}

function formatDurationShort(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 1) return 'chwilka...';
  const s = Math.ceil(sec);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m} min ${rem < 10 ? '0' : ''}${rem} s`;
}

/** Efficient variable bitrate tuned for crisp bold 2D cartoon animation (no artifacts, faster encode & smaller file!) */
function getTargetBitrate(w: number, h: number, fps: number): number {
  const isFhd = w >= 1920 || h >= 1920;
  const base = isFhd ? 5_800_000 : 3_600_000;
  return fps >= 60 ? Math.round(base * 1.3) : base;
}

interface TimelineSpan {
  index: number;
  startSec: number;
  endSec: number;
}

function buildTimelineSpans(
  resolved: ResolvedSceneAudio[],
  introDur: number,
  rewindInsert?: { afterIndex: number; text: string }
): { spans: TimelineSpan[]; rewindWindow?: { startSec: number; endSec: number; text: string } } {
  const spans = new Array<TimelineSpan>(resolved.length);
  let cursor = introDur;
  let rewindWindow: { startSec: number; endSec: number; text: string } | undefined;
  for (let i = 0; i < resolved.length; i++) {
    const end = cursor + resolved[i].totalDurationSec;
    spans[i] = { index: i, startSec: cursor, endSec: end };
    cursor = end;
    if (
      rewindInsert &&
      rewindInsert.afterIndex === i &&
      i < resolved.length - 1
    ) {
      rewindWindow = {
        startSec: cursor,
        endSec: cursor + REWIND_CARD_DURATION_SEC,
        text: rewindInsert.text || 'ALE OD POCZĄTKU...',
      };
      cursor = rewindWindow.endSec;
    }
  }
  return { spans, rewindWindow };
}

/** Returns a segment ID (-1 = intro, -2 = rewind intertitle, 0..N-1 = scene index, N = outro) so scene cuts are never skipped in onTwos mode */
function getSegmentAtTime(
  spans: TimelineSpan[],
  introDur: number,
  outroDur: number,
  t: number,
  hintIdx: number,
  rewindWindow?: { startSec: number; endSec: number; text: string }
): number {
  if (introDur > 0 && t < introDur) return -1;
  if (rewindWindow && t >= rewindWindow.startSec && t < rewindWindow.endSec) return -2;
  const n = spans.length;
  if (n === 0) return 0;
  let i = Math.max(0, Math.min(n - 1, hintIdx));
  if (t < spans[i].startSec) i = 0;
  while (i < n - 1 && t >= spans[i].endSec) i++;
  if (t < spans[i].endSec || outroDur <= 0) return i;
  return n;
}

function drawAtSegment(
  ctx: CanvasRenderingContext2D,
  episode: Episode,
  characters: CharacterConfig[],
  resolved: ResolvedSceneAudio[],
  spans: TimelineSpan[],
  segId: number,
  t: number,
  partOverlay?: ExportPartOverlay,
  extras?: InternalTimelineExtras
) {
  if (extras?.portraitSource) {
    const source = extras.portraitSource;
    drawAtSegment(source.getContext('2d')!, episode, characters, resolved, spans, segId, t, partOverlay, {...extras, portraitSource: undefined});
    paintPortraitTrailer(ctx, source, segId >= episode.scenes.length);
    return;
  }
  if (segId === -1) {
    renderIntroCard(ctx, episode, t);
    return;
  }
  if (segId === -2 && extras?.rewindWindow) {
    renderRewindIntertitle(
      ctx,
      episode.aspectRatio,
      extras.rewindWindow.text,
      Math.max(0, t - extras.rewindWindow.startSec)
    );
    return;
  }
  if (segId < episode.scenes.length) {
    const scene = episode.scenes[segId];
    const res = resolved[segId];
    const localT = Math.max(0, t - spans[segId].startSec);
    let mouthOpen = 0;
    if (localT <= res.speakDurationSec) {
      if (res.lipEnvelope) {
        const idx = Math.min(res.lipEnvelope.length - 1, Math.floor(localT * 60));
        mouthOpen = res.lipEnvelope[idx] ?? 0;
      } else if (scene.audioLipEnvelope && scene.audioLipEnvelope.length > 0) {
        // Zapisana krzywa z „Auto lip-sync” (#14) — eksport nie musi dekodować audio ponownie.
        const idx = Math.min(scene.audioLipEnvelope.length - 1, Math.floor(localT * LIP_FPS));
        mouthOpen = scene.audioLipEnvelope[idx] ?? 0;
      } else {
        mouthOpen = computeTextLipSync(scene.text, localT, res.speakDurationSec);
      }
    }
    // Cross-dissolve: poprzednia scena w swoim ostatnim kadrze przechodzi w tę scenę.
    const prevScene = segId > 0 ? episode.scenes[segId - 1] : undefined;
    const prevRes = segId > 0 ? resolved[segId - 1] : undefined;
    // Full-res cached room backgrounds + cached subtitle strips + pre-baked watermark + zero per-frame CPU ctx.filter blur!
    renderSceneFrame(
      ctx,
      scene,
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
        fastMode: false,
        skipCharBlur: true,
        ...(prevScene && prevRes
          ? { dissolveFrom: { scene: prevScene, speakDuration: prevRes.speakDurationSec } }
          : {}),
      }
    );
    if (partOverlay?.showBadge) {
      drawPartBadgeOverlay(
        ctx,
        partOverlay.badgeText || `PART ${partOverlay.partNumber}/${partOverlay.totalParts}`,
        episode.aspectRatio
      );
    }
    return;
  }

  const outroStart = spans.length > 0 ? spans[spans.length - 1].endSec : 0;
  const outroT = Math.max(0, t - outroStart);
  if ((partOverlay?.ytPromoOutro || partOverlay?.cliffhangerCard) && episode.scenes.length > 0) {
    const lastIdx = episode.scenes.length - 1;
    const lastScene = episode.scenes[lastIdx];
    const lastRes = resolved[lastIdx];
    const frozenLocalT = Math.max(0, lastRes.speakDurationSec * 0.94);
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const cardTotalDur = partOverlay?.ytPromoOutro ? YT_PROMO_OUTRO_DURATION_SEC : CLIFFHANGER_DURATION_SEC;
    const zoom = 1 + Math.min(0.08, (outroT / cardTotalDur) * 0.08);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-w * 0.5, -h * 0.5);
    renderSceneFrame(
      ctx,
      lastScene,
      characters,
      episode.aspectRatio,
      episode.subtitleStyle,
      false, // literally freeze line-boil for real pause-frame cliffhanger punch!
      frozenLocalT,
      lastRes.speakDurationSec,
      0.12,
      true,
      {
        previewCache: true,
        fastMode: false,
        skipCharBlur: true,
      }
    );
    ctx.restore();
    if (partOverlay?.ytPromoOutro) {
      renderYouTubeTrailerOutro(
        ctx,
        episode.aspectRatio,
        {
          ...partOverlay.ytPromoOutro,
          thumbCanvas: extras?.thumbCanvas ?? null,
        },
        outroT
      );
    } else if (partOverlay?.cliffhangerCard) {
      renderCliffhangerCard(ctx, episode.aspectRatio, partOverlay.cliffhangerCard, outroT);
    }
    return;
  }

  const mainChar = characters.find((c) => c.id === 'odlotek') ?? characters[0];
  renderOutroCard(ctx, episode, mainChar, outroT);
}

async function preloadAllEpisodeAssets(episode: Episode) {
  try {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      await Promise.race([document.fonts.ready, rawSleep(1500)]);
    }
  } catch {}
  await preloadStaticImage('logo', '/branding/odlotek-logo.png');
  const promises: Promise<unknown>[] = [];
  for (const sc of episode.scenes) {
    if (sc.customBgImageId) promises.push(preloadCustomImage(sc.customBgImageId));
    if (sc.prop?.customImageId) promises.push(preloadCustomImage(sc.prop.customImageId));
  }
  await Promise.all(promises);
}

/** Live preview uses exactly the same scene selection, compositor and CTA as Monte export.
 * Missing recordings remain silent for inspection; export still requires every real recording.
 */
export async function createMonteTrailerPreview(
  rawEpisode: Episode, characters: CharacterConfig[], signal?: AbortSignal,
) {
  const episode = prepareMonteTrailer(rawEpisode);
  const check = () => { if (signal?.aborted) throw new DOMException('Anulowano podgląd', 'AbortError'); };
  check();
  await preloadAllEpisodeAssets(episode);
  check();
  const resolved: ResolvedSceneAudio[] = [];
  for (let i = 0; i < episode.scenes.length; i += 4) {
    check();
    resolved.push(...await Promise.all(episode.scenes.slice(i, i + 4).map(scene => resolveSceneAudio(scene, characters, 'silent', 24000))));
  }
  check();
  const introDur = episode.includeIntro ? INTRO_DURATION_SEC : 0;
  const { spans } = buildTimelineSpans(resolved, introDur);
  const music = await loadMusicBedForMix(episode);
  check();
  const audio = await mixFullEpisodeAudio(episode, resolved, introDur, YT_PROMO_OUTRO_DURATION_SEC, 24000, 1, {music});
  check();
  const source = document.createElement('canvas'); source.width = 960; source.height = 540;
  const overlay: ExportPartOverlay = {partNumber:1,totalParts:1,showBadge:false,ytPromoOutro:{headline:'CO BYŁO DALEJ?',episodeTitle:'JAK POWSTAŁO MONTE CASINO?',youtubeHandle:'ODLOTek'}};
  return {
    audio,
    duration: audio.duration,
    missingRecordings: resolved.flatMap((r, i) => !r.isRealMic || !r.voiceBuffer ? [i + 1] : []),
    render(ctx: CanvasRenderingContext2D, seconds: number) {
      const t = Math.max(0, Math.min(audio.duration - 0.001, seconds));
      const segment = getSegmentAtTime(spans, introDur, YT_PROMO_OUTRO_DURATION_SEC, t, 0);
      drawAtSegment(ctx, episode, characters, resolved, spans, segment, t, overlay, {portraitSource:source});
    },
  };
}

interface CodecCandidate {
  codec: string;
  hardwareAcceleration: HardwareAcceleration;
  isHw: boolean;
  latencyMode?: LatencyMode;
  supportsVbr: boolean;
}

interface WebCodecsProbe {
  ok: boolean;
  configs: CodecCandidate[];
}

async function probeWebCodecsMp4(w: number, h: number, fps: number): Promise<WebCodecsProbe> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof AudioEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    typeof AudioData === 'undefined'
  ) {
    return { ok: false, configs: [] };
  }

  try {
    const aSup = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: 48000,
      bitrate: 192_000,
    });
    if (!aSup.supported) return { ok: false, configs: [] };
  } catch {
    return { ok: false, configs: [] };
  }

  const bitrate = getTargetBitrate(w, h, fps);
  // Level 4.2 (0x2a) is required for 1080p60 hardware H.264! Level 4.0 (0x28) covers up to 1080p30; 3.1 (0x1f) up to 720p30.
  const needsLevel42 = w * h * fps > 1920 * 1080 * 32;
  const candidates = needsLevel42
    ? ['avc1.4d002a', 'avc1.64002a', 'avc1.42002a', 'avc1.640028', 'avc1.4d0028']
    : w >= 1920 || h >= 1920
    ? ['avc1.4d0028', 'avc1.640028', 'avc1.420028']
    : ['avc1.4d0028', 'avc1.640028', 'avc1.42001f'];

  const configs: CodecCandidate[] = [];

  // Probe order: dedicated low-wattage GPU media engine FIRST, preferring low-overhead 'realtime' mode (2.5–4× faster, zero B-frames!)
  for (const hw of ['prefer-hardware', 'no-preference'] as const) {
    let foundForHw = false;
    for (const latencyMode of ['realtime', 'quality'] as const) {
      if (foundForHw) break;
      for (const codec of candidates) {
        let matched = false;
        try {
          const sup = await VideoEncoder.isConfigSupported({
            codec,
            width: w,
            height: h,
            bitrate,
            framerate: fps,
            hardwareAcceleration: hw,
            latencyMode,
            bitrateMode: 'variable',
          });
          if (sup.supported) {
            configs.push({ codec, hardwareAcceleration: hw, isHw: hw === 'prefer-hardware', latencyMode, supportsVbr: true });
            matched = true;
          }
        } catch {
          // retry without optional VBR
        }
        if (!matched) {
          try {
            const sup2 = await VideoEncoder.isConfigSupported({
              codec,
              width: w,
              height: h,
              bitrate,
              framerate: fps,
              hardwareAcceleration: hw,
              latencyMode,
            });
            if (sup2.supported) {
              configs.push({ codec, hardwareAcceleration: hw, isHw: hw === 'prefer-hardware', latencyMode, supportsVbr: false });
              matched = true;
            }
          } catch {
            // ignore
          }
        }
        if (matched) {
          foundForHw = true;
          break;
        }
      }
    }
    // Minimal fallback without latencyMode for legacy WebCodecs implementations
    if (!foundForHw) {
      for (const codec of candidates) {
        try {
          const sup3 = await VideoEncoder.isConfigSupported({
            codec,
            width: w,
            height: h,
            bitrate,
            framerate: fps,
            hardwareAcceleration: hw,
          });
          if (sup3.supported) {
            configs.push({ codec, hardwareAcceleration: hw, isHw: hw === 'prefer-hardware', supportsVbr: false });
            break;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  return { ok: configs.length > 0, configs };
}

/** Fast, unthrottled, thermally-paced offline WebCodecs H.264 + AAC MP4 export */
async function exportWithWebCodecsMp4(
  episode: Episode,
  characters: CharacterConfig[],
  resolved: ResolvedSceneAudio[],
  spans: TimelineSpan[],
  mixedAudio: AudioBuffer,
  introDur: number,
  outroDur: number,
  w: number,
  h: number,
  fps: number,
  codecCfg: CodecCandidate,
  scheduler: Scheduler,
  exportStartMs: number,
  opts: ExportOptions,
  extras?: InternalTimelineExtras
): Promise<ExportResult> {
  const thermalMode: ExportThermalMode = opts.thermalMode ?? 'balanced';
  const onTwos = !!opts.onTwos;
  const totalDur = mixedAudio.duration;
  const totalFrames = Math.max(1, Math.ceil(totalDur * fps));
  const bitrate = getTargetBitrate(w, h, fps);
  // 4-second GOP (recommended for YouTube 2D animation): fewer heavy intra-frames, faster encode & smaller MP4
  const keyFrameEvery = fps * 4;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: w, height: h },
    audio: { codec: 'aac', numberOfChannels: 2, sampleRate: mixedAudio.sampleRate },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const getErr = () => encodeError;
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;
  let heldFrame: VideoFrame | null = null;
  let lastSegId = -999;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  try {
    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    videoEncoder.configure({
      codec: codecCfg.codec,
      width: w,
      height: h,
      bitrate,
      framerate: fps,
      hardwareAcceleration: codecCfg.hardwareAcceleration,
      ...(codecCfg.latencyMode ? { latencyMode: codecCfg.latencyMode } : {}),
      ...(codecCfg.supportsVbr ? { bitrateMode: 'variable' as const } : {}),
      avc: { format: 'avc' },
    });

    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: mixedAudio.sampleRate,
      bitrate: 192_000,
    });

    // Encode stereo planar f32 audio in 4096-sample chunks with proper dequeue backpressure
    opts.onProgress?.(18, 'Kodowanie ścieżki głosu AAC...', {
      hwAccelerated: codecCfg.isHw,
      latencyMode: codecCfg.latencyMode,
    });
    const ch0 = mixedAudio.getChannelData(0);
    const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
    const sr = mixedAudio.sampleRate;
    const chunkSize = 4096;
    let chunkIdx = 0;
    for (let offset = 0; offset < mixedAudio.length; offset += chunkSize) {
      if (opts.signal?.aborted) throw new Error('Anulowano eksport');
      if (encodeError) throw encodeError;
      const count = Math.min(chunkSize, mixedAudio.length - offset);
      const planar = new Float32Array(count * 2);
      planar.set(ch0.subarray(offset, offset + count), 0);
      planar.set(ch1.subarray(offset, offset + count), count);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: sr,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sr) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
      chunkIdx++;
      if (audioEncoder.encodeQueueSize > 32) {
        await waitForEncoderSlot(audioEncoder, 16, scheduler, opts.signal, getErr);
      } else if (chunkIdx % 96 === 0) {
        await scheduler.yieldNow();
      }
    }

    // Key perf trick:
    // - GPU H.264 (isHw=true): keep GPU-accelerated canvas for fast texture upload.
    // - CPU H.264 (isHw=false): willReadFrequently=true keeps canvas in RAM and eliminates 45 GB PCIe GPU→CPU stalls!
    const ctx =
      canvas.getContext('2d', { alpha: false, willReadFrequently: !codecCfg.isHw }) ??
      canvas.getContext('2d')!;

    // Event-driven encoder queue ceilings
    const maxQueue = thermalMode === 'quiet' ? 2 : thermalMode === 'balanced' ? 6 : 16;
    const loopStart = performance.now();
    let lastProgressAt = 0;
    let lastUiYield = performance.now();
    let sceneHint = 0;
    let smoothFps = 0;
    let windowFrames = 0;
    let windowStart = loopStart;

    for (let f = 0; f < totalFrames; f++) {
      if (opts.signal?.aborted) throw new Error('Anulowano eksport');
      if (encodeError) throw encodeError;

      const frameStart = performance.now();
      const t = f / fps;
      const segId = getSegmentAtTime(spans, introDur, outroDur, t, sceneHint, extras?.rewindWindow);
      if (segId >= 0 && segId < spans.length) sceneHint = segId;

      const segChanged = segId !== lastSegId;
      const isKey = segChanged || f % keyFrameEvery === 0;
      const reusePrevious = onTwos && f % 2 === 1 && !segChanged && !isKey && heldFrame !== null;

      const { timestamp, duration: frameDurUs } = exportFrameClock(f, fps);
      let frameToEncode: VideoFrame;

      if (reusePrevious && heldFrame) {
        // Zero-copy re-timestamped VideoFrame wrapper (skips Canvas2D draw + GPU readback; H.264 emits instant skip P-frame!)
        try {
          frameToEncode = new VideoFrame(heldFrame, { timestamp, duration: frameDurUs });
        } catch {
          frameToEncode = new VideoFrame(canvas, { timestamp, duration: frameDurUs });
        }
      } else {
        drawAtSegment(ctx, episode, characters, resolved, spans, segId, t, opts.partOverlay, extras);
        lastSegId = segId;
        frameToEncode = new VideoFrame(canvas, { timestamp, duration: frameDurUs });
        if (onTwos) {
          if (heldFrame) {
            try {
              heldFrame.close();
            } catch {}
          }
          try {
            heldFrame = frameToEncode.clone();
          } catch {
            heldFrame = null;
          }
        }
      }

      videoEncoder.encode(frameToEncode, { keyFrame: isKey });
      frameToEncode.close();

      const workMs = performance.now() - frameStart;

      // Event-driven wait — resumes the instant hardware/software encoder frees a slot (zero polling sleep!)
      if (videoEncoder.encodeQueueSize > maxQueue) {
        await waitForEncoderSlot(videoEncoder, Math.max(1, maxQueue - 1), scheduler, opts.signal, getErr);
      }

      const restMs = exportFrameRest(thermalMode, f, workMs);
      if (restMs > 0) {
        await scheduler.sleep(restMs);
        lastUiYield = performance.now();
      } else if (performance.now() - lastUiYield >= 16) {
        // Time budget rather than 24 full renders: Cancel stays responsive even at 1080p.
        await scheduler.yieldNow();
        lastUiYield = performance.now();
      }

      windowFrames++;
      const now = performance.now();
      if (now - lastProgressAt >= 200 || f === totalFrames - 1) {
        lastProgressAt = now;
        const winDt = (now - windowStart) / 1000;
        if (winDt >= 0.4) {
          const instFps = windowFrames / winDt;
          smoothFps = smoothFps > 0 ? smoothFps * 0.65 + instFps * 0.35 : instFps;
          windowFrames = 0;
          windowStart = now;
        }
        const elapsedLoopSec = (now - loopStart) / 1000;
        const avgFps = (f + 1) / Math.max(0.08, elapsedLoopSec);
        const rate = smoothFps > 0 ? smoothFps : avgFps;
        const pct = 22 + Math.round(((f + 1) / totalFrames) * 73);
        let etaSec: number | undefined;
        let etaTxt = '';
        if (f >= 12 && f < totalFrames - 1) {
          etaSec = (totalFrames - f - 1) / Math.max(0.2, rate);
          etaTxt = ` • ok. ${formatDurationShort(etaSec)}`;
        }
        opts.onProgress?.(pct, `Klatka ${f + 1} / ${totalFrames} (${w}×${h})${etaTxt}`, {
          hwAccelerated: codecCfg.isHw,
          latencyMode: codecCfg.latencyMode,
          etaSec,
          fpsRate: f >= 8 ? rate : undefined,
          realtimeFactor: f >= 8 ? rate / fps : undefined,
        });
      }
    }

    if (heldFrame) {
      try {
        heldFrame.close();
      } catch {}
      heldFrame = null;
    }

    opts.onProgress?.(96, 'Finalizowanie pliku MP4...', {
      hwAccelerated: codecCfg.isHw,
      latencyMode: codecCfg.latencyMode,
    });
    await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
    if (encodeError) throw encodeError;
    muxer.finalize();

    const elapsedSec = (performance.now() - exportStartMs) / 1000;
    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    opts.onProgress?.(100, `Gotowe w ${formatDurationShort(elapsedSec)}! MP4 gotowy na YouTube.`, {
      hwAccelerated: codecCfg.isHw,
      latencyMode: codecCfg.latencyMode,
    });
    return {
      blob,
      ext: 'mp4',
      mimeType: 'video/mp4',
      durationSec: totalDur,
      elapsedSec,
      engine: 'webcodecs-mp4',
      hwAccelerated: codecCfg.isHw,
      latencyMode: codecCfg.latencyMode,
    };
  } finally {
    if (heldFrame) {
      try {
        heldFrame.close();
      } catch {}
    }
    try {
      if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {}
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {}
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Universal fallback using browser MediaRecorder (+ optional local FFmpeg MP4 conversion) */
async function exportWithMediaRecorder(
  episode: Episode,
  characters: CharacterConfig[],
  resolved: ResolvedSceneAudio[],
  spans: TimelineSpan[],
  mixedAudio: AudioBuffer,
  introDur: number,
  outroDur: number,
  w: number,
  h: number,
  fps: number,
  exportStartMs: number,
  opts: ExportOptions,
  extras?: InternalTimelineExtras
): Promise<ExportResult> {
  const totalDur = mixedAudio.duration;
  const drawFps = opts.onTwos ? Math.max(12, Math.round(fps / 2)) : fps;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d')!;

  const audioCtx = getAudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const src = audioCtx.createBufferSource();
  src.buffer = mixedAudio;
  src.connect(dest);

  const canvasStream = canvas.captureStream(fps);
  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mp4Candidates = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'];
  const webmCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const list = opts.preferMp4 ? [...mp4Candidates, ...webmCandidates] : [...webmCandidates, ...mp4Candidates];
  const chosenMime = list.find((m) => MediaRecorder.isTypeSupported(m)) || '';

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(combined, {
    ...(chosenMime ? { mimeType: chosenMime } : {}),
    videoBitsPerSecond: getTargetBitrate(w, h, fps),
    audioBitsPerSecond: 192_000,
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  try {
    let sceneHint = 0;
    const initSeg = getSegmentAtTime(spans, introDur, outroDur, 0, 0, extras?.rewindWindow);
    drawAtSegment(ctx, episode, characters, resolved, spans, initSeg, 0, opts.partOverlay, extras);
    recorder.start(250);
    src.start();
    const t0 = performance.now();
    const minFrameGapMs = 1000 / drawFps;
    let lastDrawAt = t0;
    let lastProgressAt = 0;

    await new Promise<void>((resolve, reject) => {
      const step = () => {
        if (opts.signal?.aborted) {
          try {
            src.stop();
          } catch {}
          recorder.stop();
          reject(new Error('Anulowano eksport'));
          return;
        }
        const now = performance.now();
        const elapsed = (now - t0) / 1000;
        if (now - lastDrawAt >= minFrameGapMs - 2) {
          lastDrawAt = now;
          const clamped = Math.min(totalDur, elapsed);
          const seg = getSegmentAtTime(spans, introDur, outroDur, clamped, sceneHint, extras?.rewindWindow);
          if (seg >= 0 && seg < spans.length) sceneHint = seg;
          drawAtSegment(ctx, episode, characters, resolved, spans, seg, clamped, opts.partOverlay, extras);
        }
        if (now - lastProgressAt >= 220) {
          lastProgressAt = now;
          const pct = 20 + Math.min(72, Math.round((elapsed / totalDur) * 72));
          const rem = Math.max(0, totalDur - elapsed);
          opts.onProgress?.(
            pct,
            `Nagrywanie wideo ${elapsed.toFixed(1)}s / ${totalDur.toFixed(1)}s • ok. ${formatDurationShort(rem)}`,
            { etaSec: rem, realtimeFactor: 1 }
          );
        }
        if (elapsed >= totalDur + 0.08) {
          try {
            src.stop();
          } catch {}
          recorder.stop();
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

    await stopped;
  } finally {
    canvasStream.getTracks().forEach((tr) => tr.stop());
    canvas.width = 0;
    canvas.height = 0;
  }

  const rawMime = chosenMime || 'video/webm';
  const rawBlob = new Blob(chunks, { type: rawMime });
  const elapsedSec = (performance.now() - exportStartMs) / 1000;

  if (rawMime.includes('mp4')) {
    opts.onProgress?.(100, `Gotowe w ${formatDurationShort(elapsedSec)}! MP4 gotowy na YouTube.`);
    return {
      blob: rawBlob,
      ext: 'mp4',
      mimeType: 'video/mp4',
      durationSec: totalDur,
      elapsedSec,
      engine: 'mediarecorder-mp4',
    };
  }

  if (opts.preferMp4) {
    try {
      const cap = await fetch('/api/capabilities');
      if (cap.ok) {
        const { serverMp4 } = (await cap.json()) as { serverMp4?: boolean };
        if (serverMp4) {
          opts.onProgress?.(94, 'Konwersja do MP4 (FFmpeg H.264/AAC)...');
          const conv = await fetch('/api/convert-mp4', { method: 'POST', body: rawBlob });
          if (conv.ok) {
            const mp4Blob = await conv.blob();
            const totalElapsed = (performance.now() - exportStartMs) / 1000;
            opts.onProgress?.(100, `Gotowe w ${formatDurationShort(totalElapsed)}! MP4 gotowy na YouTube.`);
            return {
              blob: mp4Blob,
              ext: 'mp4',
              mimeType: 'video/mp4',
              durationSec: totalDur,
              elapsedSec: totalElapsed,
              engine: 'ffmpeg-mp4',
            };
          }
        }
      }
    } catch {
      // Fall back cleanly to WebM (accepted directly by YouTube!)
    }
  }

  opts.onProgress?.(100, `Gotowe w ${formatDurationShort(elapsedSec)}! WebM gotowy na YouTube.`);
  return {
    blob: rawBlob,
    ext: 'webm',
    mimeType: rawMime,
    durationSec: totalDur,
    elapsedSec,
    engine: 'mediarecorder-webm',
  };
}

export async function exportEpisodeVideo(
  rawEpisode: Episode,
  characters: CharacterConfig[],
  opts: ExportOptions
): Promise<ExportResult> {
  if (rawEpisode.scenes.length === 0) {
    throw new Error('Odcinek nie ma żadnych scen do wyeksportowania.');
  }

  if (opts.monteTrailer) {
    rawEpisode = prepareMonteTrailer(rawEpisode);
    opts = {...opts, includeDemoAudio:false, sceneRange:undefined, sceneIndices:undefined, tightenPausesSec:undefined, rewindInsert:undefined, aspectRatioOverride:undefined, subtitleStyleOverride:undefined, onTwos:false,
      partOverlay:{partNumber:1,totalParts:1,showBadge:false,ytPromoOutro:{headline:'CO BYŁO DALEJ?',episodeTitle:'JAK POWSTAŁO MONTE CASINO?',youtubeHandle:'ODLOTek'}}};
  }
  // Optional arbitrary scene sequence (flash-forward YT trailers) OR contiguous range slice
  let episode = rawEpisode;
  if (opts.sceneIndices && opts.sceneIndices.length > 0) {
    const n = rawEpisode.scenes.length;
    const picked = opts.sceneIndices
      .map((i) => Math.round(i))
      .filter((i) => i >= 0 && i < n)
      .map((i) => rawEpisode.scenes[i]);
    if (picked.length === 0) {
      throw new Error('Brak poprawnych scen do wyrenderowania zwiastuna.');
    }
    episode = {
      ...rawEpisode,
      scenes: picked,
      includeIntro: false,
      includeOutro: false,
    };
  } else if (opts.sceneRange) {
    const n = rawEpisode.scenes.length;
    const s = Math.max(0, Math.min(n - 1, opts.sceneRange.startIdx));
    const e = Math.max(s, Math.min(n - 1, opts.sceneRange.endIdx));
    episode = {
      ...rawEpisode,
      scenes: rawEpisode.scenes.slice(s, e + 1),
      includeIntro: opts.sceneRange.includeIntro ?? false,
      includeOutro: opts.sceneRange.includeOutro ?? false,
    };
  }
  if (opts.tightenPausesSec !== undefined && opts.tightenPausesSec >= 0) {
    const cap = opts.tightenPausesSec;
    episode = {
      ...episode,
      scenes: episode.scenes.map((sc) => ({
        ...sc,
        pauseAfterSec: Math.min(cap, Math.max(0, sc.pauseAfterSec || 0)),
      })),
    };
  }
  if (opts.aspectRatioOverride || opts.subtitleStyleOverride) {
    episode = {
      ...episode,
      aspectRatio: opts.aspectRatioOverride ?? episode.aspectRatio,
      subtitleStyle: opts.subtitleStyleOverride ?? episode.subtitleStyle,
    };
  }
  const exportStartMs = performance.now();
  const thermalMode: ExportThermalMode = opts.thermalMode ?? 'balanced';
  const scheduler = createUnthrottledScheduler();

  // Keep laptop screen awake during export so the OS doesn't throttle or sleep mid-render
  let wakeLock: { release: () => Promise<void> } | null = null;
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (wl) wakeLock = await wl.request('screen');
  } catch {
    wakeLock = null;
  }

  try {
    opts.onProgress?.(3, 'Ładowanie grafik i logo ODLOTek...');
    await preloadAllEpisodeAssets(episode);

    // Parallel batched audio decode + DSP (3× faster across 52 recorded scenes!)
    const demoMode = opts.includeDemoAudio ? (episode.demoVoiceMode === 'silent' ? 'silent' : 'babble') : 'silent';
    const totalScenes = episode.scenes.length;
    const resolved = new Array<ResolvedSceneAudio>(totalScenes);
    const batchSize = thermalMode === 'quiet' ? 2 : 4;
    let doneScenes = 0;

    for (let start = 0; start < totalScenes; start += batchSize) {
      if (opts.signal?.aborted) throw new Error('Anulowano eksport');
      const end = Math.min(totalScenes, start + batchSize);
      const batchPromises: Promise<void>[] = [];
      for (let i = start; i < end; i++) {
        batchPromises.push(
          resolveSceneAudio(episode.scenes[i], characters, demoMode, 48000).then((r) => {
            resolved[i] = r;
            doneScenes++;
          })
        );
      }
      await Promise.all(batchPromises);
      opts.onProgress?.(
        5 + Math.round((doneScenes / totalScenes) * 10),
        `Przetwarzanie audio scen ${doneScenes}/${totalScenes}...`
      );
      if (thermalMode === 'quiet') await scheduler.sleep(4);
      else await scheduler.yieldNow();
    }

    if (opts.monteTrailer && resolved.some(scene => !scene.voiceBuffer || !scene.isRealMic)) {
      throw new Error('Zwiastun wymaga oryginalnych nagrań wszystkich wybranych scen. Uzupełnij brakujące audio.');
    }
    const hasYtPromoOutro = Boolean(opts.partOverlay?.ytPromoOutro);
    const hasCliffhangerOutro = Boolean(opts.partOverlay?.cliffhangerCard) || hasYtPromoOutro;
    const introDur = episode.includeIntro ? INTRO_DURATION_SEC : 0;
    const outroDur = hasYtPromoOutro
      ? YT_PROMO_OUTRO_DURATION_SEC
      : opts.partOverlay?.cliffhangerCard
      ? CLIFFHANGER_DURATION_SEC
      : episode.includeOutro
      ? OUTRO_DURATION_SEC
      : 0;
    const { spans, rewindWindow } = buildTimelineSpans(resolved, introDur, opts.rewindInsert);

    // Pre-render the creator's REAL 16:9 YouTube thumbnail onto a compact offscreen canvas once!
    let thumbCanvas: HTMLCanvasElement | null = null;
    if (opts.partOverlay?.ytPromoOutro?.thumbnailConfig && typeof document !== 'undefined') {
      const tc = opts.partOverlay.ytPromoOutro.thumbnailConfig;
      if (tc.propId === 'custom' && tc.customPropImageId) {
        await preloadCustomImage(tc.customPropImageId).catch(() => {});
      }
      thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 960;
      thumbCanvas.height = 540;
      const tctx = thumbCanvas.getContext('2d');
      if (tctx) {
        renderThumbnail(tctx, { ...tc, aspectRatio: '16:9' }, characters, { showSafeZones: false });
      }
    }
    const extras: InternalTimelineExtras = { rewindWindow, thumbCanvas };

    opts.onProgress?.(16, 'Przygotowywanie ścieżki głosu...');
    // Podkład muzyczny (#11) — jeśli odcinek go ma; inaczej miks zostaje głosowy.
    const music = await loadMusicBedForMix(episode);
    const mixedAudio = await mixFullEpisodeAudio(
      episode,
      resolved,
      introDur,
      outroDur,
      48000,
      2,
      {
        cliffhangerOutro: hasCliffhangerOutro,
        rewindInsert: rewindWindow && opts.rewindInsert
          ? { afterIndex: opts.rewindInsert.afterIndex, durationSec: REWIND_CARD_DURATION_SEC }
          : undefined,
        music,
      }
    );

    if (opts.monteTrailer) {
      if (mixedAudio.duration > 180) throw new Error('Ten wycinek z nagraniami przekracza 3 minuty. Skróć zakres świadomie — zwiastun nie został automatycznie przycięty.');
      const source = document.createElement('canvas');
      const sourceSize = getCanvasSize('16:9', opts.resolution);
      source.width=sourceSize.w;source.height=sourceSize.h;extras.portraitSource=source;
    }
    const { w, h } = getCanvasSize(opts.monteTrailer ? '9:16' : episode.aspectRatio, opts.resolution);
    if (opts.preferMp4) {
      const wc = await probeWebCodecsMp4(w, h, opts.fps);
      if (wc.ok) {
        for (const cfg of wc.configs) {
          try {
            return await exportWithWebCodecsMp4(
              episode,
              characters,
              resolved,
              spans,
              mixedAudio,
              introDur,
              outroDur,
              w,
              h,
              opts.fps,
              cfg,
              scheduler,
              exportStartMs,
              opts,
              extras
            );
          } catch (err) {
            if (opts.signal?.aborted) throw err;
            console.warn(`WebCodecs MP4 (${cfg.codec}, ${cfg.hardwareAcceleration}, ${cfg.latencyMode ?? 'default'}) fallback:`, err);
          }
        }
      }
    }

    return await exportWithMediaRecorder(
      episode,
      characters,
      resolved,
      spans,
      mixedAudio,
      introDur,
      outroDur,
      w,
      h,
      opts.fps,
      exportStartMs,
      opts,
      extras
    );
  } finally {
    scheduler.dispose();
    if (wakeLock) {
      try {
        await wakeLock.release();
      } catch {}
    }
    // Release high-res offscreen background, subtitle & watermark GPU textures immediately after export finishes or cancels!
    clearBackgroundCache();
  }
}
