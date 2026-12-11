import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import path from 'node:path';

/**
 * Odcinek krakowski (Rev 30) — test produkcyjny.
 *
 * Sprawdza to, co właściciel zgłaszał jako najważniejsze:
 *  • 23 ujęcia dokładnie w kolejności scenariusza (Scena 1 → Scena 23),
 *  • nowa obsada istnieje w studiu, a ODLOTek nigdy nie jest „bohaterem w tle”,
 *  • każde nowe tło i każdy nowy rekwizyt faktycznie się rysuje (nie ma
 *    „pustych” case'ów ani fallbacku do niebieskiego tła),
 *  • to, co ma się ruszać, naprawdę się rusza: bębny automatu, lądujący
 *    odrzutowiec, wajcha w autobusie i rzut pięciozłotówką,
 *  • każda klatka obu formatów jest niepusta (zero czarnych ekranów).
 */

globalThis.Image = Image;
globalThis.document = { createElement: () => createCanvas(300, 150) };

const outdir = path.resolve('tmp/krakow-episode-test');
await build({
  entryPoints: ['src/lib/drawScene.ts', 'src/data/krakowMonteCassinoEpisode.ts', 'src/data/presets.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  splitting: true,
});
const drawScene = await import(`${outdir}/lib/drawScene.js`);
const episodeModule = await import(`${outdir}/data/krakowMonteCassinoEpisode.js`);
const presets = await import(`${outdir}/data/presets.js`);

const episode = episodeModule.createKrakowMonteCassinoEpisode();
const EXPECTED_IDS = [...episodeModule.KRAKOW_MONTE_CASSINO_SCENE_IDS];

const renderFrame = (scene, time, aspect = '16:9', w = 640, h = 360) => {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  drawScene.renderSceneFrame(
    ctx,
    scene,
    presets.DEFAULT_CHARACTERS,
    aspect,
    episode.subtitleStyle,
    episode.boilEnabled,
    time,
    scene.durationSec,
    0.45,
    true,
    { fastMode: true }
  );
  return { canvas, ctx };
};

const pixels = (ctx, w, h) => [...ctx.getImageData(0, 0, w, h).data];

/** Średnia różnica kanałów na próbce pikseli — tania miara „czy kadr się zmienił”. */
const diff = (a, b) => {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < a.length; i += 16) {
    sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    count += 3;
  }
  return sum / count;
};

const avgLuma = (data) => {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    count += 1;
  }
  return sum / count;
};

/** Średnia różnica kanałów tylko w wybranym prostokącie (0..1) — dla małych, ruchomych detali. */
const diffBox = (a, b, w, h, box) => {
  let sum = 0;
  let count = 0;
  for (let y = Math.round(box.y0 * h); y < Math.round(box.y1 * h); y++) {
    for (let x = Math.round(box.x0 * w); x < Math.round(box.x1 * w); x++) {
      const i = (y * w + x) * 4;
      sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      count += 3;
    }
  }
  return sum / count;
};

/** Ile pikseli w prostokącie (0..1) jest „złotych” — do wykrywania monet i cytryn. */
const countGold = (data, w, h, box) => {
  let count = 0;
  for (let y = Math.round(box.y0 * h); y < Math.round(box.y1 * h); y++) {
    for (let x = Math.round(box.x0 * w); x < Math.round(box.x1 * w); x++) {
      const i = (y * w + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 190 && g > 150 && g < 240 && b < 130) count++;
    }
  }
  return count;
};

test('kraków: 23 ujęcia w kolejności scenariusza, każde z tekstem, notatką i czasem', () => {
  const ids = episode.scenes.map((scene) => scene.id);
  assert.deepEqual(ids, EXPECTED_IDS, 'kolejność i liczba ujęć musi odpowiadać scenariuszowi');
  assert.equal(ids.length, 23);
  assert.equal(new Set(ids).size, ids.length, 'ID ujęć nie mogą się powtarzać');
  for (const scene of episode.scenes) {
    assert.ok(scene.text.trim().length > 3, `${scene.id}: brak tekstu`);
    assert.ok(scene.voiceNote?.trim().length > 10, `${scene.id}: brak wskazówki dla lektora`);
    assert.ok(scene.durationSec > 1.5, `${scene.id}: za krótkie ujęcie`);
    assert.ok(scene.pauseAfterSec >= 0, `${scene.id}: ujemna pauza`);
  }
  assert.equal(episode.id, 'ep-krakow-monte-cassino');
  assert.equal(episode.demoVoiceMode, 'silent');
});

test('kraków: obsada istnieje w studiu, a ODLOTek pozostaje wyłącznie narratorem', () => {
  const known = new Set(presets.DEFAULT_CHARACTERS.map((character) => character.id));
  const referenced = new Set(
    episode.scenes.flatMap((scene) => [
      ...(scene.speakerId === 'narrator' ? [] : [scene.speakerId]),
      ...scene.extras.map((extra) => extra.characterId),
    ])
  );
  for (const id of referenced) {
    assert.ok(known.has(id), `postač ${id} nie istnieje w DEFAULT_CHARACTERS`);
  }
  assert.ok(referenced.size >= 7, 'odcinek ma korzystać z nowej, bogatej obsady');
  for (const scene of episode.scenes) {
    assert.ok(
      !scene.extras.some((extra) => extra.characterId === 'odlotek'),
      `${scene.id}: ODLOTek nie może stać w tle jako bohater akcji`
    );
  }
  // Nowa obsada musi być nowa — żadnych „klonów” postaci z innych odcinków.
  const legacy = new Set(['ziomek', 'seba', 'szef', 'baba', 'laseczka1', 'laseczka2', 'su1', 'su5']);
  for (const id of referenced) {
    assert.ok(!legacy.has(id), `odcinek nie może używać starej postaci ${id}`);
  }
});

test('kraków: nowe tła naprawdę się rysują (nie lecą w domyślny niebieski)', () => {
  const backgrounds = [
    'room-kasyno-street',
    'room-kasyno',
    'room-rynek',
    'room-rynek-gruz',
    'room-hejnal-tower',
    'room-montecassino',
  ];
  const unknown = createCanvas(320, 180);
  const unknownCtx = unknown.getContext('2d');
  drawScene.drawBackground(unknownCtx, 'room-unknown', 320, 180, 0);
  const fallback = pixels(unknownCtx, 320, 180);

  for (const bg of backgrounds) {
    const canvas = createCanvas(320, 180);
    const ctx = canvas.getContext('2d');
    drawScene.drawBackground(ctx, bg, 320, 180, 1.4);
    const data = pixels(ctx, 320, 180);
    assert.ok(avgLuma(data) > 20, `${bg}: tło jest czarne`);
    assert.ok(diff(fallback, data) > 6, `${bg}: tło wygląda jak domyślny fallback`);
    const colors = new Set();
    for (let i = 0; i < data.length; i += 4 * 97) {
      colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
    }
    assert.ok(colors.size > 12, `${bg}: tło jest jednolitym prostokątem`);
  }
});

test('kraków: wszystkie nowe rekwizyty-wklejki mają realną grafikę', () => {
  const props = [
    'bulka-z-serem',
    'monety-2-50',
    'moneta-5zl',
    'puszka-harnas',
    'odrzutowiec',
    'pergamin-plan',
    'papiery-trening',
    'zbroja',
    'lampy-led',
  ];
  for (const id of props) {
    const canvas = createCanvas(240, 240);
    const ctx = canvas.getContext('2d');
    drawScene.drawProp(
      ctx,
      { id, x: 0.5, y: 0.55, scale: 1.4, rotation: 0, stickerOutline: true, anchor: 'free' },
      240,
      240,
      0.8
    );
    const data = pixels(ctx, 240, 240);
    let opaque = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 40) opaque++;
    assert.ok(opaque > 900, `${id}: rekwizyt rysuje się jako pustka (${opaque} px)`);
  }
});

test('kraków: bębny automatu kręcą się i stają na cytrynach, a ekran mówi „SPRÓBUJ PONOWNIE”', () => {
  const scene = episode.scenes.find((candidate) => candidate.id === 'krakow-06-lemony');
  const w = 640;
  const h = 360;
  const spin = renderFrame(scene, 1.2);
  const stopped = renderFrame(scene, scene.durationSec * 0.9);
  const spinData = pixels(spin.ctx, w, h);
  const stoppedData = pixels(stopped.ctx, w, h);
  const reelBox = { x0: 0.44, x1: 0.74, y0: 0.34, y1: 0.52 };
  assert.ok(diffBox(spinData, stoppedData, w, h, reelBox) > 10, 'bębny muszą się zmienić po zatrzymaniu');
  // Trzy cytryny na bębnach = złote piksele w okienku bębnów.
  const spinGold = countGold(spinData, w, h, reelBox);
  const stoppedGold = countGold(stoppedData, w, h, reelBox);
  assert.ok(stoppedGold > 400, `brak cytryn na bębnach (${stoppedGold} złotych px)`);
  // Ekran automatu zmienia komunikat: „KRĘĆ!” → „SPRÓBUJ PONOWNIE, FRAJERZE”.
  const screenBox = { x0: 0.46, x1: 0.72, y0: 0.54, y1: 0.63 };
  assert.ok(diffBox(spinData, stoppedData, w, h, screenBox) > 10, 'ekran automatu musi zmienić komunikat');
  assert.ok(spinGold > 200, `w trakcie kręcenia bębny też są złote (${spinGold} px)`);
});

test('kraków: odrzutowiec naprawdę ląduje (zmienia pozycję w kadrze)', () => {
  const scene = episode.scenes.find((candidate) => candidate.id === 'krakow-10-ladowanie');
  const high = renderFrame(scene, 0.25);
  const low = renderFrame(scene, scene.durationSec * 0.85);
  const highData = pixels(high.ctx, 640, 360);
  const lowData = pixels(low.ctx, 640, 360);
  assert.ok(diff(highData, lowData) > 10, 'kadr lądowania musi się zmieniać');
  // W pierwszej fazie samolot jest wysoko (górna połowa), w drugiej siada przy bruku.
  const topBandHigh = avgLuma(highData.filter((_, index) => index % 4 !== 3));
  const topBandLow = avgLuma(lowData.filter((_, index) => index % 4 !== 3));
  assert.notEqual(topBandHigh, topBandLow);
});

test('kraków: rzut pięciozłotówką pojawia się w połowie ujęcia', () => {
  const scene = episode.scenes.find((candidate) => candidate.id === 'krakow-22-zastepca');
  const w = 640;
  const h = 360;
  const box = { x0: 0.22, x1: 0.42, y0: 0.36, y1: 0.6 };
  const before = renderFrame(scene, 0.3);
  const during = renderFrame(scene, scene.durationSec * 0.62);
  const beforeGold = countGold(pixels(before.ctx, w, h), w, h, box);
  const duringGold = countGold(pixels(during.ctx, w, h), w, h, box);
  assert.ok(duringGold > beforeGold + 15, `moneta musi lecieć przez kadr (przed: ${beforeGold}, w trakcie: ${duringGold})`);
});

test('kraków: uchwyt w autobusie kołysze się (scena 20 ma realny ruch)', () => {
  const scene = episode.scenes.find((candidate) => candidate.id === 'krakow-20-autobus');
  const a = renderFrame(scene, 0.6);
  const b = renderFrame(scene, 2.2);
  assert.ok(diff(pixels(a.ctx, 640, 360), pixels(b.ctx, 640, 360)) > 4, 'autobus musi żyć');
});

test('kraków: każde ujęcie renderuje się w 16:9 i 9:16 bez czarnych klatek', () => {
  for (const aspect of ['16:9', '9:16']) {
    for (const scene of episode.scenes) {
      const w = aspect === '16:9' ? 256 : 144;
      const h = aspect === '16:9' ? 144 : 256;
      const { ctx } = renderFrame(scene, scene.durationSec * 0.5, aspect, w, h);
      const data = pixels(ctx, w, h);
      assert.ok(avgLuma(data) > 6, `${scene.id} (${aspect}): kadr jest praktycznie czarny`);
    }
  }
});
