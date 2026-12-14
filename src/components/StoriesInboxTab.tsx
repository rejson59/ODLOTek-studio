import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, ChevronDown, Clock, Edit3, Film, Flame, Inbox, RefreshCw, Save, ShieldAlert, Sparkles, Trash2, UserCheck, UserX, X } from 'lucide-react';
import type { CharacterConfig, Episode } from '../types/studio';
import { getProducedStoryEpisode, hasProducedStoryEpisode } from '../data/creatorStoryEpisodes';
import { useConfirm } from './ConfirmDialog';
import { parseScriptToScenes } from '../lib/scriptParser';

export interface SubmittedStory {
  id: string;
  created_at: string;
  story_type: 'real' | 'fiction';
  is_anonymous: boolean;
  author_name: string | null;
  category: string;
  title: string;
  content: string;
  status: 'new' | 'planned' | 'processing' | 'recorded' | 'rejected';
  admin_note: string | null;
  public_title: string | null;
  video_url: string | null;
  /** Ręczna kolejność na stronie głównej; null/undefined = automat. */
  sort_order?: number | null;
}

const STATUS_META: Record<
  SubmittedStory['status'],
  { label: string; color: string; bg: string }
> = {
  new: { label: 'Nowa', color: 'text-[#ffe600]', bg: 'bg-[#ffe600]/15 border-[#ffe600]/40' },
  planned: { label: 'W planach', color: 'text-[#00d8ff]', bg: 'bg-[#00d8ff]/15 border-[#00d8ff]/40' },
  processing: { label: 'Robi się', color: 'text-orange-300', bg: 'bg-orange-500/15 border-orange-500/40' },
  recorded: { label: 'Zrobione', color: 'text-[#4ade80]', bg: 'bg-[#22c55e]/15 border-[#22c55e]/40' },
  rejected: { label: 'Odrzucona', color: 'text-slate-400', bg: 'bg-slate-500/15 border-slate-500/40' },
};

const CATEGORY_LABELS: Record<string, string> = {
  codziennosc: '🚌 Codzienność',
  sklep: '🛒 Sklep / kolejka',
  znajomi: '🍕 Ze znajomymi',
  szkola_praca: '💼 Szkoła / praca',
  przypal: '💀 Totalny przypał',
  inne: '🌀 Inne / absurd',
};

function StoryVideoLink({ story, busy, onSave }: { story: SubmittedStory; busy: boolean; onSave: (id: string, url: string) => void }) {
  const [url, setUrl] = useState(story.video_url || '');
  useEffect(() => setUrl(story.video_url || ''), [story.video_url]);
  return <div className="rounded-xl border border-white/10 bg-[#101319] p-3">
    <label className="block text-xs font-bold text-slate-200" htmlFor={`story-video-${story.id}`}>Link do filmu {story.status === 'recorded' ? '• widoczny na stronie' : '• widoczny po oznaczeniu „Zrobione”'}</label>
    <div className="mt-2 flex gap-2"><input id={`story-video-${story.id}`} type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtube.com/watch?..." className="min-w-0 flex-1 rounded-lg border border-[#35405a] bg-[#181c25] px-3 py-2 text-sm text-white" /><button type="button" disabled={busy || url === (story.video_url || '')} onClick={() => onSave(story.id, url)} className="rounded-lg bg-[#ffe600] px-3 py-2 text-xs font-bold text-[#111] disabled:opacity-40">Zapisz</button></div>
    <p className="mt-1 text-[11px] text-slate-400">YouTube, TikTok lub Instagram. Wyczyść pole i zapisz, aby usunąć link.</p>
  </div>;
}

interface StoriesInboxTabProps {
  characters: CharacterConfig[];
  onConvertToEpisode: (ep: Episode) => void;
  onOpenScreenplay: (story: SubmittedStory) => void;
  onNewCountChange?: (count: number) => void;
  onUnauthorized?: () => void;
}

export const StoriesInboxTab: React.FC<StoriesInboxTabProps> = ({
  characters,
  onConvertToEpisode,
  onOpenScreenplay,
  onNewCountChange,
  onUnauthorized,
}) => {
  const [stories, setStories] = useState<SubmittedStory[]>([]);
  /**
   * Rodzic (`App`) podaje `onUnauthorized` i `onNewCountChange` jako NOWE funkcje
   * przy każdym swoim renderze. Gdyby były zależnościami `loadStories`, każdy
   * render = nowa funkcja = ponowne `useEffect` = wieczne odpytywanie
   * `/api/admin/stories` (lista migała i nie dało się nic kliknąć).
   * Ref trzyma aktualne wersje, a `loadStories` nie zmienia tożsamości.
   */
  const callbacksRef = useRef({ onUnauthorized, onNewCountChange });
  useEffect(() => {
    callbacksRef.current = { onUnauthorized, onNewCountChange };
  }, [onUnauthorized, onNewCountChange]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | SubmittedStory['status']>('all');
  // Karta historii pokazuje na start tylko 3 linijki tekstu. Wcześniej wrzucała
  // całą historię (nawet 6000 znaków), pole linku, metadane i 10 przycisków
  // naraz — lista 8 historii była ścianą tekstu nie do ogarnięcia wzrokiem.
  const [expandedStoryId, setExpandedStoryId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localDev, setLocalDev] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ title: '', content: '' });
  const [editError, setEditError] = useState<string | null>(null);
  const { confirm, dialog: confirmDialog } = useConfirm();

  const loadStories = useCallback(async (opts: { silent?: boolean } = {}) => {
    // Odświeżenie po zapisie ma być ciche — bez migającej listy i bez spinnera.
    if (!opts.silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/stories', { credentials: 'include' });
      if (res.status === 401) {
        callbacksRef.current.onUnauthorized?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Nie udało się pobrać historii.');
        return;
      }
      const list: SubmittedStory[] = Array.isArray(data?.stories) ? data.stories : [];
      setStories(list);
      setLocalDev(Boolean(data?.localDev));
      callbacksRef.current.onNewCountChange?.(list.filter((s) => s.status === 'new').length);
    } catch {
      setError('Błąd połączenia z serwerem.');
    } finally {
      if (!opts.silent) setLoading(false);
    }
  }, []);

  // Pobieramy listę RAZ przy wejściu w zakładkę. Kolejne odświeżenia są ręczne.
  useEffect(() => {
    loadStories();
  }, [loadStories]);

  const counts = useMemo(() => {
    const c = { all: stories.length, new: 0, planned: 0, processing: 0, recorded: 0, rejected: 0 };
    for (const s of stories) c[s.status] += 1;
    return c;
  }, [stories]);

  const filtered = useMemo(
    () => (filter === 'all' ? stories : stories.filter((s) => s.status === filter)),
    [stories, filter]
  );

  /**
   * Lista w kolejności, w jakiej widzi ją widz na stronie głównej.
   * Numery `sort_order` liczą się na CAŁEJ liście, nie na przefiltrowanej —
   * inaczej przesunięcie „w górę” w filtrze „W planach” zapisałoby numer
   * liczony od pozycji w filtrze i rozjechało kolejność na stronie.
   * Ten sam komparator co `sortByStatusPriority` w API.
   */
  const orderedStories = useMemo(() => {
    const statusRank: Record<string, number> = { processing: 0, planned: 1, new: 2 };
    return [...stories].sort((a, b) => {
      const am = a.sort_order;
      const bm = b.sort_order;
      const aHas = typeof am === 'number';
      const bHas = typeof bm === 'number';
      if (aHas && bHas) return am - bm;
      if (aHas) return -1;
      if (bHas) return 1;
      return (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
    });
  }, [stories]);

  const updateStatus = async (id: string, status: SubmittedStory['status']) => {
    setBusyId(id);
    try {
      const res = await fetch('/api/admin/stories', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (res.status === 401) {
        callbacksRef.current.onUnauthorized?.();
        return;
      }
      if (!res.ok) { const data = await res.json().catch(() => ({})); setError(data.error || 'Nie udało się zmienić statusu.'); return; }
      setError(null);
      setStories((prev) => {
        const next = prev.map((s) => (s.id === id ? { ...s, status } : s));
        callbacksRef.current.onNewCountChange?.(next.filter((s) => s.status === 'new').length);
        return next;
      });
    } catch { setError('Błąd połączenia podczas zmiany statusu.'); } finally {
      setBusyId(null);
    }
  };

  const saveVideoLink = async (id: string, videoUrl: string) => {
    setBusyId(id); setError(null);
    try {
      const res = await fetch('/api/admin/stories', { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, videoUrl }) });
      if (res.status === 401) { callbacksRef.current.onUnauthorized?.(); return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Nie udało się zapisać linku.'); return; }
      setStories(prev => prev.map(s => s.id === id ? { ...s, video_url: data.story.video_url } : s));
    } catch { setError('Błąd połączenia podczas zapisywania linku.'); } finally { setBusyId(null); }
  };

  /**
   * Odrzucenie = usunięcie. Wcześniej były dwa osobne przyciski („Odrzuć”
   * zmieniało status na `rejected`, „Usuń” kasowało wiersz), a użytkownik
   * i tak używał obu tak samo — „odrzucam, czyli ma zniknąć”. Dwa przyciski
   * robiące prawie to samo to zaproszenie do pomyłki: jeden chowa historię,
   * drugi kasuje nieodwracalnie, a ikony są obok siebie.
   *
   * Teraz jest jedna akcja: wiersz znika. Status `rejected` nadal istnieje
   * w bazie (stare rekordy, filtry), ale UI go nie tworzy — nie ma po co
   * trzymać śmiecia, którego i tak się nie ogląda.
   */
  /**
   * Ręczna kolejność tematów na stronie głównej.
   *
   * Po co numerować CAŁĄ listę zamiast zamieniać dwa numery: po przesunięciu
   * wiersza „w górę” na pozycję 3 trzeba wiedzieć, czy 3 jest zajęte przez
   * kogoś z `sort_order`, czy przez wiersz automatyczny. Numerowanie 0..n-1
   * od góry jest jednoznaczne i samoczyszczące: zawsze widać dokładnie taką
   * kolejność, jaką ustawiono, a wiersze bez numeru spadają niżej.
   *
   * Zapisujemy tylko te wiersze, którym numer faktycznie się zmienił —
   * przesunięcie o jeden to zwykle 2–3 żądania zamiast 40.
   * `optimistic` od razu ustawia nowy stan, więc klik nie czeka na sieć;
   * przy błędzie wracamy do poprzedniej kolejności.
   */
  const moveStory = async (id: string, dir: -1 | 1) => {
    const idx = orderedStories.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= orderedStories.length) return;

    const previous = stories;
    const reordered = [...orderedStories];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(target, 0, moved);
    const numbered = reordered.map((s, i) => ({ ...s, sort_order: i }));

    setStories(numbered);
    setBusyId(id);
    setError(null);
    try {
      const changed = numbered.filter((s) => s.sort_order !== stories.find((o) => o.id === s.id)?.sort_order);
      const results = await Promise.all(
        changed.map((s) =>
          fetch('/api/admin/stories', {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: s.id, sortOrder: s.sort_order }),
          })
        )
      );
      if (results.some((r) => r.status === 401)) {
        callbacksRef.current.onUnauthorized?.();
        return;
      }
      if (results.some((r) => !r.ok)) {
        setStories(previous);
        setError('Nie udało się zapisać kolejności. Spróbuj ponownie.');
        return;
      }
      setStories(numbered);
    } catch {
      setStories(previous);
      setError('Błąd połączenia podczas zapisywania kolejności.');
    } finally {
      setBusyId(null);
    }
  };

  const deleteStory = async (id: string) => {
    const accepted = await confirm({
      title: 'Odrzucić tę historię?',
      description: 'Zniknie na stałe razem z treścią, notatkami i scenariuszem — tak samo jak przy usuwaniu. Tej operacji nie można cofnąć i nie da się jej przywrócić.',
      confirmLabel: 'Odrzuć i usuń',
      tone: 'danger',
    });
    if (!accepted) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/stories?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.status === 401) {
        callbacksRef.current.onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Nie udało się usunąć historii.');
        return;
      }
      setError(null);
      try { localStorage.removeItem(`odlotek-screenplay-recovery-${id}`); } catch {}
      setStories((prev) => {
        const next = prev.filter((s) => s.id !== id);
        callbacksRef.current.onNewCountChange?.(next.filter((s) => s.status === 'new').length);
        return next;
      });
    } catch {
      setError('Błąd połączenia podczas usuwania historii.');
    } finally {
      setBusyId(null);
    }
  };

  const startEditing = (story: SubmittedStory) => {
    setEditingId(story.id);
    setEditDraft({ title: story.title, content: story.content });
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDraft({ title: '', content: '' });
    setEditError(null);
  };

  const saveEdits = async (id: string) => {
    const title = editDraft.title.trim().replace(/\s+/g, ' ');
    const content = editDraft.content.replace(/\r\n/g, '\n').trim();
    if (title.length < 3) {
      setEditError('Tytuł musi mieć minimum 3 znaki.');
      return;
    }
    if (content.length < 30) {
      setEditError('Treść musi mieć minimum 30 znaków.');
      return;
    }

    setBusyId(id);
    setEditError(null);
    try {
      const res = await fetch('/api/admin/stories', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, title, content }),
      });
      if (res.status === 401) {
        callbacksRef.current.onUnauthorized?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(data?.error || 'Nie udało się zapisać zmian.');
        return;
      }
      const saved = data?.story;
      setStories((prev) =>
        prev.map((story) =>
          story.id === id
            ? { ...story, title: saved?.title || title, content: saved?.content || content }
            : story
        )
      );
      cancelEditing();
    } catch {
      setEditError('Błąd połączenia podczas zapisywania.');
    } finally {
      setBusyId(null);
    }
  };

  const handleImportEpisode = async (story: SubmittedStory) => {
    // Only stories read and explicitly adapted from the real inbox have a hand-built production.
    // Every other submission still gets the neutral, non-authoring scene formatter below.
    const producedEpisode = getProducedStoryEpisode(story.id);
    const authorLabel = story.is_anonymous ? 'anonimowy widz' : story.author_name || 'widz';
    const typeLabel = story.story_type === 'real' ? 'Z życia wzięta' : 'Wymyślona / pasta';
    const ep: Episode = producedEpisode ?? {
      id: `ep-story-${Date.now()}`,
      title: story.title,
      description: `${typeLabel} • zgłoszenie: ${authorLabel}`,
      aspectRatio: story.content.length < 700 ? '9:16' : '16:9',
      subtitleStyle: story.content.length < 700 ? 'shorts-pop' : 'classic',
      bgmId: 'none',
      bgmVolume: 0,
      bgmDucking: false,
      boilEnabled: true,
      includeIntro: true,
      includeOutro: true,
      outroText: story.is_anonymous
        ? 'Wyślij swoją historię na odlotek.vercel.app!'
        : `Dzięki ${authorLabel}! Wyślij swoją historię • ODLOTek`,
      demoVoiceMode: 'babble',
      updatedAt: Date.now(),
      scenes: parseScriptToScenes(story.content, characters),
    };
    if (story.status === 'new') {
      updateStatus(story.id, 'planned').catch(() => {});
    }
    onConvertToEpisode(ep);
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('pl-PL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <>
      {confirmDialog}
    <div className="mx-auto w-full max-w-5xl px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Inbox className="h-5 w-5 text-[#ffe600]" />
            Historie nadesłane przez widzów
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Prywatna skrzynka z Supabase — kliknij „Zamień w odcinek”, żeby od razu wygenerować sceny w Studiu.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadStories()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2d3446] bg-[#1b1f29] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#ffe600] hover:text-white transition cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Odśwież
        </button>
      </div>

      {localDev && (
        <div className="rounded-xl border border-[#00d8ff]/40 bg-[#00d8ff]/10 px-4 py-2.5 text-xs text-[#bae6fd]">
          Tryb lokalnego podglądu: zgłoszenia testowe zapisują się w pamięci serwera Vite. Na{' '}
          <strong>odlotek.vercel.app</strong> skrzynka łączy się z prawdziwą bazą Supabase.
        </div>
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'Wszystkie' },
            { id: 'new', label: 'Nowe' },
            { id: 'planned', label: 'W planach' },
            { id: 'processing', label: 'Robi się' },
            { id: 'recorded', label: 'Zrobione' },
            { id: 'rejected', label: 'Odrzucone' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                active
                  ? 'border-[#ffe600] bg-[#ffe600] text-[#0e1014]'
                  : 'border-[#2a3040] bg-[#1b1f29] text-slate-300 hover:border-slate-500'
              }`}
            >
              {tab.label}
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                  active ? 'bg-[#0e1014]/20 text-[#0e1014]' : 'bg-[#2a3040] text-slate-300'
                }`}
              >
                {counts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-[#ff3d1f]/50 bg-[#ff3d1f]/15 px-4 py-3 text-sm font-bold text-[#ffb4a8]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#242936] bg-[#14171e] p-12 text-center text-sm text-slate-400">
          Ładowanie historii z bazy...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2d3446] bg-[#14171e] p-12 text-center space-y-2">
          <Inbox className="mx-auto h-10 w-10 text-slate-600" />
          <p className="text-sm font-bold text-slate-300">Brak historii w tej zakładce</p>
          <p className="text-xs text-slate-500">
            Gdy widz wyśle zgłoszenie na stronie głównej, pojawi się tutaj automatycznie.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((st) => {
            const meta = STATUS_META[st.status];
            const orderedIndex = orderedStories.findIndex((s) => s.id === st.id);
            const isBusy = busyId === st.id;
            const isEditing = editingId === st.id;
            const isOpen = expandedStoryId === st.id;
            const hasProducedEpisode = hasProducedStoryEpisode(st.id);
            return (
              <article
                key={st.id}
                className="rounded-2xl border border-[#2a3040] bg-[#161a23] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
                      <span className={`rounded-lg border px-2 py-0.5 ${meta.bg} ${meta.color}`}>
                        {meta.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
                          st.story_type === 'real'
                            ? 'border-[#ff3d1f]/40 bg-[#ff3d1f]/15 text-[#ff8a75]'
                            : 'border-[#00d8ff]/40 bg-[#00d8ff]/15 text-[#7de7ff]'
                        }`}
                      >
                        {st.story_type === 'real' ? (
                          <>
                            <Flame className="h-3 w-3" /> Z życia wzięta
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3 w-3" /> Wymyślona
                          </>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#2d3446] bg-[#1f2430] px-2 py-0.5 text-slate-200">
                        {st.is_anonymous ? (
                          <>
                            <UserX className="h-3 w-3 text-slate-400" /> Anonimowo
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3 w-3 text-[#4ade80]" /> {st.author_name}
                          </>
                        )}
                      </span>
                      <span className="rounded-lg bg-[#1f2430] px-2 py-0.5 text-slate-300">
                        {CATEGORY_LABELS[st.category] || st.category}
                      </span>
                    </div>
                    {isEditing ? (
                      <label className="block pt-1">
                        <span className="sr-only">Tytuł historii</span>
                        <input
                          value={editDraft.title}
                          onChange={(e) => setEditDraft((prev) => ({ ...prev, title: e.target.value }))}
                          maxLength={120}
                          className="w-full rounded-lg border border-[#00d8ff]/55 bg-[#0d131c] px-3 py-2 text-base font-black text-white outline-none placeholder:text-slate-600 focus:border-[#00d8ff]"
                        />
                      </label>
                    ) : (
                      <h3 className="text-base sm:text-lg font-black text-white">{st.title}</h3>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                    <Clock className="h-3 w-3" />
                    {formatDate(st.created_at)}
                  </span>
                </div>

                {/* Antyspam nie blokuje — tylko oznacza. Ta plakietka mówi,
                    że zgłoszenie warto obejrzeć, a nie że jest złe. */}
                {st.admin_note?.startsWith('Do sprawdzenia') && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#ffcf5c]/40 bg-[#ffcf5c]/10 px-3 py-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#ffcf5c]" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-black uppercase tracking-wide text-[#ffcf5c]">
                        Sprawdź przed produkcją
                      </p>
                      <p className="text-[11px] leading-snug text-slate-300">
                        {st.admin_note.replace(/^Do sprawdzenia:\s*/i, '')}
                      </p>
                    </div>
                  </div>
                )}

                {isEditing ? (
                  <div className="space-y-2 rounded-xl border border-[#00d8ff]/45 bg-[#00d8ff]/8 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wide text-[#7cecff]">Edytujesz tekst przed utworzeniem odcinka</span>
                      <span className="text-[10px] font-mono text-slate-500">{editDraft.content.length}/6000</span>
                    </div>
                    <textarea
                      value={editDraft.content}
                      onChange={(e) => setEditDraft((prev) => ({ ...prev, content: e.target.value.slice(0, 6000) }))}
                      rows={10}
                      maxLength={6000}
                      className="min-h-48 w-full resize-y rounded-lg border border-[#34445a] bg-[#101319] p-3 text-sm leading-relaxed text-slate-100 outline-none placeholder:text-slate-600 focus:border-[#00d8ff]"
                    />
                    {editError && <p className="text-xs font-bold text-[#ff9c8b]">{editError}</p>}
                    <p className="text-[11px] text-slate-400">Zmiany są prywatne i to z tego tekstu powstaną sceny po kliknięciu „Zamień w odcinek”.</p>
                  </div>
                ) : (
                  /* Zwijany podgląd: 3 linijki + „Rozwiń”. Pełny tekst dopiero
                     po kliknięciu, żeby lista czytała się jak lista, nie jak dokument. */
                  <div>
                    <div className={`rounded-xl border border-[#232836] bg-[#101319] px-3.5 py-3 text-[13px] leading-relaxed text-slate-200 whitespace-pre-wrap ${isOpen ? 'max-h-[26rem] overflow-y-auto' : 'line-clamp-3'}`}>
                      {st.content}
                    </div>
                    {st.content.length > 180 && (
                      <button
                        type="button"
                        onClick={() => setExpandedStoryId(isOpen ? null : st.id)}
                        aria-expanded={isOpen}
                        className="mt-1.5 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[11px] font-bold text-slate-400 transition hover:text-[#ffe600] cursor-pointer"
                      >
                        <ChevronDown className={`h-3 w-3 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                        {isOpen ? 'Zwiń' : 'Rozwiń całą historię'}
                      </button>
                    )}
                  </div>
                )}

                {/* Link do filmu i metadane strony dopiero po rozwinięciu —
                    przy przeglądaniu listy są zbędnym szumem. */}
                {isOpen && (
                  <div className="space-y-2">
                    <StoryVideoLink story={st} busy={isBusy} onSave={saveVideoLink} />
                    <p className="text-[11px] text-slate-400">Na stronie: {st.public_title || st.title}{st.status === 'rejected' ? ' • ukryta' : ''}. Treść i podpis pozostają prywatne.</p>
                  </div>
                )}
                {/* STOPKA KARTY — trzy strefy zamiast dziesięciu przycisków w rządku:
                    [status: 4 ikony]  [⋯ mniej ważne]  [Zamień w odcinek]
                    Status jest jedną kontrolką (radio), więc nie da się „kliknąć
                    na oślep” i nie zajmuje pół szerokości karty. */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[.06] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Kolejność na stronie głównej: strzałki, jak w playliście.
                        Podpisy tylko w title/aria-label — w wierszu jest już
                        dziesięć ikon i kolejny tekst go rozsadzi. */}
                    <div role="group" aria-label="Kolejność na stronie głównej" className="inline-flex items-center gap-0.5 rounded-xl border border-[#2a3040] bg-[#141821] p-0.5">
                      <button
                        type="button"
                        disabled={isBusy || orderedIndex === 0}
                        onClick={() => moveStory(st.id, -1)}
                        aria-label="Przesuń wyżej na stronie głównej"
                        title="Przesuń wyżej na stronie głównej"
                        className="grid h-8 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[.08] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || orderedIndex === orderedStories.length - 1}
                        onClick={() => moveStory(st.id, 1)}
                        aria-label="Przesuń niżej na stronie głównej"
                        title="Przesuń niżej na stronie głównej"
                        className="grid h-8 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[.08] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-default"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div role="group" aria-label="Status historii" className="inline-flex items-center gap-0.5 rounded-xl border border-[#2a3040] bg-[#141821] p-0.5">
                      {([
                        ['new', 'Nowa', Inbox],
                        ['planned', 'W planach', Clock],
                        ['processing', 'Robi się', Film],
                        ['recorded', 'Zrobione', CheckCircle2],
                      ] as const).map(([value, label, Icon]) => (
                        <button
                          key={value}
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateStatus(st.id, value)}
                          aria-pressed={st.status === value}
                          aria-label={label}
                          title={label}
                          className={`grid h-8 w-8 place-items-center rounded-lg transition cursor-pointer disabled:opacity-50 ${
                            st.status === value
                              ? value === 'recorded'
                                ? 'bg-[#22c55e]/20 text-[#4ade80]'
                                : value === 'processing'
                                ? 'bg-orange-500/20 text-orange-300'
                                : value === 'planned'
                                ? 'bg-[#00d8ff]/20 text-[#00d8ff]'
                                : 'bg-[#ffe600]/20 text-[#ffe600]'
                              : 'text-slate-500 hover:bg-white/[.06] hover:text-slate-200'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>

                    {/* Edycja i usunięcie: potrzebne, ale nie w każdym obiegu. */}
                    <div className="flex items-center gap-1">
                      {isEditing ? (
                        <>
                          <button type="button" disabled={isBusy} onClick={() => saveEdits(st.id)} className="inline-flex items-center gap-1 rounded-lg bg-[#00d8ff] px-2.5 py-1.5 text-[11px] font-black text-[#061316] transition hover:bg-[#75f3ff] cursor-pointer disabled:opacity-50">
                            <Save className="h-3 w-3" /> {isBusy ? 'Zapis...' : 'Zapisz'}
                          </button>
                          <button type="button" disabled={isBusy} onClick={cancelEditing} aria-label="Anuluj edycję" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[.06] hover:text-white cursor-pointer">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button type="button" disabled={isBusy} onClick={() => startEditing(st)} aria-label="Edytuj tekst historii" title="Edytuj tekst" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[.06] hover:text-[#7cecff] cursor-pointer disabled:opacity-50">
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button type="button" disabled={isBusy} onClick={() => deleteStory(st.id)} aria-label="Usuń historię" title="Usuń" className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 transition hover:bg-[#ff3d1f]/15 hover:text-[#ff6b52] cursor-pointer">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#00d8ff]/35 bg-[#00d8ff]/10 px-3 py-1.5 text-[11px] font-bold text-[#7cecff]">
                      <Edit3 className="h-3 w-3" /> Zapisz, potem zamień
                    </span>
                  ) : (
                    <>
                    <button type="button" onClick={() => onOpenScreenplay(st)} disabled={isBusy} className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 px-3 py-2 text-xs font-bold text-cyan-200 disabled:opacity-40">
                      <Edit3 className="h-3.5 w-3.5" /> Scenariusz
                    </button>
                    <button
                      type="button"
                      onClick={() => handleImportEpisode(st)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffe600] px-3.5 py-2 text-xs font-black text-[#0e1014] transition hover:bg-[#ffed4a] active:scale-95 cursor-pointer"
                    >
                      <Film className="h-3.5 w-3.5" />
                      {hasProducedEpisode ? 'Otwórz realizację' : 'Zamień w odcinek'}
                    </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
    </>
  );
};
