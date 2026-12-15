import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas } from '@napi-rs/canvas';
import path from 'node:path';
globalThis.document = { createElement: () => createCanvas(300, 150) };
const outdir = path.resolve('tmp/patron-test');
await build({entryPoints:['src/lib/patronScene.ts','src/lib/drawScene.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const { directPatronScene, PATRON_SCENE_ID } = await import(`${outdir}/lib/patronScene.js`);
const { renderSceneFrame } = await import(`${outdir}/lib/drawScene.js`);
const { DEFAULT_EPISODES, DEFAULT_CHARACTERS } = await import(`${outdir}/data/presets.js`);
const ep = DEFAULT_EPISODES.find(e => e.id === 'ep-krakow-monte-cassino');
const source = ep.scenes.find(s => s.id === PATRON_SCENE_ID);

test('studio scene 19 has three visual beats and preserves source text/audio/timing', () => {
  assert.equal(ep.scenes[18].id, PATRON_SCENE_ID);
  const scene = {...source,audioId:'unchanged',audioTrimStart:.2,audioTrimEnd:19.4,durationSec:19.2};
  const before = structuredClone(scene);
  const early = directPatronScene(scene, 1, 19.2);
  const habit = directPatronScene(scene, 9, 19.2);
  const shot = directPatronScene(scene, 17, 19.2);
  assert(early.extras.some(ex => ex.characterId === 'krakow-lebron'));
  assert(habit.extras.some(ex => ex.characterId === 'krakow-lebron-habit'));
  assert.equal(shot.extras.find(ex=>ex.characterId==='krakow-gap-drugi').armPose,'both-up');
  for (const frame of [early, habit, shot]) for (const key of ['id','text','speakerId','audioId','audioTrimStart','audioTrimEnd','durationSec','pauseAfterSec']) assert.deepEqual(frame[key],scene[key]);
  assert.deepEqual(scene,before);
  const other = {...scene,id:'spider-01'};
  assert.equal(directPatronScene(other,1,19.2),other);
});

test('expanded patron shot never requests per-character blur or full-frame additive rays', () => {
  for (const [w,h,aspect] of /** @type {const} */ ([[960,540,'16:9'],[540,960,'9:16']])) {
    const c = createCanvas(w,h), native = c.getContext('2d');
    let blurs=0,additive=0;
    const ctx = new Proxy(native, {
      get(target,key) {const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;},
      set(target,key,value) {
        if(key==='filter' && String(value).startsWith('blur(')) blurs++;
        if(key==='globalCompositeOperation' && value==='lighter') additive++;
        return Reflect.set(target,key,value,target);
      },
    });
    for (const t of [1,9,14,16.5,18.5]) renderSceneFrame(ctx, source, DEFAULT_CHARACTERS, aspect, 'none', false, t, 19.2, 0, true, {previewCache:true,fastMode:false});
    assert.equal(blurs,0);assert.equal(additive,0);
  }
});
