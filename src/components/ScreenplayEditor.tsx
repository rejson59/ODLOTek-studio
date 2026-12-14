import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  Film,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type { CharacterConfig, Episode } from '../types/studio';
import {
  blankScriptScene,
  cleanScreenplay,
  screenplayEpisode,
  type Screenplay,
} from '../lib/screenplay';
import type { SubmittedStory } from './StoriesInboxTab';
import { useConfirm } from './ConfirmDialog';

type Stored = { revision: number; payload: Screenplay };
const input =
  'w-full rounded-xl border border-[#35405a] bg-[#101319] px-3 py-2 text-sm text-white outline-none focus:border-[#ffe600]';
export function ScreenplayEditor({
  story,
  characters,
  onClose,
  onCreate,
  onUnauthorized,
}: {
  story: SubmittedStory;
  characters: CharacterConfig[];
  onClose: () => void;
  onCreate: (ep: Episode) => void;
  onUnauthorized?: () => void;
}) {
  const [data, setData] = useState<Stored | null>(null);
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { confirm, dialog } = useConfirm();
  const key = `odlotek-screenplay-recovery-${story.id}`;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/admin/stories?action=screenplay&id=${encodeURIComponent(story.id)}`,
          { credentials: 'include', cache: 'no-store' },
        );
        if (res.status === 401) {
          onUnauthorized?.();
          return;
        }
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (
          json.draft &&
          (!cleanScreenplay(json.draft.payload) ||
            !Number.isSafeInteger(json.draft.revision) ||
            json.draft.revision < 1)
        )
          throw new Error(
            'Nieprawidłowy scenariusz w chmurze. Twoja lokalna kopia nie została nadpisana.',
          );
        const server: Stored = json.draft
          ? { revision: json.draft.revision, payload: json.draft.payload }
          : {
              revision: 0,
              payload: {
                title: story.title,
                notes: '',
                aspectRatio: '9:16',
                scenes: [blankScriptScene()],
              },
            };
        if (cancelled) return;
        setSaved(JSON.stringify(server.payload));
        let recovery: Stored | null = null;
        try {
          recovery = JSON.parse(localStorage.getItem(key) || 'null');
        } catch {}
        if (
          cleanScreenplay(recovery?.payload) &&
          recovery &&
          Number.isSafeInteger(recovery.revision) &&
          recovery.revision >= 0 &&
          JSON.stringify(recovery.payload) !== JSON.stringify(server.payload)
        ) {
          setData({ revision: recovery.revision, payload: cleanScreenplay(recovery.payload)! });
          setNotice(
            recovery.revision === server.revision
              ? 'Przywrócono niezapisane zmiany z tego urządzenia.'
              : 'Przywrócono zmiany z tego urządzenia, ale w bazie jest nowsza wersja. Skopiuj je przed odświeżeniem; zapis nie nadpisze nowszej wersji.',
          );
        } else setData(server);
      } catch (e) {
        if (!cancelled) {
          try {
            const recovery = JSON.parse(localStorage.getItem(key) || 'null');
            const payload = cleanScreenplay(recovery?.payload);
            if (
              payload &&
              Number.isSafeInteger(recovery.revision) &&
              recovery.revision >= 0
            ) {
              setData({ revision: recovery.revision, payload });
              setNotice(
                'Przywrócono kopię lokalną. Wersja w chmurze nie została sprawdzona — możesz pobrać kopię JSON.',
              );
            }
          } catch {}
        }
        if (!cancelled)
          setError(
            e instanceof Error
              ? e.message
              : 'Nie udało się wczytać scenariusza.',
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [story.id]);
  const dirty =
    !!data && (data.revision === 0 || JSON.stringify(data.payload) !== saved);
  useEffect(() => {
    if (!data || !dirty) return;
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      setNotice(
        'Nie udało się zachować kopii na urządzeniu — zapisz scenariusz przed wyjściem.',
      );
    }
  }, [data, dirty, key]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const downloadRecovery = () => {
    if (!data) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `scenariusz-${story.id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const change = (payload: Screenplay) =>
    setData((prev) => (prev ? { ...prev, payload } : prev));
  const save = async () => {
    if (!data) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/stories?action=screenplay', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: story.id, ...data }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData({ revision: json.draft.revision, payload: json.draft.payload });
      setSaved(JSON.stringify(json.draft.payload));
      try {
        localStorage.removeItem(key);
      } catch {}
      setNotice('Scenariusz zapisany prywatnie.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Błąd połączenia.');
    } finally {
      setBusy(false);
    }
  };
  const loadCloud = async () => {
    if (
      dirty &&
      !(await confirm({
        title: 'Wczytać wersję z chmury?',
        description:
          'Najpierw pobierz kopię JSON, jeśli chcesz zachować lokalne zmiany. Wczytanie zastąpi lokalny szkic, ale nie zmieni danych w chmurze.',
        confirmLabel: 'Wczytaj z chmury',
      }))
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/stories?action=screenplay&id=${encodeURIComponent(story.id)}`,
        { credentials: 'include', cache: 'no-store' },
      );
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const json = await res.json();
      const payload = cleanScreenplay(json.draft?.payload);
      if (
        !res.ok ||
        !payload ||
        !Number.isSafeInteger(json.draft?.revision) ||
        json.draft.revision < 1
      )
        throw new Error(
          json.error || 'Brak poprawnej zapisanej wersji w chmurze.',
        );
      setData({ revision: json.draft.revision, payload });
      setSaved(JSON.stringify(payload));
      setError('');
      setNotice('Wczytano wersję z chmury.');
      try {
        localStorage.removeItem(key);
      } catch {}
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Nie udało się wczytać wersji z chmury.',
      );
    } finally {
      setBusy(false);
    }
  };
  const create = async () => {
    if (!data || dirty || !data.payload.scenes.length) return;
    const ok = await confirm({
      title: 'Utworzyć odcinek ze scenariusza?',
      description:
        'Powstanie szkic do dalszego animowania. Opisy scen trafią do notatek, a oryginalna historia i scenariusz pozostaną bez zmian. Jeśli odcinek z tego scenariusza już istnieje, zostanie otwarty bez nadpisania.',
      confirmLabel: 'Otwórz w studio',
    });
    if (ok) onCreate(screenplayEpisode(story.id, data.payload, characters));
  };
  const close = async () => {
    if (
      dirty &&
      !(await confirm({
        title: 'Wrócić do historii?',
        description:
          'Masz niezapisane zmiany. Ich kopia zostanie na tym urządzeniu, ale nie będzie dostępna na innych.',
        confirmLabel: 'Wróć',
      }))
    )
      return;
    onClose();
  };
  const move = (index: number, by: number) => {
    if (!data) return;
    const scenes = [...data.payload.scenes],
      j = index + by;
    if (j < 0 || j >= scenes.length) return;
    [scenes[index], scenes[j]] = [scenes[j], scenes[index]];
    change({ ...data.payload, scenes });
  };
  return (
    <div className="mx-auto max-w-[1500px] space-y-4 px-4 py-6">
      {dialog}
      <button
        type="button"
        onClick={close}
        className="inline-flex items-center gap-2 text-sm font-bold text-slate-300"
      >
        <ArrowLeft size={16} /> Scenariusze
      </button>
      <header className="rounded-2xl border border-[#343a4c] bg-[#171b24] p-4 sm:p-6">
        <span className="text-xs font-black uppercase text-[#ffe600]">
          Prywatna pracownia
        </span>
        <h2 className="mt-1 text-2xl font-black text-white">
          Scenariusz odcinka
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Najpierw pomysł i sceny, potem animacja. To nie zmienia oryginalnego
          zgłoszenia ani publicznej listy.
        </p>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.15fr)]">
        <aside className="rounded-2xl border border-[#343a4c] bg-[#171b24] p-4 lg:sticky lg:top-4">
          <details className="lg:hidden">
            <summary className="cursor-pointer text-sm font-black text-[#7cecff]">
              Pokaż historię widza
            </summary>
            <p className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
              {story.content}
            </p>
          </details>
          <div className="hidden lg:block">
            <p className="text-xs font-black uppercase text-[#7cecff]">
              Oryginał od widza
            </p>
            <h3 className="mt-2 font-black text-white">{story.title}</h3>
            <p className="mt-3 max-h-[70vh] overflow-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
              {story.content}
            </p>
          </div>
        </aside>
        <div className="min-w-0 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wide text-[#ffe600]">
            Scenariusz do dopracowania
          </h3>
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-950 p-3 text-sm text-red-200"
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="rounded-xl bg-[#23303b] p-3 text-sm text-cyan-100"
            >
              {notice}
            </div>
          )}
          {!data ? (
            <p className="text-slate-400">
              {error ? 'Wróć i spróbuj ponownie.' : 'Wczytuję scenariusz…'}
            </p>
          ) : (
            <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
              <div className="grid gap-3 rounded-2xl border border-[#343a4c] bg-[#171b24] p-4 sm:grid-cols-2">
                <label className="text-xs font-bold text-slate-300">
                  Tytuł roboczy
                  <input
                    className={`${input} mt-1`}
                    maxLength={160}
                    value={data.payload.title}
                    onChange={(e) =>
                      change({ ...data.payload, title: e.target.value })
                    }
                  />
                </label>
                <label className="text-xs font-bold text-slate-300">
                  Format
                  <select
                    className={`${input} mt-1`}
                    value={data.payload.aspectRatio}
                    onChange={(e) =>
                      change({
                        ...data.payload,
                        aspectRatio: e.target
                          .value as Screenplay['aspectRatio'],
                      })
                    }
                  >
                    <option value="9:16">Pionowy • Short</option>
                    <option value="16:9">Poziomy • film</option>
                  </select>
                </label>
                <label className="text-xs font-bold text-slate-300 sm:col-span-2">
                  Pomysł i propozycje
                  <textarea
                    className={`${input} mt-1`}
                    rows={3}
                    maxLength={12000}
                    value={data.payload.notes}
                    onChange={(e) =>
                      change({ ...data.payload, notes: e.target.value })
                    }
                    placeholder="Kierunek, żarty, uwagi twórcy i propozycje agenta…"
                  />
                </label>
                <p className="text-xs text-slate-400 sm:col-span-2">
                  Możesz poprosić mnie tutaj w rozmowie o opracowanie konkretnej
                  historii. Propozycje zapiszę w tym prywatnym scenariuszu — nie
                  powstają automatycznie.
                </p>
              </div>
              {data.payload.scenes.map((scene, i) => (
                <section
                  key={scene.id}
                  className="space-y-3 rounded-2xl border border-[#343a4c] bg-[#171b24] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-black text-white">Scena {i + 1}</h3>
                    <div className="flex gap-1">
                      {[
                        [ArrowUp, -1, 'Przenieś wyżej'],
                        [ArrowDown, 1, 'Przenieś niżej'],
                      ].map(([Icon, dir, label]) => (
                        <button
                          key={String(label)}
                          type="button"
                          title={String(label)}
                          aria-label={String(label)}
                          onClick={() => move(i, Number(dir))}
                          disabled={
                            Number(dir) < 0
                              ? i === 0
                              : i === data.payload.scenes.length - 1
                          }
                          className="rounded-lg bg-[#292f3d] p-2 text-white disabled:opacity-30"
                        >
                          {React.createElement(Icon as typeof ArrowUp, {
                            size: 16,
                          })}
                        </button>
                      ))}
                      <button
                        type="button"
                        title="Usuń scenę"
                        aria-label="Usuń scenę"
                        onClick={async () => {
                          if (
                            await confirm({
                              title: 'Usunąć scenę?',
                              description:
                                'Zostanie usunięta tylko ze scenariusza po zapisaniu.',
                              confirmLabel: 'Usuń',
                              tone: 'danger',
                            })
                          )
                            change({
                              ...data.payload,
                              scenes: data.payload.scenes.filter(
                                (s) => s.id !== scene.id,
                              ),
                            });
                        }}
                        className="rounded-lg bg-[#292f3d] p-2 text-red-300"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <label className="block text-xs font-bold text-slate-300">
                    Co się dzieje? · miejsce, postacie, ujęcie
                    <textarea
                      className={`${input} mt-1`}
                      rows={3}
                      maxLength={5000}
                      value={scene.action}
                      onChange={(e) =>
                        change({
                          ...data.payload,
                          scenes: data.payload.scenes.map((s) =>
                            s.id === scene.id
                              ? { ...s, action: e.target.value }
                              : s,
                          ),
                        })
                      }
                      placeholder="Opisz obraz i akcję…"
                    />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                    <label className="text-xs font-bold text-slate-300">
                      Kto mówi?
                      <select
                        className={`${input} mt-1`}
                        value={scene.speaker}
                        onChange={(e) =>
                          change({
                            ...data.payload,
                            scenes: data.payload.scenes.map((s) =>
                              s.id === scene.id
                                ? { ...s, speaker: e.target.value }
                                : s,
                            ),
                          })
                        }
                      >
                        <option value="narrator">Narrator / cisza</option>
                        {characters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-bold text-slate-300">
                      Kwestia
                      <textarea
                        className={`${input} mt-1`}
                        rows={2}
                        maxLength={5000}
                        value={scene.dialogue}
                        onChange={(e) =>
                          change({
                            ...data.payload,
                            scenes: data.payload.scenes.map((s) =>
                              s.id === scene.id
                                ? { ...s, dialogue: e.target.value }
                                : s,
                            ),
                          })
                        }
                        placeholder="Co mówi postać? Puste = bez słów."
                      />
                    </label>
                  </div>
                  <label className="block text-xs font-bold text-slate-300">
                    Notatki i propozycje do sceny
                    <textarea
                      className={`${input} mt-1`}
                      rows={2}
                      maxLength={5000}
                      value={scene.notes}
                      onChange={(e) =>
                        change({
                          ...data.payload,
                          scenes: data.payload.scenes.map((s) =>
                            s.id === scene.id
                              ? { ...s, notes: e.target.value }
                              : s,
                          ),
                        })
                      }
                      placeholder="Reakcja, pauza, alternatywny żart…"
                    />
                  </label>
                </section>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadRecovery}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#536074] px-4 py-3 text-sm font-bold text-white"
                >
                  <Download size={17} /> Pobierz kopię JSON
                </button>
                <button
                  type="button"
                  onClick={loadCloud}
                  className="rounded-xl border border-[#536074] px-4 py-3 text-sm font-bold text-white"
                >
                  Wczytaj z chmury
                </button>
                <button
                  type="button"
                  disabled={data.payload.scenes.length >= 100}
                  onClick={() =>
                    change({
                      ...data.payload,
                      scenes: [...data.payload.scenes, blankScriptScene()],
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-[#536074] px-4 py-3 text-sm font-bold text-white"
                >
                  <Plus size={17} /> Dodaj scenę
                </button>
                <button
                  type="button"
                  disabled={!dirty}
                  onClick={save}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#ffe600] px-4 py-3 text-sm font-black text-black disabled:opacity-40"
                >
                  <Save size={17} />{' '}
                  {busy
                    ? 'Zapisywanie…'
                    : dirty
                      ? 'Zapisz scenariusz'
                      : 'Zapisano'}
                </button>
                <button
                  type="button"
                  disabled={
                    dirty || !data.payload.scenes.length || data.revision === 0
                  }
                  onClick={create}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#00d8ff] px-4 py-3 text-sm font-black text-black disabled:opacity-40"
                >
                  <Film size={17} /> Utwórz animację
                </button>
              </div>
              <p className="text-xs text-slate-400">
                {dirty
                  ? 'Niezapisane zmiany — zapisz przed utworzeniem animacji.'
                  : 'Scenariusz zapisany; animację tworzysz dopiero na swoje życzenie.'}
              </p>
            </fieldset>
          )}
        </div>
      </div>
    </div>
  );
}
