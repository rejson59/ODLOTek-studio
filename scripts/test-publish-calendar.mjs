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

const outdir = path.resolve('tmp/publish-calendar-test');
await build({ entryPoints: ['src/lib/publishCalendar.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  createSlot,
  upsertSlot,
  removeSlot,
  toggleSlotDone,
  shiftSlot,
  slotsForDay,
  groupByDay,
  upcomingSlots,
  overdueSlots,
  unscheduledEpisodes,
  nextFreeDay,
  dayStats,
  platformLabels,
  formatSlotWhen,
  slotTimestamp,
  isValidDate,
  isValidTime,
  toDateString,
  loadSlots,
  persistSlots,
  PUBLISH_CALENDAR_KEY,
  MAX_SLOTS,
  DEFAULT_PUBLISH_TIME,
} = await import(pathToFileURL(path.join(outdir, 'publishCalendar.js')).href);

const local = (iso) => new Date(`${iso}T12:00:00`).getTime();

// --- walidacja daty i godziny
assert.equal(isValidDate('2026-12-18'), true, 'dobra data');
assert.equal(isValidDate('2026-02-30'), false, '30 lutego nie istnieje');
assert.equal(isValidDate('2026-13-01'), false, 'miesiąc 13 odpada');
assert.equal(isValidDate('18.12.2026'), false, 'inny format odpada');
assert.equal(isValidTime('18:00'), true, 'dobra godzina');
assert.equal(isValidTime('24:00'), false, '24:00 odpada');
assert.equal(isValidTime('7:05'), false, 'brak zera wiodącego odpada');
assert.equal(toDateString(new Date(2026, 11, 5)), '2026-12-05', 'data z zerami');

// --- tworzenie slotu
assert.equal(createSlot({ episodeId: 'e1', date: '2026-02-30' }, 1), null, 'zła data = null');
assert.equal(createSlot({ episodeId: '', date: '2026-12-18' }, 1), null, 'brak odcinka = null');
const a = createSlot({ episodeId: 'e1', title: '  Menel i bilet  ', date: '2026-12-18', time: '18:30' }, 1000);
assert.equal(a.title, 'Menel i bilet', 'tytuł przycięty');
assert.equal(a.time, '18:30', 'godzina zachowana');
assert.deepEqual(a.platforms, ['shorts'], 'domyślnie Shorts');
assert.equal(a.done, false, 'nowy slot nie jest wypuszczony');
const b = createSlot({ episodeId: 'e2', date: '2026-12-18', time: 'oops', platforms: ['tiktok', 'tiktok', 'nonsense'] }, 2000);
assert.equal(b.time, DEFAULT_PUBLISH_TIME, 'zła godzina → domyślna');
assert.deepEqual(b.platforms, ['tiktok'], 'platformy czyszczone i deduplikowane');
assert.equal(b.title, 'Bez tytułu', 'brak tytułu ma fallback');

// --- sortowanie i upsert
let list = upsertSlot([], b);
list = upsertSlot(list, a);
assert.deepEqual(list.map((s) => s.time), ['18:00', '18:30'], 'lista posortowana po czasie');
const moved = createSlot({ episodeId: 'e3', date: '2026-12-19', time: '09:00' }, 3000);
list = upsertSlot(list, moved);
assert.deepEqual(list.map((s) => s.date), ['2026-12-18', '2026-12-18', '2026-12-19'], 'sortowanie po dniu');
const edited = { ...a, time: '20:00' };
list = upsertSlot(list, edited);
assert.equal(list.filter((s) => s.id === a.id).length, 1, 'upsert nie dubluje id');
assert.deepEqual(list.map((s) => s.id), [b.id, a.id, moved.id], 'po edycji slot wraca na swoje miejsce w czasie');
assert.equal(list.find((s) => s.id === a.id).time, '20:00', 'nowa godzina zapisana');

// --- wypuszczone / zaległe
list = toggleSlotDone(list, b.id);
assert.equal(list.find((s) => s.id === b.id).done, true, 'oznaczenie jako wypuszczone');
assert.deepEqual(upcomingSlots(list, local('2026-12-18')).map((s) => s.id), [a.id, moved.id], 'wypuszczone nie wchodzi do planu');
assert.deepEqual(overdueSlots(list, local('2026-12-20')).map((s) => s.id), [a.id, moved.id], 'zaległe = zaplanowane w przeszłości');
assert.deepEqual(overdueSlots(list, local('2026-12-18')), [], 'nic nie jest zaległe w dniu publikacji');

// --- przesuwanie o dni
const shifted = shiftSlot(list, a.id, 2);
assert.equal(shifted.find((s) => s.id === a.id).date, '2026-12-20', 'przesunięcie o 2 dni');
assert.equal(shifted.find((s) => s.id === a.id).time, '20:00', 'godzina zostaje');

// --- dni i statystyki
assert.deepEqual(slotsForDay(list, '2026-12-18').map((s) => s.id), [b.id, a.id], 'sloty dnia po godzinie');
assert.deepEqual(dayStats(list, '2026-12-18'), { total: 2, done: 1 }, 'statystyki dnia');
assert.deepEqual(dayStats(list, '2026-01-01'), { total: 0, done: 0 }, 'pusty dzień');
const grouped = groupByDay(list);
assert.deepEqual(grouped.map((g) => g.date), ['2026-12-18', '2026-12-19'], 'grupy po dniach');
assert.equal(grouped[0].slots.length, 2, 'dwa sloty w pierwszej grupie');

// --- wolny dzień
assert.equal(nextFreeDay(list, '2026-12-18'), '2026-12-20', 'pierwszy wolny dzień');
assert.equal(nextFreeDay(list, '2026-12-18', 2), null, 'horyzont 2 dni = brak miejsca');
assert.equal(nextFreeDay(list, 'nie-data', 3), toDateString(new Date()), 'zła data startu liczy od dziś (dziś jest wolne)');

// --- odcinki bez planu
assert.deepEqual(unscheduledEpisodes(list, [{ id: 'e1' }, { id: 'e2' }, { id: 'e9' }]), ['e9'], 'tylko niezaplanowany');
assert.deepEqual(unscheduledEpisodes(list, []), [], 'brak odcinków');

// --- opisy
assert.equal(platformLabels({ platforms: ['shorts', 'tiktok'] }), 'SHORTS · TIKTOK', 'etykiety platform');
assert.equal(formatSlotWhen({ date: '2026-12-05', time: '18:00' }), '05.12, 18:00', 'krótka data');
assert.equal(formatSlotWhen({ date: 'bzdura', time: '18:00' }), 'bzdura 18:00', 'zła data nie wywala formatu');
assert.equal(slotTimestamp({ date: '2026-02-30', time: '18:00' }), null, 'zła data = brak timestampu');

// --- limit i trwałość
assert.equal(removeSlot(list, a.id).length, list.length - 1, 'usuwanie slotu');
let many = [];
for (let i = 0; i < MAX_SLOTS + 3; i += 1) {
  many = upsertSlot(many, createSlot({ episodeId: `e${i}`, date: '2027-01-01', time: '10:00' }, i + 1));
}
assert.equal(many.length, MAX_SLOTS, 'twardy limit slotów');

persistSlots(list);
assert.ok(store.get(PUBLISH_CALENDAR_KEY), 'klucz zapisany');
assert.equal(loadSlots().length, list.length, 'odczyt tej samej liczby');
store.set(PUBLISH_CALENDAR_KEY, 'nie-json');
assert.deepEqual(loadSlots(), [], 'śmieci = pusta lista');
store.set(PUBLISH_CALENDAR_KEY, JSON.stringify([{ id: 'x', episodeId: 'e', date: '2026-02-30' }, { id: 'y', episodeId: 'e', date: '2026-12-24', time: '7:0', platforms: ['reels'] }]));
const cleaned = loadSlots();
assert.equal(cleaned.length, 1, 'slot z złą datą odsiany');
assert.equal(cleaned[0].time, DEFAULT_PUBLISH_TIME, 'zła godzina naprawiona przy odczycie');
assert.deepEqual(cleaned[0].platforms, ['reels'], 'platformy zachowane');

console.log('Kalendarz publikacji: OK');
