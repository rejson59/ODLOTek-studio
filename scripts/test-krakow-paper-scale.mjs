import test from 'node:test';import assert from 'node:assert/strict';
import {build} from 'esbuild';import {createCanvas} from '@napi-rs/canvas';
const result=await build({entryPoints:['src/lib/monteCassino.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {drawFallingPapers}=await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
function bounds(handX){
 const c=createCanvas(960,540),ctx=c.getContext('2d');drawFallingPapers(ctx,960,540,540,.55,3,{x:handX,y:420});
 const data=c.data();let minX=960,minY=540,maxX=0,maxY=0,count=0;
 for(let y=0;y<540;y++)for(let x=0;x<960;x++)if(data[(y*960+x)*4+3]){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);count++;}
 return {minX,maxX,minY,maxY,count};
}
test('discarded papers originate by the rendered hand, not above the roofs',()=>{
 const a=bounds(500),b=bounds(600);assert(a.count>0);assert(a.minY>=410);assert(a.maxY<480);
 assert(a.maxX-a.minX<100);assert.equal(b.minX-a.minX,100);assert.equal(b.maxX-a.maxX,100);
 assert.equal(a.minY,b.minY);assert.equal(a.maxY,b.maxY);
});
