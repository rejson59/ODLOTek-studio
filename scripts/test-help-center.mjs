import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const outdir = path.resolve('tmp/help-center-test');
await build({
  entryPoints: ['src/lib/shortcuts.ts', 'src/lib/changelog.ts', 'src/lib/onboarding.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
const shortcuts = await import(pathToFileURL(path.join(outdir, 'shortcuts.js')).href);
const changelog = await import(pathToFileURL(path.join(outdir, 'changelog.js')).href);
const onboarding = await import(pathToFileURL(path.join(outdir, 'onboarding.js')).href);

// --- SKRÓTY
const { SHORTCUTS, filterShortcuts, groupShortcuts, countShortcuts, SHORTCUT_GROUPS } = shortcuts;
assert.ok(SHORTCUTS.length >= 18, 'lista ma wszystkie skróty');
assert.equal(countShortcuts(), SHORTCUTS.length, 'licznik zgodny z listą');
assert.equal(new Set(SHORTCUTS.map((s) => s.keys)).size, SHORTCUTS.length, 'brak duplikatów skrótów');
assert.ok(SHORTCUTS.every((s) => s.keys && s.description), 'każdy wpis ma skrót i opis');
assert.ok(SHORTCUT_GROUPS.every((g) => SHORTCUTS.some((s) => s.group === g.id)), 'każda grupa ma wpisy');
assert.ok(SHORTCUTS.every((s) => SHORTCUT_GROUPS.some((g) => g.id === s.group)), 'każdy wpis w znanej grupie');

assert.equal(filterShortcuts(SHORTCUTS, '').length, SHORTCUTS.length, 'pusty filtr = wszystko');
assert.equal(filterShortcuts(SHORTCUTS, 'IZOLACJA').length, 2, 'filtr po opisie (wielkie litery)');
assert.equal(filterShortcuts(SHORTCUTS, 'ctrl + z').length, 1, 'filtr po skrócie');
assert.equal(filterShortcuts(SHORTCUTS, '   ').length, SHORTCUTS.length, 'spacje ignorowane');
assert.equal(filterShortcuts(SHORTCUTS, 'nie ma takiego').length, 0, 'brak trafień');

const groups = groupShortcuts(SHORTCUTS);
assert.equal(groups.length, SHORTCUT_GROUPS.length, 'wszystkie grupy niepuste');
assert.deepEqual(groups[0].id, 'nawigacja', 'kolejność grup zachowana');
assert.equal(
  groups.reduce((sum, g) => sum + g.items.length, 0),
  SHORTCUTS.length,
  'grupowanie nic nie gubi'
);
assert.deepEqual(groupShortcuts(filterShortcuts(SHORTCUTS, 'izolacja')).map((g) => g.id), ['scena'], 'pusta grupa znika');

// --- CHANGELOG
const { CHANGELOG, latestChangelogId, unseenChangelog, hasUnseenChanges, loadChangelogSeen, persistChangelogSeen, formatChangelogDate } = changelog;
assert.ok(CHANGELOG.length >= 4, 'jest historia zmian');
assert.equal(new Set(CHANGELOG.map((e) => e.id)).size, CHANGELOG.length, 'unikalne id');
assert.ok(CHANGELOG.every((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date)), 'daty w formacie ISO');
assert.ok(CHANGELOG.every((e) => e.items.length > 0), 'każdy wpis ma punkty');
assert.equal(latestChangelogId(), CHANGELOG[0].id, 'najnowszy wpis pierwszy');

assert.equal(unseenChangelog(null).length, CHANGELOG.length, 'bez znacznika = wszystko nowe');
assert.equal(unseenChangelog(latestChangelogId()).length, 0, 'po przeczytaniu najnowszego = 0');
assert.equal(unseenChangelog(CHANGELOG[1].id).length, 1, 'jeden nowszy wpis');
assert.equal(unseenChangelog(CHANGELOG[CHANGELOG.length - 1].id).length, CHANGELOG.length - 1, 'najstarszy widziany');
assert.equal(unseenChangelog('nieznany-id').length, CHANGELOG.length, 'nieznany znacznik = wszystko nowe');

assert.equal(hasUnseenChanges(null), true, 'są nowości');
assert.equal(hasUnseenChanges(latestChangelogId()), false, 'brak nowości');
assert.equal(loadChangelogSeen(), null, 'brak znacznika w storage');
persistChangelogSeen(CHANGELOG[1].id);
assert.equal(loadChangelogSeen(), CHANGELOG[1].id, 'znacznik zapisany');
assert.equal(formatChangelogDate('2026-12-11'), '11 grudnia 2026', 'data po polsku');
assert.equal(formatChangelogDate('2026-01-05'), '5 stycznia 2026', 'bez wiodącego zera');
assert.equal(formatChangelogDate('bzdura'), 'bzdura', 'zły format przepuszczony bez zmian');

// --- TUTORIAL
const {
  TUTORIAL_STEPS,
  TUTORIAL_VERSION,
  EMPTY_TUTORIAL_STATE,
  loadTutorialState,
  persistTutorialState,
  shouldAutoStart,
  startTutorial,
  finishTutorial,
  skipTutorial,
  stepIndex,
  tutorialProgress,
  currentStep,
} = onboarding;
assert.ok(TUTORIAL_STEPS.length >= 5, 'przewodnik ma kroki');
assert.equal(new Set(TUTORIAL_STEPS.map((s) => s.id)).size, TUTORIAL_STEPS.length, 'unikalne kroki');
assert.ok(TUTORIAL_STEPS.every((s) => s.title && s.body), 'każdy krok ma treść');
assert.deepEqual(loadTutorialState(), EMPTY_TUTORIAL_STATE, 'czysty start');
assert.equal(shouldAutoStart(EMPTY_TUTORIAL_STATE), true, 'nowy użytkownik dostaje tutorial');

const started = startTutorial();
assert.equal(started.step, 0, 'start od pierwszego kroku');
assert.equal(started.done, false, 'tutorial otwarty');
assert.equal(shouldAutoStart(started), false, 'nie startuje drugi raz w tej samej wersji');

const finished = finishTutorial();
assert.equal(finished.done, true, 'ukończony');
assert.equal(finished.version, TUTORIAL_VERSION, 'wersja zapisana');
assert.equal(shouldAutoStart(finished), false, 'ukończony nie wraca');
assert.equal(skipTutorial().done, true, 'pominięty tez nie wraca');
assert.equal(shouldAutoStart(persistTutorialState({ version: TUTORIAL_VERSION - 1, step: 2, done: true })), true, 'stara wersja startuje ponownie');

assert.equal(persistTutorialState({ version: 1, step: 99, done: false }).step, TUTORIAL_STEPS.length - 1, 'krok przycięty do zakresu');
assert.equal(persistTutorialState({ version: 1, step: -5, done: false }).step, 0, 'ujemny krok przycięty');
assert.equal(loadTutorialState().step, 0, 'stan wczytany ze storage (po ujemnym kroku)');
persistTutorialState({ version: 1, step: 3, done: false });
assert.equal(loadTutorialState().step, 3, 'bieżący krok zapisany');

store.set('odlotek.tutorial.v1', 'nie-json');
assert.deepEqual(loadTutorialState(), EMPTY_TUTORIAL_STATE, 'zepsuty JSON nie wywala');

assert.equal(stepIndex(0, 1), 1, 'krok dalej');
assert.equal(stepIndex(0, -1), 0, 'nie wychodzi przed pierwszy');
assert.equal(stepIndex(TUTORIAL_STEPS.length - 1, 1), TUTORIAL_STEPS.length - 1, 'nie wychodzi za ostatni');
assert.equal(stepIndex(2, 1, 3), 2, 'respektuje własne total');
assert.ok(Math.abs(tutorialProgress(0) - 1 / TUTORIAL_STEPS.length) < 1e-9, 'postęp pierwszego kroku');
assert.equal(tutorialProgress(TUTORIAL_STEPS.length - 1), 1, 'ostatni krok = 100%');
assert.equal(tutorialProgress(0, 1), 1, 'jeden krok = 100%');
assert.equal(currentStep({ version: 1, step: 3, done: false }).id, TUTORIAL_STEPS[3].id, 'bieżący krok');
assert.equal(currentStep({ version: 1, step: 99, done: false }), null, 'krok poza zakresem = null');

console.log('Centrum pomocy (skróty, co nowego, przewodnik): OK');
