import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(path.join(os.tmpdir(), 'odlotek-transitions-test-'));
try {
  globalThis.Image = Image;
  globalThis.document = { createElement: () => createCanvas(300, 150) };
  await build({
    entryPoints: ['src/lib/drawScene.ts', 'src/data/presets.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    splitting: true,
    outdir: out,
    logLevel: 'silent',
  });
  const { renderSceneFrame } = await import(pathToFileURL(path.join(out, 'lib/drawScene.js')).href);
  const { DEFAULT_EPISODES, DEFAULT_CHARACTERS } = await import(
    pathToFileURL(path.join(out, 'data/presets.js')).href
  );

  const base = {
    ...DEFAULT_EPISODES[0].scenes[0],
    id: 'transition-test',
    background: 'solid-yellow', // jasne tło: czernienie widać najmocniej
    camera: 'static',
    overlay: 'none',
    prop: undefined,
    bannerText: undefined,
    text: '',
    motion: undefined,
    speakerId: 'odlotek',
    speakerSlot: 'center',
    speakerScale: 0.9,
    speakerPosition: { x: 0.5, y: 0.8 },
    extras: [],
  };

  /** Średnia jasność klatki (0 = czarno, 255 = biało). */
  const brightness = (scene, t, playing) => {
    const canvas = createCanvas(240, 135);
    renderSceneFrame(canvas.getContext('2d'), scene, DEFAULT_CHARACTERS, '16:9', 'none', false, t, 2, 0, playing, {
      fastMode: true,
    });
    const { data } = canvas.getContext('2d').getImageData(0, 0, 240, 135);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (240 * 135 * 3);
  };

  const clean = brightness(base, 1, true);
  assert.ok(clean > 120, `scena testowa powinna być jasna (jest ${clean.toFixed(0)})`);

  // Wejście: na starcie ciemno, w środku sceny normalnie.
  const fadeIn = { ...base, transitionIn: 'fade' };
  const startDark = brightness(fadeIn, 0.02, true);
  assert.ok(startDark < clean - 60, `wejście z czerni nie przyciemnia startu (${startDark.toFixed(0)} vs ${clean.toFixed(0)})`);
  assert.ok(Math.abs(brightness(fadeIn, 1, true) - clean) < 0.5, 'środek sceny ma być czysty');

  // Wyjście: koniec ciemny.
  const fadeOut = { ...base, transitionOut: 'fade' };
  const endDark = brightness(fadeOut, 1.98, true);
  assert.ok(endDark < clean - 60, `wyjście do czerni nie przyciemnia końca (${endDark.toFixed(0)})`);

  // W pauzie nie zaciemniamy — twórca musi widzieć, co ustawia.
  assert.ok(
    Math.abs(brightness(fadeIn, 0.02, false) - brightness(base, 0.02, false)) < 0.5,
    'pauza nie może pokazywać przyciemnienia',
  );

  // Przenikanie nie zjada całej sceny: w 1/4 długości ma być już prawie czysto.
  const quarter = brightness(fadeIn, 0.5, true);
  assert.ok(quarter > clean * 0.85, `przenikanie trwa za długo (${quarter.toFixed(0)} vs ${clean.toFixed(0)})`);

  // Scena bez przejść zachowuje się dokładnie jak wcześniej.
  const noTransition = { ...base, transitionIn: 'none', transitionOut: 'none' };
  assert.ok(Math.abs(brightness(noTransition, 0.02, true) - clean) < 0.5, 'cięcie nie może zmieniać klatki');

  console.log('Przejścia scen (przenikanie z/do czerni): OK');
} finally {
  await rm(out, { recursive: true, force: true });
}
