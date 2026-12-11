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

const outdir = path.resolve('tmp/version-history-test');
await build({ entryPoints: ['src/lib/versionHistory.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  createSnapshot,
  addSnapshot,
  removeSnapshot,
  snapshotsForEpisode,
  restoreSnapshot,
  renameSnapshot,
  diffEpisodes,
  describeDiff,
  loadHistory,
  persistHistory,
  VERSION_HISTORY_KEY,
  MAX_SNAPSHOTS_PER_EPISODE,
  MAX_LABEL,
} = await import(pathToFileURL(path.join(outdir, 'versionHistory.js')).href);

const scene = (id, text, extra = {}) => ({
  id,
  speakerId: 'odlotek',
  text,
  durationSec: 3,
  pauseAfterSec: 0,
  extras: [],
  emotion: 'deadpan',
  armPose: 'idle',
  speakerSlot: 'center',
  speakerFlipX: false,
  speakerScale: 1,
  background: 'room-zabka-night',
  camera: 'static',
  overlay: 'none',
  voiceEffects: {},
  ...extra,
});

const ep = (id, title, scenes) => ({
  id,
  title,
  description: '',
  aspectRatio: '9:16',
  subtitleStyle: 'classic',
  bgmId: 'none',
  bgmVolume: 0.2,
  bgmDucking: true,
  boilEnabled: true,
  includeIntro: false,
  includeOutro: false,
  outroText: '',
  demoVoiceMode: 'babble',
  updatedAt: 1,
  scenes,
});

// --- migawka
const base = ep('e1', 'Menel i bilet', [scene('s1', 'Menel'), scene('s2', 'Szef', { audioId: 'a1' })]);
const snap = createSnapshot(base, '  Przed przepisaniem  ', 1000);
assert.equal(snap.label, 'Przed przepisaniem', 'etykieta przycięta');
assert.equal(snap.episodeId, 'e1', 'id odcinka zapisane');
assert.equal(snap.sceneCount, 2, 'liczba scen');
assert.equal(snap.recordedCount, 1, 'liczba nagrań');
assert.notEqual(snap.episode, base, 'migawka to kopia');
assert.equal(createSnapshot(base, '').label, 'Wersja robocza', 'pusta etykieta ma fallback');
assert.equal(createSnapshot(base, 'x'.repeat(80)).label.length, MAX_LABEL, 'etykieta w limicie');

// --- dodawanie i deduplikacja
let list = addSnapshot([], snap);
assert.equal(list.length, 1, 'pierwsza migawka dodana');
const same = createSnapshot(base, 'Ta sama treść', 2000);
list = addSnapshot(list, same);
assert.equal(list.length, 1, 'identyczna treść nie dubluje');
assert.equal(list[0].label, 'Ta sama treść', 'ale aktualizuje etykietę');

const changed = ep('e1', 'Menel i bilet', [scene('s1', 'Menel i bilet'), scene('s2', 'Szef')]);
list = addSnapshot(list, createSnapshot(changed, 'Nowa wersja', 3000));
assert.equal(list.length, 2, 'zmiana treści tworzy nową migawkę');
assert.equal(list[0].label, 'Nowa wersja', 'nowa na początku (najnowsza)');

// --- przycinanie per odcinek
let many = [];
for (let i = 0; i < MAX_SNAPSHOTS_PER_EPISODE + 4; i += 1) {
  many = addSnapshot(many, createSnapshot(ep('e1', `wersja ${i}`, [scene('s1', `tekst ${i}`)]), `w${i}`, 10000 + i));
}
assert.equal(many.length, MAX_SNAPSHOTS_PER_EPISODE, 'limit migawek na odcinek');

// --- przywracanie
const restored = restoreSnapshot(snap, 9999);
assert.equal(restored.title, 'Menel i bilet', 'tytuł przywrócony');
assert.equal(restored.updatedAt, 9999, 'nowy updatedAt wymusza zapis');
assert.equal(restored.scenes.length, 2, 'sceny przywrócone');
restored.scenes[0].text = 'ZMIENIONE';
assert.equal(snap.episode.scenes[0].text, 'Menel', 'edycja po przywróceniu nie psuje migawki');

// --- lista, usuwanie, zmiana nazwy
const forE1 = snapshotsForEpisode(list, 'e1');
assert.equal(forE1.length, 2, 'migawki odcinka');
assert.deepEqual(snapshotsForEpisode(list, 'e2'), [], 'inny odcinek = pusto');
assert.equal(removeSnapshot(list, snap.id).length, 1, 'usuwanie po id');
assert.equal(renameSnapshot(list, snap.id, 'Stara wersja').find((s) => s.id === snap.id).label, 'Stara wersja', 'zmiana etykiety');
assert.equal(renameSnapshot(list, snap.id, '   ').length, 2, 'pusta etykieta nie kasuje wpisu');

// --- różnice
const d1 = diffEpisodes(base, changed);
assert.equal(d1.textChanged, true, 'wykrywa zmianę tekstu');
assert.equal(d1.scenesAdded, 0, 'brak dodanych scen');
assert.match(describeDiff(d1), /zmienionych/, 'opis różnic');

const withNewScene = ep('e1', 'Menel i bilet', [...base.scenes, scene('s3', 'Nowa')]);
const d2 = diffEpisodes(base, withNewScene);
assert.equal(d2.scenesAdded, 1, 'dodana scena policzona');
const removedScene = ep('e1', 'Menel i bilet', [base.scenes[0]]);
assert.equal(diffEpisodes(base, removedScene).scenesRemoved, 1, 'usunięta scena policzona');
assert.match(describeDiff(diffEpisodes(base, base)), /Bez zmian/, 'brak zmian = czytelny opis');

// --- trwałość
persistHistory(list);
assert.ok(store.get(VERSION_HISTORY_KEY), 'klucz zapisany');
assert.equal(loadHistory().length, 2, 'odczyt tej samej liczby');
store.set(VERSION_HISTORY_KEY, 'nie-json');
assert.deepEqual(loadHistory(), [], 'śmieci = pusta historia');
store.set(VERSION_HISTORY_KEY, JSON.stringify([{ id: 'x', episodeId: 'e1' }, { id: 'y', episodeId: 'e1', episode: ep('e1', 'ok', []) }]));
assert.deepEqual(loadHistory().map((s) => s.id), ['y'], 'wpis bez odcinka odsiany');
store.delete(VERSION_HISTORY_KEY);
assert.deepEqual(loadHistory(), [], 'brak klucza = pusta historia');

console.log('Historia wersji: OK');
