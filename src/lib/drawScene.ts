import { GATE_CALL, COIN_THROW, COIN_FINAL, COIN_GULP, coinProgress, isCoinChoking, coinSurpriseMouth, gateDialogueMouth } from './gateCoinDirection';
import { PATRON_SCENE_ID, drawPatronHoop, drawPatronBall } from './patronScene';
import { directUnreleasedVisuals, unreleasedBodyHeight } from './unreleasedVisualDirection';
import type {
  ArmPose,
  AspectRatio,
  BackgroundId,
  BrandingConfig,
  BuiltinPropId,
  CastKeyframe,
  Emotion,
  CharacterConfig,
  Episode,
  PropAnchor,
  Scene,
  SceneCastMember,
  SceneProp,
  StageSlot,
  SubtitleStyle,
  ThumbnailConfig,
} from '../types/studio';
import { getCachedImage } from './audioStore';
import { getSceneMotion } from './sceneMotion';
import { directMmaZuliScene, getMmaDriverKnockoutPose } from './mmaZuliDirection';
import { getMmaShotPlan, type MmaSetVariant } from '../data/mmaShotPlan';
import { drawCharacter, getCharacterHandPosition, getCharacterMouthLocal, getCharacterMouthPosition } from './drawCharacter';
import {
  drawCoinToss, drawCoinChoke, drawFallingPapers,
  drawKrakowBackground,
  drawGoldChain,
  drawKrakowPropArt,
  drawKrakowSetBack,
  drawKrakowSetFront,
  isKrakowScene,
  KRAKOW_PROP_METRICS,
  krakowLeverKnob,
  krakowSlotLayout,
  krakowJetExitPosition, krakowBelfryPose,
  paintKrakowPhoto,
} from './monteCassino';

export const INTRO_DURATION_SEC = 1.65;
export const OUTRO_DURATION_SEC = 1.9;
export const CLIFFHANGER_DURATION_SEC = 1.65;
export const REWIND_CARD_DURATION_SEC = 1.05;
export const YT_PROMO_OUTRO_DURATION_SEC = 2.6;

export interface CliffhangerCardOptions {
  headline?: string;
  ctaText?: string;
  subText?: string;
  handle?: string;
}

export interface YouTubePromoOutroOptions {
  headline?: string;        // e.g. "CAŁOŚĆ NA YOUTUBE!"
  episodeTitle: string;     // e.g. "Śliskie wyjście na sushi"
  fullDurationLabel?: string; // e.g. "3:20"
  youtubeHandle: string;    // e.g. "@ODLOTek-yt"
  searchQuery?: string;     // e.g. "ODLOTek sushi" (huge for <1000 TT followers without bio link!)
  subText?: string;         // e.g. "Sprawdź co było dalej — bez cięć!"
  thumbCanvas?: HTMLCanvasElement | null;
}

export type CanvasResolutionPreset = '360p' | '480p' | '540p' | '720p' | '1080p';

export function getCanvasSize(aspectRatio: AspectRatio, resolution: CanvasResolutionPreset = '720p') {
  if (aspectRatio === '9:16') {
    if (resolution === '360p') return { w: 360, h: 640 };
    if (resolution === '480p') return { w: 480, h: 854 };
    if (resolution === '540p') return { w: 540, h: 960 };
    return resolution === '1080p' ? { w: 1080, h: 1920 } : { w: 720, h: 1280 };
  }
  if (resolution === '360p') return { w: 640, h: 360 };
  if (resolution === '480p') return { w: 854, h: 480 };
  if (resolution === '540p') return { w: 960, h: 540 };
  return resolution === '1080p' ? { w: 1920, h: 1080 } : { w: 1280, h: 720 };
}

/** Ruchy elementów sceny — wersja „bez kluczy”: kilka czytelnych presetów,
 *  liczonych z czasu sceny. Zwraca przesunięcie w ułamkach kadru, mnożnik
 *  skali i dodatkowy obrót (radiany). */
/**
 * Klucze ruchu: próbkowanie trasy postaci w danym momencie sceny.
 * `t` w kluczach to udział w długości sceny (0..1); czas spoza zakresu
 * przycina się do pierwszego/ostatniego klucza, a między kluczami jest
 * wygładzenie (smoothstep), żeby ruch nie był kanciasty.
 */
export function sampleCastKeys(
  keys: CastKeyframe[] | undefined,
  time: number,
  duration: number
): { x: number; y: number; rotation?: number } | null {
  if (!keys || keys.length === 0) return null;
  const dur = Math.max(0.2, duration);
  const t = Math.max(0, Math.min(1, time / dur));
  const sorted = [...keys].filter((k) => Number.isFinite(k.t) && Number.isFinite(k.x) && Number.isFinite(k.y)).sort((a, b) => a.t - b.t);
  if (sorted.length === 0) return null;
  if (sorted.length === 1 || t <= sorted[0].t) {
    const k = sorted[0];
    return { x: k.x, y: k.y, rotation: k.rotation };
  }
  if (t >= sorted[sorted.length - 1].t) {
    const k = sorted[sorted.length - 1];
    return { x: k.x, y: k.y, rotation: k.rotation };
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = Math.max(1e-4, b.t - a.t);
      const raw = (t - a.t) / span;
      const p = raw * raw * (3 - 2 * raw);
      const rotation =
        typeof a.rotation === 'number' || typeof b.rotation === 'number'
          ? (a.rotation ?? 0) + ((b.rotation ?? a.rotation ?? 0) - (a.rotation ?? 0)) * p
          : undefined;
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, rotation };
    }
  }
  return { x: sorted[sorted.length - 1].x, y: sorted[sorted.length - 1].y };
}

/**
 * Okno obecności postaci w scenie (udziały 0..1 długości sceny).
 * Postać istnieje od `enterAt` do `exitAt`; brak wartości = cała scena.
 */
export function castPresenceWindow(
  enterAt: number | undefined,
  exitAt: number | undefined,
  duration: number
): { from: number; to: number } {
  const dur = Math.max(0.2, duration);
  const a = Math.max(0, Math.min(1, typeof enterAt === 'number' ? enterAt : 0));
  const b = Math.max(0, Math.min(1, typeof exitAt === 'number' ? exitAt : 1));
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return { from: lo * dur, to: hi * dur };
}

/** Czy postać jest w kadrze w danym momencie (czas sceny w sekundach). */
export function isCastPresent(
  enterAt: number | undefined,
  exitAt: number | undefined,
  time: number,
  duration: number
): boolean {
  const { from, to } = castPresenceWindow(enterAt, exitAt, duration);
  // Puste okno (enterAt === exitAt) traktujemy jak „cała scena”, żeby nie zniknęła
  // postać, której twórca tylko musnął suwak.
  if (to - from < 0.05) return true;
  // Ogon: postać bez własnego `exitAt` zostaje w kadrze także w ostatnich
  // klatkach (pauza po kwestii) — wcześniej znikała przed cięciem, co zgłaszał
  // właściciel. Jawne `exitAt` nadal działa co do klatki.
  const tail = typeof exitAt === 'number' ? 0 : Math.max(0.32, duration * 0.05);
  return time >= from - 1e-6 && time <= to + tail + 1e-6;
}

function castMotionTransform(
  preset: SceneCastMember['motion'],
  time: number,
  duration: number
): { dx: number; dy: number; scale: number; rotation: number } {
  const dur = Math.max(0.4, duration);
  const t = Math.max(0, Math.min(dur, time));
  const enter = Math.min(1, t / 0.42);
  const ease = 1 - Math.pow(1 - enter, 3);
  switch (preset) {
    case 'pop':
      return { dx: 0, dy: 0, scale: 0.55 + 0.45 * ease + Math.sin(enter * Math.PI) * 0.06, rotation: 0 };
    case 'slide-left': {
      const out = Math.max(0, Math.min(1, (t / dur - 0.82) / 0.18));
      return { dx: (1 - ease) * -0.55 + out * -0.35, dy: 0, scale: 1, rotation: 0 };
    }
    case 'slide-right': {
      const out = Math.max(0, Math.min(1, (t / dur - 0.82) / 0.18));
      return { dx: (1 - ease) * 0.55 + out * 0.35, dy: 0, scale: 1, rotation: 0 };
    }
    case 'float':
      return { dx: Math.sin(t * 1.1) * 0.006, dy: Math.sin(t * 1.6 + 0.4) * 0.006, scale: 1, rotation: Math.sin(t * 1.1) * 0.02 };
    case 'bob':
      return { dx: 0, dy: Math.abs(Math.sin(t * 3.4)) * -0.012, scale: 1, rotation: Math.sin(t * 3.4) * 0.03 };
    case 'shake': {
      const fade = Math.max(0, 1 - t / Math.max(0.6, dur * 0.55));
      return { dx: Math.sin(t * 38) * 0.008 * fade, dy: Math.sin(t * 47 + 1) * 0.005 * fade, scale: 1, rotation: Math.sin(t * 33) * 0.02 * fade };
    }
    case 'pulse':
      return { dx: 0, dy: 0, scale: 1 + Math.sin(t * 3.1) * 0.03, rotation: 0 };
    case 'spin-in':
      return { dx: 0, dy: 0, scale: 0.7 + 0.3 * ease, rotation: (1 - ease) * -Math.PI * 0.6 };
    // Chód „kaczką”: całe ciało przechyla się na boki i podskakuje — dokładnie to,
    // o co prosił właściciel („kołysanie na boki, kończyny bez zmian”).
    case 'waddle': {
      const swing = Math.sin(t * 5.6);
      return {
        dx: swing * 0.0075,
        dy: -Math.abs(Math.cos(t * 5.6)) * 0.007,
        scale: 1 + Math.sin(t * 11.2) * 0.012,
        rotation: swing * 0.085,
      };
    }
    default:
      return { dx: 0, dy: 0, scale: 1, rotation: 0 };
  }
}

export type SceneHitRegion = { kind: 'speaker' | 'extra' | 'prop' | 'text'; index?: number; x: number; y: number; width: number; height: number };

export interface RenderFrameOptions {
  /** Preview-only hit regions, in normalized canvas coordinates. */
  onHitRegions?: (regions: SceneHitRegion[]) => void;
  /** Cache rendered room backgrounds offscreen across animation frames for silky live preview & cool video export */
  previewCache?: boolean;
  /** Mobile/low-RAM mode: avoids expensive per-frame CPU ctx.filter blurs & limits GPU cache size */
  fastMode?: boolean;
  /** Skip expensive per-frame CPU ctx.filter blur on peeking background extras (keeps dim separation & full quality) */
  skipCharBlur?: boolean;
  /**
   * Poprzednia scena do cross-dissolve: jej ostatnia klatka przechodzi w tę scenę.
   * Podawana przez podgląd i eksporter (renderer sam nie zna sąsiadów).
   */
  dissolveFrom?: { scene: Scene; speakDuration: number };
}

interface BgCacheEntry {
  canvas: HTMLCanvasElement;
  timeBucket: number;
}

const bgLayerCache = new Map<string, BgCacheEntry>();
let bgCacheDims = '';
let blurScratchCanvas: HTMLCanvasElement | null = null;
let dissolveScratch: HTMLCanvasElement | null = null;
let wmCacheCanvas: HTMLCanvasElement | null = null;
let wmCacheKey = '';
let wmCachePad = 0;
let subCacheCanvas: HTMLCanvasElement | null = null;
let subCacheKey = '';
let subCacheY = 0;
let subWrapKey = '';
let subWrapPages: string[][] = [];
let subWrapWeights: number[] = [];
let bypassSafeBlurDepth = 0;

function releaseCanvas(c: HTMLCanvasElement | null | undefined) {
  if (!c) return;
  try {
    c.width = 0;
    c.height = 0;
  } catch {}
}

/** Explicitly release offscreen background, subtitle & watermark GPU bitmaps (critical on laptops after export & low-RAM phones!) */
export function clearBackgroundCache() {
  for (const entry of bgLayerCache.values()) {
    releaseCanvas(entry.canvas);
  }
  bgLayerCache.clear();
  releaseCanvas(blurScratchCanvas);
  blurScratchCanvas = null;
  releaseCanvas(wmCacheCanvas);
  wmCacheCanvas = null;
  wmCacheKey = '';
  wmCachePad = 0;
  releaseCanvas(subCacheCanvas);
  subCacheCanvas = null;
  subCacheKey = '';
  subCacheY = 0;
  subWrapKey = '';
  subWrapPages = [];
  subWrapWeights = [];
  bgCacheDims = '';
}

function makeOffscreen(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function getBgTimeBucket(bg: BackgroundId, time: number, fastMode: boolean): number {
  if (bg === 'room-rice-chaos' || bg === 'room-odlot') return Math.floor(time * (fastMode ? 4 : 10));
  if (bg === 'room-sushi-bar' || bg === 'room-zabka-rollers') return Math.floor(time * (fastMode ? 3 : 8));
  if (bg === 'room-sushi-street' || bg === 'room-street') return fastMode ? 0 : Math.floor(time * 4);
  // Neon KASYNO mruga — 4 klatki na sekundę wystarczą i nadal jest tanio.
  if (bg === 'room-kasyno-street') return fastMode ? 0 : Math.floor(time * 4);
  if (bg === 'room-studio' || bg === 'room-night' || bg === 'room-night-bench' || bg === 'room-bus-night' || bg === 'room-bus-morning') return fastMode ? 0 : Math.floor(time * 2);
  // Static/near-static rooms & solid-* flat backdrops: draw ONCE and reuse every frame!
  return 0;
}

function drawBackgroundCached(
  ctx: CanvasRenderingContext2D,
  bg: BackgroundId,
  w: number,
  h: number,
  time: number,
  customColor: string | undefined,
  customImageId: string | undefined,
  blurred: boolean,
  fastMode: boolean,
  bgZoom = 1
) {
  // Custom uploaded images may finish loading asynchronously; skip caching if not loaded yet
  if (bg === 'custom' && customImageId && !getCachedImage(customImageId)) {
    drawBackground(ctx, bg, w, h, time, customColor, customImageId, bgZoom);
    return;
  }

  const maxEntries = fastMode ? 3 : 7;
  const dimKey = `${w}x${h}:${fastMode ? 'f' : 'q'}`;
  if (bgCacheDims !== dimKey) {
    clearBackgroundCache();
    bgCacheDims = dimKey;
  }

  const bucket = getBgTimeBucket(bg, time, fastMode);
  const key = `${bg}|${customColor ?? ''}|${customImageId ?? ''}|${blurred ? 'b' : 's'}|z${bgZoom}`;
  let entry = bgLayerCache.get(key);

  if (!entry || entry.timeBucket !== bucket) {
    // For blurred closeups, render at ~0.26–0.36x scale -> GPU bilinear upscale yields silky DOF blur in <0.3ms (works on iOS Safari too!)
    const targetW = blurred ? Math.max(140, Math.round(w * (fastMode ? 0.25 : 0.34))) : w;
    const targetH = blurred ? Math.max(140, Math.round(h * (fastMode ? 0.25 : 0.34))) : h;

    const canvas = entry?.canvas ?? makeOffscreen(targetW, targetH);
    if (!canvas) {
      drawBackground(ctx, bg, w, h, time, customColor, customImageId);
      return;
    }
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const octx = canvas.getContext('2d');
    if (!octx) {
      drawBackground(ctx, bg, w, h, time, customColor, customImageId, bgZoom);
      return;
    }

    const quantizedTime = bucket === 0 ? 0.25 : time;
    octx.clearRect(0, 0, targetW, targetH);
    // Avoid software CPU ctx.filter pauses on low-RAM Android devices!
    const skipInnerBlur = blurred || fastMode;
    if (skipInnerBlur) bypassSafeBlurDepth++;
    try {
      drawBackground(octx, bg, targetW, targetH, quantizedTime, customColor, customImageId, bgZoom);
    } finally {
      if (skipInnerBlur) bypassSafeBlurDepth--;
    }

    // Extra ultra-cheap box-blur bounce for smooth bokeh on blurred closeup caches
    if (blurred) {
      const tinyW = Math.max(84, Math.round(targetW * 0.54));
      const tinyH = Math.max(84, Math.round(targetH * 0.54));
      if (!blurScratchCanvas) blurScratchCanvas = makeOffscreen(tinyW, tinyH);
      if (blurScratchCanvas) {
        if (blurScratchCanvas.width !== tinyW || blurScratchCanvas.height !== tinyH) {
          blurScratchCanvas.width = tinyW;
          blurScratchCanvas.height = tinyH;
        }
        const sctx = blurScratchCanvas.getContext('2d');
        if (sctx) {
          sctx.imageSmoothingEnabled = true;
          sctx.imageSmoothingQuality = 'high';
          sctx.clearRect(0, 0, tinyW, tinyH);
          sctx.drawImage(canvas, 0, 0, tinyW, tinyH);
          octx.imageSmoothingEnabled = true;
          octx.imageSmoothingQuality = 'high';
          octx.clearRect(0, 0, targetW, targetH);
          octx.drawImage(blurScratchCanvas, 0, 0, targetW, targetH);
        }
      }
    }

    if (entry) {
      bgLayerCache.delete(key);
    } else if (bgLayerCache.size >= maxEntries) {
      const oldest = bgLayerCache.keys().next().value;
      if (oldest) {
        const oldEntry = bgLayerCache.get(oldest);
        releaseCanvas(oldEntry?.canvas);
        bgLayerCache.delete(oldest);
      }
    }
    entry = { canvas, timeBucket: bucket };
    bgLayerCache.set(key, entry);
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = blurred ? 'high' : 'low';
  ctx.drawImage(entry.canvas, 0, 0, w, h);
  ctx.restore();
}

/** Deterministic blink (~once every 3.4s for 0.13s) */
export function isBlinkingAt(time: number, seedOffset = 0): boolean {
  const cycle = 3.4 + (seedOffset % 1.3);
  const t = (time + seedOffset * 1.7) % cycle;
  return t > cycle - 0.13;
}

/** Safely execute draw calls with resolution-independent Gaussian DOF blur (no-op fallback if unsupported) */
function withSafeBlur(ctx: CanvasRenderingContext2D, blurPxAt720: number, w: number, h: number, fn: () => void) {
  if (bypassSafeBlurDepth > 0) {
    ctx.save();
    try {
      fn();
    } finally {
      ctx.restore();
    }
    return;
  }
  const rs = Math.min(w, h) / 720;
  const px = blurPxAt720 * rs;
  ctx.save();
  const canFilter = px > 0.15 && 'filter' in ctx;
  if (canFilter) {
    try {
      ctx.filter = `blur(${px.toFixed(2)}px)`;
    } catch {}
  }
  try {
    fn();
  } finally {
    if (canFilter) {
      try {
        ctx.filter = 'none';
      } catch {}
    }
    ctx.restore();
  }
}

/** Draw simple receding 1-point perspective floor tiles/planks + wall ambient occlusion shadow */
function drawPerspectiveFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  topColor: string,
  botColor: string,
  lineColor: string,
  cols = 8,
  rows = 4
) {
  const fGrad = ctx.createLinearGradient(0, floorY, 0, h);
  fGrad.addColorStop(0, topColor);
  fGrad.addColorStop(1, botColor);
  ctx.fillStyle = fGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  // Subtle perspective lines converging toward horizon center
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, floorY, w, h - floorY);
  ctx.clip();
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.0028);
  const vpX = w * 0.5;
  for (let i = -cols; i <= cols; i++) {
    const bx = vpX + (i / cols) * w * 1.35;
    ctx.beginPath();
    ctx.moveTo(vpX + (bx - vpX) * 0.34, floorY);
    ctx.lineTo(bx, h);
    ctx.stroke();
  }
  // Horizontal receding row dividers (quadratic spacing = true 1-point foreshortening!)
  for (let r = 1; r <= rows; r++) {
    const frac = Math.pow(r / (rows + 0.4), 1.65);
    const ry = floorY + (h - floorY) * frac;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }
  // Soft wall-floor ambient occlusion contact shadow
  const ao = ctx.createLinearGradient(0, floorY, 0, floorY + (h - floorY) * 0.28);
  ao.addColorStop(0, 'rgba(10, 14, 22, 0.24)');
  ao.addColorStop(1, 'rgba(10, 14, 22, 0)');
  ctx.fillStyle = ao;
  ctx.fillRect(0, floorY, w, (h - floorY) * 0.28);
  ctx.restore();
}

/** Simple minimalist background bystander silhouette (drawn inside withSafeBlur for 2.5D depth!) */
function drawBlurredBystander(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  shirtColor: string,
  time: number,
  seed: number,
  opts?: { hasBasket?: boolean; hasPhone?: boolean; hatColor?: string; seated?: boolean; bodyTint?: string; alpha?: number }
) {
  const bw = height * 0.56;
  const sway = Math.sin(time * 1.7 + seed * 2.3) * height * 0.012;
  const breath = Math.sin(time * 2.2 + seed) * height * 0.01;
  ctx.save();
  ctx.globalAlpha = opts?.alpha ?? 0.78;
  ctx.translate(x + sway, baseY);

  // Soft floor shadow when standing
  if (!opts?.seated) {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 3, bw * 0.56, height * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const hCur = height + breath;
  // White/tinted capsule head & body
  ctx.fillStyle = opts?.bodyTint ?? '#eef2f6';
  ctx.strokeStyle = 'rgba(16, 20, 28, 0.55)';
  ctx.lineWidth = Math.max(2, height * 0.032);
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -hCur, bw, hCur, [bw * 0.48, bw * 0.48, opts?.seated ? 6 : bw * 0.2, opts?.seated ? 6 : bw * 0.2]);
  ctx.fill();

  // Colored shirt / jacket lower half (clipped inside body)
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shirtColor;
  ctx.fillRect(-bw * 0.6, -hCur * 0.54, bw * 1.2, hCur * 0.6);
  ctx.restore();
  ctx.stroke();

  // Optional tiny beanie/cap silhouette
  if (opts?.hatColor) {
    ctx.fillStyle = opts.hatColor;
    ctx.beginPath();
    ctx.arc(0, -hCur + bw * 0.36, bw * 0.49, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Soft distant face dots (very subtle so viewer ignores them as bg people!)
  ctx.fillStyle = 'rgba(18, 22, 30, 0.45)';
  ctx.beginPath();
  ctx.arc(-bw * 0.16, -hCur * 0.72, Math.max(1.8, height * 0.022), 0, Math.PI * 2);
  ctx.arc(bw * 0.14, -hCur * 0.72, Math.max(1.8, height * 0.022), 0, Math.PI * 2);
  ctx.fill();

  // Optional green shopping basket (for Żabka queue!)
  if (opts?.hasBasket) {
    ctx.fillStyle = '#0c8a43';
    ctx.strokeStyle = 'rgba(14,16,20,0.45)';
    ctx.lineWidth = Math.max(1.5, height * 0.022);
    ctx.beginPath();
    ctx.roundRect(bw * 0.32, -hCur * 0.26, bw * 0.52, hCur * 0.22, 4);
    ctx.fill();
    ctx.stroke();
  }

  // Optional glowing phone in hand
  if (opts?.hasPhone) {
    ctx.fillStyle = '#242b38';
    ctx.fillRect(-bw * 0.62, -hCur * 0.52, bw * 0.18, hCur * 0.15);
    ctx.fillStyle = 'rgba(130, 225, 255, 0.65)';
    ctx.fillRect(-bw * 0.59, -hCur * 0.5, bw * 0.12, hCur * 0.11);
  }

  ctx.restore();
}

// ============================================================
// BACKGROUNDS (flat vibrant BEczKA solids + layered 2.5D scenes)
// ============================================================
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bg: BackgroundId,
  w: number,
  h: number,
  time: number,
  customColor?: string,
  customBgImageId?: string,
  bgZoom = 1
) {
  const solids: Partial<Record<BackgroundId, string>> = {
    // Replaced harsh blinding white with sleek eye-friendly Studio Navy Slate so white ODLOTek & yellow subs POP!
    'solid-white': '#2b3a55',
    'solid-blue': '#0b2bff',
    'solid-yellow': '#ffe600',
    'solid-pink': '#ff66a8',
    'solid-purple': '#8b3dff',
    'solid-cyan': '#00d8ff',
    'solid-green': '#10b95a',
    'solid-dark': '#12151c',
    'solid-orange': '#ff5d22',
  };

  if (bg === 'custom' && customBgImageId) {
    const img = getCachedImage(`custom:${customBgImageId}`);
    if (img) {
      const scale = Math.max(w / img.width, h / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return;
    }
  }

  if (solids[bg]) {
    const baseHex = customColor || solids[bg]!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle crisp studio spotlight + vignette so white ODLOTek pops cleanly off every narrator card!
    const isLightCard = bg === 'solid-yellow' || bg === 'solid-cyan';
    const g = ctx.createRadialGradient(
      w * 0.5,
      h * 0.42,
      Math.min(w, h) * 0.06,
      w * 0.5,
      h * 0.48,
      Math.max(w, h) * 0.72
    );
    if (bg === 'solid-white') {
      g.addColorStop(0, 'rgba(110, 152, 224, 0.30)');
      g.addColorStop(0.58, 'rgba(43, 58, 85, 0.06)');
      g.addColorStop(1, 'rgba(10, 16, 28, 0.44)');
    } else if (bg === 'solid-dark') {
      g.addColorStop(0, 'rgba(255,255,255,0.09)');
      g.addColorStop(1, 'rgba(0,0,0,0.34)');
    } else {
      g.addColorStop(0, 'rgba(255,255,255,0.22)');
      g.addColorStop(0.68, 'rgba(255,255,255,0)');
      g.addColorStop(1, isLightCard ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.24)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Ultra-subtle studio sweep horizon shading along bottom so solo narrator feels grounded (not floating in void!)
    const swpY = h * 0.76;
    const swp = ctx.createLinearGradient(0, swpY, 0, h);
    swp.addColorStop(0, 'rgba(0,0,0,0)');
    swp.addColorStop(1, bg === 'solid-dark' || bg === 'solid-white' ? 'rgba(0,0,0,0.32)' : 'rgba(14,18,28,0.11)');
    ctx.fillStyle = swp;
    ctx.fillRect(0, swpY, w, h - swpY);

    // Whisper-faint sleek blueprint studio grid on slate narrator card (easy on the eyes, zero white glare!)
    if (bg === 'solid-white') {
      ctx.save();
      ctx.strokeStyle = 'rgba(203, 222, 255, 0.055)';
      ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.0022);
      const step = Math.max(28, Math.round(Math.min(w, h) * 0.068));
      for (let x = 0; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    }
    return;
  }

  // Odcinek krakowski (Rev 30): kasyno, Rynek Główny, wieża Mariacka i klasztor
  // Monte Cassino rysuje osobny moduł — `drawBackground` tylko deleguje.
  if (drawKrakowBackground(ctx, bg, w, h, time, bgZoom)) return;

  const floorY = h * 0.78;
  const stroke = '#0e1014';
  const sw = Math.max(4, Math.min(w, h) * 0.009);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (bg) {
    case 'room-anon': {
      // Soft gradient bedroom wall + warm diagonal sunlight shaft from window
      const wGrad = ctx.createLinearGradient(0, 0, 0, floorY);
      wGrad.addColorStop(0, '#cfdceb');
      wGrad.addColorStop(1, '#e4edf6');
      ctx.fillStyle = wGrad;
      ctx.fillRect(0, 0, w, floorY);

      // Slightly blurred distant wall shelf & potted plant for 2.5D depth
      withSafeBlur(ctx, 1.4, w, h, () => {
        ctx.fillStyle = '#a9825c';
        ctx.fillRect(w * 0.42, h * 0.25, w * 0.22, h * 0.022);
        const bookCols = ['#ff3d1f', '#3b82f6', '#ffe600', '#10b95a'];
        bookCols.forEach((bc, i) => {
          ctx.fillStyle = bc;
          ctx.fillRect(w * (0.44 + i * 0.026), h * (0.18 + (i % 2) * 0.015), w * 0.022, h * (0.07 - (i % 2) * 0.015));
        });
        // Small houseplant pot
        ctx.fillStyle = '#c45d3b';
        ctx.fillRect(w * 0.58, h * 0.205, w * 0.036, h * 0.045);
        ctx.fillStyle = '#228b4d';
        ctx.beginPath();
        ctx.arc(w * 0.598, h * 0.19, Math.min(w, h) * 0.028, 0, Math.PI * 2);
        ctx.fill();
      });

      // Simple Paint window
      const wx = w * 0.08;
      const wy = h * 0.13;
      const ww = w * 0.24;
      const wh = h * 0.29;
      const skyG = ctx.createLinearGradient(0, wy, 0, wy + wh);
      skyG.addColorStop(0, '#6ec5ff');
      skyG.addColorStop(1, '#c8ecff');
      ctx.fillStyle = skyG;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.9;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2);
      ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();

      // Diagonal sunbeam across room!
      ctx.save();
      ctx.fillStyle = 'rgba(255, 248, 210, 0.22)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + ww, wy);
      ctx.lineTo(wx + ww + w * 0.24, floorY);
      ctx.lineTo(wx + w * 0.1, floorY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Poster on right wall with soft drop shadow
      const px = w * 0.72;
      const py = h * 0.16;
      const pw = w * 0.17;
      const ph = h * 0.24;
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(px + 6, py + 7, pw, ph);
      ctx.fillStyle = '#ffe600';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.85;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);
      ctx.fillStyle = '#0e1014';
      ctx.font = `800 ${Math.round(pw * 0.22)}px "Shantell Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ODLOT', px + pw / 2, py + ph * 0.52);

      // Baseboard & perspective wooden planks floor
      ctx.fillStyle = '#9e7c58';
      ctx.fillRect(0, floorY - h * 0.025, w, h * 0.025);
      drawPerspectiveFloor(ctx, w, h, floorY, '#c9a278', '#a37c53', 'rgba(60,36,16,0.22)', 7, 4);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-studio': {
      // Dark cool creator bedroom with 2.5D depth glow & blurred acoustic backdrop!
      const bgGrad = ctx.createLinearGradient(0, 0, 0, floorY);
      bgGrad.addColorStop(0, '#121624');
      bgGrad.addColorStop(0.55, '#1b2033');
      bgGrad.addColorStop(1, '#141724');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, floorY);

      // Subtle purple/cyan corner ambient bounce lights
      const glowL = ctx.createRadialGradient(w * 0.12, h * 0.35, 10, w * 0.12, h * 0.35, w * 0.42);
      glowL.addColorStop(0, 'rgba(0, 216, 255, 0.16)');
      glowL.addColorStop(1, 'rgba(0, 216, 255, 0)');
      ctx.fillStyle = glowL;
      ctx.fillRect(0, 0, w, floorY);
      const glowR = ctx.createRadialGradient(w * 0.88, h * 0.42, 10, w * 0.88, h * 0.42, w * 0.42);
      glowR.addColorStop(0, 'rgba(139, 61, 255, 0.2)');
      glowR.addColorStop(1, 'rgba(139, 61, 255, 0)');
      ctx.fillStyle = glowR;
      ctx.fillRect(0, 0, w, floorY);

      // Slightly blurred distant acoustic foam wall & floating shelf for shallow DOF!
      withSafeBlur(ctx, 1.8, w, h, () => {
        ctx.fillStyle = '#252c44';
        ctx.strokeStyle = '#0c0e14';
        ctx.lineWidth = sw * 0.65;
        const panelW = w * 0.1;
        const panelH = h * 0.1;
        for (let row = 0; row < 2; row++) {
          for (let i = 0; i < 4; i++) {
            const px = w * 0.11 + i * panelW * 1.15;
            const py = h * (0.15 + row * 0.125);
            ctx.fillRect(px, py, panelW, panelH);
            ctx.strokeRect(px, py, panelW, panelH);
            // Acoustic rib lines
            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.beginPath();
            ctx.moveTo(px + panelW * 0.25, py + 4);
            ctx.lineTo(px + panelW * 0.25, py + panelH - 4);
            ctx.moveTo(px + panelW * 0.75, py + 4);
            ctx.lineTo(px + panelW * 0.75, py + panelH - 4);
            ctx.stroke();
            ctx.strokeStyle = '#0c0e14';
          }
        }
        // Subtle bokeh LED dots on back shelf
        ctx.fillStyle = '#2a2220';
        ctx.fillRect(w * 0.68, h * 0.36, w * 0.24, h * 0.02);
        ctx.fillStyle = 'rgba(255, 230, 0, 0.45)';
        ctx.beginPath();
        ctx.arc(w * 0.75, h * 0.33, Math.min(w, h) * 0.022, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0, 216, 255, 0.45)';
        ctx.beginPath();
        ctx.arc(w * 0.85, h * 0.33, Math.min(w, h) * 0.02, 0, Math.PI * 2);
        ctx.fill();
      });

      // Glowing cyan LED strip along ceiling
      ctx.fillStyle = '#00d8ff';
      ctx.fillRect(0, h * 0.058, w, Math.max(6, h * 0.012));
      const ledFall = ctx.createLinearGradient(0, h * 0.06, 0, h * 0.19);
      ledFall.addColorStop(0, 'rgba(0, 216, 255, 0.26)');
      ledFall.addColorStop(1, 'rgba(0, 216, 255, 0)');
      ctx.fillStyle = ledFall;
      ctx.fillRect(0, h * 0.06, w, h * 0.13);

      // Neon ODLOTek studio sign with soft box & subtle blinking red REC dot!
      const signText = 'ODLOTek';
      const onAirFs = Math.round(Math.min(w, h) * 0.042);
      const liveOn = Math.sin(time * 3.8) > -0.25;
      ctx.save();
      ctx.font = `800 ${onAirFs}px "Shantell Sans", sans-serif`;
      const textW = ctx.measureText(signText).width;
      const boxW = Math.min(w * 0.44, textW + onAirFs * 1.35);
      const boxH = onAirFs * 1.55;
      const boxX = w * 0.94 - boxW;
      const boxY = h * 0.125;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.80)';
      ctx.strokeStyle = '#00d8ff';
      ctx.lineWidth = Math.max(3, sw * 0.55);
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe600';
      ctx.fillText(signText, boxX + onAirFs * 0.34, boxY + boxH * 0.52, boxW - onAirFs * 1.15);
      ctx.fillStyle = liveOn ? '#ff3d1f' : '#5e1a14';
      ctx.beginPath();
      ctx.arc(boxX + boxW - onAirFs * 0.42, boxY + boxH * 0.5, onAirFs * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Perspective floor behind foreground desk
      drawPerspectiveFloor(ctx, w, h, floorY, '#2b2421', '#1a1513', 'rgba(0,0,0,0.35)', 6, 3);
      ctx.strokeStyle = '#0a0c10';
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-kitchen': {
      ctx.fillStyle = '#f5ead6';
      ctx.fillRect(0, 0, w, floorY);
      // Tile lines
      ctx.strokeStyle = 'rgba(14,16,20,0.12)';
      ctx.lineWidth = 2;
      const ts = Math.max(36, Math.min(w, h) * 0.08);
      for (let x = 0; x < w; x += ts) {
        ctx.beginPath();
        ctx.moveTo(x, h * 0.38);
        ctx.lineTo(x, floorY);
        ctx.stroke();
      }
      for (let y = h * 0.38; y < floorY; y += ts) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Upper cabinets
      ctx.fillStyle = '#d9b589';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.fillRect(w * 0.04, h * 0.06, w * 0.92, h * 0.24);
      ctx.strokeRect(w * 0.04, h * 0.06, w * 0.92, h * 0.24);
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(w * (0.04 + i * 0.23), h * 0.06);
        ctx.lineTo(w * (0.04 + i * 0.23), h * 0.3);
        ctx.stroke();
      }
      // Counter
      ctx.fillStyle = '#b9c2cc';
      ctx.fillRect(0, floorY, w, h - floorY);
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-zabka': {
      // Classic Polish green convenience store split clearly into:
      //   LEFT  (0..0.40w): STAFF / CHECKOUT BACK-WALL (parcels, lottery, high KASA 1 sign — ZERO shoppers behind cashier!)
      //   RIGHT (0.43..0.97w): CUSTOMER AISLE (glowing drink fridges, snack shelves & blurred shoppers!)
      const zFloorY = h * 0.735;
      const zWall = ctx.createLinearGradient(0, 0, 0, zFloorY);
      zWall.addColorStop(0, '#d8efe0');
      zWall.addColorStop(1, '#eef8f1');
      ctx.fillStyle = zWall;
      ctx.fillRect(0, 0, w, zFloorY);

      // Subtle darker-sage staff back-wall accent strictly behind the LEFT cashier zone (visually separates kasa from aisle!)
      ctx.fillStyle = 'rgba(10, 92, 46, 0.11)';
      ctx.fillRect(0, h * 0.165, w * 0.40, zFloorY - h * 0.165);
      ctx.strokeStyle = 'rgba(10, 92, 46, 0.25)';
      ctx.lineWidth = Math.max(2, sw * 0.4);
      ctx.beginPath();
      ctx.moveTo(w * 0.40, h * 0.165);
      ctx.lineTo(w * 0.40, zFloorY);
      ctx.stroke();

      // Fluorescent ceiling glow strips
      const fluo = ctx.createLinearGradient(0, h * 0.16, 0, h * 0.36);
      fluo.addColorStop(0, 'rgba(255, 255, 240, 0.55)');
      fluo.addColorStop(1, 'rgba(255, 255, 240, 0)');
      ctx.fillStyle = fluo;
      ctx.fillRect(0, h * 0.16, w, h * 0.2);

      // Generous perspective tiled convenience store floor so the 3D left counter & customer feet sit clearly separated!
      drawPerspectiveFloor(ctx, w, h, zFloorY, '#c9d9cf', '#9fb5a8', 'rgba(12, 85, 44, 0.16)', 9, 5);

      // Subtle yellow queue wait-line tape right across the customer floor edge in front of the register!
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 210, 0, 0.68)';
      ctx.lineWidth = Math.max(4, sw * 0.9);
      ctx.setLineDash([Math.max(10, w * 0.016), Math.max(8, w * 0.011)]);
      ctx.beginPath();
      ctx.moveTo(w * 0.445, zFloorY + h * 0.012);
      ctx.lineTo(w * 0.495, h * 0.96);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // FAR BACKGROUND LAYER (soft camera DOF blur!): staff parcel shelves on LEFT, fridges & snack aisles on RIGHT
      withSafeBlur(ctx, 2.5, w, h, () => {
        // ---- LEFT: Behind-cashier cabinet (stacked courier parcels, lottery & tobacco display!) ----
        const cx0 = w * 0.025;
        const cw = w * 0.345;
        ctx.fillStyle = '#c1d6c9';
        ctx.fillRect(cx0, h * 0.235, cw, zFloorY - h * 0.235);
        ctx.fillStyle = '#0c6b35';
        ctx.fillRect(cx0, h * 0.235, cw, h * 0.028);
        for (let row = 0; row < 3; row++) {
          const sy = h * (0.35 + row * 0.125);
          ctx.fillStyle = '#2d3741';
          ctx.fillRect(cx0, sy, cw, Math.max(4, sw * 0.8));
          // Stacked kraft cardboard courier boxes ("PACZKI") + mini Lotto/coffee pouches
          const boxCols = ['#c89d6c', '#b58451', '#d6b082', '#334155', '#dc2626'];
          for (let b = 0; b < 5; b++) {
            const bx = cx0 + cw * (0.04 + b * 0.19);
            const bh = h * (row < 2 ? 0.068 + ((b + row) % 2) * 0.016 : 0.052);
            ctx.fillStyle = row === 0 ? boxCols[(b + 3) % boxCols.length] : boxCols[(b + row) % 3];
            ctx.fillRect(bx, sy - bh, cw * 0.155, bh);
            if (row > 0) {
              // Tiny white shipping label on parcel box
              ctx.fillStyle = 'rgba(255,255,255,0.72)';
              ctx.fillRect(bx + cw * 0.025, sy - bh * 0.68, cw * 0.065, bh * 0.32);
            }
          }
        }

        // High hanging "KASA 1 • PACZKI" sign centered DIRECTLY ABOVE the left cashier zone!
        ctx.fillStyle = '#0c7a3b';
        ctx.beginPath();
        ctx.roundRect(w * 0.095, h * 0.174, w * 0.21, h * 0.045, 6);
        ctx.fill();
        ctx.fillStyle = '#ffe600';
        ctx.font = `800 ${Math.round(Math.min(w, h) * 0.023)}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('KASA 1  •  PACZKI', w * 0.20, h * 0.197, w * 0.19);

        // ---- RIGHT: Customer illuminated drink coolers (3 glass doors!) ----
        const fx = w * 0.43;
        const fy = h * 0.23;
        const fw = w * 0.235;
        const fh = zFloorY - fy;
        ctx.fillStyle = '#0b6633';
        ctx.fillRect(fx - 4, fy - 4, fw + 8, fh + 4);
        const drinkColors = ['#00d8ff', '#ff3d1f', '#ffe600', '#16a34a', '#a855f7', '#fb923c'];
        for (let d = 0; d < 3; d++) {
          const dx = fx + d * (fw / 3) + 3;
          const dw = fw / 3 - 6;
          const fGlow = ctx.createLinearGradient(0, fy, 0, fy + fh);
          fGlow.addColorStop(0, '#dcf7ff');
          fGlow.addColorStop(1, '#9be5fc');
          ctx.fillStyle = fGlow;
          ctx.fillRect(dx, fy + 6, dw, fh - 14);
          for (let r = 0; r < 4; r++) {
            const ry = fy + fh * (0.22 + r * 0.18);
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(dx, ry, dw, 4);
            for (let b = 0; b < 3; b++) {
              ctx.fillStyle = drinkColors[(d * 3 + r + b) % drinkColors.length];
              ctx.fillRect(dx + 4 + b * ((dw - 8) / 3), ry - fh * 0.11, (dw - 14) / 3, fh * 0.11);
            }
          }
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.fillRect(dx + dw * 0.12, fy + 10, dw * 0.18, fh - 22);
        }

        // Far-right snack & grocery shelves in customer area!
        const sx0 = w * 0.695;
        const swTot = w * 0.28;
        const shelfColors = ['#ff3d1f', '#ffe600', '#00d8ff', '#10b95a', '#ff66a8', '#ff9900'];
        ctx.fillStyle = '#d3e4d8';
        ctx.fillRect(sx0, h * 0.24, swTot, zFloorY - h * 0.24);
        for (let row = 0; row < 4; row++) {
          const sy = h * (0.31 + row * 0.105);
          ctx.fillStyle = '#2d3741';
          ctx.fillRect(sx0, sy, swTot, Math.max(4, sw * 0.9));
          ctx.fillStyle = '#ffe600';
          ctx.fillRect(sx0, sy + Math.max(3, sw * 0.55), swTot, Math.max(2, sw * 0.3));
          for (let b = 0; b < 5; b++) {
            const bx = sx0 + w * 0.012 + b * (swTot / 5.2);
            const bh = h * (0.052 + ((b + row) % 3) * 0.011);
            ctx.fillStyle = shelfColors[(b * 3 + row) % shelfColors.length];
            ctx.fillRect(bx, sy - bh, swTot * 0.145, bh);
          }
        }
        // Subtle "NAPOJE • PRZEKĄSKI" aisle marker on right
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.roundRect(w * 0.58, h * 0.174, w * 0.24, h * 0.042, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(Math.min(w, h) * 0.02)}px "Space Grotesk", sans-serif`;
        ctx.fillText('NAPOJE  •  PRZEKĄSKI', w * 0.70, h * 0.195, w * 0.22);
      });

      // SOFTLY BLURRED SHOPPERS STRICTLY ON THE RIGHT CUSTOMER SIDE (NEVER behind the cashier counter!)
      const qScale = h > w ? h * 0.165 : h * 0.235;
      withSafeBlur(ctx, 3.0, w, h, () => {
        drawBlurredBystander(ctx, w * 0.55, zFloorY - h * 0.015, qScale * 0.74, '#8b4a6b', time, 2.7, {
          hasPhone: true,
          alpha: 0.28,
        });
        drawBlurredBystander(ctx, w * 0.88, zFloorY - h * 0.01, qScale * 0.80, '#4a6b53', time, 4.2, {
          hasBasket: true,
          hatColor: '#991b1b',
          alpha: 0.32,
        });
      });

      // Crisp green top store fascia stripe + signature yellow smile arc
      ctx.fillStyle = '#0a7438';
      ctx.fillRect(0, 0, w, h * 0.165);
      ctx.fillStyle = '#075c2b';
      ctx.fillRect(0, h * 0.142, w, h * 0.023);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.95;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.165);
      ctx.lineTo(w, h * 0.165);
      ctx.stroke();

      // Neon-yellow smile accent under title
      ctx.fillStyle = '#ffe600';
      ctx.font = `800 ${Math.round(Math.min(w, h) * 0.056)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SKLEP 6-23  •  HOT-DOGI', w / 2, h * 0.082, w * 0.88);
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = Math.max(3, sw * 0.7);
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.105, Math.min(w, h) * 0.065, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();

      // Floor horizon line
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.85;
      ctx.beginPath();
      ctx.moveTo(0, zFloorY);
      ctx.lineTo(w, zFloorY);
      ctx.stroke();
      break;
    }

    case 'room-zabka-rollers': {
      // Dramatic POV close-up zoomed straight onto the glowing Żabka hot-dog roller warmer & the LAST lonely kabanos!
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#0a4a24');
      bgGrad.addColorStop(0.55, '#193827');
      bgGrad.addColorStop(1, '#26302b');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Softly blurred store background behind counter + price board
      withSafeBlur(ctx, 4.2, w, h, () => {
        ctx.fillStyle = '#0c7a3b';
        ctx.fillRect(0, 0, w, h * 0.22);
        ctx.fillStyle = '#dcf7ff';
        ctx.fillRect(w * 0.06, h * 0.24, w * 0.22, h * 0.42);
        ctx.fillRect(w * 0.76, h * 0.24, w * 0.2, h * 0.42);
        // High green & yellow menu board ("HOT-DOG 7,99")
        ctx.fillStyle = '#073b1c';
        ctx.beginPath();
        ctx.roundRect(w * 0.34, h * 0.05, w * 0.46, h * 0.14, 12);
        ctx.fill();
        ctx.fillStyle = '#ffe600';
        ctx.font = `900 ${Math.round(Math.min(w, h) * 0.055)}px "Fredoka", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('HOT-DOG  •  7,99 zł', w * 0.57, h * 0.12, w * 0.42);
      });

      // Countertop surface filling bottom of macro shot
      const cY = h * 0.68;
      const cG = ctx.createLinearGradient(0, cY, 0, h);
      cG.addColorStop(0, '#d8e3dc');
      cG.addColorStop(0.5, '#b6c5bb');
      cG.addColorStop(1, '#8ea195');
      ctx.fillStyle = cG;
      ctx.fillRect(0, cY, w, h - cY);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, cY);
      ctx.lineTo(w, cY);
      ctx.stroke();

      // Giant gleaming roller grill positioned right-of-center so peeking ODLOTek fits cleanly on left!
      const isVert = h > w;
      const gx = isVert ? w * 0.08 : w * 0.23;
      const gw = isVert ? w * 0.84 : w * 0.69;
      const gy = isVert ? h * 0.32 : h * 0.27;
      const gh = isVert ? h * 0.42 : h * 0.47;

      // Warm golden heat-lamp halo radiating dramatically from the warmer!
      const lamp = ctx.createRadialGradient(
        gx + gw * 0.5,
        gy + gh * 0.38,
        gw * 0.05,
        gx + gw * 0.5,
        gy + gh * 0.45,
        gw * 0.68
      );
      lamp.addColorStop(0, 'rgba(255, 210, 90, 0.55)');
      lamp.addColorStop(0.55, 'rgba(255, 145, 40, 0.22)');
      lamp.addColorStop(1, 'rgba(255, 145, 40, 0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, w, h);

      // Soft cast shadow under grill base on laminate counter
      ctx.fillStyle = 'rgba(10, 16, 12, 0.34)';
      ctx.beginPath();
      ctx.roundRect(gx + 10, gy + gh - 8, gw, h * 0.035, 12);
      ctx.fill();

      // Rear acrylic glass interior backplate
      ctx.fillStyle = 'rgba(255, 240, 200, 0.22)';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.9;
      ctx.beginPath();
      ctx.roundRect(gx, gy, gw, gh * 0.66, [28, 28, 4, 4]);
      ctx.fill();
      ctx.stroke();

      // Glowing amber overhead heat-lamp tube inside canopy!
      const lampPulse = 0.78 + 0.14 * Math.sin(time * 4.5);
      ctx.fillStyle = `rgba(255, 178, 48, ${lampPulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(gx + gw * 0.14, gy + gh * 0.06, gw * 0.72, Math.max(10, gh * 0.06), 8);
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = Math.max(2, sw * 0.35);
      ctx.stroke();

      // Dark stainless drip pan cavity
      const panY = gy + gh * 0.40;
      const panH = gh * 0.26;
      ctx.fillStyle = '#334155';
      ctx.fillRect(gx + 8, panY, gw - 16, panH);

      // 5 spinning chrome metal rollers across the full grill width!
      for (let r = 0; r < 5; r++) {
        const ry = panY + panH * (0.12 + r * 0.195);
        const rh = Math.max(8, panH * 0.155);
        const sheenShift = ((time * 0.8 + r * 0.23) % 1) * 0.45 + 0.18;
        const rg = ctx.createLinearGradient(0, ry, 0, ry + rh);
        rg.addColorStop(0, '#475569');
        rg.addColorStop(sheenShift, '#f1f5f9');
        rg.addColorStop(1, '#1e293b');
        ctx.fillStyle = rg;
        ctx.fillRect(gx + 14, ry, gw - 28, rh);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.8, sw * 0.28);
        ctx.strokeRect(gx + 14, ry, gw - 28, rh);
      }

      // THE ONE SINGLE LONELY SIZZLING KABANOS rolling slowly right in the center!
      const kx = gx + gw * 0.5;
      const ky = panY + panH * 0.44 + Math.sin(time * 3.2) * 1.5;
      const kw = gw * 0.42;
      const kh = Math.max(24, panH * 0.44);
      // Warm contact shadow on chrome roller beneath kabanos
      ctx.fillStyle = 'rgba(15, 10, 6, 0.48)';
      ctx.beginPath();
      ctx.ellipse(kx, ky + kh * 0.46, kw * 0.48, kh * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glossy roasted reddish-brown kabanos body
      const kg = ctx.createLinearGradient(0, ky - kh * 0.5, 0, ky + kh * 0.5);
      kg.addColorStop(0, '#dc4c24');
      kg.addColorStop(0.35, '#b83214');
      kg.addColorStop(1, '#6b1908');
      ctx.fillStyle = kg;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.82;
      ctx.beginPath();
      ctx.roundRect(kx - kw / 2, ky - kh / 2, kw, kh, kh * 0.48);
      ctx.fill();
      ctx.stroke();
      // Subtle roasted grill shine & diagonal scorch marks rotating gently
      const rotOff = Math.sin(time * 2.4) * (kh * 0.08);
      ctx.strokeStyle = 'rgba(255, 232, 195, 0.58)';
      ctx.lineWidth = Math.max(3, kh * 0.12);
      ctx.beginPath();
      ctx.moveTo(kx - kw * 0.36, ky - kh * 0.2 + rotOff);
      ctx.lineTo(kx + kw * 0.34, ky - kh * 0.2 + rotOff);
      ctx.stroke();
      // Tiny deadpan blinking cartoon eyes on the kabanos ("Kabanos patrzy na mnie"!)
      const kBlink = (time % 2.8) > 2.66;
      ctx.fillStyle = '#0e1014';
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = Math.max(2.5, sw * 0.38);
      const ey = ky + kh * 0.02;
      const eyeHalf = kw * 0.08;
      if (kBlink) {
        const dashR = Math.max(5, kh * 0.16);
        ctx.beginPath();
        ctx.moveTo(kx - eyeHalf - dashR, ey);
        ctx.lineTo(kx - eyeHalf + dashR, ey);
        ctx.moveTo(kx + eyeHalf - dashR, ey);
        ctx.lineTo(kx + eyeHalf + dashR, ey);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(kx - eyeHalf, ey, Math.max(4, kh * 0.16), 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(kx + eyeHalf, ey, Math.max(4, kh * 0.16), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0e1014';
        ctx.beginPath();
        ctx.arc(kx - eyeHalf - 1.5, ey, Math.max(2.3, kh * 0.09), 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(kx + eyeHalf - 1.5, ey, Math.max(2.3, kh * 0.09), 0, Math.PI * 2);
        ctx.fill();
      }

      // Delicate rising steam curls above the lone kabanos
      ctx.strokeStyle = 'rgba(255, 250, 235, 0.52)';
      ctx.lineWidth = Math.max(2.5, sw * 0.42);
      [-0.22, 0, 0.22].forEach((ox, idx) => {
        const sx = kx + kw * ox;
        const wv = Math.sin(time * 3.1 + idx * 1.7) * 9;
        ctx.beginPath();
        ctx.moveTo(sx, ky - kh * 0.65);
        ctx.quadraticCurveTo(sx + wv, ky - kh * 1.35, sx - wv * 0.5, ky - kh * 2.05);
        ctx.stroke();
      });

      // Curved front glass sneeze shield diagonal glint streaks
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.09, gy + 4);
      ctx.lineTo(gx + gw * 0.22, gy + 4);
      ctx.lineTo(gx + gw * 0.12, gy + gh * 0.65);
      ctx.lineTo(gx + gw * 0.02, gy + gh * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.78, gy + 4);
      ctx.lineTo(gx + gw * 0.85, gy + 4);
      ctx.lineTo(gx + gw * 0.76, gy + gh * 0.65);
      ctx.lineTo(gx + gw * 0.70, gy + gh * 0.65);
      ctx.closePath();
      ctx.fill();

      // Chunky steel + Żabka green-and-yellow front control fascia!
      const baseY = gy + gh * 0.64;
      const baseH = gh * 0.36;
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.9;
      ctx.beginPath();
      ctx.roundRect(gx - 6, baseY, gw + 12, baseH, [6, 6, 14, 14]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0a7438';
      ctx.fillRect(gx + 10, baseY + baseH * 0.16, gw * 0.68, baseH * 0.68);
      ctx.strokeRect(gx + 10, baseY + baseH * 0.16, gw * 0.68, baseH * 0.68);
      ctx.fillStyle = '#ffe600';
      ctx.font = `900 ${Math.round(Math.min(gw * 0.068, baseH * 0.42))}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HOT-DOGI  •  OSTATNI!', gx + 10 + gw * 0.34, baseY + baseH * 0.5, gw * 0.62);
      // Two round black thermostat dials + glowing orange power LED
      [0.84, 0.93].forEach((dx) => {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(gx + gw * dx, baseY + baseH * 0.52, Math.max(9, baseH * 0.2), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = '#ff5a1f';
      ctx.beginPath();
      ctx.arc(gx + gw * 0.76, baseY + baseH * 0.52, Math.max(5, baseH * 0.09), 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'room-street': {
      // Polish blokowisko / street with receding sidewalk & blurred distant pedestrians!
      const sGrad = ctx.createLinearGradient(0, 0, 0, floorY);
      sGrad.addColorStop(0, '#5aa9eb');
      sGrad.addColorStop(1, '#bce2fc');
      ctx.fillStyle = sGrad;
      ctx.fillRect(0, 0, w, floorY);

      // Distant slightly blurred skyline & clouds
      withSafeBlur(ctx, 1.8, w, h, () => {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        [0.16, 0.66].forEach((cx, i) => {
          const cy = h * (0.12 + i * 0.05);
          ctx.beginPath();
          ctx.roundRect(w * cx, cy, w * 0.19, h * 0.065, 40);
          ctx.fill();
        });
        const blocks = [
          { x: 0.02, bw: 0.29, bh: 0.66, col: '#d8cfc0' },
          { x: 0.34, bw: 0.32, bh: 0.74, col: '#c9d1d9' },
          { x: 0.69, bw: 0.29, bh: 0.62, col: '#e3d5b8' },
        ];
        blocks.forEach((bl) => {
          const bx = w * bl.x;
          const by = floorY - h * bl.bh;
          ctx.fillStyle = bl.col;
          ctx.strokeStyle = stroke;
          ctx.lineWidth = sw * 0.75;
          ctx.fillRect(bx, by, w * bl.bw, h * bl.bh);
          ctx.strokeRect(bx, by, w * bl.bw, h * bl.bh);
          ctx.fillStyle = '#4a607a';
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 3; c++) {
              ctx.fillRect(
                bx + w * bl.bw * (0.14 + c * 0.28),
                by + h * bl.bh * (0.12 + r * 0.2),
                w * bl.bw * 0.16,
                h * bl.bh * 0.11
              );
            }
          }
        });
        // Blurred distant trees & green strip
        ctx.fillStyle = '#4d8a55';
        [0.02, 0.33, 0.67, 0.96].forEach((tx) => {
          ctx.beginPath();
          ctx.arc(w * tx, floorY - h * 0.06, Math.min(w, h) * 0.065, 0, Math.PI * 2);
          ctx.fill();
        });
        // Distant blurred pedestrians strolling by
        const walkX = ((time * 18) % (w * 0.35)) + w * 0.08;
        drawBlurredBystander(ctx, walkX, floorY, h * 0.16, '#475569', time, 1.5, { alpha: 0.38 });
        drawBlurredBystander(ctx, w * 0.82, floorY, h * 0.15, '#b45309', time, 3.3, { hasPhone: true, alpha: 0.35 });
      });

      // Perspective paving slabs sidewalk
      drawPerspectiveFloor(ctx, w, h, floorY, '#9aa3ad', '#6d757f', 'rgba(20,26,34,0.25)', 8, 4);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-office': {
      ctx.fillStyle = '#dde3ea';
      ctx.fillRect(0, 0, w, floorY);
      // Whiteboard
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.fillRect(w * 0.15, h * 0.14, w * 0.7, h * 0.34);
      ctx.strokeRect(w * 0.15, h * 0.14, w * 0.7, h * 0.34);
      // Funny declining stonks line
      ctx.strokeStyle = '#ff3d1f';
      ctx.lineWidth = sw * 0.9;
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.22);
      ctx.lineTo(w * 0.36, h * 0.26);
      ctx.lineTo(w * 0.48, h * 0.2);
      ctx.lineTo(w * 0.62, h * 0.36);
      ctx.lineTo(w * 0.78, h * 0.43);
      ctx.stroke();
      // Floor
      ctx.fillStyle = '#7c8794';
      ctx.fillRect(0, floorY, w, h - floorY);
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-bus-night': {
      // Night bus interior: readable aisle, blue seats, yellow rails and moving city light outside.
      const isVert = h > w;
      const busFloorY = isVert ? h * 0.765 : h * 0.79;
      const wallBottom = busFloorY - h * 0.02;
      const ceiling = ctx.createLinearGradient(0, 0, 0, wallBottom);
      ceiling.addColorStop(0, '#0d1626');
      ceiling.addColorStop(0.55, '#253754');
      ceiling.addColorStop(1, '#405878');
      ctx.fillStyle = ceiling;
      ctx.fillRect(0, 0, w, wallBottom);

      // Rounded ceiling panels plus soft fluorescent strips (kept cool, never white-blinding).
      ctx.fillStyle = '#111c2e';
      ctx.fillRect(0, 0, w, h * 0.105);
      ctx.strokeStyle = '#080d16';
      ctx.lineWidth = sw * 0.7;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.105);
      ctx.lineTo(w, h * 0.105);
      ctx.stroke();
      [0.23, 0.5, 0.77].forEach((x, index) => {
        const glow = ctx.createRadialGradient(w * x, h * 0.09, 4, w * x, h * 0.09, w * 0.16);
        glow.addColorStop(0, `rgba(152, 218, 255, ${0.18 + (index % 2) * 0.05})`);
        glow.addColorStop(1, 'rgba(152, 218, 255, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(w * (x - 0.16), 0, w * 0.32, h * 0.24);
        ctx.fillStyle = '#c9e7f2';
        ctx.fillRect(w * (x - 0.075), h * 0.066, w * 0.15, Math.max(5, h * 0.014));
      });

      // Tall night windows: moon, block silhouettes and moving warm city lights.
      const winY = h * 0.18;
      const winH = h * (isVert ? 0.27 : 0.31);
      const winCount = isVert ? 2 : 4;
      const winGap = w * 0.034;
      const winW = (w - winGap * (winCount + 1)) / winCount;
      for (let i = 0; i < winCount; i++) {
        const x = winGap + i * (winW + winGap);
        const sky = ctx.createLinearGradient(0, winY, 0, winY + winH);
        sky.addColorStop(0, '#071126');
        sky.addColorStop(1, '#19325a');
        ctx.fillStyle = sky;
        ctx.strokeStyle = '#0a111e';
        ctx.lineWidth = sw * 0.75;
        ctx.beginPath();
        ctx.roundRect(x, winY, winW, winH, Math.max(6, sw));
        ctx.fill();
        ctx.stroke();
        if (i === winCount - 1) {
          const moonR = Math.min(winW, winH) * 0.12;
          ctx.fillStyle = '#ffe37e';
          ctx.beginPath();
          ctx.arc(x + winW * 0.73, winY + winH * 0.24, moonR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#0d1b33';
        ctx.fillRect(x + winW * 0.05, winY + winH * 0.58, winW * 0.22, winH * 0.42);
        ctx.fillRect(x + winW * 0.32, winY + winH * 0.42, winW * 0.18, winH * 0.58);
        ctx.fillRect(x + winW * 0.56, winY + winH * 0.52, winW * 0.34, winH * 0.48);
        for (let light = 0; light < 4; light++) {
          const progress = (time * (0.34 + light * 0.07) + i * 0.27 + light * 0.21) % 1;
          const lx = x + (1 - progress) * (winW + w * 0.08) - w * 0.04;
          const ly = winY + winH * (0.72 + (light % 2) * 0.13);
          ctx.fillStyle = light % 2 === 0 ? '#ffd45d' : '#ff754e';
          ctx.fillRect(lx, ly, Math.max(5, w * 0.011), Math.max(3, h * 0.008));
        }
        ctx.fillStyle = 'rgba(215, 239, 255, 0.10)';
        ctx.beginPath();
        ctx.moveTo(x + winW * 0.08, winY + h * 0.02);
        ctx.lineTo(x + winW * 0.24, winY + h * 0.02);
        ctx.lineTo(x + winW * 0.06, winY + winH - h * 0.025);
        ctx.lineTo(x, winY + winH - h * 0.025);
        ctx.closePath();
        ctx.fill();
      }

      // Back row of upholstered bus seats gives the aisle real depth behind the cast.
      const seatTop = h * (isVert ? 0.51 : 0.54);
      const seatW = w * (isVert ? 0.23 : 0.16);
      const seatH = h * 0.22;
      const seatXs = isVert ? [0.03, 0.74] : [0.025, 0.205, 0.615, 0.795];
      seatXs.forEach((ratio, index) => {
        const sx = w * ratio;
        const shade = index % 2 === 0 ? '#21486f' : '#1c3c5d';
        ctx.fillStyle = '#101a29';
        ctx.strokeStyle = '#080d16';
        ctx.lineWidth = sw * 0.58;
        ctx.beginPath();
        ctx.roundRect(sx, seatTop, seatW, seatH, [12, 12, 3, 3]);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.roundRect(sx + seatW * 0.1, seatTop + seatH * 0.12, seatW * 0.8, seatH * 0.72, [8, 8, 2, 2]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(168, 220, 248, 0.22)';
        ctx.lineWidth = Math.max(2, sw * 0.22);
        ctx.beginPath();
        ctx.moveTo(sx + seatW * 0.18, seatTop + seatH * 0.22);
        ctx.lineTo(sx + seatW * 0.82, seatTop + seatH * 0.22);
        ctx.stroke();
      });

      // Yellow grab rails frame the action without covering the centre aisle.
      ctx.strokeStyle = '#f5c823';
      ctx.lineWidth = Math.max(6, sw * 1.05);
      [0.12, 0.88].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(w * x, h * 0.10);
        ctx.lineTo(w * x, busFloorY);
        ctx.stroke();
      });
      ctx.strokeStyle = '#e9b914';
      ctx.lineWidth = Math.max(5, sw * 0.86);
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * 0.125);
      ctx.lineTo(w * 0.92, h * 0.125);
      ctx.stroke();
      [0.34, 0.66].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(w * x, h * 0.125);
        ctx.lineTo(w * x, h * 0.34);
        ctx.stroke();
      });

      // Two ticket validators: they frame the aisle so the \"octagon between kasowniki\" has a real place to happen.
      [0.225, 0.775].forEach((x, index) => {
        const validatorY = busFloorY - h * (isVert ? 0.12 : 0.14);
        const bodyW = w * (isVert ? 0.085 : 0.064);
        const bodyH = h * (isVert ? 0.14 : 0.16);
        ctx.fillStyle = '#273345';
        ctx.strokeStyle = '#090f1a';
        ctx.lineWidth = Math.max(3, sw * 0.56);
        ctx.beginPath();
        ctx.roundRect(w * x - bodyW / 2, validatorY, bodyW, bodyH, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111a28';
        ctx.beginPath();
        ctx.roundRect(w * x - bodyW * 0.3, validatorY + bodyH * 0.17, bodyW * 0.6, bodyH * 0.25, 4);
        ctx.fill();
        ctx.fillStyle = Math.sin(time * 5 + index * Math.PI) > 0 ? '#7ee787' : '#f6c945';
        ctx.beginPath();
        ctx.arc(w * x, validatorY + bodyH * 0.29, Math.max(3, bodyW * 0.085), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7d8fa4';
        ctx.lineWidth = Math.max(3, sw * 0.42);
        ctx.beginPath();
        ctx.moveTo(w * x, validatorY + bodyH);
        ctx.lineTo(w * x, busFloorY);
        ctx.stroke();
      });

      // Wide, dark rubber aisle floor with perspective seams and a subtle passing-light reflection.
      drawPerspectiveFloor(ctx, w, h, busFloorY, '#263142', '#111925', 'rgba(180, 209, 232, 0.13)', 8, 4);
      const aisleGlow = ctx.createLinearGradient(0, busFloorY, 0, h);
      aisleGlow.addColorStop(0, 'rgba(255, 225, 121, 0.13)');
      aisleGlow.addColorStop(1, 'rgba(255, 225, 121, 0)');
      ctx.fillStyle = aisleGlow;
      ctx.fillRect(w * 0.36, busFloorY, w * 0.28, h - busFloorY);
      ctx.strokeStyle = '#080d16';
      ctx.lineWidth = sw * 0.8;
      ctx.beginPath();
      ctx.moveTo(0, busFloorY);
      ctx.lineTo(w, busFloorY);
      ctx.stroke();
      break;
    }

    case 'room-bus-morning': {
      // Same bus, but the actual fight now plays after dawn: cool blue morning light, never a blown-out white card.
      const isVert = h > w;
      const busFloorY = isVert ? h * 0.765 : h * 0.79;
      const wallBottom = busFloorY - h * 0.02;
      const interior = ctx.createLinearGradient(0, 0, 0, wallBottom);
      interior.addColorStop(0, '#314967');
      interior.addColorStop(0.55, '#6f98bd');
      interior.addColorStop(1, '#9fc2d9');
      ctx.fillStyle = interior;
      ctx.fillRect(0, 0, w, wallBottom);
      ctx.fillStyle = '#24384f';
      ctx.fillRect(0, 0, w, h * 0.105);
      [0.23, 0.5, 0.77].forEach((x) => {
        ctx.fillStyle = 'rgba(224, 244, 250, 0.62)';
        ctx.fillRect(w * (x - 0.075), h * 0.066, w * 0.15, Math.max(5, h * 0.014));
      });
      const winY = h * 0.18;
      const winH = h * (isVert ? 0.27 : 0.31);
      const count = isVert ? 2 : 4;
      const gap = w * 0.034;
      const winW = (w - gap * (count + 1)) / count;
      for (let i = 0; i < count; i++) {
        const x = gap + i * (winW + gap);
        const sky = ctx.createLinearGradient(0, winY, 0, winY + winH);
        sky.addColorStop(0, '#78bae4'); sky.addColorStop(1, '#d5e8ed');
        ctx.fillStyle = sky; ctx.strokeStyle = '#233345'; ctx.lineWidth = sw * 0.75;
        ctx.beginPath(); ctx.roundRect(x, winY, winW, winH, Math.max(6, sw)); ctx.fill(); ctx.stroke();
        if (i === count - 1) { ctx.fillStyle = '#ffd769'; ctx.beginPath(); ctx.arc(x + winW * .74, winY + winH * .23, Math.min(winW, winH) * .12, 0, Math.PI * 2); ctx.fill(); }
        // Miasto za szybą — wcześniej trzy płaskie, bezobrysowe prostokąty,
        // które czytały się jak szara tapeta. Teraz kamienice z dachami,
        // kominami i oknami, więc za oknem naprawdę widać Kraków.
        const cityBase = winY + winH * 0.93;
        const blocks: Array<[number, number, number]> = [
          [0.03, 0.30, 0.26],
          [0.30, 0.44, 0.20],
          [0.52, 0.34, 0.24],
          [0.75, 0.52, 0.22],
        ];
        const winDot = (wx: number, wy: number, ww: number, wh: number) => {
          if (ww < 1.2 || wh < 1.2) return;
          ctx.fillStyle = 'rgba(226, 240, 248, 0.55)';
          ctx.fillRect(wx, wy, ww, wh);
        };
        blocks.forEach(([bxR, bhR, bwR], bi) => {
          const bh2 = winH * bhR * 0.62;
          const bw2 = winW * bwR;
          const bx2 = x + winW * bxR;
          const by2 = cityBase - bh2;
          ctx.fillStyle = bi % 2 ? '#5d7d96' : '#4c6a83';
          ctx.fillRect(bx2, by2, bw2, bh2);
          ctx.strokeStyle = 'rgba(29, 48, 66, 0.55)';
          ctx.lineWidth = Math.max(1, sw * 0.22);
          ctx.strokeRect(bx2, by2, bw2, bh2);
          // Dach dwuspadowy + komin
          ctx.fillStyle = '#3d556b';
          ctx.beginPath();
          ctx.moveTo(bx2 - bw2 * 0.06, by2);
          ctx.lineTo(bx2 + bw2 * 0.5, by2 - bh2 * 0.26);
          ctx.lineTo(bx2 + bw2 * 1.06, by2);
          ctx.closePath();
          ctx.fill();
          ctx.fillRect(bx2 + bw2 * 0.66, by2 - bh2 * 0.32, bw2 * 0.1, bh2 * 0.16);
          // Okna
          const cols = bw2 > winW * 0.22 ? 2 : 1;
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < cols; c++) {
              winDot(
                bx2 + bw2 * (0.16 + c * 0.46),
                by2 + bh2 * (0.2 + r * 0.34),
                bw2 * 0.2,
                bh2 * 0.2
              );
            }
          }
        });
      }
      const seatTop = h * (isVert ? .51 : .54), seatW = w*(isVert?.23:.16), seatH=h*.22;
      (isVert?[.03,.74]:[.025,.205,.615,.795]).forEach((ratio, i) => {
        const sx=w*ratio; ctx.fillStyle='#142637'; ctx.strokeStyle='#0b1420'; ctx.lineWidth=sw*.58;
        ctx.beginPath(); ctx.roundRect(sx,seatTop,seatW,seatH,[12,12,3,3]); ctx.fill(); ctx.stroke();
        ctx.fillStyle=i%2?'#2a5b80':'#326b91'; ctx.beginPath(); ctx.roundRect(sx+seatW*.1,seatTop+seatH*.12,seatW*.8,seatH*.72,[8,8,2,2]); ctx.fill();
      });
      ctx.strokeStyle='#f2bf20'; ctx.lineWidth=Math.max(6,sw*1.05);
      [0.12,.88].forEach(x=>{ctx.beginPath();ctx.moveTo(w*x,h*.1);ctx.lineTo(w*x,busFloorY);ctx.stroke();});
      ctx.beginPath();ctx.moveTo(w*.08,h*.125);ctx.lineTo(w*.92,h*.125);ctx.stroke();
      // Validators remain visible as the physical "octagon" markers.
      [.225,.775].forEach((x,i)=>{ const vy=busFloorY-h*(isVert?.12:.14), bw=w*(isVert?.085:.064), bh=h*(isVert?.14:.16); ctx.fillStyle='#31455a';ctx.strokeStyle='#101b28';ctx.lineWidth=Math.max(3,sw*.56);ctx.beginPath();ctx.roundRect(w*x-bw/2,vy,bw,bh,7);ctx.fill();ctx.stroke();ctx.fillStyle=Math.sin(time*5+i*Math.PI)>0?'#7ee787':'#f6c945';ctx.beginPath();ctx.arc(w*x,vy+bh*.29,Math.max(3,bw*.085),0,Math.PI*2);ctx.fill();ctx.strokeStyle='#718da3';ctx.lineWidth=Math.max(3,sw*.42);ctx.beginPath();ctx.moveTo(w*x,vy+bh);ctx.lineTo(w*x,busFloorY);ctx.stroke();});
      drawPerspectiveFloor(ctx,w,h,busFloorY,'#506271','#263440','rgba(220,237,244,.18)',8,4);
      ctx.strokeStyle='#0d1721';ctx.lineWidth=sw*.8;ctx.beginPath();ctx.moveTo(0,busFloorY);ctx.lineTo(w,busFloorY);ctx.stroke();
      break;
    }

    case 'room-night': {
      const nSky = ctx.createLinearGradient(0, 0, 0, floorY);
      nSky.addColorStop(0, '#070d1f');
      nSky.addColorStop(1, '#162447');
      ctx.fillStyle = nSky;
      ctx.fillRect(0, 0, w, floorY);

      // Moon with soft atmospheric halo
      const mGlow = ctx.createRadialGradient(w * 0.82, h * 0.18, 6, w * 0.82, h * 0.18, Math.min(w, h) * 0.24);
      mGlow.addColorStop(0, 'rgba(255, 230, 120, 0.34)');
      mGlow.addColorStop(1, 'rgba(255, 230, 120, 0)');
      ctx.fillStyle = mGlow;
      ctx.fillRect(0, 0, w, floorY);

      ctx.fillStyle = '#ffe600';
      ctx.strokeStyle = '#090d1c';
      ctx.lineWidth = sw * 0.7;
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.18, Math.min(w, h) * 0.072, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle comic moon craters
      ctx.fillStyle = 'rgba(217, 165, 0, 0.35)';
      const mr = Math.min(w, h) * 0.072;
      ctx.beginPath();
      ctx.arc(w * 0.82 - mr * 0.28, h * 0.18 - mr * 0.18, mr * 0.2, 0, Math.PI * 2);
      ctx.arc(w * 0.82 + mr * 0.24, h * 0.18 + mr * 0.24, mr * 0.14, 0, Math.PI * 2);
      ctx.arc(w * 0.82 + mr * 0.12, h * 0.18 - mr * 0.34, mr * 0.09, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling stars
      const stars = [
        [0.1, 0.12], [0.22, 0.24], [0.35, 0.1], [0.48, 0.2], [0.6, 0.13], [0.71, 0.27], [0.16, 0.36],
      ];
      stars.forEach(([sx, sy], i) => {
        ctx.fillStyle = `rgba(255,255,255,${(0.55 + 0.45 * Math.sin(time * 2.5 + i * 1.9)).toFixed(2)})`;
        const r = 2.6 + (i % 3) * 1.6;
        ctx.beginPath();
        ctx.arc(w * sx, h * sy, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Distant night blocks rising tall above street level + warm glowing windows
      withSafeBlur(ctx, 1.8, w, h, () => {
        ctx.fillStyle = '#14203b';
        ctx.fillRect(w * 0.02, floorY - h * 0.66, w * 0.34, h * 0.66);
        ctx.fillRect(w * 0.54, floorY - h * 0.58, w * 0.42, h * 0.58);
        ctx.fillStyle = '#ffe680';
        [
          [0.09, 0.54], [0.22, 0.44], [0.13, 0.30], [0.26, 0.20],
          [0.62, 0.46], [0.78, 0.38], [0.71, 0.25], [0.85, 0.28],
        ].forEach(([wx, wh]) => {
          ctx.fillRect(w * wx, floorY - h * wh, w * 0.036, h * 0.042);
        });
        // Warm green convenience store window glow far in back right
        ctx.fillStyle = 'rgba(16, 185, 90, 0.55)';
        ctx.fillRect(w * 0.62, floorY - h * 0.11, w * 0.16, h * 0.10);
      });

      // Tall streetlamp on left towering well above the characters!
      const lx = w * 0.14;
      const ly = h * 0.15;
      ctx.strokeStyle = '#0c111d';
      ctx.lineWidth = Math.max(5, sw * 0.9);
      ctx.beginPath();
      ctx.moveTo(lx - w * 0.04, floorY);
      ctx.lineTo(lx - w * 0.04, ly);
      ctx.lineTo(lx + w * 0.015, ly);
      ctx.stroke();
      const cone = ctx.createLinearGradient(0, ly, 0, floorY + h * 0.15);
      cone.addColorStop(0, 'rgba(255, 224, 130, 0.32)');
      cone.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(lx - w * 0.01, ly + 4);
      ctx.lineTo(lx + w * 0.03, ly + 4);
      ctx.lineTo(lx + w * 0.22, floorY + h * 0.12);
      ctx.lineTo(lx - w * 0.14, floorY + h * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff1a8';
      ctx.beginPath();
      ctx.ellipse(lx + w * 0.008, ly + 4, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Night street with perspective paving
      drawPerspectiveFloor(ctx, w, h, floorY, '#262f44', '#141926', 'rgba(255,255,255,0.08)', 8, 4);
      // Warm streetlight pool on ground
      const pool = ctx.createRadialGradient(lx + w * 0.03, floorY + h * 0.08, 6, lx + w * 0.03, floorY + h * 0.08, w * 0.22);
      pool.addColorStop(0, 'rgba(255, 224, 130, 0.22)');
      pool.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(0, floorY, w, h - floorY);

      ctx.strokeStyle = '#070a12';
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-night-bench': {
      // Cozy late-night sidewalk outside closed Żabka (23:05) — park bench sits in center so ODLOTek & Seba sit TOGETHER!
      const bFloorY = h * 0.74;
      const nSky = ctx.createLinearGradient(0, 0, 0, bFloorY);
      nSky.addColorStop(0, '#070d1f');
      nSky.addColorStop(1, '#18284a');
      ctx.fillStyle = nSky;
      ctx.fillRect(0, 0, w, bFloorY);

      // Moon with soft warm atmospheric halo & craters
      const mGlow = ctx.createRadialGradient(w * 0.84, h * 0.16, 6, w * 0.84, h * 0.16, Math.min(w, h) * 0.22);
      mGlow.addColorStop(0, 'rgba(255, 232, 130, 0.36)');
      mGlow.addColorStop(1, 'rgba(255, 232, 130, 0)');
      ctx.fillStyle = mGlow;
      ctx.fillRect(0, 0, w, bFloorY);
      const mr = Math.min(w, h) * 0.062;
      ctx.fillStyle = '#ffe600';
      ctx.strokeStyle = '#090d1c';
      ctx.lineWidth = sw * 0.65;
      ctx.beginPath();
      ctx.arc(w * 0.84, h * 0.16, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(217, 165, 0, 0.34)';
      ctx.beginPath();
      ctx.arc(w * 0.84 - mr * 0.28, h * 0.16 - mr * 0.16, mr * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.84 + mr * 0.24, h * 0.16 + mr * 0.22, mr * 0.13, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling stars
      [
        [0.08, 0.10], [0.21, 0.18], [0.36, 0.09], [0.52, 0.15], [0.66, 0.11], [0.74, 0.22], [0.92, 0.26],
      ].forEach(([sx, sy], i) => {
        ctx.fillStyle = `rgba(255,255,255,${(0.45 + 0.45 * Math.sin(time * 2.1 + i * 1.7)).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(w * sx, h * sy, 2.2 + (i % 3) * 1.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Softly blurred Polish night storefront: Żabka ("SKLEP 6-23 • ZAMKNIĘTE") glowing warmly across the sidewalk!
      withSafeBlur(ctx, 2.0, w, h, () => {
        // Surrounding apartment blocks
        ctx.fillStyle = '#131f38';
        ctx.fillRect(0, h * 0.14, w * 0.18, bFloorY - h * 0.14);
        ctx.fillRect(w * 0.78, h * 0.20, w * 0.22, bFloorY - h * 0.20);
        ctx.fillStyle = '#ffe58f';
        [[0.05, 0.24], [0.11, 0.34], [0.06, 0.45], [0.84, 0.30], [0.91, 0.40], [0.86, 0.50]].forEach(([wx, wy]) => {
          ctx.fillRect(w * wx, h * wy, w * 0.032, h * 0.042);
        });

        // Ground-floor corner Żabka building behind the bench
        const zx = w * 0.18;
        const zw = w * 0.60;
        const zy = h * 0.28;
        const zh = bFloorY - zy;
        ctx.fillStyle = '#1e2c3e';
        ctx.fillRect(zx, zy, zw, zh);
        // Classic green fascia sign
        ctx.fillStyle = '#0a6f35';
        ctx.fillRect(zx, zy, zw, h * 0.105);
        ctx.fillStyle = '#ffe600';
        ctx.font = `900 ${Math.round(Math.min(w, h) * 0.044)}px "Fredoka", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SKLEP 6-23', zx + zw * 0.5, zy + h * 0.048, zw * 0.8);
        ctx.strokeStyle = '#ffe600';
        ctx.lineWidth = Math.max(2.5, sw * 0.5);
        ctx.beginPath();
        ctx.arc(zx + zw * 0.5, zy + h * 0.066, Math.min(w, h) * 0.042, 0.2 * Math.PI, 0.8 * Math.PI);
        ctx.stroke();
        // Dimmed after-hours glass windows (soft warm security light inside!)
        const winY = zy + h * 0.135;
        const winH = bFloorY - winY - h * 0.03;
        ctx.fillStyle = 'rgba(205, 240, 220, 0.18)';
        ctx.fillRect(zx + zw * 0.05, winY, zw * 0.38, winH);
        ctx.fillRect(zx + zw * 0.57, winY, zw * 0.38, winH);
        // Center glass entrance door + tiny dim "ZAMKNIĘTE" sign
        ctx.fillStyle = 'rgba(12, 34, 24, 0.55)';
        ctx.fillRect(zx + zw * 0.45, winY, zw * 0.10, bFloorY - winY);
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(zx + zw * 0.462, winY + winH * 0.28, zw * 0.076, h * 0.036);
      });

      // Soft ambient green neon bounce on the night sidewalk
      const neonG = ctx.createRadialGradient(w * 0.48, bFloorY, 20, w * 0.48, bFloorY, w * 0.42);
      neonG.addColorStop(0, 'rgba(34, 197, 94, 0.16)');
      neonG.addColorStop(1, 'rgba(34, 197, 94, 0)');
      ctx.fillStyle = neonG;
      ctx.fillRect(0, bFloorY - h * 0.1, w, h * 0.36);

      // Perspective night concrete sidewalk tiles
      drawPerspectiveFloor(ctx, w, h, bFloorY, '#263248', '#141c2c', 'rgba(148, 163, 184, 0.14)', 10, 5);

      // Tall warm glowing streetlamp on left casting a cozy golden cone right over the bench!
      const lx = w * 0.14;
      const lyTop = h * 0.17;
      ctx.strokeStyle = '#0c101b';
      ctx.lineWidth = Math.max(8, sw * 1.6);
      ctx.beginPath();
      ctx.moveTo(lx, bFloorY + h * 0.02);
      ctx.lineTo(lx, lyTop);
      ctx.quadraticCurveTo(lx, lyTop - h * 0.03, lx + w * 0.055, lyTop - h * 0.02);
      ctx.stroke();
      // Lamp bulb + warm golden pool covering the bench!
      const bx = lx + w * 0.055;
      const by = lyTop - h * 0.014;
      const cone = ctx.createLinearGradient(bx, by, w * 0.48, h * 0.88);
      cone.addColorStop(0, 'rgba(255, 232, 138, 0.28)');
      cone.addColorStop(0.55, 'rgba(255, 224, 118, 0.09)');
      cone.addColorStop(1, 'rgba(255, 224, 118, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(bx - 12, by);
      ctx.lineTo(bx + 12, by);
      ctx.lineTo(w * 0.78, h * 0.92);
      ctx.lineTo(w * 0.02, h * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(7, sw * 1.4), 0, Math.PI * 2);
      ctx.fill();

      // Sidewalk horizon line
      ctx.strokeStyle = '#070a12';
      ctx.lineWidth = sw * 0.85;
      ctx.beginPath();
      ctx.moveTo(0, bFloorY);
      ctx.lineTo(w, bFloorY);
      ctx.stroke();
      break;
    }

    case 'room-mma-gym': {
      // One persistent illustrated MMA gym: wall, clock, bags and a single mat plane stay fixed across the whole story.
      const isVert = h > w;
      const gymFloorY = h * (isVert ? 0.73 : 0.77);
      const gymStroke = '#101826';
      const wall = ctx.createLinearGradient(0, 0, 0, gymFloorY);
      wall.addColorStop(0, '#d8e8ef');
      wall.addColorStop(1, '#8eb1c0');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, gymFloorY);
      ctx.fillStyle = '#263b53';
      ctx.fillRect(0, 0, w, h * 0.085);
      ctx.strokeStyle = gymStroke;
      ctx.lineWidth = Math.max(2, sw * 0.55);
      ctx.beginPath(); ctx.moveTo(0, h * .085); ctx.lineTo(w, h * .085); ctx.stroke();

      // High window panels make the room bright and graphic without turning into a photoreal backdrop.
      const windowY = h * .145;
      const windowH = h * .245;
      [0.16, 0.50, 0.84].forEach((center, index) => {
        const windowW = w * (isVert ? .22 : .18);
        const wx = w * center - windowW * .5;
        const glass = ctx.createLinearGradient(0, windowY, 0, windowY + windowH);
        glass.addColorStop(0, '#77c9eb'); glass.addColorStop(1, index === 1 ? '#dff4ff' : '#b7dded');
        ctx.fillStyle = glass; ctx.fillRect(wx, windowY, windowW, windowH);
        ctx.strokeStyle = gymStroke; ctx.lineWidth = Math.max(2, sw * .44); ctx.strokeRect(wx, windowY, windowW, windowH);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, sw * .2);
        ctx.beginPath(); ctx.moveTo(wx + windowW * .5, windowY + 2); ctx.lineTo(wx + windowW * .5, windowY + windowH - 2); ctx.stroke();
      });

      // Fixed club nameplate and clock make every cut belong to the same place.
      const signW = Math.min(w * .28, h * .42);
      ctx.fillStyle = '#192536'; ctx.strokeStyle = gymStroke; ctx.lineWidth = Math.max(2, sw * .44);
      ctx.beginPath(); ctx.roundRect(w * .5 - signW * .5, h * .435, signW, h * .075, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe600'; ctx.font = `800 ${Math.max(10, Math.round(Math.min(w, h) * .030))}px "Fredoka", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('KLUB 06 • MMA', w * .5, h * .472, signW * .88);
      ctx.fillStyle = '#f8fbff'; ctx.strokeStyle = gymStroke; ctx.lineWidth = Math.max(2, sw * .42);
      ctx.beginPath(); ctx.arc(w * .87, h * .465, Math.min(w, h) * .037, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#e25546'; ctx.lineWidth = Math.max(1.5, sw * .28); ctx.beginPath(); ctx.moveTo(w*.87, h*.465); ctx.lineTo(w*.87, h*.442); ctx.moveTo(w*.87, h*.465); ctx.lineTo(w*.887, h*.478); ctx.stroke();

      // Flat punching bags sit at the edges, leaving a wide centre mat for the two fighters and subtitles.
      [-1, 1].forEach((side) => {
        const x = side < 0 ? w * .09 : w * .91;
        ctx.strokeStyle = '#354250'; ctx.lineWidth = Math.max(2.5, sw * .64);
        ctx.beginPath(); ctx.moveTo(x, h * .085); ctx.lineTo(x, h * .23); ctx.stroke();
        ctx.fillStyle = side < 0 ? '#cf4152' : '#425e87'; ctx.strokeStyle = gymStroke; ctx.lineWidth = Math.max(2, sw * .44);
        ctx.beginPath(); ctx.roundRect(x - w*.043, h*.22, w*.086, h*.25, w*.035); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.27)'; ctx.lineWidth = Math.max(1, sw*.18);
        ctx.beginPath(); ctx.moveTo(x - w*.025, h*.27); ctx.lineTo(x + w*.025, h*.27); ctx.moveTo(x - w*.025, h*.35); ctx.lineTo(x + w*.025, h*.35); ctx.stroke();
      });

      // A clean perspective mat, rather than generic furniture, grounds all choreography in the same sport space.
      ctx.fillStyle = '#26374d';
      ctx.beginPath(); ctx.moveTo(w*.17, gymFloorY-h*.105); ctx.lineTo(w*.83, gymFloorY-h*.105); ctx.lineTo(w*.94, h); ctx.lineTo(w*.06, h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = gymStroke; ctx.lineWidth = Math.max(2.2, sw*.55); ctx.stroke();
      ctx.strokeStyle = 'rgba(113,214,244,.46)'; ctx.lineWidth = Math.max(1.3, sw*.28);
      for (let line = 1; line <= 4; line++) { const t = line / 5; const yy = gymFloorY - h*.105 + (h - (gymFloorY-h*.105)) * t; ctx.beginPath(); ctx.moveTo(w*(.17-t*.11), yy); ctx.lineTo(w*(.83+t*.11), yy); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,230,0,.56)'; ctx.lineWidth = Math.max(1.5, sw*.32); ctx.beginPath(); ctx.ellipse(w*.5, gymFloorY+h*.07, w*.19, h*.08, 0, 0, Math.PI*2); ctx.stroke();
      break;
    }

    case 'room-spider-door': {
      // Intentionally minimal Shorts set: flat narrator-card colour plus just one door. No furniture, no room dressing.
      const isVert = h > w;
      ctx.fillStyle = '#8b3dff';
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w*.48, h*.42, 8, w*.48, h*.42, Math.max(w,h)*.75);
      glow.addColorStop(0, 'rgba(255,255,255,.20)'); glow.addColorStop(1, 'rgba(0,0,0,.16)');
      ctx.fillStyle = glow; ctx.fillRect(0,0,w,h);
      // Both the man and the door scale from the short canvas dimension.
      // A door should be taller than him, but not twice his height in vertical shots.
      const doorH = Math.min(w, h) * .50;
      const doorW = doorH * .50;
      const doorX = w * .70 - doorW / 2;
      const doorY = h * (isVert ? .79 : .83) - doorH;
      // Ground shadow belongs behind the door, not painted across its lower panel.
      ctx.fillStyle='rgba(14,16,20,.40)';ctx.beginPath();ctx.ellipse(w*.5,h*.79,w*.38,h*.025,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle = '#1c1832'; ctx.strokeStyle = '#0e1014'; ctx.lineWidth = Math.max(3, sw*.72);
      ctx.beginPath(); ctx.roundRect(doorX-w*.018, doorY-h*.018, doorW+w*.036, doorH+h*.018, 8); ctx.fill(); ctx.stroke();
      const leaf = ctx.createLinearGradient(doorX,0,doorX+doorW,0); leaf.addColorStop(0,'#ffbd43'); leaf.addColorStop(1,'#e65b4e');
      ctx.fillStyle = leaf; ctx.beginPath(); ctx.roundRect(doorX,doorY,doorW,doorH,5); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(103,41,40,.52)'; ctx.lineWidth = Math.max(1.5, sw*.28);
      ctx.strokeRect(doorX+doorW*.16, doorY+doorH*.14, doorW*.68, doorH*.30);
      ctx.strokeRect(doorX+doorW*.16, doorY+doorH*.54, doorW*.68, doorH*.30);
      ctx.fillStyle = '#fff5c8'; ctx.beginPath(); ctx.arc(doorX+doorW*.78,doorY+doorH*.52,Math.max(3,doorW*.045),0,Math.PI*2);ctx.fill();
      break;
    }

    case 'room-doorstep': {
      // Cozy late-night Polish apartment hallway / klatka schodowa right outside flat #14!
      // Bright enough for crisp contrast behind BOTH navy Policjant AND white ODLOTek, with solid tiled floor so nobody ever looks floating!
      const isVert = h > w;
      const dFloorY = isVert ? h * 0.675 : h * 0.695;
      const wainsY = dFloorY - h * 0.255;

      // Upper warm-slate/cream corridor plaster wall
      const uWall = ctx.createLinearGradient(0, 0, 0, wainsY);
      uWall.addColorStop(0, '#cfd8e6');
      uWall.addColorStop(1, '#dde4ee');
      ctx.fillStyle = uWall;
      ctx.fillRect(0, 0, w, wainsY);

      // Classic Polish apartment stairwell lower wainscoting ("lamperia" in cool slate-blue matching the video palette!)
      const lWall = ctx.createLinearGradient(0, wainsY, 0, dFloorY);
      lWall.addColorStop(0, '#5a7394');
      lWall.addColorStop(1, '#445a78');
      ctx.fillStyle = lWall;
      ctx.fillRect(0, wainsY, w, dFloorY - wainsY);
      // Crisp thin wood/painted wainscoting trim rail + baseboard skirting
      ctx.fillStyle = '#2d3c52';
      ctx.fillRect(0, wainsY - 4, w, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, dFloorY - Math.max(10, h * 0.016), w, Math.max(10, h * 0.016));

      // Subtle ceiling edge & glowing warm stairwell glass globe lamp overhead
      ctx.fillStyle = '#9aa8bc';
      ctx.fillRect(0, 0, w, h * 0.065);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(2, sw * 0.45);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.065);
      ctx.lineTo(w, h * 0.065);
      ctx.stroke();
      const lampX = w * 0.44;
      const lampY = h * 0.068;
      const lGlow = ctx.createRadialGradient(lampX, lampY + 12, 8, lampX, lampY + 40, Math.max(w, h) * 0.48);
      lGlow.addColorStop(0, 'rgba(255, 242, 186, 0.48)');
      lGlow.addColorStop(0.55, 'rgba(255, 236, 175, 0.12)');
      lGlow.addColorStop(1, 'rgba(255, 236, 175, 0)');
      ctx.fillStyle = lGlow;
      ctx.fillRect(0, 0, w, dFloorY);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(lampX - w * 0.04, lampY - 4, w * 0.08, 10);
      ctx.fillStyle = '#fff6cc';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(2.5, sw * 0.5);
      ctx.beginPath();
      ctx.arc(lampX, lampY + 6, Math.min(w, h) * 0.032, 0, Math.PI);
      ctx.fill();
      ctx.stroke();

      // LEFT side: frosted blue night stairwell window + metal balustrade + funny "CISZA NOCNA 22–6" notice board!
      const winX = w * 0.045;
      const winY = h * 0.14;
      const winW = isVert ? w * 0.25 : w * 0.19;
      const winH = h * 0.23;
      const nWin = ctx.createLinearGradient(0, winY, 0, winY + winH);
      nWin.addColorStop(0, '#0f1c38');
      nWin.addColorStop(1, '#1f3660');
      ctx.fillStyle = nWin;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(4, sw * 0.8);
      ctx.beginPath();
      ctx.roundRect(winX, winY, winW, winH, 5);
      ctx.fill();
      ctx.stroke();
      // Subtle night glass diagonal glow & muntin bars
      ctx.fillStyle = 'rgba(120, 195, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.15, winY + 4);
      ctx.lineTo(winX + winW * 0.44, winY + 4);
      ctx.lineTo(winX + winW * 0.2, winY + winH - 4);
      ctx.lineTo(winX + 4, winY + winH - 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(3, sw * 0.55);
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.5, winY);
      ctx.lineTo(winX + winW * 0.5, winY + winH);
      ctx.moveTo(winX, winY + winH * 0.55);
      ctx.lineTo(winX + winW, winY + winH * 0.55);
      ctx.stroke();

      // Notice board ("CISZA NOCNA 22-6") neatly between window & door!
      const nbX = isVert ? w * 0.34 : w * 0.285;
      const nbY = h * 0.21;
      const nbW = isVert ? w * 0.2 : w * 0.165;
      const nbH = h * 0.125;
      ctx.fillStyle = '#c9a374';
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = Math.max(3, sw * 0.58);
      ctx.beginPath();
      ctx.roundRect(nbX, nbY, nbW, nbH, 4);
      ctx.fill();
      ctx.stroke();
      // White pinned paper sheet
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(nbX + nbW * 0.1, nbY + nbH * 0.14, nbW * 0.8, nbH * 0.72);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(nbX + nbW * 0.5, nbY + nbH * 0.2, Math.max(3, sw * 0.45), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.font = `800 ${Math.round(Math.min(nbW * 0.135, nbH * 0.22))}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CISZA NOCNA', nbX + nbW * 0.5, nbY + nbH * 0.48, nbW * 0.72);
      ctx.fillStyle = '#b91c1c';
      ctx.fillText('22:00 – 6:00', nbX + nbW * 0.5, nbY + nbH * 0.71, nbW * 0.72);

      // Faint left metal stairwell railing hint
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = Math.max(3.5, sw * 0.65);
      const railW = isVert ? w * 0.16 : w * 0.12;
      const railY = dFloorY - h * 0.175;
      ctx.beginPath();
      ctx.moveTo(0, railY);
      ctx.lineTo(railW, railY);
      ctx.lineTo(railW, dFloorY);
      for (let rx = 0.04; rx < (isVert ? 0.15 : 0.11); rx += 0.04) {
        ctx.moveTo(w * rx, railY);
        ctx.lineTo(w * rx, dFloorY);
      }
      ctx.stroke();

      // RIGHT side: ODLOTek's wooden apartment door (#14) slightly ajar with subtle cyan/amber studio glow inside!
      const doorW = isVert ? w * 0.36 : w * 0.26;
      const doorH = isVert ? h * 0.46 : h * 0.51;
      const doorX = isVert ? w * 0.58 : w * 0.60;
      const doorY = dFloorY - doorH;
      // Dark sturdy metal/wood door casing
      ctx.fillStyle = '#2d2119';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.85;
      ctx.fillRect(doorX - 10, doorY - 10, doorW + 20, doorH + 10);
      ctx.strokeRect(doorX - 10, doorY - 10, doorW + 20, doorH + 10);
      // Warm cyan-amber studio room interior peeking through the left slightly-ajar door gap!
      const gapW = doorW * 0.18;
      const insideG = ctx.createLinearGradient(doorX, doorY, doorX, dFloorY);
      insideG.addColorStop(0, '#0c4a6e');
      insideG.addColorStop(0.5, '#1e3a5f');
      insideG.addColorStop(1, '#312e59');
      ctx.fillStyle = insideG;
      ctx.fillRect(doorX, doorY, gapW + 4, doorH);
      // Subtle cyan studio LED bar glow leaking out of room crack
      ctx.fillStyle = 'rgba(0, 216, 255, 0.32)';
      ctx.fillRect(doorX, doorY, gapW, h * 0.045);

      // Slightly swung-in warm oak apartment door leaf
      const leafG = ctx.createLinearGradient(doorX + gapW, 0, doorX + doorW, 0);
      leafG.addColorStop(0, '#7c4d2c');
      leafG.addColorStop(0.55, '#925b34');
      leafG.addColorStop(1, '#683d20');
      ctx.fillStyle = leafG;
      ctx.fillRect(doorX + gapW, doorY + 4, doorW - gapW, doorH - 4);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.75;
      ctx.strokeRect(doorX + gapW, doorY + 4, doorW - gapW, doorH - 4);
      // Subtle recessed decorative oak door panels
      ctx.strokeStyle = 'rgba(42, 24, 12, 0.45)';
      ctx.lineWidth = Math.max(2, sw * 0.4);
      const pw = (doorW - gapW) * 0.68;
      const px = doorX + gapW + (doorW - gapW - pw) * 0.5;
      ctx.strokeRect(px, doorY + doorH * 0.14, pw, doorH * 0.30);
      ctx.strokeRect(px, doorY + doorH * 0.54, pw, doorH * 0.32);
      // Brass flat number "14" + peephole (wizjer) + silver handle
      const midLeafX = doorX + gapW + (doorW - gapW) * 0.5;
      ctx.fillStyle = '#ffe600';
      ctx.strokeStyle = '#1e160c';
      ctx.lineWidth = Math.max(2, sw * 0.35);
      ctx.beginPath();
      ctx.roundRect(midLeafX - 24, doorY + doorH * 0.19, 48, 28, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = `900 ${Math.round(Math.min(w, h) * 0.028)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('14', midLeafX, doorY + doorH * 0.19 + 14);
      // Peephole
      ctx.fillStyle = '#d4af37';
      ctx.beginPath();
      ctx.arc(midLeafX, doorY + doorH * 0.34, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(midLeafX, doorY + doorH * 0.34, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Silver lever handle
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(2, sw * 0.35);
      ctx.beginPath();
      ctx.roundRect(doorX + gapW + 10, doorY + doorH * 0.52, 24, 9, 4);
      ctx.fill();
      ctx.stroke();
      // Doorbell button on wall left of door frame
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(2, sw * 0.35);
      ctx.beginPath();
      ctx.roundRect(doorX - 28, doorY + doorH * 0.44, 12, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe600';
      ctx.fillRect(doorX - 25, doorY + doorH * 0.44 + 6, 6, 9);

      // Perspective bright grey-beige Polish terrazzo stairwell floor tiles (clear bright surface so shadows anchor feet solidly!)
      drawPerspectiveFloor(ctx, w, h, dFloorY, '#cbd5e1', '#94a3b8', 'rgba(51, 65, 85, 0.24)', 8, 5);

      // Coir doormat ("WITAJ") lying flat in true perspective directly outside apartment #14!
      const matTopY = dFloorY + h * 0.015;
      const matBotY = dFloorY + h * 0.068;
      ctx.fillStyle = '#9a6b3d';
      ctx.strokeStyle = '#3d2814';
      ctx.lineWidth = Math.max(2.5, sw * 0.55);
      ctx.beginPath();
      ctx.moveTo(doorX + 6, matTopY);
      ctx.lineTo(doorX + doorW - 6, matTopY);
      ctx.lineTo(doorX + doorW + 14, matBotY);
      ctx.lineTo(doorX - 14, matBotY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(42, 24, 10, 0.65)';
      ctx.font = `800 ${Math.round(Math.min(w, h) * 0.022)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WITAJ', doorX + doorW * 0.5, (matTopY + matBotY) * 0.52);

      // Subtle cool studio light spill across the floor from the slightly ajar door crack!
      ctx.fillStyle = 'rgba(0, 216, 255, 0.09)';
      ctx.beginPath();
      ctx.moveTo(doorX, dFloorY);
      ctx.lineTo(doorX + gapW, dFloorY);
      ctx.lineTo(doorX + gapW - w * 0.06, dFloorY + h * 0.14);
      ctx.lineTo(doorX - w * 0.14, dFloorY + h * 0.14);
      ctx.closePath();
      ctx.fill();

      // Floor-wall horizon line
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.85;
      ctx.beginPath();
      ctx.moveTo(0, dFloorY);
      ctx.lineTo(w, dFloorY);
      ctx.stroke();
      break;
    }

    case 'room-odlot': {
      // Chaotic rotating comic sunburst!
      ctx.fillStyle = '#ffe600';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(time * 0.45);
      const rays = 16;
      const rad = Math.hypot(w, h);
      for (let i = 0; i < rays; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ff3d1f' : '#ffe600';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rad, (i * Math.PI * 2) / rays, ((i + 1) * Math.PI * 2) / rays);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case 'room-sushi-street': {
      // [SCENA 2] Ulica: szyld eleganckiego SUSHI BARU + z tyłu zarys ukochanej budki z KEBABEM!
      const sky = ctx.createLinearGradient(0, 0, 0, floorY);
      sky.addColorStop(0, '#4f86d6');
      sky.addColorStop(1, '#ffd4a3');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, floorY);

      // Soft comic clouds + distant blurred city skyline silhouette for 2.5D depth!
      withSafeBlur(ctx, 2.2, w, h, () => {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        [[0.12, 0.1, 0.16], [0.56, 0.08, 0.2]].forEach(([cx, cy, cw]) => {
          ctx.beginPath();
          ctx.roundRect(w * cx, h * cy, w * cw, h * 0.052, 36);
          ctx.fill();
        });
        // Warm sunset halo low behind buildings
        const sunG = ctx.createRadialGradient(w * 0.62, floorY - h * 0.15, 10, w * 0.62, floorY - h * 0.15, w * 0.36);
        sunG.addColorStop(0, 'rgba(255, 224, 150, 0.5)');
        sunG.addColorStop(1, 'rgba(255, 224, 150, 0)');
        ctx.fillStyle = sunG;
        ctx.fillRect(0, 0, w, floorY);
        // Far muted buildings + tree tops
        ctx.fillStyle = 'rgba(92, 110, 146, 0.36)';
        ctx.fillRect(w * 0.42, floorY - h * 0.62, w * 0.18, h * 0.62);
        ctx.fillRect(w * 0.84, floorY - h * 0.54, w * 0.15, h * 0.54);
        ctx.fillStyle = 'rgba(66, 118, 78, 0.55)';
        ctx.beginPath();
        ctx.arc(w * 0.60, floorY - h * 0.12, Math.min(w, h) * 0.085, 0, Math.PI * 2);
        ctx.fill();
      });

      // Realistic tall 2-story KEBAB 24H corner building on the right (sign sits HIGH above character heads!)
      const kx = w * 0.58;
      const kw = w * 0.40;
      const kh = h * 0.70;
      const ky = floorY - kh;
      // Subtle depth side wall on left of kebab building
      ctx.fillStyle = '#b49e7e';
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(kx - w * 0.018, ky + h * 0.02);
      ctx.lineTo(kx - w * 0.018, floorY);
      ctx.lineTo(kx, floorY);
      ctx.closePath();
      ctx.fill();

      // Main warm plaster facade stretching tall above the street
      ctx.fillStyle = '#d9c6a7';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.8;
      ctx.fillRect(kx, ky, kw, kh);
      ctx.strokeRect(kx, ky, kw, kh);

      // Rooftop cornice band + upper-floor subtle accent so it reads like a real city building
      ctx.fillStyle = '#9a8468';
      ctx.fillRect(kx - w * 0.008, ky, kw + w * 0.016, h * 0.028);
      ctx.strokeRect(kx - w * 0.008, ky, kw + w * 0.016, h * 0.028);

      // HIGH, CLEAR, UNOBSTRUCTED KEBAB 24H signboard (y ≈ 0.12..0.22*h — well above character heads!)
      const kSignX = kx + kw * 0.06;
      const kSignY = ky + h * 0.048;
      const kSignW = kw * 0.88;
      const kSignH = h * 0.105;
      ctx.fillStyle = '#ffe600';
      ctx.fillRect(kSignX, kSignY, kSignW, kSignH);
      ctx.strokeRect(kSignX, kSignY, kSignW, kSignH);
      ctx.fillStyle = '#b51818';
      ctx.font = `900 ${Math.round(Math.min(kSignW * 0.19, kSignH * 0.56))}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KEBAB 24H', kSignX + kSignW * 0.5, kSignY + kSignH * 0.52, kSignW * 0.88);

      // Striped red/yellow awning just beneath the high sign (y ≈ 0.24..0.305*h)
      const awY = kSignY + kSignH + h * 0.012;
      const awH = h * 0.062;
      const stripes = 6;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffe600' : '#d92626';
        ctx.fillRect(kx - w * 0.008 + (i * (kw + w * 0.016)) / stripes, awY, (kw + w * 0.016) / stripes, awH);
      }
      ctx.strokeRect(kx - w * 0.008, awY, kw + w * 0.016, awH);

      // Tall kebab counter window + spinning meat spit + rising steam wisps
      const kwX = kx + kw * 0.11;
      const kwY = awY + awH + h * 0.035;
      const kwW = kw * 0.54;
      const kwH = h * 0.22;
      ctx.fillStyle = '#3b2c20';
      ctx.fillRect(kwX, kwY, kwW, kwH);
      ctx.strokeRect(kwX, kwY, kwW, kwH);
      ctx.fillStyle = '#a85a2a';
      ctx.beginPath();
      ctx.ellipse(kwX + kwW * 0.5, kwY + kwH * 0.54, kwW * 0.17, kwH * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = Math.max(2, sw * 0.3);
      const stShift = Math.sin(time * 2.8) * 3;
      ctx.beginPath();
      ctx.moveTo(kwX + kwW * 0.42, kwY + kwH * 0.24);
      ctx.quadraticCurveTo(kwX + kwW * 0.36 + stShift, kwY + kwH * 0.12, kwX + kwW * 0.44, kwY + kwH * 0.02);
      ctx.moveTo(kwX + kwW * 0.6, kwY + kwH * 0.24);
      ctx.quadraticCurveTo(kwX + kwW * 0.65 - stShift, kwY + kwH * 0.12, kwX + kwW * 0.58, kwY + kwH * 0.03);
      ctx.stroke();
      // Shelf ledge below window
      ctx.fillStyle = '#7c674f';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.55;
      ctx.fillRect(kwX - 6, kwY + kwH, kwW + 12, h * 0.024);
      ctx.strokeRect(kwX - 6, kwY + kwH, kwW + 12, h * 0.024);

      // Realistic full-height shop door on right side (much taller than sidewalk pedestrians!)
      const kdX = kx + kw * 0.72;
      const kdW = kw * 0.2;
      const kdY = awY + awH + h * 0.035;
      ctx.fillStyle = '#5c4636';
      ctx.fillRect(kdX, kdY, kdW, floorY - kdY);
      ctx.strokeRect(kdX, kdY, kdW, floorY - kdY);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(kdX + kdW * 0.16, kdY + h * 0.025, kdW * 0.68, h * 0.17);
      ctx.strokeRect(kdX + kdW * 0.16, kdY + h * 0.025, kdW * 0.68, h * 0.17);

      // Towering, upscale SUSHI BAR storefront on the left (full multi-story height, sign clear at top!)
      const sx = w * 0.02;
      const swB = w * 0.50;
      const shB = h * 0.74;
      const sy = floorY - shB;
      // Subtle 3D side wall return on right of SUSHI BAR building
      ctx.fillStyle = '#151318';
      ctx.beginPath();
      ctx.moveTo(sx + swB, sy);
      ctx.lineTo(sx + swB + w * 0.022, sy + h * 0.022);
      ctx.lineTo(sx + swB + w * 0.022, floorY);
      ctx.lineTo(sx + swB, floorY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#232026';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.9;
      ctx.fillRect(sx, sy, swB, shB);
      ctx.strokeRect(sx, sy, swB, shB);

      // Curved Japanese roof eaves along the very top edge
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.moveTo(sx - w * 0.022, sy + h * 0.068);
      ctx.lineTo(sx + swB + w * 0.024, sy + h * 0.068);
      ctx.lineTo(sx + swB - w * 0.014, sy - h * 0.012);
      ctx.lineTo(sx + w * 0.014, sy - h * 0.012);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Main SUSHI BAR signboard HIGH UP (y ≈ 0.125..0.235*h — 100% readable above all characters!)
      const sSignX = sx + swB * 0.06;
      const sSignY = sy + h * 0.088;
      const sSignW = swB * 0.88;
      const sSignH = h * 0.112;
      ctx.fillStyle = '#faf3e3';
      ctx.fillRect(sSignX, sSignY, sSignW, sSignH);
      ctx.strokeRect(sSignX, sSignY, sSignW, sSignH);
      ctx.fillStyle = '#c81e1e';
      ctx.font = `900 ${Math.round(Math.min(sSignW * 0.145, sSignH * 0.56))}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SUSHI BAR', sSignX + sSignW * 0.42, sSignY + sSignH * 0.52, sSignW * 0.68);
      // Red sun emblem on sign
      ctx.beginPath();
      ctx.arc(sSignX + sSignW * 0.84, sSignY + sSignH * 0.5, Math.min(sSignW * 0.065, sSignH * 0.32), 0, Math.PI * 2);
      ctx.fill();

      // Tall warm glowing Japanese storefront glass + sliding door grid + high noren curtain
      const swinX = sx + swB * 0.09;
      const swinY = sSignY + sSignH + h * 0.04;
      const swinW = swB * 0.82;
      const swinH = floorY - swinY;
      const winG = ctx.createLinearGradient(0, swinY, 0, floorY);
      winG.addColorStop(0, '#ffdfa0');
      winG.addColorStop(1, '#fff3d4');
      ctx.fillStyle = winG;
      ctx.fillRect(swinX, swinY, swinW, swinH);
      // Subtle wood shoji mullions inside glass so scale reads architecturally tall!
      ctx.strokeStyle = 'rgba(72, 42, 22, 0.25)';
      ctx.lineWidth = Math.max(2, sw * 0.35);
      for (let m = 1; m <= 3; m++) {
        ctx.beginPath();
        ctx.moveTo(swinX + (swinW * m) / 4, swinY);
        ctx.lineTo(swinX + (swinW * m) / 4, floorY);
        ctx.stroke();
      }
      for (let r = 1; r <= 2; r++) {
        ctx.beginPath();
        ctx.moveTo(swinX, swinY + (swinH * r) / 3);
        ctx.lineTo(swinX + swinW, swinY + (swinH * r) / 3);
        ctx.stroke();
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.8;
      ctx.strokeRect(swinX, swinY, swinW, swinH);

      // Red noren door curtains tucked neatly right under the upper window beam
      const norenH = h * 0.072;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#b91c1c';
        const nw = swinW / 4;
        ctx.fillRect(swinX + i * nw, swinY, nw - 3, norenH);
        ctx.strokeRect(swinX + i * nw, swinY, nw - 3, norenH);
      }
      // Crisp tiny hanging "OTWARTE" placard tucked high in center window pane (above characters!)
      const opW = swinW * 0.24;
      const opH = h * 0.036;
      const opX = swinX + swinW * 0.5 - opW / 2;
      const opY = swinY + norenH + h * 0.022;
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(2, sw * 0.28);
      ctx.beginPath();
      ctx.roundRect(opX, opY, opW, opH, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = `800 ${Math.round(Math.min(opW * 0.19, opH * 0.56))}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OTWARTE', opX + opW / 2, opY + opH / 2 + 0.5, opW * 0.86);
      ctx.strokeStyle = stroke;

      // Swaying red lanterns hanging high on left/right doorway posts
      const sway = Math.sin(time * 2.4) * 3.5;
      [sx + swB * 0.08, sx + swB * 0.92].forEach((lx) => {
        const ly = swinY + h * 0.04;
        const lg = ctx.createRadialGradient(lx + sway, ly, 4, lx + sway, ly, Math.min(w, h) * 0.075);
        lg.addColorStop(0, 'rgba(255, 110, 60, 0.38)');
        lg.addColorStop(1, 'rgba(255, 110, 60, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx + sway, ly, Math.min(w, h) * 0.075, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff3d1f';
        ctx.lineWidth = sw * 0.6;
        ctx.beginPath();
        ctx.ellipse(lx + sway, ly, Math.min(w, h) * 0.022, Math.min(w, h) * 0.034, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Perspective tiled sidewalk + subtle curb shadow + warm window spill light on pavement!
      drawPerspectiveFloor(ctx, w, h, floorY, '#919aa6', '#67707c', 'rgba(18,24,32,0.24)', 9, 4);
      const spill = ctx.createRadialGradient(sx + swB * 0.5, floorY + h * 0.04, 12, sx + swB * 0.5, floorY + h * 0.06, swB * 0.52);
      spill.addColorStop(0, 'rgba(255, 224, 150, 0.28)');
      spill.addColorStop(1, 'rgba(255, 224, 150, 0)');
      ctx.fillStyle = spill;
      ctx.fillRect(0, floorY, w, h - floorY);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-sushi-bar': {
      // [SCENA 4] Ta sama restauracja co room-sushi-table — kąt kamery w prawo, w stronę otwartej kuchni z akwarium!
      const isVert = h > w;
      const barWall = ctx.createLinearGradient(0, 0, 0, floorY);
      barWall.addColorStop(0, '#ead8c0');
      barWall.addColorStop(1, '#f8efe2');
      ctx.fillStyle = barWall;
      ctx.fillRect(0, 0, w, floorY);

      // Matching subtle shoji lattice wall (same exact palette as room-sushi-table!)
      ctx.strokeStyle = 'rgba(110,66,38,0.18)';
      ctx.lineWidth = Math.max(2, sw * 0.4);
      for (let x = 0; x < w; x += w * 0.11) {
        ctx.beginPath();
        ctx.moveTo(x, h * 0.095);
        ctx.lineTo(x, floorY);
        ctx.stroke();
      }
      for (let y = h * 0.18; y < floorY; y += h * 0.13) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Matching wooden slat vertical trim on far left edge for seamless spatial continuity
      ctx.fillStyle = 'rgba(185, 139, 96, 0.55)';
      for (let x = 0; x < w * 0.14; x += w * 0.026) {
        ctx.fillRect(x, h * 0.095, w * 0.012, floorY - h * 0.095);
      }

      // Exact same dark walnut top beam height & color as room-sushi-table!
      ctx.fillStyle = '#3b2214';
      ctx.fillRect(0, 0, w, h * 0.095);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.095);
      ctx.lineTo(w, h * 0.095);
      ctx.stroke();

      // BIG GLASS AQUARIUM IN BACK RIGHT ("kucharz z wędką w akwarium"!)
      const ax = isVert ? w * 0.36 : w * 0.48;
      const ay = isVert ? h * 0.26 : h * 0.29;
      const aw = isVert ? w * 0.58 : w * 0.45;
      const ah = isVert ? h * 0.22 : h * 0.32;

      // Kitchen chef doodle standing right next to / behind the aquarium with a fishing rod!
      const chefX = ax + aw * 0.16;
      const chefY = ay + ah * 0.04;
      const chefR = Math.min(w, h) * 0.055;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.72;
      // Chef torso + white head
      ctx.beginPath();
      ctx.roundRect(chefX - chefR * 0.82, chefY - chefR * 1.45, chefR * 1.64, chefR * 1.9, chefR * 0.7);
      ctx.fill();
      ctx.stroke();
      // Hachimaki red/white headband
      ctx.fillStyle = '#d92626';
      ctx.fillRect(chefX - chefR * 0.82, chefY - chefR * 1.05, chefR * 1.64, chefR * 0.26);
      ctx.strokeRect(chefX - chefR * 0.82, chefY - chefR * 1.05, chefR * 1.64, chefR * 0.26);
      // Focused deadpan dot eyes
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(chefX - chefR * 0.22, chefY - chefR * 0.58, 3.6, 0, Math.PI * 2);
      ctx.arc(chefX + chefR * 0.36, chefY - chefR * 0.58, 3.6, 0, Math.PI * 2);
      ctx.fill();
      // Fishing rod leaning over open aquarium top!
      const rodTipX = ax + aw * 0.72;
      const rodTipY = ay - ah * 0.26 + Math.sin(time * 3.2) * 5;
      ctx.strokeStyle = '#5c341d';
      ctx.lineWidth = sw * 0.65;
      ctx.beginPath();
      ctx.moveTo(chefX + chefR * 0.55, chefY - chefR * 0.18);
      ctx.quadraticCurveTo(ax + aw * 0.45, ay - ah * 0.42, rodTipX, rodTipY);
      ctx.stroke();

      // Aquarium water box
      const waterGrad = ctx.createLinearGradient(0, ay, 0, ay + ah);
      waterGrad.addColorStop(0, '#5be7ff');
      waterGrad.addColorStop(1, '#0d88b8');
      ctx.fillStyle = waterGrad;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.9;
      ctx.fillRect(ax, ay, aw, ah);
      // Animated water wave top + sandy gravel bed & seaweed tufts + diagonal glass shine!
      ctx.fillStyle = '#a8f4ff';
      ctx.fillRect(ax, ay, aw, ah * 0.1);
      ctx.fillStyle = '#d9be8b';
      ctx.fillRect(ax, ay + ah * 0.87, aw, ah * 0.13);
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = Math.max(3, sw * 0.55);
      [0.14, 0.2, 0.82, 0.88].forEach((sx, si) => {
        const swWave = Math.sin(time * 2.2 + si * 1.4) * 5;
        ctx.beginPath();
        ctx.moveTo(ax + aw * sx, ay + ah * 0.88);
        ctx.quadraticCurveTo(ax + aw * sx + swWave, ay + ah * 0.72, ax + aw * sx - swWave * 0.6, ay + ah * (0.58 + (si % 2) * 0.1));
        ctx.stroke();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(ax + aw * 0.08, ay);
      ctx.lineTo(ax + aw * 0.24, ay);
      ctx.lineTo(ax + aw * 0.06, ay + ah);
      ctx.lineTo(ax, ay + ah);
      ctx.closePath();
      ctx.fill();
      // Bubbles
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      [0.2, 0.52, 0.84].forEach((bx, i) => {
        const by = ay + ah - (((time * 32 + i * 37) % (ah * 0.78)) + ah * 0.12);
        ctx.beginPath();
        ctx.arc(ax + aw * bx, by, 4 + (i % 2) * 3, 0, Math.PI * 2);
        ctx.fill();
      });
      // Swimming orange salmon fish dodging the hook!
      const fishX = ax + aw * (0.28 + 0.24 * Math.sin(time * 1.4));
      const fishY = ay + ah * 0.62 + Math.sin(time * 3) * 6;
      const fDir = Math.cos(time * 1.4) >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(fishX, fishY);
      ctx.scale(fDir, 1);
      ctx.fillStyle = '#ff6b2b';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.45;
      ctx.beginPath();
      ctx.ellipse(0, 0, 19, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-29, -9);
      ctx.lineTo(-29, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(9, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Second tiny fish
      const f2x = ax + aw * (0.72 - 0.14 * Math.sin(time * 1.9 + 1));
      const f2y = ay + ah * 0.78;
      ctx.fillStyle = '#ffe600';
      ctx.beginPath();
      ctx.ellipse(f2x, f2y, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.38;
      ctx.stroke();

      // Fishing line + bobbing red-white float inside aquarium!
      const bobY = ay + ah * 0.16 + Math.sin(time * 4.5) * 4;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(rodTipX, rodTipY);
      ctx.lineTo(rodTipX, bobY + ah * 0.36);
      ctx.stroke();
      // Bobber
      ctx.fillStyle = '#ff2a1f';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rodTipX, bobY, 7, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(rodTipX, bobY, 7, 0, Math.PI);
      ctx.fill();
      ctx.stroke();
      // Tank frame + label "WISŁA FRESH"
      ctx.strokeStyle = '#1b1f29';
      ctx.lineWidth = sw;
      ctx.strokeRect(ax, ay, aw, ah);
      ctx.fillStyle = '#1b1f29';
      ctx.fillRect(ax - 6, ay + ah, aw + 12, ah * 0.18);
      ctx.fillStyle = '#ffe600';
      ctx.font = `800 ${Math.round(Math.min(aw * 0.068, Math.min(w, h) * 0.024))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AKWARIUM • ŚWIEŻA RYBA', ax + aw * 0.5, ay + ah + ah * 0.09, aw * 0.92);

      // Blurred sake shelf + adjacent bar guest on far left for 2.5D restaurant depth!
      withSafeBlur(ctx, 2.5, w, h, () => {
        ctx.fillStyle = '#6f4226';
        ctx.fillRect(w * 0.04, h * 0.34, w * 0.34, h * 0.022);
        const bCols = ['#1e3a2f', '#3f6212', '#1c1917', '#7f1d1d', '#0f766e'];
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = bCols[i % bCols.length];
          ctx.fillRect(w * (0.06 + i * 0.05), h * 0.25, w * 0.026, h * 0.09);
        }
        // Soft hanging wooden menu slats
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = '#ecd5b0';
          ctx.fillRect(w * (0.05 + i * 0.042), h * 0.14, w * 0.032, h * 0.08);
        }
        // Subtle framed calligraphy wall plaque on left wall matching room-sushi-table
        ctx.fillStyle = '#f6ecd9';
        ctx.strokeStyle = '#4e2d18';
        ctx.lineWidth = Math.max(2, sw * 0.35);
        ctx.fillRect(w * 0.06, h * 0.28, w * 0.048, h * 0.16);
        ctx.strokeRect(w * 0.06, h * 0.28, w * 0.048, h * 0.16);
        // Low wood wainscoting strip
        ctx.fillStyle = '#7c4c2b';
        ctx.fillRect(0, floorY - h * 0.09, w * 0.42, h * 0.09);
      });

      // Soft warm glow behind hanging lantern on left
      const lanG = ctx.createRadialGradient(w * 0.18, h * 0.18, 4, w * 0.18, h * 0.18, Math.min(w, h) * 0.13);
      lanG.addColorStop(0, 'rgba(255, 130, 70, 0.36)');
      lanG.addColorStop(1, 'rgba(255, 130, 70, 0)');
      ctx.fillStyle = lanG;
      ctx.beginPath();
      ctx.arc(w * 0.18, h * 0.18, Math.min(w, h) * 0.13, 0, Math.PI * 2);
      ctx.fill();

      // Hanging red chochin lantern on left (matching room-sushi-table ribs, caps & tassel!)
      const barLanX = w * 0.16 + Math.sin(time * 2.1) * 3;
      const barLanY = h * 0.145;
      const blX = Math.min(w, h) * 0.029;
      const blY = Math.min(w, h) * 0.04;
      ctx.strokeStyle = '#21130b';
      ctx.lineWidth = Math.max(2, sw * 0.35);
      ctx.beginPath();
      ctx.moveTo(w * 0.16, h * 0.095);
      ctx.lineTo(barLanX, barLanY - blY);
      ctx.stroke();
      ctx.fillStyle = '#e63926';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.5;
      ctx.beginPath();
      ctx.ellipse(barLanX, barLanY, blX, blY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(80, 12, 8, 0.34)';
      ctx.lineWidth = Math.max(1.2, sw * 0.18);
      [-0.4, 0, 0.4].forEach((ry) => {
        const rw = blX * Math.sqrt(Math.max(0.1, 1 - ry * ry));
        ctx.beginPath();
        ctx.moveTo(barLanX - rw + 1, barLanY + blY * ry);
        ctx.quadraticCurveTo(barLanX, barLanY + blY * (ry + 0.12), barLanX + rw - 1, barLanY + blY * ry);
        ctx.stroke();
      });
      ctx.fillStyle = '#24140b';
      ctx.fillRect(barLanX - blX * 0.56, barLanY - blY - 2, blX * 1.12, Math.max(4, blY * 0.2));
      ctx.fillRect(barLanX - blX * 0.5, barLanY + blY - 2, blX, Math.max(3.5, blY * 0.17));
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = Math.max(2, sw * 0.25);
      ctx.beginPath();
      ctx.moveTo(barLanX, barLanY + blY + blY * 0.12);
      ctx.lineTo(barLanX, barLanY + blY + blY * 0.44);
      ctx.stroke();

      // Matching left edge of our heroes' burgundy booth backrest so it clearly links to room-sushi-table!
      const lbTop = isVert ? h * 0.53 : h * 0.50;
      const lbW = isVert ? w * 0.46 : w * 0.41;
      const lbH = floorY - lbTop + h * 0.04;
      ctx.fillStyle = 'rgba(30, 18, 10, 0.2)';
      ctx.beginPath();
      ctx.roundRect(0, lbTop + 6, lbW + 5, lbH, [0, 18, 0, 0]);
      ctx.fill();
      ctx.fillStyle = '#4e2d18';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.72;
      ctx.beginPath();
      ctx.roundRect(-6, lbTop, lbW + 6, lbH, [0, 18, 0, 0]);
      ctx.fill();
      ctx.stroke();
      const lCush = ctx.createLinearGradient(0, lbTop + h * 0.026, 0, lbTop + lbH);
      lCush.addColorStop(0, '#8f242c');
      lCush.addColorStop(0.5, '#6e1920');
      lCush.addColorStop(1, '#4a1015');
      ctx.fillStyle = lCush;
      ctx.beginPath();
      ctx.roundRect(-6, lbTop + h * 0.026, lbW - w * 0.012 + 6, lbH - h * 0.026, [0, 12, 0, 0]);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(20, 6, 8, 0.42)';
      ctx.lineWidth = Math.max(2, sw * 0.38);
      for (let i = 1; i <= 2; i++) {
        const sx = (lbW * i) / 3;
        ctx.beginPath();
        ctx.moveTo(sx, lbTop + h * 0.032);
        ctx.lineTo(sx, lbTop + lbH);
        ctx.stroke();
      }

      // Restaurant wooden planks floor in perspective (exact same tone as room-sushi-table!)
      drawPerspectiveFloor(ctx, w, h, floorY, '#7d4b26', '#522f16', 'rgba(25,12,4,0.32)', 7, 3);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();
      break;
    }

    case 'room-sushi-table': {
      // Cozy 2.5D Japanese sushi restaurant: blurred adjacent tables & diners + warm shoji slats + PADDED BOOTH SEATS behind characters!
      const isVert = h > w;
      const rGrad = ctx.createLinearGradient(0, 0, 0, floorY);
      rGrad.addColorStop(0, '#d8be9e');
      rGrad.addColorStop(1, '#e7d2b4');
      ctx.fillStyle = rGrad;
      ctx.fillRect(0, 0, w, floorY);

      // FAR BACKGROUND (soft camera DOF blur!): wooden slat room dividers, framed rising sun, adjacent booths & blurred guests!
      withSafeBlur(ctx, 2.5, w, h, () => {
        // Vertical Japanese wooden slat wall panels on left & right
        ctx.fillStyle = '#b98b60';
        for (let x = 0; x < w * 0.28; x += w * 0.026) {
          ctx.fillRect(x, h * 0.08, w * 0.012, floorY - h * 0.08);
        }
        for (let x = w * 0.72; x < w; x += w * 0.026) {
          ctx.fillRect(x, h * 0.08, w * 0.012, floorY - h * 0.08);
        }
        // Subtle shoji lattice in center recess
        ctx.strokeStyle = 'rgba(110,66,38,0.22)';
        ctx.lineWidth = Math.max(2, sw * 0.4);
        for (let x = w * 0.28; x <= w * 0.72; x += w * 0.11) {
          ctx.beginPath();
          ctx.moveTo(x, h * 0.08);
          ctx.lineTo(x, floorY);
          ctx.stroke();
        }
        for (let y = h * 0.18; y < floorY; y += h * 0.13) {
          ctx.beginPath();
          ctx.moveTo(w * 0.28, y);
          ctx.lineTo(w * 0.72, y);
          ctx.stroke();
        }
      // Decorative hanging Japanese scroll (kakejiku) with wooden roller rods & rising sun!
        ctx.strokeStyle = '#3d2416';
        ctx.lineWidth = Math.max(1.8, sw * 0.28);
        ctx.beginPath();
        ctx.moveTo(w * 0.445, h * 0.17);
        ctx.lineTo(w * 0.5, h * 0.13);
        ctx.lineTo(w * 0.555, h * 0.17);
        ctx.stroke();
        ctx.fillStyle = '#fffdf8';
        ctx.lineWidth = sw * 0.45;
        ctx.fillRect(w * 0.425, h * 0.17, w * 0.15, h * 0.23);
        ctx.strokeRect(w * 0.425, h * 0.17, w * 0.15, h * 0.23);
        ctx.fillStyle = '#4e2d18';
        ctx.fillRect(w * 0.416, h * 0.162, w * 0.168, h * 0.015);
        ctx.fillRect(w * 0.416, h * 0.394, w * 0.168, h * 0.016);
        ctx.fillStyle = '#d92626';
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.285, Math.min(w, h) * 0.044, 0, Math.PI * 2);
        ctx.fill();

        // Warm bokeh lamp orbs far back (clean cozy Japanese atmosphere — no distracting ghost blobs behind wall slats!)
        [0.09, 0.34, 0.66, 0.91].forEach((bx) => {
          const og = ctx.createRadialGradient(w * bx, h * 0.22, 2, w * bx, h * 0.22, Math.min(w, h) * 0.08);
          og.addColorStop(0, 'rgba(255, 224, 140, 0.52)');
          og.addColorStop(1, 'rgba(255, 224, 140, 0)');
          ctx.fillStyle = og;
          ctx.beginPath();
          ctx.arc(w * bx, h * 0.22, Math.min(w, h) * 0.08, 0, Math.PI * 2);
          ctx.fill();
        });

        // Subtle framed calligraphy wall plaques on side wood panels for crisp depth
        [0.08, 0.87].forEach((px) => {
          ctx.fillStyle = '#f6ecd9';
          ctx.strokeStyle = '#4e2d18';
          ctx.lineWidth = Math.max(2, sw * 0.35);
          ctx.fillRect(w * px, h * 0.28, w * 0.05, h * 0.17);
          ctx.strokeRect(w * px, h * 0.28, w * 0.05, h * 0.17);
          ctx.strokeStyle = 'rgba(28, 22, 18, 0.45)';
          ctx.lineWidth = Math.max(2, sw * 0.28);
          ctx.beginPath();
          ctx.moveTo(w * (px + 0.025), h * 0.31);
          ctx.lineTo(w * (px + 0.022), h * 0.42);
          ctx.moveTo(w * (px + 0.014), h * 0.34);
          ctx.lineTo(w * (px + 0.036), h * 0.335);
          ctx.moveTo(w * (px + 0.015), h * 0.38);
          ctx.lineTo(w * (px + 0.035), h * 0.385);
          ctx.stroke();
        });
      });

      // Top dark wood beam + 3 warm glowing lanterns with soft radial lighting
      ctx.fillStyle = '#3b2214';
      ctx.fillRect(0, 0, w, h * 0.095);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.095);
      ctx.lineTo(w, h * 0.095);
      ctx.stroke();
      [0.16, 0.5, 0.84].forEach((lx, i) => {
        const sOff = Math.sin(time * 2 + i) * 3;
        const cx = w * lx + sOff;
        const cy = h * 0.145;
        const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.min(w, h) * 0.16);
        glow.addColorStop(0, i === 1 ? 'rgba(255, 230, 100, 0.38)' : 'rgba(255, 100, 60, 0.34)');
        glow.addColorStop(1, 'rgba(255, 150, 80, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.16, 0, Math.PI * 2);
        ctx.fill();

        // Hanging cord + detailed traditional Japanese chochin lantern (caps, ribs & tassel!)
        const lrX = Math.min(w, h) * 0.029;
        const lrY = Math.min(w, h) * 0.04;
        ctx.strokeStyle = '#21130b';
        ctx.lineWidth = Math.max(2, sw * 0.35);
        ctx.beginPath();
        ctx.moveTo(w * lx, h * 0.095);
        ctx.lineTo(cx, cy - lrY);
        ctx.stroke();

        ctx.fillStyle = i === 1 ? '#ffe066' : '#e63926';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = sw * 0.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, lrX, lrY, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Delicate curved horizontal paper ribs
        ctx.strokeStyle = i === 1 ? 'rgba(130, 82, 0, 0.34)' : 'rgba(80, 12, 8, 0.34)';
        ctx.lineWidth = Math.max(1.2, sw * 0.18);
        [-0.4, 0, 0.4].forEach((ry) => {
          const rw = lrX * Math.sqrt(Math.max(0.1, 1 - ry * ry));
          ctx.beginPath();
          ctx.moveTo(cx - rw + 1, cy + lrY * ry);
          ctx.quadraticCurveTo(cx, cy + lrY * (ry + 0.12), cx + rw - 1, cy + lrY * ry);
          ctx.stroke();
        });
        // Dark wood top & bottom rims + tiny gold tassel
        ctx.fillStyle = '#24140b';
        ctx.fillRect(cx - lrX * 0.56, cy - lrY - 2, lrX * 1.12, Math.max(4, lrY * 0.2));
        ctx.fillRect(cx - lrX * 0.5, cy + lrY - 2, lrX, Math.max(3.5, lrY * 0.17));
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = Math.max(2, sw * 0.25);
        ctx.beginPath();
        ctx.moveTo(cx, cy + lrY + lrY * 0.12);
        ctx.lineTo(cx, cy + lrY + lrY * 0.44);
        ctx.stroke();
      });

      // MIDGROUND: Neat wooden-framed burgundy upholstered BOOTH SEATS (so heroes truly sit at their table!)
      const boothTop = isVert ? h * 0.53 : h * 0.50;
      const boothMargin = isVert ? w * 0.02 : w * 0.04;
      const boothW = w - boothMargin * 2;
      const boothH = floorY - boothTop + h * 0.04;
      // Soft drop shadow behind wooden booth frame
      ctx.fillStyle = 'rgba(30, 18, 10, 0.22)';
      ctx.beginPath();
      ctx.roundRect(boothMargin + 5, boothTop + 6, boothW, boothH, [18, 18, 0, 0]);
      ctx.fill();
      // Dark oak wood booth surround / backrest cap
      ctx.fillStyle = '#4e2d18';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.78;
      ctx.beginPath();
      ctx.roundRect(boothMargin, boothTop, boothW, boothH, [18, 18, 0, 0]);
      ctx.fill();
      ctx.stroke();
      // Padded deep-burgundy leather seat cushions with neat vertical ribs!
      const padX = boothMargin + w * 0.016;
      const padY = boothTop + h * 0.026;
      const padW = boothW - w * 0.032;
      const padH = boothH - h * 0.026;
      const cushGrad = ctx.createLinearGradient(0, padY, 0, padY + padH);
      cushGrad.addColorStop(0, '#8f242c');
      cushGrad.addColorStop(0.45, '#6e1920');
      cushGrad.addColorStop(1, '#4a1015');
      ctx.fillStyle = cushGrad;
      ctx.beginPath();
      ctx.roundRect(padX, padY, padW, padH, [12, 12, 0, 0]);
      ctx.fill();
      ctx.stroke();
      // Soft specular leather sheen along top ridge of burgundy booth cushions!
      ctx.fillStyle = 'rgba(255, 220, 220, 0.12)';
      ctx.beginPath();
      ctx.roundRect(padX + 6, padY + 4, padW - 12, Math.max(6, h * 0.016), 8);
      ctx.fill();
      // Stitched vertical cushion panels (clean booth segments!)
      ctx.strokeStyle = 'rgba(20, 6, 8, 0.45)';
      ctx.lineWidth = Math.max(2.5, sw * 0.42);
      const segs = isVert ? 4 : 6;
      for (let i = 1; i < segs; i++) {
        const sx = padX + (padW * i) / segs;
        ctx.beginPath();
        ctx.moveTo(sx, padY + 4);
        ctx.lineTo(sx, padY + padH);
        ctx.stroke();
      }
      // Subtle top cushion leather highlight bar
      ctx.fillStyle = 'rgba(255, 220, 210, 0.14)';
      ctx.fillRect(padX + 10, padY + 6, padW - 20, h * 0.014);

      // Perspective base floor behind foreground table (table itself is rendered AFTER characters in drawForegroundLayer!)
      drawPerspectiveFloor(ctx, w, h, floorY, '#7d4b26', '#522f16', 'rgba(25,12,4,0.35)', 7, 3);
      break;
    }

    case 'room-rice-chaos': {
      // [SCENA 10] Ten sam stolik w sushi barze (ciągłość miejsca!) + komiksowy burst energii i latający ryż!
      drawBackground(ctx, 'room-sushi-table', w, h, time);
      // Subtle translucent energy rays (keeps the EXACT same restaurant booth fully recognizable!)
      ctx.save();
      ctx.translate(w / 2, h * 0.45);
      ctx.rotate(time * 0.35);
      const rad = Math.hypot(w, h);
      for (let i = 0; i < 14; i++) {
        if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(255, 250, 230, 0.14)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, rad, (i * Math.PI * 2) / 14, ((i + 1) * Math.PI * 2) / 14);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
      // Background flying white rice grains & tiny black nori bits everywhere!
      for (let i = 0; i < 28; i++) {
        const seed = i * 97.3;
        const rx = ((Math.sin(seed) * 0.5 + 0.5) * w + time * (45 + (i % 5) * 28) * (i % 2 === 0 ? 1 : -1) + w * 4) % w;
        const ry = ((Math.cos(seed * 1.3) * 0.5 + 0.5) * h + time * (65 + (i % 4) * 35)) % h;
        const rot = seed + time * (i % 2 === 0 ? 4 : -3.5);
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rot);
        if (i % 6 === 0) {
          // Tiny nori seaweed confetti square
          ctx.fillStyle = '#18241b';
          ctx.fillRect(-10, -5, 20, 10);
        } else {
          // Plump white cartoon rice grain!
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0e1014';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(0, 0, 11, 5.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      break;
    }

    default:
      ctx.fillStyle = '#0b2bff';
      ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

// ============================================================
// ABSURDIST STICKER PROPS (including glossy metallic kettle!)
// ============================================================
export interface PropMetric {
  bottomY: number;  // local bottom edge in drawProp's 120-unit space
  shadowRx: number; // horizontal contact-shadow radius on table/floor
  gripX: number;    // local hand grip X (for unflipped character facing right)
  gripY: number;    // local hand grip Y
  badgeR: number;   // comic circular medallion radius in local units
  hideThumb?: boolean; // e.g. wristwatch face should stay readable on wrist
}

export const PROP_METRICS: Record<BuiltinPropId | 'custom', PropMetric> = {
  none: { bottomY: 0, shadowRx: 0, gripX: 0, gripY: 0, badgeR: 0 },
  mikrofon: { bottomY: 60, shadowRx: 46, gripX: 0, gripY: 28, badgeR: 80 },
  czajnik: { bottomY: 62, shadowRx: 54, gripX: 46, gripY: 0, badgeR: 82 },
  hotdog: { bottomY: 62, shadowRx: 38, gripX: 0, gripY: 28, badgeR: 86 },
  paragon: { bottomY: 66, shadowRx: 42, gripX: -24, gripY: 18, badgeR: 84 },
  kawa: { bottomY: 48, shadowRx: 44, gripX: 40, gripY: 8, badgeR: 80 },
  telefon: { bottomY: 62, shadowRx: 38, gripX: 0, gripY: 28, badgeR: 80 },
  pizza: { bottomY: 56, shadowRx: 54, gripX: 0, gripY: 40, badgeR: 80 },
  laptop: { bottomY: 46, shadowRx: 68, gripX: 0, gripY: 32, badgeR: 84 },
  energetyk: { bottomY: 58, shadowRx: 34, gripX: 0, gripY: 20, badgeR: 78 },
  samolocik: { bottomY: 46, shadowRx: 48, gripX: -16, gripY: 18, badgeR: 78 },
  hajs: { bottomY: 36, shadowRx: 64, gripX: -40, gripY: 10, badgeR: 80 },
  bankomat: { bottomY: 92, shadowRx: 58, gripX: 0, gripY: 45, badgeR: 92 },
  kot: { bottomY: 50, shadowRx: 46, gripX: 0, gripY: 26, badgeR: 74 },
  policja: { bottomY: 46, shadowRx: 50, gripX: 0, gripY: 32, badgeR: 82 },
  kebab: { bottomY: 62, shadowRx: 40, gripX: 0, gripY: 26, badgeR: 86 },
  'bilet-ulgowy': { bottomY: 42, shadowRx: 58, gripX: 0, gripY: 22, badgeR: 86 },
  'kartonowa-korona': { bottomY: 54, shadowRx: 52, gripX: 0, gripY: 40, badgeR: 92 },
  'sushi-menu': { bottomY: 58, shadowRx: 78, gripX: -54, gripY: 16, badgeR: 92 },
  zegarek: { bottomY: 68, shadowRx: 30, gripX: 0, gripY: 0, badgeR: 80, hideThumb: true },
  'sushi-plate': { bottomY: 42, shadowRx: 88, gripX: 0, gripY: 30, badgeR: 98 },
  'mini-sushi': { bottomY: 36, shadowRx: 34, gripX: 44, gripY: -12, badgeR: 68 },
  'soy-sauce': { bottomY: 48, shadowRx: 62, gripX: 0, gripY: 36, badgeR: 84 },
  'giant-sushi': { bottomY: 66, shadowRx: 60, gripX: -14, gripY: 34, badgeR: 84 },
  lopata: { bottomY: 70, shadowRx: 30, gripX: -4, gripY: 24, badgeR: 88 },
  // Rekwizyty odcinka krakowskiego (Rev 30).
  ...KRAKOW_PROP_METRICS,
  custom: { bottomY: 78, shadowRx: 60, gripX: 0, gripY: 42, badgeR: 94 },
};

/** Compute default sensible anchor when adding a new prop so props float ONLY on narrator solid-* cards, NEVER inside rooms! */
export function getDefaultPropAnchor(
  propId: BuiltinPropId | 'custom',
  background: BackgroundId,
  armPose: Scene['armPose']
): PropAnchor {
  if (propId === 'samolocik') return 'free';
  if (background.startsWith('solid-')) return 'free';
  if (propId === 'policja') return 'badge';
  if (armPose === 'hold') return 'hand';
  return 'surface';
}

/** Exact Y coordinate (px) where grounded 'surface' props rest solidly on the table / counter / desk / floor */
export function getPropSurfaceY(scene: Scene, aspect: AspectRatio, h: number): number {
  const isVert = aspect === '9:16';
  if (hasZabkaSplitCounter(scene)) {
    // Left half rests squarely ON the 3D checkout counter; right half rests on the tiled customer store floor!
    const counterLimit = isVert ? 0.47 : 0.43;
    const propX = scene.prop?.x ?? 0.35;
    if (propX <= counterLimit) {
      const topY = isVert ? h * 0.635 : h * 0.655;
      const frontY = isVert ? h * 0.685 : h * 0.712;
      return topY + (frontY - topY) * 0.54;
    }
    return isVert ? h * 0.758 : h * 0.812;
  }
  if (hasForegroundFurniture(scene)) {
    const topY = isVert ? h * 0.69 : h * 0.745;
    if (scene.background === 'room-studio') {
      const frontY = topY + (h - topY) * 0.46;
      return topY + (frontY - topY) * (isVert ? 0.52 : 0.56);
    }
    // Sushi tables (room-sushi-table / room-sushi-bar / room-rice-chaos)
    const frontY = topY + (h - topY) * (isVert ? 0.44 : 0.56);
    return topY + (frontY - topY) * (isVert ? 0.54 : 0.58);
  }
  if (hasNightBench(scene)) {
    return isVert ? h * 0.652 : h * 0.688;
  }
  if (scene.background === 'room-doorstep') {
    return isVert ? h * 0.745 : h * 0.812;
  }
  if (scene.background === 'room-zabka-rollers') {
    return h * 0.78;
  }
  if (scene.background.startsWith('solid-')) {
    return isVert ? h * 0.725 : h * 0.805;
  }
  return isVert ? h * 0.725 : h * 0.805;
}

export interface DrawPropOptions {
  contactShadow?: boolean;
  surfaceBottomPx?: number; // exact unscaled world Y for flat ground shadow in 'surface' mode
  drawBadge?: boolean;
  badgeFill?: string;
  showFlightTrail?: boolean;
  /** 0..1 dark glossy soy-sauce soak along the bottom of mini-sushi (during dip-and-eat!) */
  soyDipAmount?: number;
  /** When true on mini-sushi, renders only the wooden chopsticks (after roll is eaten!) */
  hideRoll?: boolean;
  /** Hide resting chopsticks laid on soy-sauce bowl (when speaker is actively dipping!) */
  hideBowlSticks?: boolean;
  /** Optional elastic squish scale (for cramming giant-sushi against mouth!) */
  squishX?: number;
  squishY?: number;
}

export function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: SceneProp,
  w: number,
  h: number,
  time: number,
  fastMode = false,
  opts?: DrawPropOptions
) {
  if (prop.id === 'none') return;
  const px = prop.x * w;
  const py = prop.y * h;
  const unit = Math.min(w, h) * 0.22 * prop.scale;
  const s = unit / 120;
  const metric = PROP_METRICS[prop.id] ?? PROP_METRICS.custom;

  // 1. Optional comic circular presentation medallion (for intentional cutaway/narrator badges — never looks accidentally floating!)
  if (opts?.drawBadge) {
    const rad = metric.badgeR * s * 1.06;
    ctx.save();
    ctx.translate(px, py);
    // Offset comic drop shadow
    ctx.fillStyle = 'rgba(10, 12, 20, 0.28)';
    ctx.beginPath();
    ctx.arc(6 * s, 8 * s, rad, 0, Math.PI * 2);
    ctx.fill();
    // Main sticker circle
    ctx.fillStyle = opts.badgeFill ?? '#fffef5';
    ctx.strokeStyle = '#0e1014';
    ctx.lineWidth = Math.max(4, 7 * s);
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Subtle inner dashed comic accent ring
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.14)';
    ctx.lineWidth = Math.max(1.8, 2.8 * s);
    ctx.setLineDash([7 * s, 6 * s]);
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.87, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 2. Optional grounded flat contact shadow underneath prop base (for 'surface' table/counter/desk/floor resting!)
  if (opts?.contactShadow) {
    const sy = opts.surfaceBottomPx ?? py + metric.bottomY * s;
    const rx = Math.max(14, metric.shadowRx * s * 1.04);
    const ry = Math.max(5, rx * 0.21);
    ctx.save();
    ctx.translate(px, sy);
    const sg = ctx.createRadialGradient(0, 0, ry * 0.15, 0, 0, rx);
    sg.addColorStop(0, 'rgba(12, 8, 4, 0.44)');
    sg.addColorStop(0.62, 'rgba(12, 8, 4, 0.20)');
    sg.addColorStop(1, 'rgba(12, 8, 4, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((prop.rotation * Math.PI) / 180);
  if ((opts?.squishX && opts.squishX !== 1) || (opts?.squishY && opts.squishY !== 1)) {
    ctx.scale(opts.squishX ?? 1, opts.squishY ?? 1);
  }

  if (prop.id === 'custom' && prop.customImageId) {
    const img = getCachedImage(`custom:${prop.customImageId}`);
    if (img) {
      const ratio = img.width / img.height;
      const dw = ratio >= 1 ? unit * 1.45 : unit * 1.45 * ratio;
      const dh = ratio >= 1 ? (unit * 1.45) / ratio : unit * 1.45;
      if (prop.stickerOutline && !opts?.drawBadge && !fastMode) {
        ctx.save();
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else if (prop.stickerOutline && !opts?.drawBadge) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6;
        ctx.strokeRect(-dw / 2, -dh / 2, dw, dh);
      }
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
      return;
    }
  }

  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Use clean crisp black ink outline when seated on a physical table/hand or inside a white badge (saves double white halo clutter!)
  const useStickerHalo = Boolean(prop.stickerOutline && !opts?.drawBadge && !opts?.contactShadow);

  const drawBuiltin = (id: BuiltinPropId) => {
    const outline = (lw = 9) => {
      if (useStickerHalo) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = lw + 5.5;
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    // Rekwizyty odcinka krakowskiego: bułka z serem, 2,50 zł, puszka HARNAŚ,
    // odrzutowiec, pergamin z planami, zbroja, lampy LED, 5 zł i papiery.
    if (drawKrakowPropArt(ctx, id, time, outline)) return;

    switch (id) {
      case 'mikrofon': {
        // Condenser USB microphone on stand — user's brand new mic!
        ctx.fillStyle = '#1b1f29';
        ctx.beginPath();
        ctx.roundRect(-24, -64, 48, 76, 24);
        outline(8);
        ctx.fill();
        // Metallic grille gradient
        const g = ctx.createLinearGradient(-22, -60, 22, -10);
        g.addColorStop(0, '#5a6375');
        g.addColorStop(0.5, '#cbd4e1');
        g.addColorStop(1, '#363d4d');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-20, -60, 40, 44, 18);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 4;
        for (let y = -48; y <= -24; y += 9) {
          ctx.beginPath();
          ctx.moveTo(-17, y);
          ctx.lineTo(17, y);
          ctx.stroke();
        }
        // Recording red LED
        ctx.fillStyle = Math.sin(time * 8) > 0 ? '#ff3d1f' : '#7a170a';
        ctx.beginPath();
        ctx.arc(0, -4, 5, 0, Math.PI * 2);
        ctx.fill();
        // U-mount + desk base
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(0, -14, 34, 0.08 * Math.PI, 0.92 * Math.PI);
        ctx.moveTo(0, 20);
        ctx.lineTo(0, 56);
        ctx.moveTo(-36, 56);
        ctx.lineTo(36, 56);
        ctx.stroke();
        break;
      }

      case 'czajnik': {
        // Glossy metallic electric kettle (classic absurdist Polish pasta homage!)
        const metal = ctx.createLinearGradient(-46, 0, 46, 0);
        metal.addColorStop(0, '#444b54');
        metal.addColorStop(0.32, '#f2f5f8');
        metal.addColorStop(0.55, '#a8b2be');
        metal.addColorStop(0.82, '#dfe5ec');
        metal.addColorStop(1, '#2f353d');
        // Handle
        ctx.strokeStyle = '#1b1f26';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(28, -42);
        ctx.bezierCurveTo(72, -40, 72, 34, 38, 42);
        ctx.stroke();
        // Body
        ctx.fillStyle = metal;
        ctx.beginPath();
        ctx.moveTo(-34, -48);
        ctx.lineTo(30, -48);
        ctx.lineTo(44, 52);
        ctx.lineTo(-42, 52);
        ctx.lineTo(-40, -24);
        ctx.lineTo(-60, -42);
        ctx.closePath();
        outline(7);
        ctx.fill();
        ctx.stroke();
        // Lid + base
        ctx.fillStyle = '#1b1f26';
        ctx.fillRect(-35, -56, 66, 12);
        ctx.fillRect(-46, 48, 92, 14);
        break;
      }

      case 'hotdog': {
        // Polish Żabka hot-dog!
        ctx.fillStyle = '#f2b866';
        ctx.beginPath();
        ctx.roundRect(-28, -58, 56, 112, 24);
        outline(8);
        ctx.fill();
        // Sausage poking out the top
        ctx.fillStyle = '#b5382a';
        ctx.beginPath();
        ctx.roundRect(-14, -78, 28, 42, 14);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 6;
        ctx.stroke();
        // White paper sleeve at bottom
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-30, -6, 60, 66, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0c7a3b';
        ctx.font = '800 18px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('HOT', 0, 26);
        ctx.fillText('DOG', 0, 44);
        // Garlic sauce squiggle!
        ctx.strokeStyle = '#fff9d6';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(-12, -52);
        ctx.quadraticCurveTo(0, -64, 12, -52);
        ctx.stroke();
        break;
      }

      case 'paragon': {
        // Long terrifying Polish receipt (Paragon grozy)
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-38, -68);
        ctx.lineTo(38, -68);
        ctx.lineTo(38, 66);
        const teeth = 6;
        for (let i = 0; i < teeth; i++) {
          const xMid = 38 - ((i + 0.5) / teeth) * 76;
          const xNext = 38 - ((i + 1) / teeth) * 76;
          ctx.lineTo(xMid, 55);
          ctx.lineTo(xNext, 66);
        }
        ctx.closePath();
        outline(7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0e1014';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('PARAGON', 0, -44);
        ctx.fillRect(-26, -34, 52, 3);
        ctx.fillRect(-26, -20, 34, 4);
        ctx.fillRect(-26, -8, 44, 4);
        ctx.fillRect(-26, 4, 28, 4);
        ctx.fillRect(-26, 18, 52, 3);
        ctx.fillStyle = '#ff2a1f';
        ctx.font = '800 17px "JetBrains Mono", monospace';
        ctx.fillText('999,99zł', 0, 44);
        break;
      }

      case 'kawa': {
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(32, 8, 22, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-36, -30, 68, 76, 12);
        outline(8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5c3317';
        ctx.fillRect(-28, -22, 52, 12);
        ctx.fillStyle = '#0e1014';
        ctx.font = '800 15px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('KAWA', -2, 22);
        // Subtle translucent steam (readable on both dark & white narrator cards!)
        ctx.strokeStyle = 'rgba(130, 145, 165, 0.55)';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(-12, -40);
        ctx.quadraticCurveTo(-18, -52, -8, -62);
        ctx.moveTo(10, -40);
        ctx.quadraticCurveTo(4, -52, 14, -62);
        ctx.stroke();
        break;
      }

      case 'telefon': {
        ctx.fillStyle = '#181c24';
        ctx.beginPath();
        ctx.roundRect(-34, -62, 68, 124, 14);
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Low-battery black/dark screen with tiny blinking red warning!
        const blinkLow = Math.floor(time * 4) % 2 === 0;
        ctx.fillStyle = '#111620';
        ctx.fillRect(-26, -48, 52, 92);
        // Tiny speaker notch
        ctx.fillStyle = '#2d3646';
        ctx.beginPath();
        ctx.roundRect(-10, -56, 20, 4, 2);
        ctx.fill();
        // 1% battery icon + positive terminal nub!
        const bCol = blinkLow ? '#ff3d1f' : '#a3210f';
        ctx.strokeStyle = bCol;
        ctx.lineWidth = 4;
        ctx.strokeRect(-16, -15, 28, 18);
        ctx.fillStyle = bCol;
        ctx.fillRect(12, -10, 4, 8);
        ctx.fillRect(-13, -12, 5, 12);
        ctx.font = '800 17px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('1%', 0, 22);
        break;
      }

      case 'pizza': {
        ctx.fillStyle = '#f5c242';
        ctx.beginPath();
        ctx.moveTo(0, -64);
        ctx.lineTo(54, 46);
        ctx.quadraticCurveTo(0, 68, -54, 46);
        ctx.closePath();
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Crust
        ctx.fillStyle = '#d48735';
        ctx.beginPath();
        ctx.roundRect(-54, 34, 108, 22, 11);
        ctx.fill();
        ctx.stroke();
        // Pepperoni
        ctx.fillStyle = '#d92626';
        [[-10, 4], [14, 16], [0, -24], [-22, 24]].forEach(([cx, cy]) => {
          ctx.beginPath();
          ctx.arc(cx, cy, 10, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      }

      case 'laptop': {
        ctx.fillStyle = '#c5cdd8';
        ctx.beginPath();
        ctx.roundRect(-56, -48, 112, 74, 8);
        outline(7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#141a24';
        ctx.fillRect(-46, -38, 92, 54);
        ctx.fillStyle = '#00d8ff';
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('YT STUDIO', 0, -6);
        // Base
        ctx.fillStyle = '#9aa5b4';
        ctx.beginPath();
        ctx.moveTo(-66, 26);
        ctx.lineTo(66, 26);
        ctx.lineTo(56, 44);
        ctx.lineTo(-56, 44);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'energetyk': {
        ctx.fillStyle = '#11161f';
        ctx.beginPath();
        ctx.roundRect(-28, -58, 56, 116, 10);
        outline(8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cfd8e3';
        ctx.fillRect(-26, -56, 52, 12);
        // Neon green/yellow bolt
        ctx.fillStyle = '#a3ff12';
        ctx.beginPath();
        ctx.moveTo(6, -30);
        ctx.lineTo(-14, 4);
        ctx.lineTo(0, 4);
        ctx.lineTo(-6, 36);
        ctx.lineTo(14, -2);
        ctx.lineTo(0, -2);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'samolocik': {
        // Signature ODLOTek paper airplane (with playful dashed looping comic flight trail when airborne!)
        if (opts?.showFlightTrail !== false && !opts?.contactShadow) {
          ctx.save();
          ctx.strokeStyle = 'rgba(14, 16, 20, 0.42)';
          ctx.lineWidth = 4.5;
          ctx.setLineDash([9, 9]);
          ctx.lineDashOffset = time * 26;
          ctx.beginPath();
          ctx.moveTo(-46, 24);
          ctx.bezierCurveTo(-96, 46, -122, 16, -98, 2);
          ctx.bezierCurveTo(-78, -10, -82, 34, -142, 42);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-62, 18);
        ctx.lineTo(64, -36);
        ctx.lineTo(16, 46);
        ctx.lineTo(-10, 14);
        ctx.closePath();
        outline(8);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(64, -36);
        ctx.lineTo(-10, 14);
        ctx.lineTo(-4, 40);
        ctx.lineTo(10, 22);
        ctx.stroke();
        break;
      }

      case 'hajs': {
        ctx.fillStyle = '#53b868';
        ctx.beginPath();
        ctx.roundRect(-62, -34, 124, 68, 8);
        outline(7);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#246632';
        ctx.lineWidth = 4;
        ctx.strokeRect(-52, -24, 104, 48);
        ctx.fillStyle = '#123b1b';
        ctx.font = '800 30px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('100 zł', 0, 2);
        break;
      }

      case 'bankomat': {
        // Readable late-night ATM silhouette: glowing yellow canopy, screen, keypad and cash slot.
        // The simple hardware stays clear even at Shorts preview size and uses no external artwork.
        ctx.fillStyle = '#f7c928';
        ctx.beginPath();
        ctx.roundRect(-54, -96, 108, 188, 12);
        outline(8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.roundRect(-44, -87, 88, 18, 5);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#17243a';
        ctx.font = '900 11px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BANKOMAT', 0, -78);

        ctx.fillStyle = '#18334d';
        ctx.beginPath();
        ctx.roundRect(-38, -61, 76, 58, 6);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 4;
        ctx.stroke();
        const screenGlow = ctx.createLinearGradient(-32, -56, 30, -8);
        screenGlow.addColorStop(0, '#9cf7ff');
        screenGlow.addColorStop(1, '#00b7d5');
        ctx.fillStyle = screenGlow;
        ctx.fillRect(-31, -54, 62, 43);
        ctx.fillStyle = '#10435a';
        ctx.font = '700 8px "Space Grotesk", sans-serif';
        ctx.fillText('WITAJ', 0, -39);
        ctx.fillRect(-16, -28, 32, 3);

        ctx.fillStyle = '#d8ad18';
        ctx.fillRect(-40, 4, 48, 52);
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 3; col++) {
            ctx.fillStyle = '#f8f0d5';
            ctx.beginPath();
            ctx.roundRect(-32 + col * 13, 10 + row * 12, 8, 7, 2);
            ctx.fill();
            ctx.strokeStyle = '#59470f';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
        ctx.fillStyle = '#263444';
        ctx.beginPath();
        ctx.roundRect(-32, 66, 64, 12, 4);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#ff5d22';
        ctx.fillRect(-18, 70, 36, 3);
        break;
      }

      case 'kot': {
        // Cute ultra-simple minimal cat prop
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-42, 48);
        ctx.lineTo(-34, -46);
        ctx.lineTo(-10, -20);
        ctx.lineTo(10, -20);
        ctx.lineTo(34, -46);
        ctx.lineTo(42, 48);
        ctx.closePath();
        outline(9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0e1014';
        ctx.beginPath();
        ctx.arc(-16, 8, 5, 0, Math.PI * 2);
        ctx.arc(16, 8, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff7eb6';
        ctx.beginPath();
        ctx.ellipse(0, 14, 7, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'policja': {
        // Flashing red/blue siren!
        const flash = Math.floor(time * 7) % 2 === 0;
        const col = flash ? '#1d6eff' : '#ff2424';
        ctx.fillStyle = flash ? 'rgba(29,110,255,0.28)' : 'rgba(255,36,36,0.28)';
        ctx.beginPath();
        ctx.arc(0, -10, 68, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(-34, -48, 68, 72, [34, 34, 6, 6]);
        outline(8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1b1f26';
        ctx.beginPath();
        ctx.roundRect(-44, 20, 88, 24, 6);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'lopata': {
        // One clean, friendly story prop for the spider Short — a carried shovel, never set dressing.
        const shaft = ctx.createLinearGradient(-7, 0, 7, 0);
        shaft.addColorStop(0, '#8b4b23');
        shaft.addColorStop(0.52, '#e9a454');
        shaft.addColorStop(1, '#743817');
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 17;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 55);
        ctx.lineTo(0, -52);
        ctx.stroke();
        ctx.strokeStyle = shaft;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(0, 55);
        ctx.lineTo(0, -52);
        ctx.stroke();
        // Warm D-handle keeps it playful and readable at phone size.
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.roundRect(-23, -76, 46, 29, 12);
        ctx.stroke();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.roundRect(-23, -76, 46, 29, 12);
        ctx.stroke();
        // Rounded steel scoop with a small highlight, so it reads as a shovel rather than furniture.
        const scoop = ctx.createLinearGradient(-35, 34, 35, 72);
        scoop.addColorStop(0, '#eff8ff');
        scoop.addColorStop(0.45, '#9db4c7');
        scoop.addColorStop(1, '#5d778c');
        ctx.fillStyle = scoop;
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(-34, 31);
        ctx.quadraticCurveTo(0, 18, 34, 31);
        ctx.lineTo(28, 69);
        ctx.quadraticCurveTo(0, 84, -28, 69);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-17, 38);
        ctx.quadraticCurveTo(0, 31, 17, 38);
        ctx.stroke();
        break;
      }

      case 'kebab': {
        // Święty polski KEBAB w folii aluminiowej!
        ctx.fillStyle = '#f0cb8b';
        ctx.beginPath();
        ctx.roundRect(-30, -64, 60, 124, 24);
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Lettuce, meat & tomato peeking from top
        ctx.fillStyle = '#43b83b';
        ctx.beginPath();
        ctx.arc(-14, -56, 13, 0, Math.PI * 2);
        ctx.arc(14, -54, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7d411c';
        ctx.beginPath();
        ctx.arc(0, -58, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e02d2d';
        ctx.beginPath();
        ctx.arc(-8, -48, 7, 0, Math.PI * 2);
        ctx.fill();
        // Garlic sauce drizzle
        ctx.strokeStyle = '#fff9d6';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-15, -54);
        ctx.quadraticCurveTo(0, -64, 15, -50);
        ctx.stroke();
        // Shiny foil wrap bottom half
        const foil = ctx.createLinearGradient(-32, 0, 32, 0);
        foil.addColorStop(0, '#96a0ad');
        foil.addColorStop(0.5, '#edf1f7');
        foil.addColorStop(1, '#7c8694');
        ctx.fillStyle = foil;
        ctx.beginPath();
        ctx.roundRect(-32, -20, 64, 82, [6, 6, 20, 20]);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 6;
        ctx.stroke();
        // Yellow label
        ctx.fillStyle = '#ffe600';
        ctx.fillRect(-28, 6, 56, 28);
        ctx.strokeRect(-28, 6, 56, 28);
        ctx.fillStyle = '#b51818';
        ctx.font = '900 14px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('KEBAB', 0, 20);
        break;
      }

      case 'bilet-ulgowy': {
        // Worn night-bus ticket: creased, punched and clearly grounded for the post-knockout visual gag.
        ctx.fillStyle = '#d5e1b7';
        ctx.beginPath();
        ctx.roundRect(-66, -42, 132, 84, 9);
        outline(8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7d9a5f';
        ctx.fillRect(-54, -27, 37, 15);
        ctx.fillStyle = '#243429';
        ctx.fillRect(-8, -27, 54, 8);
        ctx.fillRect(-54, 7, 92, 6);
        ctx.fillRect(-54, 22, 58, 5);
        // Punch holes and a bent corner sell the \"after control\" condition without any narration text.
        ctx.fillStyle = '#60754b';
        [-42, -20, 2, 24, 46].forEach((x, i) => {
          ctx.beginPath();
          ctx.arc(x, 33 + (i % 2) * 2, 3.2, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.strokeStyle = 'rgba(45, 67, 38, 0.62)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-42, -36);
        ctx.lineTo(-28, 35);
        ctx.moveTo(33, -36);
        ctx.lineTo(46, 16);
        ctx.stroke();
        ctx.fillStyle = '#bed58e';
        ctx.beginPath();
        ctx.moveTo(51, -41);
        ctx.lineTo(66, -26);
        ctx.lineTo(51, -26);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 4;
        ctx.stroke();
        break;
      }

      case 'kartonowa-korona': {
        // Rough cardboard crown: intentionally handmade with torn folds and plain corrugated detail.
        ctx.fillStyle = '#bd8a47';
        ctx.beginPath();
        ctx.moveTo(-58, 50);
        ctx.lineTo(-58, -18);
        ctx.lineTo(-32, -56);
        ctx.lineTo(-4, -18);
        ctx.lineTo(22, -62);
        ctx.lineTo(48, -18);
        ctx.lineTo(58, -48);
        ctx.lineTo(58, 50);
        ctx.closePath();
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Creased cardboard facets keep the crown visibly handmade rather than metallic.
        ctx.fillStyle = '#d8a65a';
        ctx.beginPath();
        ctx.moveTo(-50, 38);
        ctx.lineTo(-28, -16);
        ctx.lineTo(-4, 38);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(4, 38);
        ctx.lineTo(22, -18);
        ctx.lineTo(44, 38);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(65, 39, 14, 0.48)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-45, 2);
        ctx.lineTo(46, 2);
        ctx.moveTo(-12, 13);
        ctx.lineTo(10, 13);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(91, 55, 25, 0.52)';
        ctx.lineWidth = 2;
        [-38, -20, -2, 16, 34].forEach((x) => {
          ctx.beginPath();
          ctx.moveTo(x, 22);
          ctx.lineTo(x + 5, 36);
          ctx.stroke();
        });
        // A plain cardboard crown: no brand wording and no alcohol-can motif.
        ctx.fillStyle = '#c98b4a';
        ctx.beginPath();
        ctx.roundRect(-31, 26, 62, 19, 4);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(91, 55, 25, 0.52)';
        ctx.lineWidth = 2;
        [-20, -8, 8, 20].forEach((x) => {
          ctx.beginPath();
          ctx.moveTo(x, 29);
          ctx.lineTo(x + 5, 41);
          ctx.stroke();
        });
        break;
      }

      case 'sushi-menu': {
        // [SCENA 3] Karta dań pełna losowych krzaczków i astronomicznych cen!
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.roundRect(-72, -56, 144, 114, 10);
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Open cream pages
        ctx.fillStyle = '#fdf6e7';
        ctx.fillRect(-62, -46, 58, 94);
        ctx.fillRect(4, -46, 58, 94);
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 4;
        ctx.strokeRect(-62, -46, 58, 94);
        ctx.strokeRect(4, -46, 58, 94);
        // Header
        ctx.fillStyle = '#b91c1c';
        ctx.font = '900 13px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MENU', -33, -30);
        ctx.fillText('CENY', 33, -30);
        // Gibberish doodle "Japanese squiggles" on left page
        ctx.strokeStyle = '#14171e';
        ctx.lineWidth = 3;
        [-12, 6, 24].forEach((ry, idx) => {
          ctx.beginPath();
          ctx.moveTo(-54, ry);
          ctx.lineTo(-14, ry - 2);
          ctx.moveTo(-42 + idx * 4, ry - 7);
          ctx.lineTo(-46 + idx * 3, ry + 7);
          ctx.moveTo(-26, ry - 6);
          ctx.quadraticCurveTo(-20, ry + 2, -16, ry + 7);
          ctx.stroke();
        });
        // Astronomical prices on right page!
        ctx.fillStyle = '#dc2626';
        ctx.font = '800 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText('289zł', 57, -9);
        ctx.fillText('499zł', 57, 9);
        ctx.fillText('999zł', 57, 27);
        // Tiny WiFi password joke neatly split onto left/right pages so it never crosses the spine!
        ctx.fillStyle = '#475569';
        ctx.font = '700 7.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('WiFi PASS:', -33, 41);
        ctx.fillText('x9#K7!q2', 33, 41);
        break;
      }

      case 'zegarek': {
        // [SCENA 4] Zegarek z kręcącą się wskazówką (10 min... 20 min...)
        ctx.fillStyle = '#1b1f29';
        ctx.beginPath();
        ctx.roundRect(-20, -68, 40, 136, 8);
        outline(7);
        ctx.fill();
        ctx.stroke();
        // Round metallic dial
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 38, 0, Math.PI * 2);
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Hour ticks
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
          ctx.lineTo(Math.cos(a) * 33, Math.sin(a) * 33);
          ctx.stroke();
        }
        // Fast-spinning hands!
        const minA = time * 4.5 - Math.PI / 2;
        const hrA = time * 0.45 - Math.PI / 2;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(hrA) * 18, Math.sin(hrA) * 18);
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(minA) * 26, Math.sin(minA) * 26);
        ctx.stroke();
        ctx.fillStyle = '#ff3d1f';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'sushi-plate': {
        // [SCENA 5] Wielki talerz pełen kolorowych rolek sushi!
        ctx.fillStyle = '#1d222b';
        ctx.beginPath();
        ctx.roundRect(-84, -36, 168, 76, 14);
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Inner bevel
        ctx.strokeStyle = '#384152';
        ctx.lineWidth = 3;
        ctx.strokeRect(-74, -27, 148, 58);
        // Colorful sushi maki rolls row!
        const rolls: Array<[number, number, string, string]> = [
          [-50, -8, '#ff6b35', '#7be05a'],
          [-18, -10, '#ff4d94', '#ffe600'],
          [14, -8, '#38bdf8', '#ff6b35'],
          [46, -10, '#ffe600', '#e02d2d'],
          [-34, 16, '#a855f7', '#ffe600'],
          [0, 17, '#ff3d1f', '#ffffff'],
          [34, 16, '#22c55e', '#ff6b35'],
        ];
        rolls.forEach(([rx, ry, c1, c2]) => {
          ctx.fillStyle = '#111612';
          ctx.strokeStyle = '#0e1014';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(rx, ry, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(rx, ry, 10.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = c1;
          ctx.beginPath();
          ctx.arc(rx - 2, ry - 1, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = c2;
          ctx.beginPath();
          ctx.arc(rx + 3.5, ry + 2.5, 3.6, 0, Math.PI * 2);
          ctx.fill();
        });
        // Green wasabi blob + pink ginger on far right
        ctx.fillStyle = '#65c42b';
        ctx.beginPath();
        ctx.arc(64, 14, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff9ec2';
        ctx.beginPath();
        ctx.ellipse(-64, 16, 10, 6, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'soy-sauce': {
        // [SCENA 6] Mała miseczka z czarną cieczą (sosem sojowym) + pałeczki OPARTE stabilnie na rancie (zero latających pałeczek!)
        const ripple = Math.sin(time * 2.6) * 2.5;
        // White ceramic dish outer rim
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, 16, 58, 30, 0, 0, Math.PI * 2);
        outline(8);
        ctx.fill();
        ctx.stroke();
        // Subtle lower ceramic base foot so bowl looks solidly grounded
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.ellipse(0, 38, 34, 9, 0, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 5;
        ctx.stroke();
        // Dark lethal soy sauce inside!
        ctx.fillStyle = '#180d07';
        ctx.beginPath();
        ctx.ellipse(0, 13, 46, 21, 0, 0, Math.PI * 2);
        ctx.fill();
        // Glossy sheen / calm surface ripple
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(-6, 11, 18 + Math.abs(ripple), 6.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Small salmon maki roll resting half-dipped inside the sauce!
        ctx.fillStyle = '#141c15';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.roundRect(-24, -1, 28, 20, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-10, 3, 10, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6b35';
        ctx.beginPath();
        ctx.arc(-10, 3, 3.8, 0, Math.PI * 2);
        ctx.fill();
        // Tiny pair of wooden chopsticks laid FLAT & STILL across the top ceramic rim (hidden while speaker dips!)
        if (!opts?.hideBowlSticks) {
          ctx.beginPath();
          ctx.moveTo(-48, -10);
          ctx.lineTo(54, -2);
          ctx.moveTo(-44, -2);
          ctx.lineTo(52, 6);
          ctx.strokeStyle = '#0e1014';
          ctx.lineWidth = 10;
          ctx.stroke();
          ctx.strokeStyle = '#d9a15b';
          ctx.lineWidth = 5.2;
          ctx.stroke();
        }
        break;
      }

      case 'mini-sushi': {
        // Crisp single bite-sized salmon-cucumber maki roll gripped between two wooden chopsticks!
        const dip = Math.max(0, Math.min(1, opts?.soyDipAmount ?? 0));
        // Back wooden chopstick (extending up-right to hand grip at [44, -12])
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-22, -6);
        ctx.lineTo(68, -26);
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.strokeStyle = '#c98d48';
        ctx.lineWidth = 5.2;
        ctx.stroke();

        if (!opts?.hideRoll) {
          // Dark nori cylinder depth
          ctx.fillStyle = '#142117';
          ctx.beginPath();
          ctx.ellipse(-18, 6, 26, 22, 0, 0, Math.PI * 2);
          outline(6.5);
          ctx.fill();
          ctx.stroke();
          // Nori rim face
          ctx.fillStyle = '#1f3324';
          ctx.beginPath();
          ctx.ellipse(-18, -2, 26, 21, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // White plump sushi rice ring
          ctx.fillStyle = '#fffdf7';
          ctx.beginPath();
          ctx.ellipse(-18, -2, 20, 15.5, 0, 0, Math.PI * 2);
          ctx.fill();
          // Salmon + avocado + cucumber core
          ctx.fillStyle = '#ff734a';
          ctx.beginPath();
          ctx.ellipse(-22, -3, 7.5, 6.2, -0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#70c94f';
          ctx.beginPath();
          ctx.ellipse(-12, -1, 5.8, 5, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff1b5';
          ctx.beginPath();
          ctx.ellipse(-17, 5, 5.2, 3.6, 0, 0, Math.PI * 2);
          ctx.fill();
          // Soy-sauce glossy dark soak on the bottom half once dipped!
          if (dip > 0.04) {
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(-18, 3, 25, 22, 0, 0, Math.PI * 2);
            ctx.clip();
            const sauceTop = 22 - dip * 24;
            ctx.fillStyle = `rgba(34, 14, 5, ${(0.88 * Math.min(1, dip * 1.2)).toFixed(3)})`;
            ctx.fillRect(-48, sauceTop, 62, 36);
            // Wet glossy brown rim highlight
            ctx.fillStyle = `rgba(176, 102, 42, ${(0.55 * dip).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(-24, sauceTop + 5, 8, 2.6, 0.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          // Subtle rice grain dimple dots
          ctx.fillStyle = dip > 0.5 ? 'rgba(62,32,14,0.35)' : '#e6dfd1';
          for (const [rx, ry] of [[-29, -8], [-8, -10], [-28, 4]]) {
            ctx.beginPath();
            ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Front wooden chopstick pinching the roll!
        ctx.beginPath();
        ctx.moveTo(-20, 9);
        ctx.lineTo(72, -14);
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.strokeStyle = '#e2aa63';
        ctx.lineWidth = 5.4;
        ctx.stroke();
        break;
      }

      case 'giant-sushi': {
        // [SCENA 9 & MINIATURA] Absolutny OLBRZYM — rolka sushi wielka jak pięść!
        // Dark cylinder depth
        ctx.fillStyle = '#141f16';
        ctx.beginPath();
        ctx.ellipse(0, 14, 58, 52, 0, 0, Math.PI * 2);
        outline(9);
        ctx.fill();
        ctx.stroke();
        // Top nori ring
        ctx.fillStyle = '#1a291d';
        ctx.beginPath();
        ctx.ellipse(0, -6, 58, 48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 7;
        ctx.stroke();
        // Thick fluffy white rice circle
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, -6, 48, 39, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.stroke();
        // Stuffed colorful fillings inside the monster roll!
        // Salmon orange
        ctx.fillStyle = '#ff6b35';
        ctx.beginPath();
        ctx.ellipse(-12, -12, 18, 13, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Avocado green
        ctx.fillStyle = '#58c93a';
        ctx.beginPath();
        ctx.ellipse(14, -4, 16, 12, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Bright yellow radish
        ctx.fillStyle = '#ffe600';
        ctx.beginPath();
        ctx.roundRect(-16, 2, 20, 15, 5);
        ctx.fill();
        ctx.stroke();
        // Red tuna center
        ctx.fillStyle = '#e02424';
        ctx.beginPath();
        ctx.arc(4, -18, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Comic sparkle highlight tucked snugly onto upper-right rim of giant roll!
        ctx.fillStyle = '#ffe600';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(39, -42);
        ctx.lineTo(42, -31);
        ctx.lineTo(53, -28);
        ctx.lineTo(42, -25);
        ctx.lineTo(39, -14);
        ctx.lineTo(36, -25);
        ctx.lineTo(25, -28);
        ctx.lineTo(36, -31);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      default:
        break;
    }
  };

  if (prop.id !== 'custom') drawBuiltin(prop.id);
  ctx.restore();
}

// ============================================================
// STAGE SLOT COORDINATES (mathematically safe headroom in 16:9 AND 9:16!)
// ============================================================
function resolveSlotTransform(slot: StageSlot, w: number, h: number, aspect: AspectRatio) {
  const isVert = aspect === '9:16';
  const baseScale = isVert ? (w / 720) * 1.38 : (h / 720) * 1.38;
  const groundY = isVert ? h * 0.72 : h * 0.80;

  switch (slot) {
    case 'left':
      return { x: isVert ? w * 0.27 : w * 0.29, y: groundY, scale: baseScale * (isVert ? 0.88 : 0.98) };
    case 'right':
      return { x: isVert ? w * 0.73 : w * 0.71, y: groundY, scale: baseScale * (isVert ? 0.88 : 0.98) };
    case 'closeup-left':
      return { x: w * 0.34, y: h * (isVert ? 0.88 : 1.07), scale: baseScale * (isVert ? 1.34 : 1.44) };
    case 'closeup-right':
      return { x: w * 0.66, y: h * (isVert ? 0.88 : 1.07), scale: baseScale * (isVert ? 1.34 : 1.44) };
    case 'closeup-center':
      return { x: w * 0.5, y: h * (isVert ? 0.88 : 1.08), scale: baseScale * (isVert ? 1.36 : 1.46) };
    case 'peek-left':
      return { x: w * (isVert ? 0.08 : 0.11), y: groundY + h * 0.05, scale: baseScale * (isVert ? 0.78 : 0.86) };
    case 'peek-right':
      return { x: w * (isVert ? 0.92 : 0.89), y: groundY + h * 0.05, scale: baseScale * (isVert ? 0.78 : 0.86) };
    case 'center':
    default:
      return { x: w * 0.5, y: groundY, scale: baseScale * (isVert ? 1.04 : 1.04) };
  }
}

/** Runtime-only fight choreography. It gives the creator-authorized MMA cast actual actions without changing cloud dialogue or authored scene records. */
function getMmaActionPose(sceneId: string, characterId: string, time: number, fallback: ArmPose, duration = 0): ArmPose {
  if (sceneId === 'mma-zuli-11-knockout' && duration > 0 && time >= duration * .68) {
    if (characterId === 'mma-kierowca-nocny') return 'rest';
    if (characterId === 'mma-spioch') return 'guard';
  }
  const exchange = Math.sin(time * 4.6) > 0;
  if (sceneId === 'sc-1796836747297' || sceneId === 'mma-zuli-11-knockout') {
    if (characterId === 'mma-spioch' || characterId === 'mma-typ-z-kregu') return exchange ? 'jab' : 'guard';
    if (characterId === 'mma-kierowca-nocny') return exchange ? 'guard' : 'jab';
  }
  if (sceneId === 'mma09-bójka') {
    if (characterId === 'mma-menel-1') return exchange ? 'jab' : 'guard';
    if (characterId === 'mma-kierowca') return exchange ? 'guard' : 'jab';
  }
  if (sceneId === 'mma10-kasowniki') {
    if (characterId === 'mma-menel-1' || characterId === 'mma-kierowca') return 'guard';
  }
  if (sceneId === 'mma14-tryb-przetrwania') {
    if (characterId === 'mma-ziomek') return 'guard';
    if (characterId === 'mma-kierowca') return 'jab';
  }
  if (sceneId === 'mma15-lewy-prawy') {
    if (characterId === 'mma-ziomek') return exchange ? 'jab' : 'guard';
    if (characterId === 'mma-kierowca') return exchange ? 'guard' : 'jab';
  }
  if (sceneId === 'mma16-nokaut') {
    if (characterId === 'mma-ziomek') return 'jab';
    if (characterId === 'mma-kierowca') return 'guard';
  }
  return fallback;
}

/** Keep the knockout physical: the driver passes out/falls rather than inheriting the generic green nauseous face. */
function getMmaActionEmotion(sceneId: string, characterId: string, time: number, fallback: Emotion): Emotion {
  if (sceneId === 'mma16-nokaut' && characterId === 'mma-kierowca') {
    return time < 0.18 ? 'shock' : 'deadpan';
  }
  return fallback;
}

/**
 * Per-shot scenic beats for MMA. They deliberately live in the physical set rather
 * than as full-screen stickers: the bus and the kebab stop keep telling the story
 * even when dialogue changes or a character is momentarily off screen.
 */
function drawMmaShotSetDressing(ctx: CanvasRenderingContext2D, scene: Scene, w: number, h: number, time: number) {
  if (!scene.id.startsWith('mma')) return;
  const id = scene.id;
  const isVert = h > w;
  const u = Math.min(w, h) / 720;
  const floorY = h * (isVert ? 0.765 : 0.79);
  const bus = scene.background === 'room-bus-night' || scene.background === 'room-bus-morning';
  const street = scene.background === 'room-sushi-street';

  const drawStar = (x: number, y: number, r: number, fill: string, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#17202c';
    ctx.lineWidth = Math.max(1.2, 1.8 * u);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 4;
      const rr = i % 2 ? r * 0.38 : r;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  };

  const drawMotionArc = (x: number, y: number, radius: number, a0: number, a1: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, width * u);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, radius, a0, a1); ctx.stroke();
  };

  ctx.save();
  if (id === 'mma01-hook') {
    // The creator-selected cyan opening stays a flat background, but gets a physical transit-stage treatment:
    // receding floor seams, a lit route portal and rail shadows establish the world before the first bus cut.
    const horizon = h * (isVert ? .57 : .59);
    const floor = ctx.createLinearGradient(0, horizon, 0, h);
    floor.addColorStop(0, 'rgba(8,50,73,.24)');
    floor.addColorStop(1, 'rgba(4,22,38,.58)');
    ctx.fillStyle = floor;
    ctx.beginPath(); ctx.moveTo(w*.24,horizon);ctx.lineTo(w*.76,horizon);ctx.lineTo(w*.98,h);ctx.lineTo(w*.02,h);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(2,37,54,.42)';ctx.lineWidth=Math.max(1.2,1.8*u);
    for(let i=1;i<6;i++){const t=i/6;const y=horizon+(h-horizon)*t*t;ctx.beginPath();ctx.moveTo(w*(.24-t*.22),y);ctx.lineTo(w*(.76+t*.22),y);ctx.stroke();}
    const portal=ctx.createRadialGradient(w*.54,h*.37,4,w*.54,h*.37,Math.min(w,h)*.24);
    portal.addColorStop(0,'rgba(236,255,241,.44)');portal.addColorStop(.42,'rgba(114,242,255,.22)');portal.addColorStop(1,'rgba(0,216,255,0)');
    ctx.fillStyle=portal;ctx.fillRect(w*.25,h*.08,w*.55,h*.52);
    ctx.strokeStyle='rgba(5,64,87,.68)';ctx.lineWidth=Math.max(2,3*u);
    ctx.beginPath();ctx.roundRect(w*.39,h*.19,w*.30,h*.19,10*u);ctx.stroke();
    ctx.fillStyle='rgba(3,49,69,.72)';ctx.beginPath();ctx.roundRect(w*.415,h*.235,w*.25,h*.075,5*u);ctx.fill();
    ctx.fillStyle='#eaffff';ctx.font=`800 ${Math.max(9,Math.round(14*u))}px "JetBrains Mono", monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('NOCNY KURS',w*.54,h*.273,w*.21);
    ctx.strokeStyle='rgba(5,54,73,.52)';ctx.lineWidth=Math.max(3,4.5*u);
    [[.17,.13,.17,.75],[.83,.13,.83,.75],[.17,.16,.83,.16]].forEach(([x1,y1,x2,y2])=>{ctx.beginPath();ctx.moveTo(w*x1,h*y1);ctx.lineTo(w*x2,h*y2);ctx.stroke();});
    ctx.strokeStyle='rgba(224,255,254,.48)';ctx.lineWidth=Math.max(1.4,2*u);
    [0.25,.75].forEach(x=>{ctx.beginPath();ctx.arc(w*x,h*.35,Math.min(w,h)*.026,0,Math.PI*2);ctx.stroke();});
  }

  if (bus && id === 'mma02-rule') {
    // A tiny all-night route card and two occupied-looking distant seats make the warning feel grounded in a real last service.
    const bx = w * (isVert ? .48 : .44);
    const by = h * .285;
    ctx.fillStyle = 'rgba(6,13,24,.72)';
    ctx.strokeStyle = '#e4ba35';
    ctx.lineWidth = Math.max(1.6, 2.4 * u);
    ctx.beginPath(); ctx.roundRect(bx, by, w * .12, h * .045, 4 * u); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f6d35b';
    ctx.font = `800 ${Math.max(8, Math.round(13*u))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('NOCNY', bx + w * .06, by + h * .023, w * .10);
  }

  if (id === 'mma03-monarch') {
    // Restrained royal light from the ceiling — foreshadows rather than replaces the later coronation.
    const g = ctx.createRadialGradient(w*.5,h*.25,4,w*.5,h*.43,w*.27);
    g.addColorStop(0,'rgba(255,218,103,.24)'); g.addColorStop(1,'rgba(255,218,103,0)');
    ctx.fillStyle=g;ctx.fillRect(w*.2,h*.08,w*.6,h*.58);
    [0.42,0.58].forEach((x,i)=>drawStar(w*x,h*(.31+i*.01),9*u,'#f8d556',.68));
  }

  if (id === 'mma06-zegarek') {
    // Daybreak streaks at the far windshield cue the transition from night without needing a new background image.
    ctx.strokeStyle='rgba(255,226,154,.55)';ctx.lineWidth=Math.max(1.5,2.2*u);
    for(let i=0;i<6;i++){
      const x=w*(.37+i*.052);ctx.beginPath();ctx.moveTo(w*.5,h*.45);ctx.lineTo(x,h*(.31-(i%2)*.025));ctx.stroke();
    }
    ctx.fillStyle='rgba(255,225,148,.18)';ctx.beginPath();ctx.arc(w*.5,h*.45,w*.10,0,Math.PI*2);ctx.fill();
  }

  if (id === 'mma07-helikopter') {
    // Not a literal helicopter sticker: a subtle spinning dizziness trace in the overhead lights.
    const cx=w*.62, cy=h*.275, spin=time*3.4;
    for(let i=0;i<3;i++) drawMotionArc(cx,cy,(22+i*9)*u,spin+i*2.08,spin+i*2.08+1.25,'rgba(213,239,252,.48)',2.2);
    ctx.strokeStyle='rgba(245,199,50,.55)';ctx.lineWidth=Math.max(2,3*u);
    ctx.beginPath();ctx.moveTo(cx-22*u,cy);ctx.lineTo(cx+22*u,cy);ctx.moveTo(cx,cy-12*u);ctx.lineTo(cx,cy+12*u);ctx.stroke();
  }

  if (id === 'mma09-bójka') {
    // Thin converging floor strokes direct the eye to the legal-fight-club centre.
    ctx.strokeStyle='rgba(246,184,45,.30)';ctx.lineWidth=Math.max(1.2,1.7*u);
    [-.31,-.20,.20,.31].forEach((offset)=>{ctx.beginPath();ctx.moveTo(w*(.5+offset),floorY);ctx.lineTo(w*.5,h*.57);ctx.stroke();});
  }

  if (id === 'mma10-kasowniki') {
    // A painted octagon boundary lives on the rubber floor and locks the punchline to the validators.
    const cx=w*.5,cy=floorY-h*.015,rx=w*(isVert?.19:.17),ry=h*.055;
    ctx.strokeStyle='rgba(244,191,37,.78)';ctx.lineWidth=Math.max(1.5,2.3*u);ctx.setLineDash([6*u,6*u]);
    ctx.beginPath();
    for(let i=0;i<8;i++){const a=Math.PI/8+i*Math.PI/4;const x=cx+Math.cos(a)*rx;const y=cy+Math.sin(a)*ry;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.stroke();ctx.setLineDash([]);
  }

  if (id === 'mma11-namierzony') {
    // Two grounded red sightlines from the rear seats create an ambush feeling without covering faces.
    ctx.strokeStyle='rgba(243,89,71,.57)';ctx.lineWidth=Math.max(1.8,2.8*u);ctx.setLineDash([7*u,6*u]);
    [[.20,.55],[.80,.55]].forEach(([x,y])=>{ctx.beginPath();ctx.moveTo(w*x,h*y);ctx.lineTo(w*.50,h*.64);ctx.stroke();});ctx.setLineDash([]);
    drawStar(w*.50,h*.625,9*u,'#ef5d49',.72);
  }

  if (id === 'mma13-brak-odwrotu') {
    // Validator scan cone gives the ticket beat a physical source.
    const x=w*.72, y=h*.58;
    const scan=0.42+0.38*(.5+.5*Math.sin(time*4));
    ctx.fillStyle=`rgba(104,226,143,${(scan*.24).toFixed(3)})`;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-w*.13,y+h*.20);ctx.lineTo(x+w*.025,y+h*.20);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(129,239,165,.68)';ctx.lineWidth=Math.max(1.4,2*u);ctx.beginPath();ctx.moveTo(x-w*.095,y+h*.16);ctx.lineTo(x-w*.015,y+h*.16);ctx.stroke();
  }

  if (id === 'mma14-tryb-przetrwania') {
    // Small scuff marks on the floor make the stance shift read as a committed response.
    ctx.strokeStyle='rgba(28,45,60,.55)';ctx.lineWidth=Math.max(2,3*u);ctx.lineCap='round';
    [[.43,.76,.39,.79],[.58,.76,.62,.79],[.48,.78,.45,.80]].forEach(([x1,y1,x2,y2])=>{ctx.beginPath();ctx.moveTo(w*x1,h*y1);ctx.lineTo(w*x2,h*y2);ctx.stroke();});
  }

  if (id === 'mma15-lewy-prawy') {
    // Impact halo sits behind the collision, leaving the subtitle and faces clear.
    const cx=w*.58,cy=h*.53;
    for(let i=0;i<10;i++){
      const a=(i/10)*Math.PI*2+time*.12;const r0=34*u,r1=(56+(i%3)*8)*u;
      ctx.strokeStyle=i%2?'rgba(255,218,78,.78)':'rgba(247,86,57,.72)';ctx.lineWidth=Math.max(2,3*u);
      ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*r0,cy+Math.sin(a)*r0);ctx.lineTo(cx+Math.cos(a)*r1,cy+Math.sin(a)*r1);ctx.stroke();
    }
  }

  if (id === 'mma16-nokaut') {
    // Debris stays behind the hero, so the flash-invert remains the dominant hit.
    for(let i=0;i<7;i++){
      const a=-2.7+i*.65;const r=(70+(i%3)*18)*u;drawStar(w*.62+Math.cos(a)*r,h*.54+Math.sin(a)*r,5*u,i%2?'#f2c43c':'#ed7454',.74);
    }
  }

  if (id === 'mma18-cisza') {
    // The stop display dims and the floating dust is deliberately sparse: a visual pause after the knockout.
    ctx.fillStyle='rgba(9,17,27,.30)';ctx.fillRect(w*.41,h*.33,w*.18,h*.07);
    for(let i=0;i<7;i++){ctx.fillStyle=`rgba(230,241,244,${(.12+.09*Math.sin(time*1.2+i)).toFixed(3)})`;ctx.beginPath();ctx.arc(w*(.29+i*.065),h*(.35+(i%3)*.07),Math.max(1.2,2*u),0,Math.PI*2);ctx.fill();}
  }

  if (id === 'mma19-koronacja' || id === 'mma20-król') {
    // Fabric banner is tied to the bus rails rather than floating in empty space.
    const bx=w*.37,by=h*.175,bw=w*.26,bh=h*.052;
    ctx.fillStyle='rgba(103,35,40,.90)';ctx.strokeStyle='#e6ba3c';ctx.lineWidth=Math.max(1.5,2.3*u);
    ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx+bw,by);ctx.lineTo(bx+bw-w*.012,by+bh);ctx.lineTo(bx+w*.012,by+bh);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#f8dc72';ctx.font=`800 ${Math.max(9,Math.round(13*u))}px "Fredoka", sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('KRÓL LINII',bx+bw*.5,by+bh*.52,bw*.83);
    [0.37,.63].forEach(x=>drawStar(w*x,h*.275,9*u,'#f4ca4d',.82));
  }

  if (street && id === 'mma21-władca') {
    // Warm shop spill, a tiny doormat and a waiting stool turn the exterior into a destination before the meal reveal.
    const g=ctx.createRadialGradient(w*.50,floorY,4,w*.50,floorY,w*.30);g.addColorStop(0,'rgba(255,201,92,.25)');g.addColorStop(1,'rgba(255,201,92,0)');ctx.fillStyle=g;ctx.fillRect(w*.18,floorY-h*.12,w*.64,h*.27);
    ctx.fillStyle='#5b3823';ctx.strokeStyle='#1b1720';ctx.lineWidth=Math.max(1.5,2*u);ctx.beginPath();ctx.roundRect(w*.70,floorY-h*.10,w*.065,h*.025,3*u);ctx.fill();ctx.stroke();ctx.strokeStyle='#5b3823';ctx.lineWidth=Math.max(2,3*u);ctx.beginPath();ctx.moveTo(w*.715,floorY-h*.075);ctx.lineTo(w*.705,floorY);ctx.moveTo(w*.75,floorY-h*.075);ctx.lineTo(w*.76,floorY);ctx.stroke();
  }

  if (street && ['mma22-rollo','mma23-szacunek','mma24-dzięki'].includes(id)) {
    // Hot food steam and discrete glints keep the finale moving without turning it into a particle effect.
    ctx.strokeStyle='rgba(255,246,218,.56)';ctx.lineWidth=Math.max(1.3,2*u);
    [0.34,.47,.62].forEach((x,i)=>{const sway=Math.sin(time*2.2+i)*w*.008;ctx.beginPath();ctx.moveTo(w*x,floorY-h*.22);ctx.quadraticCurveTo(w*x+sway,floorY-h*.30,w*x-sway*.4,floorY-h*.37);ctx.stroke();});
    if(id !== 'mma22-rollo') [0.25,.76].forEach((x,i)=>drawStar(w*x,h*(.37+i*.07),8*u,'#f7d257',.72));
  }
  ctx.restore();
}

/**
 * The submitted MMA treatment is staged with visual beats, not new dialogue.
 * These layers are intentionally tied to the creator's original shot IDs.
 */
/**
 * „Życie” planu MMA w autobusie.
 *
 * Powód: audyt klatka-po-klatce (`scripts/mma-motion-audit.mjs`) pokazał sceny,
 * w których przez 3–4 sekundy nie drgnął ani jeden piksel (np. `12-silence`
 * miała 0 ruchomych klatek w pionie, `14-king` 4). Kamera w tych ujęciach stoi,
 * a tło w podglądzie jest cache'owane, więc jedynym ruchem zostawało mruganie.
 *
 * Ta warstwa rysuje się POZA cache'em tła i zawsze zależy od `time`, więc kadr
 * nigdy nie jest slajdem: przez okna jadą światła mijanych latarni, w powietrzu
 * wisi kurz, a każde ujęcie z puentą ma własny, czytelny beat.
 * Dotyczy wyłącznie `mma-zuli-*` — inne odcinki zostają nietknięte.
 */
/**
 * Sceny wstawione ręcznie w studiu mają id `sc-<timestamp>`, ale należą do tego
 * samego odcinka MMA. Twórca zgłosił, że wyglądają „goło” na tle reszty
 * („użyj też tego tła co tutaj w każdym”). Dlatego scenografię busa, warstwę
 * reżyserii i rekwizyty włączamy po obsadzie, nie tylko po prefiksie id.
 */
function isMmaBusShot(scene: Scene): boolean {
  if (scene.background !== 'room-bus-night' && scene.background !== 'room-bus-morning') return false;
  if (scene.id.startsWith('mma')) return true;
  const cast = [scene.speakerId, ...(scene.extras ?? []).map((ex) => ex.characterId)];
  return cast.some((id) => typeof id === 'string' && id.startsWith('mma-'));
}

function drawMmaZuliBusLife(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  w: number,
  h: number,
  time: number,
  layer: 'behind' | 'front',
  playDuration = 0
) {
  if (!scene.id.startsWith('mma-zuli-') && !isMmaBusShot(scene)) return;
  const id = scene.id;
  const unit = Math.min(w, h) / 720;
  const isVert = h > w;
  const bus = scene.background === 'room-bus-night' || scene.background === 'room-bus-morning';
  const night = scene.background === 'room-bus-night';

  if (layer === 'behind') {
    if (bus) {
      // 1. Latarnie i światła mijanych aut jadą przez szyby. Klipujemy do każdego
      //    okna osobno, żeby światła nie wyłaziły na słupki między szybami.
      const winY = h * 0.18;
      const winH = h * (isVert ? 0.27 : 0.31);
      const count = isVert ? 2 : 4;
      const gap = w * 0.034;
      const winW = (w - gap * (count + 1)) / count;
      ctx.save();
      for (let i = 0; i < count; i++) {
        const x0 = gap + i * (winW + gap);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x0, winY, winW, winH, Math.max(6, unit * 6));
        ctx.clip();
        for (let light = 0; light < 3; light++) {
          const speed = 0.62 + light * 0.26;
          const progress = (time * speed + i * 0.31 + light * 0.37) % 1;
          const x = x0 + winW * (1.15 - progress * 1.32);
          const y = winY + winH * (0.16 + ((i * 0.41 + light * 0.29) % 0.7));
          const len = winW * (0.26 + light * 0.13);
          const streak = ctx.createLinearGradient(x - len, 0, x, 0);
          streak.addColorStop(0, night ? 'rgba(255,206,110,0)' : 'rgba(255,255,255,0)');
          streak.addColorStop(1, night ? 'rgba(255,228,152,0.92)' : 'rgba(255,255,255,0.88)');
          ctx.fillStyle = streak;
          ctx.fillRect(x - len, y, len, Math.max(2.2, h * 0.0072));
        }
        ctx.restore();
      }
      ctx.restore();

      // 2. Kurz w powietrzu: osiem drobinek, każda w innym tempie. Tanie, a
      //    kadr oddycha nawet wtedy, gdy postacie stoją idealnie nieruchomo.
      ctx.save();
      for (let i = 0; i < 8; i++) {
        const drift = (time * (0.035 + (i % 3) * 0.012) + i * 0.121) % 1;
        const x = w * (0.06 + ((i * 0.137 + 0.11) % 0.88)) + Math.sin(time * 0.9 + i) * w * 0.012;
        const y = h * (0.16 + drift * 0.72);
        ctx.fillStyle = night ? `rgba(198, 226, 248, ${0.30 + (i % 3) * 0.10})` : `rgba(255, 255, 255, ${0.34 + (i % 3) * 0.10})`;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.1, (1.6 + (i % 3) * 0.7) * unit), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (id === 'mma-zuli-01-intro') {
      // Przesuwający się pas światła. Wcześniej były tu jeszcze trzy pulsujące
      // kręgi na środku kadru — na 16:9 leżały na przejściu i czytały się jak
      // przypadkowa obwódka (widać to było w podglądzie studia), więc zostały.
      ctx.save();
      const sweep = ((time * 0.22) % 1) * (w * 1.7) - w * 0.35;
      const bar = ctx.createLinearGradient(sweep - w * 0.18, 0, sweep + w * 0.18, 0);
      bar.addColorStop(0, 'rgba(255,255,255,0)');
      bar.addColorStop(0.5, 'rgba(255,255,255,0.11)');
      bar.addColorStop(1, 'rgba(0,216,255,0)');
      ctx.fillStyle = bar;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (id === 'mma-zuli-02-rule') {
      // Zakaz spania na nocnym kursie — tabliczka kołysze się na poręczy.
      const bw = Math.min(w * 0.155, h * 0.29);
      const bh = bw * 0.64;
      ctx.save();
      ctx.translate(w * (isVert ? 0.70 : 0.74), h * 0.125);
      ctx.rotate(Math.sin(time * 2.2) * 0.11);
      ctx.strokeStyle = 'rgba(240,201,60,0.85)';
      ctx.lineWidth = Math.max(1.4, 2.2 * unit);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, h * 0.028); ctx.stroke();
      ctx.fillStyle = 'rgba(11,17,27,0.94)';
      ctx.strokeStyle = '#f3c62a';
      ctx.lineWidth = Math.max(2, 3 * unit);
      ctx.beginPath(); ctx.roundRect(-bw / 2, h * 0.028, bw, bh, 9 * unit); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe27a';
      ctx.font = `900 ${Math.round(bh * 0.6)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Z', 0, h * 0.028 + bh * 0.52);
      ctx.strokeStyle = '#ff5b50';
      ctx.lineWidth = Math.max(2.4, 4.2 * unit);
      ctx.beginPath();
      ctx.moveTo(-bw * 0.33, h * 0.028 + bh * 0.16);
      ctx.lineTo(bw * 0.33, h * 0.028 + bh * 0.86);
      ctx.stroke();
      ctx.restore();
    }

    if (id === 'mma-zuli-04-sleep') {
      // Zzz unoszące się nad śpiącym — dokładnie to, co robi zmęczony człowiek w autobusie.
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < 4; i++) {
        const p = (time * 0.30 + i / 4) % 1;
        const x = w * (isVert ? 0.78 : 0.80) + Math.sin(p * Math.PI * 2 + i) * w * 0.022;
        const y = h * (isVert ? 0.50 : 0.48) - p * h * 0.17;
        ctx.globalAlpha = Math.max(0, Math.sin(p * Math.PI)) * 0.95;
        ctx.fillStyle = '#d9ecff';
        ctx.font = `900 ${Math.round((15 + p * 13) * unit)}px "Space Grotesk", sans-serif`;
        ctx.fillText(i % 2 ? 'z' : 'Z', x, y);
      }
      ctx.restore();
    }

    if (id === 'mma-zuli-12-silence') {
      // Cisza ma być odczuwalna, nie martwa: tyka zegar zawieszony nad przejściem.
      const cx = w * (isVert ? 0.79 : 0.86);
      const cy = h * 0.17;
      const r = Math.min(w, h) * 0.062;
      ctx.save();
      ctx.strokeStyle = 'rgba(233, 245, 255, 0.85)';
      ctx.lineWidth = Math.max(2, 3 * unit);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(9, 16, 26, 0.72)';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(233, 245, 255, 0.85)';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = Math.max(1.8, 2.6 * unit);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - r * 0.62); ctx.stroke();
      const hand = time * 6;
      ctx.strokeStyle = '#ff6b52';
      ctx.lineWidth = Math.max(1.6, 2.2 * unit);
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin(hand) * r * 0.82, cy - Math.cos(hand) * r * 0.82); ctx.stroke();
      ctx.restore();
    }

    if (id === 'mma-zuli-03-monarch') {
      // Notatka: „dodaj to światło ZA ziomkiem, a nie obok niego jak jest teraz”.
      // Promienie kręciły się na środku kadru i świeciły w puste przejście —
      // teraz źródło siedzi dokładnie za królem (slot right).
      const cx = w * (isVert ? 0.70 : 0.69);
      const cy = h * (isVert ? 0.50 : 0.48);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.22);
      for (let ray = 0; ray < 12; ray++) {
        const angle = (ray / 12) * Math.PI * 2;
        const len = Math.min(w, h) * (0.34 + 0.05 * Math.sin(time * 1.6 + ray));
        const grad = ctx.createLinearGradient(0, 0, Math.cos(angle) * len, Math.sin(angle) * len);
        grad.addColorStop(0, 'rgba(255, 226, 122, 0.30)');
        grad.addColorStop(1, 'rgba(255, 226, 122, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(3, 14 * unit);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len); ctx.stroke();
      }
      ctx.restore();

    }

    if (id === 'mma-zuli-04-sleep') {
      // Miękka aureola snu pulsująca nad śpiącym — czyta się nawet w małym podglądzie.
      const haloPulse = 0.5 + 0.5 * Math.sin(time * 1.5);
      const hx = w * (isVert ? 0.74 : 0.76);
      const hy = h * (isVert ? 0.44 : 0.42);
      const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, Math.min(w, h) * (0.16 + haloPulse * 0.05));
      halo.addColorStop(0, `rgba(160, 210, 255, ${0.16 + haloPulse * 0.12})`);
      halo.addColorStop(1, 'rgba(160, 210, 255, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
    }

    if (id === 'mma-zuli-11-knockout') {
      // Iskry nokautu: krótki, mocny błysk dokładnie w momencie, gdy kierowca leci.
      // Moment nokautu liczony z REALNEGO czasu ujęcia (nagranie + przycięcia),
      // a nie z `scene.durationSec`. Wcześniej przy dłuższym nagraniu iskry
      // wybuchały za wcześnie — czyli reżyseria rozjeżdżała się z głosem.
      const p = clamp01((time - 0.62 * Math.max(0.8, playDuration || scene.durationSec)) / 0.45);
      if (p > 0 && p < 1) {
        const fade = 1 - p;
        const cx = w * 0.58;
        const cy = h * 0.45;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 230, 0, ${0.85 * fade})`;
        ctx.lineWidth = Math.max(2, 5 * unit * fade);
        ctx.lineCap = 'round';
        for (let ray = 0; ray < 10; ray++) {
          const angle = (ray / 10) * Math.PI * 2;
          const inner = Math.min(w, h) * (0.05 + p * 0.05);
          const outer = Math.min(w, h) * (0.10 + p * 0.20);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
          ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  if (layer === 'front') {
    if (id === 'mma-zuli-01-intro') {
      // Narrator mówi z offu, więc „życie” w kadrze robi śpiący pasażer:
      // kołysze się z autobusem, a nad głową uciekają klasyczne „Z z z”.
      const hx = w * (isVert ? .72 : .69);
      const hy = h * (isVert ? .79 : .79) - Math.min(w, h) * .34;
      ctx.save();
      for (let z = 0; z < 3; z++) {
        const p = (time * 0.42 + z / 3) % 1;
        ctx.globalAlpha = 0.85 * (1 - p);
        ctx.fillStyle = '#dff2ff';
        ctx.font = `900 ${Math.round((20 + z * 9) * unit)}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(z === 0 ? 'Z' : 'z', hx + Math.sin(time * 1.7 + z) * (w * .03) + p * w * .06, hy - p * h * .24);
      }
      ctx.restore();
    }

    if (id === 'mma-zuli-09-ring') {
      // Smugi ciągnące bohatera w ring — czytelne „wrzucili go w środek".
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 91, 80, 0.55)';
      ctx.lineCap = 'round';
      for (let line = 0; line < 4; line++) {
        const p = (time * 0.85 + line / 4) % 1;
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.8;
        ctx.lineWidth = Math.max(2, 4 * unit);
        const y = h * (0.40 + line * 0.045);
        const from = w * (0.10 + line * 0.03);
        const to = from + w * (0.14 + p * 0.12);
        ctx.beginPath(); ctx.moveTo(from, y); ctx.lineTo(to, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w - from, y); ctx.lineTo(w - to, y); ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function drawMmaDirectionLayer(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  w: number,
  h: number,
  time: number,
  layer: 'behind' | 'front',
  playDuration = 0
) {
  if (!scene.id.startsWith('mma') && !isMmaBusShot(scene)) return;
  const id = scene.id;
  const isVert = h > w;
  const floorY = h * (isVert ? 0.765 : 0.81);
  const unit = Math.min(w, h) / 720;

  const crowdFigure = (x: number, y: number, size: number, color: string, kneeling = false) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#17202c';
    ctx.lineWidth = Math.max(1.5, 2.2 * unit);
    const headY = kneeling ? y - size * 0.66 : y - size * 1.2;
    ctx.beginPath();
    ctx.arc(x, headY, size * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    if (kneeling) {
      ctx.roundRect(x - size * 0.38, y - size * 0.56, size * 0.76, size * 0.32, size * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#17202c';
      ctx.lineWidth = Math.max(2, 3 * unit);
      ctx.beginPath();
      ctx.moveTo(x - size * 0.22, y - size * 0.26);
      ctx.lineTo(x - size * 0.43, y);
      ctx.moveTo(x + size * 0.22, y - size * 0.26);
      ctx.lineTo(x + size * 0.43, y);
      ctx.stroke();
    } else {
      ctx.roundRect(x - size * 0.3, y - size, size * 0.6, size * 0.8, size * 0.17);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  if (layer === 'behind') {
    ctx.save();
    drawMmaShotSetDressing(ctx, scene, w, h, time);
    drawMmaZuliBusLife(ctx, scene, w, h, time, 'behind', playDuration);

    if (id === 'mma-zuli-06-circle') {
      // Notatka: „usuń te postacie w tle — w innych scenach ich nie ma, a na
      // dodatek latają”. Warstwa busa nie rysuje tu już dryfujących sylwetek;
      // cały krąg (5 różnych meneli) stoi w obsadzie sceny. Zostaje pierścień
      // na podłodze, żeby kompozycja nadal czytała się jako okrąg.
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 191, 32, 0.34)';
      ctx.lineWidth = Math.max(1.6, 2.4 * unit);
      ctx.beginPath();
      ctx.ellipse(w * .5, floorY - h * .008, w * (isVert ? .26 : .23), h * .048, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (id === 'mma04-impreza') {
      // Small warm sway lines make the return from the party read as tipsy and unsteady — no text, no purple marker dot.
      ctx.save();
      ctx.strokeStyle = 'rgba(241, 190, 83, 0.72)';
      ctx.lineWidth = Math.max(2.2, 3.4 * unit);
      ctx.lineCap = 'round';
      const cx = w * 0.5;
      const cy = h * 0.285;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(cx + side * w * 0.105, cy + h * 0.045);
        ctx.quadraticCurveTo(cx + side * w * 0.132, cy + h * 0.01, cx + side * w * 0.104, cy - h * 0.022);
        ctx.stroke();
      });
      ctx.restore();
    }

    if (id === 'mma05-odpływa') {
      // The hero's face is pressed toward the night window: fogged glass, sleepy breath and a restrained Z trail.
      const gx = w * (isVert ? 0.67 : 0.69);
      const gy = h * (isVert ? 0.37 : 0.39);
      ctx.fillStyle = 'rgba(198, 222, 237, 0.24)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, w * 0.085, h * 0.042, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 239, 247, 0.56)';
      ctx.lineWidth = Math.max(1.5, 2.4 * unit);
      ctx.beginPath();
      ctx.arc(gx, gy, w * 0.055, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.fillStyle = 'rgba(199, 225, 243, 0.86)';
      ctx.font = `900 ${Math.round(22 * unit)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('Z', gx + w * 0.08, gy - h * 0.08);
      ctx.font = `900 ${Math.round(16 * unit)}px "Space Grotesk", sans-serif`;
      ctx.fillText('z', gx + w * 0.12, gy - h * 0.125);
    }

    if (['mma08-ring', 'mma09-bójka', 'mma10-kasowniki'].includes(id)) {
      // A complete circle of distant onlookers makes the bus aisle read as a Fight Club, not just two people standing apart.
      const crowd = isVert
        ? [[.11,.66,.11],[.24,.63,.1],[.77,.63,.1],[.9,.66,.11],[.5,.60,.085]]
        : [[.12,.70,.105],[.24,.66,.09],[.76,.66,.09],[.88,.70,.105],[.5,.625,.078]];
      crowd.forEach(([x, y, size], index) => crowdFigure(w * x, h * y, Math.min(w, h) * size, index % 2 ? '#38475a' : '#4d3f56'));
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 191, 32, 0.58)';
      ctx.lineWidth = Math.max(1.5, 2.2 * unit);
      ctx.setLineDash([7 * unit, 8 * unit]);
      ctx.beginPath();
      ctx.ellipse(w * .5, floorY - h * .012, w * (isVert ? .27 : .22), h * .038, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (id === 'mma12-do-pętli') {
      // Two real sleeve-and-fist silhouettes enter from the aisle edge, then the pull-lines carry the hero toward the centre.
      // They sit behind Ziomek so the action reads as a grab, not as a sticker pasted over a face.
      const pull = Math.max(0, Math.min(1, time / 0.9));
      const targetX = w * (0.69 - pull * 0.19);
      const targetY = h * 0.59;
      [[0.82, '#5b2134'], [0.20, '#38475a']].forEach(([start, color], i) => {
        const sx = w * Number(start);
        const elbowX = sx + (targetX - sx) * (0.45 + pull * 0.16);
        const elbowY = h * (0.55 + i * 0.025);
        ctx.strokeStyle = '#151c27'; ctx.lineWidth = Math.max(11, 16 * unit); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx, h * (.57 + i*.018)); ctx.quadraticCurveTo(elbowX, elbowY, targetX, targetY + i * h*.020); ctx.stroke();
        ctx.strokeStyle = String(color); ctx.lineWidth = Math.max(7, 11 * unit);
        ctx.beginPath(); ctx.moveTo(sx, h * (.57 + i*.018)); ctx.quadraticCurveTo(elbowX, elbowY, targetX, targetY + i * h*.020); ctx.stroke();
        ctx.fillStyle = '#f1d7bd'; ctx.strokeStyle = '#151c27'; ctx.lineWidth = Math.max(1.5, 2.2 * unit);
        ctx.beginPath(); ctx.arc(targetX, targetY + i * h*.020, Math.max(5, 8 * unit), 0, Math.PI*2); ctx.fill(); ctx.stroke();
      });
      ctx.strokeStyle = 'rgba(255, 91, 80, 0.72)';
      ctx.lineWidth = Math.max(3, 5 * unit);
      ctx.lineCap = 'round';
      [0, 1].forEach((i) => {
        ctx.beginPath();
        ctx.moveTo(w * (0.76 + i * .035), h * (0.55 + i * .025));
        ctx.quadraticCurveTo(w * .62, h * .58, w * .52, h * .67);
        ctx.stroke();
      });
    }

    if (id === 'mma17-bilet-po-kontroli') {
      // The driver is unmistakably horizontal on the actual aisle floor: uniform torso, cap, face and a dropped arm
      // turn the aftermath into a readable character beat instead of a dark shape near the subtitle.
      const x = w * (isVert ? .67 : .68);
      const y = floorY - h * .012;
      const headR = Math.min(w, h) * .034;
      ctx.fillStyle = 'rgba(8,16,27,.26)';
      ctx.beginPath(); ctx.ellipse(x, y + h*.026, w*.17, h*.022, 0, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#314866'; ctx.strokeStyle = '#111923'; ctx.lineWidth = Math.max(2, 3 * unit);
      ctx.beginPath(); ctx.roundRect(x - w * .15, y - h * .075, w * .205, h * .09, h * .022); ctx.fill(); ctx.stroke();
      // The bent jacket seam and yellow transit lanyard keep the prone figure legible at phone size.
      ctx.strokeStyle = 'rgba(11,22,34,.72)'; ctx.lineWidth = Math.max(1.5, 2.2 * unit);
      ctx.beginPath(); ctx.moveTo(x-w*.075,y-h*.070);ctx.lineTo(x-w*.045,y+h*.005);ctx.moveTo(x-w*.035,y-h*.070);ctx.lineTo(x-w*.006,y+h*.005);ctx.stroke();
      ctx.strokeStyle = '#e7b91b'; ctx.lineWidth = Math.max(1.5, 2.4 * unit);
      ctx.beginPath(); ctx.moveTo(x-w*.058,y-h*.065);ctx.lineTo(x-w*.045,y-h*.022);ctx.stroke();
      // A slack arm is physically down on the floor, not posed as another standing extra.
      ctx.strokeStyle = '#18283a'; ctx.lineWidth = Math.max(6, 8 * unit);ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(x-w*.10,y-h*.030);ctx.lineTo(x-w*.18,y+h*.008);ctx.stroke();
      ctx.fillStyle='#f1d7bd';ctx.strokeStyle='#111923';ctx.lineWidth=Math.max(1.5,2.3*unit);
      ctx.beginPath();ctx.arc(x-w*.185,y+h*.010,headR*.38,0,Math.PI*2);ctx.fill();ctx.stroke();
      // Face and bus-driver cap rise just enough above the aisle to read, while still lying under the hero's eyeline.
      ctx.fillStyle = '#f1d7bd'; ctx.strokeStyle = '#111923';ctx.lineWidth=Math.max(2,3*unit);
      ctx.beginPath();ctx.arc(x+w*.082,y-h*.062,headR,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle='#202c40';ctx.beginPath();ctx.roundRect(x+w*.044,y-h*.108,w*.078,h*.027,5*unit);ctx.fill();ctx.stroke();
      ctx.fillStyle='#e7b91b';ctx.fillRect(x+w*.070,y-h*.100,w*.028,h*.006);
      ctx.strokeStyle='#26313c';ctx.lineWidth=Math.max(1.4,2*unit);ctx.beginPath();ctx.moveTo(x+w*.066,y-h*.056);ctx.lineTo(x+w*.075,y-h*.051);ctx.moveTo(x+w*.091,y-h*.051);ctx.lineTo(x+w*.100,y-h*.056);ctx.stroke();
    }

    if (['mma18-cisza', 'mma19-koronacja', 'mma20-król'].includes(id)) {
      // A small kneeling court keeps the coronation legible even in a tight bus shot.
      const kneel = isVert ? [[.16,.745,.09],[.32,.755,.075],[.68,.755,.075],[.84,.745,.09]] : [[.16,.79,.08],[.31,.8,.067],[.69,.8,.067],[.84,.79,.08]];
      kneel.forEach(([x, y, size], index) => crowdFigure(w * x, h * y, Math.min(w, h) * size, index % 2 ? '#4e3e5c' : '#36495a', true));
    }
    ctx.restore();
    return;
  }

  if (id === 'mma05-odpływa') {
    // Foreground seat cushion hides the lower body so the sleeping hero is clearly seated against the window, never standing in the aisle.
    const sx = isVert ? w * 0.69 : w * 0.615;
    const sy = h * (isVert ? 0.67 : 0.66);
    const sw = w * (isVert ? 0.25 : 0.16);
    const sh = h * 0.12;
    ctx.save();
    ctx.fillStyle = '#101a29';
    ctx.strokeStyle = '#080d16';
    ctx.lineWidth = Math.max(2.5, 3.2 * unit);
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, [10 * unit, 10 * unit, 3 * unit, 3 * unit]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#21486f';
    ctx.beginPath();
    ctx.roundRect(sx + sw * 0.1, sy + sh * 0.16, sw * 0.8, sh * 0.66, [7 * unit, 7 * unit, 2 * unit, 2 * unit]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(168, 220, 248, 0.24)';
    ctx.lineWidth = Math.max(1.5, 1.8 * unit);
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.18, sy + sh * 0.34);
    ctx.lineTo(sx + sw * 0.82, sy + sh * 0.34);
    ctx.stroke();
    ctx.restore();
  }

  if (layer === 'front') drawMmaZuliBusLife(ctx, scene, w, h, time, 'front', playDuration);
  if (layer === 'front' && ['mma22-rollo', 'mma23-szacunek'].includes(id)) {
    // Two foreground rollos establish an entourage plane; their deliberate outer framing keeps the characters' hand-held food readable.
    ctx.save();
    drawProp(ctx, { id: 'kebab', x: isVert ? 0.075 : 0.10, y: isVert ? 0.79 : 0.80, scale: isVert ? 0.32 : 0.35, rotation: -13, stickerOutline: false, anchor: 'free' }, w, h, time, false);
    drawProp(ctx, { id: 'kebab', x: isVert ? 0.925 : 0.90, y: isVert ? 0.78 : 0.79, scale: isVert ? 0.30 : 0.33, rotation: 12, stickerOutline: false, anchor: 'free' }, w, h, time, false);
    ctx.restore();
  }
}

// ============================================================
// OVERLAYS & SUBTITLES
// ============================================================
function drawOverlay(ctx: CanvasRenderingContext2D, overlay: Scene['overlay'], w: number, h: number, time: number) {
  if (overlay === 'none') return;
  ctx.save();

  if (overlay === 'speed-lines') {
    ctx.translate(w / 2, h / 2);
    const seed = Math.floor(time * 9);
    const count = 34;
    const outer = Math.hypot(w, h) * 0.65;
    // Lżejsze kreski: przy 0,38 i promieniu wewnętrznym 0,37·min wyglądały jak
    // rysy na obiektywie przecinające twarz bohatera.
    ctx.strokeStyle = 'rgba(14,16,20,0.29)';
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ((seed * 17 + i * 31) % 10) * 0.015;
      const inner = Math.min(w, h) * (0.47 + ((i * 13 + seed) % 7) * 0.03);
      ctx.lineWidth = 2.5 + ((i + seed) % 4) * 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.stroke();
    }
  } else if (overlay === 'vignette') {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.hypot(w, h) * 0.56);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.52)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (overlay === 'flashback') {
    ctx.fillStyle = 'rgba(210, 200, 175, 0.24)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.min(w, h) * 0.03;
    ctx.strokeRect(0, 0, w, h);
  } else if (overlay === 'red-alert') {
    // Eye-friendly soft crimson edge vignette (NEVER harsh full-screen strobing red!)
    const a = 0.16 + 0.09 * (0.5 + 0.5 * Math.sin(time * 3.0));
    const rg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.hypot(w, h) * 0.56);
    rg.addColorStop(0, 'rgba(180, 20, 20, 0)');
    rg.addColorStop(1, `rgba(195, 28, 28, ${a.toFixed(3)})`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  } else if (overlay === 'spotlight') {
    // Reflektor ma WYRÓŻNIĆ postać, a nie zgasić scenę. Poprzednie 78% czerni
    // na krawędzi robiło z kadru niemal czarny prostokąt — w podglądzie na
    // telefonie (mały ekran, przygaszony brightness) nie było widać tła.
    // 42% nadal daje wyraźny punkt centralny.
    const g = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.16, w / 2, h * 0.45, Math.min(w, h) * 0.58);
    g.addColorStop(0, 'rgba(255,255,220,0.10)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (overlay === 'fight-dust') {
    // Muted, animated cartoon dust gives the bus scuffle impact without a harsh flash or extra story text.
    const baseY = h * 0.69;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7.2);
    for (let i = 0; i < 13; i++) {
      const phase = time * (0.78 + (i % 3) * 0.17) + i * 1.93;
      const wobbleX = Math.sin(phase) * w * (0.018 + (i % 4) * 0.004);
      const rise = (0.5 + 0.5 * Math.sin(phase * 1.6)) * h * (0.015 + (i % 3) * 0.008);
      const x = w * (0.34 + (i * 0.071) % 0.35) + wobbleX;
      const y = baseY - rise + (i % 2) * h * 0.026;
      const r = Math.min(w, h) * (0.017 + (i % 4) * 0.006) * (0.82 + pulse * 0.28);
      ctx.fillStyle = `rgba(181, 196, 185, ${(0.10 + (i % 4) * 0.025).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
      const a = time * 2.8 + i * (Math.PI * 2 / 7);
      const x = w * 0.5 + Math.cos(a) * w * (0.10 + (i % 2) * 0.045);
      const y = h * 0.54 + Math.sin(a * 1.7) * h * 0.09;
      const r = Math.min(w, h) * (0.007 + (i % 3) * 0.002);
      ctx.fillStyle = i % 2 ? 'rgba(255, 226, 99, 0.72)' : 'rgba(247, 113, 71, 0.67)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawSubtitlesCached(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  speaker: CharacterConfig | undefined,
  style: SubtitleStyle,
  w: number,
  h: number,
  aspect: AspectRatio,
  sceneTime: number,
  speakDuration: number,
  useCache: boolean
) {
  const text = scene.text.trim();
  if (!text || style === 'none') return;
  if (!speaker && scene.bannerText && text.length < 34) return;
  // Napis ma własne okno obecności — może wejść po starcie i zniknąć przed końcem.
  if (!isCastPresent(scene.textEnterAt, scene.textExitAt, sceneTime, speakDuration)) return;
  if (!useCache) {
    drawSubtitles(ctx, scene, speaker, style, w, h, aspect, sceneTime, speakDuration);
    return;
  }

  const isVert = aspect === '9:16';
  const progress = Math.max(0, Math.min(0.999, sceneTime / Math.max(0.25, speakDuration)));
  let stepKey = '0';
  let bandY = 0;
  let bandH = h;

  if (style === 'shorts-pop') {
    const words = text.split(/\s+/).filter(Boolean);
    let totalWgt = 0;
    const weights = new Array<number>(words.length);
    for (let i = 0; i < words.length; i++) {
      const wd = words[i];
      const base = Math.max(2.2, wd.length);
      const punct = /[.!?…]$/.test(wd) ? 3.5 : /[,;:–—]$/.test(wd) ? 1.8 : 0;
      const wg = base + punct;
      weights[i] = wg;
      totalWgt += wg;
    }
    let activeWordIdx = words.length - 1;
    let wAcc = 0;
    for (let i = 0; i < words.length; i++) {
      wAcc += weights[i] / totalWgt;
      if (progress < wAcc) {
        activeWordIdx = i;
        break;
      }
    }
    stepKey = `w${activeWordIdx}`;
    bandY = Math.floor(h * 0.48);
    bandH = h - bandY;
  } else if (style === 'bubble' && speaker) {
    const allWords = text.split(/\s+/).filter(Boolean);
    const maxBubbleWords = isVert ? 12 : 16;
    const pages = allWords.length > maxBubbleWords ? Math.ceil(allWords.length / maxBubbleWords) : 1;
    const pageIdx = pages > 1 ? Math.floor(progress * pages) : 0;
    stepKey = `b${pageIdx}:${scene.speakerSlot}:${scene.bannerText ? 1 : 0}`;
    bandY = 0;
    bandH = Math.ceil(h * 0.62);
  } else {
    const fontSize = Math.round(isVert ? w * 0.044 : h * 0.040);
    const wrapKey = `${w}x${h}:${aspect}:${fontSize}:${text}`;
    if (subWrapKey !== wrapKey) {
      ctx.save();
      ctx.font = `800 ${fontSize}px "Shantell Sans", "Fredoka", sans-serif`;
      const allLines = wrapLines(ctx, text, w * (isVert ? 0.9 : 0.86));
      ctx.restore();
      const pages: string[][] = [];
      for (let i = 0; i < allLines.length; i += 2) {
        pages.push(allLines.slice(i, i + 2));
      }
      subWrapKey = wrapKey;
      subWrapPages = pages;
      subWrapWeights = pages.map((p) => Math.max(8, p.join(' ').length));
    }
    let pageIdx = 0;
    if (subWrapPages.length > 1) {
      const totalWeight = subWrapWeights.reduce((a, b) => a + b, 0);
      let acc = 0;
      pageIdx = subWrapPages.length - 1;
      for (let i = 0; i < subWrapWeights.length; i++) {
        acc += subWrapWeights[i] / totalWeight;
        if (progress < acc) {
          pageIdx = i;
          break;
        }
      }
    }
    const bgTag = scene.background === 'solid-yellow' ? 'y' : 'n';
    stepKey = `c${pageIdx}:${speaker?.name ?? ''}:${speaker?.tagColor ?? ''}:${scene.speakerId}:${bgTag}`;
    bandY = Math.floor(h * 0.6);
    bandH = h - bandY;
  }

  const key = `${w}x${h}:${aspect}:${style}:${text}:${stepKey}`;
  if (subCacheKey !== key || !subCacheCanvas || subCacheCanvas.width !== w || subCacheCanvas.height !== bandH) {
    if (!subCacheCanvas || subCacheCanvas.width !== w || subCacheCanvas.height !== bandH) {
      releaseCanvas(subCacheCanvas);
      subCacheCanvas = makeOffscreen(w, bandH);
    }
    const octx = subCacheCanvas?.getContext('2d');
    if (subCacheCanvas && octx) {
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, w, bandH);
      octx.save();
      octx.translate(0, -bandY);
      drawSubtitles(octx, scene, speaker, style, w, h, aspect, sceneTime, speakDuration);
      octx.restore();
      subCacheKey = key;
      subCacheY = bandY;
    } else {
      drawSubtitles(ctx, scene, speaker, style, w, h, aspect, sceneTime, speakDuration);
      return;
    }
  }
  ctx.drawImage(subCacheCanvas, 0, subCacheY);
}

function drawSubtitles(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  speaker: CharacterConfig | undefined,
  style: SubtitleStyle,
  w: number,
  h: number,
  aspect: AspectRatio,
  sceneTime: number,
  speakDuration: number
) {
  const text = scene.text.trim();
  if (!text || style === 'none') return;
  // Don't duplicate short narrator intertitle cards (e.g. "5 MINUT PÓŹNIEJ..." shown huge in center!)
  if (!speaker && scene.bannerText && text.length < 34) return;
  if (!isCastPresent(scene.textEnterAt, scene.textExitAt, sceneTime, speakDuration)) return;
  const isVert = aspect === '9:16';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (style === 'shorts-pop') {
    // Dynamic TikTok/Shorts word-chunk highlight weighted by word length & punctuation (matches real Polish rhythm!)
    const words = text.split(/\s+/).filter(Boolean);
    const weights = words.map((wd) => {
      const base = Math.max(2.2, wd.length);
      const punct = /[.!?…]$/.test(wd) ? 3.5 : /[,;:–—]$/.test(wd) ? 1.8 : 0;
      return base + punct;
    });
    const totalWgt = weights.reduce((a, b) => a + b, 0);
    const progress = Math.max(0, Math.min(0.999, sceneTime / Math.max(0.25, speakDuration)));
    let activeWordIdx = words.length - 1;
    let wAcc = 0;
    for (let i = 0; i < words.length; i++) {
      wAcc += weights[i] / totalWgt;
      if (progress < wAcc) {
        activeWordIdx = i;
        break;
      }
    }
    const chunkSize = isVert ? 3 : 5;
    const chunkStart = Math.floor(activeWordIdx / chunkSize) * chunkSize;
    const chunkWords = words.slice(chunkStart, chunkStart + chunkSize);

    const fontSize = Math.round(isVert ? w * 0.076 : h * 0.072);
    ctx.font = `800 ${fontSize}px "Shantell Sans", "Fredoka", sans-serif`;
    ctx.textBaseline = 'middle';

    const maxW = w * 0.88;
    const lines = wrapLines(ctx, chunkWords.join(' '), maxW);
    const lineH = fontSize * 1.22;
    const bottomSafe = isVert ? h * 0.1 : h * 0.06;
    const startY = h - bottomSafe - lines.length * lineH + lineH / 2;

    let wordCursor = chunkStart;
    lines.forEach((line, li) => {
      const lw = line.split(' ');
      const spaceW = ctx.measureText(' ').width;
      const totalW = lw.reduce((a, wd) => a + ctx.measureText(wd).width, 0) + spaceW * Math.max(0, lw.length - 1);
      let cx = (w - totalW) / 2;
      const cy = startY + li * lineH;

      lw.forEach((wd) => {
        const ww = ctx.measureText(wd).width;
        const isActive = wordCursor === activeWordIdx;
        ctx.save();
        ctx.translate(cx + ww / 2, cy - (isActive ? 5 : 0));
        if (isActive) ctx.scale(1.11, 1.11);
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = Math.max(10, fontSize * 0.24);
        ctx.strokeText(wd, 0, 0);
        ctx.fillStyle = isActive ? '#ffe600' : '#ffffff';
        ctx.fillText(wd, 0, 0);
        ctx.restore();
        cx += ww + spaceW;
        wordCursor++;
      });
    });
  } else if (style === 'bubble' && speaker) {
    // Clean hand-drawn comic speech bubble above the speaker (auto-paginated if long!)
    const allWords = text.split(/\s+/).filter(Boolean);
    const maxBubbleWords = isVert ? 12 : 16;
    let displayBubbleText = text;
    if (allWords.length > maxBubbleWords) {
      const pages = Math.ceil(allWords.length / maxBubbleWords);
      const progress = Math.max(0, Math.min(0.999, sceneTime / Math.max(0.25, speakDuration)));
      const pageIdx = Math.floor(progress * pages);
      const perPage = Math.ceil(allWords.length / pages);
      displayBubbleText = allWords.slice(pageIdx * perPage, (pageIdx + 1) * perPage).join(' ');
    }

    const baseFs = Math.round(Math.min(w, h) * (isVert ? 0.038 : 0.032));
    const fontSize = displayBubbleText.length > 75 ? Math.round(baseFs * 0.86) : baseFs;
    ctx.font = `700 ${fontSize}px "Shantell Sans", "Space Grotesk", sans-serif`;
    const maxW = w * (isVert ? 0.8 : 0.62);
    const lines = wrapLines(ctx, displayBubbleText, maxW);
    const lineH = fontSize * 1.24;
    const padX = fontSize * 0.72;
    const padY = fontSize * 0.48;
    const boxW = Math.min(w * 0.9, Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2);
    const boxH = lines.length * lineH + padY * 2;
    const slotT = resolveSlotTransform(scene.speakerSlot, w, h, aspect);
    const bx = Math.max(w * 0.05, Math.min(w - boxW - w * 0.05, slotT.x - boxW / 2));
    const by = scene.bannerText ? h * (isVert ? 0.11 : 0.145) : h * 0.055;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0e1014';
    ctx.lineWidth = Math.max(5, Math.min(w, h) * 0.008);
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 22);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle toward speaker
    const tipX = Math.max(bx + 26, Math.min(bx + boxW - 26, slotT.x));
    ctx.beginPath();
    ctx.moveTo(tipX - 14, by + boxH - 2);
    ctx.lineTo(tipX, by + boxH + 20);
    ctx.lineTo(tipX + 14, by + boxH - 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tipX - 14, by + boxH);
    ctx.lineTo(tipX, by + boxH + 20);
    ctx.lineTo(tipX + 14, by + boxH);
    ctx.stroke();

    ctx.fillStyle = '#0e1014';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      ctx.fillText(line, bx + boxW / 2, by + padY + lineH * (i + 0.5), boxW - padX * 1.2);
    });
  } else {
    // Classic bold YouTube pasta subtitle — sleeker & lower so tables, counters & faces shine!
    const rs = Math.min(w, h) / 720;
    const fontSize = Math.round(isVert ? w * 0.044 : h * 0.040);
    ctx.font = `800 ${fontSize}px "Shantell Sans", "Fredoka", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxW = w * (isVert ? 0.9 : 0.86);

    const allLines = wrapLines(ctx, text, maxW);
    const maxLinesPerPage = isVert ? 2 : 2;
    let lines = allLines;
    if (allLines.length > maxLinesPerPage) {
      // Split evenly into crisp short caption pages synced to voice progress (by character weight!)
      const pages: string[][] = [];
      for (let i = 0; i < allLines.length; i += maxLinesPerPage) {
        pages.push(allLines.slice(i, i + maxLinesPerPage));
      }
      // Waga strony = długość słów + oddech na interpunkcji. Wcześniej liczyła się
      // tylko liczba znaków, więc strona kończąca się przecinkiem mijała wolniej
      // niż mówił lektor, a strona z kropką uciekała — klasyczne „napisy nie nadążają”.
      const weights = pages.map((page) =>
        Math.max(
          8,
          page
            .join(' ')
            .split(/\s+/)
            .filter(Boolean)
            .reduce((sum, word) => {
              const punct = /[.!?…]$/.test(word) ? 3.5 : /[,;:–—]$/.test(word) ? 1.8 : 0;
              return sum + Math.max(2.2, word.length) + punct;
            }, 0)
        )
      );
      const totalWeight = weights.reduce((a, b) => a + b, 0);
      const progress = Math.max(0, Math.min(0.999, sceneTime / Math.max(0.25, speakDuration)));
      let acc = 0;
      let pageIdx = pages.length - 1;
      for (let i = 0; i < weights.length; i++) {
        acc += weights[i] / totalWeight;
        if (progress < acc) {
          pageIdx = i;
          break;
        }
      }
      lines = pages[pageIdx];
    }

    const lineH = fontSize * 1.18;
    const totalH = lines.length * lineH;
    const bottomMargin = isVert ? h * 0.062 : h * 0.026;
    const startY = h - bottomMargin - totalH + lineH / 2;

    // Clean soft dark gradient scrim along bottom edge so 1- & 2-line captions pop sharply over tables & wood!
    const scrimTop = startY - lineH * 1.4;
    const scrim = ctx.createLinearGradient(0, scrimTop, 0, h);
    scrim.addColorStop(0, 'rgba(10,12,16,0)');
    scrim.addColorStop(0.45, 'rgba(10,12,16,0.42)');
    scrim.addColorStop(1, 'rgba(10,12,16,0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, scrimTop, w, h - scrimTop);

    if (speaker) {
      ctx.font = `700 ${Math.round(fontSize * 0.41)}px "Space Grotesk", sans-serif`;
      const tag = speaker.name.toUpperCase();
      const tw = Math.min(w * 0.62, ctx.measureText(tag).width + 18 * rs);
      const th = fontSize * 0.56;
      const ty = startY - lineH * 0.52 - th;
      const isYellowOnYellow =
        scene.background === 'solid-yellow' && speaker.tagColor.toLowerCase() === '#ffe600';
      ctx.fillStyle = isYellowOnYellow ? '#12151c' : speaker.tagColor;
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = Math.max(3, 3.5 * rs);
      ctx.beginPath();
      ctx.roundRect(w / 2 - tw / 2, ty, tw, th, 7 * rs);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isYellowOnYellow ? '#ffe600' : '#0e1014';
      ctx.fillText(tag, w / 2, ty + th / 2 + 0.5 * rs, tw - 12 * rs);
    }

    ctx.font = `800 ${fontSize}px "Shantell Sans", "Fredoka", sans-serif`;
    lines.forEach((line, i) => {
      const y = startY + i * lineH;
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = Math.max(6.5, fontSize * 0.24);
      ctx.strokeText(line, w / 2, y, maxW);
      ctx.fillStyle = scene.speakerId === 'narrator' ? '#ffe600' : '#ffffff';
      ctx.fillText(line, w / 2, y, maxW);
    });
  }

  ctx.restore();
}

// ============================================================
// 2.5D FOREGROUND LAYER (drawn IN FRONT of characters for true spatial depth!)
// ============================================================
function isCloseupScene(scene: Scene): boolean {
  return scene.speakerSlot.startsWith('closeup-') || scene.extras.some((e) => e.slot.startsWith('closeup-'));
}

/** Cozy wooden & wrought-iron park bench under the Żabka streetlamp (split back/front so characters truly SIT together!) */
function hasNightBench(scene: Scene): boolean {
  return !isCloseupScene(scene) && scene.background === 'room-night-bench';
}

function getBenchMetrics(aspect: AspectRatio, w: number, h: number) {
  const isVert = aspect === '9:16';
  const bx = isVert ? w * 0.06 : w * 0.235;
  const bw = isVert ? w * 0.88 : w * 0.53;
  const seatY = isVert ? h * 0.645 : h * 0.68;
  const seatH = isVert ? h * 0.028 : h * 0.04;
  const feetY = isVert ? h * 0.765 : h * 0.822;
  const backTopY = isVert ? h * 0.525 : h * 0.51;
  return { isVert, bx, bw, seatY, seatH, feetY, backTopY };
}

function drawNightBenchBack(ctx: CanvasRenderingContext2D, aspect: AspectRatio, w: number, h: number) {
  const { bx, bw, seatY, feetY, backTopY } = getBenchMetrics(aspect, w, h);
  const stroke = '#0a0d14';
  const sw = Math.max(3, Math.min(w, h) * 0.0065);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft elliptical dark shadow cast onto the concrete sidewalk beneath the bench!
  const sg = ctx.createRadialGradient(bx + bw * 0.5, feetY, bw * 0.06, bx + bw * 0.5, feetY, bw * 0.56);
  sg.addColorStop(0, 'rgba(4, 7, 14, 0.62)');
  sg.addColorStop(0.7, 'rgba(4, 7, 14, 0.25)');
  sg.addColorStop(1, 'rgba(4, 7, 14, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(bx + bw * 0.5, feetY + 3, bw * 0.54, Math.max(12, h * 0.026), 0, 0, Math.PI * 2);
  ctx.fill();

  // Rear dark wrought-iron support uprights & rear feet
  ctx.strokeStyle = '#18202c';
  ctx.lineWidth = Math.max(7, sw * 1.65);
  [0.14, 0.5, 0.86].forEach((r) => {
    const ux = bx + bw * r;
    ctx.beginPath();
    ctx.moveTo(ux, backTopY);
    ctx.lineTo(ux, seatY + 10);
    if (r !== 0.5) ctx.lineTo(ux + (r < 0.5 ? 6 : -6), feetY - h * 0.014);
    ctx.stroke();
  });

  // 3 warm weathered-oak horizontal backrest slats (behind seated characters!)
  const slatCount = 3;
  const span = seatY - backTopY - h * 0.022;
  const slatH = span * 0.26;
  for (let i = 0; i < slatCount; i++) {
    const sy = backTopY + i * (span / slatCount);
    const wg = ctx.createLinearGradient(0, sy, 0, sy + slatH);
    wg.addColorStop(0, '#9c6238');
    wg.addColorStop(1, '#6f4120');
    ctx.fillStyle = wg;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw * 0.72;
    ctx.beginPath();
    ctx.roundRect(bx + 6, sy, bw - 12, slatH, 6);
    ctx.fill();
    ctx.stroke();
    // Subtle dark bolt heads
    ctx.fillStyle = '#1e293b';
    [0.14, 0.5, 0.86].forEach((r) => {
      ctx.beginPath();
      ctx.arc(bx + bw * r, sy + slatH * 0.5, Math.max(2.5, sw * 0.35), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Upper wooden seat rear plank receding slightly beneath their bottoms
  ctx.fillStyle = '#7c4b27';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = sw * 0.72;
  ctx.beginPath();
  ctx.roundRect(bx + 2, seatY - h * 0.014, bw - 4, h * 0.028, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawNightBenchFront(
  ctx: CanvasRenderingContext2D,
  aspect: AspectRatio,
  w: number,
  h: number,
  sitters: Array<{ x: number; scale: number; char: CharacterConfig; flipX: boolean }>
) {
  const { bx, bw, seatY, seatH, feetY } = getBenchMetrics(aspect, w, h);
  const stroke = '#0a0d14';
  const sw = Math.max(3, Math.min(w, h) * 0.0065);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Solid front wooden seat plank catching warm yellow lamp sheen on top!
  const sg = ctx.createLinearGradient(0, seatY, 0, seatY + seatH);
  sg.addColorStop(0, '#b57644');
  sg.addColorStop(0.55, '#8c542b');
  sg.addColorStop(1, '#5d3417');
  ctx.fillStyle = sg;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = sw * 0.82;
  ctx.beginPath();
  ctx.roundRect(bx - 4, seatY, bw + 8, seatH, 7);
  ctx.fill();
  ctx.stroke();
  // Warm streetlamp specular edge line
  ctx.strokeStyle = 'rgba(255, 232, 165, 0.36)';
  ctx.lineWidth = Math.max(2, sw * 0.3);
  ctx.beginPath();
  ctx.moveTo(bx + 8, seatY + 4);
  ctx.lineTo(bx + bw - 8, seatY + 4);
  ctx.stroke();

  // Sturdy dark cast-iron front legs + subtle horizontal under-brace
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(10, sw * 2.1);
  [0.11, 0.89].forEach((r) => {
    const lx = bx + bw * r;
    ctx.beginPath();
    ctx.moveTo(lx, seatY + seatH * 0.4);
    ctx.quadraticCurveTo(lx + (r < 0.5 ? -8 : 8), (seatY + feetY) * 0.55, lx + (r < 0.5 ? -10 : 10), feetY);
    ctx.stroke();
  });
  ctx.strokeStyle = '#242e3d';
  ctx.lineWidth = Math.max(6, sw * 1.25);
  [0.11, 0.89].forEach((r) => {
    const lx = bx + bw * r;
    ctx.beginPath();
    ctx.moveTo(lx, seatY + seatH * 0.4);
    ctx.quadraticCurveTo(lx + (r < 0.5 ? -8 : 8), (seatY + feetY) * 0.55, lx + (r < 0.5 ? -10 : 10), feetY);
    ctx.stroke();
  });

  // Scrolled outer wrought-iron side armrests framing both ends of the bench!
  const armTopY = seatY - h * 0.088;
  [-1, 1].forEach((side) => {
    const ax = side < 0 ? bx + bw * 0.055 : bx + bw * 0.945;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(9, sw * 1.85);
    ctx.beginPath();
    ctx.moveTo(ax, seatY + seatH * 0.35);
    ctx.lineTo(ax, armTopY + 12);
    ctx.quadraticCurveTo(ax, armTopY, ax - side * bw * 0.04, armTopY);
    ctx.stroke();
    ctx.strokeStyle = '#242e3d';
    ctx.lineWidth = Math.max(4.5, sw * 0.95);
    ctx.stroke();
  });

  // Cute seated cartoon legs/feet hanging casually over the front wooden bench edge down toward the sidewalk!
  sitters.forEach(({ x, scale, char, flipX }) => {
    const legSpread = 22 * char.widthScale * scale;
    const legLen = Math.min(feetY - (seatY + seatH * 0.55) - 4, 58 * scale);
    const legCol = char.outfit === 'tracksuit' ? char.outfitColor : char.outfit === 'none' ? char.bodyColor : '#1f2937';
    const footDir = flipX ? -1 : 1;
    const legW = Math.max(10, 15 * scale);
    [-1, 1].forEach((side) => {
      const lx = x + side * legSpread;
      const ly0 = seatY + seatH * 0.45;
      const ly1 = ly0 + legLen;
      ctx.strokeStyle = char.strokeColor;
      ctx.lineWidth = legW + sw * 1.4;
      ctx.beginPath();
      ctx.moveTo(lx, ly0);
      ctx.lineTo(lx + side * 4 * scale, ly1);
      ctx.stroke();
      ctx.strokeStyle = legCol;
      ctx.lineWidth = legW;
      ctx.stroke();
      // Rounded little shoe/sneaker touching sidewalk
      ctx.fillStyle = char.outfit === 'tracksuit' ? '#ffffff' : '#111827';
      ctx.strokeStyle = char.strokeColor;
      ctx.lineWidth = Math.max(2.6, sw * 0.58);
      ctx.beginPath();
      ctx.ellipse(lx + side * 4 * scale + footDir * 7 * scale, ly1 + 4 * scale, 13 * scale, 7 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  });

  ctx.restore();
}

/** Żabka uses a TRUE left-side 3D checkout island: ONLY the cashier stands behind it, all customers stand on the open floor in front! */
function hasZabkaSplitCounter(scene: Scene): boolean {
  return !isCloseupScene(scene) && scene.background === 'room-zabka';
}

function isZabkaCashier(characterId: string): boolean {
  return characterId === 'szef';
}

function hasForegroundFurniture(scene: Scene): boolean {
  if (isCloseupScene(scene)) return false;
  return (
    scene.background === 'room-sushi-table' ||
    scene.background === 'room-sushi-bar' ||
    scene.background === 'room-rice-chaos' ||
    scene.background === 'room-studio'
  );
}

/** 3D left-side Żabka checkout island counter drawn BETWEEN cashier (behind) and customers (in front on tiled floor!) */
function drawZabkaCounter(
  ctx: CanvasRenderingContext2D,
  aspect: AspectRatio,
  w: number,
  h: number,
  time: number
) {
  const isVert = aspect === '9:16';
  const stroke = '#0e1014';
  const sw = Math.max(3.2, Math.min(w, h) * 0.0068);
  const bleedX = w * 0.14;

  const topY = isVert ? h * 0.635 : h * 0.655;
  const frontY = isVert ? h * 0.682 : h * 0.708;
  const baseY = isVert ? h * 0.748 : h * 0.794;
  // Clean flush straight-on right corner (NO inverted reverse-perspective right side-slab sticking out!)
  const endX = isVert ? w * 0.46 : w * 0.42;
  const lipOut = Math.max(4, sw * 1.1);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft cast contact shadow along the tiled store floor right under & slightly past the checkout counter!
  const floorSh = ctx.createLinearGradient(0, baseY - 2, 0, baseY + h * 0.032);
  floorSh.addColorStop(0, 'rgba(10, 24, 16, 0.36)');
  floorSh.addColorStop(1, 'rgba(10, 24, 16, 0)');
  ctx.fillStyle = floorSh;
  ctx.fillRect(-bleedX, baseY, endX + bleedX + w * 0.018, h * 0.032);

  // Subtle vertical ambient shadow cast to the right of the counter edge on the floor
  const sideSh = ctx.createLinearGradient(endX, 0, endX + w * 0.024, 0);
  sideSh.addColorStop(0, 'rgba(10, 24, 16, 0.16)');
  sideSh.addColorStop(1, 'rgba(10, 24, 16, 0)');
  ctx.fillStyle = sideSh;
  ctx.fillRect(endX, baseY - h * 0.014, w * 0.024, h * 0.04);

  // Clean light-grey/oak laminate counter top surface (ONLY left cashier zone!)
  const surfG = ctx.createLinearGradient(0, topY, 0, frontY);
  surfG.addColorStop(0, '#e5eee8');
  surfG.addColorStop(0.78, '#c5d3ca');
  surfG.addColorStop(1, '#aebfb4');
  ctx.fillStyle = surfG;
  ctx.beginPath();
  ctx.roundRect(-bleedX, topY, endX + bleedX + lipOut, frontY - topY, [0, 8, 5, 0]);
  ctx.fill();

  // Subtle bright highlight along front countertop lip
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = Math.max(2, sw * 0.35);
  ctx.beginPath();
  ctx.moveTo(-bleedX, frontY - 4);
  ctx.lineTo(endX + lipOut - 6, frontY - 4);
  ctx.stroke();

  // Front green Żabka counter fascia + signature yellow top stripe + dark rubber kickplate
  const panelG = ctx.createLinearGradient(0, frontY, 0, baseY);
  panelG.addColorStop(0, '#0c7c3c');
  panelG.addColorStop(1, '#08592b');
  ctx.fillStyle = panelG;
  ctx.fillRect(-bleedX, frontY, endX + bleedX, baseY - frontY);
  const stripeH = Math.max(5, (baseY - frontY) * 0.14);
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(-bleedX, frontY, endX + bleedX, stripeH);
  // Subtle recessed underside shadow directly beneath the overhanging laminate lip
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.fillRect(-bleedX, frontY, endX + bleedX, Math.max(3, stripeH * 0.32));
  const plinthH = Math.max(6, (baseY - frontY) * 0.15);
  ctx.fillStyle = '#18261e';
  ctx.fillRect(-bleedX, baseY - plinthH, endX + bleedX, plinthH);
  // Gentle vertical edge shading near right corner for grounded solidity (no fake side wall!)
  const edgeShade = ctx.createLinearGradient(endX - w * 0.03, 0, endX, 0);
  edgeShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  edgeShade.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(endX - w * 0.03, frontY, w * 0.03, baseY - frontY);

  // Clean subtle "KASA 1" badge & tiny smile arc printed on the front panel of the counter!
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `800 ${Math.round(Math.min(w, h) * (isVert ? 0.028 : 0.024))}px "Fredoka", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labelY = frontY + stripeH + (baseY - plinthH - frontY - stripeH) * 0.45;
  ctx.fillText('KASA 1', endX * 0.52, labelY);
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = Math.max(2, sw * 0.42);
  ctx.beginPath();
  ctx.arc(endX * 0.52, labelY + 2, Math.min(w, h) * 0.026, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  // Crisp bold cartoon ink outlines (clean flush front silhouette!)
  ctx.strokeStyle = stroke;
  ctx.lineWidth = sw;
  ctx.beginPath();
  ctx.roundRect(-bleedX, topY, endX + bleedX + lipOut, frontY - topY, [0, 8, 5, 0]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-bleedX, frontY);
  ctx.lineTo(endX, frontY);
  ctx.lineTo(endX, baseY);
  ctx.lineTo(-bleedX, baseY);
  ctx.stroke();

  // ---- Countertop equipment neatly inside left island (leaving x ≈ 0.34..0.41 open for passing items / z1 hot-dog!) ----
  const surfH = frontY - topY;

  // 1. Far-left cash register monitor ("7,99") + tiny white receipt
  const regW = isVert ? w * 0.13 : w * 0.092;
  const regH = isVert ? h * 0.056 : h * 0.078;
  const regX = w * 0.016;
  const regY = topY - regH * 0.72;
  ctx.fillStyle = '#1f2937';
  ctx.lineWidth = sw * 0.65;
  ctx.beginPath();
  ctx.roundRect(regX + regW * 0.25, topY - regH * 0.05, regW * 0.5, surfH * 0.48, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#27303d';
  ctx.beginPath();
  ctx.roundRect(regX, regY, regW, regH, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#102a1d';
  ctx.fillRect(regX + regW * 0.1, regY + regH * 0.14, regW * 0.8, regH * 0.58);
  ctx.fillStyle = '#4ade80';
  ctx.font = `800 ${Math.round(Math.min(regW * 0.25, regH * 0.36))}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('7,99', regX + regW * 0.5, regY + regH * 0.43, regW * 0.72);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(regX + regW * 0.82, regY + regH * 0.42, regW * 0.2, regH * 0.46);
  ctx.strokeRect(regX + regW * 0.82, regY + regH * 0.42, regW * 0.2, regH * 0.46);

  // 2. Iconic Żabka hot-dog roller warmer tucked on left-center of counter!
  const hdW = isVert ? w * 0.135 : w * 0.095;
  const hdH = isVert ? h * 0.04 : h * 0.052;
  const hdX = isVert ? w * 0.165 : w * 0.125;
  const hdY = topY - hdH * 0.42;
  const hg = ctx.createRadialGradient(hdX + hdW * 0.5, hdY + hdH * 0.5, 3, hdX + hdW * 0.5, hdY + hdH * 0.5, hdW * 0.72);
  hg.addColorStop(0, 'rgba(255, 165, 50, 0.28)');
  hg.addColorStop(1, 'rgba(255, 165, 50, 0)');
  ctx.fillStyle = hg;
  ctx.fillRect(hdX - hdW * 0.25, hdY - hdH * 0.35, hdW * 1.5, hdH * 1.7);
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = sw * 0.55;
  ctx.beginPath();
  ctx.roundRect(hdX, hdY + hdH * 0.46, hdW, hdH * 0.62, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c2410c';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.roundRect(hdX + hdW * (0.11 + i * 0.28), hdY + hdH * 0.26, hdW * 0.22, hdH * 0.26, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 245, 225, 0.36)';
  ctx.beginPath();
  ctx.roundRect(hdX, hdY, hdW, hdH * 0.58, [9, 9, 2, 2]);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffe600';
  ctx.font = `900 ${Math.round(Math.min(hdW * 0.155, hdH * 0.29))}px "Fredoka", sans-serif`;
  ctx.fillText('HOT-DOGI', hdX + hdW * 0.5, hdY + hdH * 0.78, hdW * 0.86);

  // 3. Flush flat barcode scanner with pulsing red laser beam
  const scX = isVert ? w * 0.315 : w * 0.238;
  const scW = isVert ? w * 0.08 : w * 0.062;
  const scY = topY + surfH * 0.24;
  const scH = surfH * 0.52;
  ctx.fillStyle = '#334155';
  ctx.lineWidth = sw * 0.48;
  ctx.beginPath();
  ctx.moveTo(scX + scW * 0.1, scY);
  ctx.lineTo(scX + scW * 0.9, scY);
  ctx.lineTo(scX + scW, scY + scH);
  ctx.lineTo(scX, scY + scH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 45, 45, ${(0.55 + 0.35 * Math.sin(time * 6)).toFixed(2)})`;
  ctx.lineWidth = Math.max(1.8, sw * 0.3);
  ctx.beginPath();
  ctx.moveTo(scX + scW * 0.18, scY + scH * 0.5);
  ctx.lineTo(scX + scW * 0.82, scY + scH * 0.5);
  ctx.stroke();

  // 4. Compact blue-screen card payment terminal facing customers
  if (!isVert) {
    const tmX = w * 0.31;
    const tmW = w * 0.032;
    const tmH = surfH * 0.56;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw * 0.44;
    ctx.beginPath();
    ctx.roundRect(tmX, topY + surfH * 0.14, tmW, tmH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(tmX + tmW * 0.16, topY + surfH * 0.22, tmW * 0.68, tmH * 0.34);
  }

  ctx.restore();
}

function drawForegroundLayer(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  aspect: AspectRatio,
  w: number,
  h: number,
  time: number
) {
  if (!hasForegroundFurniture(scene)) return;
  const isVert = aspect === '9:16';
  const stroke = '#0e1014';
  const sw = Math.max(3.5, Math.min(w, h) * 0.0075);
  const topY = isVert ? h * 0.69 : h * 0.745;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (
    scene.background === 'room-sushi-table' ||
    scene.background === 'room-sushi-bar' ||
    scene.background === 'room-rice-chaos'
  ) {
    // ---- NEATLY SET WOODEN SUSHI RESTAURANT TABLE IN 1-POINT PERSPECTIVE ----
    const isChaos = scene.background === 'room-rice-chaos';
    const isWaitingOnly =
      scene.background === 'room-sushi-bar' ||
      scene.prop?.id === 'sushi-menu' ||
      scene.prop?.id === 'zegarek' ||
      scene.prop?.id === 'hajs';
    const frontY = topY + (h - topY) * (isVert ? 0.44 : 0.56);

    // Table wood surface gradient (rich warm walnut/cedar, extra bleed handles dutch-tilt/shake cleanly!)
    const bleedX = w * 0.14;
    const bleedW = w + bleedX * 2;
    const tblG = ctx.createLinearGradient(0, topY, 0, frontY);
    tblG.addColorStop(0, '#9c5f32');
    tblG.addColorStop(0.55, '#854c24');
    tblG.addColorStop(1, '#6f3d1b');
    ctx.fillStyle = tblG;
    ctx.fillRect(-bleedX, topY, bleedW, frontY - topY);

    // Subtle wood plank lines in perspective
    ctx.save();
    ctx.beginPath();
    ctx.rect(-bleedX, topY, bleedW, frontY - topY);
    ctx.clip();
    ctx.strokeStyle = 'rgba(42, 19, 6, 0.24)';
    ctx.lineWidth = Math.max(1.5, sw * 0.32);
    for (let i = 1; i <= 3; i++) {
      const ly = topY + ((frontY - topY) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(-bleedX, ly);
      ctx.lineTo(w + bleedX, ly);
      ctx.stroke();
    }
    // Soft overhead lantern reflection sheen on center of lacquered wood!
    const sheen = ctx.createRadialGradient(w * 0.5, topY + (frontY - topY) * 0.35, 10, w * 0.5, topY + (frontY - topY) * 0.35, w * 0.36);
    sheen.addColorStop(0, 'rgba(255, 232, 185, 0.22)');
    sheen.addColorStop(1, 'rgba(255, 232, 185, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-bleedX, topY, bleedW, frontY - topY);
    ctx.restore();

    // Thick dark front edge of table (creates crisp place for subtitles below dishes!)
    const apronG = ctx.createLinearGradient(0, frontY, 0, h);
    apronG.addColorStop(0, '#4f2912');
    apronG.addColorStop(1, '#2b1407');
    ctx.fillStyle = apronG;
    ctx.fillRect(-bleedX, frontY, bleedW, h - frontY + h * 0.2);

    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw;
    ctx.beginPath();
    ctx.moveTo(-bleedX, topY);
    ctx.lineTo(w + bleedX, topY);
    ctx.moveTo(-bleedX, frontY);
    ctx.lineTo(w + bleedX, frontY);
    ctx.stroke();

    const surfH = frontY - topY;
    const seatXs = isVert ? [0.24, 0.76] : [0.22, 0.78];

    // Helper: draw one neat place setting (bamboo mat + ceramic plate + chopsticks + soy dish + steaming tea!)
    const drawPlaceSetting = (cx: number, side: -1 | 1) => {
      const matW = isVert ? w * 0.3 : w * 0.19;
      const matH = surfH * 0.68;
      const my = topY + surfH * 0.16;
      // Trapezoid bamboo placemat in perspective
      ctx.fillStyle = '#d9b982';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.45;
      ctx.beginPath();
      ctx.moveTo(cx - matW * 0.45, my);
      ctx.lineTo(cx + matW * 0.45, my);
      ctx.lineTo(cx + matW * 0.54, my + matH);
      ctx.lineTo(cx - matW * 0.54, my + matH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Tiny dark-red border trim on bamboo mat
      ctx.strokeStyle = '#8f1d1d';
      ctx.lineWidth = Math.max(1.5, sw * 0.25);
      ctx.beginPath();
      ctx.moveTo(cx - matW * 0.4, my + 4);
      ctx.lineTo(cx + matW * 0.4, my + 4);
      ctx.moveTo(cx - matW * 0.48, my + matH - 4);
      ctx.lineTo(cx + matW * 0.48, my + matH - 4);
      ctx.stroke();

      // White rectangular Japanese plate
      const pw = matW * 0.52;
      const ph = matH * 0.54;
      ctx.fillStyle = '#fcfaf5';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.44;
      ctx.beginPath();
      ctx.roundRect(cx - pw / 2, my + matH * 0.18, pw, ph, 6);
      ctx.fill();
      ctx.stroke();

      // Tiny rolls on plate only after food arrived!
      if (!isWaitingOnly && !isChaos) {
        const rollCols = ['#ff6b35', '#58c93a', '#e02424'];
        for (let r = 0; r < 2; r++) {
          const rx = cx + (r === 0 ? -pw * 0.2 : pw * 0.18);
          const ry = my + matH * 0.44;
          ctx.fillStyle = '#18241b';
          ctx.beginPath();
          ctx.ellipse(rx, ry, pw * 0.14, ph * 0.26, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(rx, ry - 1.5, pw * 0.1, ph * 0.18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = rollCols[(r + (side > 0 ? 1 : 0)) % rollCols.length];
          ctx.beginPath();
          ctx.arc(rx, ry - 1.5, Math.max(2, pw * 0.045), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Neatly laid chopsticks on ceramic rest (slightly askew in rice chaos!)
      ctx.strokeStyle = '#5c341d';
      ctx.lineWidth = Math.max(2, sw * 0.35);
      const tilt = isChaos ? side * 0.35 : 0;
      ctx.save();
      ctx.translate(cx, my + matH * 0.84);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.moveTo(-pw * 0.56, -2);
      ctx.lineTo(pw * 0.56, -1);
      ctx.moveTo(-pw * 0.54, 3);
      ctx.lineTo(pw * 0.54, 4);
      ctx.stroke();
      ctx.restore();

      // Small black soy-sauce dipping bowl beside plate
      const bx = cx + side * matW * 0.36;
      const by = my + matH * 0.4;
      ctx.fillStyle = '#1b1d24';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.38;
      ctx.beginPath();
      ctx.ellipse(bx, by, matW * 0.11, matH * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#120804';
      ctx.beginPath();
      ctx.ellipse(bx, by - 1, matW * 0.075, matH * 0.105, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ceramic green-tea cup with rising delicate steam!
      const tx = cx - side * matW * 0.37;
      const ty = my + matH * 0.25;
      const cupR = Math.max(7, matW * 0.085);
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(tx - cupR, ty - cupR * 0.65, cupR * 2, cupR * 1.5, [3, 3, 7, 7]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#65a30d';
      ctx.beginPath();
      ctx.ellipse(tx, ty - cupR * 0.58, cupR * 0.84, cupR * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.48)';
      ctx.lineWidth = Math.max(1.5, sw * 0.22);
      const swv = Math.sin(time * 2.6 + side) * 3;
      ctx.beginPath();
      ctx.moveTo(tx, ty - cupR * 0.9);
      ctx.quadraticCurveTo(tx + swv, ty - cupR * 1.8, tx - swv * 0.4, ty - cupR * 2.6);
      ctx.stroke();
    };

    drawPlaceSetting(w * seatXs[0], 1);
    drawPlaceSetting(w * seatXs[1], -1);

    // Avoid drawing a duplicate tiny centerpiece underneath when a large grounded 'surface' prop sits right in the middle of the table!
    const hasCenteredTableProp = Boolean(
      scene.prop &&
        scene.prop.id !== 'none' &&
        scene.prop.anchor === 'surface' &&
        scene.prop.x >= 0.32 &&
        scene.prop.x <= 0.68
    );

    // Centerpiece on table: wooden sushi platter (when served!) OR soy-sauce dispenser + napkin box (when waiting!)
    if (!hasCenteredTableProp && !isWaitingOnly) {
      const boardW = isVert ? w * 0.26 : w * 0.24;
      const boardH = surfH * 0.62;
      const bx = w * 0.5 - boardW / 2;
      const by = topY + surfH * 0.16;
      // Soft contact shadow under wooden geta sushi board
      ctx.fillStyle = 'rgba(20, 8, 2, 0.32)';
      ctx.beginPath();
      ctx.roundRect(bx + 4, by + 6, boardW, boardH, 8);
      ctx.fill();
      // Wooden geta platter
      ctx.fillStyle = '#e5c185';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.52;
      ctx.beginPath();
      ctx.roundRect(bx, by, boardW, boardH, 7);
      ctx.fill();
      ctx.stroke();
      // Neat rows of colorful mini maki & salmon nigiri on platter!
      const cols = isVert ? 3 : 5;
      const palette = ['#ff6b35', '#e02424', '#58c93a', '#ffe600', '#ff6b35'];
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < cols; c++) {
          const rx = bx + boardW * ((c + 0.8) / (cols + 0.6));
          const ry = by + boardH * (r === 0 ? 0.34 : 0.68);
          if (isChaos && (r + c) % 2 === 0) continue; // Half-destroyed in rice explosion!
          ctx.fillStyle = '#18241b';
          ctx.beginPath();
          ctx.ellipse(rx, ry, boardW * 0.068, boardH * 0.145, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(rx, ry - 1.5, boardW * 0.05, boardH * 0.10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = palette[(c + r * 2) % palette.length];
          ctx.beginPath();
          ctx.arc(rx, ry - 1.5, Math.max(2, boardW * 0.025), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Little green wasabi dollop + pink ginger mound on platter corner
      ctx.fillStyle = '#70c934';
      ctx.beginPath();
      ctx.arc(bx + boardW * 0.11, by + boardH * 0.5, Math.max(4, boardH * 0.11), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.arc(bx + boardW * 0.89, by + boardH * 0.5, Math.max(4, boardH * 0.11), 0, Math.PI * 2);
      ctx.fill();
    } else if (!hasCenteredTableProp) {
      // Waiting table: tiny napkin dispenser + soy bottle tucked slightly up/left so center speaker badge never overlaps them!
      const cx = w * 0.45;
      const cy = topY + surfH * 0.26;
      ctx.fillStyle = '#f5efe6';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw * 0.42;
      ctx.beginPath();
      ctx.roundRect(cx - w * 0.028, cy - surfH * 0.12, w * 0.056, surfH * 0.30, 5);
      ctx.fill();
      ctx.stroke();
      // Soy sauce bottle neatly opposite
      const sx = w * 0.55;
      ctx.fillStyle = '#1c110a';
      ctx.beginPath();
      ctx.roundRect(sx - 8, cy - surfH * 0.15, 16, surfH * 0.31, [6, 6, 4, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(sx - 7, cy - surfH * 0.25, 14, surfH * 0.1);
      ctx.strokeRect(sx - 7, cy - surfH * 0.25, 14, surfH * 0.1);
    }

    // In room-rice-chaos: pile of spilled white rice grains & splashed soy sauce across the whole table!
    if (isChaos) {
      ctx.fillStyle = 'rgba(20, 10, 4, 0.62)';
      ctx.beginPath();
      ctx.ellipse(w * 0.36, topY + surfH * 0.52, w * 0.055, surfH * 0.22, 0.2, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 42; i++) {
        const s = i * 53.7;
        const gx = ((Math.sin(s) * 0.5 + 0.5) * 0.92 + 0.04) * w;
        const gy = topY + ((Math.cos(s * 1.9) * 0.5 + 0.5) * 0.8 + 0.1) * surfH;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(s);
        ctx.fillStyle = i % 7 === 0 ? '#18241b' : '#ffffff';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // 12 crisp foreground flying rice grains passing IN FRONT of the laughing characters for real 2.5D chaos!
      for (let i = 0; i < 12; i++) {
        const s = i * 131.9 + 17;
        const fx = ((Math.sin(s) * 0.5 + 0.5) * w + time * (68 + (i % 4) * 26) * (i % 2 === 0 ? 1 : -1) + w * 4) % w;
        const fy = ((Math.cos(s * 1.4) * 0.5 + 0.5) * (topY + 20) + time * (88 + (i % 3) * 34)) % (topY + 40);
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(s + time * (i % 2 === 0 ? 5.2 : -4.4));
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  } else if (scene.background === 'room-studio') {
    // ---- CREATOR STUDIO FOREGROUND DESK (boom mic edge + warm mug!) ----
    const bleedX = w * 0.14;
    const bleedW = w + bleedX * 2;
    const frontY = topY + (h - topY) * 0.46;
    const dGrad = ctx.createLinearGradient(0, topY, 0, frontY);
    dGrad.addColorStop(0, '#3e312b');
    dGrad.addColorStop(1, '#261e1a');
    ctx.fillStyle = dGrad;
    ctx.fillRect(-bleedX, topY, bleedW, frontY - topY);
    ctx.fillStyle = '#14100f';
    ctx.fillRect(-bleedX, frontY, bleedW, h - frontY + h * 0.2);
    // Faint cyan LED edge reflection on desk top!
    ctx.fillStyle = 'rgba(0, 216, 255, 0.18)';
    ctx.fillRect(-bleedX, topY, bleedW, Math.max(4, (frontY - topY) * 0.12));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw;
    ctx.beginPath();
    ctx.moveTo(-bleedX, topY);
    ctx.lineTo(w + bleedX, topY);
    ctx.moveTo(-bleedX, frontY);
    ctx.lineTo(w + bleedX, frontY);
    ctx.stroke();

    // Angled sleek boom arm on far bottom-left (never blocks speaker!)
    ctx.strokeStyle = '#181c26';
    ctx.lineWidth = Math.max(7, sw * 1.5);
    ctx.beginPath();
    ctx.moveTo(w * 0.02, h * 0.88);
    ctx.lineTo(w * 0.11, topY - h * 0.04);
    ctx.lineTo(w * 0.19, topY - h * 0.01);
    ctx.stroke();
    ctx.fillStyle = '#0f131a';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw * 0.5;
    ctx.beginPath();
    ctx.roundRect(w * 0.175, topY - h * 0.04, Math.min(w, h) * 0.048, Math.min(w, h) * 0.068, 12);
    ctx.fill();
    ctx.stroke();

    // Steaming yellow ODLOTek mug on far right of desk
    const mx = w * 0.87;
    const my = topY + (frontY - topY) * 0.22;
    const mw = Math.min(w, h) * 0.052;
    const mh = Math.min(w, h) * 0.058;
    ctx.fillStyle = '#ffe600';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw * 0.55;
    ctx.beginPath();
    ctx.roundRect(mx - mw / 2, my - mh * 0.65, mw, mh, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx + mw / 2, my - mh * 0.15, mh * 0.26, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    const st = Math.sin(time * 2.5) * 3;
    ctx.beginPath();
    ctx.moveTo(mx, my - mh * 0.78);
    ctx.quadraticCurveTo(mx + st, my - mh * 1.25, mx - st * 0.5, my - mh * 1.65);
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================
// MMA AUTHORED SCENIC BACKDROPS
// ============================================================
// These are deliberately drawn in the same 2.5D canvas language as Sushi.
// They are scene construction, not generated-image plates: every rail, seat,
// shop light and street detail remains part of the editable animation.
function drawMmaBusScenery(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  mode: 'night' | 'morning',
  variant: MmaSetVariant
) {
  const isVert = h > w;
  const unit = Math.min(w, h) / 720;
  const floorY = h * (isVert ? 0.765 : 0.79);
  const horizonY = h * (isVert ? 0.47 : 0.49);
  const dark = mode === 'night';
  const stroke = dark ? '#08101d' : '#152335';
  const ceiling = dark
    ? ['#091321', '#172942', '#3d5872']
    : ['#263f59', '#6f99ba', '#c2dce6'];
  const seatShell = dark ? '#0b1421' : '#162737';
  const seat = dark ? '#183d62' : '#2f678c';
  const seatDeep = dark ? '#102945' : '#214d6b';
  const rail = dark ? '#e7b91b' : '#e8b622';

  // Cool-to-warm ceiling dome: a proper bus shell instead of a flat blue card.
  const wall = ctx.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, ceiling[0]);
  wall.addColorStop(0.42, ceiling[1]);
  wall.addColorStop(1, ceiling[2]);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, floorY);

  // Receding ceiling panels and central ventilation channel give the vehicle a clear vanishing point.
  ctx.fillStyle = dark ? '#07111d' : '#213a52';
  ctx.beginPath();
  ctx.moveTo(w * 0.15, 0);
  ctx.lineTo(w * 0.85, 0);
  ctx.lineTo(w * 0.61, horizonY);
  ctx.lineTo(w * 0.39, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2.5, unit * 4);
  ctx.stroke();
  [0.12, 0.28, 0.46, 0.66].forEach((d, i) => {
    const topW = w * (0.59 - d * 0.42);
    const y = h * (0.035 + d * 0.38);
    const panelH = h * (0.032 + (1 - d) * 0.02);
    ctx.fillStyle = i % 2 ? (dark ? '#14233a' : '#52758f') : (dark ? '#1b2f4a' : '#6087a2');
    ctx.strokeStyle = dark ? '#08111d' : '#263d53';
    ctx.lineWidth = Math.max(1.5, unit * 2.4);
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - topW / 2, y, topW, panelH, panelH * 0.28);
    ctx.fill();
    ctx.stroke();
    // Long soft light fitted into alternating ceiling bays.
    if (i !== 1) {
      ctx.fillStyle = dark ? 'rgba(202,237,255,0.60)' : 'rgba(247,252,255,0.70)';
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - topW * 0.24, y + panelH * 0.28, topW * 0.48, panelH * 0.30, panelH * 0.12);
      ctx.fill();
    }
  });

  // Far bulkhead, rear window and live stop display lock the depth at the end of the aisle.
  const rearW = w * (isVert ? 0.30 : 0.20);
  const rearH = h * 0.22;
  const rearX = w * 0.5 - rearW / 2;
  const rearY = horizonY - h * 0.10;
  ctx.fillStyle = dark ? '#182438' : '#6e8fa6';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2, unit * 3.2);
  ctx.beginPath();
  ctx.roundRect(rearX, rearY, rearW, rearH, 8 * unit);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = dark ? '#07101d' : '#38566a';
  ctx.beginPath();
  ctx.roundRect(rearX + rearW * 0.12, rearY + rearH * 0.18, rearW * 0.76, rearH * 0.39, 4 * unit);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = dark ? '#f5c546' : '#fff1a4';
  ctx.font = `800 ${Math.max(9, Math.round(Math.min(rearW * 0.12, rearH * 0.18)))}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dark ? 'NOCNY  03:42' : 'PĘTLA  06:00', w * 0.5, rearY + rearH * 0.38, rearW * 0.68);
  ctx.fillStyle = dark ? '#d5e9f5' : '#d7ebf2';
  ctx.fillRect(rearX + rearW * 0.20, rearY + rearH * 0.67, rearW * 0.60, rearH * 0.08);

  // Angled side windows contain the moving Kraków-ish city. Clipping prevents city blocks from floating in the bus.
  const drawWindow = (side: -1 | 1, index: number) => {
    const near = index === 0;
    const outerX = side === -1 ? -w * 0.015 : w * 1.015;
    const innerX = side === -1 ? w * (near ? 0.29 : 0.36) : w * (near ? 0.71 : 0.64);
    const topOuter = h * (near ? 0.15 : 0.205);
    const bottomOuter = h * (near ? 0.555 : 0.515);
    const topInner = h * (near ? 0.245 : 0.295);
    const bottomInner = h * (near ? 0.515 : 0.50);
    const offset = index * w * 0.02;
    const p = [
      [outerX + side * offset, topOuter],
      [innerX + side * offset, topInner],
      [innerX + side * offset, bottomInner],
      [outerX + side * offset, bottomOuter],
    ] as const;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    p.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.clip();
    const sky = ctx.createLinearGradient(0, topOuter, 0, bottomOuter);
    if (dark) {
      sky.addColorStop(0, '#061127'); sky.addColorStop(1, '#284e77');
    } else {
      sky.addColorStop(0, '#75bee8'); sky.addColorStop(1, '#e4c9b6');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, topOuter, w, bottomOuter - topOuter);
    // Distant moving blocks, always soft enough to remain background texture.
    const shift = ((time * (dark ? 16 : 7) + index * 91) % (w * 0.24));
    const blocks = [0.04, 0.20, 0.39, 0.61, 0.79, 0.94];
    blocks.forEach((b, bIndex) => {
      const bx = w * b - shift;
      const bh = h * (0.08 + (bIndex % 3) * 0.052);
      ctx.fillStyle = dark ? '#0a1a31' : (bIndex % 2 ? '#78909c' : '#9d9b91');
      ctx.fillRect(bx, bottomOuter - bh, w * (0.12 + (bIndex % 2) * 0.04), bh);
      if (dark) {
        ctx.fillStyle = bIndex % 2 ? '#f9d86c' : '#ff9a5d';
        for (let wy = bottomOuter - bh + h * 0.025; wy < bottomOuter - h * 0.015; wy += h * 0.042) {
          ctx.fillRect(bx + w * 0.018, wy, w * 0.014, h * 0.012);
        }
      }
    });
    // Animated passing road-light streaks and a diagonal glass reflection.
    if (dark) {
      for (let streak = 0; streak < 3; streak++) {
        const sx = ((time * 70 + streak * w * 0.31) % (w * 1.2)) - w * 0.1;
        ctx.fillStyle = streak % 2 ? 'rgba(255,103,73,0.54)' : 'rgba(255,213,93,0.56)';
        ctx.fillRect(sx, bottomOuter - h * (0.055 + streak * 0.037), w * 0.10, Math.max(2, h * 0.008));
      }
    }
    ctx.fillStyle = 'rgba(232,248,255,0.13)';
    ctx.beginPath();
    ctx.moveTo(w * (side === -1 ? 0.06 : 0.94), topOuter);
    ctx.lineTo(w * (side === -1 ? 0.16 : 0.84), topOuter);
    ctx.lineTo(w * (side === -1 ? 0.07 : 0.93), bottomOuter);
    ctx.lineTo(w * (side === -1 ? -0.02 : 1.02), bottomOuter);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = dark ? '#080f1b' : '#223748';
    ctx.lineWidth = Math.max(2.5, unit * 3.8);
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    p.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.stroke();
  };
  ([-1, 1] as const).forEach((side) => { drawWindow(side, 0); drawWindow(side, 1); });

  // Upholstered seats recede in three rows. They are smaller at the far end, so this reads as a bus, not a flat wallpaper.
  const drawSeat = (side: -1 | 1, row: number) => {
    const d = row / 2;
    const scale = 1 - d * 0.38;
    const seatW = w * (isVert ? 0.23 : 0.155) * scale;
    const seatH = h * 0.225 * scale;
    const cx = side === -1
      ? w * (0.105 + d * 0.19)
      : w * (0.895 - d * 0.19);
    const y = floorY - seatH * (0.10 + d * 0.16);
    const x = side === -1 ? cx - seatW * 0.5 : cx - seatW * 0.5;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(cx + side * seatW * 0.07, y + seatH * 1.02, seatW * 0.52, seatH * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = seatShell;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(2, unit * 3.2);
    ctx.beginPath();
    ctx.roundRect(x, y, seatW, seatH, [seatW * 0.16, seatW * 0.16, seatW * 0.05, seatW * 0.05]);
    ctx.fill();
    ctx.stroke();
    const uphol = ctx.createLinearGradient(x, y, x, y + seatH);
    uphol.addColorStop(0, seat);
    uphol.addColorStop(1, seatDeep);
    ctx.fillStyle = uphol;
    ctx.beginPath();
    ctx.roundRect(x + seatW * 0.10, y + seatH * 0.10, seatW * 0.80, seatH * 0.72, [seatW * 0.11, seatW * 0.11, 3, 3]);
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(183,224,247,0.22)' : 'rgba(227,245,250,0.35)';
    ctx.lineWidth = Math.max(1, unit * 1.6);
    for (let line = 1; line < 4; line++) {
      ctx.beginPath();
      ctx.moveTo(x + seatW * 0.16, y + seatH * (0.20 + line * 0.13));
      ctx.lineTo(x + seatW * 0.84, y + seatH * (0.20 + line * 0.13));
      ctx.stroke();
    }
    ctx.strokeStyle = dark ? '#7b9bb4' : '#597b91';
    ctx.lineWidth = Math.max(2, unit * 2.5);
    ctx.beginPath();
    ctx.moveTo(x + seatW * 0.18, y + seatH * 0.88);
    ctx.lineTo(x + seatW * 0.15, floorY);
    ctx.moveTo(x + seatW * 0.82, y + seatH * 0.88);
    ctx.lineTo(x + seatW * 0.87, floorY);
    ctx.stroke();
  };
  for (let row = 2; row >= 0; row--) {
    drawSeat(-1, row); drawSeat(1, row);
  }

  // Dark rubber aisle and perspective seams sit behind the cast's feet.
  ctx.fillStyle = dark ? '#182536' : '#4c6170';
  ctx.beginPath();
  ctx.moveTo(w * 0.39, horizonY);
  ctx.lineTo(w * 0.61, horizonY);
  ctx.lineTo(w * 0.72, h);
  ctx.lineTo(w * 0.28, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dark ? '#0a111c' : '#233440';
  ctx.lineWidth = Math.max(2, unit * 2.8);
  ctx.stroke();
  ctx.strokeStyle = dark ? 'rgba(165,199,220,0.19)' : 'rgba(224,240,244,0.32)';
  ctx.lineWidth = Math.max(1, unit * 1.5);
  for (let row = 1; row <= 5; row++) {
    const t = row / 6;
    const yy = horizonY + (h - horizonY) * t * t;
    ctx.beginPath(); ctx.moveTo(w * (0.39 - t * 0.11), yy); ctx.lineTo(w * (0.61 + t * 0.11), yy); ctx.stroke();
  }

  // The safety-yellow rail network remains in front of the windows, making the 2.5D layers explicit.
  ctx.strokeStyle = '#9e7510';
  ctx.lineWidth = Math.max(7, unit * 9);
  [[0.105, 0.10, 0.105, floorY], [0.895, 0.10, 0.895, floorY], [0.315, 0.14, 0.40, horizonY], [0.685, 0.14, 0.60, horizonY]].forEach(([x1,y1,x2,y2]) => {
    ctx.beginPath(); ctx.moveTo(w*x1,h*y1); ctx.lineTo(w*x2, y2); ctx.stroke();
  });
  ctx.strokeStyle = rail;
  ctx.lineWidth = Math.max(4, unit * 5.5);
  [[0.105, 0.10, 0.105, floorY], [0.895, 0.10, 0.895, floorY], [0.315, 0.14, 0.40, horizonY], [0.685, 0.14, 0.60, horizonY], [0.105, 0.12, 0.895, 0.12]].forEach(([x1,y1,x2,y2]) => {
    ctx.beginPath(); ctx.moveTo(w*x1,h*y1); ctx.lineTo(w*x2, h*y2); ctx.stroke();
  });
  // Hand loops sway almost imperceptibly; the motion makes quiet scenes alive.
  [0.26, 0.40, 0.60, 0.74].forEach((x, i) => {
    const sway = Math.sin(time * 1.85 + i * 1.3) * w * 0.006;
    const top = h * (0.12 + (i % 2) * 0.014);
    ctx.strokeStyle = '#745910';
    ctx.lineWidth = Math.max(4, unit * 4.6);
    ctx.beginPath(); ctx.moveTo(w*x, top); ctx.lineTo(w*x + sway, top + h*0.065); ctx.stroke();
    ctx.strokeStyle = rail;
    ctx.lineWidth = Math.max(2.5, unit * 3.1);
    ctx.beginPath(); ctx.ellipse(w*x+sway, top+h*0.09, w*0.018, h*0.038, 0, Math.PI*0.05, Math.PI*1.95); ctx.stroke();
  });

  // Physical validators at the aisle entrance: clear spatial story prop throughout the fight chapter.
  [0.28, 0.72].forEach((x, i) => {
    const bodyW = w * (isVert ? 0.078 : 0.060);
    const bodyH = h * (isVert ? 0.14 : 0.16);
    const y = floorY - bodyH * 0.78;
    ctx.fillStyle = dark ? '#243448' : '#3d5365';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(2, unit * 3);
    ctx.beginPath(); ctx.roundRect(w*x-bodyW/2, y, bodyW, bodyH, 7*unit); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#101925';
    ctx.beginPath(); ctx.roundRect(w*x-bodyW*.28, y+bodyH*.16, bodyW*.56, bodyH*.27, 4*unit); ctx.fill();
    ctx.fillStyle = Math.sin(time*4.5 + i) > 0 ? '#76e08f' : '#f3c742';
    ctx.beginPath(); ctx.arc(w*x, y+bodyH*.30, Math.max(3, bodyW*.085), 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = dark ? '#7e9bb0' : '#668296'; ctx.lineWidth = Math.max(2, unit*2.2);
    ctx.beginPath(); ctx.moveTo(w*x, y+bodyH); ctx.lineTo(w*x, floorY); ctx.stroke();
  });

  // Set variants: the same bus has a different visual function in each act.
  // These are low in the depth stack; cast and subtitles always stay readable above them.
  if (variant === 'night-route') {
    const routeGlow = ctx.createRadialGradient(w * .50, h * .40, 4, w * .50, h * .40, w * .16);
    routeGlow.addColorStop(0, 'rgba(96,188,255,.16)'); routeGlow.addColorStop(1, 'rgba(96,188,255,0)');
    ctx.fillStyle = routeGlow; ctx.fillRect(w * .33, h * .22, w * .34, h * .36);
  }
  if (variant === 'night-party') {
    // Passing club colour reflects very softly in the aisle; it supports the line without becoming a disco overlay.
    ['rgba(216,79,108,.12)', 'rgba(76,163,226,.10)', 'rgba(246,192,69,.10)'].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(w * (.34 + i * .16), floorY + h * .09, w * .12, h * .035, 0, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (variant === 'night-window') {
    // One row of window-side seat headrests is deliberately foregrounded to give the sleeping shot somewhere to live.
    [0.73, 0.85].forEach((x, i) => {
      ctx.fillStyle = '#0b1726'; ctx.strokeStyle = '#06101b'; ctx.lineWidth = Math.max(2, 2.8 * unit);
      ctx.beginPath(); ctx.roundRect(w * x, h * (.55 + i * .018), w * .12, h * .17, 8 * unit); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#204d73'; ctx.beginPath(); ctx.roundRect(w * x + w * .012, h * (.57 + i * .018), w * .096, h * .115, 6 * unit); ctx.fill();
    });
  }
  if (variant === 'dawn-dizzy') {
    // A faint double-image in the floor reflection is reserved for the hangover shot only.
    ctx.fillStyle = 'rgba(238,242,225,.10)';
    ctx.beginPath(); ctx.ellipse(w * .50, floorY + h * .105, w * .13, h * .026, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (variant === 'dawn-ring' || variant === 'dawn-ambush' || variant === 'dawn-fight') {
    // Rear safety doors, red emergency hammer and calmer outer seats make the central aisle read as an arena.
    ctx.fillStyle = '#c7372e'; ctx.strokeStyle = '#59231f'; ctx.lineWidth = Math.max(1.2, 1.8 * unit);
    ctx.beginPath(); ctx.roundRect(w * .83, h * .33, w * .04, h * .075, 4 * unit); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff0cf'; ctx.fillRect(w * .843, h * .347, w * .013, h * .025);
    if (variant === 'dawn-fight') {
      const alert = .12 + .07 * (.5 + .5 * Math.sin(time * 5));
      ctx.fillStyle = `rgba(233,74,55,${alert.toFixed(3)})`; ctx.fillRect(0, h * .12, w, h * .62);
    }
  }
  if (variant === 'dawn-aftermath') {
    // After the hit, window city movement nearly stops and an empty aisle reflection buys the gag some silence.
    const hush = ctx.createLinearGradient(0, horizonY, 0, floorY);
    hush.addColorStop(0, 'rgba(34,54,71,.06)'); hush.addColorStop(1, 'rgba(7,13,20,.25)');
    ctx.fillStyle = hush; ctx.fillRect(w * .34, horizonY, w * .32, floorY - horizonY);
  }
  if (variant === 'dawn-ceremony') {
    // Pennant anchors at the rail joints, so ceremonial fabric belongs to the bus set rather than floating over it.
    ctx.fillStyle = 'rgba(110,37,45,.62)'; ctx.strokeStyle = '#d8ae3b'; ctx.lineWidth = Math.max(1.4, 2 * unit);
    [[.15,.125],[.85,.125]].forEach(([x,y], i) => {
      ctx.beginPath(); ctx.moveTo(w * x, h * y); ctx.lineTo(w * (x + (i ? -.07 : .07)), h * .22); ctx.lineTo(w * x, h * .205); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  }
}

/**
 * Consistent, front-facing bus cutaway for MMA. Sushi's sets read because they own stable wall, furniture and foreground planes;
 * this deliberately uses the same illustrated 2D grammar instead of a different vanishing-point bus in every shot.
 */
function drawMmaBusInterior2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  mode: 'night' | 'morning',
  variant: MmaSetVariant
) {
  const isVert = h > w;
  const unit = Math.min(w, h) / 720;
  const dark = mode === 'night';
  const floorY = h * (isVert ? 0.782 : 0.795);
  const stroke = dark ? '#0a1420' : '#182b3a';
  const rail = dark ? '#e7b91b' : '#e6b326';
  const wallTop = dark ? '#1b3047' : '#97c5dc';
  const wallBottom = dark ? '#314d63' : '#d5e8ef';
  const seatShell = dark ? '#0d1b29' : '#203746';
  const seatTop = dark ? '#24537a' : '#4d88a7';
  const seatBottom = dark ? '#173957' : '#2e6789';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Plane A: one stable, crisp illustrated wall and ceiling shell through the whole route.
  const wall = ctx.createLinearGradient(0, h * .11, 0, floorY);
  wall.addColorStop(0, wallTop); wall.addColorStop(1, wallBottom);
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, floorY);
  ctx.fillStyle = dark ? '#101f31' : '#517a92'; ctx.fillRect(0, 0, w, h * .115);
  ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2.2, unit * 3.2);
  ctx.beginPath(); ctx.moveTo(0, h * .115); ctx.lineTo(w, h * .115); ctx.stroke();
  // Long soft ceiling lights are deliberately flat and repeated, like Sushi's shoji grid.
  [0.20, 0.50, 0.80].forEach((x, index) => {
    ctx.fillStyle = dark && index === 1 ? 'rgba(160,211,244,.38)' : dark ? 'rgba(210,237,251,.56)' : 'rgba(255,255,249,.75)';
    ctx.strokeStyle = dark ? 'rgba(5,13,23,.55)' : 'rgba(48,81,97,.38)';
    ctx.lineWidth = Math.max(1.1, unit * 1.7);
    ctx.beginPath(); ctx.roundRect(w * x - w * .105, h * .037, w * .21, h * .035, 5 * unit); ctx.fill(); ctx.stroke();
  });

  // Plane A continued: paired rectangular windows are a fixed set wall, with city movement only inside the glass.
  const drawWindow = (x: number, width: number, side: -1 | 1) => {
    const y = h * .175;
    const height = h * .285;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, width, height, 6 * unit); ctx.clip();
    const sky = ctx.createLinearGradient(0, y, 0, y + height);
    if (dark) { sky.addColorStop(0, '#071429'); sky.addColorStop(1, '#315a7b'); }
    else { sky.addColorStop(0, '#75bee5'); sky.addColorStop(1, '#f0c8a7'); }
    ctx.fillStyle = sky; ctx.fillRect(x, y, width, height);
    const move = ((time * (dark ? 16 : 5) + (side < 0 ? 44 : 0)) % (width * .62));
    [0, .30, .60, .90, 1.2].forEach((relative, index) => {
      const bx = x + relative * width - move;
      const bh = height * (.22 + (index % 3) * .13);
      ctx.fillStyle = dark ? (index % 2 ? '#142b43' : '#0b2137') : (index % 2 ? '#87999a' : '#a59c8e');
      ctx.fillRect(bx, y + height - bh, width * .22, bh);
      if (dark) {
        ctx.fillStyle = index % 2 ? '#f6cf62' : '#ff9961';
        for (let light = y + height - bh + height * .13; light < y + height - height * .06; light += height * .18) {
          ctx.fillRect(bx + width * .045, light, width * .030, height * .055);
        }
      }
    });
    ctx.fillStyle = 'rgba(239,250,255,.16)';
    ctx.beginPath(); ctx.moveTo(x + width*.08, y); ctx.lineTo(x + width*.22, y); ctx.lineTo(x + width*.08, y + height); ctx.lineTo(x, y + height); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = dark ? '#172a3b' : '#5b788a'; ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2.3, unit * 3.1);
    ctx.beginPath(); ctx.roundRect(x, y, width, height, 6 * unit); ctx.fill(); ctx.stroke();
    // Re-draw glass inset over the shell so the window stays a framed 2D panel.
    ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.restore();
    ctx.strokeStyle = dark ? 'rgba(194,225,241,.28)' : 'rgba(255,255,255,.48)'; ctx.lineWidth = Math.max(1, unit * 1.4);
    ctx.beginPath(); ctx.moveTo(x + width * .5, y + h*.012); ctx.lineTo(x + width * .5, y + height - h*.012); ctx.stroke();
  };
  // Paint glass first, then a narrow shell border; fixed window positions make cuts feel like one vehicle.
  const windowWidth = w * (isVert ? .235 : .21);
  drawWindow(w * .035, windowWidth, -1);
  drawWindow(w * (1 - .035) - windowWidth, windowWidth, 1);

  // Rear wall, route display and emergency hammer lock the stage centre without competing with the performers.
  const rearW = w * (isVert ? .25 : .19);
  const rearX = w * .5 - rearW * .5;
  const rearY = h * .17;
  ctx.fillStyle = dark ? '#243b50' : '#8daebc'; ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2, unit * 3);
  ctx.beginPath(); ctx.roundRect(rearX, rearY, rearW, h * .26, 8 * unit); ctx.fill(); ctx.stroke();
  ctx.fillStyle = dark ? '#07111d' : '#345464'; ctx.beginPath(); ctx.roundRect(rearX + rearW*.11, rearY + h*.035, rearW*.78, h*.052, 4*unit); ctx.fill();
  ctx.fillStyle = dark ? '#f6ca46' : '#fff1a2'; ctx.font = `800 ${Math.max(9, Math.round(Math.min(w,h)*.020))}px "JetBrains Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(dark ? 'NOCNY 03:42' : 'PĘTLA 06:00', w*.5, rearY+h*.061, rearW*.72);
  ctx.fillStyle = '#c83c35'; ctx.strokeStyle = '#6d2925'; ctx.lineWidth = Math.max(1.3, unit*1.8); ctx.beginPath(); ctx.roundRect(w*.708, h*.305, w*.030, h*.058, 3*unit); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff0ce'; ctx.fillRect(w*.718, h*.318, w*.010, h*.019);

  // Plane B: two upholstered seat banks. Their backs stay behind the cast; bottom cushions make every bus shot physically seated.
  const drawSeatBank = (side: -1 | 1) => {
    const bankW = w * (isVert ? .225 : .205);
    const bankX = side < 0 ? w * .015 : w - w*.015 - bankW;
    const bankY = h * .495;
    const bankH = floorY - bankY + h * .018;
    ctx.fillStyle = 'rgba(7,15,23,.19)'; ctx.beginPath(); ctx.ellipse(bankX+bankW*.5, floorY+h*.018, bankW*.58, h*.025, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = seatShell; ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2.4, unit*3.3);
    ctx.beginPath(); ctx.roundRect(bankX, bankY, bankW, bankH, [10*unit,10*unit,3*unit,3*unit]); ctx.fill(); ctx.stroke();
    const cushion = ctx.createLinearGradient(0,bankY,0,floorY);
    cushion.addColorStop(0,seatTop); cushion.addColorStop(1,seatBottom);
    ctx.fillStyle=cushion; ctx.beginPath(); ctx.roundRect(bankX+bankW*.075,bankY+h*.018,bankW*.85,bankH*.67,[7*unit,7*unit,3*unit,3*unit]);ctx.fill();
    ctx.strokeStyle=dark?'rgba(216,239,251,.23)':'rgba(243,251,254,.42)';ctx.lineWidth=Math.max(1,unit*1.35);
    for(let seam=1;seam<=2;seam++){const xx=bankX+bankW*(seam/3);ctx.beginPath();ctx.moveTo(xx,bankY+h*.035);ctx.lineTo(xx,bankY+bankH*.62);ctx.stroke();}
    ctx.beginPath();ctx.moveTo(bankX+bankW*.11,bankY+bankH*.42);ctx.lineTo(bankX+bankW*.89,bankY+bankH*.42);ctx.stroke();
    ctx.fillStyle=dark?'rgba(6,15,23,.32)':'rgba(12,31,42,.17)';ctx.fillRect(bankX+bankW*.08,bankY+bankH*.69,bankW*.84,bankH*.19);
    // Small armrests establish the seat orientation without any 3D perspective trick.
    ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(5,unit*7);[.08,.92].forEach((ratio)=>{const ax=bankX+bankW*ratio;ctx.beginPath();ctx.moveTo(ax,bankY+bankH*.35);ctx.lineTo(ax,bankY+bankH*.72);ctx.stroke();});
  };
  drawSeatBank(-1); drawSeatBank(1);

  // Plane B floor: a simple illustrated rubber aisle whose seams converge only lightly, matching Sushi's floor grammar.
  ctx.fillStyle = dark ? '#192c3b' : '#65808b'; ctx.beginPath(); ctx.moveTo(w*.245,h*.52);ctx.lineTo(w*.755,h*.52);ctx.lineTo(w*.82,floorY+h*.20);ctx.lineTo(w*.18,floorY+h*.20);ctx.closePath();ctx.fill();
  ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,unit*2.7);ctx.stroke();
  ctx.strokeStyle=dark?'rgba(206,231,244,.18)':'rgba(252,255,255,.38)';ctx.lineWidth=Math.max(1,unit*1.25);
  for(let row=1;row<5;row++){const t=row/5;const yy=h*.52+(floorY-h*.52)*t;ctx.beginPath();ctx.moveTo(w*(.245-t*.06),yy);ctx.lineTo(w*(.755+t*.06),yy);ctx.stroke();}

  // Plane B rails and loops: fixed comic construction lines, not a separate dynamic overlay.
  ctx.strokeStyle='#79600f';ctx.lineWidth=Math.max(7,unit*9);[[.255,.115,.255,floorY],[.745,.115,.745,floorY],[.11,.115,.89,.115]].forEach(([x1,y1,x2,y2])=>{ctx.beginPath();ctx.moveTo(w*x1,h*y1);ctx.lineTo(w*x2,h*y2);ctx.stroke();});
  ctx.strokeStyle=rail;ctx.lineWidth=Math.max(3.8,unit*5.2);[[.255,.115,.255,floorY],[.745,.115,.745,floorY],[.11,.115,.89,.115]].forEach(([x1,y1,x2,y2])=>{ctx.beginPath();ctx.moveTo(w*x1,h*y1);ctx.lineTo(w*x2,h*y2);ctx.stroke();});
  [0.34,.45,.55,.66].forEach((x,index)=>{const sway=Math.sin(time*1.75+index)*w*.003;ctx.strokeStyle='#79600f';ctx.lineWidth=Math.max(3.4,unit*4.5);ctx.beginPath();ctx.moveTo(w*x,h*.12);ctx.lineTo(w*x+sway,h*.19);ctx.stroke();ctx.strokeStyle=rail;ctx.lineWidth=Math.max(2,unit*2.7);ctx.beginPath();ctx.ellipse(w*x+sway,h*.217,w*.014,h*.030,0,0,Math.PI*2);ctx.stroke();});

  // Validators are recurring physical set props placed at the edge of the playing lane.
  [0.285,.715].forEach((x,index)=>{const pw=w*(isVert?.065:.052),ph=h*.125,py=floorY-ph*.73;ctx.fillStyle=dark?'#263d50':'#496673';ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(1.8,unit*2.6);ctx.beginPath();ctx.roundRect(w*x-pw*.5,py,pw,ph,5*unit);ctx.fill();ctx.stroke();ctx.fillStyle='#0d1720';ctx.beginPath();ctx.roundRect(w*x-pw*.27,py+ph*.14,pw*.54,ph*.25,3*unit);ctx.fill();ctx.fillStyle=Math.sin(time*3.4+index)>0?'#76e08f':'#f1bf38';ctx.beginPath();ctx.arc(w*x,py+ph*.265,Math.max(2.5,pw*.08),0,Math.PI*2);ctx.fill();});

  // Only lighting/ceremonial details vary per shot; the actual bus geometry remains identical across the episode.
  if (variant === 'night-party') {
    ['rgba(218,74,108,.11)','rgba(76,163,226,.10)','rgba(246,192,69,.10)'].forEach((color,index)=>{ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(w*(.34+index*.16),floorY+h*.04,w*.12,h*.035,0,0,Math.PI*2);ctx.fill();});
  }
  if (variant === 'dawn-dizzy') { ctx.fillStyle='rgba(255,247,212,.12)';ctx.beginPath();ctx.ellipse(w*.5,floorY+h*.055,w*.17,h*.028,0,0,Math.PI*2);ctx.fill(); }
  if (variant === 'dawn-fight') { const flash=.045+.035*(.5+.5*Math.sin(time*5));ctx.fillStyle=`rgba(226,69,52,${flash.toFixed(3)})`;ctx.fillRect(0,h*.115,w,floorY-h*.115); }
  if (variant === 'dawn-ceremony') { ctx.fillStyle='rgba(100,30,41,.64)';ctx.strokeStyle='#d9ae39';ctx.lineWidth=Math.max(1.2,unit*1.8);[[.12,.115,.20],[.88,.115,.80]].forEach(([x,y,tip])=>{ctx.beginPath();ctx.moveTo(w*x,h*y);ctx.lineTo(w*tip,h*.22);ctx.lineTo(w*x,h*.20);ctx.closePath();ctx.fill();ctx.stroke();}); }
  ctx.restore();
}

function drawMmaKebabStreetScenery(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, variant: MmaSetVariant) {
  const isVert = h > w;
  const unit = Math.min(w, h) / 720;
  const floorY = h * (isVert ? 0.755 : 0.775);
  const stroke = '#1b1720';
  // Soft late-afternoon Kraków block: it has depth, weather and a visible story destination.
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0, '#5c86b8');
  sky.addColorStop(0.50, '#e7b879');
  sky.addColorStop(1, '#f6d39c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY);
  const sun = ctx.createRadialGradient(w*.19, h*.20, 4, w*.19, h*.20, Math.min(w,h)*.28);
  sun.addColorStop(0, 'rgba(255,237,166,.66)'); sun.addColorStop(1, 'rgba(255,237,166,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, w, floorY);

  // The surrounding blokowisko recedes behind the kebab kiosk: balconies, cables and lived-in windows.
  const drawBlock = (x: number, y: number, bw: number, bh: number, col: string, rows: number) => {
    ctx.fillStyle = col; ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1.6, unit*2.2);
    ctx.fillRect(x,y,bw,bh); ctx.strokeRect(x,y,bw,bh);
    ctx.fillStyle = 'rgba(43,47,57,.30)'; ctx.fillRect(x+bw*.03,y+bw*.03,bw*.07,bh*.94);
    for(let r=0;r<rows;r++) for(let c=0;c<2;c++){
      const wx=x+bw*(.20+c*.39), wy=y+bh*(.10+r*(.76/rows));
      ctx.fillStyle = (r+c)%3===0 ? '#ffd875' : '#45546a';
      ctx.fillRect(wx,wy,bw*.18,bh*.10);
      ctx.strokeStyle='rgba(28,30,36,.45)';ctx.lineWidth=Math.max(1,unit*1.1);ctx.strokeRect(wx,wy,bw*.18,bh*.10);
      if(r%2===0){ctx.strokeStyle='rgba(29,35,44,.55)';ctx.beginPath();ctx.moveTo(wx-bw*.04,wy+bh*.125);ctx.lineTo(wx+bw*.25,wy+bh*.125);ctx.stroke();}
    }
  };
  drawBlock(-w*.05,h*.20,w*.26,h*.56,'#7a726e',4);
  drawBlock(w*.74,h*.10,w*.31,h*.665,'#8a755f',5);
  drawBlock(w*.19,h*.34,w*.14,h*.43,'#a18e78',3);
  // Rooftop aerials and crossing utility wires add a uniquely Polish street silhouette.
  ctx.strokeStyle='rgba(35,30,32,.72)';ctx.lineWidth=Math.max(1.5,unit*1.9);
  [[.06,.18,.19,.10],[.86,.10,.90,.035],[.24,.33,.30,.25]].forEach(([x1,y1,x2,y2])=>{ctx.beginPath();ctx.moveTo(w*x1,h*y1);ctx.lineTo(w*x2,h*y2);ctx.stroke();});
  ctx.lineWidth=Math.max(1,unit*1.3);
  [0.02,.36,.69,1.02].forEach((x,i)=>{ctx.beginPath();ctx.moveTo(w*x,h*(.20+i%2*.055));ctx.quadraticCurveTo(w*.5,h*(.28+i%2*.03),w*(1-x),h*(.22+(i+1)%2*.05));ctx.stroke();});

  // Kebab corner building: designed as a small illustrated set, with an open serving window and actual interior, not an image plate.
  const bx=w*(isVert?.13:.29), bw=w*(isVert?.74:.47), by=h*(isVert?.275:.24), bh=floorY-by;
  const side=w*(isVert?.035:.045);
  ctx.fillStyle='#7a3d22';ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,unit*3);
  ctx.beginPath();ctx.moveTo(bx+bw,by);ctx.lineTo(bx+bw+side,by+h*.032);ctx.lineTo(bx+bw+side,floorY);ctx.lineTo(bx+bw,floorY);ctx.closePath();ctx.fill();ctx.stroke();
  const facade=ctx.createLinearGradient(bx,by,bx,bx+bw);facade.addColorStop(0,'#d08a43');facade.addColorStop(.5,'#b96630');facade.addColorStop(1,'#8e4428');
  ctx.fillStyle=facade;ctx.fillRect(bx,by,bw,bh);ctx.strokeRect(bx,by,bw,bh);
  // Upper cracked plaster and two tiny apartments sell building scale.
  ctx.fillStyle='rgba(250,205,144,.16)';ctx.fillRect(bx+bw*.05,by+h*.045,bw*.90,h*.075);
  ctx.strokeStyle='rgba(71,41,32,.34)';ctx.lineWidth=Math.max(1,unit*1.3);
  for(let i=0;i<4;i++){const x=bx+bw*(.13+i*.22);ctx.beginPath();ctx.moveTo(x,by+h*.055);ctx.lineTo(x+bw*.08,by+h*.075);ctx.lineTo(x+bw*.04,by+h*.10);ctx.stroke();}
  // Sign, deliberately high above character heads.
  const signX=bx-bw*.035,signY=by+h*.065,signW=bw*1.07,signH=h*.115;
  ctx.fillStyle='#f5c13d';ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(3,unit*4);ctx.beginPath();ctx.roundRect(signX,signY,signW,signH,7*unit);ctx.fill();ctx.stroke();
  ctx.fillStyle='#a52020';ctx.font=`900 ${Math.round(Math.min(signH*.51,signW*.15))}px "Fredoka", sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('KEBAB  •  24H',signX+signW*.5,signY+signH*.51,signW*.86);
  // Crown-like city logo and small animated OPEN dot stay in the set rather than as stickers.
  ctx.fillStyle='#182030';ctx.beginPath();ctx.arc(signX+signW*.09,signY+signH*.5,signH*.13,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=Math.sin(time*3)>0?'#7ee787':'#f36b47';ctx.beginPath();ctx.arc(signX+signW*.90,signY+signH*.50,signH*.075,0,Math.PI*2);ctx.fill();

  const awY=signY+signH+h*.012,awH=h*.068;
  for(let i=0;i<8;i++){ctx.fillStyle=i%2?'#f3bd35':'#bd3425';ctx.fillRect(bx-bw*.02+i*(bw*1.04/8),awY,bw*1.04/8,awH);}
  ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,unit*2.7);ctx.strokeRect(bx-bw*.02,awY,bw*1.04,awH);
  // Warm shop window with meat spit, prep counter, sauce bottles and rising steam.
  const wx=bx+bw*.09,wy=awY+awH+h*.032,ww=bw*.55,wh=h*.285;
  const shop=ctx.createLinearGradient(0,wy,0,wy+wh);shop.addColorStop(0,'#ffe5a4');shop.addColorStop(1,'#d67532');ctx.fillStyle=shop;ctx.fillRect(wx,wy,ww,wh);ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,unit*3);ctx.strokeRect(wx,wy,ww,wh);
  ctx.fillStyle='#4c2a1c';ctx.fillRect(wx,wy+wh*.69,ww,wh*.31);
  ctx.fillStyle='#cf6a2d';ctx.beginPath();ctx.ellipse(wx+ww*.66,wy+wh*.51,ww*.105,wh*.30,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=stroke;ctx.stroke();
  ctx.strokeStyle='#313035';ctx.lineWidth=Math.max(2,unit*2.5);ctx.beginPath();ctx.moveTo(wx+ww*.66,wy+wh*.11);ctx.lineTo(wx+ww*.66,wy+wh*.86);ctx.stroke();
  // Layered meat bands.
  ctx.strokeStyle='rgba(91,39,25,.60)';ctx.lineWidth=Math.max(2,unit*2);for(let i=0;i<5;i++){const yy=wy+wh*(.30+i*.095);ctx.beginPath();ctx.moveTo(wx+ww*.58,yy);ctx.quadraticCurveTo(wx+ww*.66+Math.sin(time*2+i)*ww*.018,yy+wh*.035,wx+ww*.75,yy);ctx.stroke();}
  // Pitas / sauce bottles along the prep shelf.
  [0.10,.21,.33].forEach((p,i)=>{ctx.fillStyle=i===1?'#d93e2d':'#f5d871';ctx.beginPath();ctx.roundRect(wx+ww*p,wy+wh*.53,ww*.065,wh*.12,3*unit);ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(1,unit*1.5);ctx.stroke();});
  ctx.strokeStyle='rgba(255,252,225,.74)';ctx.lineWidth=Math.max(1.4,unit*2);[.50,.68].forEach((p,i)=>{const sx=wx+ww*p, s=Math.sin(time*2.2+i)*ww*.02;ctx.beginPath();ctx.moveTo(sx,wy+wh*.22);ctx.quadraticCurveTo(sx+s,wy+wh*.06,sx-s*.4,wy-h*.045);ctx.stroke();});
  // Customer door and simple chalkboard menu at the street edge.
  const dx=bx+bw*.72,dw=bw*.18;ctx.fillStyle='#27363b';ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,unit*2.8);ctx.fillRect(dx,wy,dw,floorY-wy);ctx.strokeRect(dx,wy,dw,floorY-wy);ctx.fillStyle='rgba(170,226,229,.28)';ctx.fillRect(dx+dw*.13,wy+h*.025,dw*.74,h*.16);ctx.fillStyle='#f1c34f';ctx.fillRect(dx+dw*.52,wy+h*.29,dw*.15,h*.018);
  const menuX=bx-bw*.10,menuY=floorY-h*.18,menuW=bw*.16,menuH=h*.17;ctx.fillStyle='#25312f';ctx.strokeStyle='#9d6635';ctx.lineWidth=Math.max(2,unit*2.5);ctx.beginPath();ctx.roundRect(menuX,menuY,menuW,menuH,4*unit);ctx.fill();ctx.stroke();ctx.fillStyle='#f3e2a2';ctx.font=`800 ${Math.max(8,Math.round(menuW*.16))}px "Space Grotesk", sans-serif`;ctx.textAlign='center';ctx.fillText('ROLLO',menuX+menuW*.5,menuY+menuH*.31,menuW*.8);ctx.fillText('OSTRE',menuX+menuW*.5,menuY+menuH*.59,menuW*.8);ctx.fillText('14 zł',menuX+menuW*.5,menuY+menuH*.82,menuW*.8);
  ctx.strokeStyle='#584231';ctx.lineWidth=Math.max(2,unit*2.2);ctx.beginPath();ctx.moveTo(menuX+menuW*.27,menuY+menuH);ctx.lineTo(menuX+menuW*.18,floorY);ctx.moveTo(menuX+menuW*.73,menuY+menuH);ctx.lineTo(menuX+menuW*.82,floorY);ctx.stroke();

  // Cobblestone pavement is reflected with the shop's warm light and framed by curb/street furniture.
  drawPerspectiveFloor(ctx,w,h,floorY,'#77706c','#4e4a4c','rgba(34,29,30,.34)',10,5);
  const spill=ctx.createRadialGradient(bx+bw*.42,floorY+h*.045,4,bx+bw*.42,floorY+h*.045,bw*.62);spill.addColorStop(0,'rgba(255,203,99,.32)');spill.addColorStop(1,'rgba(255,203,99,0)');ctx.fillStyle=spill;ctx.fillRect(0,floorY-h*.08,w,h-floorY+h*.08);
  ctx.fillStyle='#34404a';ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,unit*2.3);ctx.beginPath();ctx.roundRect(w*.055,floorY-h*.105,w*.075,h*.115,5*unit);ctx.fill();ctx.stroke();ctx.fillStyle='#1d2429';ctx.fillRect(w*.063,floorY-h*.13,w*.059,h*.025);
  ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,unit*2.5);ctx.beginPath();ctx.moveTo(0,floorY);ctx.lineTo(w,floorY);ctx.stroke();

  // Four ending-shot variants make the location evolve from arrival to the author credit.
  if (variant === 'kebab-arrival') {
    ctx.strokeStyle = 'rgba(255,234,164,.62)'; ctx.lineWidth = Math.max(1.5, 2.2 * unit); ctx.setLineDash([6*unit, 6*unit]);
    ctx.beginPath(); ctx.moveTo(w*.18, floorY-h*.015); ctx.lineTo(bx+bw*.38, floorY-h*.015); ctx.stroke(); ctx.setLineDash([]);
  }
  if (variant === 'kebab-service') {
    // A modest queue rail and a warmer interior reflection tighten the meal-reveal framing.
    ctx.strokeStyle = '#3d4348'; ctx.lineWidth = Math.max(2.5, 3.6 * unit);
    ctx.beginPath(); ctx.moveTo(bx+bw*.70, floorY); ctx.lineTo(bx+bw*.70, floorY-h*.09); ctx.lineTo(bx+bw*.86, floorY-h*.09); ctx.stroke();
    const windowGlow=ctx.createRadialGradient(wx+ww*.48,wy+wh*.52,4,wx+ww*.48,wy+wh*.52,ww*.72);
    windowGlow.addColorStop(0,'rgba(255,233,167,.17)');windowGlow.addColorStop(1,'rgba(255,233,167,0)');ctx.fillStyle=windowGlow;ctx.fillRect(wx-ww*.16,wy-wh*.16,ww*1.32,wh*1.34);
  }
  if (variant === 'kebab-victory') {
    // Short outdoor festoon, attached to buildings, not free-floating confetti.
    ctx.strokeStyle='rgba(53,42,35,.72)';ctx.lineWidth=Math.max(1,1.5*unit);ctx.beginPath();ctx.moveTo(w*.05,h*.18);ctx.quadraticCurveTo(w*.5,h*.27,w*.95,h*.16);ctx.stroke();
    [0.18,.32,.47,.61,.76].forEach((x,i)=>{ctx.fillStyle=i%2?'#f3c23d':'#bf4330';ctx.beginPath();ctx.moveTo(w*x,h*(.22+Math.sin(i)*.012));ctx.lineTo(w*(x+.015),h*.255);ctx.lineTo(w*(x+.03),h*(.22+Math.sin(i)*.012));ctx.closePath();ctx.fill();});
  }
  if (variant === 'kebab-credit') {
    // Quieter end frame: lower the visual temperature with an amber vignette, leaving subtitles/credit space untouched.
    const endG=ctx.createRadialGradient(w*.50,h*.47,w*.12,w*.50,h*.50,Math.hypot(w,h)*.55);
    endG.addColorStop(0,'rgba(255,214,134,0)');endG.addColorStop(1,'rgba(40,29,29,.22)');ctx.fillStyle=endG;ctx.fillRect(0,0,w,h);
  }
}

/**
 * Foreground transit furniture for the authored MMA set. Unlike a decorative overlay, it occludes the lower edges of the cast
 * and gives the aisle a near plane—the same depth grammar used by Sushi's booth/table foreground.
 */
function drawMmaBusForeground(ctx: CanvasRenderingContext2D, scene: Scene, w: number, h: number, time: number) {
  if (!isMmaBusShot(scene)) return;
  if (scene.id === 'mma05-odpływa') return; // This shot already owns a dedicated foreground seat cushion in its direction layer.
  const isVert = h > w;
  const unit = Math.min(w, h) / 720;
  const dark = scene.background === 'room-bus-night';
  const y = h * (isVert ? 0.735 : 0.755);
  const seatW = w * (isVert ? 0.17 : 0.145);
  const seatH = h * (isVert ? 0.17 : 0.19);
  const shell = dark ? '#07121f' : '#132534';
  const cushion = dark ? '#173e62' : '#2d6689';
  const stroke = dark ? '#050b14' : '#10202d';

  ctx.save();
  ctx.lineJoin = 'round';
  // Near seats establish a foreground plane but keep the central fight lane and subtitle lane entirely open.
  [-1, 1].forEach((side) => {
    const x = side < 0 ? -seatW * 0.26 : w - seatW * 0.74;
    ctx.fillStyle = 'rgba(5, 12, 20, 0.26)';
    ctx.beginPath(); ctx.ellipse(x + seatW * 0.5, y + seatH * 1.03, seatW * 0.60, seatH * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shell; ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2.2, unit * 3.2);
    ctx.beginPath(); ctx.roundRect(x, y, seatW, seatH, [12 * unit, 12 * unit, 2 * unit, 2 * unit]); ctx.fill(); ctx.stroke();
    const grad = ctx.createLinearGradient(x, y, x, y + seatH);
    grad.addColorStop(0, cushion); grad.addColorStop(1, dark ? '#0d2843' : '#1d4b69');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(x + seatW * .10, y + seatH * .10, seatW * .80, seatH * .67, [8 * unit, 8 * unit, 2 * unit, 2 * unit]); ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(194,231,250,.24)' : 'rgba(239,250,255,.34)'; ctx.lineWidth = Math.max(1, unit * 1.5);
    for (let row = 1; row <= 2; row++) { ctx.beginPath(); ctx.moveTo(x + seatW * .18, y + seatH * (.20 + row * .17)); ctx.lineTo(x + seatW * .82, y + seatH * (.20 + row * .17)); ctx.stroke(); }
  });

  // A close vertical pole on each edge parallax-locks the near seats to the vehicle, not the characters.
  [-1, 1].forEach((side) => {
    const px = side < 0 ? w * .055 : w * .945;
    const sway = Math.sin(time * 1.85 + side) * w * .002;
    ctx.strokeStyle = '#72550d'; ctx.lineWidth = Math.max(7, unit * 9);
    ctx.beginPath(); ctx.moveTo(px + sway, h * .11); ctx.lineTo(px + sway, h); ctx.stroke();
    ctx.strokeStyle = '#e6b92c'; ctx.lineWidth = Math.max(3.5, unit * 5.3);
    ctx.beginPath(); ctx.moveTo(px + sway, h * .11); ctx.lineTo(px + sway, h); ctx.stroke();
  });

  // During the ring chapter, a low cable between validators is visible in the front plane; it frames feet without crossing the action.
  if (['mma08-ring', 'mma09-bójka', 'mma10-kasowniki', 'mma14-tryb-przetrwania', 'mma15-lewy-prawy', 'mma16-nokaut', 'mma17-bilet-po-kontroli'].includes(scene.id)) {
    const cableY = h * (isVert ? .777 : .798);
    ctx.strokeStyle = 'rgba(232,185,33,.70)'; ctx.lineWidth = Math.max(1.4, unit * 2.1);
    ctx.beginPath(); ctx.moveTo(w * .17, cableY); ctx.quadraticCurveTo(w*.5, cableY + h*.012, w*.83, cableY); ctx.stroke();
  }
  ctx.restore();
}

function drawMmaScenicBackdrop(ctx: CanvasRenderingContext2D, scene: Scene, w: number, h: number, time: number) {
  const plan = getMmaShotPlan(scene.id);
  const variant = plan?.set ?? 'flat-hook';
  if (scene.background === 'room-bus-night') {
    drawMmaBusInterior2D(ctx, w, h, time, 'night', variant);
  } else if (scene.background === 'room-bus-morning') {
    drawMmaBusInterior2D(ctx, w, h, time, 'morning', variant);
  } else if (scene.background === 'room-sushi-street') {
    drawMmaKebabStreetScenery(ctx, w, h, time, variant);
  } else {
    drawBackground(ctx, scene.background, w, h, time, scene.customBgColor, scene.customBgImageId);
  }
}

type SpiderStoryBeat = { x: number; y: number; scale: number; anchorX: number };

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const easeInOut = (value: number) => {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/** Block the split spider story against the man's face, not an unrelated screen slot. */
export function getSpiderStoryBeat(sceneId: string, time: number, w: number, h: number,
  man: { x: number; y: number; scale: number; heightScale: number }): SpiderStoryBeat | null {
  const descentIds = ['sc-1796834207697', 'sc-1796834407026', 'sc-1796834490394', 'spider-lopata-01-narrator-arrival'];
  const hoverIds = ['sc-1796834305898', 'sc-1796834321282', 'sc-1796834420129', 'sc-1796834499554', 'sc-1796834531857', 'spider-lopata-02-man-no', 'spider-lopata-05-man-no-shovel', 'spider-lopata-08-man-yes'];
  const returnIds = ['spider-lopata-03-narrator-corner-one', 'spider-lopata-06-narrator-corner-two', 'spider-lopata-09-narrator-corner-final'];
  const cornerIds = ['spider-lopata-04-narrator-day-two', 'spider-lopata-07-narrator-day-three'];
  let towardFace: number;
  if (descentIds.includes(sceneId)) towardFace = easeInOut(time / 1.15);
  else if (hoverIds.includes(sceneId)) towardFace = 1;
  else if (returnIds.includes(sceneId)) towardFace = 1 - easeInOut(time / 1.12);
  else if (cornerIds.includes(sceneId)) towardFace = 0;
  else return null;
  // Notatka twórcy: „pajączka nie widać”. Wcześniejsza skala 0.25 dawała
  // ~20 px na 960 px kadru i pająk ginął przy policzku mężczyzny. Zostawiamy
  // go przy twarzy, ale większego i odsuniętego na zewnątrz sylwetki.
  const scale = man.scale * 0.42;
  const faceX = man.x + 96 * man.scale;
  // Spider's drawing origin is at its feet; its body centre is above that origin.
  const faceY = man.y - 248 * man.heightScale * 0.68 * man.scale + 52 * 1.08 * scale * 0.9;
  const cornerX = w * 0.84;
  const cornerY = h * 0.19;
  const x = cornerX + (faceX - cornerX) * towardFace;
  const y = cornerY + (faceY - cornerY) * towardFace;
  return { x, y, scale, anchorX: x };
}

/** Draw silk in the same camera layer as the spider, attached to the top of its body. */
function drawSpiderStoryThread(ctx: CanvasRenderingContext2D, beat: SpiderStoryBeat, spider: CharacterConfig, w: number, h: number, time: number, phaseOffset: number, isSpeaking: boolean, emotion: Emotion) {
  const unit = Math.min(w, h) / 720;
  const bodyUnit = beat.scale * spider.widthScale;
  const t = time + phaseOffset;
  const panic = emotion === 'panic' || emotion === 'shock';
  const wiggle = (panic ? Math.sin(t * 20) * 4.5 : Math.sin(t * 4.1) * 1.15) * bodyUnit;
  const bob = (isSpeaking ? -Math.abs(Math.sin(t * 8.4)) * 4 : Math.sin(t * 2.25) * 1.6) * bodyUnit;
  const endY = beat.y + bob - 52 * bodyUnit * 1.96;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 245, 255, 0.95)';
  ctx.lineWidth = Math.max(1.2, 2.2 * unit);
  ctx.beginPath();
  ctx.moveTo(beat.anchorX, 0);
  ctx.lineTo(beat.x + wiggle, endY);
  ctx.stroke();
  ctx.restore();
}

// ============================================================
// RENDER SINGLE SCENE FRAME (3-layer 2.5D parallax: BG -> Characters -> Foreground!)
// ============================================================
/**
 * Scena 6 — chwyt wajchy WŁASNĄ ręką bohatera.
 *
 * Gałka żyje w warstwie scenografii (paralaksa 0,9) i jeździ z kamerą, więc
 * przeliczamy jej pozycję na piksele kadru, a potem na układ lokalny postaci.
 * `drawCharacter` rysuje wtedy rękę od barku do gałki, a nie doklejone
 * przedramię z innego zestawu kolorów.
 */
function krakowLeverGrabLocal(
  sceneId: string,
  charId: string,
  w: number,
  h: number,
  dur: number,
  sceneTime: number,
  layerCam: { zoom: number; camX: number; camY: number },
  visual: { x: number; y: number; scale: number; rotation: number; flipX: boolean }
) {
  if (sceneId !== 'krakow-06-wajcha' || charId !== 'krakow-andrzej') return null;
  const knob = krakowLeverKnob(
    w,
    h,
    Math.min(w, h),
    Math.min(1, sceneTime / Math.max(0.4, dur)),
    krakowSlotLayout(w, h)
  );
  // Ta sama transformacja, co `applyCamera(0.9)` w warstwie scenografii.
  const { zoom, camX, camY } = layerCam;
  const z = zoom === 1 && camX === 0 && camY === 0 ? 1 : Math.max(zoom, 1 + (zoom - 1) * 0.9 + 0.025);
  const screenX = w / 2 + (knob.x - w / 2) * z + camX * 0.9;
  const screenY = h / 2 + (knob.y - h / 2) * z + camY * 0.9;
  // Świat -> lokalnie: odjęcie pozycji, obrót w drugą stronę, podział przez skalę.
  const dx = screenX - visual.x;
  const dy = screenY - visual.y;
  const a = -visual.rotation;
  const rx = dx * Math.cos(a) - dy * Math.sin(a);
  const ry = dx * Math.sin(a) + dy * Math.cos(a);
  const sgn = visual.flipX ? -1 : 1;
  const lx = (rx / visual.scale) * sgn;
  const ly = ry / visual.scale;
  // Łokieć: w połowie drogi bark -> gałka, lekko w dół (naturalne zgięcie).
  // Wcześniej stał na sztywno z boku i ramię okrążało twarz.
  const H = 248 * 0.94;
  const hw = (196 * 0.95) / 2;
  const shLx = hw * 0.82;
  const shLy = -H * 0.36 + 2;
  return {
    reach: {
      lx,
      ly,
      bringFront: true,
      elbow: { lx: (shLx + lx) / 2 + hw * 0.1 * sgn, ly: (shLy + ly) / 2 + H * 0.06 },
    },
    knobRadius: knob.radius,
  };
}

/**
 * Kraków 03 — bohater sięga **własną** ręką do kieszeni i wyciąga monety.
 *
 * Wcześniej scena miała doklejone przedramię i dłoń rysowane w warstwie
 * scenografii: wychodziła z tego trzecia ręka (i w innym odcieniu skóry),
 * która zasłaniała twarz. Teraz cel dłoni podajemy do `drawCharacter`
 * (`handTargetOverride`), więc rysuje ją ta sama funkcja, co resztę ciała.
 *
 * Współrzędne są lokalne (0,0 = stopy postaci, jednostka = piksel przy skali 1).
 */
function krakowPocketReach(t: number, char: CharacterConfig) {
  const W = 196 * char.widthScale;
  const H = 248 * char.heightScale;
  const hw = W / 2;
  const smooth = (a: number, b: number, v: number) => {
    const x = Math.max(0, Math.min(1, (v - a) / Math.max(0.0001, b - a)));
    return x * x * (3 - 2 * x);
  };
  // Kieszeń przy bocznym szwie spodni (po stronie ręki z `handTargetOverride`).
  const pocketX = hw * 0.6;
  const pocketY = -H * 0.165;
  const reach = smooth(0.02, 0.2, t);
  const dig = Math.sin(Math.max(0, Math.min(1, (t - 0.16) / 0.14)) * Math.PI) * hw * 0.07;
  const lift = smooth(0.3, 0.5, t);
  const idleX = hw * 1.06;
  const idleY = -H * 0.2;
  let lx = idleX + (pocketX + dig - idleX) * reach;
  let ly = idleY + (pocketY - idleY) * reach;
  // Ręka wyjeżdża z monetami W BOK (nie przed twarz) — na tle nocnego nieba
  // błyszczące monety są czytelne, a dłoń nie zasłania mimiki.
  lx += (hw * 1.52 - lx) * lift;
  ly += (-H * 0.235 - ly) * lift;
  return { lx, ly, lift, pocketX, pocketY, bringFront: true };
}

/**
 * Kieszeń + monety w dłoni. Rysowane PO postaci, bo kieszeń musi leżeć
 * na jej spodniach, a monety w dłoni — przed tułowiem.
 */
function drawKrakowPocketCoins(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  char: CharacterConfig,
  opts: Parameters<typeof getCharacterHandPosition>[1],
  reach: { lift: number; pocketX: number; pocketY: number },
  flipX: boolean
) {
  const u = Math.min(w, h) / 720;
  const sign = flipX ? -1 : 1;
  const scale = opts.scale ?? 1;
  // 1. Kieszeń: rozcięcie + szew na udzie.
  const px = opts.x + sign * reach.pocketX * scale;
  const py = opts.y + reach.pocketY * scale;
  const k = 34 * u * Math.max(0.8, scale);
  const pocketW = k * 1.7;
  const pocketH = k * 0.9;
  const lipH = Math.max(4, k * 0.26);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(sign * -0.08);
  ctx.lineJoin = 'round';
  // Kieszeń: ciemniejszy mieszek + jasna warga. Warga idzie PO dłoni, więc
  // ręka naprawdę znika w kieszeni, zamiast leżeć na spodniach.
  const pouch = () => {
    ctx.beginPath();
    ctx.roundRect(-pocketW / 2, -lipH * 0.4, pocketW, pocketH, [lipH * 0.4, lipH * 0.4, pocketW * 0.26, pocketW * 0.26]);
    ctx.fillStyle = 'rgba(20,24,30,0.35)';
    ctx.fill();
  };
  pouch();
  ctx.beginPath();
  ctx.roundRect(-pocketW / 2, -lipH * 0.9, pocketW, lipH, lipH * 0.5);
  ctx.fillStyle = '#aab0ba';
  ctx.fill();
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.max(2, k * 0.09);
  ctx.stroke();
  // Nity w narożnikach wargi — czytają się jako kieszeń spodni.
  ctx.fillStyle = 'rgba(14,20,26,0.5)';
  for (const dx of [-pocketW * 0.32, pocketW * 0.32]) {
    ctx.beginPath();
    ctx.arc(dx, -lipH * 0.4, Math.max(1.4, k * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Monety w dłoni — dopiero gdy ręka wychodzi z kieszeni.
  const show = Math.max(0, Math.min(1, (reach.lift - 0.08) / 0.5));
  if (show <= 0.01) return;
  const hand = getCharacterHandPosition(char, opts);
  const handR = 11 * scale;
  const coinW = Math.max(26 * u, 196 * char.widthScale * 0.44 * scale);
  ctx.save();
  ctx.globalAlpha = Math.min(1, show * 1.5);
  const drift = Math.sin((opts.time ?? 0) * 1.7) * handR * 0.08;
  // Najpierw 50 gr (z tyłu), na wierzchu dwuzłotówka — narrator mówi
  // „dwa złote i pięćdziesiąt groszy”, więc dwuzłotówka ma być czytelna.
  paintKrakowPhoto(
    ctx,
    '/assets/krakow/moneta-50gr.png',
    hand.x - sign * handR * 1.45,
    hand.y - handR * 2.2 + drift * 0.6,
    coinW * 0.8,
    sign * 0.26
  );
  const painted = paintKrakowPhoto(
    ctx,
    '/assets/krakow/moneta-2zl.png',
    hand.x + sign * handR * 0.55,
    hand.y - handR * 1.15 + drift,
    coinW,
    sign * -0.14
  );
  if (!painted) {
    // Zapas: dwa czyste, bimetaliczne krążki (żadnych „gąbek”).
    const drawCoin = (cx: number, cy: number, r: number, ring: string, ringEdge: string, core: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = ring;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, r * 0.16);
      ctx.strokeStyle = ringEdge;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
      ctx.fillStyle = core;
      ctx.fill();
    };
    drawCoin(hand.x - sign * handR * 1.0, hand.y - handR * 1.9, coinW * 0.4, '#e8c46a', '#b8902f', '#e8c46a');
    drawCoin(hand.x + sign * handR * 0.7, hand.y - handR * 1.25, coinW * 0.5, '#e8c46a', '#b8902f', '#e6e9ec');
  }
  ctx.restore();
}

export function renderSceneFrame(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  characters: CharacterConfig[],
  aspect: AspectRatio,
  subtitleStyle: SubtitleStyle,
  boilEnabled: boolean,
  sceneTime: number,
  speakDuration: number,
  mouthOpen: number,
  isPlaying: boolean,
  options?: RenderFrameOptions
) {
  scene = directUnreleasedVisuals(directMmaZuliScene(scene, sceneTime, Math.max(0.4, speakDuration)), sceneTime, speakDuration);
  const usePreviewCache = !!options?.previewCache;
  const fastMode = !!options?.fastMode;
  const skipCharBlur = !!options?.skipCharBlur || scene.id === PATRON_SCENE_ID;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const dur = Math.max(0.4, speakDuration + scene.pauseAfterSec);
  const tNorm = Math.max(0, Math.min(1, sceneTime / dur));

  // Camera transform parameters
  let zoom = 1;
  let camX = 0;
  let camY = 0;
  let rot = 0;
  let invert = false;

  switch (scene.camera) {
    case 'slow-zoom':
      zoom = 1 + tNorm * 0.09;
      break;
    case 'zoom-out':
      zoom = 1.11 - tNorm * 0.11;
      break;
    case 'punch-zoom': {
      // Smooth elastic punch-in in first 0.24s (crisp without jarring jump!)
      const p = Math.min(1, sceneTime / 0.24);
      const ease = 1 - Math.pow(1 - p, 3);
      zoom = 1 + ease * 0.13;
      break;
    }
    case 'shake': {
      // Damped comedic impact shake (strongest on beat 0, settles quickly so it's easy on the eyes!)
      const decay = 0.36 + 0.64 * Math.exp(-sceneTime * 2.4);
      zoom = 1.07;
      camX = Math.sin(sceneTime * 38) * (w * 0.0052) * decay;
      camY = Math.cos(sceneTime * 46) * (h * 0.0052) * decay;
      rot = Math.sin(sceneTime * 29) * 0.0055 * decay;
      break;
    }
    case 'micro-shake':
      zoom = 1.025;
      camX = Math.sin(sceneTime * 28) * (w * 0.0018);
      camY = Math.cos(sceneTime * 34) * (h * 0.0018);
      break;
    case 'pan-left':
      zoom = 1.09;
      camX = (0.5 - tNorm) * (w * 0.06);
      break;
    case 'pan-right':
      zoom = 1.09;
      camX = (tNorm - 0.5) * (w * 0.06);
      break;
    case 'dutch-tilt':
      zoom = 1.11;
      rot = -0.042 + Math.sin(sceneTime * 1.5) * 0.011;
      break;
    case 'flash-invert': {
      // Single brief comic beat invert (no harsh rapid strobing!) + mild damped jolt
      zoom = 1.08;
      if (sceneTime < 0.09) invert = true;
      if (sceneTime < 0.26) {
        const d = 1 - sceneTime / 0.26;
        camX = Math.sin(sceneTime * 42) * (w * 0.005) * d;
      }
      break;
    }
  }

  // Autobus: każde ujęcie dostaje własny mikro-ruch kamery (oddech + powolny
  // najazd + „ręka operatora”). Bez tego ujęcia z kamerą `static` i krótkim
  // `punch-zoom` stały nieruchomo przez kilka sekund — audyt pokazał 0 ruchomych
  // klatek w `12-silence`. Robimy to dla KAŻDEGO kadru w autobusie, także dla
  // scen wstawionych ręcznie (`sc-…`), żeby nowe ujęcia nie odstawały od reszty.
  const isMmaBus = scene.background === 'room-bus-night' || scene.background === 'room-bus-morning';
  if (isMmaBus) {
    zoom *= 1 + 0.032 * Math.sin(sceneTime * 0.8 + 0.6) + 0.022 * tNorm;
    camX += (tNorm - 0.5) * w * (h > w ? 0.03 : 0.02);
    camY += Math.sin(sceneTime * 0.62 + 1.1) * h * 0.006;
    rot += Math.sin(sceneTime * 0.5) * 0.0026;
    // Ręka operatora: dwie niesynchronizowane sinusoidy o różnych okresach.
    // Czytelne w ruchu, niewidoczne jako „trzęsienie” — a kadr nigdy nie stoi.
    camX += Math.sin(sceneTime * 1.9 + 0.7) * w * 0.0045;
    camY += Math.sin(sceneTime * 2.7 + 2.1) * h * 0.0045;
  }

  // 9:16 — odcinki „plenerowe” dostają ciaśniejszy kadr: w pionie kadr 16:9
  // zostawiał pół ekranu pustego nieba, a postacie stały pod napisami.
  // Skalujemy CAŁĄ scenę (tło + scenografia + obsada), więc stopy nie odlatują
  // od linii gruntu.
  if (aspect === '9:16' && isKrakowScene(scene) && !scene.speakerSlot.startsWith('closeup-')) {
    zoom *= 1.15;
    camY -= h * 0.045;
  }

  // 16:9 — lekkie podniesienie kadru: stopy bohaterów stały na linii napisów
  // (pasek startuje na 0,80 wysokości), więc postacie wyglądały na ucięte
  // w połowie łydek.
  if (aspect === '16:9' && isKrakowScene(scene) && !scene.speakerSlot.startsWith('closeup-')) {
    camY -= h * 0.028;
  }

  // Kraków 7a: „wolne zbliżenie na bębny” robi KAMERA, nie skala automatu.
  // Automat stoi w miejscu, a kadr najeżdża na okno bębnów i na koniec wpada
  // na cytryny i napis „Spróbuj ponownie, frajerze”.
  if (scene.id === 'krakow-07a-cytryny') {
    // Delikatne pchnięcie: bębny rosną, ale Andrzej MUSI zostać w kadrze po
    // prawej (przy 0,26 wypadał za prawą krawędź — „w 7 on po prostu znika”).
    const push = Math.max(0, Math.min(1, sceneTime / Math.max(1.4, dur * 0.85)));
    const z = 1 + 0.11 * (push * push * (3 - 2 * push));
    const focusX = w * 0.5;
    const focusY = h * 0.5;
    camX += w * 0.5 - w / 2 - z * (focusX - w / 2);
    camY += h * 0.5 - h / 2 - z * (focusY - h / 2);
    zoom *= z;
  }

  // Notatka: „zbliżenie kamery na ten okrąg” — 07-driver wjeżdża na krąg
  // meneli, zamiast trzymać całą szerokość autobusu.
  if (scene.id === 'mma-zuli-07-driver') {
    const push = Math.max(0, Math.min(1, sceneTime / 1.5));
    const z = 1 + .12 * (push * push * (3 - 2 * push));
    const ringX = w * .5;
    const ringY = h * .60;
    camX += w * .5 - w / 2 - z * (ringX - w / 2);
    camY += h * .5 - h / 2 - z * (ringY - h / 2);
    zoom *= z;
  }

  // A zoom-out made the spider visibly shrink during each return despite a fixed body scale.
  if (scene.camera === 'zoom-out' && ['spider-lopata-03-narrator-corner-one', 'spider-lopata-06-narrator-corner-two', 'spider-lopata-09-narrator-corner-final'].includes(scene.id)) zoom = 1;

  // Only the three creator-authored question shots get this cut-in. A different
  // camera choice remains authoritative, and narration/recordings are untouched.
  const spiderQuestion = scene.background === 'room-spider-door' && scene.camera === 'static' &&
    (scene.id === 'sc-1796834305898' || scene.id === 'sc-1796834420129' || scene.id === 'sc-1796834499554') &&
    (scene.speakerId === 'pajaczek-mietek' || (scene.id === 'sc-1796834420129' && scene.speakerId === 'narrator'));
  const focusMan = spiderQuestion ? scene.extras.find(ex => ex.characterId === 'spider-mezczyzna') : undefined;
  const focusManCharacter = characters.find(ch => ch.id === 'spider-mezczyzna');
  if (focusMan && focusManCharacter && !focusMan.slot.startsWith('closeup-')) {
    const isVert = aspect === '9:16';
    const position = resolveSlotTransform(focusMan.slot, w, h, aspect);
    const slotX: Partial<Record<StageSlot, number>> = {
      left: isVert ? .27 : .30, center: .5, right: isVert ? .72 : .68,
      'peek-left': isVert ? .13 : .16, 'peek-right': isVert ? .84 : .82,
    };
    const manScale = position.scale * (isVert ? .90 : .94) * focusMan.scale;
    const manX = (slotX[focusMan.slot] ?? position.x / w) * w;
    const faceX = manX + 66 * manScale;
    const faceY = h * (isVert ? .79 : .83) - 248 * focusManCharacter.heightScale * .68 * manScale;
    zoom = 3.5;
    camX = w * .52 - w / 2 - zoom * (faceX - w / 2);
    camY = h * .43 - h / 2 - zoom * (faceY - h / 2);
    rot = 0;
  }

  // Kadrowanie aktu dla scenariusza MMA w autobusie.
  //
  // Problem (zgłoszony przez właściciela, potwierdzony renderem): w 9:16 górne
  // ~55% kadru to niezmienna ściana autobusu, a postacie siedzą w dolnej
  // czwartej partii kadru. Widz w 3 sekundy widzi „pustą ścianę z ludzikami
  // na dole”, mimo że kamera, emocje i obsada są różne w każdej scenie.
  //
  // Rozwiązanie: przesuwamy scenę w dół i skalujemy w górę, żeby twarze
  // znalazły się w górnej trzeciej. Robimy to WYŁĄCZNIE na warstwie scenografii
  // — napisy i plakietki rysujemy bez tego przekształcenia, więc pozostają
  // nieruchome i czytelne nadal przy dolnej krawędzi.
  //
  // Skala rośnie z każdym aktem (1.00 → 1.24), więc serial nie wygląda jak
  // jedna klatka powtórzona 17 razy: akt I jest najszerszy, finał najciaśniejszy.
  // Wpisane na sztywno dla scenariusza MMA; inne odcinki zostają nietknięte.
  // Numer sceny z ID (`mma-zuli-07-driver` → 7). Mapa planu zdjęciowego
  // (`mma01-hook`…) nie pokrywa się z ID scenariusza, więc NIE da się z niej
  // wyliczyć aktu — dlatego liczymy z numeru, który jest zawsze obecny.
  const mmaSceneNo = scene.id.startsWith('mma-zuli-')
    ? Number(scene.id.slice('mma-zuli-'.length, 'mma-zuli-'.length + 2))
    : NaN;
  // Kadr ciaśnieje z każdym aktem: akt I najszerszy (ustawia świat), finał
  // najciaśniejszy (postacie i emocje wypełniają kadr). 4 grupy po ~4 sceny.
  const mmaAct = Number.isFinite(mmaSceneNo)
    ? mmaSceneNo <= 4 ? 1 : mmaSceneNo <= 8 ? 2 : mmaSceneNo <= 13 ? 3 : 4
    : undefined;
  // Przycięcie kadru TYLKO w autobusie. Finał (kebab) zostaje szeroki,
  // bo wcześniejsza próba globalnego zoomu ucinała szyld „KEBAB 24H”.
  // W autobusie problem jest odwrotny: górna połowa to martwa ściana,
  // więc tam przycięcie jest wyłącznie zyskiem.
  const actCrop = mmaAct && (scene.background === 'room-bus-night' || scene.background === 'room-bus-morning')
    ? { 1: 1.05, 2: 1.11, 3: 1.17, 4: 1.22 }[mmaAct]
    : undefined;
  // Postacie rosną z każdym aktem (1.00 → 1.26), ale scenografia zostaje
  // nietknięta. Dzięki temu finał to zbliżenie na bohatera, a nie ucięty szyld.
  const actBodyBoost = mmaAct
    ? { 1: 1.0, 2: 1.08, 3: 1.16, 4: 1.26 }[mmaAct]
    : 1;
  // Punkt kotwiczenia kadru: stopy bohatera stoją na ok. 80% wysokości.
  // Skalujemy WOKÓŁ niego, więc postacie rosną w miejscu, głowy jadą w górę,
  // a martwa ściana nad nimi wychodzi poza kadr — bez przesuwania podłogi.
  const actAnchorY = h * 0.8;

  const applyCamera = (parallax: number) => {
    // Keep bg scale >= zoom during motion so edges NEVER expose canvas gaps; static shots stay 1.0x uncropped!
    const z =
      zoom === 1 && camX === 0 && camY === 0 && rot === 0
        ? 1
        : parallax < 1
        ? Math.max(zoom, 1 + (zoom - 1) * parallax + 0.025)
        : 1 + (zoom - 1) * parallax;
    const cameraParallax = spiderQuestion && focusMan && focusManCharacter ? 1 : parallax;
    ctx.translate(w / 2 + camX * cameraParallax, h / 2 + camY * cameraParallax);
    if (rot) ctx.rotate(rot);
    ctx.scale(z, z);
    ctx.translate(-w / 2, -h / 2);
    // Korekta kadru aktu — dopiero po kamerze, żeby nie zaburzyć paralaksy.
    if (actCrop) {
      ctx.translate(w / 2, actAnchorY);
      ctx.scale(actCrop, actCrop);
      ctx.translate(-w / 2, -actAnchorY);
    }
  };

  const hasFg = hasForegroundFurniture(scene);
  const isCloseup = isCloseupScene(scene);
  const entrance = isPlaying ? Math.min(1, sceneTime / 0.19) : 1;
  const rs = Math.min(w, h) / 720;

  // 1. Background layer (subtle damped parallax + automatic cinematic shallow DOF blur on closeups in real rooms!)
  const shouldBlurBg = isCloseup && scene.background.startsWith('room-');
  // The legacy authored set belongs to mma01…; mma-zuli scenes use the same
  // selectable bus backgrounds as newly inserted scenes (sc-…), avoiding a set jump.
  const hasMmaAuthoredSet = scene.id.startsWith('mma') && (
    scene.background === 'room-sushi-street' ||
    (!scene.id.startsWith('mma-zuli-') && (
      scene.background === 'room-bus-night' || scene.background === 'room-bus-morning'
    ))
  );
  // Kamera bliżej scenografii (`scene.bgZoom`): skalujemy tylko tło, wokół
  // dolnej krawędzi kadru — postać zostaje na swoim miejscu, budynek rośnie.
  const applyBgZoom = () => {
    const z = scene.bgZoom ?? 1;
    if (z === 1) return;
    ctx.translate(w / 2, h);
    ctx.scale(z, z);
    ctx.translate(-w / 2, -h);
  };
  ctx.save();
  applyCamera(0.76);
  applyBgZoom();
  if (hasMmaAuthoredSet) {
    drawMmaScenicBackdrop(ctx, scene, w, h, sceneTime);
  } else if (usePreviewCache) {
    if (shouldBlurBg) {
      ctx.translate(w / 2, h / 2);
      ctx.scale(1.03, 1.03);
      ctx.translate(-w / 2, -h / 2);
    }
    drawBackgroundCached(
      ctx,
      scene.background,
      w,
      h,
      sceneTime,
      scene.customBgColor,
      scene.customBgImageId,
      shouldBlurBg,
      fastMode,
      scene.bgZoom ?? 1
    );
  } else if (shouldBlurBg) {
    // Extra tiny overscan hides Gaussian blur edge feathering on static closeups!
    ctx.translate(w / 2, h / 2);
    ctx.scale(1.035, 1.035);
    ctx.translate(-w / 2, -h / 2);
    withSafeBlur(ctx, 2.8, w, h, () => {
      drawBackground(ctx, scene.background, w, h, sceneTime, scene.customBgColor, scene.customBgImageId, scene.bgZoom ?? 1);
    });
  } else {
    drawBackground(ctx, scene.background, w, h, sceneTime, scene.customBgColor, scene.customBgImageId, scene.bgZoom ?? 1);
  }
  ctx.restore();

  // Scenografia odcinka krakowskiego ZA obsadą: jednoręki bandyta, odrzutowiec,
  // wyrastający klasztor, klasztorne mury i słońce LED. Rysowane co klatkę,
  // bo wszystko tu jest animowane (bębny, wajcha, schody, dźwigi).
  if (isKrakowScene(scene)) {
    ctx.save();
    applyCamera(0.9);
    applyBgZoom();
    drawKrakowSetBack(ctx, scene, w, h, sceneTime, dur);
    ctx.restore();
  }

  // Creator-approved treatment beats sit between the room and cast: crowd ring, sleep-window fog, pull lines and coronation court.
  ctx.save();
  applyCamera(0.9);
  drawMmaDirectionLayer(ctx, scene, w, h, sceneTime, 'behind', dur);
  ctx.restore();

  // 2. Character + prop midground layer (1.0x camera)
  ctx.save();
  applyCamera(1.0);

  const isZabkaSplit = hasZabkaSplitCounter(scene);
  const isNightBench = hasNightBench(scene);
  const isRollersInsert = scene.background === 'room-zabka-rollers';
  const isExteriorWide =
    !isCloseup &&
    (scene.background === 'room-sushi-street' ||
      scene.background === 'room-street' ||
      scene.background === 'room-night');
  // These MMA props belong to story characters or the floor rather than to narrator ODLOTek's generic prop lane.
  // They are rendered below via exact cast/floor anchors, preserving the creator's original scene record untouched.
  const hasDirectedMmaProp = ['mma06-zegarek', 'mma17-bilet-po-kontroli', 'mma22-rollo', 'mma23-szacunek'].includes(scene.id);
  const salaryPhoneHolder = scene.id === 'wyplata-15-dwiescie-komentarzy' && scene.prop?.id === 'telefon'
    ? 'seba'
    : scene.id.startsWith('wyplata-') && scene.speakerId === 'narrator' && scene.prop?.id === 'telefon' && scene.prop.anchor !== 'surface' && scene.extras.some(ex => ex.characterId === 'ziomek') ? 'ziomek' : null;
  const activeProp = scene.prop && scene.prop.id !== 'none' && !hasDirectedMmaProp && !salaryPhoneHolder && isCastPresent(scene.propEnterAt, scene.propExitAt, sceneTime, dur) ? scene.prop : null;
  const propAnchor: PropAnchor = activeProp?.anchor ?? 'free';
  const hasCenterFloatingProp =
    aspect === '16:9' &&
    !isCloseup &&
    Boolean(activeProp && propAnchor !== 'hand' && propAnchor !== 'surface' && activeProp.x >= 0.38 && activeProp.x <= 0.62);
  const hasCenterSurfaceProp =
    aspect === '16:9' &&
    !isCloseup &&
    !isZabkaSplit &&
    Boolean(activeProp && propAnchor === 'surface' && activeProp.x >= 0.38 && activeProp.x <= 0.62);

  // Detect multi-customer lineups in room-zabka so cashier stays snug inside left counter & customers queue neatly on right floor!
  const zabkaSlots = isZabkaSplit
    ? [scene.speakerSlot, ...scene.extras.map((e) => e.slot)]
    : [];
  const hasZabkaCenterAndRight = isZabkaSplit && zabkaSlots.includes('center') && zabkaSlots.includes('right');
  const hasZabkaRightAndPeek = isZabkaSplit && zabkaSlots.includes('right') && zabkaSlots.includes('peek-right');

  const adjustSlot = (slot: StageSlot, charId?: string) => {
    const tr = resolveSlotTransform(slot, w, h, aspect);
    let x = tr.x;
    let y = tr.y;
    let scale = tr.scale;
    let rotation = 0;
    const isVert = aspect === '9:16';
    // Give breathing room around centered props so they never overlap faces/arms!
    if (hasCenterFloatingProp) {
      if (slot === 'left') x -= w * 0.048;
      else if (slot === 'right') x += w * 0.048;
      else if (slot === 'peek-left') x -= w * 0.025;
      else if (slot === 'peek-right') x += w * 0.025;
      scale *= 0.94;
    } else if (hasCenterSurfaceProp) {
      if (slot === 'left') x -= w * 0.028;
      else if (slot === 'right') x += w * 0.028;
      else if (slot === 'peek-left') x -= w * 0.015;
      else if (slot === 'peek-right') x += w * 0.015;
      scale *= 0.96;
    }
    // True perspective separation in Żabka: ONLY cashier behind left counter (higher y), ALL customers in front on tiled floor (lower y)!
    if (isZabkaSplit && !slot.startsWith('closeup-')) {
      if (charId && isZabkaCashier(charId)) {
        if (slot === 'peek-left') x = w * (isVert ? 0.21 : 0.19);
        else if (slot === 'left') x = w * (isVert ? 0.25 : 0.245);
        y = h * (isVert ? 0.702 : 0.774);
        scale *= isVert ? 0.92 : 0.94;
      } else {
        // Customer standing solidly on open tiled floor IN FRONT OF / beside the left checkout counter!
        y = h * (isVert ? 0.762 : 0.812);
        if (hasZabkaCenterAndRight) {
          if (slot === 'center') x = w * (isVert ? 0.56 : 0.545);
          else if (slot === 'right') x = w * (isVert ? 0.82 : 0.795);
          scale *= isVert ? 0.88 : 0.92;
        } else if (hasZabkaRightAndPeek) {
          if (slot === 'right') x = w * (isVert ? 0.64 : 0.65);
          else if (slot === 'peek-right') x = w * (isVert ? 0.89 : 0.88);
          scale *= isVert ? 0.90 : 0.94;
        } else {
          scale *= isVert ? 0.94 : 0.96;
        }
      }
    }
    // Cozy park bench under Żabka streetlamp: seat buddies CLOSE TOGETHER shoulder-to-shoulder on the oak slats!
    if (isNightBench && !slot.startsWith('closeup-')) {
      const bm = getBenchMetrics(aspect, w, h);
      y = bm.seatY + (isVert ? h * 0.012 : h * 0.018);
      if (slot === 'left') x = w * (isVert ? 0.35 : 0.415);
      else if (slot === 'right') x = w * (isVert ? 0.65 : 0.595);
      else if (slot === 'peek-left') x = w * (isVert ? 0.24 : 0.32);
      else if (slot === 'peek-right') x = w * (isVert ? 0.76 : 0.68);
      scale *= isVert ? 0.78 : 0.80;
    }
    // Bus interior: lock the cast to the rubber aisle so everybody reads as standing between seats, not floating in the windows.
    if ((scene.background === 'room-bus-night' || scene.background === 'room-bus-morning') && !slot.startsWith('closeup-')) {
      y = h * (isVert ? 0.76 : 0.81);
      if (slot === 'left') x = w * (isVert ? 0.30 : 0.31);
      else if (slot === 'center') x = w * 0.5;
      else if (slot === 'right') x = w * (isVert ? 0.70 : 0.69);
      else if (slot === 'peek-left') x = w * (isVert ? 0.15 : 0.13);
      else if (slot === 'peek-right') x = w * (isVert ? 0.85 : 0.87);
      scale *= isVert ? 0.86 : 0.91;
    }
    // Choreography for the split creator edit, with clear approach before the grab.
    const zuliProgress = Math.max(0, Math.min(1, sceneTime / Math.max(.4, speakDuration)));
    if (scene.id === 'sc-1796836536746' && charId === 'mma-spioch') rotation = -.10 * easeInOut(zuliProgress / .4);
    // Notatka: „zbliżenie na ziomka i pokazanie, że zasypia” — głowa opada
    // dopiero wtedy, gdy reżyseria zamyka mu oczy (42% zdania).
    // Scena 1 jest w trybie narratora (bez awatara prowadzącego), więc jedyny
    // ruch w kadrze musi robić śpiący pasażer. Wcześniej w 9:16 ujęcie miało
    // 6 ruchomych klatek na 69 — audyt zgłosił „martwe ujęcie”. Teraz kolebie
    // się z autobusem i oddycha.
    if (scene.id === 'mma-zuli-01-intro' && charId === 'mma-spioch') {
      x += Math.sin(sceneTime * 1.6) * w * .012;
      y += Math.sin(sceneTime * 2.2) * h * .005;
      rotation = Math.sin(sceneTime * 1.25) * .05;
    }
    // 04-sleep to najdłuższe ujęcie w odcinku (5,9 s) i miało 56 statycznych
    // klatek pod rząd. Dodajemy oddech: klatka nie stoi, a sen zostaje snem.
    if (scene.id === 'mma-zuli-04-sleep' && charId === 'mma-spioch') {
      x += Math.sin(sceneTime * 1.05) * w * .008;
      y += Math.sin(sceneTime * 1.9) * h * .006;
      rotation = Math.sin(sceneTime * 1.3) * .03;
    }
    if (scene.id === 'sc-1796836485754' && charId === 'mma-spioch') {
      const nod = easeInOut((zuliProgress - .42) / .34);
      rotation = -.13 * nod;
      y += h * .012 * nod;
    }
    if (scene.id === 'sc-1796836591785' && charId === 'mma-spioch') {
      x += Math.sin(zuliProgress * Math.PI * 2) * w * .035;
      rotation = Math.sin(zuliProgress * Math.PI * 2) * .08;
    }
    if (scene.id === 'mma-zuli-09-ring' && charId === 'mma-typ-z-kregu' && slot === 'right') x -= w * .12 * zuliProgress;
    if (scene.id === 'sc-1796836822009') {
      // Notatka: „pociągnąć go i rzucić przed kierowcę, a nie tak mniej niż metr”.
      // Menel ciągnie go przez cały kadr (0.24 szerokości), a nie tylko drgnie.
      const pull = easeInOut(zuliProgress);
      if (charId === 'mma-spioch') {
        x = w * (.56 - .21 * pull);
        rotation = -.16 * Math.sin(pull * Math.PI);
        y += h * .01 * Math.sin(pull * Math.PI);
      }
      if (charId === 'mma-typ-z-kregu' && slot === 'right') x = w * (.70 - .12 * pull);
    }
    if (scene.id === 'sc-1796836747297' || scene.id === 'mma-zuli-11-knockout') {
      const isMainFighter = (charId === 'mma-spioch' || charId === 'mma-typ-z-kregu') && slot === 'left';
      const isDriver = charId === 'mma-kierowca-nocny';
      const settledKnockout = scene.id === 'mma-zuli-11-knockout' && /leży na podłodze/i.test(scene.text) && sceneTime >= speakDuration * .68;
      const exchange = settledKnockout ? 0 : Math.sin(sceneTime * 5.2);
      if (isMainFighter) { x = w * (.40 + Math.max(0, exchange) * .035); rotation = exchange * .045; }
      if (isDriver) {
        const pose = getMmaDriverKnockoutPose(scene.id, sceneTime, speakDuration, /leży na podłodze/i.test(scene.text));
        if (pose) {
          x = w * (pose.x - Math.max(0, -exchange) * .035 * (1 - pose.recoil));
          rotation = pose.rotation - exchange * .045 * (1 - pose.recoil);
          y += pose.yOffset * h;
        } else { x = w * (.61 - Math.max(0, -exchange) * .035); rotation = -exchange * .045; }
      }
    }
    if (scene.id === 'sc-1796836905161' && charId === 'mma-spioch') {
      x = w * (.43 - .12 * easeInOut(sceneTime / .8));
    }
    if (scene.id === 'sc-1796836905161' && charId === 'mma-kierowca-nocny') {
      const pose = getMmaDriverKnockoutPose(scene.id, sceneTime, speakDuration, /leży na podłodze/i.test(scene.text))!;
      x = w * pose.x; y += h * pose.yOffset; rotation = pose.rotation;
    }
    // New MMA gym: all fighters share one clear mat plane, with the centre deliberately held open for the sparring pair.
    if (scene.background === 'room-mma-gym' && !slot.startsWith('closeup-')) {
      y = h * (isVert ? .75 : .805);
      if (slot === 'left') x = w * (isVert ? .30 : .31);
      else if (slot === 'center') x = w * .5;
      else if (slot === 'right') x = w * (isVert ? .70 : .69);
      else if (slot === 'peek-left') x = w * (isVert ? .14 : .15);
      else if (slot === 'peek-right') x = w * (isVert ? .86 : .85);
      scale *= isVert ? .88 : .93;
    }
    // The spider Short uses a floorless narrator-card set; anchor both tenants in front of its one and only door.
    if (scene.background === 'room-spider-door' && !slot.startsWith('closeup-')) {
      y = h * (isVert ? .79 : .83);
      if (slot === 'left') x = w * (isVert ? .27 : .30);
      else if (slot === 'center') x = w * .5;
      else if (slot === 'right') x = w * (isVert ? .72 : .68);
      else if (slot === 'peek-left') x = w * (isVert ? .13 : .16);
      else if (slot === 'peek-right') x = w * (isVert ? .84 : .82);
      scale *= isVert ? .90 : .94;
    }
    // MMA action blocking: named fighters now own distinct positions and body states, rather than merely occupying generic slots.
    // This is visual-only direction keyed to immutable scene IDs; creator dialogue and cloud scene data stay untouched.
    if (scene.id === 'mma04-impreza' && charId === 'mma-ziomek') {
      x += Math.sin(sceneTime * 2.25) * w * 0.018;
      y += Math.abs(Math.sin(sceneTime * 2.25)) * h * 0.010;
    }
    if (scene.id === 'mma08-ring') {
      if (charId === 'mma-menel-1') { x = w * 0.47; y -= h * 0.012; scale *= 0.98; }
      if (charId === 'mma-kierowca') { x = w * 0.63; y += h * 0.004; scale *= 0.93; }
    }
    if (scene.id === 'mma09-bójka') {
      const exchange = Math.sin(sceneTime * 4.6);
      if (charId === 'mma-menel-1') {
        x = w * (0.465 + Math.max(0, exchange) * 0.043);
        y += Math.max(0, -exchange) * h * 0.010;
        rotation = exchange * 0.035;
      }
      if (charId === 'mma-kierowca') {
        x = w * (0.635 - Math.max(0, -exchange) * 0.048);
        y += Math.max(0, exchange) * h * 0.010;
        rotation = -exchange * 0.035;
      }
    }
    if (scene.id === 'mma10-kasowniki') {
      if (charId === 'mma-menel-1') { x = w * 0.46; scale *= 0.98; }
      if (charId === 'mma-kierowca') { x = w * 0.62; scale *= 0.94; }
    }
    if (scene.id === 'mma11-namierzony') {
      if (charId === 'mma-ziomek') x = w * 0.49;
      if (charId === 'mma-menel-1') { x = w * 0.70; y -= h * 0.012; }
    }
    if (scene.id === 'mma12-do-pętli') {
      const pull = Math.max(0, Math.min(1, sceneTime / 0.9));
      if (charId === 'mma-ziomek') {
        x = w * (0.69 - pull * 0.19);
        y += Math.sin(pull * Math.PI) * h * 0.020;
        rotation = -0.08 * Math.sin(pull * Math.PI);
      }
      if (charId === 'mma-kierowca') x = w * 0.68;
    }
    if (scene.id === 'mma13-brak-odwrotu') {
      if (charId === 'mma-ziomek') { x = w * 0.43; scale *= 0.98; }
      if (charId === 'mma-kierowca') { x = w * 0.64; scale *= 0.95; }
    }
    if (scene.id === 'mma14-tryb-przetrwania') {
      const settle = 0.5 + 0.5 * Math.sin(sceneTime * 2.2);
      if (charId === 'mma-ziomek') { x = w * (0.445 - settle * 0.010); y += (1 - settle) * h * 0.010; rotation = -0.035; }
      if (charId === 'mma-kierowca') { x = w * (0.615 + settle * 0.014); rotation = 0.028; }
    }
    if (scene.id === 'mma15-lewy-prawy') {
      const combo = Math.sin(sceneTime * 6.8);
      if (charId === 'mma-ziomek') {
        x = w * (0.445 + Math.max(0, combo) * 0.050);
        y += Math.max(0, -combo) * h * 0.013;
        rotation = combo * 0.060;
      }
      if (charId === 'mma-kierowca') {
        x = w * (0.625 - Math.max(0, combo) * 0.055);
        y += Math.max(0, combo) * h * 0.016;
        rotation = -combo * 0.075;
      }
    }
    if (scene.id === 'mma16-nokaut') {
      const fall = Math.max(0, Math.min(1, (sceneTime - 0.12) / 0.52));
      if (charId === 'mma-ziomek') { x = w * 0.445; y += Math.max(0, 1 - fall * 2) * h * 0.007; rotation = -0.045; }
      if (charId === 'mma-kierowca') {
        x = w * (0.62 + fall * 0.070);
        y += fall * h * 0.020;
        scale *= 1 - fall * 0.08;
        rotation = -fall * 1.30;
      }
    }
    // Macro close-up onto Żabka hot-dog rollers: tuck peeking viewer cleanly on far edge staring at the lone kabanos!
    if (isRollersInsert && slot === 'peek-left') {
      x = w * (isVert ? 0.14 : 0.115);
      y = h * (isVert ? 0.86 : 0.90);
      scale *= isVert ? 0.95 : 1.04;
    }
    // Apartment hallway doorstep: lock ALL standing characters on the exact same terrazzo tile plane with realistic human scale!
    if (scene.background === 'room-doorstep' && !slot.startsWith('closeup-')) {
      y = h * (isVert ? 0.745 : 0.812);
      if (slot === 'left') x = w * (isVert ? 0.28 : 0.33);
      else if (slot === 'right') x = w * (isVert ? 0.72 : 0.68);
      scale *= isVert ? 0.90 : 0.94;
    }
    // Keep characters realistic human scale on exterior streets so buildings & high signs (SUSHI BAR / KEBAB 24H) tower clearly above them!
    if (isExteriorWide && !slot.startsWith('closeup-')) {
      scale *= isVert ? 0.84 : 0.78;
      y += h * (isVert ? 0.025 : 0.036);
    }
    // Sushi bar waiting shots (su19/su20/su22): give peek-left buddy + left speaker clean breathing room from left edge & each other!
    if (scene.background === 'room-sushi-bar' && !slot.startsWith('closeup-')) {
      const barHasRight =
        scene.speakerSlot === 'right' ||
        scene.speakerSlot === 'center' ||
        scene.extras.some((e) => e.slot === 'right' || e.slot === 'center');
      if (!barHasRight && !isVert) {
        if (slot === 'peek-left') x = w * 0.132;
        else if (slot === 'left') x = w * 0.335;
      } else if (!barHasRight && isVert) {
        if (slot === 'peek-left') x = w * 0.135;
        else if (slot === 'left') x = w * 0.365;
      }
    }
    // The third-day arrival starts at the door and ends at the same mark as the following shots.
    if (scene.id === 'spider-lopata-07-narrator-day-three' && charId === 'spider-mezczyzna' && isPlaying) {
      x += w * 0.35 * (1 - easeInOut(sceneTime / 1.35));
    }
    // User placement and motion are applied last so authored background blocking stays
    // unchanged for older projects. The same transform is used by hands and held props.
    if (charId === scene.speakerId && slot === scene.speakerSlot) {
      if (scene.speakerPosition) {
        x = Math.max(0, Math.min(1, scene.speakerPosition.x)) * w;
        y = Math.max(0, Math.min(1.2, scene.speakerPosition.y)) * h;
      }
      const motion = getSceneMotion(scene.motion, sceneTime, dur, isPlaying);
      x += motion.x * w;
      scale *= motion.scale;
    }
    return { x, y, scale, rotation };
  };

  const spiderCharacter = characters.find(c => c.id === 'pajaczek-mietek');
  const manCharacter = characters.find(c => c.id === 'spider-mezczyzna');
  const manExtra = scene.extras.find(ex => ex.characterId === 'spider-mezczyzna');
  const manIsSpeaker = scene.speakerId === 'spider-mezczyzna';
  const manSlot = manIsSpeaker ? scene.speakerSlot : manExtra?.slot;
  const manTr = manSlot && manCharacter ? adjustSlot(manSlot, manCharacter.id) : null;
  const spiderOnStage = scene.speakerId === 'pajaczek-mietek' || scene.extras.some(ex => ex.characterId === 'pajaczek-mietek');
  const spiderBeat = spiderOnStage && spiderCharacter && manCharacter && manTr
    ? getSpiderStoryBeat(scene.id, sceneTime, w, h, {
        x: manTr.x, y: manTr.y,
        scale: manTr.scale * (manIsSpeaker ? scene.speakerScale : manExtra!.scale),
        heightScale: manCharacter.heightScale,
      }) : null;

  if (options?.onHitRegions) {
    const regions: SceneHitRegion[] = [];
    const matrix = ctx.getTransform();
    const addRect = (kind: SceneHitRegion['kind'], x: number, y: number, width: number, height: number, index?: number) => {
      const points = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([px, py]) => ({ x: matrix.a * px + matrix.c * py + matrix.e, y: matrix.b * px + matrix.d * py + matrix.f }));
      const left = Math.min(...points.map(p => p.x));
      const top = Math.min(...points.map(p => p.y));
      regions.push({ kind, index, x: left / w, y: top / h, width: (Math.max(...points.map(p => p.x)) - left) / w, height: (Math.max(...points.map(p => p.y)) - top) / h });
    };
    const addCharacter = (kind: 'speaker' | 'extra', id: string, slot: StageSlot, scale: number, index?: number, free?: { x?: number; y?: number }) => {
      const character = characters.find(c => c.id === id);
      if (!character) return;
      const tr = adjustSlot(slot, id);
      if (id === 'pajaczek-mietek' && spiderBeat) {
        const radius = 100 * spiderBeat.scale * character.widthScale;
        addRect(kind, spiderBeat.x - radius, spiderBeat.y - radius * 1.2, radius * 2, radius * 1.4, index);
        return;
      }
      const sc = tr.scale * scale;
      const width = 240 * character.widthScale * sc;
      const height = 290 * character.heightScale * sc;
      const px = typeof free?.x === 'number' ? free.x * w : tr.x;
      const py = typeof free?.y === 'number' ? free.y * h : tr.y;
      addRect(kind, px - width / 2, py - height, width, height + 20 * sc, index);
    };
    scene.extras.forEach((ex, i) => {
      // Strefa klikania idzie za kluczami ruchu — inaczej przeciąganie łapie
      // miejsce, w którym postać była, a nie w którym jest.
      if (!isCastPresent(ex.enterAt, ex.exitAt, sceneTime, dur)) return;
      const keyed = sampleCastKeys(ex.keys, sceneTime, speakDuration);
      const free = keyed ? { x: keyed.x, y: keyed.y } : { x: ex.x, y: ex.y };
      if (!(spiderBeat && scene.speakerId === 'pajaczek-mietek' && ex.characterId === scene.speakerId)) addCharacter('extra', ex.characterId, ex.slot, ex.scale, i, free);
    });
    if (scene.speakerId !== 'narrator' && isCastPresent(scene.speakerEnterAt, scene.speakerExitAt, sceneTime, dur)) {
      const speakerKeyed = sampleCastKeys(scene.speakerKeys, sceneTime, speakDuration);
      addCharacter('speaker', scene.speakerId, scene.speakerSlot, scene.speakerScale, undefined, speakerKeyed ? { x: speakerKeyed.x, y: speakerKeyed.y } : undefined);
    }
    if (activeProp) {
      const size = Math.min(w, h) * .28 * activeProp.scale;
      let x = activeProp.x * w, y = activeProp.y * h;
      const character = characters.find(c => c.id === scene.speakerId);
      if (propAnchor === 'hand' && character) {
        const tr = adjustSlot(scene.speakerSlot, character.id);
        const hand = getCharacterHandPosition(character, { x: tr.x, y: tr.y, scale: tr.scale * scene.speakerScale, emotion: scene.emotion, armPose: scene.armPose, rotation: tr.rotation, flipX: scene.speakerFlipX, time: sceneTime });
        x = hand.x; y = hand.y;
      }
      addRect('prop', x - size / 2, y - size / 2, size, size);
    }
    // Text is drawn in screen space, after the camera transform.
    if (scene.text.trim() && subtitleStyle !== 'none' && isCastPresent(scene.textEnterAt, scene.textExitAt, sceneTime, speakDuration)) {
      const tx = scene.textX ?? 0;
      const ty = scene.textY ?? 0;
      const tw = Math.max(0.1, 0.9 * Math.max(0.4, Math.min(2.2, scene.textScale ?? 1)));
      regions.push({ kind: 'text', x: Math.max(0, Math.min(1, .05 + tx)), y: Math.max(0, Math.min(1, (aspect === '9:16' ? .72 : .80) + ty)), width: Math.min(1, tw), height: Math.min(1, 0.18 * Math.max(0.4, scene.textScale ?? 1)) });
    }
    if (scene.bannerText) regions.push({ kind: 'text', x: 0, y: 0, width: aspect === '9:16' ? 1 : .7, height: .12 });
    options.onHitRegions(regions);
  }

  // Extra characters (listeners — draw peek-* behind left/right with subtle DOF blur & slight dim!)
  // Warstwy: `z` ustawione przez twórcę ma pierwszeństwo; domyślnie wychylające
  // się postacie (peek-*) lądują z tyłu, reszta zachowuje kolejność z listy.
  const castLayer = (ex: Scene['extras'][number], i: number) => (
    typeof ex.z === 'number' ? ex.z : (ex.slot.startsWith('peek-') ? -1000 + i : 0 + i)
  );
  const orderedExtras = scene.extras
    .map((ex, i) => ({ ex, i, layer: castLayer(ex, i) }))
    .filter(({ ex }) => !(spiderBeat && scene.speakerId === 'pajaczek-mietek' && ex.characterId === 'pajaczek-mietek'))
    .sort((a, b) => a.layer - b.layer || a.i - b.i)
    .map(({ ex }) => ex);

  const speaker = characters.find((c) => c.id === scene.speakerId);
  const popP = isPlaying ? Math.min(1, sceneTime / 0.2) : 1;
  const popScale = isPlaying ? 0.68 + (1 - Math.pow(1 - popP, 3)) * 0.32 + Math.sin(popP * Math.PI) * 0.07 : 1;
  const activeSpeaking = Boolean(speaker && isPlaying && sceneTime <= speakDuration && mouthOpen > 0.08);

  const renderedExtraHands = new Map<string, Parameters<typeof getCharacterHandPosition>[1] & {gaze?: {x:number;y:number}}>();
  const drawOneExtra = (ex: Scene['extras'][number], idx: number, behindCounter: boolean) => {
    const baseChar = characters.find((c) => c.id === ex.characterId);
    if (!baseChar) return;
    // Okno obecności: postać wchodzi i schodzi dokładnie wtedy, kiedy chce twórca.
    if (!isCastPresent(ex.enterAt, ex.exitAt, sceneTime, dur)) return;
    const castEnterSec = castPresenceWindow(ex.enterAt, ex.exitAt, speakDuration).from;
    const crowdScenes = ['mma-zuli-06-circle', 'mma-zuli-07-driver', 'sc-1796836747297', 'mma-zuli-08-target', 'mma-zuli-09-ring', 'sc-1796836822009', 'mma-zuli-10-survival', 'mma-zuli-11-knockout', 'sc-1796836905161', 'mma-zuli-12-silence', 'mma-zuli-13-crown'];
    // Notatka: „kilka RÓŻNYCH postaci meneli, a nie klonuj jednego”. Warianty
    // `mma-typ-z-kregu-b/-c/-d` też należą do ekipy, więc dostają własne
    // kolory ubrań i czapek, a nie domyślny strój.
    const isCrowd = crowdScenes.includes(scene.id) && idx < 5 && ex.characterId.startsWith('mma-typ-z-kregu');
    const colors = ['#536050', '#76533b', '#464b67', '#734854', '#41556b'];
    const hats = ['#493c32', '#58614b', '#3d3857', '#473c2e', '#544a3a'];
    const ch = isCrowd ? { ...baseChar, outfitColor: colors[idx], headgearColor: hats[idx], outfitAccent: '#a79b84' } : baseChar;
    let tr = adjustSlot(ex.slot, ch.id);
    if (isCrowd && scene.id === 'mma-zuli-06-circle') {
      // Krąg czytany z boku: dwie postacie bliżej (większe, niżej), dwie dalej
      // (mniejsze, wyżej) i jedna w środku za nimi. To daje pierścień, a nie rząd.
      const ring: Array<[number, number]> = [
        [.20, .74], [.34, .83], [.50, .72], [.66, .83], [.80, .74],
      ];
      const [px, py] = ring[idx % ring.length];
      tr = { ...tr, x: w * px, y: h * py, scale: tr.scale * 1.3, rotation: 0 };
    } else if (isCrowd) {
      const bow = scene.id === 'mma-zuli-13-crown' ? easeInOut((sceneTime / Math.max(.4, speakDuration) - .15) / .28) : 0;
      const crowdIndex = scene.extras.slice(0, idx).filter(member => member.characterId.startsWith('mma-typ-z-kregu')).length;
      const startX = [.12,.28,.72,.88][crowdIndex % 4];
      tr = { ...tr, x: w * (startX + (idx < 2 ? 1 : -1) * .035 * bow), y: h * (h > w ? .755 : .79), scale: tr.scale * .82, rotation: .32 * bow };
      // Notatka: „jeden z nich podchodzi i nakłada mu koronę na głowę” — menel
      // z prawej idzie do środka w pierwszej połowie ujęcia, a po koronacji
      // cofa się, zamiast tylko stać i się kłaniać.
      if (scene.id === 'mma-zuli-13-crown' && idx === 2) {
        const walk = easeInOut(Math.min(1, (sceneTime / Math.max(.4, speakDuration)) / .62));
        const back = easeInOut(Math.max(0, Math.min(1, ((sceneTime / Math.max(.4, speakDuration)) - .78) / .22)));
        tr = {
          ...tr,
          // Zatrzymuje się OBOK bohatera (nie za nim), więc gest koronacji widać.
          x: w * (.76 - .12 * walk + .04 * back),
          y: h * (h > w ? .755 : .79) - h * .012 * Math.sin(walk * Math.PI),
          rotation: .10 * Math.sin(walk * Math.PI) - .10 * back,
        };
      }
    }
    if (scene.id === 'mma-zuli-07-driver' && isCrowd) {
      const crowdIndex = scene.extras.slice(0, idx).filter(member => member.characterId.startsWith('mma-typ-z-kregu')).length;
      tr = { ...tr, x: w * [.23, .37, .63, .77][crowdIndex % 4], y: h * (crowdIndex % 2 ? .80 : .77) };
    }
    const isPeek = ex.slot.startsWith('peek-');
    const isBusSeat = Boolean(ex.seated && (scene.background === 'room-bus-night' || scene.background === 'room-bus-morning'));
    // This is not a generic slot adjustment: the submitted spider moves through the sparse door set on its own silk.
    // Keep the source scene slots for its default/speaker relationship, then replace its visual transform per story beat.
    const spiderTransform = ch.id === 'pajaczek-mietek' ? spiderBeat : null;
    const narratedSpiderQuestion = Boolean(spiderTransform && scene.id === 'sc-1796834420129' && scene.speakerId === 'narrator' && isPlaying && sceneTime <= speakDuration);
    // Swobodna pozycja: gdy twórca przeciągnął postać na kadrze (albo wpisał
    // X/Y w panelu), slot przestaje decydować o miejscu.
    let keyRotationDeg: number | null = null;
    if (!spiderTransform) {
      if (typeof ex.x === 'number') tr = { ...tr, x: w * ex.x };
      if (typeof ex.y === 'number') tr = { ...tr, y: h * ex.y };
      // Klucze ruchu mają ostatnie słowo — własna trasa w czasie sceny.
      const keyed = sampleCastKeys(ex.keys, sceneTime, speakDuration);
      if (keyed) {
        tr = { ...tr, x: w * keyed.x, y: h * keyed.y };
        if (typeof keyed.rotation === 'number') keyRotationDeg = keyed.rotation;
      }
    }
    if (scene.id === 'krakow-11-lebron' && ch.id === 'krakow-lebron') {
      const exit = krakowJetExitPosition(w, h, sceneTime / Math.max(.4, speakDuration));
      tr = { ...tr, x: exit.x, y: exit.y };
    }
    if (scene.id === 'krakow-15-budowa' && ch.id === 'krakow-hejnalista') {
      const gallery = krakowBelfryPose(w,h,sceneTime / Math.max(.4,dur));
      tr = { ...tr, x: gallery.x, y: gallery.y, rotation: gallery.rotation };
      keyRotationDeg = 0;
    }
    if (scene.id === 'krakow-18-patron') tr = { ...tr, y: h * .84 };
    const motion = castMotionTransform(ex.motion, sceneTime, speakDuration);
    const baseScale = tr.scale * ex.scale * (isPeek ? (behindCounter ? 0.98 : 0.94) : 1) * actBodyBoost * motion.scale;
    const bodyHeight = unreleasedBodyHeight(scene.id, ch.id);
    const visualScale = bodyHeight !== undefined
      ? Math.min(w, h) * bodyHeight / (248 * ch.heightScale) * motion.scale
      : spiderTransform ? spiderTransform.scale : baseScale;
    const visualX = spiderTransform ? spiderTransform.x : tr.x + motion.dx * w;
    const visualY = spiderTransform
      ? spiderTransform.y
      // A seated bus passenger lives low in the seat, not upright in the aisle.
      : isBusSeat ? h * (h > w ? 0.745 : 0.748) : tr.y - (isPeek && !behindCounter ? h * 0.012 : 0);
    // `y` to punkt styku stóp z podłogą, więc skalowanie wokół niego
    // powiększa postać „w górę”, nie odrywając jej od podłoża.
    const visualYBoosted = visualY;
    // Sceny z automatem: w 9:16 automat schodzi w lewo (`krakowSlotLayout`),
    // więc bohater też przesuwa się do środka, a nie wisieć na krawędzi.
    const slotPairVert =
      h > w &&
      ch.id === 'krakow-andrzej' &&
      (scene.id === 'krakow-06-wajcha' || scene.id === 'krakow-07a-cytryny' || scene.id === 'krakow-07b-wryty');
    // 0,70 zostaje: przy 0,66 bohater zasłaniał całą wajchę (gałka chowała się
    // za jego sylwetką). 20 px odległości dłoni od gałki czyta się lepiej niż
    // wajcha, której nie widać.
    const putX = slotPairVert ? w * 0.7 : visualX;
    const putScale = slotPairVert ? visualScale * 0.92 : visualScale;
    // Kraków 03: dłoń bohatera naprawdę sięga do JEGO kieszeni (jedna ręka, nie trzy).
    const pocketReach =
      scene.id === 'krakow-03-kieszen' && ch.id === 'krakow-andrzej'
        ? krakowPocketReach(Math.max(0, Math.min(1, sceneTime / Math.max(0.5, dur))), ch)
        : null;
    // Kraków 06: ta sama sztuczka — dłoń na gałce wajchy, rysowana przez
    // drawCharacter (wcześniej osobne przedramię czytało się jak ramię robota).
    const leverGrab = krakowLeverGrabLocal(
      scene.id,
      ch.id,
      w,
      h,
      dur,
      sceneTime,
      { zoom, camX, camY },
      {
        x: putX,
        y: visualY,
        scale: putScale,
        rotation: tr.rotation + motion.rotation + (((keyRotationDeg ?? ex.rotation) ?? 0) * Math.PI) / 180,
        flipX: Boolean(ex.flipX),
      }
    );
    if (spiderTransform) drawSpiderStoryThread(ctx, spiderTransform, ch, w, h, sceneTime, (idx + 1) * 1.45, narratedSpiderQuestion && mouthOpen > 0.08, ex.emotion);
    const fallenDriver = scene.id === 'mma-zuli-11-knockout' && ch.id === 'mma-kierowca-nocny' && /leży na podłodze/i.test(scene.text) && sceneTime >= speakDuration * .8;
    const coinP = coinProgress(sceneTime, dur);
    const choking = isCoinChoking(scene.id, ch.id, coinP);
    const lookingUp = ch.id === 'krakow-andrzej' && (scene.id === GATE_CALL || (scene.id === COIN_THROW && coinP < COIN_GULP));
    const gateMouth = gateDialogueMouth(scene, ch.id, sceneTime, speakDuration, mouthOpen);
    const rigW = 196 * ch.widthScale, rigH = 248 * ch.heightScale;
    const throatReach = choking ? { lx: rigW * .05, ly: -rigH * .50, bringFront: true } : undefined;
    const tossReach = scene.id === COIN_THROW && ch.id === 'krakow-lebron-habit' ? {
      lx: rigW * (.40 + .16 * Math.min(1, coinP / .16)), ly: -rigH * (.62 - .12 * Math.min(1, coinP / .16)), bringFront: true,
    } : undefined;
    const extraDrawOptions = {
      patronHabit: ch.id === 'krakow-lebron-habit' && scene.id.startsWith('krakow-'),
      x: putX,
      y: visualY,
      scale: putScale,
      rotation: spiderTransform ? 0 : tr.rotation + motion.rotation + (((keyRotationDeg ?? ex.rotation) ?? 0) * Math.PI) / 180,
      emotion: getMmaActionEmotion(scene.id, ch.id, sceneTime, ex.emotion),
      armPose: isCrowd ? ex.armPose : getMmaActionPose(scene.id, ch.id, sceneTime, ex.armPose, speakDuration),
      surprisedO: scene.id === COIN_THROW && ch.id === 'krakow-andrzej' && !choking,
      gaze: lookingUp ? {x: ex.flipX ? -.65 : .65, y: -1} : undefined,
      mouthOpen: choking ? .35 + .35 * (.5 + .5 * Math.sin(sceneTime * 14)) : coinSurpriseMouth(scene.id, ch.id, coinP) ?? gateMouth ?? (narratedSpiderQuestion ? mouthOpen : 0),
      blink: isBlinkingAt(sceneTime, idx + 2.1),
      eyesClosed: Boolean(ex.eyesClosed),
      brandedCardboardCrown: (scene.id.startsWith('mma-zuli-') || scene.id === 'sc-1796836953106') && ch.id === 'mma-spioch-korona',
      bruisedEye: scene.id === 'sc-1796836905161' && ch.id === 'mma-kierowca-nocny' && sceneTime > .35,
      // Tłum NIE odbija się lustrzanie. Wcześniej prawa połowa była flipX,
      // przez co napis „TYSKIE” na kartonowej koronie czytał się jako „EKSIYT”.
      // Różnorodność robimy kolorem ubrania i pozycją, nie odbiciem.
      flipX: spiderTransform ? false : isCrowd ? false : ex.flipX,
      isSpeaking: (gateMouth !== undefined ? gateMouth > .08 : narratedSpiderQuestion && mouthOpen > 0.08),
      time: fallenDriver ? speakDuration * .8 : sceneTime,
      boilEnabled,
      hideFeet: ex.slot.startsWith('closeup-') || isBusSeat || Boolean(spiderTransform),
      hideShadow: hasFg || behindCounter || Boolean(spiderTransform) || Math.abs(tr.rotation) > 0.15,
      phaseOffset: (idx + 1) * 1.45,
      entranceProgress: spiderTransform || (/^(wyplata-|krakow-|mma-zuli-)/.test(scene.id) && castEnterSec === 0) ? 1 : isPlaying ? Math.min(1, Math.max(0, (sceneTime - castEnterSec - 0.03 * idx) / 0.22)) : 1,
      depthBlurPx: isPeek && !behindCounter && !fastMode && !skipCharBlur ? 1.45 * rs : 0,
      dimAmount: isPeek ? (behindCounter ? 0.05 : fastMode || skipCharBlur ? 0.12 : 0.1) : ex.slot.startsWith('closeup-') ? 0 : 0.03,
      handTargetOverride: throatReach ?? tossReach ?? pocketReach ?? leverGrab?.reach,
    };
    renderedExtraHands.set(ch.id, extraDrawOptions);
    drawCharacter(ctx, ch, extraDrawOptions);
    if (scene.id === 'krakow-14-hejnal' && ch.id === 'krakow-hejnalista' && scene.prop?.id === 'trabka') {
      const mouth=getCharacterMouthPosition(ch,extraDrawOptions);
      const scale=Math.min(1.12,196*ch.widthScale*putScale*.85/(Math.min(w,h)*.22));
      const unit=Math.min(w,h)*.22*scale/120,angle=-6*Math.PI/180;
      // Local mouthpiece (-70,-2), including the artwork's -6px translation.
      drawProp(ctx,{...scene.prop,x:(mouth.x+70*unit*Math.cos(angle)-2*unit*Math.sin(angle))/w,y:(mouth.y+70*unit*Math.sin(angle)+2*unit*Math.cos(angle))/h,scale,rotation:-6,stickerOutline:false,anchor:'free'},w,h,sceneTime,fastMode);
    }

    if (ch.id === 'krakow-lebron-habit' && ['krakow-18-patron', 'krakow-21-brama', 'krakow-22-pieciozlotowka'].includes(scene.id)) {
      const bodyH = 248 * ch.heightScale * putScale;
      drawGoldChain(ctx, w, h, bodyH * .75, sceneTime, putX, visualY - bodyH * .38, bodyH * .14);
    }
    if (pocketReach) {
      drawKrakowPocketCoins(
        ctx,
        w,
        h,
        ch,
        {
          x: visualX,
          y: visualY,
          scale: visualScale,
          emotion: getMmaActionEmotion(scene.id, ch.id, sceneTime, ex.emotion),
          armPose: getMmaActionPose(scene.id, ch.id, sceneTime, ex.armPose, speakDuration),
          flipX: ex.flipX,
          rotation: tr.rotation + motion.rotation,
          time: sceneTime,
          phaseOffset: (idx + 1) * 1.45,
          handTargetOverride: pocketReach,
        },
        pocketReach,
        Boolean(ex.flipX)
      );
    }
    // Notatka: „dodaj animację, że ziomek patrzy na zegarek”. Ziomek jest tu
    // obsadą (mówi narrator), więc tarczę doliczamy do jego podniesionej dłoni.
    if (!isCrowd && scene.id === 'sc-1796836536746' && ch.id === 'mma-spioch') {
      const watchHand = getCharacterHandPosition(ch, {
        x: visualX, y: visualY, scale: visualScale,
        emotion: getMmaActionEmotion(scene.id, ch.id, sceneTime, ex.emotion),
        armPose: getMmaActionPose(scene.id, ch.id, sceneTime, ex.armPose, speakDuration),
        flipX: ex.flipX, rotation: tr.rotation, time: sceneTime, phaseOffset: (idx + 1) * 1.45,
      });
      const u = Math.min(w, h) / 720;
      const dial = 26 * u;
      ctx.save();
      ctx.translate(watchHand.x, watchHand.y);
      ctx.rotate(-.15);
      ctx.fillStyle = '#17212b'; ctx.strokeStyle = '#090d13'; ctx.lineWidth = Math.max(2.4, 3.4 * u);
      ctx.beginPath(); ctx.roundRect(-dial * 1.2, -dial * .8, dial * 2.4, dial * 1.6, dial * .3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a8edce';
      ctx.beginPath(); ctx.roundRect(-dial, -dial * .62, dial * 2, dial * 1.24, dial * .22); ctx.fill();
      // Wskazówki na 6:00 — dokładnie ta godzina, o której budzi się bohater.
      ctx.strokeStyle = '#102c25'; ctx.lineWidth = Math.max(1.6, 2.2 * u); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, dial * .46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -dial * .30); ctx.stroke();
      ctx.fillStyle = '#102c25'; ctx.font = `bold ${Math.round(13 * u)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('06:00', 0, dial * .05);
      ctx.restore();
    }
    if (isCrowd && idx === 1) {
      const hand = getCharacterHandPosition(ch, { x: visualX, y: visualY, scale: visualScale, emotion: ex.emotion, armPose: ex.armPose, flipX: idx >= 2, rotation: tr.rotation, time: sceneTime, phaseOffset: (idx + 1) * 1.45 });
      const u = Math.min(w, h) / 720;
      ctx.save(); ctx.translate(hand.x, hand.y); ctx.rotate(-.12);
      ctx.fillStyle = '#c8c9c5'; ctx.strokeStyle = '#15191c'; ctx.lineWidth = Math.max(1.5, 2*u);
      ctx.beginPath(); ctx.roundRect(-7*u,-20*u,14*u,22*u,3*u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b84539'; ctx.fillRect(-6*u,-14*u,12*u,6*u); ctx.restore();
    }
  };

  // Keyframed hand-to-mouth / soy-sauce dipping / lottery money-rain animation state!
  const propAction = activeProp ? activeProp.action ?? 'none' : 'none';
  const smoothstep = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / Math.max(0.0001, b - a)));
    return t * t * (3 - 2 * t);
  };
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  let actionHandTarget: { lx: number; ly: number; bringFront?: boolean } | undefined;
  let actionMouthOverride = mouthOpen;
  let actionPuffCheeks = 0;
  let actionSoyDip = 0;
  let actionHideRoll = false;
  let actionSquishX = 1;
  let actionSquishY = 1;
  let actionRotOffset = 0;
  let actionShakeX = 0;
  let actionShakeY = 0;
  let actionStrainAlpha = 0;
  let actionChompAlpha = 0;
  let actionSplashPhase = 0; // 0..1 while dipping into soy bowl
  let actionDripPhase = 0;   // 0..1 while lifting wet soy roll to mouth
  let dipBowlWorld: { x: number; y: number; scale: number } | null = null;

  if (speaker && activeProp && propAction !== 'none') {
    const spkTr = adjustSlot(scene.speakerSlot, speaker.id);
    const spkScale = spkTr.scale * scene.speakerScale;
    const mouthLoc = getCharacterMouthLocal(speaker);
    const hw = mouthLoc.baseW / 2;
    const ay = speaker.bodyShape === 'buff' ? -mouthLoc.baseH * 0.48 : speaker.bodyShape === 'athletic' ? -mouthLoc.baseH * 0.46 : -mouthLoc.baseH * 0.36;
    const isLive = isPlaying || sceneTime > 0.025;
    const sign = scene.speakerFlipX ? -1 : 1;

    if (propAction === 'dip-and-eat') {
      // Paused at t=0 shows crisp iconic mid-dip hero frame so user instantly recognizes it in editor!
      const p = isLive ? tNorm : 0.34;
      // Place ceramic soy-sauce bowl solidly on table right in front of speaker
      const surfY = hasFg ? getPropSurfaceY(scene, aspect, h) : Math.min(h * 0.84, spkTr.y - mouthLoc.baseH * 0.14 * spkScale);
      const bowlX = Math.max(w * 0.14, Math.min(w * 0.86, spkTr.x + sign * Math.min(w * 0.17, hw * 2.15 * spkScale)));
      const bowlY = surfY - 22 * (Math.min(w, h) / 720);
      dipBowlWorld = { x: bowlX, y: bowlY, scale: Math.max(0.72, Math.min(1.05, activeProp.scale * 0.92)) };

      // Convert bowl top center to speaker-local coordinates so chopsticks physically dunk straight INTO the black sauce!
      const bowlLx = ((bowlX - spkTr.x) * sign) / Math.max(0.1, spkScale);
      const bowlLy = (bowlY - spkTr.y) / Math.max(0.1, spkScale);
      // Offset hand back along the chopsticks so the roll tip (at local -18, 0 vs grip 44, -12) lands inside the sauce!
      const startLx = hw * 1.38;
      const startLy = ay - 16;
      const dipLx = bowlLx + 40;
      const dipHoverLy = bowlLy - 80;
      const dipDeepLy = bowlLy - 42;
      const eatLx = mouthLoc.lx + 54;
      const eatLy = mouthLoc.ly - 4;

      if (p < 0.22) {
        const k = smoothstep(0, 0.22, p);
        actionHandTarget = { lx: lerp(startLx, dipLx, k), ly: lerp(startLy, dipHoverLy, k) - Math.sin(k * Math.PI) * 18, bringFront: true };
        actionRotOffset = lerp(-6, -24, k);
      } else if (p < 0.46) {
        // Double jaunty dunk right into the soy bowl with ripple + tiny glossy splash drops!
        const k = (p - 0.22) / 0.24;
        const dunk = Math.sin(Math.min(1, k * 2) * Math.PI) * 0.92 + (k > 0.5 ? Math.sin((k - 0.5) * 2 * Math.PI) * 1.0 : 0);
        actionHandTarget = { lx: dipLx, ly: lerp(dipHoverLy, dipDeepLy, Math.min(1, dunk)), bringFront: true };
        actionRotOffset = lerp(-24, -36, Math.min(1, dunk));
        actionSoyDip = smoothstep(0.24, 0.38, p);
        actionSplashPhase = k;
      } else if (p < 0.72) {
        // Smooth dripping arc up to widening mouth!
        const k = smoothstep(0.46, 0.72, p);
        actionHandTarget = {
          lx: lerp(dipLx, eatLx, k),
          ly: lerp(dipHoverLy, eatLy, k) - Math.sin(k * Math.PI) * 34,
          bringFront: true,
        };
        actionRotOffset = lerp(-26, 6, k);
        actionSoyDip = 1;
        actionDripPhase = k;
        actionMouthOverride = Math.max(mouthOpen, 0.25 + smoothstep(0.48, 0.70, p) * 0.72);
      } else if (p < 0.80) {
        // Pop roll straight into mouth + comic CHOMP action ticks!
        const k = smoothstep(0.72, 0.80, p);
        actionHandTarget = { lx: lerp(eatLx, eatLx - 10, Math.sin(k * Math.PI)), ly: eatLy + k * 6, bringFront: true };
        actionRotOffset = lerp(6, 14, k);
        actionSoyDip = 1;
        actionHideRoll = p >= 0.755;
        actionMouthOverride = p < 0.755 ? 0.96 : 0.14;
        actionChompAlpha = Math.sin(k * Math.PI);
        actionPuffCheeks = smoothstep(0.75, 0.80, p) * 0.85;
      } else {
        // Lower empty chopsticks & chew happily with cute puffed cheeks!
        const k = smoothstep(0.80, 0.96, p);
        actionHandTarget = { lx: lerp(eatLx, startLx + 10, k), ly: lerp(eatLy, startLy + 22, k), bringFront: true };
        actionRotOffset = lerp(14, -4, k);
        actionHideRoll = true;
        actionPuffCheeks = 0.88 * (1 - smoothstep(0.95, 1.0, p) * 0.25);
        actionMouthOverride = Math.max(mouthOpen * 0.45, Math.abs(Math.sin(sceneTime * 10.5)) * 0.22);
      }
    } else if (propAction === 'stuff-mouth') {
      // Cramming the HUGE fist-sized giant-sushi roll straight into ODLOTek's wide-stretched mouth!
      const p = isLive ? tNorm : 0.56;
      const readyLx = hw * 1.32;
      const readyLy = ay - 20;
      const jamLx = mouthLoc.lx + 18;
      const jamLy = mouthLoc.ly + 24;
      // Two comedic attempts: shove #1 (0.14..0.46), pull back slightly, shove #2 HARDER (0.50..0.94)!
      let push = 0;
      if (p < 0.16) {
        push = smoothstep(0, 0.16, p) * 0.72;
      } else if (p < 0.42) {
        push = 0.72 + Math.sin(smoothstep(0.16, 0.42, p) * Math.PI) * 0.28;
      } else if (p < 0.52) {
        push = lerp(0.72, 0.56, Math.sin(((p - 0.42) / 0.10) * Math.PI));
      } else if (p < 0.92) {
        push = 0.72 + Math.sin(Math.min(1, (p - 0.52) / 0.24) * Math.PI * 0.5) * 0.34;
      } else {
        push = lerp(1.06, 0.82, smoothstep(0.92, 1.0, p));
      }
      const contact = Math.max(0, (push - 0.68) / 0.38);
      const jitterT = isLive ? sceneTime * 42 : 4.2;
      actionShakeX = Math.sin(jitterT) * contact * 5.2;
      actionShakeY = Math.cos(jitterT * 1.3) * contact * 3.8;
      actionHandTarget = {
        lx: lerp(readyLx, jamLx, Math.min(1.06, push)) + actionShakeX * 0.45,
        ly: lerp(readyLy, jamLy, Math.min(1.06, push)) + actionShakeY * 0.45,
        bringFront: true,
      };
      actionSquishX = 1 - contact * 0.16;
      actionSquishY = 1 + contact * 0.18;
      actionRotOffset = contact * Math.sin(jitterT * 0.45) * 8;
      actionMouthOverride = Math.max(mouthOpen, 0.62 + contact * 0.38);
      actionPuffCheeks = 0.35 + contact * 0.62;
      actionStrainAlpha = contact;
    } else if (propAction === 'hover-mouth') {
      // Suspenseful slow approach: giant sushi hovers & trembles inches from progressively widening mouth!
      const p = isLive ? tNorm : 0.62;
      const farLx = hw * 1.48;
      const farLy = mouthLoc.ly + 24;
      const nearLx = mouthLoc.lx + 68;
      const nearLy = mouthLoc.ly + 10;
      const k = smoothstep(0, 1, p);
      const tremble = (0.25 + k * 0.75) * 3.8;
      const jt = isLive ? sceneTime * 34 : 3.1;
      actionShakeX = Math.sin(jt) * tremble;
      actionShakeY = Math.cos(jt * 1.4) * tremble * 0.75;
      actionHandTarget = {
        lx: lerp(farLx, nearLx, k) + actionShakeX * 0.4,
        ly: lerp(farLy, nearLy, k) + actionShakeY * 0.4,
        bringFront: true,
      };
      actionRotOffset = Math.sin(jt * 0.5) * (2 + k * 5);
      // Mouth stretches wider… wider… EVEN WIDER!
      actionMouthOverride = Math.max(mouthOpen, 0.28 + k * 0.72);
      actionStrainAlpha = k * 0.48;
    }
  }

  const drawSpeakerBody = (behindCounter: boolean) => {
    if (!speaker) return;
    if (!isCastPresent(scene.speakerEnterAt, scene.speakerExitAt, sceneTime, dur)) return;
    const speakerEnterSec = castPresenceWindow(scene.speakerEnterAt, scene.speakerExitAt, speakDuration).from;
    let tr = adjustSlot(scene.speakerSlot, speaker.id);
    const speakerKeyed = speaker.id === 'pajaczek-mietek' ? null : sampleCastKeys(scene.speakerKeys, sceneTime, speakDuration);
    if (speakerKeyed) {
      tr = { ...tr, x: w * speakerKeyed.x, y: h * speakerKeyed.y };
      if (typeof speakerKeyed.rotation === 'number') tr = { ...tr, rotation: (speakerKeyed.rotation * Math.PI) / 180 };
    }
    const spiderSpeaker = speaker.id === 'pajaczek-mietek' ? spiderBeat : null;
    const spkScale = (spiderSpeaker?.scale ?? tr.scale * scene.speakerScale) * actBodyBoost;
    if (spiderSpeaker) drawSpiderStoryThread(ctx, spiderSpeaker, speaker, w, h, sceneTime, 0, activeSpeaking, scene.emotion);
    drawCharacter(ctx, speaker, {
      x: spiderSpeaker?.x ?? (tr.x + actionShakeX * 0.35),
      y: spiderSpeaker?.y ?? (tr.y + actionShakeY * 0.25),
      scale: spkScale,
      emotion: getMmaActionEmotion(scene.id, speaker.id, sceneTime, scene.emotion),
      armPose: getMmaActionPose(scene.id, speaker.id, sceneTime, scene.armPose, speakDuration),
      rotation: spiderSpeaker ? 0 : tr.rotation,
      mouthOpen: actionMouthOverride,
      blink: isBlinkingAt(sceneTime, 0.4),
      flipX: scene.speakerFlipX,
      isSpeaking: activeSpeaking,
      time: sceneTime,
      boilEnabled,
      hideFeet: scene.speakerSlot.startsWith('closeup-'),
      hideShadow: Boolean(spiderSpeaker) || hasFg || behindCounter,
      phaseOffset: 0,
      entranceProgress: spiderSpeaker || (/^(wyplata-|krakow-|mma-zuli-)/.test(scene.id) && speakerEnterSec === 0) ? 1 : isPlaying ? Math.min(1, Math.max(0, (sceneTime - speakerEnterSec) / 0.19)) : 1,
      handTargetOverride: actionHandTarget,
      puffCheeks: actionPuffCheeks,
    });
  };

  const drawSpeakerHandProp = () => {
    if (!speaker || !activeProp || propAnchor !== 'hand') return;
    const tr = adjustSlot(scene.speakerSlot, speaker.id);
    const spkScale = tr.scale * scene.speakerScale;
    const hand = getCharacterHandPosition(speaker, {
      x: tr.x + actionShakeX * 0.35,
      y: tr.y + actionShakeY * 0.25,
      scale: spkScale,
      emotion: getMmaActionEmotion(scene.id, speaker.id, sceneTime, scene.emotion),
      armPose: getMmaActionPose(scene.id, speaker.id, sceneTime, scene.armPose, speakDuration),
      rotation: tr.rotation,
      mouthOpen: actionMouthOverride,
      flipX: scene.speakerFlipX,
      isSpeaking: activeSpeaking,
      time: sceneTime,
      phaseOffset: 0,
      entranceProgress: entrance,
      handTargetOverride: actionHandTarget,
    });
    const renderPropId = propAction === 'dip-and-eat' ? 'mini-sushi' : activeProp.id;
    const metric = PROP_METRICS[renderPropId] ?? PROP_METRICS.custom;
    const effScale = (propAction === 'dip-and-eat' ? Math.max(0.86, activeProp.scale * 0.96) : activeProp.scale) * popScale;
    const sPx = (Math.min(w, h) * 0.22 * effScale) / 120;
    const rotDeg = activeProp.rotation + (hand.tilt * 180) / Math.PI + (hand.flipX ? -actionRotOffset : actionRotOffset);
    const rad = (rotDeg * Math.PI) / 180;
    const gx = metric.gripX * (hand.flipX ? -1 : 1) * sPx;
    const gy = metric.gripY * sPx;
    // Rotate local grip offset so exact grip point lands on (hand.x, hand.y)
    const cx = hand.x - (gx * Math.cos(rad) - gy * Math.sin(rad)) + actionShakeX;
    const cy = hand.y - (gx * Math.sin(rad) + gy * Math.cos(rad)) + actionShakeY;
    // Mirror mini-sushi chopsticks cleanly when character faces left
    if (renderPropId === 'mini-sushi' && hand.flipX) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(-1, 1);
      ctx.translate(-cx, -cy);
      drawProp(
        ctx,
        {
          ...activeProp,
          id: renderPropId,
          x: cx / w,
          y: cy / h,
          scale: effScale,
          rotation: -rotDeg,
          stickerOutline: false,
        },
        w,
        h,
        sceneTime,
        fastMode,
        {
          showFlightTrail: false,
          soyDipAmount: actionSoyDip,
          hideRoll: actionHideRoll,
          squishX: actionSquishX,
          squishY: actionSquishY,
        }
      );
      ctx.restore();
    } else {
      drawProp(
        ctx,
        {
          ...activeProp,
          id: renderPropId,
          x: cx / w,
          y: cy / h,
          scale: effScale,
          rotation: rotDeg,
          stickerOutline: false,
        },
        w,
        h,
        sceneTime,
        fastMode,
        {
          showFlightTrail: false,
          soyDipAmount: actionSoyDip,
          hideRoll: actionHideRoll,
          squishX: actionSquishX,
          squishY: actionSquishY,
        }
      );
    }

    // Falling glossy dark soy droplet while lifting the freshly dipped roll!
    if (propAction === 'dip-and-eat' && actionDripPhase > 0.05 && actionDripPhase < 0.88 && !actionHideRoll) {
      const dropLoop = (actionDripPhase * 2.2) % 1;
      const rollTipX = cx + (hand.flipX ? 18 : -18) * sPx;
      const rollTipY = cy + 16 * sPx + dropLoop * dropLoop * 56 * (Math.min(w, h) / 720);
      const dropAlpha = 1 - Math.max(0, (dropLoop - 0.65) / 0.35);
      ctx.save();
      ctx.globalAlpha = dropAlpha;
      ctx.fillStyle = '#240f05';
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(rollTipX, rollTipY - 9 * sPx);
      ctx.quadraticCurveTo(rollTipX + 6 * sPx, rollTipY + 2 * sPx, rollTipX, rollTipY + 6 * sPx);
      ctx.quadraticCurveTo(rollTipX - 6 * sPx, rollTipY + 2 * sPx, rollTipX, rollTipY - 9 * sPx);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Crisp comic CHOMP burst rays when roll pops into mouth!
    if (propAction === 'dip-and-eat' && actionChompAlpha > 0.08) {
      const mLoc = getCharacterMouthLocal(speaker);
      const mx = tr.x + (scene.speakerFlipX ? -1 : 1) * mLoc.lx * spkScale;
      const my = tr.y + mLoc.ly * spkScale;
      ctx.save();
      ctx.translate(mx, my);
      ctx.globalAlpha = actionChompAlpha;
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = Math.max(4, 5.5 * spkScale);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 + 0.3;
        const r0 = 26 * spkScale;
        const r1 = (44 + actionChompAlpha * 16) * spkScale;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
        ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Comic strain / effort burst ticks around mouth while stuffing/hovering the giant roll!
    if ((propAction === 'stuff-mouth' || propAction === 'hover-mouth') && actionStrainAlpha > 0.12) {
      const mLoc = getCharacterMouthLocal(speaker);
      const mx = tr.x + (scene.speakerFlipX ? -1 : 1) * mLoc.lx * spkScale;
      const my = tr.y + mLoc.ly * spkScale;
      ctx.save();
      ctx.translate(mx, my);
      ctx.globalAlpha = Math.min(1, actionStrainAlpha * 0.95);
      ctx.lineCap = 'round';
      const rays = propAction === 'stuff-mouth' ? 8 : 4;
      for (let i = 0; i < rays; i++) {
        const ang = (i * Math.PI * 2) / rays + (propAction === 'stuff-mouth' ? 0.2 : Math.PI * 0.25);
        const r0 = (propAction === 'stuff-mouth' ? 48 : 38) * spkScale;
        const r1 = r0 + (16 + actionStrainAlpha * 14) * spkScale;
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = Math.max(5, 6.5 * spkScale);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
        ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.stroke();
        ctx.strokeStyle = propAction === 'stuff-mouth' ? '#ff3d1f' : '#ffe600';
        ctx.lineWidth = Math.max(2.6, 3.6 * spkScale);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw crisp cartoon gripping thumb/fingers over the grip point so the prop sits naturally IN the hand!
    if (!metric.hideThumb && speaker.bodyShape !== 'cat-mask') {
      ctx.save();
      ctx.translate(hand.x, hand.y);
      ctx.rotate(rad * 0.5);
      ctx.fillStyle = hand.bodyColor;
      ctx.strokeStyle = hand.strokeColor;
      ctx.lineWidth = Math.max(2.6, hand.strokeW * 0.82);
      ctx.beginPath();
      ctx.ellipse(0, 0, hand.handR * 0.92, hand.handR * 0.68, hand.flipX ? -0.25 : 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };

  /** Attach a directed prop to an extra's rendered hand without rewriting the creator's cast record. */
  const drawExtraHandProp = (holderId: string, prop: SceneProp, yNudge = 0) => {
    const ex = scene.extras.find((item) => item.characterId === holderId);
    const ch = characters.find((item) => item.id === holderId);
    if (!ex || !ch) return;
    const tr = adjustSlot(ex.slot, ch.id);
    const isPeek = ex.slot.startsWith('peek-');
    const holderScale = tr.scale * ex.scale * (isPeek ? 0.94 : 1);
    const hand = getCharacterHandPosition(ch, (scene.id.startsWith('wyplata-') || ['krakow-12-rynek-bida','krakow-15-budowa'].includes(scene.id) ? renderedExtraHands.get(holderId) : undefined) ?? {
      x: tr.x,
      y: tr.y - (isPeek ? h * 0.012 : 0),
      scale: holderScale,
      emotion: getMmaActionEmotion(scene.id, ch.id, sceneTime, ex.emotion),
      armPose: getMmaActionPose(scene.id, ch.id, sceneTime, ex.armPose, speakDuration),
      flipX: ex.flipX,
      isSpeaking: false,
      time: sceneTime,
      phaseOffset: 1.45,
      entranceProgress: isPlaying ? Math.min(1, Math.max(0, sceneTime / 0.22)) : 1,
    });
    if (scene.id === 'sc-1796836536746' && holderId === 'mma-spioch') {
      const u = Math.min(w, h) / 720;
      ctx.save(); ctx.translate(hand.x, hand.y); ctx.rotate(-.15);
      ctx.fillStyle = '#17212b'; ctx.strokeStyle = '#090d13'; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.roundRect(-27*u,-18*u,54*u,36*u,6*u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a8edce'; ctx.fillRect(-22*u,-13*u,44*u,26*u);
      ctx.fillStyle = '#102c25'; ctx.font = `bold ${14*u}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('06:00',0,0);
      ctx.restore(); return;
    }
    drawProp(
      ctx,
      { ...prop, x: hand.x / w, y: hand.y / h + yNudge, stickerOutline: false, anchor: 'free' },
      w,
      h,
      sceneTime,
      fastMode,
      { showFlightTrail: false }
    );
  };

  // Helper: render a prop grounded flush onto its physical resting surface (table, counter, desk, or floor) with flat contact shadow!
  const drawGroundedSurfaceProp = () => {
    if (!activeProp) return;
    const metric = PROP_METRICS[activeProp.id] ?? PROP_METRICS.custom;
    const effScale = activeProp.scale * popScale;
    const sPx = (Math.min(w, h) * 0.22 * effScale) / 120;
    const surfY = getPropSurfaceY(scene, aspect, h);
    // Keep bottom edge locked flush to surfY even during the snappy pop-in!
    const centerY = surfY - metric.bottomY * sPx;
    drawProp(
      ctx,
      {
        ...activeProp,
        y: centerY / h,
        scale: effScale,
      },
      w,
      h,
      sceneTime,
      fastMode,
      {
        contactShadow: true,
        surfaceBottomPx: surfY + Math.max(2, 2.5 * sPx),
        showFlightTrail: false,
      }
    );
  };

  if (isZabkaSplit) {
    // True 3-plane depth order inside Żabka:
    //   Plane A: ONLY cashier ('szef') behind left checkout counter
    orderedExtras.forEach((ex, idx) => {
      if (isZabkaCashier(ex.characterId)) drawOneExtra(ex, idx, true);
    });
    const speakerIsCashier = Boolean(speaker && isZabkaCashier(speaker.id));
    if (speakerIsCashier) drawSpeakerBody(true);

    //   Plane B: 3D left-side checkout counter island + any 'surface' prop placed ON the counter (x <= limit)
    drawZabkaCounter(ctx, aspect, w, h, sceneTime);
    const counterLimit = aspect === '9:16' ? 0.47 : 0.43;
    if (activeProp && propAnchor === 'surface' && activeProp.x <= counterLimit) {
      drawGroundedSurfaceProp();
    }
    // Cashier reaching OVER the counter with a handheld item (e.g. z13 hot-dog!) draws cleanly above counter lip!
    if (speakerIsCashier) drawSpeakerHandProp();

    //   Plane C: ALL customers standing IN FRONT OF / beside the counter on the tiled store floor (full feet + shadows!)
    orderedExtras.forEach((ex, idx) => {
      if (!isZabkaCashier(ex.characterId)) drawOneExtra(ex, idx, false);
    });
    if (speaker && !speakerIsCashier) {
      drawSpeakerBody(false);
      drawSpeakerHandProp();
    }
    if (activeProp && propAnchor === 'surface' && activeProp.x > counterLimit) {
      drawGroundedSurfaceProp();
    }
  } else if (isNightBench) {
    // Cozy 3-plane park bench layering: oak backrest -> seated buddies side-by-side -> front seat plank, dangling legs & armrests -> shared handheld item!
    drawNightBenchBack(ctx, aspect, w, h);
    const sitters: Array<{ x: number; scale: number; char: CharacterConfig; flipX: boolean }> = [];
    orderedExtras.forEach((ex, idx) => {
      const ch = characters.find((c) => c.id === ex.characterId);
      if (!ch) return;
      if (!isCastPresent(ex.enterAt, ex.exitAt, sceneTime, dur)) return;
      const tr = adjustSlot(ex.slot, ch.id);
      const effS = tr.scale * ex.scale;
      sitters.push({ x: tr.x, scale: effS, char: ch, flipX: ex.flipX });
      drawCharacter(ctx, ch, {
        x: tr.x,
        y: tr.y,
        scale: effS,
        emotion: ex.emotion,
        armPose: ex.armPose,
        mouthOpen: 0,
        blink: isBlinkingAt(sceneTime, idx + 2.1),
        flipX: ex.flipX,
        isSpeaking: false,
        time: sceneTime,
        boilEnabled,
        hideFeet: true,
        hideShadow: true,
        phaseOffset: (idx + 1) * 1.45,
        entranceProgress: isPlaying ? Math.min(1, Math.max(0, (sceneTime - 0.03 * idx) / 0.22)) : 1,
        dimAmount: 0.02,
      });
    });
    if (speaker && isCastPresent(scene.speakerEnterAt, scene.speakerExitAt, sceneTime, dur)) {
      const tr = adjustSlot(scene.speakerSlot, speaker.id);
      const spkScale = tr.scale * scene.speakerScale;
      sitters.push({ x: tr.x, scale: spkScale, char: speaker, flipX: scene.speakerFlipX });
      drawCharacter(ctx, speaker, {
        x: tr.x,
        y: tr.y,
        scale: spkScale,
        emotion: scene.emotion,
        armPose: scene.armPose,
        mouthOpen,
        blink: isBlinkingAt(sceneTime, 0.4),
        flipX: scene.speakerFlipX,
        isSpeaking: activeSpeaking,
        time: sceneTime,
        boilEnabled,
        hideFeet: true,
        hideShadow: true,
        phaseOffset: 0,
        entranceProgress: entrance,
      });
    }
    drawNightBenchFront(ctx, aspect, w, h, sitters);
    // Draw shared hot-dog held in speaker's hand cleanly above bench front plank!
    drawSpeakerHandProp();
    if (activeProp && propAnchor === 'surface') {
      drawGroundedSurfaceProp();
    }
  } else {
    // Standard stage layering (all extras -> speaker -> speaker's hand prop -> floor prop).
    // Twórca może przestawić mówiącego POD obsadę (wtedy ktoś zasłania go z przodu).
    const speakerBehindExtras = Boolean(speaker && scene.speakerBehindExtras);
    if (speakerBehindExtras) drawSpeakerBody(false);
    if (scene.id === PATRON_SCENE_ID) drawPatronHoop(ctx, w, h, sceneTime, speakDuration);
    orderedExtras.forEach((ex, idx) => {
      if (!(spiderBeat && ex.characterId === 'pajaczek-mietek')) drawOneExtra(ex, idx, false);
    });
    if (scene.id === PATRON_SCENE_ID) {
      const shooter = characters.find(ch => ch.id === 'krakow-gap-drugi');
      const pose = renderedExtraHands.get('krakow-gap-drugi');
      if (shooter && pose) {
        // Hold above the head, then release from that exact pose (no jump from the chest).
        const hand = getCharacterHandPosition(shooter, { ...pose, armPose: 'both-up', time: Math.min(sceneTime, speakDuration * .80) });
        drawPatronBall(ctx, w, h, sceneTime, speakDuration, hand);
      }
    }
    // Day three is narrated, not spoken by the man, but the submitted plot says he arrives carrying the shovel.
    // Put that object in the on-stage extra's hand before the spider descends to ask the repeated question.
    // Notatka twórcy: „2 łopaty — on ma wejść przez drzwi z łopatą”. Rekwizyt
    // trafia do rąk mężczyzny i NIE jest rysowany drugi raz w dłoni mówcy.
    if (salaryPhoneHolder && scene.prop && isCastPresent(scene.propEnterAt, scene.propExitAt, sceneTime, dur)) {
      drawExtraHandProp(salaryPhoneHolder, { ...scene.prop, scale: Math.min(scene.prop.scale, 0.55) });
    }
    if (scene.id === 'krakow-12-rynek-bida' && scene.prop?.id === 'papiery-trening' && isCastPresent(scene.propEnterAt, scene.propExitAt, sceneTime, dur)) {
      const ch = characters.find(c => c.id === 'krakow-lebron');
      const pose = renderedExtraHands.get('krakow-lebron');
      if (ch && pose) {
        const progress = sceneTime / Math.max(.4, speakDuration);
        if (progress < .12 && scene.prop?.id === 'papiery-trening') drawExtraHandProp(ch.id, { ...scene.prop, scale: .18, stickerOutline: false });
        drawFallingPapers(ctx,w,h,Math.min(w,h),progress,sceneTime,getCharacterHandPosition(ch,pose));
      }
    }
    if (scene.id === 'krakow-15-budowa' && scene.prop?.id === 'pergamin-plan' && isCastPresent(scene.propEnterAt, scene.propExitAt, sceneTime, dur)) {
      drawExtraHandProp('krakow-lebron', { ...scene.prop, scale: .25, stickerOutline: false });
    }
    const shovelInManHand = scene.background === 'room-spider-door' && scene.speakerId !== 'spider-mezczyzna' && scene.prop?.id === 'lopata' && scene.prop.anchor === 'hand';
    if (shovelInManHand) {
      drawExtraHandProp('spider-mezczyzna', scene.prop!, -0.018);
    }
    if (speaker) {
      if (!speakerBehindExtras) drawSpeakerBody(false);
      // MMA uses the same precise physical-anchor principle as Sushi hand props, but keeps its creator scene data read-only.
      if (scene.id === 'sc-1796836536746') {
        drawExtraHandProp('mma-spioch', { id: 'zegarek', x: 0, y: 0, scale: 0.72, rotation: 0, stickerOutline: false, anchor: 'free' });
      }
      if (scene.id === 'mma06-zegarek') {
        drawExtraHandProp('mma-ziomek', { id: 'zegarek', x: 0, y: 0, scale: 0.74, rotation: 0, stickerOutline: false, anchor: 'free' });
      }
      if (scene.id === 'mma-zuli-16-rollo' && !scene.prop) {
        drawExtraHandProp('mma-spioch-korona', { id: 'kebab', x: 0, y: 0, scale: .76, rotation: 0, stickerOutline: false, anchor: 'free' });
        drawExtraHandProp('mma-typ-z-kregu', { id: 'kebab', x: 0, y: 0, scale: .65, rotation: 0, stickerOutline: false, anchor: 'free' });
      }
      if (scene.id === 'mma22-rollo') {
        drawExtraHandProp('mma-ziomek-crowned', { id: 'kebab', x: 0, y: 0, scale: 0.82, rotation: 0, stickerOutline: false, anchor: 'free' }, -0.035);
        drawExtraHandProp('mma-menel-1', { id: 'kebab', x: 0, y: 0, scale: 0.60, rotation: 0, stickerOutline: false, anchor: 'free' }, -0.025);
      }
      if (scene.id === 'mma23-szacunek') {
        drawExtraHandProp('mma-ziomek-crowned', { id: 'kebab', x: 0, y: 0, scale: 0.78, rotation: 0, stickerOutline: false, anchor: 'free' }, -0.03);
      }
      if (scene.id === 'mma17-bilet-po-kontroli') {
        drawProp(ctx, { id: 'bilet-ulgowy', x: h > w ? 0.49 : 0.515, y: h > w ? 0.79 : 0.80, scale: h > w ? 0.56 : 0.62, rotation: -6, stickerOutline: false, anchor: 'free' }, w, h, sceneTime, fastMode, { contactShadow: true, surfaceBottomPx: h * (h > w ? 0.805 : 0.816) });
      }
      // During dip-and-eat, draw the dipping chopsticks OVER the grounded soy bowl inside step 3c!
      if (propAction !== 'dip-and-eat' && !shovelInManHand && !(spiderBeat && speaker.id === 'pajaczek-mietek' && activeProp?.id === 'lopata')) {
        drawSpeakerHandProp();
      }
    } else if (scene.bannerText) {
      // Center bold narrator card text like SpongeBob/BEczKA intertitle (high-contrast even on yellow bg!)
      let fs = Math.round(Math.min(w, h) * 0.095);
      const isYellowBg = scene.background === 'solid-yellow';
      const fitFont = () => { ctx.font = `800 ${fs}px "Shantell Sans", "Fredoka", sans-serif`; };
      fitFont();
      let lines = wrapLines(ctx, scene.bannerText, w * 0.8);
      // Tytuł nie może wyjechać za kadr (długi wpis rozjeżdżał planszę na boki):
      // jeżeli najdłuższa linia przekracza 82% szerokości, zmniejszamy stopień.
      for (let guard = 0; guard < 12; guard++) {
        const widest = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
        if (widest <= w * 0.82) break;
        fs = Math.max(10, Math.round(fs * 0.9));
        fitFont();
        lines = wrapLines(ctx, scene.bannerText, w * 0.8);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        const ly = h * (scene.id === 'wyplata-22-meksyk' ? 0.15 : 0.45) + (i - (lines.length - 1) / 2) * fs * 1.25;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillText(ln, w / 2 + 6, ly + 8, w * 0.86);
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = fs * 0.24;
        ctx.strokeText(ln, w / 2, ly, w * 0.86);
        ctx.fillStyle = isYellowBg ? '#ffffff' : '#ffe600';
        ctx.fillText(ln, w / 2, ly, w * 0.86);
      });
    }

    // Silk and spider share the foreground, in front of the man in every story shot.
    if (spiderBeat) orderedExtras.forEach((ex, idx) => {
      if (ex.characterId === 'pajaczek-mietek') drawOneExtra(ex, idx, false);
    });

    // Floor-grounded surface prop when scene has no foreground table (1.0x camera matches floor!)
    if (activeProp && propAnchor === 'surface' && !hasFg) {
      drawGroundedSurfaceProp();
    }
  }
  ctx.restore();

  // Przejścia sceny: przenikanie z/do czerni oraz cross-dissolve z poprzedniej
  // sceny. Rysowane na końcu, więc działa tak samo w podglądzie i w eksporcie;
  // w pauzie nie zaciemniamy kadru, żeby dało się spokojnie ustawiać scenę.
  if (scene.transitionIn === 'dissolve' && isPlaying && options?.dissolveFrom) {
    const dissolveDur = Math.min(0.5, Math.max(0.2, speakDuration * 0.2));
    const p = Math.min(1, Math.max(0, sceneTime / dissolveDur));
    if (p < 1) {
      const prev = options.dissolveFrom;
      if (!dissolveScratch || dissolveScratch.width !== w || dissolveScratch.height !== h) {
        releaseCanvas(dissolveScratch);
        dissolveScratch = makeOffscreen(w, h);
      }
      const sctx = dissolveScratch?.getContext('2d');
      if (dissolveScratch && sctx) {
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, w, h);
        // Poprzednia scena w swoim ostatnim kadrze (bez własnych przejść).
        renderSceneFrame(
          sctx,
          prev.scene,
          characters,
          aspect,
          subtitleStyle,
          boilEnabled,
          Math.max(0, prev.speakDuration - 0.05),
          Math.max(0.2, prev.speakDuration),
          0,
          false,
          { fastMode: true, previewCache: false }
        );
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.drawImage(dissolveScratch, 0, 0, w, h);
        ctx.restore();
      }
    }
  }

  if (isPlaying && (scene.transitionIn === 'fade' || scene.transitionOut === 'fade')) {
    const fadeDur = Math.min(0.45, Math.max(0.15, speakDuration * 0.18));
    let fadeAlpha = 0;
    if (scene.transitionIn === 'fade') fadeAlpha = Math.max(fadeAlpha, 1 - Math.min(1, sceneTime / fadeDur));
    if (scene.transitionOut === 'fade') {
      const left = Math.max(0, speakDuration - sceneTime);
      fadeAlpha = Math.max(fadeAlpha, 1 - Math.min(1, left / fadeDur));
    }
    if (fadeAlpha > 0.002) {
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${fadeAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // 3b. Dedicated MMA transit foreground: near seats and poles create the same editable 2.5D depth grammar as Sushi's table.
  if (hasMmaAuthoredSet && (scene.background === 'room-bus-night' || scene.background === 'room-bus-morning')) {
    ctx.save();
    applyCamera(1.07);
    drawMmaBusForeground(ctx, scene, w, h, sceneTime);
    ctx.restore();
  }

  // 3c. Foreground furniture layer (tables, Żabka checkout counter, studio desk — drawn OVER characters with slight 1.07x parallax!)
  if (hasFg) {
    ctx.save();
    applyCamera(1.07);
    drawForegroundLayer(ctx, scene, aspect, w, h, sceneTime);
    // Table/counter/desk-grounded prop drawn INSIDE the exact same 1.07x parallax layer so it NEVER slides or floats off the wood!
    if (activeProp && propAnchor === 'surface') {
      drawGroundedSurfaceProp();
    }
    ctx.restore();
  }

  // 3c. Grounded soy-sauce dipping bowl + dynamic splash droplets + dipping chopsticks overlay for 'dip-and-eat'!
  if (propAction === 'dip-and-eat' && dipBowlWorld) {
    ctx.save();
    applyCamera(1.0);
    const rsBowl = Math.min(w, h) / 720;
    const surfY = hasFg ? getPropSurfaceY(scene, aspect, h) : dipBowlWorld.y + 34 * rsBowl;
    drawProp(
      ctx,
      {
        id: 'soy-sauce',
        x: dipBowlWorld.x / w,
        y: dipBowlWorld.y / h,
        scale: dipBowlWorld.scale,
        rotation: 0,
        stickerOutline: false,
      },
      w,
      h,
      sceneTime,
      fastMode,
      { contactShadow: true, surfaceBottomPx: surfY + 12 * rsBowl, hideBowlSticks: true }
    );
    // Dynamic soy-sauce ripples + glossy dark splash droplets while roll dunks in!
    if (actionSplashPhase > 0.04 && actionSplashPhase < 0.96) {
      const ring = (actionSplashPhase * 2) % 1;
      ctx.save();
      ctx.translate(dipBowlWorld.x, dipBowlWorld.y - 6 * rsBowl);
      ctx.strokeStyle = `rgba(255, 224, 178, ${((1 - ring) * 0.72).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, 3.2 * rsBowl);
      ctx.beginPath();
      ctx.ellipse(0, 0, (12 + ring * 34) * rsBowl, (4 + ring * 11) * rsBowl, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const spread = 14 + (i % 3) * 14;
        const dt = Math.min(1, ring * 1.15);
        const dx = side * spread * dt * rsBowl * 1.45;
        const dy = (-26 * dt + 34 * dt * dt) * rsBowl;
        ctx.fillStyle = '#240f05';
        ctx.globalAlpha = Math.max(0, 1 - dt * 0.95);
        ctx.beginPath();
        ctx.arc(dx, dy, (3.2 + (i % 2) * 1.6) * rsBowl, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    drawSpeakerHandProp();
    ctx.restore();
  }

  // 3d. Lively foreground rice-confetti spray erupting straight from ODLOTek's laughing mouth in room-rice-chaos!
  if (scene.background === 'room-rice-chaos' && speaker) {
    ctx.save();
    applyCamera(1.0);
    const spkTr = adjustSlot(scene.speakerSlot, speaker.id);
    const spkScale = spkTr.scale * scene.speakerScale;
    const mLoc = getCharacterMouthLocal(speaker);
    const sign = scene.speakerFlipX ? -1 : 1;
    const mx = spkTr.x + sign * (mLoc.lx + 10) * spkScale;
    const my = spkTr.y + mLoc.ly * spkScale;
    const baseT = isPlaying || sceneTime > 0.025 ? sceneTime : 0.42;
    const rsR = Math.min(w, h) / 720;
    for (let i = 0; i < 24; i++) {
      const cycle = (baseT * (1.25 + (i % 4) * 0.22) + i * 0.13) % 1;
      const spreadAng = ((i / 23) - 0.5) * 1.65 + (scene.speakerFlipX ? Math.PI : 0);
      const speed = (220 + (i % 5) * 95) * rsR;
      const rx = mx + Math.cos(spreadAng) * speed * cycle;
      const ry = my + Math.sin(spreadAng) * speed * cycle * 0.78 + cycle * cycle * 195 * rsR - 22 * cycle * rsR;
      const alpha = cycle < 0.08 ? cycle / 0.08 : cycle > 0.82 ? (1 - cycle) / 0.18 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(rx, ry);
      ctx.rotate(i * 1.7 + cycle * (i % 2 === 0 ? 7 : -6));
      if (i % 7 === 0) {
        ctx.fillStyle = '#18241b';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 2.2 * rsR;
        ctx.fillRect(-9 * rsR, -4.5 * rsR, 18 * rsR, 9 * rsR);
        ctx.strokeRect(-9 * rsR, -4.5 * rsR, 18 * rsR, 9 * rsR);
      } else if (i % 11 === 0) {
        ctx.fillStyle = '#ff7248';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 2.2 * rsR;
        ctx.beginPath();
        ctx.roundRect(-6 * rsR, -5 * rsR, 12 * rsR, 10 * rsR, 3 * rsR);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 2.6 * rsR;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10.5 * rsR, 5.2 * rsR, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // 3e. Lottery banknote rain + growing BIG PILE of 100 zł bills ('money-rain', e.g. su44 "wygrał w totka"!)
  if (propAction === 'money-rain') {
    ctx.save();
    applyCamera(1.02);
    const rsM = Math.min(w, h) / 720;
    const isVert = aspect === '9:16';
    const isLive = isPlaying || sceneTime > 0.025;
    // When paused at t=0 in editor, show rich midpoint preview (falling cash + large pile already built!)
    const p = isLive ? tNorm : 0.78;
    const animT = isLive ? sceneTime : 2.1;

    // Position the main treasure mountain on the open side beside speaker (right on su44 where ODLOTek stands left!)
    const pileCenterX = isVert
      ? w * 0.5
      : scene.speakerSlot.includes('right')
      ? w * 0.29
      : scene.speakerSlot.includes('left')
      ? w * 0.69
      : w * 0.5;
    const pileSpreadX = isVert ? w * 0.44 : scene.speakerSlot.includes('center') ? w * 0.44 : w * 0.29;
    // Rest pile slightly above bottom subtitle zone so both the mountain of cash AND subtitles stay razor-readable!
    const groundY = h * (isVert ? 0.82 : 0.825);
    const maxPileH = h * (isVert ? 0.27 : 0.39);

    // Deterministic pseudo-random helper so bills stack cleanly without frame flicker
    const hash = (n: number) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    const drawBill = (bx: number, by: number, scale: number, rot: number, flipY = 1, tintIdx = 0) => {
      const bw = 98 * rsM * scale;
      const bh = 48 * rsM * scale;
      const bodyCols = ['#22c55e', '#16a34a', '#2dd46f', '#1fb155'];
      const innerCols = ['#86efac', '#bbf7d0', '#6ee7b7', '#a7f3d0'];
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.scale(1, Math.max(0.24, Math.abs(flipY)));
      ctx.fillStyle = bodyCols[tintIdx % bodyCols.length];
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = Math.max(2.6, 4.2 * rsM * scale);
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 6 * rsM * scale);
      ctx.fill();
      ctx.stroke();
      // Inner lighter security border
      ctx.fillStyle = innerCols[tintIdx % innerCols.length];
      ctx.beginPath();
      ctx.roundRect(-bw * 0.40, -bh * 0.34, bw * 0.80, bh * 0.68, 3.5 * rsM * scale);
      ctx.fill();
      // Oval portrait seal
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.ellipse(0, 0, bw * 0.21, bh * 0.27, 0, 0, Math.PI * 2);
      ctx.fill();
      // Bold "100" denomination
      ctx.fillStyle = '#fef9c3';
      ctx.font = `900 ${Math.round(18 * rsM * scale)}px "Space Grotesk", "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('100', 0, 1 * rsM * scale);
      // Tiny golden "zł" corner pips
      ctx.fillStyle = '#14532d';
      ctx.font = `800 ${Math.round(9.5 * rsM * scale)}px "Space Grotesk", sans-serif`;
      ctx.fillText('zł', -bw * 0.31, -bh * 0.14);
      ctx.fillText('zł', bw * 0.31, bh * 0.16);
      ctx.restore();
    };

    const drawGoldCoin = (cx: number, cy: number, r: number, flipX = 1) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.32, Math.abs(flipX)), 1);
      ctx.fillStyle = '#ffe600';
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = Math.max(2, 3 * rsM);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.24, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // 1. Growing soft ground shadow beneath the accumulating cash mountain
    const totalPileBills = 64;
    const pileFill = smoothstep(0.06, 0.94, p);
    const visiblePileCount = Math.floor(pileFill * totalPileBills);
    if (visiblePileCount > 0) {
      const shRx = pileSpreadX * (0.48 + 0.64 * Math.min(1, pileFill * 1.15));
      const shRy = 26 * rsM * (0.5 + 0.5 * pileFill);
      const sg = ctx.createRadialGradient(pileCenterX, groundY + 10 * rsM, shRy * 0.2, pileCenterX, groundY + 10 * rsM, shRx);
      sg.addColorStop(0, 'rgba(10, 14, 10, 0.52)');
      sg.addColorStop(0.68, 'rgba(10, 14, 10, 0.22)');
      sg.addColorStop(1, 'rgba(10, 14, 10, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(pileCenterX, groundY + 10 * rsM, shRx, shRy, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Back mound silhouette + 58 overlapping stacked 100 zł banknotes growing layer-by-layer into a HUGE pile!
    for (let i = 0; i < totalPileBills; i++) {
      const spawnAt = 0.05 + (i / totalPileBills) * 0.87;
      if (p < spawnAt) continue;
      const settle = smoothstep(spawnAt, spawnAt + 0.09, p);
      // Pyramid/hill distribution: early bills build wide base, later bills tower higher near center peak!
      const tier = i / totalPileBills; // 0 = base, 1 = top peak
      const widthAtTier = (1 - tier * 0.72) * pileSpreadX * 1.06;
      const u = (hash(i * 3.17) * 2 - 1); // -1..1
      const finalX = pileCenterX + u * widthAtTier;
      // Bell-curve hill surface Y so the pile clearly forms a chunky cartoon heap!
      const dome = Math.cos(Math.min(1, Math.abs(u)) * Math.PI * 0.45);
      const finalY = groundY - (tier * maxPileH * (0.56 + 0.44 * dome) + hash(i * 7.31) * 18 * rsM);
      // Drop-in elastic bounce right as each bill lands onto the stack!
      const dropOffset = (1 - settle) * (1 - settle) * 220 * rsM;
      const bounce = settle > 0.65 && settle < 1 ? Math.sin(((settle - 0.65) / 0.35) * Math.PI) * -9 * rsM : 0;
      const rot = (hash(i * 5.43) - 0.5) * 0.78 + (1 - settle) * (i % 2 === 0 ? 0.55 : -0.55);
      const sc = 0.84 + hash(i * 9.13) * 0.28 + (tier > 0.75 ? 0.08 : 0);
      drawBill(finalX, finalY - dropOffset + bounce, sc, rot, 1, i);
      // Sprinkle shiny golden lotto coins tucked inside the pile!
      if (i % 5 === 2 && settle > 0.7) {
        drawGoldCoin(
          finalX + (hash(i * 11.7) - 0.5) * 34 * rsM,
          finalY - 12 * rsM,
          (11 + (i % 3) * 2.5) * rsM,
          1
        );
      }
    }

    // 3. Celebratory comic "JACKPOT" golden star glints shimmering over the huge cash pile!
    if (pileFill > 0.28) {
      const peakY = groundY - pileFill * maxPileH;
      for (let s = 0; s < 7; s++) {
        const twinkle = Math.max(0, Math.sin(animT * (4.2 + s * 0.6) + s * 1.9));
        if (twinkle < 0.12) continue;
        const sx = pileCenterX + (hash(s * 23.1) * 2 - 1) * pileSpreadX * 0.82;
        const sy = peakY + hash(s * 17.9) * maxPileH * 0.55 - 26 * rsM;
        const sr = (11 + (s % 3) * 5) * rsM * (0.45 + twinkle * 0.75);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(animT * 0.9 + s);
        ctx.fillStyle = '#fff566';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 2.4 * rsM;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          const rad = k % 2 === 0 ? sr : sr * 0.28;
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Continuous fluttering rain of 38 crisp 100 zł banknotes + tumbling gold coins falling from the top!
    //    Keep bills pouring richly onto the pile & edges without blocking the speaker's eyes/face!
    const rainCount = 38;
    const spkBoxX = speaker ? adjustSlot(scene.speakerSlot, speaker.id).x : -9999;
    const spkBoxY = speaker ? adjustSlot(scene.speakerSlot, speaker.id).y - h * 0.30 : -9999;
    for (let i = 0; i < rainCount; i++) {
      const speed = 0.52 + hash(i * 4.13) * 0.44;
      const phase = hash(i * 8.77);
      const overPile = i % 5 !== 0;
      const baseX = overPile
        ? pileCenterX + (hash(i * 2.91) * 2 - 1) * (pileSpreadX * 1.12)
        : w * (0.05 + hash(i * 6.37) * 0.90);
      const progress = (animT * speed + phase * 1.4) % 1.25;
      const y = -80 * rsM + progress * (groundY - pileFill * maxPileH * 0.30 + 100 * rsM);
      if (y > groundY - 8 * rsM) continue;
      // Gentle papery flutter sway side-to-side + 3D tumble flip!
      const sway = Math.sin(animT * (3.1 + (i % 4) * 0.7) + i * 1.7) * (26 + (i % 3) * 14) * rsM;
      const fx = baseX + sway;
      if (speaker && Math.abs(fx - spkBoxX) < w * 0.105 && Math.abs(y - spkBoxY) < h * 0.16) {
        continue;
      }
      const rot = Math.sin(animT * (2.8 + (i % 3) * 0.9) + i * 2.3) * 0.75 + (i % 2 === 0 ? 0.25 : -0.25);
      const flipY = Math.cos(animT * (4.4 + (i % 5) * 0.6) + i * 1.1);
      const sc = 0.68 + hash(i * 12.1) * 0.34;
      if (i % 6 === 0) {
        drawGoldCoin(baseX + sway * 0.4, y, (10 + (i % 3) * 2) * rsM, Math.cos(animT * 6 + i));
      } else {
        drawBill(fx, y, sc, rot, flipY, i + 1);
      }
    }

    ctx.restore();
  }

  // 4. Narrator cutaway sticker / comic presentation badge / manual prop
  //    On solid-* narrator backdrops, cutaway stickers gently float in the air beside the host;
  //    inside physical room-* scenes, ONLY the paper airplane 'samolocik' glides!
  if (
    activeProp &&
    propAction !== 'money-rain' &&
    !(scene.id === 'krakow-14-hejnal' && activeProp.id === 'trabka') &&
    !(scene.id === 'krakow-15-budowa' && activeProp.id === 'pergamin-plan') &&
    !(scene.id === 'krakow-12-rynek-bida' && activeProp.id === 'papiery-trening') &&
    !(scene.background === 'room-spider-door' && scene.speakerId === 'narrator' && activeProp.id === 'lopata' && propAnchor === 'hand' && scene.extras.some(ex => ex.characterId === 'spider-mezczyzna')) &&
    (propAnchor === 'badge' || propAnchor === 'free' || (propAnchor === 'hand' && !speaker))
  ) {
    ctx.save();
    applyCamera(1.03);
    const isSolidNarrator = scene.background.startsWith('solid-');
    const isFlyingPlane = propAnchor === 'free' && activeProp.id === 'samolocik';
    const glideY = isPlaying
      ? isFlyingPlane
        ? Math.sin(sceneTime * 2.4) * 0.007
        : isSolidNarrator && propAnchor === 'free'
        ? Math.sin(sceneTime * 2.1) * 0.0035
        : 0
      : 0;
    const glideRot = isPlaying
      ? isFlyingPlane
        ? Math.sin(sceneTime * 2.4 + 0.7) * 3.0
        : isSolidNarrator && propAnchor === 'free'
        ? Math.sin(sceneTime * 1.8 + 0.4) * 1.4
        : 0
      : 0;
  const badgeFill =
      scene.background === 'solid-yellow'
        ? '#ffffff'
        : '#fffef5';
    drawProp(
      ctx,
      {
        ...activeProp,
        scale: activeProp.scale * popScale,
        y: activeProp.y + glideY,
        rotation: activeProp.rotation + glideRot,
      },
      w,
      h,
      sceneTime,
      fastMode,
      {
        drawBadge: propAnchor === 'badge',
        badgeFill,
        showFlightTrail: isFlyingPlane,
      }
    );
    ctx.restore();
  }

  // Foreground treatment details such as the final entourage rollos.
  // Warstwa PRZED obsadą: moneta wpadająca do automatu, kopnięta puszka,
  // gołębie, kurz, spadające papiery, nuty hejnału, rzut pięciozłotówką.
  if (isKrakowScene(scene)) {
    ctx.save();
    applyCamera(1.0);
    applyBgZoom();
    drawKrakowSetFront(ctx, scene, w, h, sceneTime, dur);
    if (scene.id === COIN_THROW || scene.id === COIN_FINAL) {
      const receiverId = scene.id === COIN_THROW ? 'krakow-andrzej' : 'krakow-andrzej-zastepca';
      const receiver = characters.find(ch => ch.id === receiverId);
      const pose = renderedExtraHands.get(receiverId);
      if (receiver && pose) {
        const mouth = getCharacterMouthPosition(receiver, pose);
        if (scene.id === COIN_THROW) {
          const thrower = characters.find(ch => ch.id === 'krakow-lebron-habit');
          const throwPose = renderedExtraHands.get('krakow-lebron-habit');
          if (thrower && throwPose) drawCoinToss(ctx, w, h, Math.min(w,h), coinProgress(sceneTime,dur), {from:getCharacterHandPosition(thrower,throwPose),mouth});
        } else drawCoinChoke(ctx, Math.min(w,h), mouth.x, mouth.y, sceneTime);
      }
    }
    ctx.restore();
  }

  drawMmaDirectionLayer(ctx, scene, w, h, sceneTime, 'front', dur);

  // Flash invert overlay
  if (invert) {
    ctx.save();
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // 5. Screen overlays
  drawOverlay(ctx, scene.overlay, w, h, sceneTime);

  // 6. Optional top timestamp/location banner badge (resolution-independent for 720p & 1080p!)
  if (scene.bannerText && speaker) {
    ctx.save();
    const isVert = aspect === '9:16';
    const resScale = Math.min(w, h) / 720;
    const fs = Math.round(Math.min(w, h) * (isVert ? 0.034 : 0.03));
    ctx.font = `800 ${fs}px "Space Grotesk", sans-serif`;
    const txt = scene.bannerText.toUpperCase();
    const maxBadgeW = w * (isVert ? 0.86 : 0.68);
    const tw = Math.min(maxBadgeW, ctx.measureText(txt).width + 32 * resScale);
    const th = fs * 1.62;
    const bx = isVert ? (w - tw) / 2 : 30 * resScale;
    const by = isVert ? 34 * resScale : 24 * resScale;
    const badgePop = isPlaying ? Math.min(1, sceneTime / 0.16) : 1;
    ctx.globalAlpha = badgePop;
    // Crisp flat comic drop shadow
    ctx.fillStyle = 'rgba(14,16,20,0.45)';
    ctx.beginPath();
    ctx.roundRect(bx + 4 * resScale, by + 5 * resScale, tw, th, 10 * resScale);
    ctx.fill();
    const invertPill = scene.background === 'solid-yellow';
    ctx.fillStyle = invertPill ? '#12151c' : '#ffe600';
    ctx.strokeStyle = invertPill ? '#ffe600' : '#0e1014';
    ctx.lineWidth = 4.5 * resScale;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, th, 10 * resScale);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = invertPill ? '#ffe600' : '#0e1014';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + tw / 2, by + th / 2 + 1 * resScale, tw - 22 * resScale);
    ctx.restore();
  }

  // 7. Subtitles (cached offscreen per active word/page when previewCache is enabled — ~14–70× fewer text strokes!)
  // Napis: własna pozycja, skala i wejście (CapCut-style). Gdy nic nie ustawione,
  // rysujemy dokładnie tak jak wcześniej — zero zmian w istniejących odcinkach.
  const textFxScale = Math.max(0.4, Math.min(2.2, scene.textScale ?? 1));
  const textOffX = (scene.textX ?? 0) * w;
  const textOffY = (scene.textY ?? 0) * h;
  const textFx = scene.textMotion ?? 'none';
  const textHasFx = textFx !== 'none' || textFxScale !== 1 || textOffX !== 0 || textOffY !== 0;
  if (textHasFx) {
    const p = isPlaying ? Math.min(1, Math.max(0, sceneTime / 0.3)) : 1;
    const ease = 1 - Math.pow(1 - p, 3);
    const popScale = textFx === 'pop' ? 0.72 + 0.28 * ease : 1;
    const rise = textFx === 'rise' ? (1 - ease) * h * 0.07 : 0;
    ctx.save();
    if (textFx === 'fade' || textFx === 'rise') ctx.globalAlpha *= Math.max(0, Math.min(1, p));
    // Pivot w pasie napisów, nie w środku kadru — powiększanie ma rosnąć w miejscu.
    // Napisy siedzą przy dolnej krawędzi, więc pivot tuż nad nią: powiększanie
    // rośnie w górę i nie ucina tekstu poza kadrem.
    const pivotY = h * (aspect === '9:16' ? 0.94 : 0.965);
    ctx.translate(w / 2 + textOffX, pivotY + textOffY + rise);
    const s2 = textFxScale * popScale;
    ctx.scale(s2, s2);
    ctx.translate(-w / 2, -pivotY);
    drawSubtitlesCached(
      ctx,
      scene,
      speaker,
      subtitleStyle,
      w,
      h,
      aspect,
      sceneTime,
      speakDuration,
      usePreviewCache
    );
    ctx.restore();
    // Napis podniesiony do góry zabiera ze sobą przyciemnienie dołu kadru,
    // więc doszywamy brakujący pas — inaczej widać twardą linię.
    if (textOffY < -1) {
      const gapTop = Math.max(0, pivotY + textOffY);
      if (h - gapTop > 0.5) {
        const gap = ctx.createLinearGradient(0, gapTop, 0, h);
        gap.addColorStop(0, 'rgba(10,12,16,0.30)');
        gap.addColorStop(1, 'rgba(10,12,16,0.62)');
        ctx.fillStyle = gap;
        ctx.fillRect(0, gapTop, w, h - gapTop);
      }
    }
  } else {
    drawSubtitlesCached(
      ctx,
      scene,
      speaker,
      subtitleStyle,
      w,
      h,
      aspect,
      sceneTime,
      speakDuration,
      usePreviewCache
    );
  }

  // 8. Subtle corner watermark — pre-baked transparent ODLOTek logo + soft shadow (zero per-frame shadowBlur cost!)
  ctx.save();
  const wmScale = Math.min(w, h) / 720;
  const wmLogo = getCachedImage('logo');
  if (wmLogo && wmLogo.width > 0 && wmLogo.height > 0) {
    const wmH = Math.round((aspect === '9:16' ? 50 : 54) * wmScale);
    const wmW = Math.round((wmLogo.width / wmLogo.height) * wmH);
    const wmX = w - wmW - (aspect === '9:16' ? 18 : 20) * wmScale;
    const wmY = aspect === '9:16' ? h - wmH - 16 * wmScale : 14 * wmScale;
    const withShadow = !fastMode;
    const key = `${wmW}x${wmH}:${withShadow ? 1 : 0}`;
    if (wmCacheKey !== key || !wmCacheCanvas) {
      const pad = withShadow ? Math.ceil(12 * wmScale) : 0;
      const off = makeOffscreen(wmW + pad * 2, wmH + pad * 2);
      const octx = off?.getContext('2d');
      if (off && octx) {
        octx.clearRect(0, 0, off.width, off.height);
        octx.globalAlpha = 0.5;
        if (withShadow) {
          octx.shadowColor = 'rgba(0, 0, 0, 0.45)';
          octx.shadowBlur = 8 * wmScale;
          octx.shadowOffsetY = 2 * wmScale;
        }
        octx.drawImage(wmLogo, pad, pad, wmW, wmH);
        releaseCanvas(wmCacheCanvas);
        wmCacheCanvas = off;
        wmCacheKey = key;
        wmCachePad = pad;
      }
    }
    if (wmCacheCanvas && wmCacheKey === key) {
      ctx.drawImage(wmCacheCanvas, wmX - wmCachePad, wmY - wmCachePad);
    } else {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(wmLogo, wmX, wmY, wmW, wmH);
    }
  } else {
    ctx.globalAlpha = 0.26;
    const wmSize = Math.round(Math.min(w, h) * 0.028);
    ctx.font = `800 ${wmSize}px "Shantell Sans", sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = '#0e1014';
    ctx.lineWidth = 4 * wmScale;
    const wmX = w - 22 * wmScale;
    const wmY = aspect === '9:16' ? h - 22 * wmScale : 42 * wmScale;
    ctx.strokeText('ODLOTek', wmX, wmY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ODLOTek', wmX, wmY);
  }
  ctx.restore();
}

// ============================================================
// CHANNEL INTRO & OUTRO CARDS (using user's selected logo!)
// ============================================================
export function renderIntroCard(
  ctx: CanvasRenderingContext2D,
  episode: Episode,
  t: number
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const isVert = episode.aspectRatio === '9:16';
  const rs = Math.min(w, h) / 720;

  // Sleek dark studio vignette backdrop so the transparent ODLOTek wordmark glows cleanly!
  const bgG = ctx.createRadialGradient(w * 0.5, h * 0.38, w * 0.04, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
  bgG.addColorStop(0, '#1c2130');
  bgG.addColorStop(0.55, '#12151d');
  bgG.addColorStop(1, '#090b10');
  ctx.fillStyle = bgG;
  ctx.fillRect(0, 0, w, h);

  // Thin crisp brand top/bottom accent stripes
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(0, 0, w, Math.max(5, Math.round(8 * rs)));
  ctx.fillStyle = '#00d8ff';
  ctx.fillRect(0, h - Math.max(5, Math.round(8 * rs)), w, Math.max(5, Math.round(8 * rs)));

  // Dynamic bounce in
  const p = Math.min(1, t / 0.36);
  const overshoot = 1 + Math.sin(p * Math.PI) * 0.12;
  const sc = (0.68 + p * 0.32) * overshoot;

  const logo = getCachedImage('logo');
  if (logo) {
    ctx.save();
    ctx.translate(w / 2, h * (isVert ? 0.36 : 0.36));
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 24 * rs;
    ctx.shadowOffsetY = 8 * rs;
    const maxW = w * (isVert ? 0.86 : 0.62);
    const maxH = h * (isVert ? 0.30 : 0.42);
    const ratio = Math.min(maxW / logo.width, maxH / logo.height);
    const dw = logo.width * ratio;
    const dh = logo.height * ratio;
    ctx.drawImage(logo, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = '#ffe600';
    ctx.font = `800 ${Math.round(w * 0.13)}px "Shantell Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ODLOTek', w / 2, h * 0.38);
  }

  // Episode title below logo
  const alpha = Math.max(0, Math.min(1, (t - 0.2) / 0.24));
  ctx.save();
  ctx.globalAlpha = alpha;
  const fs = Math.round(Math.min(w, h) * (isVert ? 0.052 : 0.048));
  ctx.font = `800 ${fs}px "Space Grotesk", sans-serif`;
  const lines = wrapLines(ctx, episode.title.toUpperCase(), w * 0.84);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleStartY = h * (isVert ? 0.59 : 0.65);
  lines.forEach((ln, i) => {
    ctx.fillStyle = i === 0 ? '#ffffff' : '#00d8ff';
    ctx.fillText(ln, w / 2, titleStartY + i * fs * 1.24);
  });
  ctx.restore();

  // Website link pill + small "Link też w opisie ↓" note!
  const linkAlpha = Math.max(0, Math.min(1, (t - 0.38) / 0.26));
  const linkSlide = (1 - linkAlpha) * 14 * rs;
  ctx.save();
  ctx.globalAlpha = linkAlpha;
  const urlText = 'odlotek.vercel.app';
  const urlFs = Math.round(Math.min(w, h) * (isVert ? 0.036 : 0.030));
  ctx.font = `800 ${urlFs}px "Space Grotesk", sans-serif`;
  const urlTw = ctx.measureText(urlText).width;
  const iconPad = urlFs * 1.25;
  const pillW = urlTw + iconPad + 42 * rs;
  const pillH = urlFs * 1.88;
  const pillY = h * (isVert ? 0.79 : 0.835) + linkSlide;

  // Offset comic shadow + crisp dark pill bordered in cyan/yellow
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - pillW / 2 + 3 * rs, pillY - pillH / 2 + 4 * rs, pillW, pillH, 999);
  ctx.fill();

  ctx.fillStyle = '#181e2c';
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = Math.max(2.2, 3 * rs);
  ctx.beginPath();
  ctx.roundRect(w / 2 - pillW / 2, pillY - pillH / 2, pillW, pillH, 999);
  ctx.fill();
  ctx.stroke();

  // Crisp tiny globe icon on left of URL inside pill
  const gx = w / 2 - pillW / 2 + 22 * rs + urlFs * 0.42;
  const gr = urlFs * 0.42;
  ctx.strokeStyle = '#00d8ff';
  ctx.lineWidth = Math.max(1.8, 2.2 * rs);
  ctx.beginPath();
  ctx.arc(gx, pillY, gr, 0, Math.PI * 2);
  ctx.moveTo(gx - gr, pillY);
  ctx.lineTo(gx + gr, pillY);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(gx, pillY, gr * 0.48, gr, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffe600';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(urlText, gx + gr + 11 * rs, pillY + 1 * rs);

  // Small friendly caption beneath the link pill
  const noteFs = Math.round(Math.min(w, h) * (isVert ? 0.026 : 0.023));
  ctx.font = `600 ${noteFs}px "Space Grotesk", sans-serif`;
  ctx.fillStyle = '#cbd5e1';
  ctx.textAlign = 'center';
  ctx.fillText('Wyślij swoją historię • link też w opisie ↓', w / 2, pillY + pillH / 2 + noteFs * 1.2);
  ctx.restore();
}

export function renderOutroCard(
  ctx: CanvasRenderingContext2D,
  episode: Episode,
  mainChar: CharacterConfig | undefined,
  t: number
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const isVert = episode.aspectRatio === '9:16';
  const rs = Math.min(w, h) / 720;

  // Sleek dark studio vignette backdrop matching renderIntroCard so transparent logo & pills pop!
  const bgGrad = ctx.createRadialGradient(w * (isVert ? 0.5 : 0.42), h * 0.44, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bgGrad.addColorStop(0, '#1c2130');
  bgGrad.addColorStop(0.55, '#101216');
  bgGrad.addColorStop(1, '#090b10');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle accent stripes (resolution-independent for 720p & 1080p!)
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(0, 0, w, Math.round(12 * rs));
  ctx.fillStyle = '#ff3d1f';
  ctx.fillRect(0, h - Math.round(12 * rs), w, Math.round(12 * rs));

  const colX = isVert ? w / 2 : w * 0.32;

  const logo = getCachedImage('logo');
  if (logo && logo.width > 0 && logo.height > 0) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 22 * rs;
    ctx.shadowOffsetY = 8 * rs;
    const maxW = w * (isVert ? 0.74 : 0.46);
    const maxH = h * (isVert ? 0.20 : 0.33);
    const ratio = Math.min(maxW / logo.width, maxH / logo.height);
    const dw = logo.width * ratio;
    const dh = logo.height * ratio;
    ctx.drawImage(logo, colX - dw / 2, isVert ? h * 0.075 : h * 0.11, dw, dh);
    ctx.restore();
  } else {
    ctx.save();
    ctx.font = `800 ${Math.round(Math.min(w, h) * 0.11)}px "Shantell Sans", sans-serif`;
    ctx.fillStyle = '#ffe600';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ODLOTek', colX, isVert ? h * 0.17 : h * 0.27);
    ctx.restore();
  }

  // Subscribe button pill pulsing! (auto-fits any outroText length cleanly inside pill!)
  const pulse = 1 + Math.sin(t * 7) * 0.035;
  ctx.save();
  ctx.translate(colX, isVert ? h * 0.365 : h * 0.56);
  ctx.scale(pulse, pulse);
  const bw = isVert ? w * 0.80 : w * 0.46;
  const bh = Math.round(Math.min(w, h) * 0.105);
  ctx.fillStyle = '#ff3d1f';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5.5 * rs;
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 20 * rs);
  ctx.fill();
  ctx.stroke();
  const ctaText = (episode.outroText || 'SUBSKRYBUJ ODLOTek!').trim();
  let ctaFs = Math.round(bh * 0.41);
  ctx.font = `800 ${ctaFs}px "Space Grotesk", sans-serif`;
  const measured = ctx.measureText(ctaText).width;
  if (measured > bw * 0.88) {
    ctaFs = Math.max(16, Math.floor(ctaFs * ((bw * 0.88) / measured)));
    ctx.font = `800 ${ctaFs}px "Space Grotesk", sans-serif`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ctaText, 0, 2 * rs, bw * 0.88);
  ctx.restore();

  // Website link pill + friendly description note (matches intro card!)
  ctx.save();
  const urlText = 'odlotek.vercel.app';
  const urlFs = Math.round(Math.min(w, h) * (isVert ? 0.038 : 0.032));
  ctx.font = `800 ${urlFs}px "JetBrains Mono", "Space Grotesk", monospace`;
  const urlW = ctx.measureText(urlText).width;
  const iconSpace = urlFs * 1.15;
  const pillW = Math.min(isVert ? w * 0.82 : w * 0.48, urlW + iconSpace + 44 * rs);
  const pillH = Math.round(urlFs * 1.9);
  const pillY = isVert ? h * 0.485 : h * 0.745;

  ctx.fillStyle = 'rgba(255, 230, 0, 0.12)';
  ctx.strokeStyle = 'rgba(255, 230, 0, 0.88)';
  ctx.lineWidth = Math.max(2, 2.8 * rs);
  ctx.beginPath();
  ctx.roundRect(colX - pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();

  // Crisp cyan globe icon inside the link pill
  const gx = colX - pillW / 2 + 22 * rs + urlFs * 0.42;
  const gr = urlFs * 0.42;
  ctx.strokeStyle = '#00d8ff';
  ctx.lineWidth = Math.max(1.8, 2.2 * rs);
  ctx.beginPath();
  ctx.arc(gx, pillY, gr, 0, Math.PI * 2);
  ctx.moveTo(gx - gr, pillY);
  ctx.lineTo(gx + gr, pillY);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(gx, pillY, gr * 0.48, gr, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffe600';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(urlText, gx + gr + 11 * rs, pillY + 1 * rs);

  const noteFs = Math.round(Math.min(w, h) * (isVert ? 0.026 : 0.022));
  ctx.font = `600 ${noteFs}px "Space Grotesk", sans-serif`;
  ctx.fillStyle = '#cbd5e1';
  ctx.textAlign = 'center';
  ctx.fillText('Wyślij swoją historię • link też w opisie ↓', colX, pillY + pillH / 2 + noteFs * 1.25, isVert ? w * 0.88 : w * 0.54);
  ctx.restore();

  if (mainChar) {
    drawCharacter(ctx, mainChar, {
      x: isVert ? w / 2 : w * 0.77,
      y: isVert ? h * 0.895 : h * 0.85,
      scale: (isVert ? 1.28 : 1.50) * rs,
      emotion: 'chill',
      armPose: 'wave',
      isSpeaking: true,
      mouthOpen: Math.max(0, Math.sin(t * 10) * 0.2),
      blink: isBlinkingAt(t, 1.1),
      flipX: !isVert,
      time: t,
      boilEnabled: episode.boilEnabled,
    });
  }
}

/** Bold comic PART X/Y pill overlaid safely on exported TikTok/Shorts/Reels multi-part videos */
export function drawPartBadgeOverlay(
  ctx: CanvasRenderingContext2D,
  label: string,
  aspectRatio: AspectRatio
) {
  const clean = label.trim().toUpperCase();
  if (!clean) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const isVert = aspectRatio === '9:16' || h > w;
  const rs = Math.min(w, h) / 720;

  ctx.save();
  const fs = Math.round((isVert ? 29 : 24) * rs);
  ctx.font = `900 ${fs}px "Fredoka", "Space Grotesk", sans-serif`;
  const tw = ctx.measureText(clean).width;
  const padX = Math.round((isVert ? 22 : 18) * rs);
  const pillW = Math.min(w * 0.65, tw + padX * 2);
  const pillH = Math.round(fs * 1.62);
  // Placed inside TikTok / Shorts / IG 4:5 safe area (below top status bar, above character head)
  const cx = isVert ? w * 0.5 : w * 0.032 + pillW * 0.5;
  const cy = isVert ? h * 0.118 : h * 0.068;

  ctx.translate(cx, cy);
  ctx.rotate(-0.025);

  // Hard comic marker shadow
  ctx.fillStyle = '#0e1014';
  ctx.beginPath();
  ctx.roundRect(-pillW / 2 + 4 * rs, -pillH / 2 + 5 * rs, pillW, pillH, 14 * rs);
  ctx.fill();

  // Warm ODLOTek yellow pill + crisp black marker border
  ctx.fillStyle = '#ffe600';
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.max(3, 4.5 * rs);
  ctx.beginPath();
  ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 14 * rs);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0e1014';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 0, 1.5 * rs, pillW - padX * 0.9);
  ctx.restore();
}

/**
 * Dramatic freeze-frame TikTok cliffhanger overlay drawn directly on top of the frozen final scene frame!
 * Uses dark vignette + ODLOTek yellow/red comic stamp (zero blinding white flashes).
 */
export function renderCliffhangerCard(
  ctx: CanvasRenderingContext2D,
  aspectRatio: AspectRatio,
  card: CliffhangerCardOptions,
  t: number
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const isVert = aspectRatio === '9:16' || h > w;
  const rs = Math.min(w, h) / 720;

  const progress = Math.max(0, Math.min(1, t / CLIFFHANGER_DURATION_SEC));
  // Punchy slam-in spring (0 -> 0.18s)
  const slamT = Math.min(1, t / 0.18);
  const slamScale = slamT < 1 ? 1.55 - 0.55 * (1 - Math.pow(1 - slamT, 3)) : 1 + Math.sin(t * 9) * 0.018;

  ctx.save();

  // Subtle dark cool-warm dramatic tint over the frozen last scene frame (keeps character clearly recognizable!)
  const tintAlpha = 0.52 + Math.min(0.18, progress * 0.25);
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.48,
    Math.min(w, h) * 0.12,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.68
  );
  vig.addColorStop(0, `rgba(12, 14, 22, ${(tintAlpha * 0.62).toFixed(3)})`);
  vig.addColorStop(0.65, `rgba(10, 12, 18, ${tintAlpha.toFixed(3)})`);
  vig.addColorStop(1, 'rgba(6, 8, 12, 0.88)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Comic radial impact speed-lines pulling viewer eyes to center!
  ctx.save();
  ctx.translate(w * 0.5, h * 0.49);
  const outerR = Math.hypot(w, h) * 0.72;
  ctx.fillStyle = 'rgba(255, 230, 0, 0.16)';
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + 0.07;
    const innerR = (i % 2 === 0 ? 0.34 : 0.42) * Math.max(w, h);
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang - 0.015) * outerR, Math.sin(ang - 0.015) * outerR);
    ctx.lineTo(Math.cos(ang + 0.015) * outerR, Math.sin(ang + 0.015) * outerR);
    ctx.lineTo(Math.cos(ang) * innerR, Math.sin(ang) * innerR);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Brief soft amber impact flash on frame 0..0.12s (never harsh pure white!)
  if (t < 0.12) {
    const fa = (1 - t / 0.12) * 0.28;
    ctx.fillStyle = `rgba(255, 214, 70, ${fa.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Top & bottom bold cinema hazard bars sliding slightly in
  const barH = Math.round((isVert ? 18 : 14) * rs);
  ctx.fillStyle = '#ff3d1f';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(0, h - barH, w, barH);

  const centerX = w * 0.5;
  const centerY = isVert ? h * 0.48 : h * 0.48;

  // Big slanted "CDN..." comic banner stamp!
  const headline = (card.headline || 'CDN...').trim().toUpperCase();
  ctx.save();
  ctx.translate(centerX, centerY - (isVert ? 78 : 54) * rs);
  ctx.rotate(-0.085);
  ctx.scale(slamScale, slamScale);

  const hFs = Math.round((isVert ? 118 : 112) * rs);
  ctx.font = `900 ${hFs}px "Shantell Sans", "Fredoka", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Stacked 3D marker extrusion
  ctx.fillStyle = '#0e1014';
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.round(24 * rs);
  for (let s = 7; s >= 1; s--) {
    ctx.strokeText(headline, s * 2.2 * rs, s * 2.8 * rs, w * 0.84);
  }
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.round(22 * rs);
  ctx.strokeText(headline, 0, 0, w * 0.84);

  const hg = ctx.createLinearGradient(0, -hFs * 0.5, 0, hFs * 0.5);
  hg.addColorStop(0, '#fff27a');
  hg.addColorStop(1, '#ffc400');
  ctx.fillStyle = hg;
  ctx.fillText(headline, 0, 0, w * 0.84);
  ctx.restore();

  // Pulsing red CTA pill: "PART 2/3 → NA PROFILU!"
  const ctaAppear = Math.max(0, Math.min(1, (t - 0.12) / 0.16));
  const ctaScale = (0.72 + 0.28 * (1 - Math.pow(1 - ctaAppear, 3))) * (1 + Math.sin(t * 8) * 0.032);
  const ctaText = (card.ctaText || 'PART 2 → NA PROFILU!').trim().toUpperCase();

  ctx.save();
  ctx.globalAlpha = Math.max(0.15, ctaAppear);
  ctx.translate(centerX, centerY + (isVert ? 64 : 58) * rs);
  ctx.rotate(0.02);
  ctx.scale(ctaScale, ctaScale);

  const bw = isVert ? w * 0.84 : w * 0.56;
  const bh = Math.round((isVert ? 92 : 80) * rs);

  // Hard black shadow
  ctx.fillStyle = '#0e1014';
  ctx.beginPath();
  ctx.roundRect(-bw / 2 + 7 * rs, -bh / 2 + 8 * rs, bw, bh, 22 * rs);
  ctx.fill();

  ctx.fillStyle = '#ff2e1f';
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = Math.round(5.5 * rs);
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 22 * rs);
  ctx.fill();
  ctx.stroke();

  let ctaFs = Math.round(bh * 0.43);
  ctx.font = `900 ${ctaFs}px "Space Grotesk", "Fredoka", sans-serif`;
  const mW = ctx.measureText(ctaText).width;
  if (mW > bw * 0.88) {
    ctaFs = Math.max(18, Math.floor(ctaFs * ((bw * 0.88) / mW)));
    ctx.font = `900 ${ctaFs}px "Space Grotesk", "Fredoka", sans-serif`;
  }
  ctx.fillStyle = '#fff9e6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ctaText, 0, 2 * rs, bw * 0.88);
  ctx.restore();

  // Friendly hook subtitle + dynamic handle pill
  const subText = (card.subText || 'Obserwuj, żeby zobaczyć co było dalej ↓').trim();
  const handle = (card.handle || '').trim();
  ctx.save();
  ctx.globalAlpha = Math.max(0.1, Math.min(1, (t - 0.2) / 0.18));
  const subFs = Math.round((isVert ? 27 : 23) * rs);
  ctx.font = `700 ${subFs}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.round(8 * rs);
  ctx.lineJoin = 'round';
  const subY = centerY + (isVert ? 156 : 132) * rs;
  ctx.strokeText(subText, centerX, subY, w * 0.86);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillText(subText, centerX, subY, w * 0.86);

  if (handle) {
    const hndlFs = Math.round((isVert ? 28 : 24) * rs);
    ctx.font = `800 ${hndlFs}px "JetBrains Mono", monospace`;
    const hw = ctx.measureText(handle).width;
    const hpw = Math.min(w * 0.72, hw + 42 * rs);
    const hph = Math.round(hndlFs * 1.78);
    const hpy = subY + (isVert ? 58 : 48) * rs;
    ctx.fillStyle = 'rgba(14, 16, 22, 0.82)';
    ctx.strokeStyle = '#00d8ff';
    ctx.lineWidth = Math.max(2, 3 * rs);
    ctx.beginPath();
    ctx.roundRect(centerX - hpw / 2, hpy - hph / 2, hpw, hph, hph / 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7cecff';
    ctx.fillText(handle, centerX, hpy + 1 * rs, hpw - 24 * rs);
  }
  ctx.restore();

  ctx.restore();
}

/** Punchy comic rewind/flashback intertitle used between the flash-forward hook and scene 1! */
export function renderRewindIntertitle(
  ctx: CanvasRenderingContext2D,
  aspectRatio: AspectRatio,
  text: string,
  t: number
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const isVert = aspectRatio === '9:16' || h > w;
  const rs = Math.min(w, h) / 720;

  ctx.save();
  // Dark retro VHS/comic backdrop (zero blinding white!)
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#1e2436');
  bg.addColorStop(0.6, '#10131c');
  bg.addColorStop(1, '#08090e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal VHS scanlines shifting upward
  const shift = (t * 280 * rs) % (18 * rs);
  ctx.fillStyle = 'rgba(0, 216, 255, 0.06)';
  for (let y = -18 * rs + shift; y < h; y += 18 * rs) {
    ctx.fillRect(0, y, w, 4 * rs);
  }

  // Animated chromatic glitch bar
  const glitchY = ((t * 920) % Math.max(1, h));
  ctx.fillStyle = 'rgba(255, 230, 0, 0.14)';
  ctx.fillRect(0, glitchY, w, 10 * rs);

  // Double rewind triangles ««
  const pulse = 1 + Math.sin(t * 22) * 0.07;
  ctx.save();
  ctx.translate(w * 0.5, h * (isVert ? 0.40 : 0.37));
  ctx.scale(pulse, pulse);
  const triS = (isVert ? 48 : 42) * rs;
  ctx.fillStyle = '#00d8ff';
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = 5 * rs;
  for (const dx of [-triS * 0.62, triS * 0.42]) {
    ctx.beginPath();
    ctx.moveTo(dx - triS * 0.55, 0);
    ctx.lineTo(dx + triS * 0.45, -triS * 0.55);
    ctx.lineTo(dx + triS * 0.45, triS * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Slanted yellow comic text ("ALE OD POCZĄTKU...")
  const label = (text || 'ALE OD POCZĄTKU...').trim().toUpperCase();
  const slam = Math.min(1, t / 0.16);
  const sc = 1.28 - 0.28 * (1 - Math.pow(1 - slam, 3));
  ctx.save();
  ctx.translate(w * 0.5, h * (isVert ? 0.525 : 0.56));
  ctx.rotate(-0.035);
  ctx.scale(sc, sc);
  const fs = Math.round((isVert ? 66 : 64) * rs);
  ctx.font = `900 ${fs}px "Shantell Sans", "Fredoka", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.round(18 * rs);
  ctx.strokeText(label, 5 * rs, 6 * rs, w * 0.86);
  ctx.strokeText(label, 0, 0, w * 0.86);
  ctx.fillStyle = '#ffe600';
  ctx.fillText(label, 0, 0, w * 0.86);
  ctx.restore();

  // Small REW counter tag
  ctx.font = `800 ${Math.round(24 * rs)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.textAlign = 'center';
  const fakeMin = Math.max(0, Math.round((1 - Math.min(1, t / REWIND_CARD_DURATION_SEC)) * 20));
  ctx.fillText(`◀◀ REW  -${String(fakeMin).padStart(2, '0')}:00`, w * 0.5, h * (isVert ? 0.61 : 0.71));

  // Accent bars
  ctx.fillStyle = '#00d8ff';
  ctx.fillRect(0, 0, w, Math.round(12 * rs));
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(0, h - Math.round(12 * rs), w, Math.round(12 * rs));
  ctx.restore();
}

/**
 * High-converting TikTok / IG Reels end card that pulls viewers straight to the full YouTube episode!
 * Shows the ACTUAL 16:9 YouTube thumbnail (so viewers recognize it instantly in YT search),
 * full duration chip, YouTube handle pill, and a crisp "🔍 ODLOTek <keyword>" search bar!
 */
export function renderYouTubeTrailerOutro(
  ctx: CanvasRenderingContext2D,
  aspectRatio: AspectRatio,
  opts: YouTubePromoOutroOptions,
  t: number
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const isVert = aspectRatio === '9:16' || h > w;
  const rs = Math.min(w, h) / 720;

  ctx.save();
  // Darkened dramatic vignette over the frozen cliffhanger frame
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.44, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  bg.addColorStop(0, 'rgba(22, 26, 38, 0.86)');
  bg.addColorStop(0.6, 'rgba(13, 15, 22, 0.93)');
  bg.addColorStop(1, 'rgba(7, 8, 13, 0.98)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Brief soft amber hit flash
  if (t < 0.12) {
    ctx.fillStyle = `rgba(255, 214, 70, ${((1 - t / 0.12) * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle sunburst beams behind the thumbnail card
  ctx.save();
  ctx.translate(w * 0.5, h * (isVert ? 0.47 : 0.46));
  const outerR = Math.hypot(w, h) * 0.65;
  ctx.fillStyle = 'rgba(255, 61, 31, 0.09)';
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + t * 0.18;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, outerR, a, a + 0.14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Top & bottom brand bars
  const barH = Math.round(14 * rs);
  ctx.fillStyle = '#ff2e1f';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(0, h - barH, w, barH);

  // Small logo watermark at top
  const logo = getCachedImage('logo');
  if (logo && logo.width > 0 && logo.height > 0) {
    const lw = (isVert ? 210 : 190) * rs;
    const lh = (logo.height / logo.width) * lw;
    ctx.drawImage(logo, w * 0.5 - lw / 2, h * (isVert ? 0.06 : 0.045), lw, lh);
  }

  // Punchy slanted headline: "CAŁOŚĆ NA YOUTUBE!"
  const slam = Math.min(1, t / 0.18);
  const hScale = 1.32 - 0.32 * (1 - Math.pow(1 - slam, 3));
  const headline = (opts.headline || 'CAŁOŚĆ NA YOUTUBE!').trim().toUpperCase();
  ctx.save();
  ctx.translate(w * 0.5, h * (isVert ? 0.215 : 0.21));
  ctx.rotate(-0.03);
  ctx.scale(hScale, hScale);
  const hFs = Math.round((isVert ? 66 : 56) * rs);
  ctx.font = `900 ${hFs}px "Shantell Sans", "Fredoka", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.round(18 * rs);
  ctx.strokeText(headline, 4 * rs, 5 * rs, w * 0.88);
  ctx.strokeText(headline, 0, 0, w * 0.88);
  const hg = ctx.createLinearGradient(0, -hFs * 0.5, 0, hFs * 0.5);
  hg.addColorStop(0, '#fff37a');
  hg.addColorStop(1, '#ffc400');
  ctx.fillStyle = hg;
  ctx.fillText(headline, 0, 0, w * 0.88);
  ctx.restore();

  // Sub-line hook
  const sub = (opts.subText || 'Zobacz co było dalej — bez cięć!').trim();
  ctx.font = `700 ${Math.round((isVert ? 27 : 22) * rs)}px "Space Grotesk", sans-serif`;
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sub, w * 0.5, h * (isVert ? 0.28 : 0.295), w * 0.86);

  // Real 16:9 YouTube video card mockup!
  const cardAppear = Math.max(0, Math.min(1, (t - 0.1) / 0.2));
  const cardPulse = 1 + Math.sin(t * 5.5) * 0.014;
  const cardW = isVert ? w * 0.84 : w * 0.52;
  const thumbH = cardW * (9 / 16);
  const metaH = Math.round((isVert ? 92 : 70) * rs);
  const cardH = thumbH + metaH;
  const cardCy = h * (isVert ? 0.495 : 0.55);

  ctx.save();
  ctx.globalAlpha = Math.max(0.15, cardAppear);
  ctx.translate(w * 0.5, cardCy);
  ctx.scale((0.84 + 0.16 * cardAppear) * cardPulse, (0.84 + 0.16 * cardAppear) * cardPulse);

  // Comic drop shadow
  ctx.fillStyle = '#05060a';
  ctx.beginPath();
  ctx.roundRect(-cardW / 2 + 10 * rs, -cardH / 2 + 12 * rs, cardW, cardH, 22 * rs);
  ctx.fill();

  // Card dark matte shell
  ctx.fillStyle = '#181c26';
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = Math.round(5 * rs);
  ctx.beginPath();
  ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 22 * rs);
  ctx.fill();
  ctx.stroke();

  // Clipped 16:9 thumbnail image
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-cardW / 2 + 3 * rs, -cardH / 2 + 3 * rs, cardW - 6 * rs, thumbH - 3 * rs, [18 * rs, 18 * rs, 0, 0]);
  ctx.clip();
  if (opts.thumbCanvas && opts.thumbCanvas.width > 0) {
    ctx.drawImage(opts.thumbCanvas, -cardW / 2, -cardH / 2, cardW, thumbH);
  } else {
    const fb = ctx.createLinearGradient(-cardW / 2, -cardH / 2, cardW / 2, -cardH / 2 + thumbH);
    fb.addColorStop(0, '#6d28d9');
    fb.addColorStop(1, '#ff3d1f');
    ctx.fillStyle = fb;
    ctx.fillRect(-cardW / 2, -cardH / 2, cardW, thumbH);
  }
  // Red YouTube play button badge centered on thumb
  const pbW = Math.round(92 * rs);
  const pbH = Math.round(64 * rs);
  const pbY = -cardH / 2 + thumbH * 0.5;
  ctx.fillStyle = 'rgba(255, 22, 22, 0.94)';
  ctx.beginPath();
  ctx.roundRect(-pbW / 2, pbY - pbH / 2, pbW, pbH, 16 * rs);
  ctx.fill();
  ctx.fillStyle = '#fff9eb';
  ctx.beginPath();
  ctx.moveTo(-12 * rs, pbY - 17 * rs);
  ctx.lineTo(20 * rs, pbY);
  ctx.lineTo(-12 * rs, pbY + 17 * rs);
  ctx.closePath();
  ctx.fill();

  // Duration chip bottom-right
  if (opts.fullDurationLabel) {
    const durFs = Math.round(21 * rs);
    ctx.font = `800 ${durFs}px "JetBrains Mono", monospace`;
    const dw = ctx.measureText(opts.fullDurationLabel).width + 18 * rs;
    const dh = durFs + 12 * rs;
    ctx.fillStyle = 'rgba(8, 10, 14, 0.88)';
    ctx.beginPath();
    ctx.roundRect(cardW / 2 - dw - 14 * rs, -cardH / 2 + thumbH - dh - 12 * rs, dw, dh, 7 * rs);
    ctx.fill();
    ctx.fillStyle = '#ffe600';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.fullDurationLabel, cardW / 2 - dw / 2 - 14 * rs, -cardH / 2 + thumbH - dh / 2 - 11 * rs);
  }
  ctx.restore();

  // Video card title & channel row
  const textX = -cardW / 2 + 22 * rs;
  const metaTop = -cardH / 2 + thumbH;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round((isVert ? 27 : 22) * rs)}px "Space Grotesk", sans-serif`;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(`${opts.episodeTitle} | ODLOTek`, textX, metaTop + metaH * 0.36, cardW - 44 * rs);
  ctx.font = `700 ${Math.round((isVert ? 22 : 18) * rs)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = '#ff6b52';
  ctx.fillText(`▶ YouTube  ${opts.youtubeHandle}`, textX, metaTop + metaH * 0.72, cardW - 44 * rs);
  ctx.restore();

  // Search bar prompt ("🔍 Wpisz na YT: ODLOTek sushi") — works even with <1000 TikTok followers!
  const query = (opts.searchQuery || `ODLOTek ${opts.episodeTitle.split(' ')[0] || ''}`).trim();
  const sAppear = Math.max(0, Math.min(1, (t - 0.25) / 0.2));
  ctx.save();
  ctx.globalAlpha = Math.max(0.1, sAppear);
  const sw = isVert ? w * 0.84 : w * 0.52;
  const sh = Math.round((isVert ? 68 : 54) * rs);
  const sy = h * (isVert ? 0.725 : 0.845);

  ctx.fillStyle = '#121622';
  ctx.strokeStyle = '#00d8ff';
  ctx.lineWidth = Math.round(3.5 * rs);
  ctx.beginPath();
  ctx.roundRect(w * 0.5 - sw / 2, sy - sh / 2, sw, sh, sh / 2);
  ctx.fill();
  ctx.stroke();

  // Drawn crisp magnifying glass icon
  const mx = w * 0.5 - sw / 2 + 34 * rs;
  const mr = 11 * rs;
  ctx.strokeStyle = '#00d8ff';
  ctx.lineWidth = Math.round(3.5 * rs);
  ctx.beginPath();
  ctx.arc(mx, sy - 2 * rs, mr, 0, Math.PI * 2);
  ctx.moveTo(mx + mr * 0.72, sy + mr * 0.72 - 2 * rs);
  ctx.lineTo(mx + mr * 1.45, sy + mr * 1.45 - 2 * rs);
  ctx.stroke();

  ctx.font = `800 ${Math.round((isVert ? 27 : 22) * rs)}px "Space Grotesk", sans-serif`;
  ctx.fillStyle = '#ffe600';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Wpisz na YT:  ${query}`, mx + 26 * rs, sy + 1 * rs, sw - 82 * rs);

  // Subtle website line
  if (isVert) {
    ctx.font = `700 ${Math.round(22 * rs)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.fillText('Twoja historia: odlotek.vercel.app', w * 0.5, sy + sh * 0.95);
  }
  ctx.restore();

  ctx.restore();
}

// ============================================================
// YOUTUBE THUMBNAIL RENDERER (1280×720)
// ============================================================
export function getDefaultVerticalThumbLayout(cfg: ThumbnailConfig) {
  const hasSecond = Boolean(cfg.secondCharId && cfg.secondCharId !== 'none');
  const hasProp = cfg.propId !== 'none';
  return {
    titleAlign: 'center' as const,
    titleSize: Math.min(132, Math.max(84, Math.round(cfg.titleSize * 1.02))),
    mainX: hasSecond ? 0.64 : 0.5,
    mainY: 0.88,
    mainScale: hasSecond ? 1.38 : 1.56,
    secondX: 0.28,
    secondY: 0.85,
    secondScale: 0.92,
    propX: hasSecond ? 0.44 : hasProp ? 0.25 : 0.5,
    propY: 0.57,
    propScale: Math.min(1.35, Math.max(0.85, cfg.propScale * 0.95)),
  };
}

export function renderThumbnail(
  ctx: CanvasRenderingContext2D,
  cfg: ThumbnailConfig,
  characters: CharacterConfig[],
  options?: { showSafeZones?: boolean }
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const isVertical = h > w;
  const rs = isVertical ? w / 1080 : w / 1280;
  const ctr = cfg.ctrGlow !== false; // default ON for punchy high-CTR look!

  // Resolve active coordinates (horizontal 16:9 uses root fields; vertical 9:16 uses independent vLayout!)
  const vl = isVertical ? { ...getDefaultVerticalThumbLayout(cfg), ...(cfg.vLayout || {}) } : null;
  const mainX = vl ? vl.mainX : cfg.mainX;
  const mainY = vl ? vl.mainY : cfg.mainY;
  const mainScale = vl ? vl.mainScale : cfg.mainScale;
  const secondX = vl ? vl.secondX : cfg.secondX;
  const secondY = vl ? vl.secondY : cfg.secondY;
  const secondScale = vl ? vl.secondScale : cfg.secondScale;
  const propX = vl ? vl.propX : cfg.propX;
  const propY = vl ? vl.propY : cfg.propY;
  const propScale = vl ? vl.propScale : cfg.propScale;
  const titleAlign = vl ? vl.titleAlign : cfg.titleAlign;
  const titleSize = vl ? vl.titleSize : cfg.titleSize;
  const charScaleUnit = isVertical ? w / 470 : h / 520;

  // Guard against blinding pure-white backgrounds (keeps eyes happy & white ODLOTek legible!)
  const sanitizeBg = (hex: string, fallback: string) => {
    const clean = (hex || '').trim().toLowerCase();
    if (clean === '#ffffff' || clean === '#fff' || clean === '#f7f8fa' || clean === '#f8fafc') {
      return fallback;
    }
    return hex || fallback;
  };
  const bg1 = sanitizeBg(cfg.bgColor, '#2b3a55');
  const bg2 = sanitizeBg(cfg.bgColor2, '#0b2bff');

  // Helper: rough luminance so yellow-on-yellow never washes out!
  const hexLuma = (hex: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return 0.3;
    const n = parseInt(m[1], 16);
    const r = ((n >> 16) & 255) / 255;
    const g = ((n >> 8) & 255) / 255;
    const b = (n & 255) / 255;
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };
  const isBrightYellowBg =
    bg1.toLowerCase() === '#ffe600' || (hexLuma(bg1) > 0.78 && (cfg.bgType === 'solid' || cfg.bgType === 'rays'));

  ctx.save();

  // 1. Dynamic high-contrast background
  const focalX = isVertical ? mainX : Math.min(0.84, Math.max(0.25, mainX - 0.04));
  const focalY = isVertical ? Math.max(0.45, Math.min(0.76, mainY - 0.22)) : 0.54;

  if (cfg.bgType === 'burst') {
    const grad = ctx.createRadialGradient(
      w * mainX,
      h * focalY,
      w * 0.05,
      w * 0.5,
      h * (isVertical ? 0.58 : 0.5),
      Math.max(w, h) * 0.88
    );
    grad.addColorStop(0, bg2);
    grad.addColorStop(0.45, bg1);
    grad.addColorStop(1, '#0c0f19');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bold translucent sunburst beams radiating behind the hero!
    ctx.save();
    ctx.translate(w * focalX, h * focalY);
    const rays = 18;
    const rad = Math.hypot(w, h);
    for (let i = 0; i < rays; i++) {
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rad, (i * Math.PI * 2) / rays, ((i + 0.58) * Math.PI * 2) / rays);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (cfg.bgType === 'rays') {
    ctx.fillStyle = bg1;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * (isVertical ? 0.5 : 0.66), h * (isVertical ? 0.64 : 0.54));
    const rays = 16;
    const rad = Math.hypot(w, h);
    for (let i = 0; i < rays; i++) {
      ctx.fillStyle = i % 2 === 0 ? bg1 : bg2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rad, (i * Math.PI * 2) / rays, ((i + 1) * Math.PI * 2) / rays);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (cfg.bgType === 'split') {
    ctx.fillStyle = bg1;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bg2;
    ctx.beginPath();
    if (isVertical) {
      // Bold slanted horizontal divider tailored for 9:16 top-headline / bottom-action framing!
      ctx.moveTo(0, h * 0.45);
      ctx.lineTo(w, h * 0.38);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 22 * rs;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.45);
      ctx.lineTo(w, h * 0.38);
      ctx.stroke();
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 12 * rs;
      ctx.stroke();
    } else {
      ctx.moveTo(w * 0.54, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.41, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 22 * rs;
      ctx.beginPath();
      ctx.moveTo(w * 0.54, 0);
      ctx.lineTo(w * 0.41, h);
      ctx.stroke();
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 12 * rs;
      ctx.stroke();
    }
  } else if (cfg.bgType === 'dark') {
    const dg = ctx.createRadialGradient(
      w * (isVertical ? 0.5 : 0.72),
      h * (isVertical ? 0.62 : 0.54),
      w * 0.05,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.85
    );
    dg.addColorStop(0, '#2a2248');
    dg.addColorStop(0.5, '#151824');
    dg.addColorStop(1, '#090b10');
    ctx.fillStyle = dg;
    ctx.fillRect(0, 0, w, h);
  } else {
    const sg = ctx.createLinearGradient(0, 0, w, h);
    sg.addColorStop(0, bg1);
    sg.addColorStop(1, bg1);
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. CTR depth polish: hero spotlight glow + subtle comic halftone dots + border speed-lines + dark vignette!
  if (ctr) {
    const spotX = w * mainX;
    const spotY = h * (isVertical ? Math.min(0.76, mainY - 0.19) : Math.min(0.68, mainY - 0.38));
    const spotR = isVertical ? w * 0.68 : w * 0.44;
    const spot = ctx.createRadialGradient(spotX, spotY, w * 0.04, spotX, spotY, spotR);
    spot.addColorStop(0, isBrightYellowBg ? 'rgba(255,255,255,0.62)' : 'rgba(255, 240, 145, 0.42)');
    spot.addColorStop(0.45, isBrightYellowBg ? 'rgba(255,255,255,0.16)' : 'rgba(255, 255, 255, 0.14)');
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);

    // Subtle graphic-novel halftone dot texture near corners
    ctx.save();
    ctx.fillStyle = isBrightYellowBg ? 'rgba(14, 16, 20, 0.09)' : 'rgba(255, 255, 255, 0.085)';
    const step = (isVertical ? 34 : 28) * rs;
    for (let gy = step * 0.5; gy < h; gy += step) {
      for (let gx = step * 0.5; gx < w; gx += step) {
        const edgeDist = Math.hypot((gx / w - 0.52) * 1.15, (gy / h - (isVertical ? 0.58 : 0.52)) * 1.25);
        if (edgeDist > 0.36) {
          const r = Math.min(6.2 * rs, (edgeDist - 0.36) * 9.5 * rs);
          ctx.beginPath();
          ctx.arc(gx, gy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    // Text contrast scrim (top-down for vertical 9:16; left/right for horizontal 16:9!)
    if (isVertical) {
      const topScrim = ctx.createLinearGradient(0, 0, 0, h * 0.46);
      topScrim.addColorStop(0, isBrightYellowBg ? 'rgba(12,14,20,0.22)' : 'rgba(8, 10, 18, 0.56)');
      topScrim.addColorStop(0.68, isBrightYellowBg ? 'rgba(12,14,20,0.06)' : 'rgba(8, 10, 18, 0.18)');
      topScrim.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, w, h * 0.48);
    } else if (titleAlign === 'left') {
      const scrim = ctx.createLinearGradient(0, 0, w * 0.58, 0);
      scrim.addColorStop(0, isBrightYellowBg ? 'rgba(12,14,20,0.22)' : 'rgba(8, 10, 18, 0.48)');
      scrim.addColorStop(0.65, isBrightYellowBg ? 'rgba(12,14,20,0.06)' : 'rgba(8, 10, 18, 0.16)');
      scrim.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w * 0.6, h);
    } else if (titleAlign === 'right') {
      const scrim = ctx.createLinearGradient(w, 0, w * 0.42, 0);
      scrim.addColorStop(0, isBrightYellowBg ? 'rgba(12,14,20,0.22)' : 'rgba(8, 10, 18, 0.48)');
      scrim.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = scrim;
      ctx.fillRect(w * 0.4, 0, w * 0.6, h);
    }

    // Dynamic comic edge speed lines pointing toward focal action
    ctx.save();
    ctx.translate(w * (isVertical ? 0.5 : 0.62), h * (isVertical ? 0.62 : 0.52));
    const outerR = Math.hypot(w, h) * 0.8;
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + (i % 3) * 0.025;
      const innerR = (i % 2 === 0 ? 0.46 : 0.53) * Math.max(w, h);
      const halfSpread = (i % 3 === 0 ? 0.015 : 0.0085);
      ctx.fillStyle = i % 4 === 0 ? 'rgba(255, 230, 0, 0.14)' : 'rgba(255, 255, 255, 0.11)';
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * innerR, Math.sin(ang) * innerR);
      ctx.lineTo(Math.cos(ang - halfSpread) * outerR, Math.sin(ang - halfSpread) * outerR);
      ctx.lineTo(Math.cos(ang + halfSpread) * outerR, Math.sin(ang + halfSpread) * outerR);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Cinematic dark edge vignette framing the shot
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * (isVertical ? 0.54 : 0.5),
      Math.min(w, h) * 0.28,
      w * 0.5,
      h * 0.5,
      Math.hypot(w, h) * 0.62
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.68, 'rgba(0,0,0,0.08)');
    vig.addColorStop(1, 'rgba(6, 8, 14, 0.54)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  // 3. Secondary character (behind hero, with subtle dark ground separation)
  if (cfg.secondCharId && cfg.secondCharId !== 'none') {
    const sc = characters.find((c) => c.id === cfg.secondCharId);
    if (sc) {
      ctx.save();
      if (ctr) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 22 * rs;
        ctx.shadowOffsetY = 8 * rs;
      }
      drawCharacter(ctx, sc, {
        patronHabit: sc.id === 'krakow-lebron-habit',
        x: secondX * w,
        y: secondY * h,
        scale: secondScale * charScaleUnit,
        emotion: cfg.secondEmotion,
        armPose: sc.bodyShape === 'athletic' || sc.bodyShape === 'buff' ? 'crossed' : 'rest',
        flipX: cfg.secondFlipX,
        time: 0,
        hideFeet: secondY >= 0.94,
      });
      ctx.restore();
    }
  }

  // 4. Main hero character close-up with glowing crisp sticker rim-halo!
  const mc = characters.find((c) => c.id === cfg.mainCharId);
  if (mc) {
    if (ctr) {
      ctx.save();
      ctx.shadowColor = isBrightYellowBg ? 'rgba(14, 16, 20, 0.55)' : 'rgba(255, 238, 120, 0.85)';
      ctx.shadowBlur = 34 * rs;
      drawCharacter(ctx, mc, {
        patronHabit: mc.id === 'krakow-lebron-habit',
        x: mainX * w,
        y: mainY * h,
        scale: mainScale * charScaleUnit,
        emotion: cfg.mainEmotion,
        armPose: cfg.mainArmPose,
        flipX: cfg.mainFlipX,
        time: 0,
        hideFeet: mainY >= 0.94,
        overrideStrokeColor: isBrightYellowBg ? '#0e1014' : '#ffffff',
      });
      ctx.restore();

      ctx.save();
      ctx.translate(-5 * rs, -4 * rs);
      drawCharacter(ctx, mc, {
        patronHabit: mc.id === 'krakow-lebron-habit',
        x: mainX * w,
        y: mainY * h,
        scale: mainScale * charScaleUnit * 1.018,
        emotion: cfg.mainEmotion,
        armPose: cfg.mainArmPose,
        flipX: cfg.mainFlipX,
        time: 0,
        hideFeet: mainY >= 0.94,
        overrideStrokeColor: '#ffffff',
      });
      ctx.restore();
    }
    drawCharacter(ctx, mc, {
        patronHabit: mc.id === 'krakow-lebron-habit',
      x: mainX * w,
      y: mainY * h,
      scale: mainScale * charScaleUnit,
      emotion: cfg.mainEmotion,
      armPose: cfg.mainArmPose,
      flipX: cfg.mainFlipX,
      time: 0,
      hideFeet: mainY >= 0.94,
    });
  }

  // 5. Prop sticker (with glowing pop backdrop!)
  if (cfg.propId !== 'none') {
    if (ctr) {
      const px = propX * w;
      const py = propY * h;
      const pg = ctx.createRadialGradient(px, py, 8 * rs, px, py, 165 * rs * propScale);
      pg.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
      pg.addColorStop(0.5, 'rgba(255, 230, 0, 0.22)');
      pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, 165 * rs * propScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    if (ctr) {
      ctx.shadowColor = 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 18 * rs;
      ctx.shadowOffsetX = 6 * rs;
      ctx.shadowOffsetY = 10 * rs;
    }
    drawProp(
      ctx,
      {
        id: cfg.propId,
        customImageId: cfg.customPropImageId,
        x: propX,
        y: propY,
        scale: propScale * (isVertical ? 1.15 : 1.28),
        rotation: cfg.propRotation,
        stickerOutline: true,
      },
      w,
      h,
      0
    );
    ctx.restore();
  }

  // 6. Optional punchy eyebrow ribbon pill + Huge 3D extruded headline!
  const badge = (cfg.badgeText ?? '').trim().toUpperCase();
  const lines = [cfg.titleLine1, cfg.titleLine2, cfg.titleLine3].filter((s) => s.trim().length > 0);
  if (lines.length > 0 || badge) {
    ctx.save();
    const tx = titleAlign === 'left' ? w * (isVertical ? 0.065 : 0.052) : titleAlign === 'right' ? w * (isVertical ? 0.935 : 0.948) : w * 0.5;
    const ty = isVertical
      ? badge
        ? h * 0.205
        : h * 0.165
      : badge
      ? h * 0.165
      : h * 0.125;
    ctx.translate(tx, ty);
    ctx.rotate((cfg.titleTilt * Math.PI) / 180);

    // Slanted high-CTR ribbon badge directly above title
    if (badge) {
      ctx.save();
      const bfs = Math.round((isVertical ? 36 : 31) * rs);
      ctx.font = `900 ${bfs}px "Fredoka", "Shantell Sans", sans-serif`;
      const tw = ctx.measureText(badge).width;
      const padX = (isVertical ? 28 : 24) * rs;
      const pillW = Math.min(w * (isVertical ? 0.82 : 0.48), tw + padX * 2);
      const pillH = (isVertical ? 60 : 52) * rs;
      const pillX = titleAlign === 'left' ? 0 : titleAlign === 'right' ? -pillW : -pillW / 2;
      const pillY = -pillH - (isVertical ? 22 : 18) * rs;
      ctx.fillStyle = '#0e1014';
      ctx.beginPath();
      ctx.roundRect(pillX + 6 * rs, pillY + 7 * rs, pillW, pillH, 14 * rs);
      ctx.fill();
      ctx.fillStyle = '#ff2e1f';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5 * rs;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 14 * rs);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 2.2 * rs;
      ctx.stroke();
      ctx.fillStyle = '#fff9c4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, pillX + pillW / 2, pillY + pillH / 2 + 1.5 * rs, pillW - padX * 0.9);
      ctx.restore();
    }

    const fs = titleSize * rs * (isVertical ? 1.1 : 1);
    ctx.font = `800 ${Math.round(fs)}px "Shantell Sans", "Fredoka", sans-serif`;
    ctx.textAlign = titleAlign;
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const maxTitleW = isVertical ? w * 0.87 : titleAlign === 'center' ? w * 0.88 : w * 0.55;
    lines.forEach((line, i) => {
      const y = i * fs * 1.07;
      const upper = line.toUpperCase();
      const isAccentLine = i === lines.length - 1 && lines.length >= 2 && cfg.titleColor.toLowerCase() === '#ffffff';
      const fillTop = isAccentLine ? (isBrightYellowBg ? '#ff4f2e' : '#fff566') : cfg.titleColor;
      const fillBot = isAccentLine ? (isBrightYellowBg ? '#ff1f1f' : '#ffbf00') : cfg.titleColor.toLowerCase() === '#ffffff' ? '#e7edf8' : cfg.titleColor;

      if (ctr) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 18 * rs;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = Math.max(18 * rs, fs * 0.28);
        ctx.strokeText(upper, 10 * rs, y + 14 * rs, maxTitleW);
        ctx.restore();

        const steps = 6;
        ctx.strokeStyle = cfg.titleStroke;
        ctx.fillStyle = cfg.titleStroke;
        ctx.lineWidth = Math.max(16 * rs, fs * 0.25);
        for (let s = steps; s >= 1; s--) {
          const ox = s * 1.75 * rs;
          const oy = s * 2.25 * rs;
          ctx.strokeText(upper, ox, y + oy, maxTitleW);
        }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillText(upper, 8 * rs, y + 10 * rs, maxTitleW);
      }

      ctx.strokeStyle = cfg.titleStroke;
      ctx.lineWidth = Math.max(16 * rs, fs * 0.25);
      ctx.strokeText(upper, 0, y, maxTitleW);

      const tg = ctx.createLinearGradient(0, y, 0, y + fs * 0.96);
      tg.addColorStop(0, fillTop);
      tg.addColorStop(1, fillBot);
      ctx.fillStyle = tg;
      ctx.fillText(upper, 0, y, maxTitleW);
    });
    ctx.restore();
  }

  // 7. High-CTR Stickers (outlined curved red arrow, dashed focus circle + arrow, jagged starburst badges!)
  if (cfg.sticker !== 'none') {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (cfg.sticker === 'excl' || cfg.sticker === 'question' || cfg.sticker === 'szok' || cfg.sticker === '100') {
      const text = cfg.sticker === 'excl' ? '?!' : cfg.sticker === 'question' ? '???' : cfg.sticker === 'szok' ? 'SZOK!' : '100% REAL';
      ctx.translate(w * (isVertical ? 0.23 : 0.19), h * (isVertical ? 0.455 : 0.785));
      ctx.rotate(-0.13);

      const spikes = text.length > 3 ? 16 : 12;
      const rxO = (text.length > 5 ? 166 : text.length > 3 ? 132 : 98) * rs;
      const ryO = (text.length > 3 ? 78 : 74) * rs;
      const traceStar = (ox = 0, oy = 0, mult = 1) => {
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const ang = (i * Math.PI) / spikes;
          const k = i % 2 === 0 ? 1 : 0.78;
          const sx = ox + Math.cos(ang) * rxO * k * mult;
          const sy = oy + Math.sin(ang) * ryO * k * mult;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
      };
      ctx.fillStyle = '#0e1014';
      traceStar(7 * rs, 9 * rs, 1.03);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      traceStar(0, 0, 1.05);
      ctx.fill();
      const bgStar = ctx.createLinearGradient(0, -ryO, 0, ryO);
      bgStar.addColorStop(0, '#ff4d2e');
      bgStar.addColorStop(1, '#d91616');
      ctx.fillStyle = bgStar;
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 8 * rs;
      traceStar(0, 0, 0.98);
      ctx.fill();
      ctx.stroke();

      ctx.font = `900 ${Math.round((text.length > 5 ? 40 : 50) * rs)}px "Shantell Sans", "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 10 * rs;
      ctx.strokeText(text, 0, 3 * rs);
      ctx.fillStyle = '#ffe600';
      ctx.fillText(text, 0, 3 * rs);
    } else if (cfg.sticker === 'arrow' || cfg.sticker === 'circle-arrow') {
      const tgtX = (cfg.propId !== 'none' ? propX : isVertical ? 0.5 : 0.62) * w;
      const tgtY = (cfg.propId !== 'none' ? propY : isVertical ? 0.58 : 0.56) * h;

      if (cfg.sticker === 'circle-arrow' && cfg.propId !== 'none') {
        const ringR = Math.max(76, 108 * propScale) * rs;
        ctx.save();
        ctx.setLineDash([22 * rs, 14 * rs]);
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 17 * rs;
        ctx.beginPath();
        ctx.arc(tgtX, tgtY, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ff2626';
        ctx.lineWidth = 10 * rs;
        ctx.stroke();
        ctx.restore();
      }

      const sx = isVertical ? Math.max(w * 0.1, tgtX - w * 0.28) : Math.max(w * 0.14, tgtX - w * 0.28);
      const sy = isVertical ? Math.max(h * 0.36, tgtY - h * 0.11) : Math.min(h * 0.86, tgtY + h * 0.24);
      const ex = tgtX - (cfg.sticker === 'circle-arrow' ? 105 * propScale * rs : 68 * rs);
      const ey = isVertical ? tgtY - 22 * rs : tgtY + 24 * rs;
      const cx = (sx + ex) * 0.5 - (isVertical ? 28 : 12) * rs;
      const cy = isVertical ? Math.min(sy, ey) - 24 * rs : Math.min(sy, ey) - 42 * rs;
      const ang = Math.atan2(ey - cy, ex - cx);
      const headLen = 40 * rs;

      const traceArrow = () => {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.moveTo(ex - Math.cos(ang - 0.58) * headLen, ey - Math.sin(ang - 0.58) * headLen);
        ctx.lineTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang + 0.58) * headLen, ey - Math.sin(ang + 0.58) * headLen);
      };
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 34 * rs;
      traceArrow();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 24 * rs;
      traceArrow();
      ctx.stroke();
      ctx.strokeStyle = '#ff2424';
      ctx.lineWidth = 15 * rs;
      traceArrow();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. Real transparent ODLOTek logo wordmark (top-center on 9:16; top-right on 16:9!)
  if (cfg.showLogo) {
    const logo = getCachedImage('logo');
    ctx.save();
    if (logo && logo.width > 0 && logo.height > 0) {
      const targetW = (isVertical ? 268 : 248) * rs;
      const targetH = (logo.height / logo.width) * targetW;
      if (isVertical) {
        ctx.translate(w * 0.5, targetH * 0.5 + 48 * rs);
        ctx.rotate(-0.015);
      } else {
        ctx.translate(w - targetW * 0.5 - 22 * rs, targetH * 0.5 + 14 * rs);
        ctx.rotate(0.03);
      }
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 14 * rs;
      ctx.shadowOffsetX = 3 * rs;
      ctx.shadowOffsetY = 5 * rs;
      ctx.drawImage(logo, -targetW / 2, -targetH / 2, targetW, targetH);
    } else {
      if (isVertical) {
        ctx.translate(w * 0.5, 92 * rs);
        ctx.rotate(-0.015);
      } else {
        ctx.translate(w - 118 * rs, 48 * rs);
        ctx.rotate(0.035);
      }
      const bw = 196 * rs;
      const bh = 52 * rs;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.roundRect(-bw / 2 + 4 * rs, -bh / 2 + 5 * rs, bw, bh, 14 * rs);
      ctx.fill();
      ctx.fillStyle = '#11141b';
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = 4.5 * rs;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 14 * rs);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#00d8ff';
      ctx.beginPath();
      ctx.moveTo(-bw / 2 + 16 * rs, 4 * rs);
      ctx.lineTo(-bw / 2 + 37 * rs, -9 * rs);
      ctx.lineTo(-bw / 2 + 29 * rs, 10 * rs);
      ctx.lineTo(-bw / 2 + 23 * rs, 3 * rs);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe600';
      ctx.font = `800 ${Math.round(26 * rs)}px "Shantell Sans", "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ODLOTek', 15 * rs, 2 * rs);
    }
    ctx.restore();
  }

  // 9. Optional preview-only safe-zone guides for vertical 9:16 (NEVER exported to PNG!)
  if (isVertical && options?.showSafeZones) {
    ctx.save();
    // Shaded TikTok / Shorts / Reels UI overlays (top status, bottom caption, right action bar)
    ctx.fillStyle = 'rgba(10, 12, 18, 0.36)';
    ctx.fillRect(0, 0, w, h * 0.105);
    ctx.fillRect(0, h * 0.79, w, h * 0.21);
    ctx.fillRect(w * 0.84, h * 0.44, w * 0.16, h * 0.35);

    // 4:5 Instagram profile grid safe box (1080×1350 centered)
    const igH = w * 1.25;
    const igY = (h - igH) / 2;
    ctx.strokeStyle = 'rgba(255, 230, 0, 0.92)';
    ctx.lineWidth = 5 * rs;
    ctx.setLineDash([18 * rs, 12 * rs]);
    ctx.strokeRect(10 * rs, igY, w - 20 * rs, igH);

    // 1:1 square center reference (subtle cyan)
    const sqY = (h - w) / 2;
    ctx.strokeStyle = 'rgba(0, 216, 255, 0.65)';
    ctx.lineWidth = 3 * rs;
    ctx.setLineDash([10 * rs, 10 * rs]);
    ctx.strokeRect(16 * rs, sqY, w - 32 * rs, w);
    ctx.setLineDash([]);

    ctx.font = `700 ${Math.round(24 * rs)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe600';
    ctx.fillText('SIATKA IG 4:5 (BEZPIECZNY ŚRODEK)', w * 0.5, igY - 14 * rs);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('PASEK GÓRNY TT / YT / IG', w * 0.5, h * 0.055);
    ctx.fillText('OPIS I NICK NA DOLE', w * 0.5, h * 0.89);
    ctx.save();
    ctx.translate(w * 0.92, h * 0.615);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('IKONY', 0, 0);
    ctx.restore();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================
// YOUTUBE AVATAR (800×800) & BANNER (2560×1440)
// ============================================================
export function renderAvatar(
  ctx: CanvasRenderingContext2D,
  cfg: BrandingConfig,
  char: CharacterConfig
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = cfg.avatarBgColor;
  ctx.fillRect(0, 0, w, h);

  if (cfg.avatarMode === 'colored-outline') {
    // Iconic minimal silhouette rising cleanly from bottom edge (exact BEczKA avatar vibe!)
    const temp: CharacterConfig = {
      ...char,
      outfit: 'none',
      strokeWidth: 18,
    };
    drawCharacter(ctx, temp, {
      x: w * 0.5,
      y: h * 1.15,
      scale: (w / 260) * 0.98,
      emotion: cfg.avatarEmotion,
      hideArms: true,
      hideFeet: true,
      overrideStrokeColor: cfg.avatarOutlineColor,
    });
  } else if (cfg.avatarMode === 'closeup') {
    drawCharacter(ctx, char, {
      x: w * 0.5,
      y: h * 1.16,
      scale: (w / 260) * 0.95,
      emotion: cfg.avatarEmotion,
      armPose: 'crossed',
      hideFeet: true,
    });
  } else {
    drawCharacter(ctx, char, {
      x: w * 0.5,
      y: h * 0.87,
      scale: (w / 320) * 0.92,
      emotion: cfg.avatarEmotion,
      armPose: 'crossed',
    });
  }
}

export function renderYouTubeBanner(
  ctx: CanvasRenderingContext2D,
  cfg: BrandingConfig,
  char: CharacterConfig,
  showSafeGuides: boolean
) {
  const w = ctx.canvas.width;  // 2560
  const h = ctx.canvas.height; // 1440
  const sx = w / 2560;
  const sy = h / 1440;

  // Bright channel-yellow banner, including exported PNG.
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative comic corner bars
  ctx.fillStyle = 'rgba(20, 23, 30, 0.10)';
  ctx.fillRect(0, 0, w, 90 * sy);
  ctx.fillStyle = 'rgba(20, 23, 30, 0.07)';
  ctx.fillRect(0, h - 90 * sy, w, 90 * sy);

  // Safe area on YouTube Banner: center 1546 × 423 px
  const safeW = 1546 * sx;
  const safeH = 423 * sy;
  const safeX = (w - safeW) / 2;
  const safeY = (h - safeH) / 2;

  // Subtle accent line top/bottom of desktop band
  ctx.fillStyle = '#17191e';
  ctx.fillRect(0, safeY - 6 * sy, w, 6 * sy);
  ctx.fillStyle = '#00d8ff';
  ctx.fillRect(0, safeY + safeH, w, 6 * sy);

  // Selected user logo centered (slightly offset if character on one side)
  const logo = getCachedImage('logo');
  const logoCenterX =
    !cfg.bannerShowChar || cfg.bannerCharSide === 'both'
      ? w * 0.5
      : cfg.bannerCharSide === 'right'
      ? w * 0.44
      : w * 0.56;

  if (logo) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 22 * sy;
    ctx.shadowOffsetY = 8 * sy;
    const targetH = safeH * 0.72;
    const targetW = (logo.width / logo.height) * targetH;
    ctx.drawImage(logo, logoCenterX - targetW / 2, safeY + 20 * sy, targetW, targetH);
    ctx.restore();
  } else {
    ctx.fillStyle = '#17191e';
    ctx.font = `800 ${Math.round(140 * sy)}px "Shantell Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ODLOTek', logoCenterX, h * 0.47);
  }

  // Subtitle pill inside mobile safe zone
  if (cfg.bannerSubtitle.trim()) {
    ctx.fillStyle = '#17191e';
    ctx.font = `700 ${Math.round(32 * sy)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.bannerSubtitle.toUpperCase(), logoCenterX, safeY + safeH - 42 * sy);
  }

  // Optional peeking ODLOTek character inside safe band!
  if (cfg.bannerShowChar) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, safeY, w, safeH);
    ctx.clip();

    if (cfg.bannerCharSide === 'right' || cfg.bannerCharSide === 'both') {
      drawCharacter(ctx, char, {
        x: safeX + safeW - 190 * sx,
        y: safeY + safeH + 120 * sy,
        scale: 1.52 * sy,
        emotion: cfg.avatarEmotion,
        armPose: 'crossed',
        flipX: true,
        hideFeet: true,
      });
    }
    if (cfg.bannerCharSide === 'left' || cfg.bannerCharSide === 'both') {
      drawCharacter(ctx, char, {
        x: safeX + 190 * sx,
        y: safeY + safeH + 120 * sy,
        scale: 1.52 * sy,
        emotion: 'ironic',
        armPose: 'wave',
        flipX: false,
        hideFeet: true,
      });
    }
    ctx.restore();
  }

  // Optional YouTube safe-zone guides (never exported to PNG!)
  if (showSafeGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 216, 255, 0.8)';
    ctx.setLineDash([12 * sx, 8 * sx]);
    ctx.lineWidth = 3 * sx;
    // Desktop band (2560 × 423)
    ctx.strokeRect(2, safeY, w - 4, safeH);
    // Mobile/all-device safe box (1546 × 423)
    ctx.strokeStyle = 'rgba(20, 23, 30, 0.9)';
    ctx.strokeRect(safeX, safeY, safeW, safeH);
    ctx.setLineDash([]);
    ctx.font = `700 ${Math.round(24 * sy)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#17191e';
    ctx.textAlign = 'left';
    ctx.fillText('STREFA BEZPIECZNA (TELEFON + DESKTOP: 1546×423)', safeX + 12 * sx, safeY - 18 * sy);
    ctx.fillStyle = '#00d8ff';
    ctx.fillText('DESKTOP (2560×423)', 22 * sx, safeY - 18 * sy);
    ctx.restore();
  }
}

export function renderWatermark(ctx: CanvasRenderingContext2D, char: CharacterConfig) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#ffe600';
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = w * 0.06;
  ctx.beginPath();
  ctx.roundRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88, w * 0.22);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(w * 0.09, h * 0.09, w * 0.82, h * 0.82, w * 0.19);
  ctx.clip();
  drawCharacter(ctx, char, {
    x: w * 0.5,
    y: h * 1.16,
    scale: (w / 250) * 0.95,
    emotion: 'deadpan',
    hideArms: true,
    hideFeet: true,
  });
  ctx.restore();
}
