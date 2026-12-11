import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  describeMode,
  formatBuildStamp,
  formatZoom,
  getDesktopBridge,
  needsAttention,
  type DesktopStatus,
} from '../lib/desktopBridge';

/**
 * Przycisk „Aktualizacje” — tylko w aplikacji desktopowej.
 *
 * W przeglądarce nie ma `window.odlotekDesktop`, więc komponent nic nie
 * renderuje i nie zostawia po sobie pustego miejsca w nagłówku.
 *
 * Po co to jest: samoaktualizacja studia działa w tle (start, co 15 minut,
 * powrót do okna), ale bez widocznego przycisku nie da się jej ani sprawdzić
 * „na już”, ani zobaczyć, że nowy instalator czeka. Tu jest jedno miejsce:
 * stan aktualizacji, ręczne sprawdzenie, przeładowanie studia i zoom.
 */
export const DesktopUpdateMenu: React.FC = () => {
  const [status, setStatus] = useState<DesktopStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'check' | 'reload' | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    let alive = true;
    bridge
      .status()
      .then((next) => {
        if (alive) setStatus(next);
      })
      .catch(() => {});
    const unsubscribe = bridge.onStatus((next) => {
      if (alive) setStatus(next);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const bridge = getDesktopBridge();
  if (!bridge) return null;

  const tone = status?.tone ?? 'idle';
  const attention = needsAttention(status);

  const pill = (() => {
    if (busy === 'check' || tone === 'checking') {
      return {
        cls: 'border-[#00d8ff]/45 bg-[#00d8ff]/12 text-[#7de7ff]',
        icon: <Loader2 className="h-3 w-3 animate-spin" />,
        text: 'Sprawdzam…',
      };
    }
    if (tone === 'update') {
      return {
        cls: 'border-[#ffe600]/70 bg-[#ffe600]/18 text-[#ffe600]',
        icon: <Download className="h-3 w-3" />,
        text: status?.latestVersion ? `Nowa ${status.latestVersion}` : 'Nowa wersja',
      };
    }
    if (tone === 'error') {
      return {
        cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
        icon: <AlertTriangle className="h-3 w-3" />,
        text: 'Bez sieci',
      };
    }
    if (tone === 'ok') {
      return {
        cls: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
        icon: <CheckCircle2 className="h-3 w-3" />,
        text: 'Aktualne',
      };
    }
    return {
      cls: 'border-[#2a3040] bg-[#181c26] text-slate-300',
      icon: <RefreshCw className="h-3 w-3" />,
      text: 'Aktualizacje',
    };
  })();

  const run = async (kind: 'check' | 'reload') => {
    setBusy(kind);
    try {
      const next = kind === 'check' ? await bridge.check() : await bridge.reloadStudio();
      if (next) setStatus(next);
    } catch {
      /* mostek padł (np. zamknięcie okna) — nie wywalamy studia */
    } finally {
      setBusy(null);
    }
  };

  const zoom = async (action: 'in' | 'out' | 'reset') => {
    try {
      const next = await bridge.zoom(action);
      if (next) setStatus(next);
    } catch {
      /* bez zmian */
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Aktualizacje aplikacji i studia (samoaktualizacja działa też bez tego)"
        className={`relative inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] lg:text-[11px] font-bold transition hover:brightness-110 cursor-pointer ${pill.cls}`}
      >
        {pill.icon}
        <span className="hidden sm:inline">{pill.text}</span>
        {attention && (
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#ffe600] shadow-[0_0_0_2px_#0d0f13]" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-[318px] sm:w-[352px] rounded-2xl border border-[#2c3448] bg-[#141822] p-4 shadow-2xl shadow-black/70 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#ffe600]" />
                Aplikacja ODLOTek Studio
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Wersja: <strong className="text-slate-200">{status?.appVersion ?? '—'}</strong> •{' '}
                {describeMode(status?.mode ?? 'splash')}
              </p>
              <p className="text-[10.5px] text-slate-400">
                Studio z builda: <strong className="text-slate-300">{formatBuildStamp(status?.studioStamp ?? 0)}</strong>
              </p>
            </div>
          </div>

          <div
            className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
              status?.tone === 'update'
                ? 'border-[#ffe600]/50 bg-[#ffe600]/12 text-[#fff3a3]'
                : status?.tone === 'error'
                  ? 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                  : 'border-[#2c3448] bg-[#10131a] text-slate-300'
            }`}
          >
            <p className="font-bold">{status?.label ?? 'Sprawdzam stan…'}</p>
            {status?.detail && <p className="mt-0.5 text-[10.5px] opacity-90">{status.detail}</p>}
          </div>

          {status?.tone === 'update' && status.downloadUrl && (
            <button
              type="button"
              onClick={() => void bridge.openInstaller(status.downloadUrl as string)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#ffe600] bg-[#ffe600] px-3 py-2 text-[11.5px] font-black text-[#16181d] hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Pobierz instalator {status.latestVersion}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void run('check')}
              disabled={busy === 'check'}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2a3040] bg-[#181c26] px-2 py-2 text-[11px] font-bold text-slate-200 hover:bg-[#1e2330] disabled:opacity-60 transition cursor-pointer"
            >
              {busy === 'check' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Sprawdź teraz
            </button>
            <button
              type="button"
              onClick={() => void run('reload')}
              disabled={busy === 'reload'}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2a3040] bg-[#181c26] px-2 py-2 text-[11px] font-bold text-slate-200 hover:bg-[#1e2330] disabled:opacity-60 transition cursor-pointer"
              title="Wczytaj najnowszy build studia z produkcji (F5)"
            >
              {busy === 'reload' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Maximize2 className="h-3.5 w-3.5" />}
              Odśwież studio
            </button>
          </div>

          <div className="rounded-xl border border-[#2c3448] bg-[#10131a] px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400">Rozmiar interfejsu</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void zoom('out')}
                  aria-label="Mniejszy interfejs"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#2a3040] text-slate-300 hover:bg-[#1e2330] active:scale-95 transition cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-11 text-center text-[11px] font-black text-slate-200">
                  {formatZoom(status?.zoom ?? 1)}
                </span>
                <button
                  type="button"
                  onClick={() => void zoom('in')}
                  aria-label="Większy interfejs"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#2a3040] text-slate-300 hover:bg-[#1e2330] active:scale-95 transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void zoom('reset')}
                  aria-label="Domyślny rozmiar interfejsu"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#2a3040] text-slate-400 hover:bg-[#1e2330] hover:text-white active:scale-95 transition cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">Skróty: Ctrl + / Ctrl − / Ctrl 0. Rozmiar pamiętany po restarcie.</p>
          </div>

          <p className="text-[10px] leading-relaxed text-slate-500">
            Studio w środku aktualizuje się samo: przy starcie, co 15 minut i po powrocie do okna. Nowy instalator
            potrzebny jest tylko wtedy, gdy zmienia się sama aplikacja — nadpisuje starą wersję w miejscu, dane i
            logowanie zostają.
          </p>
        </div>
      )}
    </div>
  );
};
