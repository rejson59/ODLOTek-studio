import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/scene-templates-test');
await build({
  entryPoints: ['src/lib/sceneTemplates.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
const { SCENE_TEMPLATES, applySceneTemplate, placementForIndex, slotForX } = await import(
  pathToFileURL(path.join(outdir, 'sceneTemplates.js')).href
);

// Każdy szablon ma unikalne id, etykietę i podpowiedź.
const ids = new Set();
for (const t of SCENE_TEMPLATES) {
  assert.ok(t.id && !ids.has(t.id), `duplikat id szablonu: ${t.id}`);
  ids.add(t.id);
  assert.ok(t.label.length > 2, `szablon ${t.id} bez etykiety`);
  assert.ok(t.hint.length > 10, `szablon ${t.id} bez podpowiedzi`);
  assert.ok(t.cast.length > 0, `szablon ${t.id} bez pozycji obsady`);
  for (const p of t.cast) {
    assert.ok(p.x >= 0 && p.x <= 1, `${t.id}: x poza kadrem (${p.x})`);
    assert.ok(p.y >= 0.3 && p.y <= 1, `${t.id}: y poza kadrem (${p.y})`);
    assert.ok(p.scale >= 0.5 && p.scale <= 1.4, `${t.id}: skala poza zakresem (${p.scale})`);
  }
}

const baseExtra = (id) => ({
  characterId: id,
  slot: 'right',
  emotion: 'deadpan',
  armPose: 'rest',
  flipX: false,
  scale: 0.96,
});

const scene = {
  extras: [baseExtra('a'), baseExtra('b'), baseExtra('c')],
  speakerSlot: 'left',
  speakerScale: 0.9,
};

// Szablon ustawia pozycje, ale nie podmienia postaci ani emocji.
for (const t of SCENE_TEMPLATES) {
  const patch = applySceneTemplate(t, scene);
  assert.equal(patch.extras.length, 3, `${t.id}: zmienił liczbę postaci`);
  assert.deepEqual(
    patch.extras.map((e) => e.characterId),
    ['a', 'b', 'c'],
    `${t.id}: podmienił postacie`,
  );
  assert.ok(patch.extras.every((e) => e.emotion === 'deadpan'), `${t.id}: zmienił emocje`);
  if (t.row) {
    // Tryb „szereg”: mówiący wchodzi w równy rozkład razem z obsadą.
    assert.ok(patch.speakerPosition, `${t.id}: brak pozycji mówiącego w trybie szeregu`);
    assert.equal(patch.speakerSlot, slotForX(patch.speakerPosition.x));
    assert.equal(patch.speakerScale, patch.extras[0]?.scale ?? t.row.scale);
    const allX = [patch.speakerPosition.x, ...patch.extras.map((e) => e.x)];
    assert.equal(allX.length, 4, `${t.id}: zgubił postać w szeregu`);
    assert.equal(new Set(allX).size, allX.length, `${t.id}: dwie postacie na tym samym X`);
    assert.ok(allX.every((x) => x >= t.row.minX - 1e-6 && x <= t.row.maxX + 1e-6));
  } else {
    assert.equal(patch.speakerSlot, t.speaker.slot);
    assert.equal(patch.speakerScale, t.speaker.scale);
  }
  for (const e of patch.extras) {
    assert.equal(typeof e.x, 'number');
    assert.equal(typeof e.y, 'number');
    assert.ok(e.x >= 0 && e.x <= 1);
    assert.ok(e.scale > 0);
    assert.equal(e.slot, slotForX(e.x), `${t.id}: slot nie zgadza się z pozycją X`);
    assert.ok(e.motion, `${t.id}: brak presetu ruchu (powinno być 'none' minimum)`);
  }
}

// Nadmiar postaci ponad listę szablonu dostaje rozkład zamiast zniknięcia.
const crowd = SCENE_TEMPLATES.find((t) => t.id === 'crowd');
const many = {
  extras: Array.from({ length: 9 }, (_, i) => baseExtra(`x${i}`)),
  speakerSlot: 'center',
  speakerScale: 1,
};
const manyPatch = applySceneTemplate(crowd, many);
assert.equal(manyPatch.extras.length, 9);
assert.ok(
  manyPatch.extras.every((e) => Number.isFinite(e.x) && e.x >= 0 && e.x <= 1),
  'nadmiar postaci poza kadrem',
);
const xs = manyPatch.extras.map((e) => e.x);
assert.equal(new Set(xs).size > 1, true, 'nadmiar postaci dostał tę samą pozycję');

// Pusta obsada nie wywala szablonu.
const emptyPatch = applySceneTemplate(crowd, { extras: [], speakerSlot: 'left', speakerScale: 1 });
assert.deepEqual(emptyPatch.extras, []);
assert.equal(emptyPatch.speakerSlot, 'center');

// Tryb szeregu bez obsady: mówiący ląduje na środku własnego rozkładu.
const rowOnly = applySceneTemplate(SCENE_TEMPLATES.find((t) => t.id === 'wide'), {
  extras: [],
  speakerSlot: 'left',
  speakerScale: 1,
});
assert.deepEqual(rowOnly.extras, []);
assert.ok(rowOnly.speakerPosition, 'szereg bez obsady zgubił mówiącego');

// Rozkład dla indeksu ponad listę trzyma się w kadrze.
for (let i = 0; i < 12; i += 1) {
  const p = placementForIndex(crowd, i, 12);
  assert.ok(p.x >= 0 && p.x <= 1, `spread x poza kadrem: ${p.x}`);
}

// Sloty: lewo < 0.34, środek, prawo > 0.66.
assert.equal(slotForX(0.1), 'left');
assert.equal(slotForX(0.5), 'center');
assert.equal(slotForX(0.9), 'right');

console.log(`OK — ${SCENE_TEMPLATES.length} szablonów ustawienia sceny`);
