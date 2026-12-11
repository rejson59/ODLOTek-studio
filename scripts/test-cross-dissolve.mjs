import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(path.join(os.tmpdir(), 'odlotek-dissolve-test-'));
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
  // Poprzednia scena jasna, bieżąca ciemna — na jasności widać, która klatka dominuje.
  const prevScene = { ...base, id: 'prev-scene', background: 'solid-yellow' };
  const scene = { ...base, id: 'next-scene', background: 'solid-dark', transitionIn: 'dissolve' };

  const render = (sc, t, playing, options) => {
    const canvas = createCanvas(240, 135);
    renderSceneFrame(canvas.getContext('2d'), sc, DEFAULT_CHARACTERS, '16:9', 'none', false, t, 2, 0, playing, {
      fastMode: true,
      ...options,
    });
    const { data } = canvas.getContext('2d').getImageData(0, 0, 240, 135);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return { brightness: sum / (240 * 135 * 3), bytes: canvas.toBuffer('image/png') };
  };

  const dissolve = { dissolveFrom: { scene: prevScene, speakDuration: 2 } };
  const prevAlone = render(prevScene, 1.95, false).brightness;
  const nextAlone = render(scene, 1, true).brightness;
  assert.ok(prevAlone > nextAlone + 40, `sceny testowe muszą różnić się jasnością (${prevAlone.toFixed(0)} vs ${nextAlone.toFixed(0)})`);

  // Na starcie dominuje poprzednia scena...
  const atStart = render(scene, 0.02, true, dissolve).brightness;
  assert.ok(
    Math.abs(atStart - prevAlone) < Math.abs(atStart - nextAlone),
    `start dissolve ma pokazywać poprzednią scenę (${atStart.toFixed(0)})`,
  );
  // ...a w środku przejścia jest pomiędzy.
  const mid = render(scene, 0.2, true, dissolve).brightness;
  assert.ok(mid > nextAlone && mid < atStart, `środek dissolve powinien być pomiędzy (${mid.toFixed(0)})`);
  // Po przejściu — czysta bieżąca scena.
  assert.ok(
    Math.abs(render(scene, 0.9, true, dissolve).brightness - nextAlone) < 0.5,
    'po przejściu ma być tylko bieżąca scena',
  );

  // W pauzie (ustawianie sceny) nic się nie nakłada.
  assert.deepEqual(
    render(scene, 0.02, false, dissolve).bytes,
    render(scene, 0.02, false).bytes,
    'pauza nie może pokazywać poprzedniej sceny',
  );

  // Bez podania poprzedniej sceny (np. pierwsza scena) — zwykłe cięcie.
  assert.deepEqual(
    render(scene, 0.02, true).bytes,
    render({ ...scene, transitionIn: 'none' }, 0.02, true).bytes,
    'brak poprzedniej sceny ma dawać cięcie',
  );

  // Inne przejścia nie są ruszane.
  assert.notDeepEqual(
    render({ ...scene, transitionIn: 'fade' }, 0.05, true, dissolve).bytes,
    render({ ...scene, transitionIn: 'fade' }, 0.9, true, dissolve).bytes,
    'przenikanie z czerni ma dalej działać',
  );

  console.log('Cross-dissolve między scenami: OK');
} finally {
  await rm(out, { recursive: true, force: true });
}
