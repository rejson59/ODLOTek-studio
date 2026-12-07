import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  Gauge,
  Leaf,
  Loader2,
  Rocket,
  Sparkles,
  X,
} from 'lucide-react';
import type { CharacterConfig, Episode } from '../types/studio';
import { INTRO_DURATION_SEC, OUTRO_DURATION_SEC } from '../lib/drawScene';
import { exportEpisodeVideo, type ExportResult, type ExportThermalMode } from '../lib/videoExporter';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  episode: Episode;
  characters: CharacterConfig[];
}

const THERMAL_STORAGE_KEY = 'odlotek_v1_export_thermal';
const ON_TWOS_STORAGE_KEY = 'odlotek_v1_export_ontwos';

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

function fmtElapsed(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m} min ${rem < 10 ? '0' : ''}${rem} s`;
}

export const ExportModal: React.FC<ExportModalProps> = ({ open, onClose, episode, characters }) => {
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [thermalMode, setThermalMode] = useState<ExportThermalMode>(loadSavedThermal);
  const [onTwos, setOnTwos] = useState<boolean>(loadSavedOnTwos);
  const [preferMp4, setPreferMp4] = useState(true);
  const [includeDemoAudio, setIncludeDemoAudio] = useState(true);

  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [hwAccel, setHwAccel] = useState<boolean | undefined>(undefined);
  const [latencyMode, setLatencyMode] = useState<LatencyMode | undefined>(undefined);
  const [fpsRate, setFpsRate] = useState<number | undefined>(undefined);
  const [realtimeFactor, setRealtimeFactor] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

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

  if (!open) return null;

  const recordedCount = episode.scenes.filter((s) => Boolean(s.audioId)).length;
  const totalEstSec =
    episode.scenes.reduce((a, s) => a + (s.audioDurationSec || s.durationSec) + s.pauseAfterSec, 0) +
    (episode.includeIntro ? INTRO_DURATION_SEC : 0) +
    (episode.includeOutro ? OUTRO_DURATION_SEC : 0);
  const estFrames = Math.ceil(totalEstSec * fps);

  const dimsLabel =
    episode.aspectRatio === '9:16'
      ? resolution === '1080p'
        ? '1080 × 1920 (Shorts Full HD)'
        : '720 × 1280 (Shorts HD)'
      : resolution === '1080p'
      ? '1920 × 1080 (YouTube Full HD)'
      : '1280 × 720 (YouTube HD)';

  const handleStart = async () => {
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
        resolution,
        fps,
        onTwos,
        thermalMode,
        preferMp4,
        includeDemoAudio,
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
      setHwAccel(res.hwAccelerated);
      setLatencyMode(res.latencyMode);
      setPreviewUrl(URL.createObjectURL(res.blob));
    } catch (err: any) {
      if (err?.message !== 'Anulowano eksport') {
        setError(err?.message || 'Nie udało się wyrenderować wideo.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCancel = () => {
    if (exporting) {
      abortRef.current?.abort();
      setExporting(false);
      setStage('Anulowano.');
    } else {
      onClose();
    }
  };

  const handleDownload = () => {
    if (!result || !previewUrl) return;
    const safeName =
      episode.title
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'odlotek-odcinek';
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `ODLOTek-${safeName}-${episode.aspectRatio.replace(':', 'x')}.${result.ext}`;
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

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-2xl sm:rounded-2xl border border-[#2d3446] bg-[#14171e] shadow-2xl overflow-hidden pb-safe">
        <div className="flex shrink-0 items-center justify-between border-b border-[#252a38] px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ffe600] text-[#0e1014]">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Eksportuj gotowe wideo</h2>
              <p className="text-xs text-slate-400">
                {episode.title} • {episode.aspectRatio} • ok. {fmtElapsed(totalEstSec)} ({estFrames.toLocaleString('pl-PL')} kl.)
              </p>
            </div>
          </div>
          <button
            onClick={handleCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#232836] hover:text-white transition"
            title="Zamknij"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3.5 p-4 sm:p-5">
          {recordedCount < episode.scenes.length && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                Nagrano mikrofonem <strong>{recordedCount} z {episode.scenes.length}</strong> scen.
                Dla pozostałych możesz wyeksportować zabawne testowe dźwięki mowy (do sprawdzenia tempa) albo ciszę.
              </div>
            </div>
          )}

          {!result && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    Rysuje co 2. klatkę ({Math.round(fps / 2)} rys./s w pliku {fps} FPS, ostre cięcia scen) — klasyczny styl animacji YT/anime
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

              {recordedCount < episode.scenes.length && (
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
                  Wyrenderowano <strong>.{result.ext.toUpperCase()}</strong> w <strong>{fmtElapsed(result.elapsedSec)}</strong> ({(result.blob.size / (1024 * 1024)).toFixed(2)} MB • {result.durationSec.toFixed(1)}s
                  {result.hwAccelerated !== undefined ? ` • ${engineBadge(result.hwAccelerated, result.latencyMode)}` : ''}) — gotowe na YouTube!
                </span>
              </div>
              <video
                src={previewUrl}
                controls
                className="max-h-72 w-full rounded-xl border border-[#2a3040] bg-black object-contain"
              />
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#252a38] bg-[#11141b] px-4 sm:px-5 py-3">
          <button
            onClick={handleCancel}
            className="rounded-xl border border-[#2d3446] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#1f2430] transition cursor-pointer"
          >
            {exporting ? 'Anuluj render' : 'Zamknij'}
          </button>
          {result ? (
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
              onClick={handleStart}
              className="flex items-center gap-2 rounded-xl bg-[#ffe600] px-5 py-2 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 transition cursor-pointer"
            >
              <Film className="h-4 w-4" />
              {exporting ? 'Renderowanie...' : 'Start renderu'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
