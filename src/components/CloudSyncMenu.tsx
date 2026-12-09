import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  History,
  Loader2,
  RotateCcw,
  CheckCircle2,
  Rocket,
} from 'lucide-react';
import type { WorkspaceSnapshotMeta } from '../lib/cloudSync';
import { useConfirm } from './ConfirmDialog';

export type CloudSyncState =
  | 'idle'
  | 'loading'
  | 'saving'
  | 'syncing-audio'
  | 'saved'
  | 'conflict'
  | 'error'
  | 'offline';

interface CloudSyncMenuProps {
  state: CloudSyncState;
  revision: number | null;
  lastSavedAt: string | null;
  audioProgress: string | null;
  cloudAudioCount: number;
  totalAudioCount: number;
  errorMsg: string | null;
  localDev?: boolean;
  onForceSave: (label?: string, createSnapshot?: boolean) => Promise<void>;
  onPullFromCloud: () => Promise<void>;
  onLoadSnapshots: () => Promise<WorkspaceSnapshotMeta[]>;
  onRestoreSnapshot: (id: string, rev: number) => Promise<void>;
}

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const CloudSyncMenu: React.FC<CloudSyncMenuProps> = ({
  state,
  revision,
  lastSavedAt,
  audioProgress,
  cloudAudioCount,
  totalAudioCount,
  errorMsg,
  localDev,
  onForceSave,
  onPullFromCloud,
  onLoadSnapshots,
  onRestoreSnapshot,
}) => {
  const [open, setOpen] = useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [noteLabel, setNoteLabel] = useState('');
  const [snapshots, setSnapshots] = useState<WorkspaceSnapshotMeta[]>([]);
  const [loadingSnaps, setLoadingSnaps] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Stan przycisku „Publikuj na stronie" (deploy na produkcję Vercel). */
  const [deployState, setDeployState] = useState<'idle' | 'working' | 'ok' | 'error'>('idle');
  const [deployMsg, setDeployMsg] = useState<string | null>(null);

  const handleDeploy = async () => {
    setDeployState('working');
    setDeployMsg(null);
    try {
      const res = await fetch('/api/admin/deploy', { method: 'POST', credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setDeployState('error');
        setDeployMsg(
          data?.error ||
            (res.status === 501
              ? 'Publikacja nie jest skonfigurowana (brak VERCEL_DEPLOY_HOOK w zmiennych środowiskowych).'
              : `Nie udało się opublikować (HTTP ${res.status}).`)
        );
        return;
      }
      setDeployState('ok');
      setDeployMsg('Publikowanie uruchomione — zmiany będą na stronie w ~2 minuty.');
    } catch {
      setDeployState('error');
      setDeployMsg('Brak połączenia z serwerem.');
    }
  };
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const handleToggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoadingSnaps(true);
      try {
        setSnapshots(await onLoadSnapshots());
      } finally {
        setLoadingSnaps(false);
      }
    }
  };

  const pill = (() => {
    switch (state) {
      case 'loading':
      case 'saving':
        return {
          cls: 'border-amber-400/40 bg-amber-500/12 text-amber-200',
          icon: <Loader2 className="h-3 w-3 animate-spin" />,
          text: state === 'loading' ? 'Łączę...' : 'Zapisuję...',
        };
      case 'syncing-audio':
        return {
          cls: 'border-[#00d8ff]/45 bg-[#00d8ff]/12 text-[#7de7ff]',
          icon: <Loader2 className="h-3 w-3 animate-spin" />,
          text: audioProgress || 'Audio...',
        };
      case 'conflict':
        return {
          cls: 'border-[#ff3d1f]/60 bg-[#ff3d1f]/20 text-[#ffb4a8]',
          icon: <AlertTriangle className="h-3 w-3" />,
          text: 'Nowsza wersja!',
        };
      case 'error':
      case 'offline':
        return {
          cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
          icon: <CloudOff className="h-3 w-3" />,
          text: 'Tylko lokalnie',
        };
      default:
        return {
          cls: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
          icon: <Cloud className="h-3 w-3" />,
          text: revision ? `Chmura v${revision}` : 'Chmura',
        };
    }
  })();

  return (
    <>
      {confirmDialog}
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        title="Synchronizacja z Supabase (PC ↔ telefon + podgląd dla asystenta)"
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] lg:text-[11px] font-bold transition hover:brightness-110 cursor-pointer ${pill.cls}`}
      >
        {pill.icon}
        <span className="hidden sm:inline">{pill.text}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-[310px] sm:w-[340px] rounded-2xl border border-[#2c3448] bg-[#141822] p-4 shadow-2xl shadow-black/70 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <Cloud className="h-3.5 w-3.5 text-[#ffe600]" />
                Zapis w chmurze (Supabase)
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Wersja: <strong className="text-slate-200">{revision ? `v${revision}` : 'brak'}</strong> •{' '}
                {fmtTime(lastSavedAt)}
              </p>
              <p className="text-[10.5px] text-slate-400">
                Nagrania głosu w chmurze:{' '}
                <strong className="text-emerald-300">
                  {cloudAudioCount}/{totalAudioCount}
                </strong>
              </p>
            </div>
          </div>

          {localDev && (
            <div className="rounded-xl border border-[#00d8ff]/35 bg-[#00d8ff]/10 px-2.5 py-1.5 text-[10.5px] text-[#bae6fd]">
              Tryb lokalny (RAM Vite). Na <strong>odlotek.vercel.app/studio</strong> zapisuje bezpośrednio do Supabase.
            </div>
          )}

          {state === 'conflict' && (
            <div className="rounded-xl border border-[#ff3d1f]/50 bg-[#ff3d1f]/15 p-2.5 text-[11px] text-[#ffd4cc] space-y-1">
              <p className="font-extrabold">Wykryto nowszą wersję w chmurze!</p>
              <p className="text-[10.5px] opacity-90">
                Wybierz „Pobierz z chmury”, żeby wczytać zmiany z drugiego urządzenia, albo „Zapisz kopię”, żeby nadpisać obecnym stanem.
              </p>
            </div>
          )}

          {errorMsg && state !== 'conflict' && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-2.5 py-2 text-[10.5px] text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Save with custom label */}
          <div className="space-y-1.5">
            <input
              type="text"
              maxLength={80}
              value={noteLabel}
              onChange={(e) => setNoteLabel(e.target.value)}
              placeholder="Opcjonalny opis zmiany, np. Poprawki w Sushi..."
              className="w-full rounded-lg border border-[#2b3346] bg-[#0e1118] px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onForceSave(noteLabel.trim() || 'Ręczny zapis', true);
                    setNoteLabel('');
                    setSnapshots(await onLoadSnapshots());
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-3 py-2 text-[11px] font-black text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 cursor-pointer"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                Zapisz teraz
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onPullFromCloud();
                    setSnapshots(await onLoadSnapshots());
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2f384d] bg-[#1c2130] px-3 py-2 text-[11px] font-bold text-slate-200 hover:border-[#00d8ff] hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                Pobierz z chmury
              </button>
            </div>

            {/* Publikacja: wysyła commit na produkcję Vercel przez deploy hook. */}
            <button
              type="button"
              disabled={deployState === 'working'}
              onClick={handleDeploy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#00d8ff]/40 bg-[#00d8ff]/10 px-3 py-2 text-[11px] font-bold text-[#7cecff] transition hover:bg-[#00d8ff]/20 hover:text-white disabled:opacity-50 cursor-pointer"
              title="Wdróż aktualną wersję na odlotek.vercel.app"
            >
              {deployState === 'working' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : deployState === 'ok' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Rocket className="h-3.5 w-3.5" />
              )}
              {deployState === 'working' ? 'Publikuję...' : 'Publikuj na stronie'}
            </button>
            {deployMsg && (
              <p
                className={`text-[10px] font-semibold ${
                  deployState === 'error' ? 'text-rose-300' : 'text-emerald-300'
                }`}
              >
                {deployMsg}
              </p>
            )}
          </div>

          {/* Rolling Snapshot History */}
          <div className="border-t border-[#242a3a] pt-2.5 space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <History className="h-3 w-3" />
              Historia kopii ({snapshots.length})
            </p>
            {loadingSnaps ? (
              <p className="py-2 text-center text-[10.5px] text-slate-500">Ładowanie wersji...</p>
            ) : snapshots.length === 0 ? (
              <p className="py-2 text-center text-[10.5px] text-slate-500">
                Pierwsza kopia zapisze się automatycznie.
              </p>
            ) : (
              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {snapshots.map((sn) => (
                  <div
                    key={sn.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#222838] bg-[#10131c] px-2.5 py-1.5 text-[10.5px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-200">
                        <span className="font-mono text-[#ffe600]">v{sn.revision}</span> {sn.label}
                      </p>
                      <p className="text-[9.5px] text-slate-500">
                        {fmtTime(sn.created_at)}
                        {sn.summary?.totalScenes ? ` • ${sn.summary.totalScenes} scen` : ''}
                        {sn.summary?.recordedAudioCount ? ` • 🎙️${sn.summary.recordedAudioCount}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const accepted = await confirm({
                          title: `Przywrócić kopię v${sn.revision}?`,
                          description: `„${sn.label}” zastąpi aktualny stan projektu w chmurze. Bieżąca wersja zostanie zapisana jako nowa migawka.`,
                          confirmLabel: 'Przywróć kopię',
                          tone: 'warning',
                        });
                        if (!accepted) return;
                        setBusy(true);
                        try {
                          await onRestoreSnapshot(sn.id, sn.revision);
                          setOpen(false);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      title="Przywróć tę wersję"
                      className="shrink-0 rounded-md border border-[#2d3548] bg-[#1a2030] p-1 text-slate-300 hover:border-[#ffe600] hover:text-[#ffe600] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="text-[9.5px] leading-snug text-slate-500 border-t border-[#202636] pt-2">
            Wszystkie zmiany i notatki przy scenach zapisują się automatycznie (~1,5 s po edycji) w
            prywatnej bazie z RLS — gdy napiszesz na czacie, od razu je zobaczę!
          </p>
        </div>
      )}
    </div>
    </>
  );
};
