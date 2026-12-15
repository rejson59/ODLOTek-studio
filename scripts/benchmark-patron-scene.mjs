import { build } from 'esbuild';
import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
globalThis.document = { createElement: () => createCanvas(300, 150) };
const roots = [process.argv[2], process.cwd()].filter(Boolean);
const out = path.resolve('tmp/patron-review'); fs.mkdirSync(out, { recursive: true });
const results = [];
for (const [index, root] of roots.entries()) {
  const dir = path.resolve(`tmp/patron-bench/${index}`);
  await build({ entryPoints: [`${root}/src/lib/drawScene.ts`, `${root}/src/data/presets.ts`], outdir: dir, outbase: `${root}/src`, bundle: true, splitting: true, format: 'esm', platform: 'node', logLevel: 'silent' });
  const { renderSceneFrame } = await import(`${dir}/lib/drawScene.js`);
  const { DEFAULT_EPISODES, DEFAULT_CHARACTERS } = await import(`${dir}/data/presets.js`);
  const ep = DEFAULT_EPISODES.find(ep => ep.id === 'ep-krakow-monte-cassino');
  const scene = ep.scenes.find(sc => sc.id === 'krakow-18-patron');
  const c = createCanvas(1280, 720), native = c.getContext('2d');
  let blurWrites = 0, additiveWrites = 0;
  const ctx = new Proxy(native, {
    get(target, key) { const value = Reflect.get(target, key, target); return typeof value === 'function' ? value.bind(target) : value; },
    set(target, key, value) {
      if (key === 'filter' && String(value).startsWith('blur(')) blurWrites++;
      if (key === 'globalCompositeOperation' && value === 'lighter') additiveWrites++;
      return Reflect.set(target, key, value, target);
    },
  });
  const duration = 19.2; // observed trimmed cloud recording, not the shorter seed duration
  const samples = [];
  for (let i = 0; i < 30; i++) {
    const time = duration * i / 29;
    const start = performance.now();
    renderSceneFrame(ctx, scene, DEFAULT_CHARACTERS, '16:9', ep.subtitleStyle, false, time, duration, .35, true, { previewCache: true, fastMode: false });
    samples.push(performance.now() - start);
    if ([3, 13, 22, 25].includes(i)) fs.writeFileSync(path.join(out, `${index}-${i}.png`), c.toBuffer('image/png'));
  }
  const sorted = samples.slice(3).sort((a,b) => a-b);
  results.push({ version: index === 0 && roots.length > 1 ? 'before' : 'after', resolution: '1280x720', samples: 30, medianMs: +sorted[Math.floor(sorted.length/2)].toFixed(2), p95Ms: +sorted[Math.floor(sorted.length*.95)].toFixed(2), blurWrites, additiveWrites });
}
fs.writeFileSync(path.join(out, 'benchmark.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
