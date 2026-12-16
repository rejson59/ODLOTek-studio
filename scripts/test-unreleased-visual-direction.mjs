import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['src/lib/unreleasedVisualDirection.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { directUnreleasedVisuals: direct, unreleasedBodyHeight } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

test('visual staging preserves story, text, audio, timing and source objects', () => {
  const scene = { id: 'wyplata-13-post-na-grupie', speakerId: 'odlotek', text: 'Bez zmian.', bannerText: 'SPOTTED: OSIEDLE', durationSec: 7, pauseAfterSec: .3, audio: { url: 'recording' }, camera: 'micro-shake', armPose: 'point', prop: { id: 'telefon', anchor: 'free', scale: 1, stickerOutline: true } };
  const before = structuredClone(scene);
  const after = direct(scene);
  assert.deepEqual(scene, before);
  for (const key of ['id', 'speakerId', 'text', 'bannerText', 'durationSec', 'pauseAfterSec', 'audio']) assert.deepEqual(after[key], scene[key]);
  assert.equal(after.prop.anchor, 'hand');
  assert.equal(after.camera, 'static');
});

test('published Spider/Sushi and unrelated scene staging are identity operations', () => {
  for (const id of ['spider-01', 'sc-1796834420129', 'sushi-01', 'other']) {
    const scene = { id, camera: 'micro-shake', prop: { id: 'telefon', anchor: 'free' } };
    assert.equal(direct(scene), scene);
  }
});

test('balcony framing stays static through anchored coin action', () => {
  const scene = { id: 'krakow-22-pieciozlotowka', camera: 'punch-zoom', extras: [] };
  assert.equal(direct(scene).camera, 'static');
  const custom = { ...scene, camera: 'pan-left' };
  assert.equal(direct(custom).camera, 'static');
});

test('full knockout settles camera and dust instead of shaking a fallen body', () => {
  const scene = { id: 'mma-zuli-11-knockout', text: 'Kierowca leży na podłodze.', camera: 'shake', overlay: 'fight-dust' };
  assert.equal(direct(scene, 2, 10).camera, 'static');
  assert.equal(direct(scene, 6.5, 10).camera, 'shake');
  assert.equal(direct(scene, 9, 10).camera, 'static');
  assert.equal(direct(scene, 9, 10).overlay, 'none');
});

test('phone pose and surface phone are kept distinct', () => {
  const scene = { id: 'wyplata-21-serduszko', speakerId: 'narrator', extras: [{ characterId: 'ziomek', armPose: 'facepalm' }], prop: { id: 'telefon', anchor: 'hand' } };
  assert.equal(direct(scene).extras[0].armPose, 'hold');
  const resting = { ...scene, prop: { ...scene.prop, anchor: 'surface' } };
  assert.equal(direct(resting).extras[0].armPose, 'facepalm');
});


test('world height fixes are explicit, keep the intentional giant comparison and spare published actors', () => {
  assert.equal(unreleasedBodyHeight('krakow-18-patron', 'krakow-lebron-habit'), .14);
  assert.equal(unreleasedBodyHeight('krakow-11-lebron', 'krakow-lebron'), .18);
  assert.equal(unreleasedBodyHeight('mma-zuli-07-driver', 'mma-kierowca-nocny'), .34);
  for (const scene of ['krakow-17-paker', 'spider-01', 'sushi-01', 'unrelated']) {
    assert.equal(unreleasedBodyHeight(scene, 'krakow-lebron'), undefined);
  }
});

test('exiting actor shares aircraft door sill and stair ground plane in both orientations', async () => {
  const bundle = await build({ entryPoints: ['src/lib/monteCassino.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
  const { krakowJetExitPosition } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
  for (const [w, h] of [[960, 540], [540, 960], [1920, 1080]]) {
    const start = krakowJetExitPosition(w, h, 0), end = krakowJetExitPosition(w, h, 1);
    assert.equal(end.y, h * .82);
    assert(end.x < start.x && end.y > start.y, 'actor must descend left along the stairs');
    const middle = krakowJetExitPosition(w, h, .5);
    assert(Math.abs(middle.y - (start.y + end.y) / 2) < 1e-8);
    for (const p of [start, middle, end]) {
      assert(Number.isFinite(p.x) && Number.isFinite(p.y));
      assert(p.x > 0 && p.x < w && p.y > 0 && p.y < h);
    }
  }
});


test('wide Krakow shots keep people below a storey-scale facade, not building-sized', () => {
  for (const scene of ['krakow-12-rynek-bida', 'krakow-13-ekipy', 'krakow-15-budowa', 'krakow-18-patron']) {
    const lebron = unreleasedBodyHeight(scene, scene.endsWith('patron') ? 'krakow-lebron-habit' : 'krakow-lebron');
    assert(lebron > .08 && lebron <= .14, scene);
  }
  for (const scene of ['krakow-13-ekipy', 'krakow-15-budowa']) {
    const worker = unreleasedBodyHeight(scene, 'krakow-budowlaniec');
    assert(worker < unreleasedBodyHeight(scene, 'krakow-lebron'));
    assert(worker >= .075 && worker <= .10);
  }
});


test('balcony actors fit the gate architecture while retaining their physical anchors', () => {
  for (const id of ['krakow-21-brama', 'krakow-22-pieciozlotowka']) {
    assert.equal(unreleasedBodyHeight(id, 'krakow-lebron-habit'), .14);
    assert.equal(unreleasedBodyHeight(id, 'krakow-andrzej'), .11);
  }
});
