import React, { useEffect, useMemo, useRef } from 'react';
import type { ArmPose, CharacterConfig, Emotion } from '../types/studio';
import { drawCharacter } from '../lib/drawCharacter';

interface CharacterPreviewProps {
  character: CharacterConfig;
  size?: number;
  emotion?: Emotion;
  armPose?: ArmPose;
  mouthOpen?: number;
  bgColor?: string;
  closeup?: boolean;
  overrideStrokeColor?: string;
  className?: string;
  animateTalk?: boolean;
  animateIdle?: boolean;
}

// Shared offscreen thumbnail cache — avoids mounting 50+ simultaneous GPU <canvas> surfaces on 3 GB RAM phones/tablets!
const THUMB_CACHE_MAX = 48;
const thumbUrlCache = new Map<string, string>();
let sharedThumbCanvas: HTMLCanvasElement | null = null;

function getStaticThumbUrl(
  character: CharacterConfig,
  size: number,
  emotion: Emotion,
  armPose: ArmPose,
  mouthOpen: number,
  bgColor: string,
  closeup: boolean,
  overrideStrokeColor: string | undefined
): string | null {
  if (typeof document === 'undefined') return null;
  const dpr = size <= 64 ? 1.5 : Math.min(2, window.devicePixelRatio || 1);
  const px = Math.max(24, Math.round(size * dpr));
  const key = `${px}|${bgColor}|${closeup ? 1 : 0}|${overrideStrokeColor ?? ''}|${emotion}|${armPose}|${mouthOpen.toFixed(2)}|${JSON.stringify(character)}`;

  const hit = thumbUrlCache.get(key);
  if (hit) return hit;

  try {
    if (!sharedThumbCanvas) sharedThumbCanvas = document.createElement('canvas');
    sharedThumbCanvas.width = px;
    sharedThumbCanvas.height = px;
    const ctx = sharedThumbCanvas.getContext('2d');
    if (!ctx) return null;

    ctx.save();
    ctx.setTransform(px / size, 0, 0, px / size, 0, 0);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);
    drawCharacter(ctx, character, {
      x: size / 2,
      y: closeup ? size * 1.15 : size * 0.87,
      scale: closeup ? (size / 260) * 0.94 : (size / 315) * 0.88,
      emotion,
      armPose,
      mouthOpen,
      isSpeaking: false,
      blink: false,
      time: 0.2,
      boilEnabled: false,
      overrideStrokeColor,
      hideFeet: closeup,
      hideArms: closeup && Boolean(overrideStrokeColor),
    });
    ctx.restore();

    const url = sharedThumbCanvas.toDataURL('image/png');
    if (thumbUrlCache.size >= THUMB_CACHE_MAX) {
      const oldest = thumbUrlCache.keys().next().value;
      if (oldest) thumbUrlCache.delete(oldest);
    }
    thumbUrlCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export const CharacterPreview: React.FC<CharacterPreviewProps> = React.memo(({
  character,
  size = 120,
  emotion,
  armPose = 'crossed',
  mouthOpen = 0,
  bgColor = '#0b2bff',
  closeup = false,
  overrideStrokeColor,
  className = '',
  animateTalk = false,
  animateIdle = false,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const resolvedEmotion = emotion ?? character.defaultEmotion;

  const staticUrl = useMemo(() => {
    if (animateTalk || animateIdle) return null;
    return getStaticThumbUrl(
      character,
      size,
      resolvedEmotion,
      armPose,
      mouthOpen,
      bgColor,
      closeup,
      overrideStrokeColor
    );
  }, [animateTalk, animateIdle, character, size, resolvedEmotion, armPose, mouthOpen, bgColor, closeup, overrideStrokeColor]);

  useEffect(() => {
    if (!animateTalk && !animateIdle && staticUrl) return;
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastMs = -999;
    const render = (now: number) => {
      if (now - lastMs >= 33) {
        lastMs = now;
        const t = now / 1000;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, size, size);

        const m = animateTalk ? Math.max(0, Math.sin(t * 14) * 0.55 + Math.sin(t * 23) * 0.35) : mouthOpen;
        drawCharacter(ctx, character, {
          x: size / 2,
          y: closeup ? size * 1.15 : size * 0.87,
          scale: closeup ? (size / 260) * 0.94 : (size / 315) * 0.88,
          emotion: resolvedEmotion,
          armPose,
          mouthOpen: m,
          isSpeaking: animateTalk && m > 0.12,
          blink: (animateTalk || animateIdle) && t % 3.2 > 3.07,
          time: t,
          boilEnabled: animateTalk,
          overrideStrokeColor,
          hideFeet: closeup,
          hideArms: closeup && Boolean(overrideStrokeColor),
        });
        ctx.restore();
      }
      if (animateTalk || animateIdle) raf = requestAnimationFrame(render);
    };

    render(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [animateTalk, animateIdle, staticUrl, character, size, resolvedEmotion, armPose, mouthOpen, bgColor, closeup, overrideStrokeColor]);

  if (!animateTalk && !animateIdle && staticUrl) {
    return (
      <img
        src={staticUrl}
        alt={character.name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        style={{ width: size, height: size }}
        className={`block shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className={`block shrink-0 ${className}`}
    />
  );
});
CharacterPreview.displayName = 'CharacterPreview';
