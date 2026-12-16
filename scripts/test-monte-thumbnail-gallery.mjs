import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {loadImage} from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const outdir=path.resolve('tmp/gallery-test');
await build({entryPoints:['src/components/MonteThumbnailGallery.tsx','src/data/monteThumbnailGallery.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,packages:'external',logLevel:'silent'});
const {MonteThumbnailGallery}=await import(`${outdir}/components/MonteThumbnailGallery.js`);
const {MONTE_THUMBNAILS}=await import(`${outdir}/data/monteThumbnailGallery.js`);
test('three curated film and trailer assets exist at exact UI paths, match deliverables and meet YouTube dimensions',async()=>{
 assert.equal(MONTE_THUMBNAILS.length,3);
 for(const item of MONTE_THUMBNAILS){
 const p=`public${item.src}`;const img=await loadImage(p);
 assert.equal(img.width,item.width);assert.equal(img.height,item.height);
 assert(fs.statSync(p).size<2_000_000);
 assert.deepEqual(fs.readFileSync(p),fs.readFileSync(`deliverables/monte-miniaturki/${item.src.split('/').pop()}`));
 }
});
test('quiet gallery has exactly three selectors, one preview and one download; editor is opt-in',()=>{
 const html=renderToStaticMarkup(React.createElement(MonteThumbnailGallery));
 assert.equal((html.match(/aria-pressed=/g)||[]).length,3);
 assert.equal((html.match(/<img /g)||[]).length,1);
 assert.equal((html.match(/download=/g)||[]).length,1);
 assert(html.includes(MONTE_THUMBNAILS[0].src));
 assert(!html.includes('monte-1.jpg'));assert(!html.includes('bg-yellow-300/'));
 assert(html.includes('nie nadpisuje'));
 const tab=fs.readFileSync('src/components/ThumbnailTab.tsx','utf8');
 assert(tab.includes('isMonte && !showCustomEditor && <MonteThumbnailGallery />'));
 assert(tab.includes('hidden={isMonte && !showCustomEditor}'));
 assert(tab.includes('Edytor własny'));assert(tab.includes('Test A/B — opcjonalnie'));
 assert(tab.includes('Szablony startowe — opcjonalnie'));
});

test('new first choices distinguish original film from both trailer formats',()=>{
 assert.deepEqual(MONTE_THUMBNAILS.slice(0,3).map(item=>item.format),['16:9','16:9','9:16']);
 assert(MONTE_THUMBNAILS[0].id.includes('film'));
 assert(MONTE_THUMBNAILS[1].id.includes('trailer'));
});
