import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createScreenplayHandler, cleanScreenplay } from '../api/_lib/screenplay.js';

const id = '00000000-0000-4000-8000-000000000001';
const payload = { title: 'Historia', notes: 'Plan', aspectRatio: '9:16', scenes: [{ id: 'one', speaker: 'odlotek', dialogue: 'Słuchajcie: pierwsza linia.\nDruga linia.', action: 'Wejście', notes: 'Pauza' }] };
assert.deepEqual(cleanScreenplay({ ...payload, secret: 'nie zapisuj' }), payload);
for (const bad of [null, [], { ...payload, scenes: [...payload.scenes, ...payload.scenes] }, { ...payload, scenes: [{ ...payload.scenes[0], id: '../x' }] }, { ...payload, title: 'x'.repeat(161) }, { ...payload, scenes: Array(101).fill(payload.scenes[0]) }]) assert.equal(cleanScreenplay(bad), null);

/** @type {any} */
let row = null;
let calls = 0;
const rest = async (route, options = {}) => {
  calls++;
  if (!options.method) return { data: row ? [row] : [], contentRange: '' };
  if (options.method === 'POST') {
    if (row) throw Object.assign(new Error('duplicate'), { status: 409 });
  } else if (!row || !route.includes(`revision=eq.${row.revision}&`)) return { data: [], contentRange: '' };
  row = { revision: options.body.revision, payload: options.body.payload };
  return { data: [row], contentRange: '' };
};
const invoke = async (handler, method, body, query = `&id=${id}`) => {
  const response = { statusCode: 0, headers: {}, body: null, setHeader(k, v) { this.headers[k] = v; }, end(v) { this.body = JSON.parse(v); } };
  await handler({ method, url: `/api/admin/stories?action=screenplay${query}`, body }, response);
  return response;
};
const deps = { verify: async () => true, configured: () => true, rest, readBody: async req => req.body };
const handler = createScreenplayHandler(deps);
const denied = await invoke(createScreenplayHandler({ ...deps, verify: async () => false }), 'PUT', { id, revision: 0, payload });
assert.equal(denied.statusCode, 401); assert.equal(calls, 0, 'brak dostępu do bazy przed autoryzacją');
assert.equal((await invoke(createScreenplayHandler({ ...deps, configured: () => false }), 'GET')).statusCode, 503);
assert.equal((await invoke(handler, 'GET', null, '&id=oops')).statusCode, 400);
assert.equal((await invoke(handler, 'GET')).body.draft, null);
assert.equal((await invoke(handler, 'PUT', { id, revision: 0, payload })).statusCode, 200);
assert.equal((await invoke(handler, 'PUT', { id, revision: 0, payload })).statusCode, 409);
assert.equal((await invoke(handler, 'PUT', { id, revision: 1, payload: { ...payload, notes: 'Nowe' } })).statusCode, 200);
assert.equal((await invoke(handler, 'PUT', { id, revision: 1, payload })).statusCode, 409);
assert.equal(row.payload.notes, 'Nowe', 'konflikt nie nadpisuje nowszej wersji');
assert.equal((await invoke(handler, 'PUT', { id, revision: -1, payload })).statusCode, 400);
assert.equal((await invoke(handler, 'DELETE')).statusCode, 405);
assert.equal((await invoke(handler, 'GET')).headers['Cache-Control'], 'no-store');
const listed = await invoke(handler, 'GET', null, ''); assert.ok(Array.isArray(listed.body.drafts));
const oversized = createScreenplayHandler({ ...deps, readBody: async () => { throw new Error('PAYLOAD_TOO_LARGE'); } });
assert.equal((await invoke(oversized, 'PUT')).statusCode, 413);
const broken = createScreenplayHandler({ ...deps, rest: async () => { throw new Error('offline'); } });
assert.equal((await invoke(broken, 'PUT', { id, revision: 2, payload })).statusCode, 500);

const outdir = path.resolve('tmp/screenplay-test');
await build({ entryPoints: ['src/lib/screenplay.ts', 'src/data/presets.ts'], outdir, bundle: true, platform: 'node', format: 'esm', splitting: true, logLevel: 'silent' });
const { screenplayEpisode } = await import(pathToFileURL(path.join(outdir, 'lib/screenplay.js')).href);
const { DEFAULT_CHARACTERS } = await import(pathToFileURL(path.join(outdir, 'data/presets.js')).href);
const before = JSON.stringify(payload);
const episode = screenplayEpisode(id, payload, DEFAULT_CHARACTERS);
assert.equal(episode.scenes.length, 1);
assert.equal(episode.scenes[0].text, payload.scenes[0].dialogue, 'konwersja nie interpretuje dwukropków i nie gubi kolejnych linii');
assert.equal(episode.scenes[0].speakerId, 'odlotek');
assert.equal(episode.scenes[0].audioId, undefined);
assert.match(episode.scenes[0].collabNote, /Wejście/);
assert.equal(episode.includeIntro, false);
assert.equal(JSON.stringify(payload), before);
assert.equal(screenplayEpisode(id, payload, DEFAULT_CHARACTERS).id, episode.id, 'ponowne otwarcie nie tworzy duplikatu');
const silent = screenplayEpisode(id, { ...payload, scenes: [{ ...payload.scenes[0], dialogue: '', speaker: 'nieznany' }] }, DEFAULT_CHARACTERS);
assert.equal(silent.scenes[0].text, ''); assert.equal(silent.scenes[0].speakerId, 'narrator');
console.log('Scenariusze: walidacja, autoryzacja, konflikty, błędy i bezstratna konwersja — OK');
