import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(path.join(os.tmpdir(), 'odlotek-textfx-test-'));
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
    id: 'textfx-test',
    background: 'solid-dark',
    camera: 'static',
    overlay: 'none',
    prop: undefined,
    bannerText: undefined,
    motion: undefined,
    speakerId: 'odlotek',
    speakerSlot: 'center',
    speakerScale: 0.85,
    speakerPosition: { x: 0.5, y: 0.8 },
    extras: [],
    text: 'Napis kontrolny na ekranie',
  };

  const frame = (scene, t = 1, playing = false, onHitRegions) => {
    const canvas = createCanvas(480, 270);
    renderSceneFrame(canvas.getContext('2d'), scene, DEFAULT_CHARACTERS, '16:9', 'classic', false, t, 2, 0, playing, {
      fastMode: true,
      ...(onHitRegions ? { onHitRegions } : {}),
    });
    return canvas.toBuffer('image/png');
  };

  // Zero zmian dla starych scen: domyślne wartości = brak efektu.
  assert.deepEqual(
    frame(base),
    frame({ ...base, textX: 0, textY: 0, textScale: 1, textMotion: 'none' }),
    'domyślne wartości napisu zmieniły klatkę',
  );

  // Każde ustawienie naprawdę działa.
  assert.notDeepEqual(frame(base), frame({ ...base, textScale: 1.4 }), 'skala napisu nie działa');
  assert.notDeepEqual(frame(base), frame({ ...base, textY: -0.15 }), 'przesunięcie w górę nie działa');
  assert.notDeepEqual(frame(base), frame({ ...base, textX: 0.18 }), 'przesunięcie w bok nie działa');

  // Wejścia: w czasie animacji klatka różni się od stanu ustalonego, a po 0.3 s wraca.
  assert.notDeepEqual(
    frame({ ...base, textMotion: 'rise' }, 0.05, true),
    frame({ ...base, textMotion: 'rise' }, 1, true),
    'wjazd napisu nie animuje się',
  );
  assert.notDeepEqual(
    frame({ ...base, textMotion: 'pop' }, 0.05, true),
    frame({ ...base, textMotion: 'pop' }, 1, true),
    'wskok napisu nie animuje się',
  );

  // Strefa klikania napisu idzie za przesunięciem.
  let hitsBase = [];
  let hitsShifted = [];
  frame(base, 1, false, (regions) => {
    hitsBase = regions;
  });
  frame({ ...base, textX: 0.2, textY: -0.2 }, 1, false, (regions) => {
    hitsShifted = regions;
  });
  const textBase = hitsBase.find((r) => r.kind === 'text');
  const textShifted = hitsShifted.find((r) => r.kind === 'text');
  assert.ok(textBase && textShifted, 'brak strefy klikania napisu');
  assert.ok(textShifted.x > textBase.x, 'strefa napisu nie poszła w bok');
  assert.ok(textShifted.y < textBase.y, 'strefa napisu nie poszła w górę');

  console.log('Napis: pozycja, skala i wejście — OK');
} finally {
  await rm(out, { recursive: true, force: true });
}
