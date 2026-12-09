import React, { useEffect, useRef, useState } from 'react';
import { renderSceneFrame } from '../lib/drawScene';
import type { AspectRatio, CharacterConfig, Scene } from '../types/studio';

/** A small real frame, rendered only when its storyboard card is near the viewport. */
export const SceneThumbnail: React.FC<{ scene: Scene; characters: CharacterConfig[]; aspect: AspectRatio }> = ({ scene, characters, aspect }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '150px' });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || !ref.current) return;
    const canvas = ref.current;
    const context = canvas.getContext('2d');
    if (!context) return;
    // Let React paint first when many scene cards enter view together.
    const handle = window.setTimeout(() => {
      try { renderSceneFrame(context, scene, characters, aspect, 'none', false, 0.5, Math.max(0.4, scene.durationSec), 0, false, { fastMode: true, skipCharBlur: true }); }
      catch (error) { console.warn('Nie udało się narysować miniatury sceny', error); }
    }, 0);
    return () => window.clearTimeout(handle);
  }, [visible, scene, characters, aspect]);
  return <canvas ref={ref} width={aspect === '9:16' ? 90 : 160} height={aspect === '9:16' ? 160 : 90} aria-label="Podgląd sceny" className="h-20 w-full rounded-lg border border-white/10 bg-[#0d1017] object-contain" />;
};
