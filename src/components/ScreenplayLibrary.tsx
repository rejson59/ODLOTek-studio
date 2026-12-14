import React, { useEffect, useState } from 'react';
import { FileText, RefreshCw } from 'lucide-react';
import type { SubmittedStory } from './StoriesInboxTab';

type DraftInfo = { story_id: string; updated_at: string };

/** Prywatny indeks; pełny szkic pobiera dopiero otwarcie edytora. */
export function ScreenplayLibrary({
  onOpen,
  onUnauthorized,
}: {
  onOpen: (story: SubmittedStory) => void;
  onUnauthorized?: () => void;
}) {
  const [stories, setStories] = useState<SubmittedStory[]>([]);
  const [drafts, setDrafts] = useState<DraftInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [storyRes, draftRes] = await Promise.all([
          fetch('/api/admin/stories', {
            credentials: 'include',
            cache: 'no-store',
          }),
          fetch('/api/admin/stories?action=screenplay', {
            credentials: 'include',
            cache: 'no-store',
          }),
        ]);
        if (cancelled) return;
        if (storyRes.status === 401 || draftRes.status === 401) {
          onUnauthorized?.();
          return;
        }
        if (!storyRes.ok || !draftRes.ok)
          throw new Error('Nie udało się wczytać scenariuszy.');
        const [storyData, draftData] = await Promise.all([
          storyRes.json(),
          draftRes.json(),
        ]);
        if (cancelled) return;
        setStories(Array.isArray(storyData.stories) ? storyData.stories : []);
        setDrafts(Array.isArray(draftData.drafts) ? draftData.drafts : []);
      } catch {
        if (!cancelled)
          setError(
            'Nie udało się wczytać scenariuszy. Sprawdź połączenie i spróbuj ponownie.',
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Callback wylogowania może zmienić tożsamość; ponawiamy odczyt tylko na żądanie.
  }, [attempt]);
  const saved = new Set(drafts.map((d) => d.story_id));
  const ordered = [...stories].sort(
    (a, b) => Number(saved.has(b.id)) - Number(saved.has(a.id)),
  );
  return (
    <section
      className="rounded-3xl border border-[#293145] bg-[#11151e] p-4 sm:p-5"
      aria-labelledby="screenplay-library-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="screenplay-library-title"
            className="flex items-center gap-2 text-base font-black text-white"
          >
            <FileText className="h-5 w-5 text-[#00d8ff]" /> Scenariusze historii
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Prywatne szkice obok odcinków. Wybierz historię, by czytać oryginał
            i poprawiać adaptację.
          </p>
        </div>
        <span className="rounded-lg bg-[#00d8ff]/10 px-3 py-1 text-xs font-bold text-[#7ceeff]">
          {drafts.length} zapisane
        </span>
      </div>
      {loading ? (
        <p className="mt-4 text-sm text-slate-400">Wczytuję scenariusze…</p>
      ) : error ? (
        <div role="alert" className="mt-4 text-sm text-red-300">
          {error}{' '}
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="ml-2 inline-flex items-center gap-1 font-bold text-[#7ceeff]"
          >
            <RefreshCw size={14} /> Ponów
          </button>
        </div>
      ) : ordered.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">
          Brak historii. Nowe zgłoszenia pojawią się tutaj.
        </p>
      ) : (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {ordered.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => onOpen(story)}
              className="group flex min-w-0 items-center gap-3 rounded-2xl border border-[#30394e] bg-[#0d1119] p-3 text-left transition hover:border-[#00d8ff]/70"
            >
              <span className="rounded-xl bg-[#00d8ff]/10 p-2 text-[#7ceeff]">
                <FileText size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-bold text-white">
                  {story.title}
                </span>
                <span className="mt-1 block text-[11px] text-slate-400">
                  {saved.has(story.id)
                    ? 'Otwórz zapisany scenariusz'
                    : 'Utwórz scenariusz'}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="text-slate-500 group-hover:text-[#7ceeff]"
              >
                ›
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
