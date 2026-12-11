/**
 * Opcjonalny tutorial (#pomoc).
 *
 * Nie blokuje studia i nie wraca po każdym wejściu: startuje raz (na pierwszym
 * otwarciu albo po podniesieniu `TUTORIAL_VERSION`), daje się pominąć w każdej
 * chwili, a postęp jest zapisany lokalnie.
 */

export const TUTORIAL_VERSION = 1;
export const TUTORIAL_KEY = 'odlotek.tutorial.v1';

export interface TutorialStep {
  id: string;
  title: string;
  body: string;
  /** Czego szukać na ekranie — krótka wskazówka pod treścią. */
  hint?: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'episodes',
    title: '1. Odcinki to Twoja biblioteka',
    body: 'W zakładce Odcinki tworzysz scenariusze, ustawiasz serie i sezony, planujesz publikacje w kalendarzu i trzymasz linki w bibliotece publikacji.',
    hint: 'Szablon serii ustawia proporcje, napisy i obsadę dla całego sezonu naraz.',
  },
  {
    id: 'scenes',
    title: '2. Scena = kwestia + kadr',
    body: 'W Studiu każda scena ma mówiącego, obsadę w tle, rekwizyt, napis i kamerę. Wszystko da się przesunąć myszką albo strzałkami (Shift + strzałki = drobno).',
    hint: 'Klik w element kadru ustawia go jako aktywny — potem strzałki ruszają właśnie nim.',
  },
  {
    id: 'recording',
    title: '3. Nagrywanie i cisza',
    body: 'Mikrofon nagrywa do wybranej sceny (R). Przycisk „Cisza" przycina puste fragmenty na starcie i końcu, a „Auto lip-sync" liczy ruch ust z nagrania.',
    hint: 'Bez mikrofonu działa tryb demo — postacie mówią, a usta ruszają się z tekstu.',
  },
  {
    id: 'isolation',
    title: '4. Izolacja, gdy scena jest gęsta',
    body: 'Gdy w kadrze jest tłok, włącz izolację (I): wszystko poza wybranym elementem przygasa, więc łatwo trafić w tego jednego gościa. Shift + I przełącza na kolejny element.',
    hint: 'Izolacja nic nie zmienia w odcinku — to tylko sposób patrzenia w edytorze.',
  },
  {
    id: 'checks',
    title: '5. Kontrola jakości i tempo',
    body: 'Panel Kontroli jakości zbiera braki (puste sceny, przestery) i osobno podpowiada tempo: hook, dłużyzny, przestoje. Klik w uwagę przenosi do sceny.',
    hint: 'Retencja to podpowiedzi, nie blokada eksportu.',
  },
  {
    id: 'shortcuts',
    title: '6. Skróty i pomoc',
    body: 'Ctrl/Cmd + K otwiera paletę poleceń, „?" centrum pomocy ze skrótami, przewodnikiem i listą zmian. Wszystko można w każdej chwili zamknąć.',
    hint: 'Ten przewodnik włączysz ponownie z centrum pomocy.',
  },
];

export interface TutorialState {
  version: number;
  step: number;
  done: boolean;
}

export const EMPTY_TUTORIAL_STATE: TutorialState = { version: 0, step: 0, done: false };

export function loadTutorialState(): TutorialState {
  try {
    const raw = localStorage.getItem(TUTORIAL_KEY);
    if (!raw) return { ...EMPTY_TUTORIAL_STATE };
    const parsed = JSON.parse(raw) as Partial<TutorialState>;
    return normalizeTutorialState(parsed);
  } catch {
    return { ...EMPTY_TUTORIAL_STATE };
  }
}

export function normalizeTutorialState(raw: Partial<TutorialState> | null | undefined): TutorialState {
  const version = Number(raw?.version) || 0;
  const step = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Math.floor(Number(raw?.step) || 0)));
  const done = Boolean(raw?.done);
  return { version, step, done };
}

export function persistTutorialState(state: TutorialState): TutorialState {
  const safe = normalizeTutorialState(state);
  try {
    localStorage.setItem(TUTORIAL_KEY, JSON.stringify(safe));
  } catch {
    /* brak miejsca — tutorial po prostu pokaże się jeszcze raz */
  }
  return safe;
}

/** Tutorial startuje tylko raz na wersję i tylko gdy nie jest wyłączony. */
export function shouldAutoStart(state: TutorialState): boolean {
  // Nowa wersja przewodnika pokazuje się jeszcze raz, nawet po ukończeniu starej.
  return state.version < TUTORIAL_VERSION;
}

export function startTutorial(): TutorialState {
  return persistTutorialState({ version: TUTORIAL_VERSION, step: 0, done: false });
}

export function finishTutorial(): TutorialState {
  return persistTutorialState({ version: TUTORIAL_VERSION, step: TUTORIAL_STEPS.length - 1, done: true });
}

export function skipTutorial(): TutorialState {
  return persistTutorialState({ version: TUTORIAL_VERSION, step: 0, done: true });
}

/** Krok w przód/tył bez wychodzenia poza zakres; -1 z pierwszego zostaje na pierwszym. */
export function stepIndex(current: number, direction: 1 | -1, total = TUTORIAL_STEPS.length): number {
  const last = Math.max(0, total - 1);
  return Math.max(0, Math.min(last, current + direction));
}

/** Postęp 0..1 — do paska pod tytułem. */
export function tutorialProgress(step: number, total = TUTORIAL_STEPS.length): number {
  if (total <= 1) return 1;
  return Math.max(0, Math.min(1, (step + 1) / total));
}

export function currentStep(state: TutorialState): TutorialStep | null {
  return TUTORIAL_STEPS[state.step] ?? null;
}
