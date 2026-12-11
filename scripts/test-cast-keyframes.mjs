import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(path.join(os.tmpdir(), 'odlotek-keys-test-'));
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
  const { renderSceneFrame, sampleCastKeys } = await import(
    pathToFileURL(path.join(out, 'lib/drawScene.js')).href
  );
  const { DEFAULT_EPISODES, DEFAULT_CHARACTERS } = await import(
    pathToFileURL(path.join(out, 'data/presets.js')).href
  );

  // --- próbkowanie trasy ---
  assert.equal(sampleCastKeys(undefined, 0.5, 2), null, 'brak kluczy musi dać null');
  assert.equal(sampleCastKeys([], 0.5, 2), null);

  const keys = [
    { t: 0, x: 0.2, y: 0.8 },
    { t: 1, x: 0.8, y: 0.8 },
  ];
  const start = sampleCastKeys(keys, 0, 2);
  const mid = sampleCastKeys(keys, 1, 2);
  const end = sampleCastKeys(keys, 2, 2);
  assert.equal(start.x, 0.2);
  assert.equal(end.x, 0.8);
  assert.ok(Math.abs(mid.x - 0.5) < 0.02, `środek trasy powinien być ~0.5, jest ${mid.x}`);
  assert.equal(sampleCastKeys(keys, -5, 2).x, 0.2, 'czas przed sceną → pierwszy klucz');
  assert.equal(sampleCastKeys(keys, 99, 2).x, 0.8, 'czas po scenie → ostatni klucz');

  // Klucze podane w złej kolejności nadal działają (sortowanie w środku).
  const unsorted = [
    { t: 1, x: 0.9, y: 0.7 },
    { t: 0, x: 0.1, y: 0.7 },
  ];
  assert.equal(sampleCastKeys(unsorted, 0, 2).x, 0.1);
  assert.equal(sampleCastKeys(unsorted, 2, 2).x, 0.9);

  // Obrót interpoluje się tylko wtedy, gdy jest podany.
  assert.equal(sampleCastKeys([{ t: 0, x: 0.5, y: 0.8 }, { t: 1, x: 0.5, y: 0.8 }], 1, 2).rotation, undefined);
  const rot = sampleCastKeys([{ t: 0, x: 0.5, y: 0.8, rotation: -10 }, { t: 1, x: 0.5, y: 0.8, rotation: 10 }], 1, 2);
  assert.ok(Math.abs(rot.rotation) < 0.5, `obrót w środku powinien być ~0, jest ${rot.rotation}`);

  // --- render: trasa faktycznie przesuwa postać ---
  const odlotek = DEFAULT_CHARACTERS.find((c) => c.id === 'odlotek');
  const ziomek = DEFAULT_CHARACTERS.find((c) => c.id === 'ziomek');
  const base = {
    ...DEFAULT_EPISODES[0].scenes[0],
    id: 'keys-test',
    background: 'solid-dark',
    camera: 'static',
    overlay: 'none',
    prop: undefined,
    bannerText: undefined,
    text: '',
    motion: undefined,
    speakerId: odlotek.id,
    speakerSlot: 'left',
    speakerScale: 1,
    speakerPosition: undefined,
    extras: [],
  };
  const frame = (scene, t) => {
    const canvas = createCanvas(480, 270);
    renderSceneFrame(canvas.getContext('2d'), scene, DEFAULT_CHARACTERS, '16:9', 'none', false, t, 2, 0, false, {
      fastMode: true,
    });
    return canvas.toBuffer('image/png');
  };

  const cast = {
    characterId: ziomek.id,
    slot: 'center',
    emotion: 'chill',
    armPose: 'rest',
    flipX: false,
    scale: 1,
    x: 0.2,
    y: 0.8,
    keys: [
      { t: 0, x: 0.2, y: 0.8 },
      { t: 1, x: 0.8, y: 0.8 },
    ],
  };
  const sceneWithPath = { ...base, extras: [cast] };
  assert.notDeepEqual(frame(sceneWithPath, 0.2), frame(sceneWithPath, 1.8), 'trasa nie ruszyła postaci');
  // Start trasy = pozycja bazowa z panelu → klatka jak bez kluczy na starcie.
  assert.deepEqual(
    frame(sceneWithPath, 0),
    frame({ ...base, extras: [{ ...cast, keys: undefined }] }, 0),
    'pierwszy klucz powinien zgadzać się z pozycją bazową',
  );
  // Klucz mówiącego też działa.
  const speakerPath = {
    ...base,
    speakerPosition: { x: 0.3, y: 0.86 },
    speakerKeys: [
      { t: 0, x: 0.3, y: 0.86 },
      { t: 1, x: 0.7, y: 0.86 },
    ],
  };
  assert.notDeepEqual(frame(speakerPath, 0.2), frame(speakerPath, 1.8), 'trasa mówiącego nie ruszyła postaci');

  console.log('Klucze ruchu (trasa obsady i mówiącego): OK');
} finally {
  await rm(out, { recursive: true, force: true });
}
