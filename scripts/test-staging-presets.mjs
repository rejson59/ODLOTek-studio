import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Prosta atrapa localStorage — moduł ma działać także w Node (eksport, testy).
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    store.set(k, String(v));
  },
  removeItem: (k) => {
    store.delete(k);
  },
};

const outdir = path.resolve('tmp/staging-presets-test');
await build({
  entryPoints: ['src/lib/stagingPresets.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
const mod = await import(pathToFileURL(path.join(outdir, 'stagingPresets.js')).href);
const {
  captureStaging,
  applyStagingPreset,
  addStagingPreset,
  removeStagingPreset,
  loadStagingPresets,
  persistStagingPresets,
  MAX_STAGING_PRESETS,
  MAX_STAGING_NAME,
} = mod;

const cast = (over = {}) => ({
  characterId: 'ziomek',
  slot: 'right',
  emotion: 'chill',
  armPose: 'rest',
  flipX: false,
  scale: 1,
  ...over,
});

const scene = {
  id: 'sc-test',
  extras: [
    cast({ characterId: 'ziomek', x: 0.24, y: 0.8, rotation: -4, motion: 'float', z: 1 }),
    cast({ characterId: 'szef', x: 0.72, y: 0.84, scale: 1.1, enterAt: 0.3, keys: [{ t: 0, x: 0.72, y: 0.84 }] }),
    cast({ characterId: 'odlotek', x: 0.5, y: 0.9, exitAt: 0.8 }),
  ],
  speakerSlot: 'left',
  speakerScale: 0.92,
  speakerPosition: { x: 0.3, y: 0.86 },
  speakerBehindExtras: true,
  speakerEnterAt: 0.1,
  speakerExitAt: 0.95,
  speakerKeys: [{ t: 0, x: 0.3, y: 0.86 }, { t: 1, x: 0.4, y: 0.86 }],
};

// --- zapis ustawienia ---
const preset = captureStaging(scene, '  Ławka z menelami  ', 1700000000000);
assert.equal(preset.name, 'Ławka z menelami', 'nazwa ma być przycięta z białych znaków');
assert.ok(preset.id.startsWith('staging-'));
assert.equal(preset.cast.length, 3);
assert.equal(preset.cast[0].motion, 'float');
assert.equal(preset.cast[0].z, 1);
assert.equal(preset.cast[1].enterAt, 0.3);
assert.equal(preset.speaker.behindExtras, true);
assert.equal(preset.speaker.keys.length, 2);

const longName = captureStaging(scene, 'x'.repeat(200));
assert.equal(longName.name.length, MAX_STAGING_NAME, 'nazwa ma być przycięta do limitu');
assert.equal(captureStaging(scene, '   ').name, 'Mój preset', 'pusta nazwa dostaje domyślną');

// --- nakładanie na inną scenę ---
const target = {
  ...scene,
  extras: [
    cast({ characterId: 'szef', x: 0.1, y: 0.5 }),
    cast({ characterId: 'ziomek', x: 0.9, y: 0.5 }),
    cast({ characterId: 'ktos-nowy', x: 0.5, y: 0.6 }),
    cast({ characterId: 'czwarty', x: 0.4, y: 0.6 }),
  ],
};
const patch = applyStagingPreset(preset, target);
assert.equal(patch.extras.length, 4, 'liczba postaci w scenie nie może się zmienić');
assert.deepEqual(
  patch.extras.map((e) => e.characterId),
  ['szef', 'ziomek', 'ktos-nowy', 'czwarty'],
  'preset nie może podmieniać obsady',
);
// Dopasowanie po characterId, nie po indeksie.
assert.equal(patch.extras[0].x, 0.72, 'szef powinien dostać swoje miejsce z presetu');
assert.equal(patch.extras[1].x, 0.24, 'ziomek powinien dostać swoje miejsce z presetu');
// Trzecia postać nie ma odpowiednika w presecie — dostaje wolny wpis, czwarta zostaje bez zmian.
assert.equal(patch.extras[3].x, 0.4, 'postać bez wpisu w presecie ma zostać nietknięta');
// Mówiący i jego ustawienie też się nakładają.
assert.equal(patch.speakerSlot, 'left');
assert.equal(patch.speakerScale, 0.92);
assert.deepEqual(patch.speakerPosition, { x: 0.3, y: 0.86 });
assert.equal(patch.speakerBehindExtras, true);
assert.equal(patch.speakerEnterAt, 0.1);

// Klucze są kopiowane — edycja sceny nie może zmienić presetu.
patch.speakerKeys[0].x = 0.99;
assert.equal(preset.speaker.keys[0].x, 0.3, 'preset nie może dzielić kluczy ze sceną');

// Pusta scena: nic nie wybucha, mówiący i tak się ustawia.
const emptyPatch = applyStagingPreset(preset, { ...scene, extras: [] });
assert.deepEqual(emptyPatch.extras, []);
assert.equal(emptyPatch.speakerSlot, 'left');

// --- lista presetów ---
let list = [];
for (let i = 0; i < MAX_STAGING_PRESETS + 5; i += 1) {
  list = addStagingPreset(list, { ...preset, id: `p${i}`, name: `Preset ${i}` });
}
assert.equal(list.length, MAX_STAGING_PRESETS, 'lista ma być przycięta do limitu');
assert.equal(list[0].name, `Preset ${MAX_STAGING_PRESETS + 4}`, 'najnowszy preset na początku');

// Ta sama nazwa nadpisuje stary wpis zamiast robić duplikat.
const duped = addStagingPreset([{ ...preset, id: 'old', name: 'Ten sam' }], { ...preset, id: 'new', name: 'ten sam' });
assert.equal(duped.length, 1);
assert.equal(duped[0].id, 'new');

// Usuwanie po id.
assert.deepEqual(
  removeStagingPreset([{ ...preset, id: 'a' }, { ...preset, id: 'b' }], 'a').map((p) => p.id),
  ['b'],
);

// --- zapis i odczyt ---
persistStagingPresets([{ ...preset, id: 'saved' }]);
const loaded = loadStagingPresets();
assert.equal(loaded.length, 1);
assert.equal(loaded[0].id, 'saved');
assert.equal(loaded[0].cast.length, 3);
assert.equal(loaded[0].speaker.keys.length, 2);

// Śmieci w pamięci nie mogą wywalić aplikacji.
store.set('odlotek.stagingPresets.v1', 'to nie jest json');
assert.deepEqual(loadStagingPresets(), []);
store.set('odlotek.stagingPresets.v1', JSON.stringify([{ id: 'x' }, null, 42, { id: 'ok', name: 'OK', speaker: { slot: 'left', scale: 1 } }]));
const partial = loadStagingPresets();
assert.equal(partial.length, 1, 'niepełne wpisy mają być odrzucone, a poprawne zostać');
assert.equal(partial[0].id, 'ok');

console.log('Presety ustawienia: zapis, dopasowanie obsady i pamięć — OK');
