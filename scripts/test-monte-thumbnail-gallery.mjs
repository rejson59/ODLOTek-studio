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
test('film, trailer and archived thumbnail assets exist at exact UI paths, match deliverables and meet YouTube dimensions',async()=>{
 assert.equal(MONTE_THUMBNAILS.length,6);
 for(const item of MONTE_THUMBNAILS){
 const p=`public${item.src}`;const img=await loadImage(p);
 assert.equal(img.width,item.width);assert.equal(img.height,item.height);
 assert(fs.statSync(p).size<2_000_000);
 assert.deepEqual(fs.readFileSync(p),fs.readFileSync(`deliverables/monte-miniaturki/${item.id}.jpg`));
 }
});
test('gallery shows every variant and downloads the actual JPG, without changing editor state',()=>{
 const html=renderToStaticMarkup(React.createElement(MonteThumbnailGallery));
 for(const item of MONTE_THUMBNAILS){assert(html.includes(item.src));assert(html.includes(`download="${item.id}.jpg"`));}
 assert.equal((html.match(/aria-pressed=/g)||[]).length,6);
 assert(html.includes('nie nadpisuje'));
 const tab=fs.readFileSync('src/components/ThumbnailTab.tsx','utf8');
 assert(tab.includes('episodeId === MONTE_THUMBNAIL_EPISODE && <MonteThumbnailGallery />'));
});

test('new first choices distinguish original film from both trailer formats',()=>{
 assert.deepEqual(MONTE_THUMBNAILS.slice(0,3).map(item=>item.format),['16:9','16:9','9:16']);
 assert(MONTE_THUMBNAILS[0].id.includes('film'));
 assert(MONTE_THUMBNAILS[1].id.includes('trailer'));
});
