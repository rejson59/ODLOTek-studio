// Usage: node scripts/check-published-visual-regression.mjs <baseline source root>
import { build } from 'esbuild';
import { createCanvas } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import path from 'node:path';
const baseline = process.argv[2];
if (!baseline) throw new Error('Pass a source tree extracted from the production commit.');
globalThis.document = { createElement: () => createCanvas(300, 150) };
async function load(root, name) {
  const outdir = path.resolve(`tmp/published-regression/${name}`);
  await build({ entryPoints: [`${root}/src/lib/drawScene.ts`, `${root}/src/data/presets.ts`], bundle: true, splitting: true, platform: 'node', format: 'esm', outdir, outbase: `${root}/src`, logLevel: 'silent' });
  return { renderer: await import(`${outdir}/lib/drawScene.js`), presets: await import(`${outdir}/data/presets.js`) };
}
const before = await load(path.resolve(baseline), 'before');
const after = await load(process.cwd(), 'after');
let count = 0;
const episodes = before.presets.DEFAULT_EPISODES.filter(ep => ['ep-pajaczek-lopata', 'ep-sushi-main'].includes(ep.id));
assert.equal(episodes.length, 2, 'Both protected published episodes must exist');
for (const ep of episodes) {
  for (const scene of ep.scenes) {
    for (const aspect of ['16:9', '9:16']) {
      for (const fraction of [0, .35, .85]) {
        const frames = [before, after].map(({ renderer, presets }) => {
          const c = createCanvas(aspect === '16:9' ? 320 : 180, aspect === '16:9' ? 180 : 320);
          renderer.renderSceneFrame(c.getContext('2d'), scene, presets.DEFAULT_CHARACTERS, aspect, ep.subtitleStyle, ep.boilEnabled, scene.durationSec * fraction, scene.durationSec, .4, true, {});
          return c.data();
        });
        assert.deepEqual(frames[0], frames[1], `${ep.id}/${scene.id}/${aspect}/${fraction} changed`);
        count++;
      }
    }
  }
}
console.log(`PASS: ${count} pixel-identical frames of published Spider/Sushi across both formats.`);
