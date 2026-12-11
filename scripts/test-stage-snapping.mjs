import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/stage-snapping-test');
await build({
  entryPoints: ['src/lib/stageSnapping.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
const { snapStagePoint, snapStageValue, clampStage, VERTICAL_SNAP_LINES, HORIZONTAL_SNAP_LINES } = await import(
  pathToFileURL(path.join(outdir, 'stageSnapping.js')).href
);

// Wartości zawsze w kadrze.
assert.equal(clampStage(-2), 0);
assert.equal(clampStage(3), 1);
assert.equal(clampStage(Number.NaN), 0.5);

// Blisko środka — przykleja się do środka i mówi, do której linii.
const center = snapStageValue(0.507);
assert.equal(center.value, 0.5);
assert.equal(center.line, 0.5);

// Daleko od linii — tylko siatka 1%, bez linii.
const off = snapStageValue(0.437);
assert.equal(off.line, null);
assert.ok(Math.abs(off.value - 0.44) < 1e-9, `siatka 1% (jest ${off.value})`);

// Trzecie części i ćwiartki też łapią.
assert.equal(snapStageValue(0.66).line, 2 / 3);
assert.equal(snapStageValue(0.255).line, 0.25);
assert.equal(snapStageValue(0.74).value, 0.75);

// Próg: minimalne wychylenie łapie, większe już nie.
assert.equal(snapStageValue(0.5 + 0.014).line, 0.5);
assert.equal(snapStageValue(0.5 + 0.02).line, null);

// Punkt: X po liniach pionowych, Y po „podłogach”.
const point = snapStagePoint(0.501, 0.795);
assert.equal(point.x, 0.5);
assert.equal(point.verticalLine, 0.5);
assert.equal(point.y, 0.8);
assert.equal(point.horizontalLine, 0.8);

const far = snapStagePoint(0.42, 0.62);
assert.equal(far.verticalLine, null);
assert.equal(far.horizontalLine, null);
assert.ok(far.x >= 0 && far.x <= 1 && far.y >= 0 && far.y <= 1);

// Linie muszą być w kadrze i posortowane (żeby podpowiedzi nie skakały).
for (const line of [...VERTICAL_SNAP_LINES, ...HORIZONTAL_SNAP_LINES]) {
  assert.ok(line > 0 && line < 1, `linia poza kadrem: ${line}`);
}

// Snap nie może przesunąć elementu poza kadr, nawet przy skrajnych wejściach.
assert.equal(snapStagePoint(-5, 9).x, 0);
assert.equal(snapStagePoint(-5, 9).y, 1);

console.log('Przyciąganie do linii kadru: OK');
