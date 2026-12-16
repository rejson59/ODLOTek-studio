import {createHash} from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {createCanvas,GlobalFonts} from '@napi-rs/canvas';import path from 'node:path';import fs from 'node:fs';
const outdir=path.resolve('tmp/lebron-portrait-test');globalThis.document={createElement:()=>createCanvas(300,150)};
GlobalFonts.registerFromPath('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','sans-serif');
await build({entryPoints:['src/lib/drawCharacter.ts','src/lib/monteLeBronPortrait.ts','src/data/presets.ts'],bundle:true,splitting:true,format:'esm',platform:'node',outdir,logLevel:'silent'});
const {drawCharacter,getCharacterMouthPosition}=await import(`${outdir}/lib/drawCharacter.js`);const {isMonteLeBron,leBronExpression,drawMonteLeBronPortrait}=await import(`${outdir}/lib/monteLeBronPortrait.js`);const {DEFAULT_CHARACTERS}=await import(`${outdir}/data/presets.js`);
const render=(id,extra={})=>{const c=createCanvas(700,900);drawCharacter(c.getContext('2d'),DEFAULT_CHARACTERS.find(c=>c.id===id),{x:350,y:850,scale:2.1,time:.4,emotion:'neutral',patronHabit:id==='krakow-lebron-habit',...extra});return c.toBuffer('image/png');};
test('portrait applies to only the two Monte LeBron rigs, with independently animated lips, lids and gaze',()=>{
 assert(isMonteLeBron('krakow-lebron'));assert(isMonteLeBron('krakow-lebron-habit'));assert(!isMonteLeBron('odlotek'));assert(!isMonteLeBron('krakow-andrzej'));
 for(const id of ['krakow-lebron','krakow-lebron-habit']){
 const still=render(id);assert.notDeepEqual(still,render(id,{mouthOpen:.9}));assert.notDeepEqual(still,render(id,{blink:true}));assert.notDeepEqual(still,render(id,{gaze:{x:1,y:-1}}));assert.notDeepEqual(still,render(id,{emotion:'shock'}));
 fs.writeFileSync(`tmp/${id}-reference-rig.png`,still);fs.writeFileSync(`tmp/${id}-reference-speaking.png`,render(id,{mouthOpen:.9}));
 const char=DEFAULT_CHARACTERS.find(c=>c.id===id);const opts={x:350,y:850,scale:2.1,time:.4};
 const anchor=getCharacterMouthPosition(char,opts);assert(Number.isFinite(anchor.x)&&Number.isFinite(anchor.y));
 }
});
test('film gallery uses the owner original PNG, not a generated reconstruction or extra variant',()=>{
 const original=fs.readFileSync('public/assets/krakow/thumbnails/monte-film-approved-v3.png');
 assert.equal(createHash('sha256').update(original).digest('hex'),'e3c11cae2bd4ec70500b0b99efa63f7cb29d9c8ee192e36be38ca8e4506e8020');
 assert.deepEqual(original,fs.readFileSync('deliverables/monte-miniaturki/monte-film-approved-v3.png'));
 const gallery=fs.readFileSync('src/data/monteThumbnailGallery.ts','utf8');assert(gallery.includes('monte-film-approved-v3.png'));assert.equal((gallery.match(/title:/g)||[]).length,3);
 const script=fs.readFileSync('scripts/render-monte-channel-thumbnails.mjs','utf8');assert(!script.includes("['monte-film"));
});

test('all 19 editor emotions have distinct semantic facial controls, not a shared neutral fallback',()=>{
 const emotions=['chill','smile','deadpan','ironic','serious','suspicious','shock','angry','laugh','sad','panic','chad','awkward','sick','fake-smile','troll','drunk','tired','confused'];
 assert.equal(new Set(emotions.map(e=>JSON.stringify(leBronExpression(e)))).size,19);
 assert(leBronExpression('sad').corner<0);assert(leBronExpression('smile').corner>0);
 assert(leBronExpression('angry').tilt>0);assert(leBronExpression('sad').tilt<0);
 assert(leBronExpression('panic').rest>0);assert(leBronExpression('shock').lid>leBronExpression('chad').lid);
 assert(leBronExpression('tired').lid<leBronExpression('chill').lid);
 for(const id of ['krakow-lebron','krakow-lebron-habit']) {
   const baseline=render(id,{emotion:'chill'});
   for(const emotion of emotions.filter(e=>e!=='chill')) assert.notDeepEqual(baseline,render(id,{emotion}),`${id}: ${emotion}`);
 }
});


test('face details never repaint a second skin-coloured skull over the body', () => {
 const c=createCanvas(700,900),ctx=c.getContext('2d');
 const fills=[];const fill=ctx.fill.bind(ctx);
 ctx.fill=function(...args){fills.push(ctx.fillStyle);return fill(...args);};
 ctx.translate(350,800);drawMonteLeBronPortrait(ctx,208,332,'chill',0,false);
 assert(!fills.includes('#744c31'),'nested portrait skin recreates the pasted-head effect');
 assert(!fills.includes('#6b4630'),'the body, not facial details, owns skin and head contour');
});
