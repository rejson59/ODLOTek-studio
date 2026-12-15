import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['src/lib/unreleasedVisualDirection.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { directUnreleasedVisuals: direct } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);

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

test('balcony framing changes only the scoped punch zoom', () => {
  const scene = { id: 'krakow-22-pieciozlotowka', camera: 'punch-zoom' };
  assert.equal(direct(scene).camera, 'static');
  const custom = { ...scene, camera: 'pan-left' };
  assert.equal(direct(custom), custom);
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
