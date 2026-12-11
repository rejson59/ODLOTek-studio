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

const outdir = path.resolve('tmp/idea-bank-test');
await build({ entryPoints: ['src/lib/ideaBank.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  createIdea, addIdea, updateIdea, removeIdea, filterIdeas, ideaCounts, normalizeTags,
  loadIdeas, persistIdeas, MAX_IDEAS, MAX_IDEA_TEXT,
} = await import(pathToFileURL(path.join(outdir, 'ideaBank.js')).href);

// Tagi: czyścimy, dedupujemy, limit.
assert.deepEqual(normalizeTags(' MMA , Autobus,,mma ,  '), ['mma', 'autobus']);
assert.deepEqual(normalizeTags(['A', 'a', 'B']), ['a', 'b']);
assert.equal(normalizeTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length, 8);

// Pusty pomysł nie powstaje.
assert.equal(createIdea('   '), null);
const idea = createIdea('  Menel w autobusie, który chce bilet  ', 'mma, autobus', 1700000000000);
assert.equal(idea.text, 'Menel w autobusie, który chce bilet');
assert.equal(idea.status, 'idea');
assert.deepEqual(idea.tags, ['mma', 'autobus']);

// Bardzo długi tekst jest przycinany.
assert.equal(createIdea('x'.repeat(999)).text.length, MAX_IDEA_TEXT);

// Dodawanie: najnowszy na górze, limit listy.
let list = [];
for (let i = 0; i < MAX_IDEAS + 3; i += 1) list = addIdea(list, createIdea(`Pomysł ${i}`, [], 1700000000000 + i));
assert.equal(list.length, MAX_IDEAS);
assert.equal(list[0].text, `Pomysł ${MAX_IDEAS + 2}`);

// Zmiana statusu i treści.
const one = [createIdea('Pomysł', 'tag', 1700000000000)];
const updated = updateIdea(one, one[0].id, { status: 'recorded', text: '  Nowa treść  ', tags: 'inny' });
assert.equal(updated[0].status, 'recorded');
assert.equal(updated[0].text, 'Nowa treść');
assert.deepEqual(updated[0].tags, ['inny']);
// Pusty tekst nie kasuje pomysłu.
assert.equal(updateIdea(one, one[0].id, { text: '   ' })[0].text, 'Pomysł');
// Nieznany status zostaje po staremu.
assert.equal(updateIdea(one, one[0].id, { status: 'bzdura' })[0].status, 'idea');

// Filtrowanie po statusie i tekście/tagu.
const many = [
  createIdea('Autobus', 'mma', 1),
  createIdea('Kebab', 'jedzenie', 2),
  createIdea('Kebab nocny', 'jedzenie,mma', 3),
];
assert.equal(filterIdeas(many, { status: 'all' }).length, 3);
assert.equal(filterIdeas(many, { query: 'kebab' }).length, 2);
assert.equal(filterIdeas(many, { query: 'mma' }).length, 2, 'tag też ma szukać');
assert.equal(filterIdeas(many, { status: 'script' }).length, 0);

// Liczniki statusów.
assert.deepEqual(ideaCounts(many), { idea: 3, script: 0, recorded: 0, published: 0 });

// Usuwanie.
assert.equal(removeIdea(many, many[0].id).length, 2);

// Pamięć: zapis/odczyt i odsiewanie śmieci.
store.clear();
persistIdeas(many);
assert.equal(loadIdeas().length, 3);
store.set('odlotek.ideaBank.v1', JSON.stringify([{ text: '' }, null, { text: 'Dobry', status: 'bzdura' }]));
const cleaned = loadIdeas();
assert.equal(cleaned.length, 1);
assert.equal(cleaned[0].status, 'idea', 'nieznany status wraca do „Pomysł”');
store.set('odlotek.ideaBank.v1', 'nie-json');
assert.deepEqual(loadIdeas(), []);

console.log('Bank pomysłów: OK');
