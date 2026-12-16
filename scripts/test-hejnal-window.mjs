import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {createCanvas} from '@napi-rs/canvas';
const b=await build({entryPoints:['src/lib/monteCassino.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {drawHejnalWindow,hejnalWindowLayout}=await import(`data:text/javascript;base64,${Buffer.from(b.outputFiles[0].text).toString('base64')}`);
test('tower window has a transparent opening and a foreground sill below the face',()=>{
 for(const [w,h] of [[960,540],[405,720]]){
  const c=createCanvas(w,h),ctx=c.getContext('2d'),l=hejnalWindowLayout(w,h);
  drawHejnalWindow(ctx,w,h,false);
  assert.equal(ctx.getImageData(w/2,h*.5,1,1).data[3],0);
  assert(ctx.getImageData(2,h*.5,1,1).data[3]>0);
  ctx.clearRect(0,0,w,h);drawHejnalWindow(ctx,w,h,true);
  assert.equal(ctx.getImageData(w/2,h*.6,1,1).data[3],0);
  assert(ctx.getImageData(w/2,l.sill+8,1,1).data[3]>0);
  assert(l.top<h*.2&&l.half<w*.5);
 }
});
