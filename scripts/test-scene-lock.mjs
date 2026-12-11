import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/scene-lock-test');
await build({ entryPoints: ['src/lib/sceneLock.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  isSceneLocked,
  canEditScene,
  withSceneLock,
  toggleSceneLock,
  lockedSceneIds,
  lockedSceneCount,
  nextUnlockedSceneId,
  unlockAllScenes,
  describeSceneLock,
} = await import(pathToFileURL(path.join(outdir, 'sceneLock.js')).href);

const scene = (id, locked) => ({ id, locked, text: `scena ${id}`, durationSec: 3, extras: [], voiceEffects: {} });

// --- kłódka podstawowo
assert.equal(isSceneLocked(undefined), false, 'brak sceny = niezablokowana');
assert.equal(isSceneLocked({}), false, 'puste pole = niezablokowana');
assert.equal(isSceneLocked({ locked: true }), true, 'locked:true = zablokowana');
assert.equal(isSceneLocked({ locked: false }), false, 'locked:false = odblokowana');

// --- brama edycji
const locked = scene('a', true);
const open = scene('b', false);
assert.equal(canEditScene(locked, { text: 'nowy' }), false, 'zablokowana nie przyjmuje tekstu');
assert.equal(canEditScene(locked, { locked: undefined }), true, 'sama kłódka zawsze przechodzi');
assert.equal(canEditScene(locked, {}), false, 'pusty patch na zablokowanej = nic nie robimy');
assert.equal(canEditScene(locked, { locked: undefined, text: 'przemycone' }), false, 'nie da się przemycić edycji razem z odblokowaniem');
assert.equal(canEditScene(open, { text: 'nowy', audioId: 'x' }), true, 'odblokowana przyjmuje wszystko');
assert.equal(canEditScene(null, { text: 'x' }), true, 'brak sceny nie wywala bramy');

// --- kłódka nie mutuje wejścia
const before = JSON.stringify(locked);
const after = withSceneLock(locked, false);
assert.equal(JSON.stringify(locked), before, 'withSceneLock nie mutuje sceny');
assert.equal(after.locked, undefined, 'odblokowanie czyści pole (undefined, nie false)');
assert.equal(after.text, locked.text, 'reszta sceny nietknięta');
assert.deepEqual(toggleSceneLock(open).locked, true, 'toggle zamyka');
assert.deepEqual(toggleSceneLock(locked).locked, undefined, 'toggle otwiera');

// --- liczenie i lista
const scenes = [scene('a', true), scene('b'), scene('c', true), scene('d')];
assert.deepEqual(lockedSceneIds(scenes), ['a', 'c'], 'lista zablokowanych w kolejności');
assert.equal(lockedSceneCount(scenes), 2, 'liczba zablokowanych');
assert.equal(lockedSceneCount([]), 0, 'pusta lista = 0');

// --- skok do najbliższej edytowalnej
assert.equal(nextUnlockedSceneId(scenes, 0), 'b', 'od pierwszej idzie do najbliższej otwartej');
assert.equal(nextUnlockedSceneId(scenes, 2), 'd', 'z zablokowanej przeskakuje dalej');
assert.equal(nextUnlockedSceneId(scenes, 3), 'd', 'otwarta scena zostaje wybrana');
assert.equal(nextUnlockedSceneId([scene('a'), scene('b', true)], 1), 'a', 'zawija na początek');
assert.equal(nextUnlockedSceneId([scene('x', true), scene('y', true)]), null, 'wszystko zamknięte = null');
assert.equal(nextUnlockedSceneId([]), null, 'brak scen = null');
assert.equal(nextUnlockedSceneId(scenes, -2), 'd', 'ujemny start liczy się modulo (2 = zablokowana c)');

// --- awaryjne odblokowanie
const unlocked = unlockAllScenes(scenes);
assert.equal(unlocked.every((s) => !isSceneLocked(s)), true, 'unlockAllScenes otwiera wszystko');
assert.equal(unlocked.length, scenes.length, 'nie gubi scen');
assert.equal(scenes[0].locked, true, 'unlockAllScenes nie mutuje wejścia');

// --- podpowiedzi
assert.match(describeSceneLock(locked), /zablokowana/i, 'podpowiedź dla zamkniętej');
assert.match(describeSceneLock(open), /zablokuj/i, 'podpowiedź dla otwartej');

console.log('Kłódka sceny: OK');
