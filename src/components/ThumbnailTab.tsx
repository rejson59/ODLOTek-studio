import React, { useEffect, useRef } from 'react';
import { Download, ImagePlus, Sparkles } from 'lucide-react';
import { ARM_POSES, BUILTIN_PROPS, EMOTIONS } from '../data/presets';
import { preloadCustomImage, preloadStaticImage, saveImageBlob } from '../lib/audioStore';
import { renderThumbnail } from '../lib/drawScene';
import type { ArmPose, BuiltinPropId, CharacterConfig, Emotion, ThumbnailConfig } from '../types/studio';

interface ThumbnailTabProps {
  config: ThumbnailConfig;
  onChange: (next: ThumbnailConfig) => void;
  characters: CharacterConfig[];
}

const THUMB_PRESETS: Array<{ label: string; cfg: Partial<ThumbnailConfig> }> = [
  {
    label: '🔥 Sushi HIT! (Burst + Kółko)',
    cfg: {
      bgType: 'burst',
      bgColor: '#6d28d9',
      bgColor2: '#ff3d1f',
      badgeText: 'WSTYD ROKU!',
      titleLine1: 'ŚLISKIE',
      titleLine2: 'WYJŚCIE',
      titleLine3: 'NA SUSHI',
      titleAlign: 'left',
      titleColor: '#ffffff',
      titleSize: 108,
      titleTilt: -3,
      mainCharId: 'odlotek',
      mainEmotion: 'sick',
      mainArmPose: 'both-up',
      mainX: 0.80,
      mainY: 1.06,
      mainScale: 1.66,
      mainFlipX: true,
      secondCharId: 'ziomek',
      secondEmotion: 'troll',
      secondX: 0.46,
      secondY: 0.94,
      secondScale: 0.92,
      secondFlipX: false,
      propId: 'giant-sushi',
      propX: 0.59,
      propY: 0.57,
      propScale: 1.15,
      propRotation: -12,
      sticker: 'circle-arrow',
      ctrGlow: true,
    },
  },
  {
    label: '🍣 Sushi VS Kebab (Podział)',
    cfg: {
      bgType: 'split',
      bgColor: '#0b2bff',
      bgColor2: '#ff3d1f',
      badgeText: 'NIGDY WIĘCEJ!',
      titleLine1: 'CAŁA ROLKA',
      titleLine2: 'NA RAZ?!',
      titleLine3: '',
      titleAlign: 'left',
      titleColor: '#ffffff',
      titleSize: 118,
      titleTilt: -4,
      mainCharId: 'odlotek',
      mainEmotion: 'shock',
      mainArmPose: 'both-up',
      mainX: 0.79,
      mainY: 1.06,
      mainScale: 1.72,
      mainFlipX: true,
      secondCharId: 'ziomek',
      secondEmotion: 'troll',
      secondX: 0.42,
      secondY: 0.96,
      secondScale: 0.88,
      secondFlipX: false,
      propId: 'giant-sushi',
      propX: 0.57,
      propY: 0.62,
      propScale: 1.24,
      propRotation: 10,
      sticker: 'arrow',
      ctrGlow: true,
    },
  },
  {
    label: '😅 Sos sojowy (MAGA ×10)',
    cfg: {
      bgType: 'rays',
      bgColor: '#ffe600',
      bgColor2: '#ff8a00',
      badgeText: '100% PRAWDA',
      titleLine1: 'MAGA ×10',
      titleLine2: 'W MOJEJ',
      titleLine3: 'BUZI!',
      titleAlign: 'left',
      titleColor: '#ffffff',
      titleSize: 110,
      titleTilt: -3,
      mainCharId: 'odlotek',
      mainEmotion: 'fake-smile',
      mainArmPose: 'hold',
      mainX: 0.78,
      mainY: 1.06,
      mainScale: 1.74,
      mainFlipX: true,
      secondCharId: 'none',
      propId: 'soy-sauce',
      propX: 0.51,
      propY: 0.62,
      propScale: 1.14,
      propRotation: 8,
      sticker: 'excl',
      ctrGlow: true,
    },
  },
  {
    label: '🎙️ Nowy mikrofon (23:14)',
    cfg: {
      bgType: 'burst',
      bgColor: '#0b2bff',
      bgColor2: '#00d8ff',
      badgeText: '23:14 • POLICJA?!',
      titleLine1: 'MÓJ NOWY',
      titleLine2: 'MIKROFON',
      titleLine3: '',
      titleAlign: 'left',
      titleColor: '#ffffff',
      titleSize: 114,
      titleTilt: -2,
      mainCharId: 'odlotek',
      mainEmotion: 'panic',
      mainArmPose: 'both-up',
      mainX: 0.78,
      mainY: 1.05,
      mainScale: 1.66,
      mainFlipX: true,
      secondCharId: 'policjant',
      secondEmotion: 'suspicious',
      secondX: 0.45,
      secondY: 0.90,
      secondScale: 0.84,
      secondFlipX: false,
      propId: 'mikrofon',
      propX: 0.55,
      propY: 0.56,
      propScale: 1.05,
      propRotation: -10,
      sticker: 'szok',
      ctrGlow: true,
    },
  },
  {
    label: '🌭 Żabka o 22:58 (Róż)',
    cfg: {
      bgType: 'split',
      bgColor: '#ff3d8a',
      bgColor2: '#10b95a',
      badgeText: '2 MIN DO ZAMKNIĘCIA',
      titleLine1: 'ŻABKA',
      titleLine2: 'O 22:58',
      titleLine3: '',
      titleColor: '#ffffff',
      titleSize: 122,
      titleTilt: 2,
      mainCharId: 'szef',
      mainEmotion: 'sad',
      mainArmPose: 'facepalm',
      mainX: 0.24,
      mainY: 1.06,
      mainScale: 1.68,
      mainFlipX: false,
      titleAlign: 'right',
      secondCharId: 'seba',
      secondEmotion: 'chill',
      secondX: 0.78,
      secondY: 0.92,
      secondScale: 0.92,
      propId: 'hotdog',
      propX: 0.53,
      propY: 0.66,
      propScale: 1.15,
      propRotation: -14,
      sticker: 'circle-arrow',
      ctrGlow: true,
    },
  },
  {
    label: '💥 Totalny chaos (Promienie)',
    cfg: {
      bgType: 'rays',
      bgColor: '#ff3d1f',
      bgColor2: '#ffe600',
      badgeText: 'NIE RÓB TEGO!',
      titleLine1: 'TO BYŁ',
      titleLine2: 'BŁĄD ŻYCIA',
      titleLine3: '',
      titleAlign: 'left',
      titleColor: '#ffffff',
      titleSize: 112,
      titleTilt: -5,
      mainCharId: 'odlotek',
      mainEmotion: 'panic',
      mainArmPose: 'both-up',
      mainX: 0.78,
      mainY: 1.05,
      mainScale: 1.62,
      mainFlipX: true,
      secondCharId: '',
      propId: 'paragon',
      propX: 0.49,
      propY: 0.64,
      propScale: 1.12,
      propRotation: 12,
      sticker: '100',
      ctrGlow: true,
    },
  },
];

export const ThumbnailTab: React.FC<ThumbnailTabProps> = ({ config, onChange, characters }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const patch = (p: Partial<ThumbnailConfig>) => onChange({ ...config, ...p });

  useEffect(() => {
    let active = true;
    const draw = async () => {
      if (config.showLogo) {
        await preloadStaticImage('logo', '/branding/odlotek-logo.png').catch(() => {});
      }
      if (config.propId === 'custom' && config.customPropImageId) {
        await preloadCustomImage(config.customPropImageId);
      }
      if (!active || !canvasRef.current) return;
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;
      renderThumbnail(ctx, config, characters);
      if (miniCanvasRef.current) {
        const mctx = miniCanvasRef.current.getContext('2d');
        if (mctx) {
          mctx.clearRect(0, 0, miniCanvasRef.current.width, miniCanvasRef.current.height);
          mctx.drawImage(canvasRef.current, 0, 0, miniCanvasRef.current.width, miniCanvasRef.current.height);
        }
      }
    };
    draw();
    return () => { active = false; };
  }, [config, characters]);

  const handleUploadProp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = `tprop-${Date.now()}`;
    await saveImageBlob(id, file);
    await preloadCustomImage(id);
    patch({ propId: 'custom', customPropImageId: id });
    e.target.value = '';
  };

  const handleDownload = () => {
    const c = canvasRef.current;
    if (!c) return;
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    const slug = `${config.titleLine1}-${config.titleLine2}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `ODLOTek-miniatura-${slug || 'yt'}-1280x720.png`;
    a.click();
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 lg:space-y-5 p-3 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white">Generator Miniaturek YT (1280×720)</h2>
          <p className="text-[11px] sm:text-xs text-slate-400">
            Głośne płaskie tło + zbliżenie na bohatera + absurdalny rekwizyt + 2–4 grube słowa.
          </p>
        </div>
        <button
          onClick={handleDownload}
          className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#ffe600] px-4 py-2.5 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] active:scale-[0.98] transition cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Pobierz PNG (1280×720)
        </button>
      </div>

      {/* Quick presets — swipeable strip on phone */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
        <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-[#ffe600]" /> Szablony:
        </span>
        {THUMB_PRESETS.map((pr) => (
          <button
            key={pr.label}
            onClick={() => patch({ titleAlign: 'left', ...pr.cfg })}
            className="shrink-0 rounded-lg border border-[#2d3446] bg-[#1b1f29] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] active:scale-95 transition cursor-pointer"
          >
            {pr.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12">
        {/* Sticky live 16:9 Canvas Preview on mobile! */}
        <div className="sticky top-12 z-20 -mx-3 bg-[#0d0f13]/95 px-3 py-2 backdrop-blur lg:static lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none space-y-4 lg:col-span-7">
          <div className="overflow-hidden rounded-xl lg:rounded-2xl border-2 border-[#2a3040] bg-black shadow-2xl">
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              className="block w-full h-auto aspect-video"
            />
          </div>

          <div className="hidden lg:grid lg:grid-cols-12 gap-3 rounded-xl border border-[#252a38] bg-[#14171e] p-3.5 items-center">
            {/* Live tiny YouTube feed legibility check (shows exact mobile scale + timestamp corner!) */}
            <div className="col-span-5">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Podgląd na YouTube (mała karta)
              </div>
              <div className="flex gap-2 rounded-lg bg-[#0f0f0f] p-2 border border-white/10">
                <div className="relative w-[132px] shrink-0 overflow-hidden rounded-md bg-black aspect-video">
                  <canvas ref={miniCanvasRef} width={320} height={180} className="block w-full h-full object-cover" />
                  <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1 py-0.5 text-[9px] font-bold text-white leading-none">
                    3:05
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[10.5px] font-bold leading-snug text-white">
                    {[config.titleLine1, config.titleLine2, config.titleLine3].filter(Boolean).join(' ') || 'Mój odcinek'} | Animacja
                  </div>
                  <div className="mt-0.5 text-[9px] text-slate-400">ODLOTek • 42 tys.</div>
                </div>
              </div>
            </div>
            <div className="col-span-7">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[#ffe600]">
                Test CTR (czytelność w 0.5 sek.)
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Jeśli napis i emocja są wyraźne na małej karcie po lewej — <strong>miniatura klika!</strong> Trzymaj 2–4 mocne słowa + efekt <strong>CTR Glow</strong> (poświata, obrys 3D, raster, winieta). Pamiętaj, że prawy dolny róg przykrywa czas filmu (<code className="text-slate-200">3:05</code>).
              </p>
            </div>
          </div>
        </div>

        {/* Controls — natural scroll on mobile, sidebar scroll on desktop */}
        <div className="space-y-3.5 rounded-2xl border border-[#2a3040] bg-[#14171e] p-3.5 lg:p-4 lg:col-span-5 lg:max-h-[700px] lg:overflow-y-auto">
          {/* Text */}
          <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#ffe600]">
              Napis na miniaturze
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={config.titleLine1}
                onChange={(e) => patch({ titleLine1: e.target.value })}
                placeholder="Linia 1"
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1.5 text-xs font-bold text-white"
              />
              <input
                value={config.titleLine2}
                onChange={(e) => patch({ titleLine2: e.target.value })}
                placeholder="Linia 2"
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1.5 text-xs font-bold text-white"
              />
              <input
                value={config.titleLine3}
                onChange={(e) => patch({ titleLine3: e.target.value })}
                placeholder="Linia 3"
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1.5 text-xs font-bold text-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                value={config.badgeText ?? ''}
                onChange={(e) => patch({ badgeText: e.target.value })}
                placeholder="Czerwona wstążka nad tytułem (np. WSTYD ROKU!)"
                className="flex-1 rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1 text-[11px] font-bold text-[#ffdf70] placeholder:text-slate-500"
              />
              {config.badgeText && (
                <button
                  type="button"
                  onClick={() => patch({ badgeText: '' })}
                  className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1 text-[10px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Usuń
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="text-[10px] text-slate-400">Rozmiar: {config.titleSize}</span>
                <input
                  type="range"
                  min={64}
                  max={165}
                  value={config.titleSize}
                  onChange={(e) => patch({ titleSize: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <span className="text-[10px] text-slate-400">Przechył: {config.titleTilt}°</span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  value={config.titleTilt}
                  onChange={(e) => patch({ titleTilt: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Wyrównanie</span>
                <select
                  value={config.titleAlign}
                  onChange={(e) => patch({ titleAlign: e.target.value as 'left' | 'center' | 'right' })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1 text-xs text-white"
                >
                  <option value="left">Lewo</option>
                  <option value="center">Środek</option>
                  <option value="right">Prawo</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-300">
              <label className="flex items-center gap-1">
                Kolor:
                <input
                  type="color"
                  value={config.titleColor}
                  onChange={(e) => patch({ titleColor: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded bg-transparent"
                />
              </label>
              <label className="flex items-center gap-1">
                Obrys:
                <input
                  type="color"
                  value={config.titleStroke}
                  onChange={(e) => patch({ titleStroke: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded bg-transparent"
                />
              </label>
              <label className="ml-auto flex items-center gap-1.5 cursor-pointer" title="Poświata za postacią, obrys 3D napisu, raster komiksowy i winieta">
                <input
                  type="checkbox"
                  checked={config.ctrGlow !== false}
                  onChange={(e) => patch({ ctrGlow: e.target.checked })}
                  className="accent-[#00d8ff]"
                />
                CTR Glow
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showLogo}
                  onChange={(e) => patch({ showLogo: e.target.checked })}
                  className="accent-[#ffe600]"
                />
                Logo
              </label>
            </div>
          </div>

          {/* Background */}
          <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#00d8ff]">
              Tło
            </span>
            <div className="grid grid-cols-5 gap-1">
              {([
                ['burst', '⚡ Burst'],
                ['rays', 'Promienie'],
                ['split', 'Podział'],
                ['solid', 'Płaskie'],
                ['dark', 'Ciemne'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => patch({ bgType: id })}
                  className={`rounded-lg py-1.5 text-[10.5px] font-bold cursor-pointer ${
                    config.bgType === id
                      ? 'bg-[#00d8ff] text-[#0e1014]'
                      : 'bg-[#101319] text-slate-300 hover:bg-[#232838]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {['#6d28d9', '#0b2bff', '#ffe600', '#ff66a8', '#00d8ff', '#8b3dff', '#ff3d1f', '#10b95a', '#2b3a55', '#12151c'].map(
                (col) => (
                  <button
                    key={col}
                    onClick={() => patch({ bgColor: col })}
                    style={{ backgroundColor: col }}
                    className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                      config.bgColor === col ? 'border-white scale-110' : 'border-black/40'
                    }`}
                  />
                )
              )}
              {(config.bgType === 'burst' || config.bgType === 'rays' || config.bgType === 'split') && (
                <input
                  type="color"
                  value={config.bgColor2}
                  onChange={(e) => patch({ bgColor2: e.target.value })}
                  title="Drugi kolor tła"
                  className="ml-auto h-6 w-8 rounded bg-transparent cursor-pointer"
                />
              )}
            </div>
          </div>

          {/* Main Character */}
          <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-white">
              Główna postać
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={config.mainCharId}
                onChange={(e) => patch({ mainCharId: e.target.value })}
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={config.mainEmotion}
                onChange={(e) => patch({ mainEmotion: e.target.value as Emotion })}
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                {EMOTIONS.map((em) => (
                  <option key={em.id} value={em.id}>{em.label}</option>
                ))}
              </select>
              <select
                value={config.mainArmPose}
                onChange={(e) => patch({ mainArmPose: e.target.value as ArmPose })}
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                {ARM_POSES.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
              <div>
                <span>Pozycja X</span>
                <input type="range" min={0.08} max={0.95} step={0.01} value={config.mainX} onChange={(e) => patch({ mainX: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <span>Pozycja Y</span>
                <input type="range" min={0.45} max={1.35} step={0.01} value={config.mainY} onChange={(e) => patch({ mainY: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <span>Skala: {config.mainScale.toFixed(2)}×</span>
                <input type="range" min={0.6} max={2.5} step={0.05} value={config.mainScale} onChange={(e) => patch({ mainScale: Number(e.target.value) })} className="w-full" />
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.mainFlipX}
                onChange={(e) => patch({ mainFlipX: e.target.checked })}
                className="accent-[#ffe600]"
              />
              Odbicie lustrzane (patrzy w lewo)
            </label>
          </div>

          {/* Second Character */}
          <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Druga postać (opcjonalnie)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={config.secondCharId}
                onChange={(e) => patch({ secondCharId: e.target.value })}
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                <option value="">Brak</option>
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              {config.secondCharId && (
                <select
                  value={config.secondEmotion}
                  onChange={(e) => patch({ secondEmotion: e.target.value as Emotion })}
                  className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  {EMOTIONS.map((em) => (
                    <option key={em.id} value={em.id}>{em.label}</option>
                  ))}
                </select>
              )}
            </div>
            {config.secondCharId && (
              <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                <div>
                  <span>X</span>
                  <input type="range" min={0.08} max={0.92} step={0.01} value={config.secondX} onChange={(e) => patch({ secondX: Number(e.target.value) })} className="w-full" />
                </div>
                <div>
                  <span>Y</span>
                  <input type="range" min={0.45} max={1.15} step={0.01} value={config.secondY} onChange={(e) => patch({ secondY: Number(e.target.value) })} className="w-full" />
                </div>
                <div>
                  <span>Skala</span>
                  <input type="range" min={0.4} max={1.6} step={0.04} value={config.secondScale} onChange={(e) => patch({ secondScale: Number(e.target.value) })} className="w-full" />
                </div>
              </div>
            )}
          </div>

          {/* Prop & Sticker */}
          <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#ff7a00]">
                Rekwizyt i naklejka
              </span>
              <button
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1 rounded-lg bg-[#232838] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#31384e] cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5 text-[#ffe600]" /> Wgraj własną fotkę
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleUploadProp} className="hidden" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={config.propId}
                onChange={(e) => patch({ propId: e.target.value as BuiltinPropId | 'custom' })}
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                {BUILTIN_PROPS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
                {config.customPropImageId && <option value="custom">Własny obrazek (wgrany)</option>}
              </select>
              <select
                value={config.sticker}
                onChange={(e) => patch({ sticker: e.target.value as ThumbnailConfig['sticker'] })}
                className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
              >
                <option value="none">Naklejka: brak</option>
                <option value="circle-arrow">🎯 Kółko + strzałka (CTR!)</option>
                <option value="arrow">➡️ Czerwona strzałka</option>
                <option value="szok">💥 Gwiazda SZOK!</option>
                <option value="excl">💥 Gwiazda ?!</option>
                <option value="question">💥 Gwiazda ???</option>
                <option value="100">💥 Gwiazda 100% REAL</option>
              </select>
            </div>
            {config.propId !== 'none' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-slate-400">
                <div>
                  <span>X</span>
                  <input type="range" min={0.08} max={0.92} step={0.01} value={config.propX} onChange={(e) => patch({ propX: Number(e.target.value) })} className="w-full" />
                </div>
                <div>
                  <span>Y</span>
                  <input type="range" min={0.12} max={0.92} step={0.01} value={config.propY} onChange={(e) => patch({ propY: Number(e.target.value) })} className="w-full" />
                </div>
                <div>
                  <span>Skala</span>
                  <input type="range" min={0.4} max={2.0} step={0.05} value={config.propScale} onChange={(e) => patch({ propScale: Number(e.target.value) })} className="w-full" />
                </div>
                <div>
                  <span>Obrót</span>
                  <input type="range" min={-45} max={45} value={config.propRotation} onChange={(e) => patch({ propRotation: Number(e.target.value) })} className="w-full" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
