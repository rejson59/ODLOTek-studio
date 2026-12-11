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

const outdir = path.resolve('tmp/export-queue-test');
await build({ entryPoints: ['src/lib/exportQueue.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  createJob,
  addJob,
  removeJob,
  setJobStatus,
  nextJob,
  moveJob,
  queueStats,
  groupByEpisode,
  orphanJobs,
  formatJobLabel,
  loadQueue,
  persistQueue,
  EXPORT_QUEUE_KEY,
  MAX_JOBS,
} = await import(pathToFileURL(path.join(outdir, 'exportQueue.js')).href);

// --- tworzenie
assert.equal(createJob({ episodeId: '' }, 1), null, 'bez odcinka = null');
const job = createJob({ episodeId: 'e1', title: '  Menel  ', format: 'mp4', aspect: '9:16' }, 1000);
assert.equal(job.title, 'Menel', 'tytuł przycięty');
assert.equal(job.status, 'queued', 'nowe zadanie czeka');
assert.equal(job.format, 'mp4', 'format domyślny');
const autoAspect = createJob({ episodeId: 'e2', aspect: 'dziwne' }, 2000);
assert.equal(autoAspect.aspect, 'auto', 'nieznane proporcje → auto');
assert.equal(autoAspect.format, 'mp4', 'brak formatu → mp4');
assert.equal(createJob({ episodeId: 'e3', title: '' }, 3).title, 'Bez tytułu', 'brak tytułu ma fallback');

// --- dodawanie i deduplikacja
let list = addJob([], job);
assert.equal(list.length, 1, 'zadanie dodane');
assert.equal(addJob(list, createJob({ episodeId: 'e1', format: 'mp4' }, 4000)).length, 1, 'ten sam odcinek+format nie dubluje');
list = addJob(list, createJob({ episodeId: 'e1', format: 'wav' }, 5000));
assert.equal(list.length, 2, 'inny format wchodzi');
list = setJobStatus(list, list[0].id, 'done', 6000);
list = addJob(list, createJob({ episodeId: 'e1', format: 'mp4' }, 7000));
assert.equal(list.length, 3, 'po „gotowe” można dodać ponownie');

// --- statusy i następne zadanie
assert.equal(nextJob(list).id, list[1].id, 'następne jest pierwsze oczekujące');
list = setJobStatus(list, list[1].id, 'running', 8000);
assert.equal(list[1].status, 'running', 'status ustawiony');
assert.equal(list[1].updatedAt, 8000, 'updatedAt odświeżony');
const errorList = setJobStatus(list, list[1].id, 'error', 9000);
assert.equal(nextJob(errorList).id, list[1].id, 'błąd wraca do kolejki jako do powtórzenia');
assert.equal(nextJob([]), null, 'pusta kolejka = brak zadania');

// --- statystyki
const stats = queueStats(list);
assert.equal(stats.total, 3, 'łącznie 3');
assert.equal(stats.done, 1, 'jedno gotowe');
assert.equal(stats.queued, 1, 'jedno czeka');
assert.equal(stats.running, 1, 'jedno w toku');
assert.equal(stats.remaining, 2, 'pozostały 2 (kolejka + w toku)');
assert.equal(queueStats([]).remaining, 0, 'pusta kolejka nic nie zostawia');

// --- kolejność
const reordered = moveJob(list, list[2].id, -1);
assert.equal(reordered[1].id, list[2].id, 'przesunięcie w górę');
assert.equal(moveJob(list, list[0].id, -1)[0].id, list[0].id, 'nie wychodzi przed początek');
assert.equal(moveJob(list, list[2].id, 1)[2].id, list[2].id, 'nie wychodzi za koniec');
assert.equal(moveJob(list, 'brak', 1).length, list.length, 'nieznane id nie psuje listy');

// --- grupowanie i sieroty
list = addJob(list, createJob({ episodeId: 'e2', format: 'srt' }, 9500));
assert.equal(list.length, 4, 'czwarte zadanie dodane');
assert.equal(groupByEpisode(list).length, 2, 'dwa odcinki w kolejce');
assert.deepEqual(orphanJobs(list, [{ id: 'e1' }]).map((j) => j.episodeId), ['e2'], 'zadanie bez odcinka = sierota');
assert.deepEqual(orphanJobs(list, [{ id: 'e1' }, { id: 'e2' }]), [], 'wszystkie odcinki istnieją');

// --- etykiety
assert.equal(formatJobLabel({ format: 'mp4', aspect: '9:16' }), 'MP4 · 9:16', 'etykieta z proporcjami');
assert.equal(formatJobLabel({ format: 'srt', aspect: 'auto' }), 'SRT (napisy)', 'etykieta bez proporcji');

// --- usuwanie i limit
assert.equal(removeJob(list, list[0].id).length, 3, 'usuwanie po id');
let many = [];
for (let i = 0; i < MAX_JOBS + 4; i += 1) {
  many = addJob(many, createJob({ episodeId: `e${i}`, format: 'mp4' }, i + 1));
}
assert.equal(many.length, MAX_JOBS, 'twardy limit kolejki');

// --- trwałość
persistQueue(list);
assert.ok(store.get(EXPORT_QUEUE_KEY), 'klucz zapisany');
assert.equal(loadQueue().length, list.length, 'odczyt tej samej liczby');
store.set(EXPORT_QUEUE_KEY, 'nie-json');
assert.deepEqual(loadQueue(), [], 'śmieci = pusta kolejka');
store.set(EXPORT_QUEUE_KEY, JSON.stringify([
  { id: 'x' },
  { id: 'y', episodeId: 'e1', format: 'nie-format', status: 'nie-status', aspect: '4:3' },
]));
const cleaned = loadQueue();
assert.equal(cleaned.length, 1, 'wpis bez odcinka odsiany');
assert.equal(cleaned[0].format, 'mp4', 'nieznany format naprawiony');
assert.equal(cleaned[0].status, 'queued', 'nieznany status naprawiony');
assert.equal(cleaned[0].aspect, 'auto', 'nieznane proporcje naprawione');

console.log('Kolejka eksportów: OK');
