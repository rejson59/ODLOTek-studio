import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {createCanvas} from '@napi-rs/canvas';import fs from 'node:fs';
const bundle=await build({entryPoints:['src/lib/monteCassino.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {drawGroundPigeons}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
test('ground pigeons have bounded ground-level geometry and actual time variation',()=>{
 for(const [w,h] of [[960,540],[405,720]]){
  const frames=[0,2].map(t=>{const c=createCanvas(w,h);drawGroundPigeons(c.getContext('2d'),w,h,t);return c.data();});
  assert.notDeepEqual(frames[0],frames[1]);let count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(frames[0][(y*w+x)*4+3]){count++;assert(y>h*.83&&y<h*.91);}
  assert(count>20);
 }
});
test('city rubble is behind the musician, not a foreground band across his face',()=>{
 const source=fs.readFileSync('src/lib/monteCassino.ts','utf8');
 const back=source.slice(source.indexOf('export function drawKrakowSetBack'),source.indexOf('export function drawKrakowSetFront'));
 const front=source.slice(source.indexOf('export function drawKrakowSetFront'),source.indexOf('function drawJet'));
 assert(back.includes('drawTowerRuin(ctx,w,h,u,time,t)'));assert(!front.includes('drawTowerRuin(ctx,'));
});
