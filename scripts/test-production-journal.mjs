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

const outdir = path.resolve('tmp/production-journal-test');
await build({ entryPoints: ['src/lib/productionJournal.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  JOURNAL_STEPS,
  toggleJournalStep,
  setJournalSteps,
  journalProgress,
  autoDetectSteps,
  loadJournal,
  persistJournal,
  mostIncompleteEpisodeIds,
} = await import(pathToFileURL(path.join(outdir, 'productionJournal.js')).href);

assert.equal(JOURNAL_STEPS.length, 6);
assert.deepEqual(JOURNAL_STEPS.map((s) => s.id), ['script', 'voice', 'staging', 'thumbnail', 'description', 'published']);

// Pusty stan = 0%.
assert.deepEqual(journalProgress({}, 'ep-1'), { done: 0, total: 6, pct: 0 });

// Zaznaczanie i odznaczanie.
let state = toggleJournalStep({}, 'ep-1', 'script');
assert.equal(journalProgress(state, 'ep-1').done, 1);
assert.equal(journalProgress(state, 'ep-1').pct, 17);
state = toggleJournalStep(state, 'ep-1', 'script');
assert.equal(journalProgress(state, 'ep-1').done, 0, 'drugie kliknięcie odznacza');

// Nieznany krok nie psuje stanu.
state = toggleJournalStep(state, 'ep-1', 'nie-ma-takiego');
assert.equal(journalProgress(state, 'ep-1').done, 0);

// Set nadpisuje całość i filtruje nieznane kroki.
state = setJournalSteps({}, 'ep-2', ['script', 'voice', 'nie-ma-takiego']);
assert.equal(journalProgress(state, 'ep-2').done, 2);

// Stany są per odcinek.
assert.equal(journalProgress(state, 'ep-3').done, 0);

// Auto-wykrywanie z danych odcinka.
const scene = (over = {}) => ({ id: 's', text: 'Kwestia', audioId: undefined, ...over });
const ep = (over = {}) => ({ id: 'ep-1', description: '', published: false, scenes: [scene()], ...over });
assert.deepEqual(autoDetectSteps(ep()), ['script']);
assert.deepEqual(autoDetectSteps(ep({ scenes: [scene({ audioId: 'a' })] })).sort(), ['script', 'voice'].sort());
assert.deepEqual(autoDetectSteps(ep({ scenes: [scene({ text: '' })] })), [], 'pusty tekst = brak kroku „Tekst”');
assert.ok(autoDetectSteps(ep({ description: 'x'.repeat(60) })).includes('description'));
assert.ok(autoDetectSteps(ep({ published: true })).includes('published'));
assert.ok(!autoDetectSteps(ep()).includes('thumbnail'), 'miniaturki nie zgadujemy');
assert.ok(!autoDetectSteps(ep()).includes('staging'), 'ustawienia nie zgadujemy');

// Pamięć: zapis, odczyt, odsiewanie śmieci.
store.clear();
persistJournal(setJournalSteps({}, 'ep-9', ['script', 'thumbnail']));
const loaded = loadJournal();
assert.equal(journalProgress(loaded, 'ep-9').done, 2);
store.set('odlotek.productionJournal.v1', 'nie-json');
assert.deepEqual(loadJournal(), {});
store.set('odlotek.productionJournal.v1', JSON.stringify({ epX: { done: { script: true, hacked: true } }, epY: 'bzdura' }));
const partial = loadJournal();
assert.equal(journalProgress(partial, 'epX').done, 1, 'nieznane kroki mają być odsiane');
assert.equal(partial.epY, undefined);

// Sortowanie najbardziej zaniedbanych odcinków.
const eps = [
  { id: 'a', published: false },
  { id: 'b', published: false },
  { id: 'c', published: true },
];
const ordered = mostIncompleteEpisodeIds({ a: { done: { script: true, voice: true }, updatedAt: 1 } }, eps, 2);
assert.deepEqual(ordered, ['b', 'a'], 'brak wpisu = 0%, wydane odcinki pomijamy');

console.log('Dziennik produkcji: OK');
