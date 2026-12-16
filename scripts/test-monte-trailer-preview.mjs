import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const outdir=path.resolve('tmp/trailer-preview-test');
const events=[];globalThis.__previewEvents=events;
const mock={
 audioEngine:`export const computeTextLipSync=()=>.2; export const getAudioContext=()=>({}); export async function resolveSceneAudio(s,c,mode,rate){globalThis.__previewEvents.push(['audio',s.id,mode,rate]);return {sceneId:s.id,voiceBuffer:s.audioId?{}:null,isRealMic:!!s.audioId,speakDurationSec:1,totalDurationSec:1.5,lipEnvelope:null}} export async function mixFullEpisodeAudio(ep,r,i,o){return {duration:i+r.length*1.5+o}}`,
 audioStore:`export async function preloadStaticImage(){} export async function preloadCustomImage(){}`,
 musicBed:`export async function loadMusicBedForMix(){return null}`,
 drawScene:`export const INTRO_DURATION_SEC=2,OUTRO_DURATION_SEC=2,YT_PROMO_OUTRO_DURATION_SEC=2.6,CLIFFHANGER_DURATION_SEC=2,REWIND_CARD_DURATION_SEC=2; export const getCanvasSize=()=>({w:960,h:540}); export function renderIntroCard(){globalThis.__previewEvents.push(['intro'])} export function renderSceneFrame(ctx,s,c,a,style,b,t){globalThis.__previewEvents.push(['scene',s.id,a,t])} export const renderOutroCard=()=>{};export const renderCliffhangerCard=()=>{};export const renderRewindIntertitle=()=>{};export const renderYouTubeTrailerOutro=()=>{};export const renderThumbnail=()=>{};export const drawPartBadgeOverlay=()=>{};export const clearBackgroundCache=()=>{};`,
};
await build({entryPoints:['src/lib/videoExporter.ts','src/components/MonteTrailerPreview.tsx'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,packages:'external',logLevel:'silent',plugins:[{name:'preview-fixtures',setup(b){b.onLoad({filter:/\/(audioEngine|audioStore|musicBed|drawScene)\.ts$/},args=>({contents:mock[path.basename(args.path,'.ts')],loader:'js'}));}}]});
const {createMonteTrailerPreview}=await import(`${outdir}/lib/videoExporter.js`);
const {MonteTrailerPreview}=await import(`${outdir}/components/MonteTrailerPreview.js`);
const fakeCtx={canvas:{width:540,height:960},save(){},restore(){},translate(){},scale(){},fillRect(){},drawImage(){events.push(['composite'])},fillText(text){events.push(['text',text])}};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>fakeCtx})};
const episode={id:'ep-krakow-monte-cassino',includeIntro:true,aspectRatio:'16:9',scenes:[{id:'start',audioId:'recording',text:'Start'},{id:'krakow-19-andrzej',text:'Andrzej?'},{id:'after',text:'Excluded'}]};
test('preview uses original chronological excerpt, actual-audio timing, no intro, shared portrait compositor and no final CTA',async()=>{
 events.length=0;const before=JSON.stringify(episode);
 const p=await createMonteTrailerPreview(episode,[]);
 assert.equal(p.duration,3);assert.deepEqual(p.missingRecordings,[2]);
 assert.deepEqual(events.filter(e=>e[0]==='audio').map(e=>e.slice(1)),[['start','silent',24000],['krakow-19-andrzej','silent',24000]]);
 p.render(fakeCtx,0);assert(!events.some(e=>e[0]==='intro'));assert(events.some(e=>e[0]==='scene'&&e[1]==='start'));
 events.length=0;p.render(fakeCtx,.25);assert(events.some(e=>e[0]==='scene'&&e[1]==='start'&&e[2]==='16:9'));
 assert(events.some(e=>e[0]==='composite'));assert(!events.some(e=>e[0]==='text'));
 events.length=0;p.render(fakeCtx,1.75);assert(events.some(e=>e[0]==='scene'&&e[1]==='krakow-19-andrzej'));
 events.length=0;p.render(fakeCtx,p.duration);assert(events.some(e=>e[0]==='scene'&&e[1]==='krakow-19-andrzej'));assert(!events.some(e=>e[0]==='text'));
 assert.equal(JSON.stringify(episode),before);
});
test('cancelled preview does not resolve scenes or retain playable output',async()=>{
 events.length=0;const c=new AbortController();c.abort();
 await assert.rejects(createMonteTrailerPreview(episode,[],c.signal),{name:'AbortError'});
 assert.equal(events.length,0);
});
test('player exposes loading state, play, seek and reset before rendering any MP4',()=>{
 const html=renderToStaticMarkup(React.createElement(MonteTrailerPreview,{episode,characters:[]}));
 for(const text of ['Podgląd zwiastuna','Przygotowywanie obrazu','Odtwórz zwiastun','Przewiń zwiastun','Zwiastun od początku','bez renderowania MP4'])assert(html.includes(text),text);
 const source=fs.readFileSync('src/components/MonteTrailerPreview.tsx','utf8');
 for(const code of ['controller.abort(); stop();','ctx.currentTime - started','source.current.disconnect()','visibilitychange','if (!active) pause()','epoch.current !== token'])assert(source.includes(code),code);
 const studio=fs.readFileSync('src/components/StudioTab.tsx','utf8');assert(studio.includes('active={!trailerExport}'));assert(studio.includes('if (exportOpen || teleprompterOpen || trailerProject) return;'));
});

test('trailer export and generic teaser do not append end-card overrides',()=>{
 const exporter=fs.readFileSync('src/lib/videoExporter.ts','utf8');
 const recipe=exporter.slice(exporter.indexOf('if (opts.monteTrailer) {'),exporter.indexOf('// Optional arbitrary scene sequence'));
 assert(recipe.includes('showBadge:false}'));assert(!recipe.includes('ytPromoOutro:'));
 const teaser=fs.readFileSync('src/components/TeaserMakerPanel.tsx','utf8');
 assert(!teaser.includes('ytPromoOutro:'));assert(!teaser.includes('Podgląd końca'));assert(teaser.includes('hasYtOutro: false'));
});
