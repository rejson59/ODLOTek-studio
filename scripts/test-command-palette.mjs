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

const outdir = path.resolve('tmp/command-palette-test');
await build({ entryPoints: ['src/lib/commandPalette.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  normalizeCommandText,
  scoreCommand,
  searchCommands,
  groupMatches,
  moveSelection,
  pushRecent,
  loadRecents,
  persistRecents,
  buildStudioCommands,
  COMMAND_RECENTS_KEY,
  MAX_RECENTS,
} = await import(pathToFileURL(path.join(outdir, 'commandPalette.js')).href);

const commands = [
  { id: 'a', label: 'Zablokuj scenę', group: 'Scena', keywords: ['lock'] },
  { id: 'b', label: 'Eksportuj MP4', group: 'Odcinek', keywords: ['export', 'render'] },
  { id: 'c', label: 'Głośność i brzmienie', group: 'Widok', keywords: ['loudness', 'voice'] },
  { id: 'd', label: 'Usuń scenę', group: 'Scena', keywords: ['delete'], disabled: true },
];

// --- normalizacja
assert.equal(normalizeCommandText('  Głośność   GŁOSU '), 'glosnosc glosu', 'bez ogonków i zbitych spacji');
assert.equal(normalizeCommandText(''), '', 'puste = puste');

// --- oceny
assert.equal(scoreCommand(commands[0], ''), 1, 'puste zapytanie pasuje do wszystkiego');
assert.ok(scoreCommand(commands[0], 'zablokuj') > scoreCommand(commands[0], 'scen'), 'prefiks etykiety bije słabsze trafienie');
assert.ok(scoreCommand(commands[1], 'eksport') > 0, 'prefiks działa');
assert.ok(scoreCommand(commands[2], 'glosnosc') > 0, 'polskie znaki nie przeszkadzają');
assert.ok(scoreCommand(commands[1], 'render') > 0, 'synonim (keyword) działa');
assert.ok(scoreCommand(commands[1], 'xyz') === 0, 'brak trafienia = 0');
assert.ok(scoreCommand(commands[1], 'emp4') > 0, 'subsequence łapie „emp4” w „eksportuj mp4”');

// --- wyszukiwanie
const found = searchCommands(commands, 'scen');
assert.ok(found.length >= 2, 'kilka trafień');
assert.ok(found.every((m) => m.score > 0), 'same trafienia');
assert.equal(found[0].command.group, 'Scena', 'najlepsze trafienie z właściwej grupy');
const limited = searchCommands(commands, '', { limit: 2 });
assert.equal(limited.length, 2, 'limit działa');
const noDisabled = searchCommands(commands, '', { includeDisabled: false });
assert.ok(noDisabled.every((m) => !m.command.disabled), 'wyłączone pomijane');
const all = searchCommands(commands, '');
assert.ok(all.some((m) => m.command.disabled), 'wyłączone widoczne domyślnie');
assert.ok(searchCommands(commands, 'zzz').length === 0, 'brak wyników');

// --- boost ostatnio używanych
const withRecent = searchCommands(commands, 'scen', { recents: ['d'] });
assert.equal(withRecent[0].command.id, 'd', 'ostatnio używane idzie wyżej');
const recentA = searchCommands(commands, 'scen', { recents: ['a'] });
assert.equal(recentA[0].command.id, 'a', 'inne recents przestawiają kolejność');

// --- grupowanie
const grouped = groupMatches(searchCommands(commands, 'scen'));
assert.ok(grouped.length >= 1, 'są grupy');
assert.equal(grouped[0].group, 'Scena', 'grupa pierwszego trafienia');
assert.ok(grouped.every((g) => g.items.length > 0), 'puste grupy nie istnieją');
const groupsInOrder = grouped.map((g) => g.group);
assert.deepEqual(groupsInOrder, [...new Set(groupsInOrder)], 'grupy bez duplikatów');

// --- nawigacja
assert.equal(moveSelection(0, 1, 3), 1, 'w dół');
assert.equal(moveSelection(2, 1, 3), 0, 'zawija w dół');
assert.equal(moveSelection(0, -1, 3), 2, 'zawija w górę');
assert.equal(moveSelection(0, 1, 0), 0, 'pusta lista = 0');

// --- ostatnio używane
let recents = pushRecent([], 'a');
assert.deepEqual(recents, ['a'], 'pierwszy wpis');
recents = pushRecent(recents, 'b');
assert.deepEqual(recents, ['b', 'a'], 'nowy na początku');
recents = pushRecent(recents, 'a');
assert.deepEqual(recents, ['a', 'b'], 'bez duplikatów, przenosi na górę');
assert.deepEqual(pushRecent(recents, ''), recents, 'puste id ignorowane');
let many = [];
for (let i = 0; i < MAX_RECENTS + 4; i += 1) many = pushRecent(many, `c${i}`);
assert.equal(many.length, MAX_RECENTS, 'limit ostatnich');

persistRecents(recents);
assert.ok(store.get(COMMAND_RECENTS_KEY), 'klucz zapisany');
assert.deepEqual(loadRecents(), ['a', 'b'], 'odczyt zachowuje kolejność');
store.set(COMMAND_RECENTS_KEY, 'nie-json');
assert.deepEqual(loadRecents(), [], 'śmieci = pusta lista');
store.set(COMMAND_RECENTS_KEY, JSON.stringify(['x', 5, null, 'y']));
assert.deepEqual(loadRecents(), ['x', 'y'], 'nie-teksty odsiane');

// --- domyślne polecenia
const studio = buildStudioCommands();
assert.ok(studio.length >= 20, 'sensowny zestaw poleceń');
assert.equal(new Set(studio.map((c) => c.id)).size, studio.length, 'unikalne id');
assert.ok(studio.every((c) => c.label && c.group), 'każde ma etykietę i grupę');
assert.ok(studio.some((c) => c.id === 'episode.export'), 'jest eksport');
assert.ok(studio.some((c) => c.id === 'episode.qa'), 'jest kontrola jakości');
assert.ok(searchCommands(studio, 'zablokuj').length > 0, 'szukanie po polsku działa na prawdziwym zestawie');
assert.ok(searchCommands(studio, 'export').some((m) => m.command.id === 'episode.export'), 'szukanie po angielsku działa');

console.log('Paleta poleceń: OK');
