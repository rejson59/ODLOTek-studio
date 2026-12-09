import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import path from 'node:path';
globalThis.Image = Image;
globalThis.document = { createElement: () => createCanvas(300, 150) };
const outdir = path.resolve('tmp/mma-continuity-bundle');
await build({entryPoints:['src/lib/drawScene.ts','src/data/featuredEpisodes.ts'],outdir,bundle:true,platform:'node',format:'esm',splitting:true});
const { renderSceneFrame } = await import(`${outdir}/lib/drawScene.js`);
const { createMmaZuliAutobusEpisode } = await import(`${outdir}/data/featuredEpisodes.js`);
const base = createMmaZuliAutobusEpisode().scenes[1];
for (const [w,h,aspect] of /** @type {const} */ ([[1280,720,'16:9'],[720,1280,'9:16']])) {
  for (const background of ['room-bus-night','room-bus-morning']) {
    const scene = {...base,background,camera:'static',extras:[],speakerId:'missing',bannerText:'',overlay:'none',text:''};
    function render(id) {
      const canvas = createCanvas(w,h);
      renderSceneFrame(canvas.getContext('2d'),{...scene,id},[],aspect,'none',false,1,3,0,true);
      return canvas.data();
    }
    assert.deepEqual(render('mma-zuli-04-sleep'),render('sc-unmodified-inserted-shot'),`inserted and original ${background} shots must share the same bus set in ${aspect}`);
  }
}
console.log('MMA inserted and original bus backgrounds match in both aspect ratios: OK');
