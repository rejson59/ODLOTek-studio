import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Keyboard, Sparkles, X, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CHANGELOG,
  formatChangelogDate,
  latestChangelogId,
  loadChangelogSeen,
  persistChangelogSeen,
  unseenChangelog,
} from '../lib/changelog';
import { SHORTCUTS, countShortcuts, filterShortcuts, groupShortcuts } from '../lib/shortcuts';
import {
  TUTORIAL_STEPS,
  currentStep,
  finishTutorial,
  loadTutorialState,
  shouldAutoStart,
  skipTutorial,
  startTutorial,
  stepIndex,
  tutorialProgress,
} from '../lib/onboarding';

export type HelpTab = 'guide' | 'shortcuts' | 'changelog';

interface HelpCenterProps {
  open: boolean;
  onClose: () => void;
  initialTab?: HelpTab;
  /** Pierwsze wejście: przewodnik otwiera się sam. */
  autoStart?: boolean;
}

const TABS: Array<{ id: HelpTab; label: string; icon: React.ReactNode }> = [
  { id: 'guide', label: 'Przewodnik', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'shortcuts', label: 'Skróty', icon: <Keyboard className="h-3.5 w-3.5" /> },
  { id: 'changelog', label: 'Co nowego', icon: <Sparkles className="h-3.5 w-3.5" /> },
];

/**
 * Centrum pomocy: przewodnik, skróty i historia zmian w jednym miejscu.
 * Otwiera się z „?" albo z przycisku w pasku studia.
 */
export const HelpCenter: React.FC<HelpCenterProps> = ({ open, onClose, initialTab = 'guide', autoStart = false }) => {
  const [tab, setTab] = useState<HelpTab>(initialTab);
  const [query, setQuery] = useState('');
  const [seenId, setSeenId] = useState<string | null>(() => loadChangelogSeen());
  const [tutorial, setTutorial] = useState(() => loadTutorialState());

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setSeenId(loadChangelogSeen());
    setTutorial(loadTutorialState());
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || !autoStart) return;
    if (shouldAutoStart(loadTutorialState())) {
      setTutorial(startTutorial());
      setTab('guide');
    }
  }, [open, autoStart]);

  const unseen = useMemo(() => unseenChangelog(seenId), [seenId]);
  const step = currentStep(tutorial);
  const progress = tutorialProgress(tutorial.step);
  const visibleShortcuts = useMemo(() => filterShortcuts(SHORTCUTS, query), [query]);
  const groups = useMemo(() => groupShortcuts(visibleShortcuts), [visibleShortcuts]);

  if (!open) return null;

  const markSeen = () => {
    const id = latestChangelogId();
    if (!id) return;
    persistChangelogSeen(id);
    setSeenId(id);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Centrum pomocy"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#2b3244] bg-[#12161f] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[#232a39] px-4 py-3">
          <span className="text-sm font-black text-white">Pomoc</span>
          <div className="ml-2 flex flex-wrap gap-1">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                  tab === entry.id ? 'bg-[#00d8ff] text-[#101319]' : 'bg-[#1a2030] text-slate-300 hover:text-white'
                }`}
              >
                {entry.icon}
                {entry.label}
                {entry.id === 'changelog' && unseen.length > 0 && tab !== 'changelog' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ffe600]" />
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij pomoc"
            className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4">
          {tab === 'guide' && (
            <div className="space-y-3">
              {step ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#00d8ff]">
                      Krok {tutorial.step + 1} z {TUTORIAL_STEPS.length}
                    </span>
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#1d2433]">
                      <div className="h-full rounded-full bg-[#00d8ff] transition-all" style={{ width: `${progress * 100}%` }} />
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#252c3d] bg-[#0d1119] p-3">
                    <p className="text-sm font-black text-white">{step.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{step.body}</p>
                    {step.hint && (
                      <p className="mt-2 rounded-lg bg-[#141a26] px-2 py-1.5 text-[11px] text-[#7ceeff]">💡 {step.hint}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={tutorial.step === 0}
                      onClick={() => setTutorial({ ...tutorial, step: stepIndex(tutorial.step, -1) })}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1a2030] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-[#232b3d] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Wstecz
                    </button>
                    {tutorial.step < TUTORIAL_STEPS.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setTutorial({ ...tutorial, step: stepIndex(tutorial.step, 1) })}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#00d8ff] px-3 py-1.5 text-[11px] font-black text-[#101319] hover:bg-[#5ce7ff]"
                      >
                        Dalej <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTutorial(finishTutorial());
                          onClose();
                        }}
                        className="rounded-lg bg-[#ffe600] px-3 py-1.5 text-[11px] font-black text-[#101319] hover:bg-[#fff06b]"
                      >
                        Zaczynam robić odcinki
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setTutorial(skipTutorial());
                        onClose();
                      }}
                      className="ml-auto rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-400 hover:text-white"
                    >
                      Pomiń — wrócę później
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-slate-300">Przewodnik ukończony. Możesz przejść go jeszcze raz:</p>
                  <button
                    type="button"
                    onClick={() => setTutorial(startTutorial())}
                    className="rounded-lg bg-[#00d8ff] px-3 py-1.5 text-[11px] font-black text-[#101319] hover:bg-[#5ce7ff]"
                  >
                    Uruchom przewodnik od nowa
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-3">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Szukaj w ${countShortcuts()} skrótach…`}
                className="w-full rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
              />
              {groups.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#35405a] bg-[#0d1119] px-3 py-6 text-center text-xs text-slate-500">
                  Nic nie pasuje do „{query}”.
                </p>
              ) : (
                groups.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{group.label}</p>
                    {group.items.map((entry) => (
                      <div
                        key={entry.keys}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#202636] bg-[#10131b] px-3 py-1.5"
                      >
                        <span className="text-[11.5px] text-slate-300">{entry.description}</span>
                        <kbd className="shrink-0 rounded-md border border-[#313a50] bg-[#1c2231] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#ffe600]">
                          {entry.keys}
                        </kbd>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'changelog' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <p className="text-xs text-slate-400">
                  {unseen.length > 0 ? `${unseen.length} nowych wpisów od ostatniej wizyty` : 'Wszystko przeczytane'}
                </p>
                {unseen.length > 0 && (
                  <button
                    type="button"
                    onClick={markSeen}
                    className="ml-auto rounded-lg bg-[#1a2030] px-2.5 py-1 text-[10px] font-bold text-[#7ceeff] hover:bg-[#232b3d]"
                  >
                    Oznacz jako przeczytane
                  </button>
                )}
              </div>
              {CHANGELOG.map((entry) => {
                const isNew = unseen.some((item) => item.id === entry.id);
                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl border p-3 ${
                      isNew ? 'border-[#00d8ff]/40 bg-[#0d1a20]' : 'border-[#252c3d] bg-[#0d1119]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-black text-white">{entry.title}</p>
                      {isNew && (
                        <span className="rounded-full bg-[#00d8ff]/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-[#7ceeff]">
                          nowe
                        </span>
                      )}
                      <span className="ml-auto text-[10px] font-semibold text-slate-500">{formatChangelogDate(entry.date)}</span>
                    </div>
                    <ul className="mt-1.5 space-y-0.5">
                      {entry.items.map((item) => (
                        <li key={item} className="flex gap-1.5 text-[11px] leading-snug text-slate-300">
                          <span className="text-[#00d8ff]">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HelpCenter;
