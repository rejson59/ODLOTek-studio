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

const outdir = path.resolve('tmp/cloud-presets-test');
await build({ entryPoints: ['src/lib/cloudPresets.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  mergeById,
  countAdded,
  collectLocalPresets,
  persistBundle,
  summarizeBundle,
  describeBundle,
  fetchCloudPresets,
  saveCloudPresets,
  pullAndMergeCloudPresets,
  CLOUD_PRESETS_ENDPOINT,
} = await import(pathToFileURL(path.join(outdir, 'cloudPresets.js')).href);

// --- scalanie
const local = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const remote = [{ id: 'b', name: 'B-remote' }, { id: 'c', name: 'C' }];
const merged = mergeById(local, remote);
assert.deepEqual(merged.map((p) => p.id), ['a', 'b', 'c'], 'dokłada brakujące');
assert.equal(merged[1].name, 'B', 'lokalny ma pierwszeństwo przy tym samym id');
assert.deepEqual(mergeById([], remote).map((p) => p.id), ['b', 'c'], 'pusty lokalny = wszystkie zdalne');
assert.deepEqual(mergeById(local, []).map((p) => p.id), ['a', 'b'], 'pusty zdalny = lokalne');
assert.deepEqual(mergeById(local, [{ name: 'bez id' }, null]).map((p) => p.id), ['a', 'b'], 'wpisy bez id odsiane');
assert.equal(countAdded(local, merged), 1, 'dodano jeden preset');
assert.equal(countAdded(local, local), 0, 'nic nie dodano');

// --- zbieranie lokalnych
const collected = collectLocalPresets();
assert.deepEqual(Object.keys(collected).sort(), ['series', 'staging', 'voice'], 'trzy sekcje');
assert.deepEqual(collected.staging, [], 'puste bez zapisanych');
assert.deepEqual(summarizeBundle(collected), { staging: 0, voice: 0, series: 0 }, 'podsumowanie puste');
assert.equal(describeBundle(summarizeBundle(collected)), 'Brak presetów', 'opis pustego');

// --- zapis lokalny
const bundle = {
  staging: [{ id: 's1', name: 'ławka', createdAt: 1, cast: [], speaker: { slot: 'center', scale: 1 } }],
  voice: [{ id: 'v1', name: 'nosowy', createdAt: 1, effects: { presetId: 'original' } }],
  series: [{ id: 'se1', name: 'MENEL', createdAt: 1, defaults: { aspectRatio: '9:16' } }],
};
persistBundle(bundle);
const after = collectLocalPresets();
assert.equal(after.staging.length, 1, 'ustawienia zapisane');
assert.equal(after.voice.length, 1, 'brzmienia zapisane');
assert.equal(after.series.length, 1, 'serie zapisane');
assert.equal(describeBundle(summarizeBundle(after)), '1 ustawień · 1 brzmień · 1 serii', 'opis zestawu');

// --- fetch: 401 ma czytelny komunikat
globalThis.fetch = /** @type {typeof globalThis.fetch} */ (
  async () => new Response(JSON.stringify({ error: 'Brak autoryzacji' }), { status: 401 })
);
await assert.rejects(() => fetchCloudPresets(), /Zaloguj się do studia/, '401 daje czytelny błąd');
await assert.rejects(() => saveCloudPresets(bundle), /Zaloguj się do studia/, 'zapis też');

// --- fetch: sukces
globalThis.fetch = /** @type {typeof globalThis.fetch} */ (async (url, init) => {
  assert.equal(url, CLOUD_PRESETS_ENDPOINT, 'właściwy endpoint');
  if (!init || init.method === 'GET') {
    return new Response(JSON.stringify({ updatedAt: '2026-12-11T10:00:00Z', presets: { staging: [{ id: 's2', name: 'nowe', createdAt: 2, cast: [], speaker: { slot: 'center', scale: 1 } }], voice: [], series: [] } }), { status: 200 });
  }
  const body = JSON.parse(String(init?.body));
  assert.ok(body.presets, 'wysyłamy sekcje presetów');
  return new Response(JSON.stringify({ ok: true, counts: { staging: 1, voice: 1, series: 1 } }), { status: 200 });
});
const remoteState = await fetchCloudPresets();
assert.equal(remoteState.updatedAt, '2026-12-11T10:00:00Z', 'data z chmury');
assert.equal(remoteState.staging.length, 1, 'sekcje odczytane');
assert.deepEqual(remoteState.voice, [], 'pusta sekcja = pusta tablica');

const saveCounts = await saveCloudPresets(bundle);
assert.deepEqual(saveCounts, { staging: 1, voice: 1, series: 1 }, 'zapis zwraca liczby');

// --- pull + merge zapisuje lokalnie
const pullSummary = await pullAndMergeCloudPresets();
assert.equal(pullSummary.staging, 2, 'doszło zdalne ustawienie');
assert.equal(pullSummary.voice, 1, 'brzmienie bez zmian');
assert.equal(pullSummary.series, 1, 'seria bez zmian');
assert.equal(collectLocalPresets().staging.length, 2, 'scalony wynik zapisany lokalnie');

// --- błąd serwera
globalThis.fetch = /** @type {typeof globalThis.fetch} */ (
  async () => new Response(JSON.stringify({ error: 'Supabase nie jest skonfigurowane.' }), { status: 503 })
);
await assert.rejects(() => fetchCloudPresets(), /Supabase nie jest skonfigurowane/, 'błąd serwera przekazany');

// --- 404 = zaległe wdrożenie (desktop proxuje /api do produkcji)
globalThis.fetch = /** @type {typeof globalThis.fetch} */ (
  async () => new Response('<!doctype html><h1>404 Not Found</h1>', { status: 404 })
);
await assert.rejects(() => fetchCloudPresets(), /wdrożenie jest zaległe/i, '404 daje podpowiedź o wdrożeniu');
await assert.rejects(() => saveCloudPresets(bundle), /wdrożenie jest zaległe/i, 'zapis też');

// --- nie-JSON nie wywala
globalThis.fetch = /** @type {typeof globalThis.fetch} */ (
  async () => new Response('<html>502</html>', { status: 502 })
);
await assert.rejects(() => fetchCloudPresets(), /502/, 'nie-JSON daje błąd z kodem');

console.log('Presety w chmurze: OK');
