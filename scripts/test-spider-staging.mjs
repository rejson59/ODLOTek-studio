import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import path from 'node:path';
import fs from 'node:fs';
class BrowserImage extends Image {
  // @ts-expect-error — celowo nadpisujemy natywny setter `src` z @napi-rs/canvas
  set src(v) { super.src = typeof v === 'string' && v.startsWith('/assets/') ? path.resolve('public', `.${v}`) : v; } }
globalThis.Image = BrowserImage;
globalThis.document = { createElement: () => createCanvas(300, 150) };
const outdir = path.resolve('tmp/spider-test-bundle');
await build({entryPoints:['src/lib/drawScene.ts', 'src/data/featuredEpisodes.ts', 'src/data/presets.ts'], outdir, bundle:true, platform:'node', format:'esm', splitting:true});
const { getSpiderStoryBeat, renderSceneFrame } = await import(`${outdir}/lib/drawScene.js`);
const { createPajaczekLopataEpisode } = await import(`${outdir}/data/featuredEpisodes.js`);
const { DEFAULT_CHARACTERS } = await import(`${outdir}/data/presets.js`);
for (const [w,h] of [[720,1280],[1280,720]]) {
  const man = {x:w*.27,y:h*.79,scale:1,heightScale:1.02};
  const down = [0,.2,.6,1.15,2].map(t => getSpiderStoryBeat('sc-1796834207697',t,w,h,man));
  const up = [0,.2,.6,1.12,2].map(t => getSpiderStoryBeat('spider-lopata-03-narrator-corner-one',t,w,h,man));
  // Notatka twórcy: „pajączka nie widać”. Skala 0.25 dawała ~20 px i pająk
  // ginął przy policzku, więc beat trzyma teraz 0.42 skali mężczyzny.
  assert(down.every(b => b.scale === .42) && up.every(b => b.scale === .42));
  assert.deepEqual([down.at(-1).x,down.at(-1).y],[up[0].x,up[0].y]);
  assert.deepEqual([down[0].x,down[0].y],[up.at(-1).x,up.at(-1).y]);
  assert.equal(down.at(-1).x, man.x + 96);
  assert(Math.abs(down.at(-1).y - 52 * 1.08 * .42 * .9 - (man.y - 248 * 1.02 * .68)) < .001);
}
const base = createPajaczekLopataEpisode().scenes[1];
const man = {characterId:'spider-mezczyzna',slot:'left',emotion:'tired',armPose:'rest',flipX:false,scale:.88};
const spider = {characterId:'pajaczek-mietek',slot:'right',emotion:'chill',armPose:'rest',flipX:true,scale:.88};
const scene = {...base, id:'sc-1796834305898', speakerId:'pajaczek-mietek', extras:[man,spider], text:'A masz łopatę?',camera:'static'};
function render(s) { const canvas=createCanvas(720,1280); renderSceneFrame(canvas.getContext('2d'),s,DEFAULT_CHARACTERS,'9:16','none',false,1,2,.6,true); return canvas; }
const withDuplicate = render(scene);
const withoutDuplicate = render({...scene, extras:[man]});
assert.deepEqual(withDuplicate.data(),withoutDuplicate.data(), 'speaker must not be drawn twice');
// The recorded, creator-authored question shots are close-ups; an explicitly
// changed camera is not silently replaced. The narrated second question also
// animates the spider to its existing voice rather than changing the speaker.
for (const id of ['sc-1796834305898','sc-1796834420129','sc-1796834499554']) {
  const q = {...scene, id, speakerId: id === 'sc-1796834420129' ? 'narrator' : 'pajaczek-mietek'};
  const close = render(q).data();
  const otherCamera = render({...q, camera:'slow-zoom'}).data();
  assert.notDeepEqual(close, otherCamera, `question ${id} should get a close-up`);
  if (q.speakerId === 'narrator') {
    const canvas = createCanvas(720,1280);
    renderSceneFrame(canvas.getContext('2d'), q, DEFAULT_CHARACTERS, '9:16', 'none', false, 1, 2, 0, true);
    assert.notDeepEqual(close, canvas.data(), 'narrated spider question must use the recorded mouth amplitude');
  }
}
const answer = {...base, id:'spider-lopata-02-man-no', speakerId:'spider-mezczyzna', speakerSlot:'left', speakerScale:.88, extras:[spider], camera:'static'};
const answerWithSpider = render(answer);
const answerWithoutSpider = render({...answer, extras:[]});
const withPixels = answerWithSpider.data(), withoutPixels = answerWithoutSpider.data();
let changedNearFace = 0;
for (let y = 815; y < 870; y++) for (let x = 235; x < 280; x++) {
  const p = (y * 720 + x) * 4;
  if (withPixels[p] !== withoutPixels[p] || withPixels[p+1] !== withoutPixels[p+1] || withPixels[p+2] !== withoutPixels[p+2]) changedNearFace++;
}
assert(changedNearFace > 100, 'spider must remain visible in front of the speaking man');
fs.mkdirSync('tmp/spider-review',{recursive:true});
fs.writeFileSync('tmp/spider-review/question.png',withDuplicate.toBuffer('image/png'));
fs.writeFileSync('tmp/spider-review/answer.png',answerWithSpider.toBuffer('image/png'));
// Nić pajęcza wisi pionowo nad pająkiem; pająk siedzi teraz bliżej krawędzi
// twarzy (96 px od środka), więc szukamy jasnego piksela w tym pasie, a nie
// pod jednym, zaszytym na sztywno adresem.
const ctxAnswer = answerWithSpider.getContext('2d');
let silkPixels = 0;
for (let y = 760; y < 800; y++) for (let x = 230; x < 320; x++) {
  const p = ctxAnswer.getImageData(x, y, 1, 1).data;
  if (p[0] > 160 && p[1] > 160 && p[2] > 160) silkPixels++;
}
assert(silkPixels > 20, 'silk must remain visible over the man’s hair');
console.log('Spider constant scale, face position, continuity, and duplicate-speaker rendering: OK');
