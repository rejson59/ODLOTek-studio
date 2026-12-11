import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/scene-selection-test');
await build({ entryPoints: ['src/lib/sceneSelection.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  toggleSelected,
  selectRange,
  pruneSelection,
  selectAll,
  clearSelection,
  bulkPatch,
  removeSelected,
  moveSelected,
  selectionStats,
  describeSelection,
} = await import(pathToFileURL(path.join(outdir, 'sceneSelection.js')).href);

const scenes = [
  { id: 'a', durationSec: 2, pauseAfterSec: 0, audioId: 'x' },
  { id: 'b', durationSec: 3, pauseAfterSec: 0.5 },
  { id: 'c', durationSec: 4, pauseAfterSec: 0, locked: true },
  { id: 'd', durationSec: 1, pauseAfterSec: 0 },
];
const ids = scenes.map((s) => s.id);

// --- togglowanie
assert.deepEqual(toggleSelected([], 'a'), ['a'], 'dodaje');
assert.deepEqual(toggleSelected(['a'], 'a'), [], 'zdejmuje');
assert.deepEqual(toggleSelected(['a'], ''), ['a'], 'puste id ignorowane');
assert.deepEqual(toggleSelected(['a', 'b'], 'c'), ['a', 'b', 'c'], 'dodaje kolejne');

// --- zakres
assert.deepEqual(selectRange([], ids, 'a', 'c'), ['a', 'b', 'c'], 'zakres w przód');
assert.deepEqual(selectRange([], ids, 'c', 'a'), ['a', 'b', 'c'], 'zakres w tył');
assert.deepEqual(selectRange(['d'], ids, 'a', 'b'), ['d', 'a', 'b'], 'dołącza do istniejącego');
assert.deepEqual(selectRange([], ids, null, 'b'), ['b'], 'bez kotwicy = jedno');
assert.deepEqual(selectRange([], ids, 'a', 'brak'), [], 'nieznane id nic nie zmienia');

assert.deepEqual(pruneSelection(['a', 'zz', 'c'], ids), ['a', 'c'], 'sieroty odsiane');
assert.deepEqual(selectAll(ids), ids, 'zaznacz wszystko');
assert.deepEqual(clearSelection(), [], 'czyści');

// --- masowy patch
const patched = bulkPatch(scenes, ['a', 'b', 'c'], { emotion: 'angry' });
assert.equal(patched.changed, 2, 'zablokowana pominięta');
assert.equal(patched.skipped, 1, 'jedna pominięta');
assert.equal(patched.scenes[0].emotion, 'angry', 'patch na pierwszej');
assert.equal(patched.scenes[2].emotion, undefined, 'zablokowana nietknięta');
const forced = bulkPatch(scenes, ['c'], { emotion: 'chill' }, { includeLocked: true });
assert.equal(forced.changed, 1, 'z includeLocked kłódka nie blokuje');
assert.equal(forced.scenes[2].emotion, 'chill', 'patch przeszedł');
const empty = bulkPatch(scenes, [], { emotion: 'chill' });
assert.equal(empty.changed, 0, 'puste zaznaczenie nic nie zmienia');

// --- usuwanie
const removed = removeSelected(scenes, ['a', 'c']);
assert.equal(removed.removed, 2, 'dwie usunięte');
assert.deepEqual(removed.scenes.map((s) => s.id), ['b', 'd'], 'zostały pozostałe');
assert.equal(removeSelected([scenes[0]], ['a']).blocked, true, 'nie usuwa ostatniej sceny');
assert.equal(removeSelected(scenes, []).removed, 0, 'puste zaznaczenie nic nie usuwa');
assert.equal(removeSelected([scenes[0], scenes[1]], ['a', 'b']).blocked, true, 'wszystkie zaznaczone = blokada');

// --- przesuwanie
const moved = moveSelected(scenes, ['b'], -1);
assert.deepEqual(moved.map((s) => s.id), ['b', 'a', 'c', 'd'], 'w górę');
const movedDown = moveSelected(scenes, ['a'], 1);
assert.deepEqual(movedDown.map((s) => s.id), ['b', 'a', 'c', 'd'], 'w dół');
const group = moveSelected(scenes, ['b', 'c'], -1);
assert.deepEqual(group.map((s) => s.id), ['b', 'c', 'a', 'd'], 'grupa trzyma kolejność');
assert.deepEqual(moveSelected(scenes, [], 1).map((s) => s.id), ids, 'puste zaznaczenie = bez zmian');
assert.deepEqual(moveSelected(scenes, ['a'], -1).map((s) => s.id), ids, 'nie wychodzi przed początek');

// --- statystyki
const stats = selectionStats(scenes, ['a', 'b', 'c']);
assert.equal(stats.count, 3, 'trzy sceny');
assert.equal(stats.durationSec, 9.5, 'suma czasu (2 + 3.5 + 4)');
assert.equal(stats.recorded, 1, 'jedna z głosem');
assert.equal(stats.locked, 1, 'jedna zamknięta');
assert.equal(selectionStats(scenes, []).count, 0, 'puste = zero');
assert.match(describeSelection(stats), /3 sceny · 9,5 s · 1 z głosem/, 'opis paska');
assert.match(describeSelection(selectionStats(scenes, ['c'])), /1 scena/, 'liczba pojedyncza');
assert.equal(describeSelection(selectionStats(scenes, [])), 'Nic nie zaznaczono', 'pusty opis');

console.log('Wielokrotny wybór scen: OK');
