import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Library, Loader2, Mic, Pause, Pencil, Play, Square, Trash2, X } from 'lucide-react';
import { loadAudioBlob, saveAudioBlob } from '../lib/audioStore';
import { decodeBlobToAudioBuffer, getStudioMicConstraints, getStudioRecorderConfig } from '../lib/audioEngine';
import {
  addGeneralRecording,
  formatRecordingLength,
  loadGeneralRecordings,
  removeGeneralRecording,
  renameGeneralRecording,
  type GeneralRecording,
} from '../lib/generalRecordings';

interface GeneralRecordingsModalProps {
  open: boolean;
  onClose: () => void;
  /** Wstawienie wybranego nagrania do aktualnie zaznaczonej sceny. */
  onAssign: (rec: GeneralRecording) => void | Promise<void>;
  /** Wgranie nowego nagrania do chmury — ten sam kanał co przy nagrywaniu scen. */
  onUploaded?: (audioId: string, blob: Blob) => void;
  /** Podpis sceny, do której trafi nagranie („Scena 4”). */
  sceneLabel?: string;
}

/**
 * Bank nagrań ogólnych: nagrywasz na zapas, bez przypisywania do sceny.
 *
 * Plik audio zapisuje się w chmurze tak samo jak każde inne nagranie
 * (`saveAudioBlob` + `onUploaded`), więc po odświeżeniu strony i na innym
 * urządzeniu dalej da się go odsłuchać i wstawić do sceny.
 */
export const GeneralRecordingsModal: React.FC<GeneralRecordingsModalProps> = ({
  open,
  onClose,
  onAssign,
  onUploaded,
  sceneLabel,
}) => {
  const [items, setItems] = useState<GeneralRecording[]>([]);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      setItems(loadGeneralRecordings());
      setError(null);
      setConfirmDeleteId(null);
    }
  }, [open]);

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setPlayingId(null);
  }, []);

  const stopRecorder = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        /* zatrzymanie już zatrzymanego nagrywania nie jest błędem */
      }
    }
    setRecording(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopRecorder();
      stopPlayback();
    }
  }, [open, stopRecorder, stopPlayback]);

  useEffect(() => () => {
    stopRecorder();
    stopPlayback();
  }, [stopRecorder, stopPlayback]);

  const persistBlob = useCallback(
    async (blob: Blob) => {
      const audioId = `gen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      await saveAudioBlob(audioId, blob);
      onUploaded?.(audioId, blob);
      let duration = 0;
      try {
        const buffer = await decodeBlobToAudioBuffer(blob);
        duration = buffer.duration;
      } catch {
        duration = 0;
      }
      const stamp = new Date().toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      setItems(addGeneralRecording({ audioId, label: `Nagranie ${stamp}`, durationSec: duration, source: 'recording' }));
    },
    [onUploaded]
  );

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Ta przeglądarka nie udostępnia mikrofonu.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(getStudioMicConstraints(false));
      streamRef.current = stream;
      const config = getStudioRecorderConfig();
      const rec = new MediaRecorder(stream, config.options ? { mimeType: config.mime, ...config.options } : { mimeType: config.mime });
      chunksRef.current = [];
      rec.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      rec.onstop = async () => {
        const mime = rec.mimeType || config.mime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        if (blob.size > 0) {
          setBusy(true);
          try {
            await persistBlob(blob);
          } catch {
            setError('Nie udało się zapisać nagrania.');
          } finally {
            setBusy(false);
          }
        }
      };
      rec.start();
      recorderRef.current = rec;
      setElapsed(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    } catch {
      setError('Brak dostępu do mikrofonu — sprawdź uprawnienia przeglądarki.');
    }
  };

  const togglePlay = async (rec: GeneralRecording) => {
    if (playingId === rec.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    setError(null);
    try {
      const blob = await loadAudioBlob(rec.audioId);
      if (!blob) {
        setError('Plik tego nagrania nie jest już w chmurze.');
        return;
      }
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      const audio = new Audio(url);
      audio.onended = () => stopPlayback();
      audioRef.current = audio;
      await audio.play();
      setPlayingId(rec.id);
    } catch {
      setError('Nie udało się odtworzyć nagrania.');
      stopPlayback();
    }
  };

  const commitRename = (id: string) => {
    setItems(renameGeneralRecording(id, renameValue));
    setRenamingId(null);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Nagrania ogólne">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[#2a3345] bg-[#10141c] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[#242b3a] px-4 py-3">
          <Library className="h-5 w-5 text-[#ffe600]" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black text-white">Nagrania ogólne</h2>
            <p className="truncate text-[11px] text-slate-400">Bank głosu na zapas — bez przypisania do odcinka</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Zamknij" className="grid h-9 w-9 place-items-center rounded-lg text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-[#242b3a] px-4 py-3">
          {recording ? (
            <button
              type="button"
              onClick={stopRecorder}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff3d1f] px-4 text-sm font-extrabold text-white active:scale-[0.99]"
            >
              <Square className="h-4 w-4" />
              Zatrzymaj i zapisz
              <span className="font-mono text-xs">{formatRecordingLength(elapsed)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={busy}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#ffe600] px-4 text-sm font-extrabold text-[#101319] active:scale-[0.99] disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
              {busy ? 'Zapisuję…' : 'Nagraj na zapas'}
            </button>
          )}
        </div>

        {error && <p className="border-b border-[#242b3a] bg-[#ff3d1f]/10 px-4 py-2 text-[11px] font-semibold text-[#ff9d8b]">{error}</p>}

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {items.length === 0 && !recording && (
            <div className="px-4 py-10 text-center">
              <Library className="mx-auto h-6 w-6 text-slate-600" />
              <p className="mt-2 text-sm font-bold text-slate-300">Bank jest pusty</p>
              <p className="mt-1 text-xs text-slate-500">
                Nagraj linijkę, której nie chcesz jeszcze wpinać w scenę — wróci do niej później jednym kliknięciem.
              </p>
            </div>
          )}

          {items.map((rec) => (
            <div key={rec.id} className="mb-1.5 rounded-xl border border-[#242b3a] bg-[#141924] px-2 py-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void togglePlay(rec)}
                  aria-label={playingId === rec.id ? 'Zatrzymaj odsłuch' : 'Odsłuchaj nagranie'}
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${playingId === rec.id ? 'bg-[#ffe600] text-[#101319]' : 'bg-white/5 text-slate-200'}`}
                >
                  {playingId === rec.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>

                <div className="min-w-0 flex-1">
                  {renamingId === rec.id ? (
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(event) => setRenameValue(event.target.value)}
                      onBlur={() => commitRename(rec.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitRename(rec.id);
                        if (event.key === 'Escape') setRenamingId(null);
                      }}
                      className="w-full rounded-md border border-[#2f394d] bg-[#0d1119] px-2 py-1 text-xs font-bold text-white focus:border-[#ffe600] focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(rec.id);
                        setRenameValue(rec.label);
                      }}
                      className="block w-full truncate text-left text-xs font-bold text-white"
                      title="Zmień nazwę"
                    >
                      {rec.label}
                    </button>
                  )}
                  <p className="mt-0.5 flex items-center gap-2 text-[10px] font-semibold text-slate-500">
                    <span className="font-mono text-slate-400">{formatRecordingLength(rec.durationSec)}</span>
                    <span>{rec.source === 'scene' ? 'ze sceny' : 'nagrane teraz'}</span>
                    <span>{new Date(rec.createdAt).toLocaleDateString('pl-PL')}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(rec.id);
                    setRenameValue(rec.label);
                  }}
                  aria-label="Zmień nazwę"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-white/10"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>

                {confirmDeleteId === rec.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      setItems(removeGeneralRecording(rec.id));
                      setConfirmDeleteId(null);
                    }}
                    aria-label="Potwierdź usunięcie"
                    className="grid h-9 shrink-0 place-items-center rounded-lg bg-[#ff3d1f] px-2 text-[10px] font-black text-white"
                  >
                    Usuń
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(rec.id)}
                    aria-label="Usuń z banku"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-[#ff3d1f]/15 hover:text-[#ff8a75]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void onAssign(rec)}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#00d8ff]/15 px-2.5 text-[11px] font-extrabold text-[#7cecff] active:scale-95"
                  title={sceneLabel ? `Wstaw do: ${sceneLabel}` : 'Wstaw do wybranej sceny'}
                >
                  <Check className="h-3.5 w-3.5" />
                  Wstaw
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-[#242b3a] px-4 py-2.5">
          <p className="text-[10px] leading-relaxed text-slate-500">
            „Wstaw” wkłada nagranie do zaznaczonej sceny{sceneLabel ? ` (${sceneLabel})` : ''} — tekst sceny zostaje bez zmian.
            Pliki trzymamy w chmurze, więc lista działa też po zmianie urządzenia.
          </p>
        </div>
      </div>
    </div>
  );
};
