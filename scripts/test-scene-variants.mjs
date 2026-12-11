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

const outdir = path.resolve('tmp/scene-variants-test');
await build({ entryPoints: ['src/lib/sceneVariants.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  diffScene,
  hasChanges,
  variantFromDiff,
  addVariant,
  removeVariant,
  findVariant,
  applyVariant,
  describeVariant,
  variantDiff,
  variantMatches,
  loadVariants,
  persistVariants,
  snapshotVariant,
  snapshotPatch,
  variantChanges,
  MAX_VARIANTS_PER_SCENE,
} = await import(pathToFileURL(path.join(outdir, 'sceneVariants.js')).href);

const baseScene = () => ({
  id: 'sc1',
  speakerId: 'ryszard',
  text: 'Kwestia',
  emotion: 'deadpan',
  armPose: 'rest',
  speakerSlot: 'center',
  speakerFlipX: false,
  speakerScale: 1,
  extras: [],
  background: 'room',
  camera: 'static',
  overlay: 'none',
  durationSec: 3,
  pauseAfterSec: 0,
  audioId: 'audio-1',
  locked: false,
});

// --- diff
assert.deepEqual(diffScene(baseScene(), baseScene()), {}, 'ta sama scena = brak różnic');
const changed = { ...baseScene(), emotion: 'troll', camera: 'slow-zoom' };
const patch = diffScene(baseScene(), changed);
assert.deepEqual(Object.keys(patch).sort(), ['camera', 'emotion'], 'łapie tylko zmienione pola');
assert.equal(hasChanges(patch), true, 'są zmiany');
assert.equal(hasChanges({}), false, 'pusty patch');
assert.equal(hasChanges(diffScene(baseScene(), { ...baseScene(), audioId: 'inne' })), false, 'audio nie wchodzi do wariantu');
assert.equal(hasChanges(diffScene(baseScene(), { ...baseScene(), locked: true })), false, 'kłódka nie wchodzi do wariantu');

// zmiana tekstu i obsady też jest różnicą
const textPatch = diffScene(baseScene(), { ...baseScene(), text: 'Inna kwestia', extras: [{ characterId: 'zbyszek' }] });
assert.deepEqual(Object.keys(textPatch).sort(), ['extras', 'text'], 'tekst i obsada w patchu');

// --- tworzenie wariantu
assert.equal(variantFromDiff({}, 'B'), null, 'pusty patch = brak wariantu');
const variantB = variantFromDiff(patch, '  Troll  ', 1_700_000_000_000);
assert.equal(variantB.label, 'Troll', 'etykieta przycięta z trymowaniem');
assert.equal(variantB.patch.emotion, 'troll', 'patch zachowany');
assert.equal(variantFromDiff(patch, '', 1).label, 'Wariant', 'pusta nazwa = Wariant');

// --- dodawanie / nadpisywanie / limit
let list = addVariant([], variantB);
assert.equal(list.length, 1, 'dodany');
const variantB2 = variantFromDiff({ camera: 'punch-in' }, 'troll', 2);
assert.equal(addVariant(list, variantB2).length, 1, 'ta sama nazwa nadpisuje');
assert.equal(addVariant(list, variantB2)[0].patch.camera, 'punch-in', 'nadpisany patch');
const many = ['A', 'B', 'C', 'D', 'E'].reduce(
  (acc, label, index) => addVariant(acc, variantFromDiff({ durationSec: index + 1 }, label, index)),
  []
);
assert.equal(many.length, MAX_VARIANTS_PER_SCENE, 'limit wariantów na scenę');
assert.deepEqual(many.map((v) => v.label), ['B', 'C', 'D', 'E'], 'najstarszy wypada');
assert.equal(removeVariant(many, many[0].id).length, MAX_VARIANTS_PER_SCENE - 1, 'usuwanie');
assert.equal(findVariant(many, many[1].id).label, 'C', 'znajdowanie');
assert.equal(findVariant(many, 'brak'), null, 'nieznany id');

// --- nakładanie
const applied = applyVariant(baseScene(), variantFromDiff({ emotion: 'smile', text: 'Inaczej' }, 'C', 5));
assert.equal(applied.emotion, 'smile', 'mina z wariantu');
assert.equal(applied.text, 'Inaczej', 'tekst z wariantu');
assert.equal(applied.id, 'sc1', 'id zostaje');
assert.equal(applied.audioId, 'audio-1', 'nagranie zostaje');
const lockedScene = { ...baseScene(), locked: true };
assert.equal(applyVariant(lockedScene, variantFromDiff({ durationSec: 9 }, 'X', 6)).locked, true, 'kłódka zostaje');

// --- dopasowanie (podświetlenie aktywnego wariantu)
const trollVariant = variantFromDiff(diffScene(baseScene(), changed), 'X', 7);
assert.equal(variantMatches(baseScene(), trollVariant), false, 'baza nie pasuje do wariantu');
assert.equal(variantMatches(changed, trollVariant), true, 'scena z wartościami wariantu = dopasowana');
assert.equal(variantMatches(baseScene(), variantFromDiff({ durationSec: 8 }, 'Y', 8)), false, 'inny wariant nie pasuje');

// --- opisy
assert.match(describeVariant(variantFromDiff({ emotion: 'troll' }, 'X', 9)), /mina/, 'opis po polu');
assert.match(describeVariant(variantFromDiff({ text: 'Ala' }, 'X', 9)), /tekst/, 'opis tekstu');
assert.equal(describeVariant(variantFromDiff({}, 'X', 9) ?? { patch: {} }), 'brak zmian', 'pusty opis');
const rows = variantDiff(variantFromDiff({ text: 'Ala ma kota', extras: [{ characterId: 'a' }, { characterId: 'b' }] }, 'X', 9));
assert.equal(rows.find((r) => r.field === 'text').value, '„Ala ma kota”', 'tekst w cudzysłowie');
assert.equal(rows.find((r) => r.field === 'extras').value, '2 os.', 'liczba postaci');

// --- localStorage
persistVariants({ sc1: list, sc2: [] });
const loaded = loadVariants();
assert.equal(loaded.sc1.length, list.length, 'zapis i odczyt');
assert.equal(loaded.sc2, undefined, 'puste sceny pominięte');
localStorage.setItem('odlotek.sceneVariants.v1', '{"sc1": [{"id":"x"}, {"id":"y","patch":{"emotion":"troll"},"label":"T"}]}');
assert.equal(loadVariants().sc1.length, 1, 'wpisy bez patch odsiane');
localStorage.setItem('odlotek.sceneVariants.v1', 'nie-json');
assert.deepEqual(loadVariants(), {}, 'zepsuty JSON = pusty magazyn');
localStorage.setItem('odlotek.sceneVariants.v1', '[]');
assert.deepEqual(loadVariants(), {}, 'tablica zamiast mapy odrzucona');

// --- zrzut całej sceny (wariant zapisany „jak jest”)
const snap = snapshotVariant(changed, '  B  ', 11);
assert.equal(snap.label, 'B', 'nazwa przycięta');
assert.equal(snap.patch.emotion, 'troll', 'mina w zrzucie');
assert.equal(snap.patch.camera, 'slow-zoom', 'kamera w zrzucie');
assert.equal(snap.patch.audioId, undefined, 'nagranie nie trafia do zrzutu');
assert.equal(snap.patch.id, undefined, 'id nie trafia do zrzutu');
assert.equal(snapshotVariant(baseScene(), '', 12).label, 'Wariant', 'domyślna nazwa zrzutu');

const snapPatchKeys = Object.keys(snapshotPatch(baseScene()));
assert.ok(snapPatchKeys.includes('extras') && snapPatchKeys.includes('background'), 'zrzut ma obsadę i tło');
assert.ok(!snapPatchKeys.includes('audioId'), 'zrzut bez audio');

// zmiany względem obecnej sceny
const changes = variantChanges(baseScene(), snap);
assert.deepEqual(changes.sort(), ['kamera', 'mina'], 'opisuje różnice wobec bazy');
assert.deepEqual(variantChanges(changed, snap), [], 'ta sama scena = brak różnic');

console.log('Warianty A/B sceny: OK');
