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

const outdir = path.resolve('tmp/series-templates-test');
await build({ entryPoints: ['src/lib/seriesTemplates.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  captureSeriesDefaults,
  createSeriesTemplate,
  addSeriesTemplate,
  removeSeriesTemplate,
  findSeriesTemplate,
  applySeriesDefaults,
  titleWithPrefix,
  duplicateSeason,
  episodesOfSeries,
  loadSeriesTemplates,
  persistSeriesTemplates,
  SERIES_TEMPLATES_KEY,
  MAX_SERIES_TEMPLATES,
  MAX_SERIES_NAME,
} = await import(pathToFileURL(path.join(outdir, 'seriesTemplates.js')).href);

const scene = (id, extra = {}) => ({ id, text: 'Menel', speakerId: 'odlotek', durationSec: 3, pauseAfterSec: 0, extras: [], audioId: 'a-' + id, ...extra });
const ep = (id, title, scenes = [scene('s1')]) => ({
  id,
  title,
  description: '',
  aspectRatio: '9:16',
  subtitleStyle: 'shorts-pop',
  bgmId: 'lofi',
  bgmVolume: 0.3,
  bgmDucking: true,
  boilEnabled: true,
  includeIntro: true,
  includeOutro: false,
  outroText: 'Subskrybuj',
  demoVoiceMode: 'tts',
  updatedAt: 1,
  scenes,
});
const chars = [{ id: 'odlotek' }, { id: 'ziomek' }];

// --- przechwycenie ustawień
const defaults = captureSeriesDefaults(ep('e1', 'MENEL #1'), chars);
assert.equal(defaults.aspectRatio, '9:16', 'format zapisany');
assert.equal(defaults.subtitleStyle, 'shorts-pop', 'styl napisów');
assert.deepEqual(defaults.characterIds, ['odlotek', 'ziomek'], 'obsada zapisana');
assert.equal(defaults.bgmVolume, 0.3, 'głośność tła');
assert.equal(defaults.includeIntro, true, 'intro');

// --- szablon
const tpl = createSeriesTemplate('  Menel serial  ', ep('e1', 'x'), chars, 1000);
assert.equal(tpl.name, 'Menel serial', 'nazwa przycięta');
assert.ok(tpl.id.startsWith('series-'), 'id ma prefiks');
assert.equal(createSeriesTemplate('', ep('e1', 'x'), chars).name, 'Moja seria', 'pusta nazwa ma fallback');
assert.equal(createSeriesTemplate('x'.repeat(80), ep('e1', 'x'), chars, 1).name.length, MAX_SERIES_NAME, 'nazwa w limicie');

// --- lista
let list = addSeriesTemplate([], tpl);
const other = createSeriesTemplate('Inna', ep('e2', 'y'), [chars[0]], 2000);
list = addSeriesTemplate(list, other);
assert.deepEqual(list.map((t) => t.name), ['Inna', 'Menel serial'], 'nowy na początek');
const sameName = createSeriesTemplate('inna', ep('e3', 'z'), [chars[0]], 3000);
list = addSeriesTemplate(list, sameName);
assert.equal(list.length, 2, 'ta sama nazwa (bez wielkości liter) nadpisuje');
assert.equal(list[0].id, sameName.id, 'nadpisany na górze');
assert.equal(findSeriesTemplate(list, sameName.id).name, 'inna', 'szukanie po id');
assert.equal(findSeriesTemplate(list, 'brak'), null, 'nieznane id = null');
assert.equal(findSeriesTemplate(list, null), null, 'brak id = null');
assert.equal(removeSeriesTemplate(list, sameName.id).length, 1, 'usuwanie');

// --- nakładanie na odcinek
const target = ep('e9', 'Nowy odcinek');
const applied = applySeriesDefaults(target, { ...defaults, aspectRatio: '16:9', bgmVolume: 0.1, includeIntro: false });
assert.equal(applied.aspectRatio, '16:9', 'format nałożony');
assert.equal(applied.bgmVolume, 0.1, 'głośność nałożona');
assert.equal(applied.includeIntro, false, 'intro nałożone');
assert.equal(applied.title, 'Nowy odcinek', 'tytuł nietknięty');
assert.equal(applied.scenes, target.scenes, 'sceny nietknięte');
assert.ok(applied.updatedAt > target.updatedAt, 'updatedAt odświeżony');

// --- prefiks tytułu
assert.equal(titleWithPrefix('bilet', 'MENEL #'), 'MENEL #bilet', 'prefiks dodany');
assert.equal(titleWithPrefix('MENEL #bilet', 'MENEL #'), 'MENEL #bilet', 'nie dubluje prefiksu');
assert.equal(titleWithPrefix('  bilet  ', ''), 'bilet', 'bez prefiksu tylko przycina');
assert.equal(titleWithPrefix('bilet', '  '), 'bilet', 'pusty prefiks nic nie robi');

// --- duplikat sezonu
const season = [ep('e1', 'MENEL #1'), ep('e2', 'MENEL #2'), ep('e3', 'Inny', [scene('s1', { audioDurationSec: 5, audioWaveform: [1, 2], audioTrimStart: 0.2, audioTrimEnd: 1 })])];
const dup = duplicateSeason(season, ['e1', 'e2'], 'sezon 2', 5000);
assert.equal(dup.count, 2, 'skopiowane dwa odcinki');
assert.equal(dup.episodes.length, 5, 'dopisane do listy');
assert.ok(dup.created.every((e) => e.title.endsWith(' — sezon 2')), 'tytuły z sufiksem');
assert.ok(dup.created.every((e) => e.id !== 'e1' && e.id !== 'e2'), 'nowe id odcinków');
assert.equal(new Set(dup.created.map((e) => e.id)).size, 2, 'unikalne id');
assert.ok(dup.created.every((e) => e.published === undefined), 'bez oznaczenia „wydany”');
assert.ok(dup.created.every((e) => e.updatedAt === 5000), 'świeży updatedAt');
assert.ok(dup.created.every((e) => e.scenes.every((s) => !s.audioId)), 'kopia bez nagrań');
assert.ok(dup.created.every((e) => e.scenes.every((s) => s.audioDurationSec === undefined && s.audioTrimStart === undefined && !s.audioWaveform)), 'metadane nagrania zdjęte');
assert.equal(season[0].scenes[0].audioId, 'a-s1', 'oryginał ma nadal nagranie');
assert.equal(dup.created[0].scenes[0].id === 's1', false, 'sceny mają nowe id');
const labelDup = duplicateSeason(season, ['e1'], '', 6000);
assert.ok(labelDup.created[0].title.endsWith(' — kopia'), 'pusta nazwa sezonu = kopia');
assert.equal(duplicateSeason(season, [], 'x').count, 0, 'puste zaznaczenie nic nie kopiuje');

// --- odcinki serii
assert.deepEqual(episodesOfSeries(season, 'menel #').map((e) => e.id), ['e1', 'e2'], 'po prefiksie tytułu');
assert.deepEqual(episodesOfSeries(season, ''), [], 'pusty prefiks = pusto');

// --- trwałość
persistSeriesTemplates(list);
assert.ok(store.get(SERIES_TEMPLATES_KEY), 'klucz zapisany');
assert.equal(loadSeriesTemplates().length, list.length, 'odczyt tej samej liczby');
store.set(SERIES_TEMPLATES_KEY, 'nie-json');
assert.deepEqual(loadSeriesTemplates(), [], 'śmieci = pusta lista');
store.set(SERIES_TEMPLATES_KEY, JSON.stringify([{ id: 'x' }, { id: 'y', name: 'Dobry', defaults: {} }]));
assert.deepEqual(loadSeriesTemplates().map((t) => t.name), ['Dobry'], 'wpisy bez defaults odsiane');
let many = [];
for (let i = 0; i < MAX_SERIES_TEMPLATES + 3; i += 1) many = addSeriesTemplate(many, createSeriesTemplate(`s${i}`, ep('e', 'x'), chars, i + 1));
assert.equal(many.length, MAX_SERIES_TEMPLATES, 'limit szablonów');

console.log('Szablony serii i sezon: OK');
