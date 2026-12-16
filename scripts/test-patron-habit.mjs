import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createCanvas} from '@napi-rs/canvas';
import path from 'node:path';
const outdir=path.resolve('tmp/habit-tests');
await build({entryPoints:['src/lib/drawCharacter.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {drawCharacter}=await import(`${outdir}/lib/drawCharacter.js`);
const {DEFAULT_CHARACTERS}=await import(`${outdir}/data/presets.js`);
const patron=DEFAULT_CHARACTERS.find(ch=>ch.id==='krakow-lebron-habit');
test('patron has native habit in every preview, supports explicit override and leaves saved character unchanged',()=>{
 const before=structuredClone(patron);
 const render=(options)=>{const c=createCanvas(480,600);drawCharacter(c.getContext('2d'),patron,{x:240,y:530,scale:1.3,time:2,hideShadow:true,...options});return c.toBuffer('image/png');};
 assert.deepEqual(render({}),render({patronHabit:true}));
 assert.notDeepEqual(render({}),render({patronHabit:false}));
 assert.deepEqual(patron,before);
});
test('habit stays attached through pointing, crossed arms and custom coin hand targets',()=>{
 for(const flipX of [false,true]) for(const armPose of /** @type {const} */ (['rest','crossed','point','hold'])) {
 const c=createCanvas(480,600);const ctx=c.getContext('2d');const texts=[];
 const fillText=ctx.fillText.bind(ctx);ctx.fillText=(text,...args)=>{texts.push(text);fillText(text,...args);};
 drawCharacter(ctx,patron,{x:240,y:530,scale:1.3,time:2,patronHabit:true,flipX,armPose,handTargetOverride:armPose==='hold'?{lx:100,ly:-180,bringFront:true}:undefined});
 assert.deepEqual(texts,['23']);
 }
});
