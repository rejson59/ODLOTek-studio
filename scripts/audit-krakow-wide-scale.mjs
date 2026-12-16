// Reproducible wide-shot scale review, both orientations; no user recordings.
import {build} from 'esbuild';
import {createCanvas,Image,GlobalFonts} from '@napi-rs/canvas';
import fs from 'node:fs';import path from 'node:path';
class LocalImage extends Image {
  // @ts-expect-error native canvas exposes src through an accessor at runtime
  set src(value){super.src=typeof value==='string'&&value.startsWith('/')?fs.readFileSync(path.resolve('public',`.${value}`)):value;}
}
globalThis.Image=LocalImage;globalThis.document={createElement:()=>createCanvas(300,150)};
GlobalFonts.registerFromPath('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','sans-serif');
const all=process.argv.includes('--all');
const out=path.resolve(all?'tmp/krakow-whole-review':'tmp/krakow-wide-scale');fs.mkdirSync(out,{recursive:true});
await build({entryPoints:['src/lib/drawScene.ts','src/data/presets.ts'],bundle:true,splitting:true,platform:'node',format:'esm',outdir:`${out}/bundle`,logLevel:'silent'});
const {renderSceneFrame}=await import(`${out}/bundle/lib/drawScene.js`);
const {DEFAULT_EPISODES,DEFAULT_CHARACTERS}=await import(`${out}/bundle/data/presets.js`);
const ep=DEFAULT_EPISODES.find(e=>e.id==='ep-krakow-monte-cassino');
for(const scene of ep.scenes.filter(s=>all || /krakow-(10|11|12|13|14|15|18|21|22)-/.test(s.id))){
 for(const aspect of ['16:9','9:16']){
  const w=aspect==='16:9'?960:405,h=aspect==='16:9'?540:720;
  const c=createCanvas(w,h),sheet=createCanvas(w*3,h+28),ctx=c.getContext('2d'),sc=sheet.getContext('2d');
  sc.fillStyle='#202633';sc.fillRect(0,0,sheet.width,sheet.height);
  for(const [i,t] of [.05,.55,.95].entries()){
   ctx.clearRect(0,0,w,h);renderSceneFrame(ctx,scene,DEFAULT_CHARACTERS,aspect,ep.subtitleStyle,ep.boilEnabled,scene.durationSec*t,scene.durationSec,.4,true,{previewCache:true,skipCharBlur:true});
   sc.drawImage(c,i*w,0);sc.fillStyle='#fff';sc.font='16px sans-serif';sc.fillText(`${scene.id} / ${aspect} / ${Math.round(t*100)}%`,i*w+8,h+20);
   fs.writeFileSync(`${out}/${scene.id}-${aspect.replace(':','x')}-${i}.jpg`,c.toBuffer('image/jpeg',90));
  }
  fs.writeFileSync(`${out}/${scene.id}-${aspect.replace(':','x')}-contact.jpg`,sheet.toBuffer('image/jpeg',88));
 }
}
console.log(`Rendered ${all?ep.scenes.length:9} scenes × 2 orientations × 3 times.`);
