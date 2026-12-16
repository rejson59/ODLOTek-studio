import {build} from 'esbuild';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
globalThis.document={createElement:()=>createCanvas(300,150)};
GlobalFonts.registerFromPath('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','sans-serif');
GlobalFonts.registerFromPath('scripts/assets/fonts/ShantellSans-ExtraBold.ttf','Shantell Sans');
const outdir=path.resolve('tmp/channel-thumbs');
await build({entryPoints:['src/lib/drawScene.ts','src/data/presets.ts','src/data/monteThumbnailDesigns.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {renderThumbnail}=await import(`${outdir}/lib/drawScene.js`);
const {DEFAULT_CHARACTERS}=await import(`${outdir}/data/presets.js`);
const designs=await import(`${outdir}/data/monteThumbnailDesigns.js`);
/** @type {Array<[string,number,number,import('../src/types/studio').ThumbnailConfig]>} */
// Film artwork is the owner-supplied PNG: never overwrite it with a generated rendering.
const targets=[['monte-trailer-channel-v3',1280,720,designs.MONTE_TRAILER_THUMB],['monte-trailer-vertical-v3',1080,1920,designs.MONTE_TRAILER_VERTICAL_THUMB]];
for(const [name,w,h,config] of targets){
 const c=createCanvas(w,h);renderThumbnail(c.getContext('2d'),config,DEFAULT_CHARACTERS,{showSafeZones:false});
 const jpg=c.toBuffer('image/jpeg',94);
 for(const dir of ['deliverables/monte-miniaturki','public/assets/krakow/thumbnails']){fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(`${dir}/${name}.jpg`,jpg);}
 console.log(name,jpg.length);
}
