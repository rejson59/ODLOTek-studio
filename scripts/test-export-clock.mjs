import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/lib/exportFrameClock.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {exportFrameClock,exportFrameRest}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
test('frame timestamps remain contiguous and exact over an hour at all supported frame rates',()=>{
 for(const fps of [24,30,60]) {
 let end=0;
 for(let f=0;f<fps*3600;f++){const c=exportFrameClock(f,fps);assert.equal(c.timestamp,end);assert(c.duration>0);end=c.timestamp+c.duration;}
 assert.equal(end,3_600_000_000);
 }
});
test('balanced cooling reduces forced waiting without removing any frames; quiet remains unchanged',()=>{
 for(const work of [4,12,25,50]) {
 let old=0,current=0;
 for(let f=0;f<300;f++) {
 if(f%4===0)old+=Math.min(12,Math.max(3,Math.round(work*.4)));
 current+=exportFrameRest('balanced',f,work);
 assert.equal(exportFrameRest('turbo',f,work),0);
 assert.equal(exportFrameRest('quiet',f,work),Math.min(22,Math.max(5,Math.round(work*1.05))));
 }assert(current<old/2);
 console.log(`300 frames, work ${work}ms: cooling ${old} → ${current}ms (scheduling model, not a browser benchmark)`);
 }
});
