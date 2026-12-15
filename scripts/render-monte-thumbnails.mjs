import {build} from 'esbuild';
import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
const outdir=path.resolve('tmp/monte-thumbnails-bundle');
await build({entryPoints:['src/lib/drawCharacter.ts','src/lib/monteCassino.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {drawCharacter}=await import(`${outdir}/lib/drawCharacter.js`);
const {drawKrakowBackground}=await import(`${outdir}/lib/monteCassino.js`);
const {DEFAULT_CHARACTERS}=await import(`${outdir}/data/presets.js`);
const coin=await loadImage('public/assets/krakow/moneta-5zl.png');
const dest='deliverables/monte-miniaturki';fs.mkdirSync(dest,{recursive:true});
GlobalFonts.registerFromPath('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','Monte Sans');
const W=1280,H=720;
function text(ctx,word,x,y,size,color='#fff4d0') {
 ctx.save();ctx.font=`bold ${size}px 'Monte Sans'`;
 const maxWidth = size > 60 ? 600 : 550;
 while(ctx.measureText(word).width > maxWidth && size > 18) {size--;ctx.font=`bold ${size}px 'Monte Sans'`;} ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.lineJoin='round';ctx.strokeStyle='#10151d';ctx.lineWidth=14;ctx.strokeText(word,x,y);ctx.fillStyle=color;ctx.fillText(word,x,y);ctx.restore();
}
function actor(ctx,id,x,y,scale,emotion,flipX=false,armPose='rest') {
 const ch=DEFAULT_CHARACTERS.find(c=>c.id===id);
 drawCharacter(ctx,ch,{x,y,scale,emotion,flipX,armPose,time:2,hideShadow:true,patronHabit:id==='krakow-lebron-habit',surprisedO:id==='krakow-andrzej'&&emotion==='shock'});
}
for(const variant of [1,2,3]) {
 const c=createCanvas(W,H),ctx=c.getContext('2d');
 drawKrakowBackground(ctx,variant===2?'room-kasyno':'room-montecassino',W,H,0);
 const g=ctx.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(9,15,29,.97)');g.addColorStop(.46,'rgba(9,15,29,.84)');g.addColorStop(1,'rgba(9,15,29,.08)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#ffcf38';ctx.fillRect(55,52,9,40);ctx.font="bold 24px 'Monte Sans'";ctx.fillText('MONTE CASINO • ODLOTEK',82,81);
 if(variant===1) {
  actor(ctx,'krakow-andrzej',760,735,1.05,'shock',true);
  actor(ctx,'krakow-lebron-habit',1040,690,1.72,'chad',false,'crossed');
  text(ctx,'LEBRON',52,230,108,'#ffdb45');text(ctx,'ZOSTAŁ',52,350,105);text(ctx,'MNICHEM?!',52,470,93);
  text(ctx,'Kraków już nie będzie ten sam.',58,638,30);
 } else if(variant===2) {
  actor(ctx,'krakow-lebron-habit',1080,690,1.25,'smile',true,'hold');
  actor(ctx,'krakow-andrzej',800,720,1.8,'shock',true);
  ctx.save();ctx.translate(825,255);ctx.rotate(-.22);ctx.drawImage(coin,-80,-80,160,160);ctx.restore();
  text(ctx,'CHCIAŁ',52,240,112);text(ctx,'TYLKO',52,365,112);text(ctx,'2,50 ZŁ…',52,502,111,'#ffdb45');
  text(ctx,'Dostał znacznie więcej.',58,638,34);
 } else {
  actor(ctx,'krakow-lebron-habit',880,690,1.72,'chad',false,'point');
  ctx.fillStyle='#eef4ed';ctx.strokeStyle='#111827';ctx.lineWidth=10;ctx.fillRect(1040,130,180,140);ctx.strokeRect(1040,130,180,140);
  ctx.strokeStyle='#d95425';ctx.lineWidth=7;ctx.strokeRect(1098,180,65,58);ctx.beginPath();ctx.ellipse(1128,280,83,15,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='#f2e4c2';ctx.lineWidth=3;for(let i=0;i<6;i++){ctx.beginPath();ctx.moveTo(1055+i*29,284);ctx.lineTo(1080+i*19,350);ctx.stroke();}
  ctx.fillStyle='#d87a29';ctx.strokeStyle='#291b13';ctx.lineWidth=6;ctx.beginPath();ctx.arc(1180,420,59,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(1121,420);ctx.lineTo(1239,420);ctx.moveTo(1180,361);ctx.quadraticCurveTo(1220,420,1180,479);ctx.stroke();
  text(ctx,'NIE MASZ',52,235,96);text(ctx,'NA WEJŚCIE?',52,354,78);text(ctx,'TO RZUCAJ!',52,480,87,'#ffdb45');
  text(ctx,'Nowy patron. Nowe zasady.',58,638,31);
 }
 ctx.fillStyle='#ffcf38';ctx.fillRect(0,H-10,W,10);
 fs.writeFileSync(`${dest}/monte-${variant}.jpg`,c.toBuffer('image/jpeg',94));
}
console.log(`Gotowe: ${dest}/monte-{1,2,3}.jpg (1280×720)`);
