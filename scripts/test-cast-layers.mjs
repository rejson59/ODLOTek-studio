import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(path.join(os.tmpdir(), 'odlotek-layers-test-'));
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

  const [odlotek, ziomek, szef] = ['odlotek', 'ziomek', 'szef'].map((id) =>
    DEFAULT_CHARACTERS.find((c) => c.id === id),
  );
  assert.ok(odlotek && ziomek && szef, 'brak postaci testowych');

  const base = {
    ...DEFAULT_EPISODES[0].scenes[0],
    id: 'layers-test',
    background: 'solid-dark',
    camera: 'static',
    overlay: 'none',
    prop: undefined,
    bannerText: undefined,
    text: '',
    motion: undefined,
    speakerId: odlotek.id,
    speakerSlot: 'center',
    speakerScale: 1,
    speakerPosition: { x: 0.5, y: 0.86 },
    speakerBehindExtras: false,
    extras: [],
  };

  const frame = (scene) => {
    const canvas = createCanvas(640, 360);
    renderSceneFrame(canvas.getContext('2d'), scene, DEFAULT_CHARACTERS, '16:9', 'none', false, 1, 2, 0, false, {
      fastMode: true,
    });
    return canvas.toBuffer('image/png');
  };

  const overlapping = (zA, zB) => ({
    ...base,
    speakerId: 'narrator', // bez mówiącego: test tylko kolejności obsady
    extras: [
      { characterId: ziomek.id, slot: 'center', emotion: 'chill', armPose: 'rest', flipX: false, scale: 1, x: 0.5, y: 0.86, ...(zA === undefined ? {} : { z: zA }) },
      { characterId: szef.id, slot: 'center', emotion: 'chill', armPose: 'rest', flipX: false, scale: 1, x: 0.5, y: 0.86, ...(zB === undefined ? {} : { z: zB }) },
    ],
  });

  // Dwie postacie dokładnie na sobie: warstwa rozstrzyga, kto jest z przodu.
  const aFront = frame(overlapping(1, 0));
  const bFront = frame(overlapping(0, 1));
  assert.notDeepEqual(aFront, bFront, 'zmiana warstwy nie zmieniła klatki');

  // Bez `z` kolejność z listy decyduje — i też da się ją odwrócić.
  const listed = frame(overlapping(undefined, undefined));
  assert.notDeepEqual(listed, aFront, 'brak z ma udawać ustawioną warstwę');

  // Mówiący pod obsadą: postać z przodu zasłania go.
  const crowdScene = (behind) => ({
    ...base,
    speakerBehindExtras: behind,
    extras: [
      { characterId: ziomek.id, slot: 'center', emotion: 'chill', armPose: 'rest', flipX: false, scale: 1.05, x: 0.5, y: 0.86 },
    ],
  });
  assert.notDeepEqual(
    frame(crowdScene(false)),
    frame(crowdScene(true)),
    'przełączenie mówiącego pod obsadę nie zmieniło klatki',
  );

  // Postacie nie mogą znikać: przy 3 obsadach i warstwach klatka jest inna niż pusta scena.
  assert.notDeepEqual(
    frame(overlapping(0, 1)),
    frame({ ...base, speakerId: 'narrator', extras: [] }),
    'obsada nie została narysowana',
  );

  console.log('Warstwy obsady i mówiący pod obsadą: OK');
} finally {
  await rm(out, { recursive: true, force: true });
}
