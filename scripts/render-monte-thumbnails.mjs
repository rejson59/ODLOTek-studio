import {build} from 'esbuild';
import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
const outdir=path.resolve('tmp/monte-thumbnails-bundle');
await build({entryPoints:['src/lib/drawCharacter.ts','src/lib/monteCassino.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {drawCharacter}=await import(`${outdir}/lib/drawCharacter.js`);
const {drawKrakowBackground}=await import(`${outdir}/lib/monteCassino.js`);
const {DEFAULT_CHARACTERS}=await import(`${outdir}/data/presets.js`);
const dest='deliverables/monte-miniaturki';fs.mkdirSync(dest,{recursive:true});
GlobalFonts.registerFromPath('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','Monte Sans');
const W=1280,H=720;
function text(ctx,word,x,y,size,color='#fff4d0') {
 ctx.save();ctx.font=`bold ${size}px 'Monte Sans'`;
 const maxWidth = 1160;
 while(ctx.measureText(word).width > maxWidth && size > 18) {size--;ctx.font=`bold ${size}px 'Monte Sans'`;} ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.lineJoin='round';ctx.strokeStyle='#10151d';ctx.lineWidth=14;ctx.strokeText(word,x,y);ctx.fillStyle=color;ctx.fillText(word,x,y);ctx.restore();
}
function actor(ctx,id,x,y,scale,emotion,flipX=false,armPose='rest') {
 const ch=DEFAULT_CHARACTERS.find(c=>c.id===id);
 drawCharacter(ctx,ch,{x,y,scale,emotion,flipX,armPose,time:2,hideShadow:true,patronHabit:id==='krakow-lebron-habit',surprisedO:id==='krakow-andrzej'&&emotion==='shock'});
}
function background(ctx,bg,x,width,height=560) {
 const layer=createCanvas(width,height);drawKrakowBackground(layer.getContext('2d'),bg,width,height,0);ctx.drawImage(layer,x,0);
}
function label(ctx,caption,x,y,color='#ffda38') {
 ctx.save();ctx.font="bold 27px 'Monte Sans'";const tw=ctx.measureText(caption).width;
 ctx.fillStyle='#10151d';ctx.fillRect(x-14,y-31,tw+28,46);ctx.fillStyle=color;ctx.fillText(caption,x,y);ctx.restore();
}
function headline(ctx,caption,y,size=96) {
 ctx.font=`bold ${size}px 'Monte Sans'`;while(ctx.measureText(caption).width>1160){size--;ctx.font=`bold ${size}px 'Monte Sans'`;}
 const x=(W-ctx.measureText(caption).width)/2;text(ctx,caption,x,y,size,'#ffdf45');
}
for(const variant of [1,2,3]) {
 const c=createCanvas(W,H),ctx=c.getContext('2d');
 ctx.fillStyle='#10151d';ctx.fillRect(0,0,W,H);
 if(variant===1) {
  background(ctx,'room-rynek',0,640);background(ctx,'room-montecassino',640,640);
  ctx.fillStyle='#10151d';ctx.fillRect(635,0,10,560);
  label(ctx,'KRAKÓW: WCZORAJ',35,52);label(ctx,'DZISIAJ?!',935,52);
  // Before/after arrow links the actual sets, rather than a detached gag.
  ctx.save();ctx.translate(570,185);ctx.fillStyle='#ffdf45';ctx.strokeStyle='#10151d';ctx.lineWidth=9;
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(110,0);ctx.lineTo(110,-32);ctx.lineTo(185,40);ctx.lineTo(110,112);ctx.lineTo(110,80);ctx.lineTo(0,80);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  actor(ctx,'krakow-andrzej',135,550,.88,'shock',true);
  actor(ctx,'krakow-lebron-habit',1080,557,1.12,'chad',false,'crossed');
  headline(ctx,'W JEDNĄ NOC?!',674,112);
 } else if(variant===2) {
  background(ctx,'room-rynek-gruz',0,640);background(ctx,'room-montecassino',640,640);
  const g=ctx.createLinearGradient(0,0,1000,0);g.addColorStop(0,'rgba(9,15,29,.94)');g.addColorStop(.6,'rgba(9,15,29,.8)');g.addColorStop(1,'rgba(9,15,29,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,560);
  actor(ctx,'krakow-lebron',980,565,1.24,'chad',false,'point');
  // Rolled blueprint of the abbey: the moment the new Monte Casino is conceived.
  ctx.save();ctx.translate(860,455);ctx.rotate(-.1);ctx.fillStyle='#26628a';ctx.strokeStyle='#e3f3ef';ctx.lineWidth=4;ctx.fillRect(-160,-65,320,150);ctx.strokeRect(-160,-65,320,150);
  ctx.beginPath();ctx.moveTo(-120,45);ctx.lineTo(-120,-10);ctx.lineTo(-80,-10);ctx.lineTo(-80,-40);ctx.lineTo(-40,-40);ctx.lineTo(-40,-10);ctx.lineTo(40,-10);ctx.lineTo(40,-40);ctx.lineTo(80,-40);ctx.lineTo(80,-10);ctx.lineTo(120,-10);ctx.lineTo(120,45);ctx.closePath();ctx.stroke();ctx.strokeRect(-14,12,28,33);ctx.restore();
  label(ctx,'TAK SIĘ ZACZĘŁO…',42,58);
  text(ctx,'KRAKÓW',48,220,106,'#ffdf45');text(ctx,'DO',48,350,104);text(ctx,'PRZERÓBKI!',48,480,82);
  headline(ctx,'ON MIAŁ INNY PLAN.',670,84);
 } else {
  background(ctx,'room-kasyno',0,640);background(ctx,'room-montecassino',640,640);
  ctx.fillStyle='rgba(9,15,29,.25)';ctx.fillRect(0,0,640,560);
  label(ctx,'ZACZĘŁO SIĘ OD…',35,52);label(ctx,'…SKOŃCZYŁO NA TYM',845,52);
  actor(ctx,'krakow-andrzej',225,560,1.3,'angry',true);
  actor(ctx,'krakow-lebron-habit',1065,560,1.23,'chad',false,'crossed');
  const two=await loadImage('public/assets/krakow/moneta-2zl.png'),half=await loadImage('public/assets/krakow/moneta-50gr.png');
  ctx.drawImage(two,490,240,155,155);ctx.drawImage(half,600,325,110,110);
  label(ctx,'2,50 ZŁ',495,465);
  headline(ctx,'OD 2,50 ZŁ… DO TEGO?!',674,85);
 }
 ctx.fillStyle='#ffcf38';ctx.fillRect(0,H-8,W,8);
 fs.writeFileSync(`${dest}/monte-${variant}.jpg`,c.toBuffer('image/jpeg',94));
}
fs.mkdirSync('public/assets/krakow/thumbnails',{recursive:true});
for(const variant of [1,2,3]) fs.copyFileSync(`${dest}/monte-${variant}.jpg`, `public/assets/krakow/thumbnails/monte-${variant}.jpg`);
console.log(`Gotowe: ${dest}/monte-{1,2,3}.jpg (1280×720)`);
