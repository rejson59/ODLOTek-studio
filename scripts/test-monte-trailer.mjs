import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createCanvas} from '@napi-rs/canvas';
import path from 'node:path';
import fs from 'node:fs';
globalThis.document={createElement:()=>createCanvas(300,150)};
const outdir=path.resolve('tmp/trailer-tests');
await build({entryPoints:['src/lib/monteTrailer.ts','src/lib/drawScene.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {prepareMonteTrailer,paintPortraitTrailer}=await import(`${outdir}/lib/monteTrailer.js`);
const {renderSceneFrame}=await import(`${outdir}/lib/drawScene.js`);
const {DEFAULT_EPISODES,DEFAULT_CHARACTERS}=await import(`${outdir}/data/presets.js`);
const ep=DEFAULT_EPISODES.find(e=>e.id==='ep-krakow-monte-cassino');
test('trailer preserves every source scene through the question, without changing the episode',()=>{
 const before=structuredClone(ep),trailer=prepareMonteTrailer(ep);
 assert.equal(trailer.scenes.at(-1).id,'krakow-19-andrzej');
 assert.equal(trailer.scenes.at(-1).text,'A co z Andrzejem Cieślikiem?');
 assert.equal(trailer.includeIntro,false);assert.equal(trailer.aspectRatio,'16:9');assert.equal(trailer.includeOutro,false);
 assert.deepEqual(trailer.scenes,ep.scenes.slice(0,20));assert.deepEqual(ep,before);
 assert.throws(()=>prepareMonteTrailer({...ep,id:'other'}));
 assert.throws(()=>prepareMonteTrailer({...ep,scenes:[]}));
});
test('portrait frame contains the entire horizontal source; moving blur behind, no intro/outro CTA',()=>{
 const source=createCanvas(1280,720),out=createCanvas(720,1280),native=out.getContext('2d');
 const calls=[],texts=[],filters=[];
 const ctx=new Proxy(native,{get(target,key){if(key==='drawImage')return(...args)=>{calls.push(args);Reflect.apply(target.drawImage,target,args);};if(key==='fillText')return(text,...args)=>{texts.push(text);Reflect.apply(target.fillText,target,[text,...args]);};const v=Reflect.get(target,key,target);return typeof v==='function'?v.bind(target):v;},set(target,key,value){if(key==='filter')filters.push(value);return Reflect.set(target,key,value,target);}});
 paintPortraitTrailer(ctx,source,false);
 assert.equal(calls.length,2);assert.equal(calls[1].length,5,'no source cropping rectangle');
 assert.deepEqual(calls[1].slice(1),[0,437.5,720,405]);
 assert(filters.some(f=>f.startsWith('blur(')));assert.equal(texts.length,0);
 paintPortraitTrailer(ctx,source,true);assert.equal(texts.length,0,'no advertising end card, even on legacy ending flag');
});
test('trailer render smoke keeps original landscape staging within portrait canvas',()=>{
 const source=createCanvas(1280,720),out=createCanvas(720,1280);
 const scene=ep.scenes.find(s=>s.id==='krakow-18-patron');
 renderSceneFrame(source.getContext('2d'),scene,DEFAULT_CHARACTERS,'16:9','shorts-pop',false,9,19.2,.3,true,{previewCache:true});
 paintPortraitTrailer(out.getContext('2d'),source,false);
 fs.writeFileSync('tmp/monte-trailer-preview.png',out.toBuffer('image/png'));
});
