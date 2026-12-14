import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Mic, Play, X } from 'lucide-react';
import type { CharacterConfig, Episode } from '../types/studio';
import { SceneThumbnail } from './SceneThumbnail';
import { computeSpeakSeconds } from '../lib/sceneTiming';

/** Opcjonalny przegląd ujęć; nie zajmuje na stałe miejsca podglądu ani osi czasu. */
export function StoryboardView({
  episode,
  characters,
  selectedId,
  onSelect,
  onPlay,
  onRecord,
  onReorder,
  onClose,
}: {
  episode: Episode;
  characters: CharacterConfig[];
  selectedId: string;
  onSelect: (id: string) => void;
  onPlay: (id: string) => void;
  onRecord: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
      aria-labelledby="storyboard-heading"
      className="m-auto max-h-[90dvh] w-[min(1100px,95vw)] overflow-auto rounded-2xl border border-slate-700 bg-[#11151e] p-4 text-white backdrop:bg-black/70"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-[#11151e] pb-3">
        <h2 id="storyboard-heading" className="font-black">
          Storyboard · {episode.scenes.length} ujęć
        </h2>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Zamknij storyboard"
          className="grid h-10 w-10 place-items-center rounded-lg bg-slate-800"
        >
          <X size={18} />
        </button>
      </header>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {episode.scenes.map((scene, index) => (
          <li
            key={scene.id}
            className={`rounded-xl border p-3 ${selectedId === scene.id ? 'border-yellow-400' : 'border-slate-700'}`}
          >
            <button
              type="button"
              onClick={() => {
                onSelect(scene.id);
                onClose();
              }}
              aria-label={`Wybierz ujęcie ${index + 1}`}
              aria-pressed={selectedId === scene.id}
              className="w-full text-left"
            >
              <SceneThumbnail
                scene={scene}
                characters={characters}
                aspect={episode.aspectRatio}
              />
              <span className="mt-2 block text-xs text-cyan-200">
                {index + 1} ·{' '}
                {characters.find((c) => c.id === scene.speakerId)?.name ||
                  'Narrator'}{' '}
                ·{' '}
                {(
                  computeSpeakSeconds(scene) + Math.max(0, scene.pauseAfterSec)
                ).toFixed(1)}{' '}
                s
              </span>
              <span className="mt-1 line-clamp-3 block text-sm">
                {scene.text || scene.bannerText || 'Bez słów'}
              </span>
            </button>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPlay(scene.id);
                }}
                aria-label={`Odtwórz ujęcie ${index + 1}`}
                title="Odtwórz"
                className="p-2 text-emerald-300"
              >
                <Play size={18} />
              </button>
              <button
                type="button"
                disabled={scene.locked}
                onClick={() => {
                  onClose();
                  onRecord(scene.id);
                }}
                aria-label={`Nagraj ujęcie ${index + 1}`}
                title="Nagraj"
                className="p-2 text-red-300 disabled:opacity-30"
              >
                <Mic size={18} />
              </button>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onReorder(index, index - 1)}
                aria-label={`Przenieś ujęcie ${index + 1} wyżej`}
                className="ml-auto p-2 disabled:opacity-30"
              >
                <ArrowUp size={18} />
              </button>
              <button
                type="button"
                disabled={index === episode.scenes.length - 1}
                onClick={() => onReorder(index, index + 1)}
                aria-label={`Przenieś ujęcie ${index + 1} niżej`}
                className="p-2 disabled:opacity-30"
              >
                <ArrowDown size={18} />
              </button>
            </div>
          </li>
        ))}
      </ol>
    </dialog>
  );
}
