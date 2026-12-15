import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import path from 'node:path';
globalThis.Image = Image;
globalThis.document = { createElement: () => createCanvas(300, 150) };
const outdir = path.resolve('tmp/mma-zuli-test');
await build({entryPoints:['src/lib/drawScene.ts','src/lib/mmaZuliDirection.ts','src/data/featuredEpisodes.ts','src/data/presets.ts'],outdir,bundle:true,platform:'node',format:'esm',splitting:true});
const {renderSceneFrame} = await import(`${outdir}/lib/drawScene.js`);
const {directMmaZuliScene, getMmaDriverKnockoutPose} = await import(`${outdir}/lib/mmaZuliDirection.js`);
const {createMmaZuliAutobusEpisode} = await import(`${outdir}/data/featuredEpisodes.js`);
const {DEFAULT_CHARACTERS} = await import(`${outdir}/data/presets.js`);
const base = createMmaZuliAutobusEpisode().scenes[3];
const scene = id => ({...base, id, camera:'static', background:'room-bus-morning', extras:[], speakerId:'odlotek', speakerSlot:'center', text:'test', collabNote:'zachowaj notatkę', audioId:'recording', audioTrimStart:.2});
for (const id of ['sc-1796836485754','sc-1796836536746','sc-1796836591785','mma-zuli-06-circle','mma-zuli-07-driver','sc-1796836747297','mma-zuli-09-ring','sc-1796836822009','mma-zuli-11-knockout','sc-1796836905161','mma-zuli-12-silence','mma-zuli-13-crown','sc-1796836953106','mma-zuli-17-credit']) {
  const source=scene(id), before=structuredClone(source);
  const directed=directMmaZuliScene(source,1,4);
  assert.deepEqual(source,before,`${id} must not mutate source`);
  for (const key of ['text','audioId','audioTrimStart','collabNote']) assert.deepEqual(directed[key],before[key],`${id} must preserve ${key}`);
}
const knockoutEnd = getMmaDriverKnockoutPose('mma-zuli-11-knockout', 6.3, 6.3);
const fallStart = getMmaDriverKnockoutPose('sc-1796836905161', 0, 3.6);
assert.deepEqual(knockoutEnd, fallStart, 'driver should not jump back upright across the cut');
// Notatka twórcy: kierowca ma się PRZEWRÓCIĆ NA ZIEMIĘ, a nie latać w powietrzu.
// yOffset rośnie w dół (dodatni), a obrót idzie w stronę leżenia na plecach.
const fallEnd = getMmaDriverKnockoutPose('sc-1796836905161', 3.6, 3.6);
assert(fallEnd.yOffset > fallStart.yOffset, 'fall must move DOWN to the floor, never up');
assert(fallEnd.rotation < fallStart.rotation && fallEnd.rotation <= -1.35, 'fall must end lying on the floor');
const credit = {...scene('mma-zuli-17-credit'), text:'I tak właśnie zdobywa się szacunek na dzielni! Dzięki za historię Jajasamuraja2137!'};
const thankStart = credit.text.toLocaleLowerCase('pl').indexOf('dzięki') / credit.text.length;
assert.notEqual(directMmaZuliScene(credit, 4 * (thankStart - .01), 4).emotion, 'laugh');
assert.equal(directMmaZuliScene(credit, 4 * (thankStart + .01), 4).emotion, 'laugh');
assert.equal(directMmaZuliScene(scene('sc-1796836485754'),0,4).extras[0].eyesClosed,false);
assert.equal(directMmaZuliScene(scene('sc-1796836485754'),3,4).extras[0].eyesClosed,true);
assert.equal(directMmaZuliScene(scene('sc-1796836536746'),1,4).background,'room-bus-morning');
// Notatka twórcy: „zrób kilka RÓŻNYCH meneli, a nie klonuj jednego”.
const circle = directMmaZuliScene(scene('mma-zuli-06-circle'),1,4).extras;
assert(circle.length >= 4, 'circle must hold a whole crew, not two clones');
assert(new Set(circle.map((member) => member.characterId)).size >= 3, 'circle must use different menel designs');
// 07: bitwy nie ma, ale kierowca stoi w środku tłumu — scena ma sens fabularny.
const driverShot = directMmaZuliScene(scene('mma-zuli-07-driver'),2,4);
assert(driverShot.extras.some((member) => member.characterId === 'mma-kierowca-nocny'), 'driver must be visible inside the crowd');
assert(driverShot.extras.every((member) => member.armPose !== 'jab'), 'no punches before the next scene');
assert(directMmaZuliScene(scene('mma-zuli-16-rollo'),1,4).extras.length >= 4, 'rollo needs more menels');
assert.equal(directMmaZuliScene(scene('mma-zuli-13-crown'),0,4).extras.at(-1).characterId,'mma-spioch');
assert.equal(directMmaZuliScene(scene('mma-zuli-13-crown'),3,4).extras.at(-1).characterId,'mma-spioch-korona');
assert.equal(directMmaZuliScene(scene('mma-zuli-17-credit'),3,4).emotion,'laugh');
for (const [w,h,aspect] of /** @type {const} */ ([[1280,720,'16:9'],[720,1280,'9:16']])) {
  function frame(id,t) {const c=createCanvas(w,h);renderSceneFrame(c.getContext('2d'),scene(id),DEFAULT_CHARACTERS,aspect,'none',false,t,4,.4,true);return c.data();}
  for (const id of ['sc-1796836485754','sc-1796836536746','sc-1796836591785','mma-zuli-09-ring','sc-1796836822009','mma-zuli-11-knockout','sc-1796836905161','mma-zuli-13-crown']) {
    assert.notDeepEqual(frame(id,.3),frame(id,3.2),`${id} animates in ${aspect}`);
  }
  frame('sc-1796836953106',1);
}
console.log('MMA creator scenes: source preserved, story order and rendering checked in both formats');
// Monolithic 17-shot edit contains the fall in its knockout narration, unlike the split edit.
const fullStart = getMmaDriverKnockoutPose('mma-zuli-11-knockout', 0, 10, true);
const fullEnd = getMmaDriverKnockoutPose('mma-zuli-11-knockout', 9, 10, true);
assert(Math.abs(fullStart.rotation) < 0.0001);
assert.equal(fullEnd.rotation, -1.5);
assert.deepEqual(fullEnd, getMmaDriverKnockoutPose('mma-zuli-11-knockout', 10, 10, true), 'fallen body must settle, not oscillate');
