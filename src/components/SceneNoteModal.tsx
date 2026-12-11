import React, { useEffect, useRef, useState } from 'react';
import { StickyNote, Trash2, X } from 'lucide-react';

interface SceneNoteModalProps {
  open: boolean;
  sceneLabel: string;
  initialNote?: string;
  onSave: (note: string) => void;
  onClose: () => void;
}

/**
 * Notatka do jednej sceny — otwierana z menu pod prawym przyciskiem myszy na
 * osi czasu (i z panelu „Więcej" na telefonie). Wcześniej notatkę dało się
 * wpisać tylko w panelu bocznym albo w rozwiniętym pasku notatek, więc
 * zarządzanie nimi wymagało szukania sceny w dwóch miejscach.
 */
export const SceneNoteModal: React.FC<SceneNoteModalProps> = ({ open, sceneLabel, initialNote, onSave, onClose }) => {
  const [value, setValue] = useState(initialNote ?? '');
  const areaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setValue(initialNote ?? '');
      // Fokus po animacji wejścia — inaczej kursor wpada w tło przy otwieraniu.
      const id = window.setTimeout(() => areaRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [open, initialNote]);

  if (!open) return null;

  const save = () => onSave(value.trim());

  return (
    <div className="fixed inset-0 z-[96] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Notatka: ${sceneLabel}`}>
      <div className="w-full max-w-md overflow-hidden rounded-t-2xl border border-[#2a3345] bg-[#10141c] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[#242b3a] px-4 py-3">
          <StickyNote className="h-5 w-5 text-[#ffe600]" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black text-white">Notatka — {sceneLabel}</h2>
            <p className="text-[11px] text-slate-400">Widoczna na osi czasu i w panelu notatek</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Zamknij" className="grid h-9 w-9 place-items-center rounded-lg text-slate-300 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          <textarea
            ref={areaRef}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) save();
              if (event.key === 'Escape') onClose();
            }}
            rows={5}
            placeholder="Np. „tutaj dodać śmiech w tle”, „nagraj jeszcze raz — za cicho”"
            className="w-full resize-y rounded-xl border border-[#2f394d] bg-[#0d1119] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-[#ffe600] focus:outline-none"
          />
          <p className="mt-1.5 text-[10px] text-slate-500">Ctrl+Enter zapisuje, Esc zamyka.</p>
        </div>

        <div className="flex items-center gap-2 border-t border-[#242b3a] px-4 py-3">
          <button
            type="button"
            onClick={() => { onSave(''); onClose(); }}
            disabled={!initialNote?.trim()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#ff8a75] hover:bg-[#ff3d1f]/15 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
            Usuń notatkę
          </button>
          <div className="flex-1" />
          <button type="button" onClick={onClose} className="min-h-10 rounded-xl px-3 text-xs font-bold text-slate-300 hover:bg-white/10">
            Anuluj
          </button>
          <button type="button" onClick={save} className="min-h-10 rounded-xl bg-[#ffe600] px-4 text-xs font-extrabold text-[#101319] active:scale-95">
            Zapisz
          </button>
        </div>
      </div>
    </div>
  );
};
