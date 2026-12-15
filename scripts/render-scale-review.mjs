// Render reproducible baseline/current evidence, with real coin/photo assets.
// First extract baseline source with: git archive <sha> src | tar -x -C <baseline-root>
import { build } from 'esbuild';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
const baseline = process.argv[2];
if (!baseline) throw new Error('Expected baseline source root');
globalThis.document = { createElement: () => createCanvas(300, 150) };
async function load(root, name) {
  const outdir = path.resolve(`tmp/scale-review-bundle/${name}`);
  await build({ entryPoints: [`${root}/src/lib/drawScene.ts`, `${root}/src/lib/monteCassino.ts`, `${root}/src/data/presets.ts`], bundle: true, splitting: true, platform: 'node', format: 'esm', outdir, outbase: `${root}/src`, logLevel: 'silent' });
  const art = await import(`${outdir}/lib/monteCassino.js`);
  const photos = new Map();
  for (const name of ['moneta-2zl', 'moneta-50gr', 'moneta-5zl', 'kanapka-z-serem']) {
    const url = `/assets/krakow/${name}.png`;
    photos.set(url, await loadImage(path.resolve(`public${url}`)));
  }
  art.setKrakowPhotoResolver(url => photos.get(url) ?? null);
  return { renderer: await import(`${outdir}/lib/drawScene.js`), presets: await import(`${outdir}/data/presets.js`) };
}
const versions = [await load(path.resolve(baseline), 'before'), await load(process.cwd(), 'after')];
/** @type {Array<[string, number]>} */
const shots = [
  ['krakow-11-lebron', .65], ['krakow-18-patron', .5],
  ['mma-zuli-06-circle', .5], ['mma-zuli-07-driver', .5],
  ['wyplata-15-dwiescie-komentarzy', .5], ['krakow-09-wyjscie', .45],
];
const out = path.resolve('tmp/review-deliverables/scale-review');
fs.mkdirSync(out, { recursive: true });
const width = 640, height = 360, pad = 16, label = 30;
const sheet = createCanvas(width * 2 + pad * 3, (height + label + pad) * shots.length + label);
const ctx = sheet.getContext('2d');
ctx.fillStyle = '#131b24'; ctx.fillRect(0, 0, sheet.width, sheet.height);
ctx.fillStyle = 'white'; ctx.font = 'bold 18px sans-serif'; ctx.fillText('PRZED (produkcja bazowa)', pad, 23); ctx.fillText('PO (wersja robocza)', width + 2 * pad, 23);
for (const [row, [id, fraction]] of shots.entries()) {
  for (const [column, { renderer, presets }] of versions.entries()) {
    const ep = presets.DEFAULT_EPISODES.find(ep => ep.scenes.some(sc => sc.id === id));
    const scene = ep.scenes.find(sc => sc.id === id);
    const c = createCanvas(width, height);
    renderer.renderSceneFrame(c.getContext('2d'), scene, presets.DEFAULT_CHARACTERS, '16:9', ep.subtitleStyle, ep.boilEnabled, fraction * scene.durationSec, scene.durationSec, .4, true, {});
    fs.writeFileSync(path.join(out, `${id}-${column ? 'after' : 'before'}.png`), c.toBuffer('image/png'));
    const x = pad + column * (width + pad), y = label + row * (height + label + pad);
    ctx.drawImage(c, x, y); ctx.fillStyle = '#ecf2fa'; ctx.fillText(id, x, y + height + 22);
  }
}
fs.writeFileSync(path.join(out, 'porownanie-skali.png'), sheet.toBuffer('image/png'));
console.log(path.join(out, 'porownanie-skali.png'));
