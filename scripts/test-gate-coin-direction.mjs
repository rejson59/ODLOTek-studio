import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createCanvas} from '@napi-rs/canvas';
import path from 'node:path';
globalThis.document={createElement:()=>createCanvas(300,150)};
const outdir=path.resolve('tmp/gate-tests');
await build({entryPoints:['src/lib/gateCoinDirection.ts','src/lib/drawCharacter.ts','src/lib/drawScene.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {directGateCoinScene,COIN_THROW,COIN_FINAL,GATE_CALL}=await import(`${outdir}/lib/gateCoinDirection.js`);
const {getCharacterMouthPosition,getCharacterHandPosition}=await import(`${outdir}/lib/drawCharacter.js`);
const {renderSceneFrame}=await import(`${outdir}/lib/drawScene.js`);
const {DEFAULT_EPISODES,DEFAULT_CHARACTERS}=await import(`${outdir}/data/presets.js`);
const ep=DEFAULT_EPISODES.find(e=>e.id==='ep-krakow-monte-cassino');
test('gate and coin direction preserve dialogue/audio/timing and never mutate saved scenes',()=>{
 for(const id of [GATE_CALL,COIN_THROW,COIN_FINAL]) {
 const scene={...ep.scenes.find(s=>s.id===id),audioId:'keep-audio'}; const before=structuredClone(scene);
 for(const t of [0,1.6,6.4,7.8,9.9]) {
 const frame=directGateCoinScene(scene,t,10);
 for(const key of ['text','audioId','durationSec','pauseAfterSec','speakerId','id']) assert.deepEqual(frame[key],scene[key]);
 if(id===COIN_FINAL||id===COIN_THROW&&t>=7.8) {
 const actor=frame.extras.find(ex=>ex.characterId===(id===COIN_FINAL?'krakow-andrzej-zastepca':'krakow-andrzej'));
 assert.equal(actor.emotion,'panic');assert.equal(actor.armPose,'hold');
 }
 } assert.deepEqual(scene,before);
 }
 const other={...ep.scenes[0],id:'published-example'};assert.equal(directGateCoinScene(other,0,10),other);
});
test('mouth and hand anchors follow translation and scaling rather than frame fractions',()=>{
 const ch=DEFAULT_CHARACTERS.find(c=>c.id==='krakow-andrzej');
 for(const anchor of [getCharacterMouthPosition,getCharacterHandPosition]) {
 const a=anchor(ch,{x:100,y:200,scale:1,time:2});const b=anchor(ch,{x:150,y:270,scale:1,time:2});
 assert(Math.abs(b.x-a.x-50)<1e-8);assert(Math.abs(b.y-a.y-70)<1e-8);
 const c=anchor(ch,{x:100,y:200,scale:2,time:2});assert(Math.abs(c.x-100-2*(a.x-100))<1e-8);assert(Math.abs(c.y-200-2*(a.y-200))<1e-8);
 }
});
test('gate, flight, impact and sustained choking render in both aspect ratios',()=>{
 for(const [w,h,aspect] of /** @type {const} */ ([[960,540,'16:9'],[540,960,'9:16']])) {
 const ctx=createCanvas(w,h).getContext('2d');
 for(const id of [GATE_CALL,COIN_THROW,COIN_FINAL]) for(const t of [0,1.6,4,6.4,7.79,7.8,9.99]) renderSceneFrame(ctx,ep.scenes.find(s=>s.id===id),DEFAULT_CHARACTERS,aspect,'none',false,t,10,0,true,{previewCache:true,fastMode:false});
 }
});
