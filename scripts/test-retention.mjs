import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/retention-test');
await build({ entryPoints: ['src/lib/retention.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  auditRetention,
  describeRetentionScore,
  episodeDurationSec,
  hookDelaySec,
  scenesToFix,
  HOOK_LIMIT_SEC,
  LONG_SCENE_SEC,
  REPEAT_EMOTION_RUN,
} = await import(pathToFileURL(path.join(outdir, 'retention.js')).href);

const scene = (id, over = {}) => ({
  id,
  text: 'Kwestia',
  durationSec: 3,
  pauseAfterSec: 0,
  emotion: 'deadpan',
  ...over,
});
const ep = (scenes) => ({ id: 'e1', title: 'Test', scenes });

// --- czas
assert.equal(episodeDurationSec(ep([scene('a'), scene('b', { pauseAfterSec: 0.5 })])), 6.5, 'suma z pauzami');
assert.equal(episodeDurationSec(ep([])), 0, 'pusty odcinek');
assert.equal(episodeDurationSec(ep([scene('a', { durationSec: 9, audioDurationSec: 4 })])), 4, 'nagranie ma priorytet');

// --- hook
assert.equal(hookDelaySec(ep([scene('a'), scene('b')])), 0, 'tekst od razu = hook 0');
assert.equal(hookDelaySec(ep([scene('a', { text: '', durationSec: 2 }), scene('b')])), 2, 'pusta scena opóźnia hook');
assert.equal(hookDelaySec(ep([scene('a', { text: '' })])), 3, 'brak tekstu w całym odcinku');

// --- zdrowe tempo
const healthy = auditRetention(ep([scene('a'), scene('b'), scene('c')]));
assert.equal(healthy.score, 100, 'krótki, równy odcinek = 100');
assert.deepEqual(healthy.tips, [], 'brak uwag');
assert.equal(healthy.stats.sceneCount, 3, 'liczba scen');
assert.equal(healthy.stats.averageSceneSec, 3, 'średnia scena');

// --- spóźniony hook
assert.deepEqual(
  auditRetention(ep([scene('a', { text: '' }), scene('b')])).tips.filter((t) => t.id === 'hook-late'),
  [],
  'hook dokładnie 3 s jeszcze mieści się w limicie'
);
const lateHook = auditRetention(ep([scene('a', { text: '', durationSec: HOOK_LIMIT_SEC + 1 }), scene('b')]));
assert.ok(lateHook.tips.some((t) => t.id === 'hook-late'), 'wykryty spóźniony hook');
assert.ok(lateHook.score < 100, 'wynik spada');
assert.ok(lateHook.tips.some((t) => t.severity === 'medium'), 'hook do 2× limitu = medium');
const veryLate = auditRetention(ep([scene('a', { text: '', durationSec: HOOK_LIMIT_SEC * 2 + 1 }), scene('b')]));
assert.ok(veryLate.tips.some((t) => t.id === 'hook-late' && t.severity === 'high'), 'bardzo późny hook = high');

// --- długa scena
const long = auditRetention(ep([scene('a', { durationSec: LONG_SCENE_SEC + 1 })]));
assert.ok(long.tips.some((t) => t.id.startsWith('long-')), 'wykryta długa scena');
assert.equal(long.stats.longestSceneSec, LONG_SCENE_SEC + 1, 'najdłuższa scena w statach');

// --- przestój
const deadAir = auditRetention(ep([scene('a'), scene('b', { text: '', durationSec: 4 })]));
assert.ok(deadAir.tips.some((t) => t.id.startsWith('dead-')), 'wykryty przestój');
assert.equal(deadAir.stats.emptyScenes, 1, 'policzona pusta scena');
assert.ok(deadAir.tips.some((t) => t.id === 'empty-scenes'), 'uwaga zbiorcza o pustych scenach');

// --- monotonia min
const monotone = auditRetention(ep(Array.from({ length: REPEAT_EMOTION_RUN }, (_, i) => scene(`m${i}`))));
assert.ok(monotone.tips.some((t) => t.id.startsWith('monotone-')), 'wykryta seria tej samej miny');
const varied = auditRetention(ep([scene('a'), scene('b', { emotion: 'smile' }), scene('c', { emotion: 'angry' })]));
assert.ok(!varied.tips.some((t) => t.id.startsWith('monotone-')), 'zmienne miny = brak uwagi');

// --- za szybkie cięcie (miny zmienne, żeby nie łapać monotonii)
const fast = auditRetention(
  ep(Array.from({ length: 8 }, (_, i) => scene(`s${i}`, { durationSec: 1, emotion: i % 2 ? 'smile' : 'deadpan' })))
);
assert.ok(fast.tips.some((t) => t.id === 'too-fast'), 'wykryte za szybkie cięcie');

// --- sortowanie i wynik
assert.ok(healthy.score >= 0 && healthy.score <= 100, 'wynik w zakresie');
const order = { high: 0, medium: 1, low: 2 };
for (let i = 1; i < veryLate.tips.length; i += 1) {
  assert.ok(order[veryLate.tips[i - 1].severity] <= order[veryLate.tips[i].severity], 'posortowane po wadze');
}
assert.equal(auditRetention(ep([])).score, 0, 'pusty odcinek = 0');

// --- opisy i lista scen do poprawy
assert.match(describeRetentionScore(95), /trzyma widza/, 'opis 95');
assert.match(describeRetentionScore(20), /przepisania/, 'opis 20');
assert.match(describeRetentionScore(70), /Dobre/, 'opis 70');
const fixes = scenesToFix(monotone);
assert.ok(fixes.length >= 1, 'są sceny do poprawy');
assert.equal(new Set(fixes).size, fixes.length, 'bez duplikatów');
assert.deepEqual(scenesToFix(healthy), [], 'zdrowy odcinek bez poprawek');

console.log('Retencja (tempo): OK');
