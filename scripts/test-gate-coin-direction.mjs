import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createCanvas} from '@napi-rs/canvas';
import path from 'node:path';
globalThis.document={createElement:()=>createCanvas(300,150)};
const outdir=path.resolve('tmp/gate-tests');
await build({entryPoints:['src/lib/gateCoinDirection.ts','src/lib/drawCharacter.ts','src/lib/monteCassino.ts','src/lib/drawScene.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {directGateCoinScene,COIN_THROW,COIN_FINAL,GATE_CALL,coinSurpriseMouth}=await import(`${outdir}/lib/gateCoinDirection.js`);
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

test('Andrzej opens his mouth when the coin is first shown and stays surprised until swallowing',()=>{
 const scene=ep.scenes.find(s=>s.id===COIN_THROW);
 for(const p of [0,.05,.16,.3,.49,.64,.779]) {
 assert.equal(coinSurpriseMouth(COIN_THROW,'krakow-andrzej',p),.4);
 assert.equal(directGateCoinScene(scene,p*10,10).extras.find(ex=>ex.characterId==='krakow-andrzej').emotion,'shock');
 }
 assert.equal(coinSurpriseMouth(COIN_THROW,'krakow-andrzej',.78),undefined);
 assert.equal(coinSurpriseMouth(GATE_CALL,'krakow-andrzej',0),undefined);
});
test('swallowed coin never appears as gold throat bump or photo in either final shot',async()=>{
 const {drawCoinChoke,drawCoinToss}=await import(`${outdir}/lib/monteCassino.js`);
 const c=createCanvas(960,540),native=c.getContext('2d');
 let photos=0;const fills=[];
 const ctx=new Proxy(native,{
 get(target,key){if(key==='drawImage')return ()=>{photos++;};const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;},
 set(target,key,value){if(key==='fillStyle')fills.push(value);return Reflect.set(target,key,value,target);},
 });
 for(const p of [.78,.8,.9,1]) {
 drawCoinToss(ctx,960,540,540,p,{from:{x:500,y:200},mouth:{x:300,y:400}});
 drawCoinChoke(ctx,540,700,300,p*10);
 }
 assert.equal(photos,0);
 assert(fills.includes('#8fd0f2'),'sweat remains');
 assert(!fills.some(color=>['#f4e6ae','#c9a227','#e8c33c'].includes(color)),'no visible coin or gold lump');
});

test('gate: Andrzej uses lip envelope only for his quote, never narration or trailing pause',async()=>{
 const {gateQuoteWindow,gateDialogueMouth}=await import(`${outdir}/lib/gateCoinDirection.js`);
 const scene=ep.scenes.find(s=>s.id===GATE_CALL);
 const before=structuredClone(scene);
 const window=gateQuoteWindow(scene.text);
 assert(window && window.from>.4 && window.from<.8);
 assert.equal(window.to,1);
 for(const duration of [6,12,24]) {
 for(const p of [0,.1,window.from-.001]) assert.equal(gateDialogueMouth(scene,'krakow-andrzej',p*duration,duration,.8),0);
 assert.equal(gateDialogueMouth(scene,'krakow-andrzej',(window.from+.01)*duration,duration,.8),.8);
 assert.equal(gateDialogueMouth(scene,'krakow-andrzej',.9*duration,duration,0),0,'audio silence keeps mouth shut even within quote');
 for(const p of [1,1.05,1.2]) assert.equal(gateDialogueMouth(scene,'krakow-andrzej',p*duration,duration,.8),0);
 }
 assert.equal(gateDialogueMouth(scene,'krakow-lebron-habit',8,12,.8),undefined);
 assert.equal(gateDialogueMouth({...scene,id:COIN_THROW},'krakow-andrzej',0,12,.8),undefined);
 assert.equal(gateDialogueMouth({...scene,text:'Narracja bez cytatu.'},'krakow-andrzej',5,12,.8),0);
 assert.deepEqual(scene,before);
});

test('owner timing correction excludes the previously early i krzyknął lead-in',async()=>{
 const {gateQuoteWindow,gateDialogueMouth}=await import(`${outdir}/lib/gateCoinDirection.js`);
 const scene=ep.scenes.find(s=>s.id===GATE_CALL);
 const raw=gateQuoteWindow(scene.text.replace('i krzyknął:', 'i powiedział:'));
 const corrected=gateQuoteWindow(scene.text);
 assert(corrected.from>raw.from+.03);
 const early=(corrected.from-.025)*12;
 assert.equal(gateDialogueMouth(scene,'krakow-andrzej',early,12,1),0);
 assert.equal(gateDialogueMouth(scene,'krakow-andrzej',(corrected.from+.005)*12,12,1),1);
});
test('quiet astonishment draws a small round O, not the wide talking/eating mouth',async()=>{
 const {drawCharacter}=await import(`${outdir}/lib/drawCharacter.js`);
 const char=DEFAULT_CHARACTERS.find(c=>c.id==='krakow-andrzej');
 const ctx=createCanvas(480,600).getContext('2d');
 let roundO=0;const ellipse=ctx.ellipse.bind(ctx);
 ctx.ellipse=(x,y,rx,ry,...args)=>{if(rx===9&&ry===13)roundO++;ellipse(x,y,rx,ry,...args);};
 drawCharacter(ctx,char,{x:240,y:520,emotion:'shock',mouthOpen:.4,surprisedO:true,time:2});
 assert.equal(roundO,1);
});
