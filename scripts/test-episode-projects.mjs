import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const outdir=path.resolve('tmp/episode-project-tests');
await build({entryPoints:['src/lib/episodeProjects.ts','src/lib/publishKit.ts','src/components/EpisodeProjectBranch.tsx'],bundle:true,splitting:true,format:'esm',platform:'node',packages:'external',outdir,logLevel:'silent'});
const {getEpisodeProjects}=await import(`${outdir}/lib/episodeProjects.js`);
const {createShortEpisodeFromRange}=await import(`${outdir}/lib/publishKit.js`);
const {EpisodeProjectBranch}=await import(`${outdir}/components/EpisodeProjectBranch.js`);
const root={id:'root',title:'Film',aspectRatio:'16:9',published:true,scenes:[{id:'s1',text:'Tekst',extras:[],voiceEffects:{},audioId:'original'}]};
test('explicit parent links group clips once; old, missing-parent and cyclic records remain reachable',()=>{
 const child={...root,id:'short',parentEpisodeId:'root'};
 const records=[root,child,{...root,id:'orphan',parentEpisodeId:'deleted'},{...root,id:'a',parentEpisodeId:'b'},{...root,id:'b',parentEpisodeId:'a'},{...root,id:'self',parentEpisodeId:'self'}];
 const projects=getEpisodeProjects(records);
 assert.deepEqual(projects.map(p=>p.episode.id),['root','orphan','a','b','self']);
 assert.deepEqual(projects[0].cuts.map(c=>c.id),['short']);
 assert.equal(projects.reduce((n,p)=>n+1+p.cuts.length,0),records.length);
});
test('new short keeps persisted source link, unpublished status and leaves source untouched',()=>{
 const before=JSON.stringify(root);
 const short=createShortEpisodeFromRange(root,0,0);
 assert.equal(short.parentEpisodeId,root.id);assert.equal(short.derivativeKind,'short');assert.equal(short.published,false);
 assert.equal(short.scenes[0].audioId,'original');assert.notEqual(short.scenes[0].id,'s1');assert.equal(JSON.stringify(root),before);
 const second=createShortEpisodeFromRange(short,0,0);
 assert.equal(second.parentEpisodeId,root.id);
 const restored=JSON.parse(JSON.stringify([root,short]));
 assert.equal(getEpisodeProjects(restored)[0].cuts.length,1);
});
test('Monte branch exposes discoverable linked trailer and format, not an invented MP4',()=>{
 const html=renderToStaticMarkup(React.createElement(EpisodeProjectBranch,{episode:{...root,id:'ep-krakow-monte-cassino',scenes:[{id:'krakow-19-andrzej'}]},cuts:[],activeId:root.id,onSelect(){},onTrailer(){},onCreateCut(){}},React.createElement('span',null,'Monte')));
 for(const text of ['aria-expanded="true"','Film główny','Zwiastun','9:16','Połączony z filmem głównym','Dodaj short'])assert(html.includes(text),text);
 assert(!html.includes('.mp4'));
});
test('non-Monte project supports clips but does not advertise unsupported Monte recipe',()=>{
 const html=renderToStaticMarkup(React.createElement(EpisodeProjectBranch,{episode:root,cuts:[{...root,id:'short',title:'Mój short',aspectRatio:'9:16'}],activeId:'short',onSelect(){},onTrailer(){},onCreateCut(){}}));
 assert(!html.includes('Zwiastun'));assert(html.includes('Mój short'));assert(html.includes('aria-current="true"'));
});
test('desktop and mobile share project tree; dedicated trailer export cannot default to full movie',()=>{
 const studio=fs.readFileSync('src/components/StudioTab.tsx','utf8');
 assert(studio.includes('projectRoots.filter((ep) => !ep.published).map(renderProject)'));
 assert(studio.includes('{work.map(renderProject)}'));
 assert(studio.includes('trailerOnly />'));
 assert(studio.includes('prepareMonteTrailer(episodes.find'));
 const exp=fs.readFileSync('src/components/ExportModal.tsx','utf8');
 assert(exp.includes('monteTrailer = trailerOnly'));
 assert(exp.includes('handleStart(trailerOnly)'));
 assert(exp.includes("z-50"));
 assert(studio.includes("initialClip={exportClip}"));
 assert(exp.includes('!trailerOnly && episode.scenes.length > 1'));
});
