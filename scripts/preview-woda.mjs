/**
 * Podgląd wizualny odcinka „Woda na telefonie” (16:9).
 *
 * Renderuje po 3 klatki z każdego z 32 ujęć (początek 15%, środek 52%, finał 86%)
 * do `tmp/woda-preview/` i układa czytelne arkusze kontaktowe (`sheet-01.png` ...).
 *
 * Użycie:
 *   node scripts/preview-woda.mjs
 *   node scripts/preview-woda.mjs --only=woda-19-czapka,woda-28-kupujacy
 */
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';

class BrowserImage extends Image {
  // @ts-expect-error — nadpisujemy setter `src` dla lokalnych ścieżek `/assets/...`
  set src(value) { super.src = typeof value === 'string' && value.startsWith('/assets/') ? path.resolve('public', `.${value}`) : value; }
}
globalThis.Image = BrowserImage;
globalThis.document = {
  createElement: (tag) => {
    if (tag !== 'canvas') throw new Error(`Unsupported element: ${tag}`);
    return createCanvas(300, 150);
  },
};

const onlyArg = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);
const onlyIds = onlyArg ? new Set(onlyArg.split(',').map((s) => s.trim()).filter(Boolean)) : null;

const bundleDir = path.resolve('tmp/woda-preview-bundle');
await build({
  entryPoints: [
    'src/lib/drawScene.ts',
    'src/data/wodaNaTelefonieEpisode.ts',
    'src/data/presets.ts',
  ],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  splitting: true,
  outdir: bundleDir,
  chunkNames: 'chunks/[name]-[hash]',
});

const { renderSceneFrame } = await import(path.join(bundleDir, 'lib/drawScene.js'));
const { createWodaNaTelefonieEpisode } = await import(path.join(bundleDir, 'data/wodaNaTelefonieEpisode.js'));
const { DEFAULT_CHARACTERS } = await import(path.join(bundleDir, 'data/presets.js'));

const episode = createWodaNaTelefonieEpisode();
const scenes = onlyIds ? episode.scenes.filter((s) => onlyIds.has(s.id)) : episode.scenes;

const outDir = path.resolve('tmp/woda-preview');
const framesDir = path.join(outDir, 'frames');
fs.mkdirSync(framesDir, { recursive: true });

const W = 960;
const H = 540;
const fracs = [0.15, 0.52, 0.86];

const rows = [];
for (const scene of scenes) {
  const dur = Math.max(0.6, scene.durationSec);
  const snaps = [];
  for (const frac of fracs) {
    const t = Math.min(dur - 0.03, Math.max(0.05, dur * frac));
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    renderSceneFrame(
      ctx,
      scene,
      DEFAULT_CHARACTERS,
      '16:9',
      episode.subtitleStyle,
      episode.boilEnabled,
      t,
      dur,
      scene.speakerId === 'narrator' ? 0 : 0.45,
      true,
      { fastMode: true }
    );
    const fname = `${scene.id}@${Math.round(frac * 100)}.png`;
    fs.writeFileSync(path.join(framesDir, fname), canvas.toBuffer('image/png'));
    snaps.push({ frac, t, canvas });
  }
  rows.push({ scene, snaps });
}

// Arkusze kontaktowe po 4 sceny (4 wiersze × 3 kolumny = 12 klatek na arkusz, bardzo czytelne!)
const SCENES_PER_SHEET = 4;
const cellW = 480;
const cellH = 270;
const headerH = 30;
const pad = 10;
const sheetW = pad + 3 * (cellW + pad);

const sheetFiles = [];
for (let start = 0; start < rows.length; start += SCENES_PER_SHEET) {
  const chunk = rows.slice(start, start + SCENES_PER_SHEET);
  const sheetH = pad + chunk.length * (headerH + cellH + pad);
  const sheet = createCanvas(sheetW, sheetH);
  const sctx = sheet.getContext('2d');
  sctx.fillStyle = '#0b1220';
  sctx.fillRect(0, 0, sheetW, sheetH);

  chunk.forEach((row, rIdx) => {
    const y0 = pad + rIdx * (headerH + cellH + pad);
    sctx.fillStyle = '#ffe600';
    sctx.font = '700 16px sans-serif';
    const caption = `${row.scene.id}  [${row.scene.background}]  ${row.scene.text || '(nieme cięcie do czerni)'}`;
    sctx.fillText(caption.slice(0, 128), pad + 4, y0 + 21);

    row.snaps.forEach((snap, cIdx) => {
      const x0 = pad + cIdx * (cellW + pad);
      const yImg = y0 + headerH;
      sctx.drawImage(snap.canvas, x0, yImg, cellW, cellH);
      sctx.fillStyle = 'rgba(0,0,0,0.68)';
      sctx.fillRect(x0 + 6, yImg + 6, 98, 22);
      sctx.fillStyle = '#7ceeff';
      sctx.font = '700 13px monospace';
      sctx.fillText(`${Math.round(snap.frac * 100)}% (${snap.t.toFixed(2)}s)`, x0 + 11, yImg + 21);
    });
  });

  const sheetName = `sheet-${String(Math.floor(start / SCENES_PER_SHEET) + 1).padStart(2, '0')}.png`;
  fs.writeFileSync(path.join(outDir, sheetName), sheet.toBuffer('image/png'));
  sheetFiles.push(sheetName);
}

console.log(`Wyrenderowano ${rows.length} scen (${rows.length * fracs.length} klatek) -> ${outDir}`);
console.log(`Arkusze: ${sheetFiles.join(', ')}`);
