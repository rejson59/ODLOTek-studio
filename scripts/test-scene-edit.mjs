import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(path.join(os.tmpdir(), 'odlotek-scene-test-'));
try {
  globalThis.Image = Image;
  globalThis.document = { createElement: () => createCanvas(300, 150) };
  await build({ entryPoints: ['src/lib/drawScene.ts', 'src/lib/sceneMotion.ts', 'src/data/presets.ts', 'src/lib/characterStyle.ts', 'src/lib/drawCharacter.ts'], bundle: true, platform: 'node', format: 'esm', splitting: true, outdir: out, logLevel: 'silent' });
  const { getSceneMotion } = await import(pathToFileURL(path.join(out, 'lib/sceneMotion.js')).href);
  const { renderSceneFrame, renderYouTubeBanner } = await import(pathToFileURL(path.join(out, 'lib/drawScene.js')).href);
  const { DEFAULT_EPISODES, DEFAULT_CHARACTERS, DEFAULT_BRANDING, EMOTIONS, ARM_POSES } = await import(pathToFileURL(path.join(out, 'data/presets.js')).href);
  const { studioCharacterStyle } = await import(pathToFileURL(path.join(out, 'lib/characterStyle.js')).href);
  const { drawCharacter } = await import(pathToFileURL(path.join(out, 'lib/drawCharacter.js')).href);
  const spider = DEFAULT_CHARACTERS.find(c => c.id === 'pajaczek-mietek');
  assert.equal(studioCharacterStyle({ ...spider, bodyShape: 'pill' }).bodyShape, 'spider');
  assert.equal(studioCharacterStyle({ ...DEFAULT_CHARACTERS[0], bodyShape: 'buff' }).bodyShape, 'pill');
  assert.equal(EMOTIONS.find(e => e.id === 'laugh').label, 'XD');
  assert.ok(['drunk', 'tired', 'confused'].every(id => EMOTIONS.some(e => e.id === id)));
  assert.ok(ARM_POSES.some(p => p.id === 'thumbs-up'));
  const characterFrame = (char, emotion, armPose = 'rest') => {
    const c = createCanvas(320, 320);
    drawCharacter(c.getContext('2d'), char, { x: 160, y: 285, scale: .9, emotion, armPose, time: .2 });
    return c.toBuffer('image/png');
  };
  assert.notDeepEqual(characterFrame(spider, 'chill'), characterFrame({ ...spider, bodyShape: 'pill' }, 'chill'));
  assert.notDeepEqual(characterFrame(DEFAULT_CHARACTERS[0], 'tired'), characterFrame(DEFAULT_CHARACTERS[0], 'drunk'));
  assert.notDeepEqual(characterFrame(DEFAULT_CHARACTERS[0], 'laugh'), characterFrame(DEFAULT_CHARACTERS[0], 'smile'));
  assert.notDeepEqual(characterFrame(DEFAULT_CHARACTERS[0], 'chill', 'thumbs-up'), characterFrame(DEFAULT_CHARACTERS[0], 'chill', 'rest'));
  const banner = createCanvas(256, 144);
  renderYouTubeBanner(banner.getContext('2d'), { ...DEFAULT_BRANDING, bannerShowChar: false, bannerSubtitle: '' }, DEFAULT_CHARACTERS[0], false);
  assert.deepEqual([...banner.getContext('2d').getImageData(4, 20, 1, 1).data], [255, 230, 0, 255]);
  assert.deepEqual(getSceneMotion(undefined, 0, 2, true), { x: 0, scale: 1 });
  assert.deepEqual(getSceneMotion({ enter: 'left', exit: 'right' }, 0, 2, false), { x: 0, scale: 1 });
  const motion = { enter: 'left', exit: 'right' };
  assert.ok(getSceneMotion(motion, 0, 2, true).x < -1);
  assert.equal(getSceneMotion(motion, 1, 2, true).x, 0);
  assert.ok(getSceneMotion(motion, 2, 2, true).x > 1);
  const pop = { enter: 'pop', exit: 'pop' };
  assert.ok(getSceneMotion(pop, 0, 2, true).scale < .01);
  assert.equal(getSceneMotion(pop, 1, 2, true).scale, 1);
  assert.ok(getSceneMotion(pop, 2, 2, true).scale < .01);
  assert.ok(Number.isFinite(getSceneMotion(pop, 0.05, 0.1, true).scale));
  const base = { ...DEFAULT_EPISODES[0].scenes[0], id: 'test-scene', speakerId: DEFAULT_CHARACTERS[0].id, background: 'solid-blue', camera: 'static', overlay: 'none', extras: [], prop: undefined, text: '', speakerSlot: 'center', motion: undefined, speakerPosition: undefined };
  for (const aspect of ['16:9', '9:16']) {
    const frame = (scene, t, playing) => {
      const canvas = createCanvas(aspect === '16:9' ? 320 : 180, aspect === '16:9' ? 180 : 320);
      renderSceneFrame(canvas.getContext('2d'), scene, DEFAULT_CHARACTERS, aspect, 'none', false, t, 2, 0, playing, { fastMode: true });
      return canvas.toBuffer('image/png');
    };
    let hits = [];
    const hitCanvas = createCanvas(aspect === '16:9' ? 320 : 180, aspect === '16:9' ? 180 : 320);
    const hitScene = { ...base, text: 'Hello', bannerText: undefined, speakerPosition: { x: .25, y: .8 }, extras: [{ characterId: DEFAULT_CHARACTERS[1].id, slot: 'right', emotion: 'chill', armPose: 'rest', flipX: false, scale: 1 }], prop: { id: 'kebab', x: .5, y: .4, scale: 1, rotation: 0, stickerOutline: false, anchor: 'free' } };
    renderSceneFrame(hitCanvas.getContext('2d'), hitScene, DEFAULT_CHARACTERS, aspect, 'classic', false, .25, 2, 0, false, { fastMode: true, onHitRegions: regions => { hits = regions; } });
    assert.deepEqual(hits.map(hit => hit.kind), ['extra', 'speaker', 'prop', 'text']);
    const speakerHit = hits.find(hit => hit.kind === 'speaker');
    assert.ok(speakerHit.x <= .25 && speakerHit.x + speakerHit.width >= .25, `${aspect}: hit area follows the speaker`);
    assert.ok(hits.every(hit => Number.isFinite(hit.x) && Number.isFinite(hit.y) && hit.width > 0 && hit.height > 0));
    assert.notDeepEqual(frame(base, 1, false), frame({ ...base, speakerPosition: { x: .2, y: .8 } }, 1, false), `${aspect}: changing speaker placement must change the frame`);
    assert.notDeepEqual(frame({ ...base, motion }, 0, true), frame({ ...base, motion }, 1, true), `${aspect}: animated playback should change the frame`);
    assert.deepEqual(frame(base, 1, false), frame({ ...base, motion }, 1, false), `${aspect}: paused editor should show settled position`);
  }
  console.log('Scene motion and rendered placement: OK (16:9 and 9:16)');
} finally {
  await rm(out, { recursive: true, force: true });
}
