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

const outdir = path.resolve('tmp/publish-library-test');
await build({ entryPoints: ['src/lib/publishLibrary.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  createLibraryItem,
  addLibraryItem,
  updateLibraryItem,
  removeLibraryItem,
  filterLibrary,
  libraryStats,
  itemFromSlot,
  isEpisodePublished,
  formatLibraryLine,
  loadLibrary,
  persistLibrary,
  MAX_LIBRARY_ITEMS,
} = await import(pathToFileURL(path.join(outdir, 'publishLibrary.js')).href);

const item = (over = {}) =>
  createLibraryItem(
    {
      episodeId: 'ep1',
      title: 'Menel Ryszard i podatek',
      publishedAt: '2026-12-01',
      platforms: ['tiktok'],
      ...over,
    },
    1_800_000_000_000 + (over.seed ?? 0)
  );

// --- walidacja wejścia
assert.equal(createLibraryItem({ episodeId: '', publishedAt: '2026-12-01' }), null, 'brak odcinka = null');
assert.equal(createLibraryItem({ episodeId: 'ep1', publishedAt: '01.12.2026' }), null, 'zła data = null');
const basic = item();
assert.equal(basic.title, 'Menel Ryszard i podatek', 'tytuł zachowany');
assert.equal(basic.publishedAt, '2026-12-01', 'data zachowana');
assert.deepEqual(basic.platforms, ['tiktok'], 'platformy zachowane');
assert.equal(item({ title: '   ' }).title, 'Bez tytułu', 'pusty tytuł = Bez tytułu');
assert.equal(item({ title: 'x'.repeat(200) }).title.length, 160, 'tytuł cięty do 160');

// --- linki
assert.equal(item({ url: 'https://youtu.be/abc' }).url, 'https://youtu.be/abc', 'poprawny link');
assert.equal(item({ url: '   ' }).url, undefined, 'pusty link = undefined');
assert.equal(item({ url: 'javascript:alert(1)' }).url, undefined, 'javascript: odrzucony');
assert.equal(item({ url: 'nie-link' }).url, undefined, 'śmieć odrzucony');
assert.equal(item({ url: 'https://www.tiktok.com/@a/video/1' }).url, 'https://www.tiktok.com/@a/video/1', 'tiktok link');

// --- liczby
assert.equal(item({ views: '12400' }).views, 12400, 'wyświetlenia z tekstu');
assert.equal(item({ views: -5 }).views, undefined, 'ujemne odrzucone');
assert.equal(item({ views: 12.9 }).views, 12, 'zaokrąglenie w dół');
assert.equal(item({ likes: 'abc' }).likes, undefined, 'NaN odrzucony');

// --- dodawanie, sortowanie, duplikaty, limit
const a = item({ publishedAt: '2026-11-01', title: 'A', seed: 1 });
const b = item({ publishedAt: '2026-12-05', title: 'B', seed: 2 });
const c = item({ publishedAt: '2026-12-10', title: 'C', seed: 3 });
let list = addLibraryItem([], a);
list = addLibraryItem(list, b);
list = addLibraryItem(list, c);
assert.deepEqual(list.map((i) => i.title), ['C', 'B', 'A'], 'najnowsze pierwsze');
assert.equal(addLibraryItem(list, { ...c }).length, 3, 'duplikat (odcinek+data+link) nie wchodzi');
assert.equal(addLibraryItem(list, item({ publishedAt: '2026-12-10', title: 'C2', url: 'https://youtu.be/x', seed: 4 })).length, 4, 'inny link = nowy wpis');
assert.equal(addLibraryItem(list, item({ episodeId: 'ep2', publishedAt: '2026-12-10', seed: 5 })).length, 4, 'inny odcinek + inny link = nowy wpis');

const many = Array.from({ length: MAX_LIBRARY_ITEMS + 20 }, (_, i) =>
  item({ episodeId: `ep-${i}`, publishedAt: '2026-01-01', seed: 100 + i })
);
const capped = many.reduce((acc, entry) => addLibraryItem(acc, entry), []);
assert.equal(capped.length, MAX_LIBRARY_ITEMS, 'limit biblioteki respektowany');

// --- edycja i usuwanie
let edited = updateLibraryItem(list, c.id, { views: 999, title: 'C po edycji' });
assert.equal(edited[0].views, 999, 'wyświetlenia zaktualizowane');
assert.equal(edited[0].title, 'C po edycji', 'tytuł zaktualizowany');
assert.equal(updateLibraryItem(list, c.id, { url: 'złe' })[0].url, undefined, 'edycja złego linku czyści go');
assert.equal(updateLibraryItem(list, 'brak', { views: 1 }).length, 3, 'nieznane id bez zmian');
assert.equal(removeLibraryItem(list, b.id).length, 2, 'usuwanie działa');
assert.equal(removeLibraryItem(list, 'brak').length, 3, 'usuwanie nieznanego nic nie psuje');

// --- filtry i statystyki
const statsList = [
  updateLibraryItem([a], a.id, { title: 'Menel A', views: 1000, likes: 50 })[0],
  updateLibraryItem([b], b.id, { title: 'menel B', views: 4000, likes: 120 })[0],
  updateLibraryItem([c], c.id, { title: 'C', platforms: ['youtube'] })[0],
];
assert.equal(filterLibrary(statsList, { platform: 'tiktok' }).length, 2, 'filtr platformy');
assert.equal(filterLibrary(statsList, { platform: 'youtube' }).length, 1, 'filtr youtube');
assert.equal(filterLibrary(statsList, { platform: 'all' }).length, 3, 'all = wszystko');
assert.equal(filterLibrary(statsList, { year: '2026' }).length, 3, 'filtr roku');
assert.equal(filterLibrary(statsList, { year: '2025' }).length, 0, 'inny rok pusty');
assert.equal(filterLibrary(statsList, { query: 'B' }).length, 1, 'szukanie po tytule');
assert.equal(filterLibrary(statsList, { query: '  MENEL  ' }).length, 2, 'szukanie case-insensitive i z trymowaniem');
assert.equal(filterLibrary(statsList, { query: 'nic' }).length, 0, 'brak trafień');

const stats = libraryStats(statsList);
assert.equal(stats.count, 3, 'liczba publikacji');
assert.equal(stats.views, 5000, 'suma wyświetleń');
assert.equal(stats.likes, 170, 'suma polubień');
assert.equal(stats.averageViews, 2500, 'średnia z tych z danymi');
assert.deepEqual(stats.years, ['2026'], 'lata z wpisów');
assert.deepEqual(libraryStats([]), { count: 0, views: 0, likes: 0, averageViews: 0, years: [] }, 'puste statystyki');

// --- slot z kalendarza
const slot = {
  id: 'slot1',
  episodeId: 'ep9',
  title: 'Odcinek z kalendarza',
  date: '2026-12-20',
  time: '18:00',
  platforms: ['shorts', 'tiktok'],
  note: 'premiera',
  createdAt: 1,
};
const fromSlot = itemFromSlot(slot, 'https://youtu.be/short1', 12345);
assert.equal(fromSlot.title, 'Odcinek z kalendarza', 'tytuł ze slota');
assert.equal(fromSlot.publishedAt, '2026-12-20', 'data ze slota');
assert.deepEqual(fromSlot.platforms, ['shorts', 'tiktok'], 'platformy ze slota');
assert.equal(fromSlot.note, 'premiera', 'notatka ze slota');
assert.equal(itemFromSlot({ ...slot, date: 'zła' }, undefined), null, 'zły slot = null');
assert.equal(isEpisodePublished(list, 'ep1'), true, 'odcinek rozpoznany w bibliotece');
assert.equal(isEpisodePublished(list, 'ep7'), false, 'nieznany odcinek');

// --- linia opisu
assert.match(formatLibraryLine(updateLibraryItem([a], a.id, { views: 12000, likes: 300 })[0]), /2026-11-01 · TIKTOK · 12\s?000 wyśw\. · 300 polub\./, 'linia opisu');
assert.equal(formatLibraryLine(item()), '2026-12-01 · TIKTOK', 'linia bez liczb');

// --- localStorage
persistLibrary(list);
assert.equal(loadLibrary().length, 3, 'zapis i odczyt');
localStorage.setItem('odlotek.publishLibrary.v1', JSON.stringify([{ id: 'x', episodeId: 'e', publishedAt: 'zła' }, null, { id: 'y' }]));
assert.deepEqual(loadLibrary(), [], 'śmieci w storage odsiane');
localStorage.setItem('odlotek.publishLibrary.v1', 'nie-json');
assert.deepEqual(loadLibrary(), [], 'zepsuty JSON nie wywala');
localStorage.removeItem('odlotek.publishLibrary.v1');
assert.deepEqual(loadLibrary(), [], 'brak klucza = pusta lista');

console.log('Biblioteka publikacji: OK');
