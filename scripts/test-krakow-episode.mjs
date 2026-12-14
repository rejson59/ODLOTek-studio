import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

globalThis.Image = Image;
globalThis.document = { createElement: () => createCanvas(300, 150) };
const outdir = path.resolve('tmp/krakow-episode-bundle');
await build({
  entryPoints: ['src/lib/drawScene.ts', 'src/data/krakowMonteCassinoEpisode.ts', 'src/data/krakowCast.ts', 'src/data/presets.ts'],
  outdir, bundle: true, platform: 'node', format: 'esm', splitting: true,
});
const { renderSceneFrame } = await import(`${outdir}/lib/drawScene.js`);
const { createKrakowMonteCassinoEpisode, KRAKOW_SCENE_BEATS } = await import(`${outdir}/data/krakowMonteCassinoEpisode.js`);
const { KRAKOW_CAST } = await import(`${outdir}/data/krakowCast.js`);
const { DEFAULT_CHARACTERS, DEFAULT_EPISODES } = await import(`${outdir}/data/presets.js`);
const episode = createKrakowMonteCassinoEpisode();

assert.equal(episode.scenes.length, 23, 'odcinek ma dokładnie 23 sceny');
assert.ok(DEFAULT_EPISODES.some((entry) => entry.id === episode.id), 'odcinek jest w bibliotece studia');
assert.ok(KRAKOW_CAST.every((character) => DEFAULT_CHARACTERS.some((entry) => entry.id === character.id)), 'dedykowana obsada jest dostępna w studiu');
assert.deepEqual(episode.scenes.map((scene) => scene.id), Array.from({ length: 23 }, (_, i) => `krakow-${String(i + 1).padStart(2, '0')}`));
assert.equal(KRAKOW_SCENE_BEATS.length, 23);
assert.deepEqual(KRAKOW_SCENE_BEATS.map((beat) => beat.id), episode.scenes.map((scene) => scene.id));
assert.equal(new Set(KRAKOW_CAST.map((character) => character.id)).size, KRAKOW_CAST.length, 'nowa obsada ma unikalne identyfikatory');
assert.ok(['krakow-andrzej', 'krakow-lebron', 'krakow-hejnalista', 'krakow-budowlaniec', 'krakow-gapiowie'].every((id) => KRAKOW_CAST.some((character) => character.id === id)));
for (const file of ['bun-cheese.svg', 'private-jet.svg', 'harnas-can.svg', 'armor.svg', 'led-lamp.svg', 'blueprint.svg', 'sukiennice.svg', 'mariacki-church.svg', 'monte-cassino-abbey.svg']) {
  assert.ok(existsSync(path.resolve('public/episode-assets/krakow', file)), `wklejka ${file} ma dostępny zastępnik SVG`);
}
const assetManifest = JSON.parse(readFileSync('public/episode-assets/krakow/asset-slots.json', 'utf8'));
assert.equal(assetManifest.slots.length, 9, 'manifest opisuje dziewięć podmienialnych slotów rekwizytów i budowli');
assert.equal(episode.scenes[0].text, 'Wszystko zaczęło się w piątkowy wieczór');
assert.equal(episode.scenes[22].text, 'I tak Andrzej z największego przegrywa osiedla stał się prawą ręką patrona krakowskiego Monte Cassino.');
assert.ok(episode.scenes[6].text.includes('Spróbuj ponownie, frajerze'));
assert.ok(episode.scenes[6].text.includes('Andrzej stał tam jak wryty'));
assert.ok(episode.scenes.every((scene) => scene.text.trim().length > 0 && scene.durationSec > 0 && scene.voiceNote));
assert.ok(episode.scenes.every((scene, i) => i === 0 || scene.transitionIn === 'dissolve'));
const transitionCanvas = createCanvas(640, 360);
assert.doesNotThrow(() => renderSceneFrame(transitionCanvas.getContext('2d'), episode.scenes[1], [], '16:9', episode.subtitleStyle, true, 0.08, episode.scenes[1].durationSec, 0.1, true, { dissolveFrom: { scene: episode.scenes[0], speakDuration: episode.scenes[0].durationSec } }), 'cross-dissolve działa też w rendererze dedykowanym');

const pixelSignature = (time) => {
  const canvas = createCanvas(640, 360);
  const scene = episode.scenes[time.scene];
  renderSceneFrame(canvas.getContext('2d'), scene, [], '16:9', episode.subtitleStyle, true, time.time, scene.durationSec, 0, true);
  const data = canvas.data();
  let hash = 2166136261;
  for (let i = 0; i < data.length; i += 97) hash = Math.imul(hash ^ data[i], 16777619);
  return hash >>> 0;
};

for (const scene of episode.scenes) {
  const canvas = createCanvas(480, 270);
  renderSceneFrame(canvas.getContext('2d'), scene, [], '16:9', episode.subtitleStyle, true, 1.1, scene.durationSec, 0.15, true);
  assert.ok(canvas.data().some((value) => value !== 0), `${scene.id} przechodzi przez renderer klatkowy`);
}

for (const sceneIndex of [0, 5, 6, 9, 10, 12, 13, 14, 17, 20, 21]) {
  const canvas = createCanvas(640, 360);
  const scene = episode.scenes[sceneIndex];
  renderSceneFrame(canvas.getContext('2d'), scene, [], '16:9', episode.subtitleStyle, true, 1.2, scene.durationSec, 0.2, true);
  const pixels = canvas.data();
  const varied = new Set();
  for (let i = 0; i < pixels.length; i += 4 * 211) varied.add(`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`);
  assert.ok(varied.size > 20, `scena ${sceneIndex + 1} rysuje pełny, czytelny kadr`);
}

assert.notEqual(pixelSignature({ scene: 5, time: 0.3 }), pixelSignature({ scene: 5, time: 1.8 }), 'ruch maszyny i wajchy zmienia klatkę');
assert.notEqual(pixelSignature({ scene: 9, time: 0.2 }), pixelSignature({ scene: 9, time: 2.2 }), 'animacja lądowania zmienia klatkę');
assert.notEqual(pixelSignature({ scene: 14, time: 0.4 }), pixelSignature({ scene: 14, time: 4.2 }), 'animacja budowy zmienia klatkę');
assert.notEqual(pixelSignature({ scene: 21, time: 0.2 }), pixelSignature({ scene: 21, time: 2.4 }), 'rzut pięciozłotówki zmienia klatkę');
console.log('Odcinek krakowski: 23 sceny, komplet dialogów, czytelne kadry i animacje Canvas — OK');
