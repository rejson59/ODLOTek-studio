import { MonteThumbnailGallery } from './MonteThumbnailGallery';
import { MONTE_THUMBNAIL_EPISODE } from '../data/monteThumbnailGallery';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  ImagePlus,
  Monitor,
  RotateCcw,
  Smartphone,
  Sparkles,
  Sticker,
  Type,
  Users,
} from 'lucide-react';
import { ARM_POSES, BUILTIN_PROPS, EMOTIONS } from '../data/presets';
import { preloadCustomImage, preloadStaticImage, saveImageBlob } from '../lib/audioStore';
import { getDefaultVerticalThumbLayout, renderThumbnail } from '../lib/drawScene';
import type {
  ArmPose,
  BuiltinPropId,
  CharacterConfig,
  Emotion,
  ThumbnailConfig,
  ThumbnailVerticalLayout,
} from '../types/studio';
import {
  buildVariants,
  describeResult,
  loadResults,
  makeVariantB,
  persistResults,
  recordResult,
  type VariantResult,
} from '../lib/thumbnailAB';

interface ThumbnailTabProps {
  episodeId?: string;
  config: ThumbnailConfig;
  onChange: (next: ThumbnailConfig) => void;
  characters: CharacterConfig[];
}

type MobileThumbSection = 'text' | 'chars' | 'extras';

const THUMB_PRESETS: Array<{ label: string; cfg: Partial<ThumbnailConfig> }> = [
  {
    label: '🔥 Sushi HIT!',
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
      vLayout: {
        titleAlign: 'center',
        titleSize: 108,
        mainX: 0.68,
        mainY: 0.87,
        mainScale: 1.44,
        secondX: 0.25,
        secondY: 0.84,
        secondScale: 0.95,
        propX: 0.46,
        propY: 0.58,
        propScale: 1.08,
      },
    },
  },
  {
    label: '🍣 Cała rolka?!',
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
      vLayout: {
        titleAlign: 'center',
        titleSize: 118,
        mainX: 0.67,
        mainY: 0.87,
        mainScale: 1.46,
        secondX: 0.24,
        secondY: 0.84,
        secondScale: 0.94,
        propX: 0.46,
        propY: 0.56,
        propScale: 1.15,
      },
    },
  },
  {
    label: '😅 Sos sojowy',
    cfg: {
      bgType: 'rays',
      bgColor: '#ffe600',
      bgColor2: '#ff8a00',
      badgeText: '100% PRAWDA',
      titleLine1: 'MAGI ×10',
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
      secondCharId: '',
      propId: 'soy-sauce',
      propX: 0.51,
      propY: 0.62,
      propScale: 1.14,
      propRotation: 8,
      sticker: 'excl',
      ctrGlow: true,
      vLayout: {
        titleAlign: 'center',
        titleSize: 112,
        mainX: 0.57,
        mainY: 0.88,
        mainScale: 1.56,
        secondX: 0.25,
        secondY: 0.84,
        secondScale: 0.9,
        propX: 0.24,
        propY: 0.64,
        propScale: 1.12,
      },
    },
  },
  {
    label: '🎙️ Mikrofon 23:14',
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
      vLayout: {
        titleAlign: 'center',
        titleSize: 118,
        mainX: 0.66,
        mainY: 0.87,
        mainScale: 1.44,
        secondX: 0.26,
        secondY: 0.84,
        secondScale: 0.92,
        propX: 0.46,
        propY: 0.58,
        propScale: 1.04,
      },
    },
  },
  {
    label: '🌭 Żabka 22:58',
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
      vLayout: {
        titleAlign: 'center',
        titleSize: 124,
        mainX: 0.34,
        mainY: 0.87,
        mainScale: 1.42,
        secondX: 0.75,
        secondY: 0.84,
        secondScale: 0.92,
        propX: 0.54,
        propY: 0.59,
        propScale: 1.08,
      },
    },
  },
  {
    label: '💥 Błąd życia',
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
      vLayout: {
        titleAlign: 'center',
        titleSize: 118,
        mainX: 0.56,
        mainY: 0.88,
        mainScale: 1.54,
        secondX: 0.25,
        secondY: 0.84,
        secondScale: 0.9,
        propX: 0.24,
        propY: 0.64,
        propScale: 1.08,
      },
    },
  },
];

export const ThumbnailTab: React.FC<ThumbnailTabProps> = ({ config, onChange, characters, episodeId }) => {
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const isMonte = episodeId === MONTE_THUMBNAIL_EPISODE;
  useEffect(() => { setShowCustomEditor(false); }, [episodeId]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [mobileSection, setMobileSection] = useState<MobileThumbSection>('text');
  // A/B miniatur (#22): wariant B liczony z aktualnego configu, A zawsze wraca.
  const [baseConfig, setBaseConfig] = useState<ThumbnailConfig | null>(null);
  const [abResults, setAbResults] = useState(() => loadResults());
  const abA = abResults.find((entry) => entry.result)?.result;

  const aspect: '16:9' | '9:16' = config.aspectRatio === '9:16' ? '9:16' : '16:9';
  const isVertical = aspect === '9:16';
  const showSafeZones = Boolean(config.showSafeZones);
  const canvasW = isVertical ? 1080 : 1280;
  const canvasH = isVertical ? 1920 : 720;

  const patch = (p: Partial<ThumbnailConfig>) => onChange({ ...config, ...p });

  const activeLayout = useMemo<ThumbnailVerticalLayout>(() => {
    if (isVertical) {
      return { ...getDefaultVerticalThumbLayout(config), ...(config.vLayout || {}) };
    }
    return {
      titleAlign: config.titleAlign,
      titleSize: config.titleSize,
      mainX: config.mainX,
      mainY: config.mainY,
      mainScale: config.mainScale,
      secondX: config.secondX,
      secondY: config.secondY,
      secondScale: config.secondScale,
      propX: config.propX,
      propY: config.propY,
      propScale: config.propScale,
    };
  }, [config, isVertical]);

  const patchLayout = (lp: Partial<ThumbnailVerticalLayout>) => {
    if (isVertical) {
      const base = { ...getDefaultVerticalThumbLayout(config), ...(config.vLayout || {}) };
      patch({ vLayout: { ...base, ...lp } });
    } else {
      patch(lp);
    }
  };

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
      renderThumbnail(ctx, config, characters, { showSafeZones: isVertical && showSafeZones });
      if (miniCanvasRef.current) {
        const mctx = miniCanvasRef.current.getContext('2d');
        if (mctx) {
          mctx.clearRect(0, 0, miniCanvasRef.current.width, miniCanvasRef.current.height);
          // Render clean mini preview without guide lines
          const off = document.createElement('canvas');
          off.width = canvasW;
          off.height = canvasH;
          const octx = off.getContext('2d');
          if (octx) {
            renderThumbnail(octx, config, characters, { showSafeZones: false });
            mctx.drawImage(off, 0, 0, miniCanvasRef.current.width, miniCanvasRef.current.height);
          }
        }
      }
    };
    draw();
    return () => {
      active = false;
    };
  }, [config, characters, isVertical, showSafeZones, canvasW, canvasH]);

  const handleUploadProp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = `tprop-${Date.now()}`;
    await saveImageBlob(id, file);
    await preloadCustomImage(id);
    patch({ propId: 'custom', customPropImageId: id });
    e.target.value = '';
  };

  const exportFormat = (fmt: '16:9' | '9:16') => {
    const out = document.createElement('canvas');
    out.width = fmt === '9:16' ? 1080 : 1280;
    out.height = fmt === '9:16' ? 1920 : 720;
    const octx = out.getContext('2d');
    if (!octx) return;
    renderThumbnail(octx, config, characters, { showSafeZones: false }); // always clean, zero guides!
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    const slug = `${config.titleLine1}-${config.titleLine2}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const suffix = fmt === '9:16' ? 'pion-1080x1920' : 'yt-1280x720';
    a.download = `ODLOTek-miniatura-${slug || 'odcinek'}-${suffix}.png`;
    a.click();
  };

  const handleDownloadBoth = () => {
    exportFormat('16:9');
    window.setTimeout(() => exportFormat('9:16'), 350);
  };

  const hasSecond = Boolean(config.secondCharId && config.secondCharId !== 'none');

  return (
    <div className="mx-auto max-w-[1440px] space-y-3 lg:space-y-5 p-3 lg:p-6">
      {isMonte && <div className="flex justify-end"><button type="button" aria-expanded={showCustomEditor} onClick={() => setShowCustomEditor(value => !value)} className="rounded-lg border border-[#2d3446] px-3 py-2 text-xs text-slate-400 hover:border-slate-500 hover:text-white">{showCustomEditor ? 'Wróć do gotowych okładek' : 'Edytor własny'}</button></div>}
      {isMonte && !showCustomEditor && <MonteThumbnailGallery />}
      <div hidden={isMonte && !showCustomEditor} className="space-y-4">
      {isMonte && <p className="text-xs text-slate-500">Własny projekt — niezależny od trzech gotowych okładek. Zmiany nie zastępują ich plików.</p>}
      <details className="rounded-xl border border-[#282e3a] bg-[#11151d] p-3">
        <summary className="cursor-pointer text-xs font-semibold text-slate-400">Test A/B — opcjonalnie</summary>
      {/* A/B miniatur (#22): dwa układy obok siebie, wynik zapisywany lokalnie. */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#2d3446] bg-[#14171e] px-3 py-2">
        <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-400">Test A/B</span>
        <button
          type="button"
          onClick={() => {
            setBaseConfig(config);
            onChange(makeVariantB(config));
          }}
          className="rounded-lg bg-[#00d8ff]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#7ceeff] hover:bg-[#00d8ff]/30"
        >
          Zrób wariant B
        </button>
        <button
          type="button"
          disabled={!baseConfig}
          onClick={() => {
            if (!baseConfig) return;
            onChange(baseConfig);
            setBaseConfig(null);
          }}
          className="rounded-lg bg-[#232838] px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:bg-[#2c3345] disabled:opacity-40"
        >
          Wróć do A
        </button>
        <span className="text-[10.5px] text-slate-500">
          {baseConfig ? 'Podglądasz wariant B — A czeka w tle' : 'B: kontrast, tytuł po drugiej stronie, większa twarz'}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {(() => {
            const variants = buildVariants(baseConfig ?? config);
            return variants.map((variant) => (
              <label key={variant.id} className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                CTR {variant.label}
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  defaultValue={0}
                  data-ab-ctr={variant.id}
                  className="w-14 rounded border border-[#30394e] bg-[#0c1018] px-1 py-0.5 text-[10px] text-white"
                />
              </label>
            ));
          })()}
          <button
            type="button"
            onClick={() => {
              const read = (id: 'A' | 'B') => {
                const input = document.querySelector<HTMLInputElement>(`input[data-ab-ctr="${id}"]`);
                return Number(input?.value ?? 0);
              };
              const ctrA = read('A');
              const ctrB = read('B');
              if (!(ctrA > 0) && !(ctrB > 0)) return;
              const result: VariantResult = {
                winner: ctrB > ctrA ? 'B' : 'A',
                winnerCtr: Math.max(ctrA, ctrB),
                loserCtr: Math.min(ctrA, ctrB),
                pickedAt: Date.now(),
              };
              const next = recordResult(abResults, 'thumbnail', result);
              setAbResults(next);
              persistResults(next);
            }}
            className="rounded-lg bg-[#ffe600] px-2 py-1 text-[10px] font-black text-[#101319] hover:bg-[#fff06b]"
          >
            Zapisz wynik
          </button>
        </div>
        {abA && (
          <p className="w-full text-[10px] font-bold text-emerald-300/90">Ostatni wynik: {describeResult(abA)}</p>
        )}
      </div>

      </details>

      {/* Top title + format toggle + downloads */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-sm sm:text-base font-black text-white">
            Miniaturki i okładki ({isVertical ? '9:16 • 1080×1920' : '16:9 • 1280×720'})
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-400">
            Kadrowanie pionowe i poziome zapisuje się osobno — zmiana w 9:16 nie psuje 16:9.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Format switch */}
          <div className="grid w-full sm:w-auto grid-cols-2 rounded-xl border border-[#2d3446] bg-[#14171e] p-1">
            <button
              type="button"
              onClick={() => patch({ aspectRatio: '16:9' })}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                !isVertical
                  ? 'bg-[#ffe600] text-[#0e1014]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              16:9 YT
            </button>
            <button
              type="button"
              onClick={() => patch({ aspectRatio: '9:16' })}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                isVertical
                  ? 'bg-[#00d8ff] text-[#0e1014]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              9:16 Pionowa
            </button>
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2">
            <button
              type="button"
              onClick={() => exportFormat(aspect)}
              className="flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-4 py-2 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] active:scale-[0.98] transition cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Pobierz {isVertical ? '9:16' : '16:9'}
            </button>
            <button
              type="button"
              onClick={handleDownloadBoth}
              title="Pobierz jednocześnie wersję poziomą 1280×720 i pionową 1080×1920"
              className="flex shrink-0 items-center justify-center gap-1 rounded-xl border border-[#2d3446] bg-[#1b1f29] px-3 py-2 text-xs font-bold text-slate-200 hover:border-[#00d8ff] hover:text-[#00d8ff] active:scale-[0.98] transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Obie
            </button>
          </div>
        </div>
      </div>

      <details className="rounded-xl border border-[#282e3a] p-3">
        <summary className="cursor-pointer text-xs font-semibold text-slate-400">Szablony startowe — opcjonalnie</summary>
      {/* Quick presets — single swipeable strip on phone */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible lg:pb-0">
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-400 pr-0.5">
          <Sparkles className="h-3.5 w-3.5 text-[#ffe600]" /> Gotowce:
        </span>
        {THUMB_PRESETS.map((pr) => (
          <button
            key={pr.label}
            type="button"
            onClick={() => patch({ titleAlign: 'left', ...pr.cfg })}
            className="shrink-0 rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] active:scale-95 transition cursor-pointer"
          >
            {pr.label}
          </button>
        ))}
      </div>

      </details>

      <div className="grid grid-cols-1 gap-3.5 lg:gap-5 lg:grid-cols-12">
        {/* Sticky compact Canvas Preview on mobile! */}
        <div className="sticky top-12 z-20 -mx-3 border-b border-[#222836] bg-[#0d0f13]/95 px-3 py-2 backdrop-blur lg:static lg:mx-0 lg:border-b-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none space-y-2.5 lg:space-y-4 lg:col-span-7">
          {isVertical ? (
            <div className="flex flex-col items-center gap-2">
              <div className="overflow-hidden rounded-xl lg:rounded-2xl border-2 border-[#2a3040] bg-black shadow-2xl h-[36vh] sm:h-[44vh] lg:h-[600px] aspect-[9/16]">
                <canvas
                  ref={canvasRef}
                  width={1080}
                  height={1920}
                  className="block h-full w-full"
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => patch({ showSafeZones: !showSafeZones })}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    showSafeZones
                      ? 'border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600]'
                      : 'border-[#2d3446] bg-[#161a24] text-slate-300 hover:text-white'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {showSafeZones ? 'Ukryj strefy TT/IG' : 'Strefy bezpieczne TT/IG'}
                </button>
                <button
                  type="button"
                  onClick={() => patch({ vLayout: getDefaultVerticalThumbLayout(config) })}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2d3446] bg-[#161a24] px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white transition cursor-pointer"
                  title="Automatycznie wyśrodkuj postacie i napis w pionie"
                >
                  <RotateCcw className="h-3 w-3" />
                  Auto-kadr
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl lg:rounded-2xl border-2 border-[#2a3040] bg-black shadow-2xl">
              <canvas
                ref={canvasRef}
                width={1280}
                height={720}
                className="block w-full h-auto aspect-video"
              />
            </div>
          )}

          {/* Desktop tiny feed legibility check */}
          <div className="hidden lg:grid lg:grid-cols-12 gap-3 rounded-xl border border-[#252a38] bg-[#14171e] p-3.5 items-center">
            <div className="col-span-5">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {isVertical ? 'Podgląd na siatce (TT / IG / Shorts)' : 'Podgląd na YouTube (mała karta)'}
              </div>
              {isVertical ? (
                <div className="flex items-center gap-3">
                  <div className="relative w-[78px] overflow-hidden rounded-md border border-white/15 bg-black aspect-[9/16]">
                    <canvas ref={miniCanvasRef} width={180} height={320} className="block h-full w-full object-cover" />
                    <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1 text-[8px] font-bold text-white">
                      ▷ 12K
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 space-y-1">
                    <p className="font-bold text-white">1080×1920 PNG</p>
                    <p className="text-slate-400 text-[10.5px]">
                      Pasuje pod okładkę TikTok, YT Shorts i Instagram Reels (linie pomocnicze nie zapisują się w pliku).
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 rounded-lg bg-[#0f0f0f] p-2 border border-white/10">
                  <div className="relative w-[132px] shrink-0 overflow-hidden rounded-md bg-black aspect-video">
                    <canvas ref={miniCanvasRef} width={320} height={180} className="block w-full h-full object-cover" />
                    <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1 py-0.5 text-[9px] font-bold text-white leading-none">
                      3:20
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[10.5px] font-bold leading-snug text-white">
                      {[config.titleLine1, config.titleLine2, config.titleLine3].filter(Boolean).join(' ') || 'Mój odcinek'} | ODLOTek
                    </div>
                    <div className="mt-0.5 text-[9px] text-slate-400">ODLOTek</div>
                  </div>
                </div>
              )}
            </div>
            <div className="col-span-7">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[#ffe600]">
                {isVertical ? 'Szybka wskazówka do pionu' : 'Czytelność na małym ekranie'}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {isVertical
                  ? 'Włącz „Strefy bezpieczne TT/IG”, żeby napis i twarz mieściły się w żółtej ramce 4:5 — wtedy okładka nie zostanie ucięta na profilu Instagrama ani zasłonięta opisem na TikToku.'
                  : 'Jeśli napis i mina są czytelne na małej karcie po lewej, miniatura jest gotowa. Prawy dolny róg na YT zasłania czas filmu.'}
              </p>
            </div>
          </div>
        </div>

        {/* Controls: clean 3-tab switcher on mobile (<lg), full scrollable sidebar on desktop (lg+) */}
        <div className="space-y-3 lg:col-span-5">
          {/* Mobile section tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#2a3040] bg-[#14171e] p-1 lg:hidden">
            {(
              [
                { id: 'text', label: 'Tekst i tło', icon: Type },
                { id: 'chars', label: 'Postacie', icon: Users },
                { id: 'extras', label: 'Dodatki', icon: Sticker },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = mobileSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMobileSection(id)}
                  className={`flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-extrabold transition cursor-pointer ${
                    active
                      ? 'bg-[#ffe600] text-[#0e1014]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          <div className="space-y-3.5 rounded-2xl border border-[#2a3040] bg-[#14171e] p-3.5 lg:p-4 lg:max-h-[700px] lg:overflow-y-auto">
            {/* TEXT + BACKGROUND */}
            <div className={`space-y-3.5 ${mobileSection === 'text' ? 'block' : 'hidden lg:block'}`}>
              <div className="space-y-2.5 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#ffe600]">
                  Napis na miniaturze
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={config.titleLine1}
                    onChange={(e) => patch({ titleLine1: e.target.value })}
                    placeholder="Linia 1"
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-3 py-2 text-xs font-bold text-white"
                  />
                  <input
                    value={config.titleLine2}
                    onChange={(e) => patch({ titleLine2: e.target.value })}
                    placeholder="Linia 2"
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-3 py-2 text-xs font-bold text-white"
                  />
                  <input
                    value={config.titleLine3}
                    onChange={(e) => patch({ titleLine3: e.target.value })}
                    placeholder="Linia 3 (opcjonalnie)"
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-3 py-2 text-xs font-bold text-white"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={config.badgeText ?? ''}
                    onChange={(e) => patch({ badgeText: e.target.value })}
                    placeholder="Czerwony pasek nad tytułem (np. WSTYD ROKU!)"
                    className="flex-1 rounded-lg border border-[#2d3446] bg-[#101319] px-3 py-1.5 text-[11px] font-bold text-[#ffdf70] placeholder:text-slate-500"
                  />
                  {config.badgeText && (
                    <button
                      type="button"
                      onClick={() => patch({ badgeText: '' })}
                      className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1.5 text-[10.5px] font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      Usuń
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Wielkość: {activeLayout.titleSize}</span>
                    <input
                      type="range"
                      min={64}
                      max={165}
                      value={activeLayout.titleSize}
                      onChange={(e) => patchLayout({ titleSize: Number(e.target.value) })}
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
                      value={activeLayout.titleAlign}
                      onChange={(e) =>
                        patchLayout({ titleAlign: e.target.value as 'left' | 'center' | 'right' })
                      }
                      className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                    >
                      <option value="left">Lewo</option>
                      <option value="center">Środek</option>
                      <option value="right">Prawo</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-300">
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
                  <label
                    className="ml-auto flex items-center gap-1.5 cursor-pointer"
                    title="Poświata za postacią, obrys 3D napisu, raster komiksowy i winieta"
                  >
                    <input
                      type="checkbox"
                      checked={config.ctrGlow !== false}
                      onChange={(e) => patch({ ctrGlow: e.target.checked })}
                      className="accent-[#00d8ff]"
                    />
                    Glow 3D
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
              <div className="space-y-2.5 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#00d8ff]">
                  Tło
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      ['burst', 'Burst'],
                      ['rays', 'Prom.'],
                      ['split', 'Podział'],
                      ['solid', 'Płaskie'],
                      ['dark', 'Ciemne'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => patch({ bgType: id })}
                      className={`rounded-lg py-2 text-[10.5px] font-bold cursor-pointer ${
                        config.bgType === id
                          ? 'bg-[#00d8ff] text-[#0e1014]'
                          : 'bg-[#101319] text-slate-300 hover:bg-[#232838]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {[
                    '#6d28d9',
                    '#0b2bff',
                    '#ffe600',
                    '#ff66a8',
                    '#00d8ff',
                    '#8b3dff',
                    '#ff3d1f',
                    '#10b95a',
                    '#2b3a55',
                    '#12151c',
                  ].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => patch({ bgColor: col })}
                      style={{ backgroundColor: col }}
                      className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                        config.bgColor === col ? 'border-white scale-110' : 'border-black/40'
                      }`}
                      aria-label={`Kolor tła ${col}`}
                    />
                  ))}
                  {(config.bgType === 'burst' || config.bgType === 'rays' || config.bgType === 'split') && (
                    <label className="ml-auto flex items-center gap-1 text-[10.5px] text-slate-400">
                      2. kolor
                      <input
                        type="color"
                        value={config.bgColor2}
                        onChange={(e) => patch({ bgColor2: e.target.value })}
                        title="Drugi kolor tła"
                        className="h-7 w-8 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>

            {/* CHARACTERS */}
            <div className={`space-y-3.5 ${mobileSection === 'chars' ? 'block' : 'hidden lg:block'}`}>
              <div className="space-y-2.5 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                    Główna postać ({aspect})
                  </span>
                  {isVertical && (
                    <button
                      type="button"
                      onClick={() => patch({ vLayout: getDefaultVerticalThumbLayout(config) })}
                      className="text-[10.5px] font-bold text-[#00d8ff] hover:underline cursor-pointer"
                    >
                      Auto-wykadruj
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={config.mainCharId}
                    onChange={(e) => patch({ mainCharId: e.target.value })}
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={config.mainEmotion}
                    onChange={(e) => patch({ mainEmotion: e.target.value as Emotion })}
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
                  >
                    {EMOTIONS.map((em) => (
                      <option key={em.id} value={em.id}>
                        {em.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={config.mainArmPose}
                    onChange={(e) => patch({ mainArmPose: e.target.value as ArmPose })}
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
                  >
                    {ARM_POSES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                  <div>
                    <span>Lewo / prawo</span>
                    <input
                      type="range"
                      min={0.08}
                      max={0.95}
                      step={0.01}
                      value={activeLayout.mainX}
                      onChange={(e) => patchLayout({ mainX: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <span>Góra / dół</span>
                    <input
                      type="range"
                      min={0.45}
                      max={1.3}
                      step={0.01}
                      value={activeLayout.mainY}
                      onChange={(e) => patchLayout({ mainY: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <span>Skala: {activeLayout.mainScale.toFixed(2)}×</span>
                    <input
                      type="range"
                      min={0.6}
                      max={2.4}
                      step={0.05}
                      value={activeLayout.mainScale}
                      onChange={(e) => patchLayout({ mainScale: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.mainFlipX}
                    onChange={(e) => patch({ mainFlipX: e.target.checked })}
                    className="accent-[#ffe600]"
                  />
                  Odbicie lustrzane (patrzy w lewo)
                </label>
              </div>

              <div className="space-y-2.5 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Druga postać (opcjonalnie)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={hasSecond ? config.secondCharId : ''}
                    onChange={(e) => patch({ secondCharId: e.target.value })}
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="">Brak</option>
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {hasSecond && (
                    <select
                      value={config.secondEmotion}
                      onChange={(e) => patch({ secondEmotion: e.target.value as Emotion })}
                      className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
                    >
                      {EMOTIONS.map((em) => (
                        <option key={em.id} value={em.id}>
                          {em.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {hasSecond && (
                  <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                    <div>
                      <span>X</span>
                      <input
                        type="range"
                        min={0.08}
                        max={0.92}
                        step={0.01}
                        value={activeLayout.secondX}
                        onChange={(e) => patchLayout({ secondX: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <span>Y</span>
                      <input
                        type="range"
                        min={0.45}
                        max={1.15}
                        step={0.01}
                        value={activeLayout.secondY}
                        onChange={(e) => patchLayout({ secondY: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <span>Skala</span>
                      <input
                        type="range"
                        min={0.4}
                        max={1.6}
                        step={0.04}
                        value={activeLayout.secondScale}
                        onChange={(e) => patchLayout({ secondScale: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* PROP & STICKER */}
            <div className={`space-y-3.5 ${mobileSection === 'extras' ? 'block' : 'hidden lg:block'}`}>
              <div className="space-y-2.5 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#ff7a00]">
                    Rekwizyt i naklejka
                  </span>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex items-center gap-1 rounded-lg bg-[#232838] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#31384e] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#ffe600]" /> Wgraj fotkę
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadProp}
                    className="hidden"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={config.propId}
                    onChange={(e) => patch({ propId: e.target.value as BuiltinPropId | 'custom' })}
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
                  >
                    {BUILTIN_PROPS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                    {config.customPropImageId && <option value="custom">Własny obrazek (wgrany)</option>}
                  </select>
                  <select
                    value={config.sticker}
                    onChange={(e) => patch({ sticker: e.target.value as ThumbnailConfig['sticker'] })}
                    className="rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="none">Naklejka: brak</option>
                    <option value="circle-arrow">🎯 Kółko + strzałka</option>
                    <option value="arrow">➡️ Czerwona strzałka</option>
                    <option value="szok">💥 SZOK!</option>
                    <option value="excl">💥 ?!</option>
                    <option value="question">💥 ???</option>
                    <option value="100">💥 100% REAL</option>
                  </select>
                </div>
                {config.propId !== 'none' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-slate-400">
                    <div>
                      <span>X</span>
                      <input
                        type="range"
                        min={0.08}
                        max={0.92}
                        step={0.01}
                        value={activeLayout.propX}
                        onChange={(e) => patchLayout({ propX: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <span>Y</span>
                      <input
                        type="range"
                        min={0.12}
                        max={0.92}
                        step={0.01}
                        value={activeLayout.propY}
                        onChange={(e) => patchLayout({ propY: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <span>Skala</span>
                      <input
                        type="range"
                        min={0.4}
                        max={2.0}
                        step={0.05}
                        value={activeLayout.propScale}
                        onChange={(e) => patchLayout({ propScale: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <span>Obrót</span>
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        value={config.propRotation}
                        onChange={(e) => patch({ propRotation: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
