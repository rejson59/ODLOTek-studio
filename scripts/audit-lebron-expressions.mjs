// Native-frame visual audit; generated output stays in tmp. Mouth envelope is synthetic, not user audio.
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {createCanvas,Image,GlobalFonts} from '@napi-rs/canvas';
import fs from 'node:fs';import path from 'node:path';
class LocalImage extends Image {
  // @ts-expect-error native canvas exposes src through an accessor at runtime
  set src(value){super.src=typeof value==='string'&&value.startsWith('/')?fs.readFileSync(path.resolve('public',`.${value}`)):value;}
}
globalThis.Image=LocalImage;globalThis.document={createElement:()=>createCanvas(300,150)};
GlobalFonts.registerFromPath('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','sans-serif');
const out=path.resolve('tmp/lebron-expression-audit');fs.mkdirSync(out,{recursive:true});
await build({entryPoints:['src/lib/drawScene.ts','src/lib/drawCharacter.ts','src/data/presets.ts'],bundle:true,splitting:true,platform:'node',format:'esm',outdir:`${out}/bundle`,logLevel:'silent'});
const {renderSceneFrame}=await import(`${out}/bundle/lib/drawScene.js`);
const {drawCharacter}=await import(`${out}/bundle/lib/drawCharacter.js`);
const {DEFAULT_EPISODES,DEFAULT_CHARACTERS,EMOTIONS}=await import(`${out}/bundle/data/presets.js`);
const ep=DEFAULT_EPISODES.find(e=>e.id==='ep-krakow-monte-cassino');
const scenes=ep.scenes.filter(s=>JSON.stringify(s).includes('krakow-lebron') || s.id==='krakow-23-final');
const summary={fps:30,source:'built-in episode, authored durations, synthetic speaking envelope; no user recordings',scenes:[],emotions:EMOTIONS.map(e=>e.id)};
for(const s of scenes){
 const dur=s.durationSec+s.pauseAfterSec,n=Math.ceil(dur*30);let hashes=new Set();
 const contact=createCanvas(1440,864),cc=contact.getContext('2d');cc.fillStyle='#18202b';cc.fillRect(0,0,1440,864);
 const frame=createCanvas(720,405),ctx=frame.getContext('2d');
 const picks=new Set(Array.from({length:12},(_,i)=>Math.min(n-1,Math.round(i*(n-1)/11))));let pick=0;
 fs.mkdirSync(`${out}/${s.id}`,{recursive:true});
 for(let i=0;i<n;i++){
 const t=Math.min(dur-.001,i/30);ctx.clearRect(0,0,720,405);
 renderSceneFrame(ctx,s,DEFAULT_CHARACTERS,'16:9',ep.subtitleStyle,ep.boilEnabled,t,s.durationSec,Math.max(0,Math.sin(t*11))*.85,true,{previewCache:true,skipCharBlur:true});
 const jpg=frame.toBuffer('image/jpeg',74);fs.writeFileSync(`${out}/${s.id}/${String(i).padStart(5,'0')}.jpg`,jpg);hashes.add(createHash('sha256').update(jpg).digest('hex'));
 if(picks.has(i)){const x=pick%3*480,y=Math.floor(pick/3)*216;cc.drawImage(frame,x,y,480,196);cc.fillStyle='#fff';cc.font='12px sans-serif';cc.fillText(`${s.id} / ${t.toFixed(2)}s`,x+5,y+211);pick++;}
 }
 fs.writeFileSync(`${out}/${s.id}-contact.jpg`,contact.toBuffer('image/jpeg',90));summary.scenes.push({id:s.id,frames:n,duration:dur,distinctSignatures:hashes.size});
}
for(const id of ['krakow-lebron','krakow-lebron-habit']){
 const char=DEFAULT_CHARACTERS.find(c=>c.id===id);
 for(let page=0;page<4;page++){
 const c=createCanvas(960,1200),ctx=c.getContext('2d');ctx.fillStyle='#abb7c7';ctx.fillRect(0,0,960,1200);
 const variants=[{mouthOpen:0},{mouthOpen:.85},{blink:true,mouthOpen:0},{flipX:true,gaze:{x:1,y:-1},mouthOpen:.4}];
 for(let r=0;r<5;r++){const e=EMOTIONS[page*5+r];if(!e)break;for(let col=0;col<4;col++){ctx.save();ctx.beginPath();ctx.rect(col*240,r*240,240,240);ctx.clip();drawCharacter(ctx,char,{x:col*240+120,y:r*240+330,scale:.95,emotion:e.id,time:.4,hideShadow:true,...variants[col]});ctx.restore();ctx.fillStyle='#121820';ctx.font='14px sans-serif';ctx.fillText(`${e.id} / ${['still','speech','blink','flip+gaze'][col]}`,col*240+6,r*240+230);}}
 fs.writeFileSync(`${out}/${id}-emotions-${page}.jpg`,c.toBuffer('image/jpeg',94));
 }
}
fs.writeFileSync(`${out}/summary.json`,JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
fs.writeFileSync(`${out}/review.html`, `<!doctype html><html lang="pl"><meta charset="utf-8"><title>Audyt twarzy LeBrona</title><style>body{background:#10151e;color:#e2e8f0;font:15px system-ui;margin:24px auto;max-width:1100px;padding:12px}img{width:100%;background:#000}button,select,input{margin:8px;padding:9px}input{width:60%}p{color:#94a3b8}</style><h1>LeBron — kontrola scen</h1><p>Wszystkie wyrenderowane klatki 30 FPS. Czasy scen z wersji wbudowanej, syntetyczna obwiednia mowy, bez nagrań użytkownika. Podgląd może pomijać klatki, jeśli przeglądarka nie nadąża; suwak pozwala sprawdzić każdą osobno.</p><select id="scene"></select><button id="play">Odtwórz / pauza</button><input id="seek" type="range" min="0" value="0"><span id="status"></span><img id="frame"><script>const data=${JSON.stringify(summary)};const list=document.querySelector('#scene'),seek=document.querySelector('#seek'),img=document.querySelector('#frame'),status=document.querySelector('#status');data.scenes.forEach((s,i)=>{const o=new Option(s.id,i);list.add(o)});let frame=0,playing=false,start=0;function draw(){const s=data.scenes[+list.value];seek.max=s.frames-1;seek.value=frame;img.src='./'+s.id+'/'+String(frame).padStart(5,'0')+'.jpg';status.textContent=frame+'/'+(s.frames-1)+' · '+(frame/30).toFixed(2)+' s'}list.onchange=()=>{playing=false;frame=0;draw()};seek.oninput=()=>{playing=false;frame=+seek.value;draw()};document.querySelector('#play').onclick=()=>{playing=!playing;start=performance.now()-frame/30*1000};function tick(now){if(playing){const n=Math.floor((now-start)*.03),last=data.scenes[+list.value].frames-1;if(n!==frame){frame=Math.min(last,n);draw()}if(frame===last)playing=false}requestAnimationFrame(tick)}draw();requestAnimationFrame(tick);</script></html>`);
