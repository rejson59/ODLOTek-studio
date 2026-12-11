import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(path.join(os.tmpdir(), 'odlotek-presence-test-'));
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
  const { renderSceneFrame, isCastPresent, castPresenceWindow } = await import(
    pathToFileURL(path.join(out, 'lib/drawScene.js')).href
  );
  const { DEFAULT_EPISODES, DEFAULT_CHARACTERS } = await import(
    pathToFileURL(path.join(out, 'data/presets.js')).href
  );

  // --- okno obecności ---
  assert.equal(isCastPresent(undefined, undefined, 0.1, 2), true, 'domyślnie cała scena');
  assert.equal(isCastPresent(undefined, undefined, 1.99, 2), true);
  assert.equal(isCastPresent(0.5, undefined, 0.4, 2), false, 'przed wejściem ma nie być');
  assert.equal(isCastPresent(0.5, undefined, 1.4, 2), true, 'po wejściu ma być');
  assert.equal(isCastPresent(undefined, 0.5, 1.4, 2), false, 'po zejściu ma nie być');
  assert.equal(isCastPresent(undefined, 0.5, 0.4, 2), true);
  assert.equal(isCastPresent(0.2, 0.8, 1.0, 2), true, 'w środku okna ma być');
  assert.equal(isCastPresent(0.2, 0.8, 1.8, 2), false, 'za oknem ma nie być');

  // Odwrócone wartości (twórca przesunął suwak) też dają sensowne okno.
  const rev = castPresenceWindow(0.8, 0.2, 2);
  assert.ok(Math.abs(rev.from - 0.4) < 1e-6 && Math.abs(rev.to - 1.6) < 1e-6, 'odwrócone okno');

  // Puste okno (ten sam moment) nie może schować postaci na całą scenę.
  assert.equal(isCastPresent(0.5, 0.5, 0.1, 2), true);

  // --- render ---
  const odlotek = DEFAULT_CHARACTERS.find((c) => c.id === 'odlotek');
  const ziomek = DEFAULT_CHARACTERS.find((c) => c.id === 'ziomek');
  const base = {
    ...DEFAULT_EPISODES[0].scenes[0],
    id: 'presence-test',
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
    speakerPosition: { x: 0.28, y: 0.86 },
    speakerKeys: undefined,
    extras: [],
  };
  const frame = (scene, t) => {
    const canvas = createCanvas(480, 270);
    renderSceneFrame(canvas.getContext('2d'), scene, DEFAULT_CHARACTERS, '16:9', 'none', false, t, 2, 0, false, {
      fastMode: true,
    });
    return canvas.toBuffer('image/png');
  };

  const guest = {
    characterId: ziomek.id,
    slot: 'right',
    emotion: 'chill',
    armPose: 'rest',
    flipX: false,
    scale: 1,
    x: 0.72,
    y: 0.86,
    enterAt: 0.5,
  };
  const withGuest = { ...base, extras: [guest] };
  const withoutGuest = { ...base, extras: [] };
  // Przed wejściem obsada ma być niewidoczna (klatka jak bez niej).
  assert.deepEqual(frame(withGuest, 0.3), frame(withoutGuest, 0.3), 'postać widoczna przed wejściem');
  // Po wejściu — widoczna.
  assert.notDeepEqual(frame(withGuest, 1.9), frame(withoutGuest, 1.9), 'postać niewidoczna po wejściu');

  const leaving = { ...base, extras: [{ ...guest, enterAt: undefined, exitAt: 0.4 }] };
  assert.notDeepEqual(frame(leaving, 0.2), frame(withoutGuest, 0.2), 'postać powinna być na starcie');
  assert.deepEqual(frame(leaving, 1.8), frame(withoutGuest, 1.8), 'postać nie zeszła ze sceny');

  // Mówiący też ma okno obecności.
  const speakerLate = { ...base, speakerEnterAt: 0.5 };
  assert.deepEqual(
    frame(speakerLate, 0.2),
    frame({ ...base, speakerId: 'narrator' }, 0.2),
    'mówiący widoczny przed swoim wejściem',
  );
  assert.notDeepEqual(
    frame(speakerLate, 1.8),
    frame({ ...base, speakerId: 'narrator' }, 1.8),
    'mówiący nie pojawił się po wejściu',
  );

  // Rekwizyt też ma okno obecności.
  const prop = { id: 'kebab', x: 0.5, y: 0.55, scale: 1, rotation: 0, stickerOutline: false, anchor: 'free' };
  const propScene = { ...base, prop, propEnterAt: 0.5 };
  assert.deepEqual(
    frame(propScene, 0.2),
    frame({ ...base, prop: undefined }, 0.2),
    'rekwizyt widoczny przed swoim wejściem',
  );
  assert.notDeepEqual(
    frame(propScene, 1.8),
    frame({ ...base, prop: undefined }, 1.8),
    'rekwizyt nie pojawił się po wejściu',
  );
  const propLeaving = { ...base, prop, propExitAt: 0.4 };
  assert.notDeepEqual(frame(propLeaving, 0.2), frame({ ...base, prop: undefined }, 0.2), 'rekwizyt powinien być na starcie');
  assert.deepEqual(frame(propLeaving, 1.8), frame({ ...base, prop: undefined }, 1.8), 'rekwizyt nie zszedł ze sceny');

  // Napis też (tu potrzebny styl napisów, więc osobny render).
  const frameWithText = (scene, t) => {
    const canvas = createCanvas(480, 270);
    renderSceneFrame(canvas.getContext('2d'), scene, DEFAULT_CHARACTERS, '16:9', 'classic', false, t, 2, 0, false, {
      fastMode: true,
    });
    return canvas.toBuffer('image/png');
  };
  const textScene = { ...base, text: 'Napis kontrolny na ekranie', textEnterAt: 0.5 };
  assert.deepEqual(
    frameWithText(textScene, 0.2),
    frameWithText({ ...base, text: '' }, 0.2),
    'napis widoczny przed swoim wejściem',
  );
  assert.notDeepEqual(
    frameWithText(textScene, 1.8),
    frameWithText({ ...base, text: '' }, 1.8),
    'napis nie pojawił się po wejściu',
  );
  const textLeaving = { ...base, text: 'Napis kontrolny na ekranie', textExitAt: 0.4 };
  assert.notDeepEqual(
    frameWithText(textLeaving, 0.2),
    frameWithText({ ...base, text: '' }, 0.2),
    'napis powinien być na starcie',
  );
  assert.deepEqual(
    frameWithText(textLeaving, 1.8),
    frameWithText({ ...base, text: '' }, 1.8),
    'napis nie zszedł z ekranu',
  );

  console.log('Okno obecności postaci, rekwizytu i napisu (wejście/zejście): OK');
} finally {
  await rm(out, { recursive: true, force: true });
}
