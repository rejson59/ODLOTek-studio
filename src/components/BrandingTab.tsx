import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Eye } from 'lucide-react';
import { EMOTIONS } from '../data/presets';
import { preloadStaticImage } from '../lib/audioStore';
import { renderAvatar, renderWatermark, renderYouTubeBanner } from '../lib/drawScene';
import type { BrandingConfig, CharacterConfig, Emotion } from '../types/studio';

interface BrandingTabProps {
  config: BrandingConfig;
  onChange: (next: BrandingConfig) => void;
  characters: CharacterConfig[];
}

const CHANNEL_DESCRIPTION = `Siemanko! To jest ODLOTek ✈️
Krótkie, proste animowane pasty, codzienne absurdy i historie, które wydarzyły się (prawie) naprawdę. Zero budżetu na Disneya, 100% głupawki i suchego humoru.

🔔 Subskrybuj i wpadaj po nowe odcinki i Shortsy!
📩 Masz swoją odlotową historię? Napisz w komentarzu — najlepsze animujemy!`;

const CHANNEL_TAGS =
  'odlotek, animowane historie, animowana pasta, pasty, copypasta, śmieszne animacje, kreskówki, polski youtube, załoga, krótkie animacje, shortsy, humor, absurd, śmieszne historie, paint animacja';

export const BrandingTab: React.FC<BrandingTabProps> = ({ config, onChange, characters }) => {
  const bannerRef = useRef<HTMLCanvasElement | null>(null);
  const avatarRef = useRef<HTMLCanvasElement | null>(null);
  const wmRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [logoReady, setLogoReady] = useState(false);

  const patch = (p: Partial<BrandingConfig>) => onChange({ ...config, ...p });
  const char = characters.find((c) => c.id === config.avatarCharId) ?? characters[0];

  useEffect(() => {
    preloadStaticImage('logo', '/branding/odlotek-logo.png').then(() => setLogoReady(true));
  }, []);

  useEffect(() => {
    if (bannerRef.current) {
      const ctx = bannerRef.current.getContext('2d');
      if (ctx) renderYouTubeBanner(ctx, config, char, config.bannerShowSafeZones);
    }
    if (avatarRef.current) {
      const ctx = avatarRef.current.getContext('2d');
      if (ctx) renderAvatar(ctx, config, char);
    }
    if (wmRef.current) {
      const ctx = wmRef.current.getContext('2d');
      if (ctx) renderWatermark(ctx, char);
    }
  }, [config, char, logoReady]);

  const downloadBanner = () => {
    const out = document.createElement('canvas');
    out.width = 2560;
    out.height = 1440;
    const ctx = out.getContext('2d')!;
    renderYouTubeBanner(ctx, config, char, false); // clean export without guide lines!
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = 'ODLOTek-banner-youtube-2560x1440.png';
    a.click();
  };

  const downloadAvatar = () => {
    const out = document.createElement('canvas');
    out.width = 800;
    out.height = 800;
    const ctx = out.getContext('2d')!;
    renderAvatar(ctx, config, char);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = 'ODLOTek-avatar-youtube-800x800.png';
    a.click();
  };

  const downloadWatermark = () => {
    const out = document.createElement('canvas');
    out.width = 150;
    out.height = 150;
    const ctx = out.getContext('2d')!;
    renderWatermark(ctx, char);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = 'ODLOTek-watermark-150x150.png';
    a.click();
  };

  const copyText = (key: string, txt: string) => {
    navigator.clipboard.writeText(txt).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 lg:space-y-6 p-3 lg:p-6">
      {/* Banner 2560×1440 using the user's chosen odlotek-logo.png */}
      <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-3.5 lg:p-5 space-y-3.5 lg:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              Baner YouTube (2560×1440) — Twoje logo ODLOTek
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400">
              Żółta ramka = strefa widoczna na telefonie. Przy pobieraniu PNG linie pomocnicze znikają.
            </p>
          </div>
          <div className="flex w-full sm:w-auto flex-wrap gap-2">
            <a
              href="/branding/odlotek-logo.png"
              download="ODLOTek-logo-bez-tla.png"
              className="flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-[#2d3446] bg-[#1b1f29] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#252b3b]"
            >
              <Download className="h-3.5 w-3.5" /> Samo logo (PNG bez tła)
            </a>
            <button
              onClick={downloadBanner}
              className="flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-4 py-2 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] active:scale-[0.98] cursor-pointer"
            >
              <Download className="h-4 w-4" /> Pobierz Baner
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#2a3040] bg-black">
          <canvas ref={bannerRef} width={1280} height={720} className="block w-full h-auto" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] text-slate-400">Podpis pod logo</label>
            <input
              value={config.bannerSubtitle}
              onChange={(e) => patch({ bannerSubtitle: e.target.value })}
              className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Postać na banerze</label>
            <select
              value={config.bannerShowChar ? config.bannerCharSide : 'off'}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'off') patch({ bannerShowChar: false });
                else patch({ bannerShowChar: true, bannerCharSide: v as 'left' | 'right' | 'both' });
              }}
              className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
            >
              <option value="right">ODLOTek po prawej</option>
              <option value="left">ODLOTek po lewej</option>
              <option value="both">Po obu stronach</option>
              <option value="off">Ukryj (samo logo)</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => patch({ bannerShowSafeZones: !config.bannerShowSafeZones })}
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                config.bannerShowSafeZones
                  ? 'border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600]'
                  : 'border-[#2d3446] bg-[#1b1f29] text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {config.bannerShowSafeZones ? 'Ukryj linie bezpieczne' : 'Pokaż linie bezpieczne'}
            </button>
          </div>
        </div>
      </div>

      {/* Avatar 800×800 + Watermark 150×150 */}
      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-3.5 lg:p-5 space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-white">Avatar kanału YouTube (800×800)</h3>
              <p className="text-[11px] sm:text-xs text-slate-400">
                Tryb „Kolorowy kontur” daje super-czysty, ikoniczny klimat dokładnie jak avatar BEczKI!
              </p>
            </div>
            <button
              onClick={downloadAvatar}
              className="flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[#00d8ff] px-4 py-2 text-xs font-extrabold text-[#0e1014] hover:bg-[#3de2ff] active:scale-[0.98] cursor-pointer"
            >
              <Download className="h-4 w-4" /> Pobierz Avatar PNG
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 lg:gap-6">
            <div className="space-y-1.5 text-center shrink-0">
              <div className="overflow-hidden rounded-full border-4 border-[#2d3446] shadow-xl mx-auto">
                <canvas ref={avatarRef} width={320} height={320} className="block h-36 w-36 sm:h-44 sm:w-44" />
              </div>
              <span className="text-[11px] text-slate-400">Podgląd w kółku YT</span>
            </div>

            <div className="w-full sm:flex-1 sm:min-w-[230px] space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['closeup', 'Zbliżenie'],
                  ['colored-outline', 'Kolorowy kontur'],
                  ['full', 'Cała postać'],
                ] as const).map(([id, lbl]) => (
                  <button
                    key={id}
                    onClick={() => patch({ avatarMode: id })}
                    className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer ${
                      config.avatarMode === id
                        ? 'bg-[#ffe600] text-[#0e1014]'
                        : 'bg-[#1b1f29] text-slate-300 hover:bg-[#252b3b]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={config.avatarCharId}
                  onChange={(e) => patch({ avatarCharId: e.target.value })}
                  className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={config.avatarEmotion}
                  onChange={(e) => patch({ avatarEmotion: e.target.value as Emotion })}
                  className="rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  {EMOTIONS.map((em) => (
                    <option key={em.id} value={em.id}>{em.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span>Tło:</span>
                {['#00d8ff', '#ffe600', '#24b39b', '#0b2bff', '#ff3d1f', '#12151c', '#8b3dff'].map((col) => (
                  <button
                    key={col}
                    onClick={() => patch({ avatarBgColor: col })}
                    style={{ backgroundColor: col }}
                    className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                      config.avatarBgColor === col ? 'border-white scale-110' : 'border-black/40'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={config.avatarBgColor}
                  onChange={(e) => patch({ avatarBgColor: e.target.value })}
                  className="h-6 w-7 cursor-pointer rounded bg-transparent"
                />
              </div>
              {config.avatarMode === 'colored-outline' && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span>Kolor konturu:</span>
                  {['#ff3d1f', '#ff7ec4', '#ffe600', '#0e1014', '#00d8ff', '#8b3dff'].map((col) => (
                    <button
                      key={col}
                      onClick={() => patch({ avatarOutlineColor: col })}
                      style={{ backgroundColor: col }}
                      className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                        config.avatarOutlineColor === col ? 'border-white scale-110' : 'border-black/40'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Watermark + Ready-to-copy YouTube SEO */}
        <div className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#2a3040] bg-[#14171e] p-4">
            <div className="flex items-center gap-3">
              <canvas ref={wmRef} width={150} height={150} className="h-16 w-16 rounded-xl" />
              <div>
                <h3 className="text-sm font-bold text-white">Znak wodny wideo (150×150)</h3>
                <p className="text-[11px] text-slate-400">
                  Wgraj w YouTube Studio → Dostosowywanie → Znak wodny (prawy dolny róg).
                </p>
              </div>
            </div>
            <button
              onClick={downloadWatermark}
              className="shrink-0 rounded-xl border border-[#2d3446] bg-[#1b1f29] px-3 py-2 text-xs font-bold text-white hover:border-[#ffe600] cursor-pointer"
            >
              PNG
            </button>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#2a3040] bg-[#14171e] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Gotowy opis kanału na YouTube</span>
              <button
                onClick={() => copyText('desc', CHANNEL_DESCRIPTION)}
                className="flex items-center gap-1 rounded-lg bg-[#1b1f29] px-2.5 py-1 text-[11px] font-semibold text-[#ffe600] hover:bg-[#252b3b] cursor-pointer"
              >
                {copiedKey === 'desc' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'desc' ? 'Skopiowano!' : 'Kopiuj'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap rounded-xl bg-[#101319] p-3 font-sans text-[11px] leading-relaxed text-slate-300">
              {CHANNEL_DESCRIPTION}
            </pre>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-bold text-white">Tagi kanału (SEO)</span>
              <button
                onClick={() => copyText('tags', CHANNEL_TAGS)}
                className="flex items-center gap-1 rounded-lg bg-[#1b1f29] px-2.5 py-1 text-[11px] font-semibold text-[#00d8ff] hover:bg-[#252b3b] cursor-pointer"
              >
                {copiedKey === 'tags' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'tags' ? 'Skopiowano!' : 'Kopiuj tagi'}
              </button>
            </div>
            <p className="rounded-xl bg-[#101319] p-2.5 font-mono text-[10px] leading-relaxed text-slate-400">
              {CHANNEL_TAGS}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
