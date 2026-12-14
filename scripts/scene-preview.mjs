#!/usr/bin/env node
/**
 * Podgląd CAŁEGO odcinka krakowskiego klatka po klatce — do oglądania oczami,
 * nie tylko przez bramki audytu.
 *
 *   npm run preview:scenes                 # 16:9, wszystkie ujęcia
 *   npm run preview:scenes -- --vertical    # 9:16
 *   npm run preview:scenes -- --only=krakow-06-wajcha
 *   npm run preview:scenes -- --frames=4    # ile klatek na ujęcie (domyślnie 3)
 *
 * Wynik:
 *   tmp/scene-preview/<aspect>/<sceneId>@<sec>.png   — pojedyncze klatki
 *   tmp/scene-preview/sheet-<aspect>-NN.png          — arkusze kontaktowe (4 ujęcia × 3 klatki)
 *   tmp/scene-preview/index.html                     — galeria do klikania w przeglądarce
 *
 * Dlaczego tak: audyt liczy „ruchomość” pikseli, ale nie widzi, że ręka nie
 * trzyma wajchy albo że moneta wygląda jak gąbka. Arkusze pokazują każdą scenę
 * w trzech momentach, więc takie rzeczy widać od razu.
 */
import { build } from 'esbuild';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : fallback;
};

// Domyślnie renderujemy TYLKO format odcinka (`aspectRatio`) — film powstaje
// w jednej wersji. `--vertical` / `--both` zostają jako świadome obejście do
// sprawdzania renderera, ale nie są domyślnym zachowaniem.
const aspectFlag = flag('vertical') ? ['9:16'] : flag('both') ? ['16:9', '9:16'] : null;
const FRAMES = Math.max(1, Math.min(6, Number(opt('frames', 3))));
const ONLY = opt('only', null);
const OUT = path.resolve('tmp/scene-preview');

// --- środowisko canvas w node -----------------------------------------------
// Zdjęcia rekwizytów podajemy przez `setKrakowPhotoResolver` (niżej), więc nie
// trzeba podmieniać globalnego `Image` — wystarczy atrapa `document`.
globalThis.document = { createElement: () => createCanvas(300, 150) };

const dir = path.resolve('tmp/preview-bundle');
await build({
  entryPoints: ['src/lib/drawScene.ts', 'src/lib/monteCassino.ts', 'src/data/krakowMonteCassinoEpisode.ts', 'src/data/presets.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  splitting: true,
  outdir: dir,
  chunkNames: 'chunks/[name]-[hash]',
  logLevel: 'error',
});

const renderer = await import(path.join(dir, 'lib/drawScene.js'));
const mc = await import(path.join(dir, 'lib/monteCassino.js'));
const ep = await import(path.join(dir, 'data/krakowMonteCassinoEpisode.js'));
const presets = await import(path.join(dir, 'data/presets.js'));

// Zdjęciowe rekwizyty muszą być wczytane PRZED rysowaniem (inaczej leci wektor).
const photoFiles = {
  '/assets/krakow/moneta-2zl.png': 'public/assets/krakow/moneta-2zl.png',
  '/assets/krakow/moneta-50gr.png': 'public/assets/krakow/moneta-50gr.png',
  '/assets/krakow/moneta-5zl.png': 'public/assets/krakow/moneta-5zl.png',
  '/assets/krakow/bulka-z-serem.png': 'public/assets/krakow/bulka-z-serem.png',
};
const photos = new Map();
for (const [src, file] of Object.entries(photoFiles)) {
  if (!fs.existsSync(file)) continue;
  const img = await loadImage(path.resolve(file));
  photos.set(src, img);
}
mc.setKrakowPhotoResolver((src) => photos.get(src) ?? null);

const episode = ep.createKrakowMonteCassinoEpisode();
const ASPECTS = aspectFlag ?? [episode.aspectRatio === '9:16' ? '9:16' : '16:9'];
const scenes = episode.scenes.filter((s) => !ONLY || s.id === ONLY);
if (!scenes.length) {
  console.error(`Brak ujęcia „${ONLY}”. Dostępne: ${episode.scenes.map((s) => s.id).join(', ')}`);
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
const gallery = [];

for (const aspect of ASPECTS) {
  const [W, H] = aspect === '16:9' ? [960, 540] : [540, 960];
  const aspectDir = path.join(OUT, aspect.replace(':', 'x'));
  fs.mkdirSync(aspectDir, { recursive: true });

  const rendered = [];
  for (const scene of scenes) {
    const duration = Math.max(0.5, scene.durationSec ?? 3);
    // Momenty: początek akcji, środek, koniec — z pominięciem pierwszej klatki
    // (postacie są w połowie wejścia) i ostatniej (cięcie).
    const times = Array.from({ length: FRAMES }, (_, i) => {
      const frac = 0.14 + (i * (0.82 - 0.14)) / Math.max(1, FRAMES - 1);
      return Math.round(duration * frac * 100) / 100;
    });
    const frames = [];
    for (const t of times) {
      const canvas = createCanvas(W, H);
      const ctx = canvas.getContext('2d');
      renderer.renderSceneFrame(
        ctx,
        { ...scene },
        presets.DEFAULT_CHARACTERS,
        aspect,
        episode.subtitleStyle,
        episode.boilEnabled,
        t,
        duration,
        0.45,
        true,
        {}
      );
      const file = path.join(aspectDir, `${scene.id}@${t}.png`);
      fs.writeFileSync(file, canvas.toBuffer('image/png'));
      frames.push({ t, file });
    }
    rendered.push({ scene, frames });
    process.stdout.write(`  ${aspect} ${scene.id} → ${frames.length} klatek\n`);
  }

  // --- arkusze kontaktowe: 4 ujęcia × N klatek ---
  const PER_SHEET = 4;
  const TW = 460;
  const TH = Math.round((TW * H) / W);
  const PAD = 12;
  const LABEL = 24;
  const sheetFiles = [];
  for (let s = 0; s * PER_SHEET < rendered.length; s++) {
    const group = rendered.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
    const cols = FRAMES;
    const rows = group.length;
    const canvas = createCanvas(cols * TW + (cols + 1) * PAD, rows * (TH + LABEL) + (rows + 1) * PAD);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101218';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let r = 0; r < group.length; r++) {
      const { scene, frames } = group[r];
      for (let c = 0; c < frames.length; c++) {
        const x = PAD + c * (TW + PAD);
        const y = PAD + r * (TH + LABEL + PAD);
        const img = await loadImage(frames[c].file);
        ctx.drawImage(img, x, y, TW, TH);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, TW - 1, TH - 1);
        ctx.fillStyle = '#eef1f6';
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`${scene.id}  ·  ${frames[c].t}s`, x + 2, y + TH + 4);
      }
    }
    const out = path.join(OUT, `sheet-${aspect.replace(':', 'x')}-${String(s + 1).padStart(2, '0')}.png`);
    fs.writeFileSync(out, canvas.toBuffer('image/png'));
    sheetFiles.push(path.basename(out));
  }
  gallery.push({ aspect, rendered, sheetFiles });
}

// --- galeria HTML ---
const html = `<!doctype html>
<html lang="pl"><head><meta charset="utf-8">
<title>Podgląd odcinka krakowskiego</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; padding: 24px; background: #0b0d12; color: #e8ecf4;
         font: 15px/1.5 system-ui, sans-serif; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p.lead { color: #98a2b3; margin: 0 0 24px; }
  h2 { font-size: 16px; margin: 32px 0 10px; color: #ffd84a; }
  .sheets { display: grid; gap: 12px; }
  .sheets img { width: 100%; border-radius: 10px; border: 1px solid #222835; }
  .scene { margin: 18px 0 30px; }
  .scene h3 { font-size: 14px; font-weight: 600; margin: 0 0 8px; color: #cfd6e4; }
  .row { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 6px; }
  .row figure { margin: 0; flex: 0 0 auto; }
  .row img { display: block; width: 420px; border-radius: 8px; border: 1px solid #222835; }
  .row figcaption { font-size: 12px; color: #8d97a8; padding-top: 3px; }
</style></head>
<body>
<h1>Podgląd odcinka — wszystkie ujęcia</h1>
<p class="lead">${scenes.length} ujęć × ${FRAMES} klatki. Arkusze kontaktowe na górze, szczegóły niżej.</p>
${gallery
  .map(
    (g) => `<h2>Arkusz kontaktowy — ${g.aspect}</h2>
<div class="sheets">${g.sheetFiles.map((f) => `<img src="./${f}" alt="${f}">`).join('')}</div>
<h2>Ujęcia — ${g.aspect}</h2>
${g.rendered
  .map(
    ({ scene, frames }) => `<section class="scene">
  <h3>${scene.id}</h3>
  <div class="row">${frames
    .map(
      (f) =>
        `<figure><a href="./${g.aspect.replace(':', 'x')}/${path.basename(f.file)}"><img src="./${g.aspect.replace(':', 'x')}/${path.basename(f.file)}" alt="${scene.id}@${f.t}"></a><figcaption>${f.t}s</figcaption></figure>`
    )
    .join('')}</div>
</section>`
  )
  .join('\n')}`
  )
  .join('\n')}
</body></html>`;
fs.writeFileSync(path.join(OUT, 'index.html'), html);

console.log(`\nGotowe. Galeria: ${path.relative(process.cwd(), path.join(OUT, 'index.html'))}`);
console.log(`Arkusze: ${fs.readdirSync(OUT).filter((f) => f.startsWith('sheet-')).join(', ')}`);
