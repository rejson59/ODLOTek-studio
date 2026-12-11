import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/auto-reframe-test');
await build({ entryPoints: ['src/lib/autoReframe.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  reframeX,
  reframeScale,
  reframeSeverity,
  planSceneReframe,
  planEpisodeReframe,
  applyReframePlan,
  describeReframePlan,
  CROP_FACTOR,
  SAFE_MARGIN,
  MIN_SCALE,
} = await import(pathToFileURL(path.join(outdir, 'autoReframe.js')).href);

const scene = (over = {}) => ({
  id: 's1',
  speakerId: 'odlotek',
  text: 'Menel',
  speakerSlot: 'center',
  speakerScale: 1,
  speakerPosition: { x: 0.2, y: 0.5 },
  extras: [],
  background: 'room-zabka-night',
  camera: 'static',
  overlay: 'none',
  durationSec: 3,
  pauseAfterSec: 0,
  voiceEffects: {},
  ...over,
});

// --- mapowanie x
assert.ok(Math.abs(reframeX(0.5) - 0.5) < 1e-9, 'środek zostaje');
assert.ok(reframeX(0.9) < 0.9, 'prawa strona zbliża się do środka');
assert.ok(reframeX(0.1) > 0.1, 'lewa strona zbliża się do środka');
assert.ok(Math.abs(reframeX(0.75) - 0.5 - 0.25 * CROP_FACTOR) < 1e-9, 'przesunięcie skrócone o CROP');
assert.ok(reframeX(0) >= SAFE_MARGIN, 'nie wychodzi za lewy margines');
assert.ok(reframeX(1) <= 1 - SAFE_MARGIN, 'nie wychodzi za prawy margines');
assert.ok(reframeX(0.3) < reframeX(0.7), 'kolejność postaci zachowana');

// --- skala
assert.ok(reframeScale(1) < 1, 'w pionie postać mniejsza');
assert.ok(reframeScale(1) >= MIN_SCALE, 'nie schodzi pod minimum');
assert.equal(reframeScale(0.1), MIN_SCALE, 'skrajnie mała skala podniesiona do minimum');

// --- ryzyko kadru
assert.equal(reframeSeverity(scene()), 'ok', 'jedna postać w środku = ok');
assert.equal(
  reframeSeverity(scene({ extras: [{ characterId: 'ziomek', x: 0.9 }] })),
  'tight',
  'dwie postacie szeroko = tight'
);
assert.equal(
  reframeSeverity(scene({ extras: [{ characterId: 'ziomek', x: 0.98 }, { characterId: 'szef', x: 0.02 }] })),
  'cropped',
  'rozrzut po całym kadrze = cropped'
);

// --- plan sceny
const plan = planSceneReframe(scene({ camera: 'slow-zoom', prop: { id: 'bilet', x: 0.9, y: 0.5, scale: 1, anchor: 'hand' }, textY: 0.3 }));
assert.equal(plan.sceneId, 's1', 'id sceny w planie');
assert.equal(plan.patch.camera, 'static', 'kamera wymuszona na statyczną');
assert.ok(plan.patch.speakerPosition.x > 0.2, 'mówiący z lewej ściągnięty w stronę środka');
assert.ok(plan.patch.speakerPosition.x < 0.5, 'ale nie przeskoczył środka');
assert.ok(plan.patch.speakerPosition.y === 0.5, 'wysokość mówiącego bez zmian');
assert.ok(plan.patch.speakerScale < 1, 'mówiący mniejszy');
assert.ok(plan.patch.prop.x < 0.9, 'rekwizyt przesunięty');
assert.ok(plan.patch.textY > 0.3, 'napis niżej');
assert.ok(plan.notes.includes('kamera → statyczna'), 'notatka o kamerze');

// plan nie mutuje sceny
const original = scene();
const snapshot = JSON.stringify(original);
planSceneReframe(original);
assert.equal(JSON.stringify(original), snapshot, 'plan nie mutuje sceny');

// --- plan odcinka i nakładanie
const ep = {
  id: 'e1',
  title: 'Test',
  description: '',
  aspectRatio: '16:9',
  scenes: [scene(), scene({ id: 's2', extras: [{ characterId: 'ziomek', x: 0.95 }] })],
};
const episodePlan = planEpisodeReframe(ep);
assert.equal(episodePlan.plans.length, 2, 'plan dla każdej sceny');
assert.deepEqual(episodePlan.atRisk, ['s2'], 'scena z ryzykiem oznaczona');
const applied = applyReframePlan(ep);
assert.notEqual(applied, ep, 'nakładanie zwraca nowy odcinek');
assert.equal(applied.scenes[0].camera, 'static', 'kamera ustawiona');
assert.equal(ep.scenes[0].camera, 'static', 'oryginał miał static i taki został');
assert.ok(applied.scenes[1].extras[0].x < 0.95, 'obsada przesunięta');
assert.equal(applied.scenes.length, 2, 'liczba scen bez zmian');
assert.ok(applied.updatedAt > 0, 'updatedAt ustawiony');

// --- opis
assert.match(describeReframePlan(planEpisodeReframe(ep)), /Przestawiono 1 z 2|Przestawiono 2 z 2/, 'opis planu');
const noChange = { plans: [{ sceneId: 'a', patch: {}, severity: 'ok', notes: [] }], atRisk: [] };
assert.match(describeReframePlan(noChange), /pasuje/, 'brak zmian = komunikat');

console.log('Auto-reframing 9:16: OK');
