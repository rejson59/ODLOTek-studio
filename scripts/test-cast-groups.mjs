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

const outdir = path.resolve('tmp/cast-groups-test');
await build({ entryPoints: ['src/lib/castGroups.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  captureCastGroup,
  applyCastGroup,
  addCastGroup,
  removeCastGroup,
  findCastGroup,
  groupMatchesScene,
  describeCastGroup,
  loadCastGroups,
  persistCastGroups,
  MAX_CAST_GROUPS,
  MAX_GROUP_MEMBERS,
} = await import(pathToFileURL(path.join(outdir, 'castGroups.js')).href);

const extra = (characterId, over = {}) => ({
  characterId,
  slot: 'left',
  emotion: 'deadpan',
  armPose: 'rest',
  flipX: false,
  scale: 0.96,
  ...over,
});
const scene = (over = {}) => ({
  id: 'sc1',
  speakerId: 'ryszard',
  speakerSlot: 'right',
  text: 'Kwestia',
  extras: [extra('zbyszek'), extra('menel', { slot: 'right', emotion: 'smile', x: 0.7, y: 0.8 })],
  ...over,
});

// --- zapis grupy
const group = captureCastGroup(scene(), '  Ławka  ', 1000);
assert.equal(group.name, 'Ławka', 'nazwa z trymowaniem');
assert.equal(group.speakerId, 'ryszard', 'mówiący zapisany');
assert.equal(group.members.length, 2, 'obsada zapisana');
assert.equal(group.members[1].emotion, 'smile', 'mina postaci');
assert.equal(group.members[1].x, 0.7, 'swobodna pozycja X');
assert.equal(group.members[0].x, undefined, 'brak pozycji = brak klucza');
assert.equal(captureCastGroup(scene(), '   ', 1).name, 'Moja grupa', 'pusta nazwa = domyślna');
assert.equal(captureCastGroup(scene({ extras: [] }), 'Solo', 1).members.length, 0, 'pusta obsada');

// limit postaci w grupie
const many = captureCastGroup(scene({ extras: Array.from({ length: 12 }, (_, i) => extra(`c${i}`)) }), 'Tłum', 2);
assert.equal(many.members.length, MAX_GROUP_MEMBERS, 'limit obsady w grupie');

// --- nakładanie
const patch = applyCastGroup(group);
assert.equal(patch.speakerId, 'ryszard', 'mówiący z grupy');
assert.equal(patch.speakerSlot, 'right', 'miejsce mówiącego');
assert.equal(patch.extras.length, 2, 'obsada z grupy');
assert.equal(patch.extras[0].characterId, 'zbyszek', 'kolejność zachowana');
const narratorGroup = { ...group, speakerId: undefined, speakerSlot: undefined };
assert.equal(applyCastGroup(narratorGroup).speakerId, undefined, 'brak mówiącego nie nadpisuje sceny');
assert.equal(applyCastGroup(group).extras[0].keys, undefined, 'grupa nie niesie klatek ruchu');

// --- lista, nadpisywanie, limit
let list = addCastGroup([], group);
assert.equal(list.length, 1, 'dodana');
const renamed = { ...group, id: 'g2', name: 'ławka', createdAt: 2, members: [extra('inny')] };
assert.equal(addCastGroup(list, renamed).length, 1, 'ta sama nazwa nadpisuje');
assert.equal(addCastGroup(list, renamed)[0].members[0].characterId, 'inny', 'nowa obsada wygrywa');
const filled = Array.from({ length: MAX_CAST_GROUPS + 3 }, (_, i) => ({ ...group, id: `g-${i}`, name: `Grupa ${i}` }));
assert.equal(filled.reduce((acc, g) => addCastGroup(acc, g), []).length, MAX_CAST_GROUPS, 'limit grup');
assert.equal(removeCastGroup(list, group.id).length, 0, 'usuwanie');
assert.equal(findCastGroup(list, group.id).name, 'Ławka', 'znajdowanie');
assert.equal(findCastGroup(list, 'brak'), null, 'nieznany id');

// --- dopasowanie do sceny
assert.equal(groupMatchesScene(group, scene()), true, 'scena zgodna z grupą');
assert.equal(groupMatchesScene(group, scene({ speakerId: 'inny' })), false, 'inny mówiący');
assert.equal(groupMatchesScene(group, scene({ extras: [extra('zbyszek')] })), false, 'inna liczba postaci');
assert.equal(groupMatchesScene(group, scene({ extras: [extra('menel'), extra('zbyszek')] })), false, 'inna kolejność');
assert.equal(groupMatchesScene(captureCastGroup(scene({ extras: [] }), 'X', 3), scene({ extras: [] })), true, 'puste składy pasują');

// --- opisy
const names = { ryszard: 'Ryszard', zbyszek: 'Zbyszek', menel: 'Menel' };
assert.equal(describeCastGroup(group, names), 'Ryszard + Zbyszek, Menel', 'opis z nazwami');
assert.equal(describeCastGroup(group), 'ryszard + zbyszek, menel', 'opis bez nazw = id');
assert.equal(describeCastGroup({ ...group, speakerId: 'narrator', members: [] }), 'pusta grupa', 'narrator nie jest wymieniany');

// --- localStorage
persistCastGroups(list);
assert.equal(loadCastGroups().length, 1, 'zapis i odczyt');
assert.equal(loadCastGroups()[0].members.length, 2, 'obsada wczytana');
localStorage.setItem('odlotek.castGroups.v1', JSON.stringify([{ id: 'x', name: 'Pusta', members: [] }, null, { name: 'bez id' }]));
assert.deepEqual(loadCastGroups(), [], 'grupy bez obsady/id odsiane');
localStorage.setItem('odlotek.castGroups.v1', 'nie-json');
assert.deepEqual(loadCastGroups(), [], 'zepsuty JSON nie wywala');
localStorage.removeItem('odlotek.castGroups.v1');
assert.deepEqual(loadCastGroups(), [], 'brak klucza = pusto');

console.log('Grupy postaci: OK');
