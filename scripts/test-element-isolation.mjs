import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/element-isolation-test');
await build({ entryPoints: ['src/lib/elementIsolation.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  focusRect,
  padRect,
  ensureUsable,
  veilStyle,
  describeFocus,
  cycleFocus,
  sceneFocusTargets,
  MIN_ISOLATION_SIZE,
} = await import(pathToFileURL(path.join(outdir, 'elementIsolation.js')).href);

const regions = [
  { kind: 'speaker', x: 0.4, y: 0.3, width: 0.2, height: 0.5 },
  { kind: 'extra', index: 0, x: 0.1, y: 0.4, width: 0.15, height: 0.4 },
  { kind: 'extra', index: 1, x: 0.75, y: 0.45, width: 0.12, height: 0.35 },
  { kind: 'prop', x: 0.45, y: 0.75, width: 0.1, height: 0.08 },
  { kind: 'text', x: 0.2, y: 0.05, width: 0.6, height: 0.12 },
];

// --- znajdowanie obszaru
assert.deepEqual(focusRect(regions, 'speaker'), { x: 0.4, y: 0.3, width: 0.2, height: 0.5 }, 'mówiący');
assert.deepEqual(focusRect(regions, 'extra-1'), { x: 0.75, y: 0.45, width: 0.12, height: 0.35 }, 'druga postać z obsady');
assert.equal(focusRect(regions, 'extra-5'), null, 'nieistniejąca postać = brak');
assert.deepEqual(focusRect(regions, 'prop'), { x: 0.45, y: 0.75, width: 0.1, height: 0.08 }, 'rekwizyt');
assert.equal(focusRect(regions, 'background'), null, 'tło = cały kadr');
assert.equal(focusRect(regions, null), null, 'brak izolacji = cały kadr');
assert.deepEqual(focusRect([], 'speaker'), null, 'pusta lista = brak trafienia');

// ostatni region wygrywa (kolejność rysowania = kolejność trafień)
const stacked = [
  { kind: 'speaker', x: 0.2, y: 0.2, width: 0.3, height: 0.3 },
  { kind: 'speaker', x: 0.5, y: 0.5, width: 0.2, height: 0.2 },
];
assert.deepEqual(focusRect(stacked, 'speaker'), { x: 0.5, y: 0.5, width: 0.2, height: 0.2 }, 'wierzchni element');

// prostokąty wychodzące poza kadr są przycinane
assert.deepEqual(
  focusRect([{ kind: 'prop', x: 0.9, y: -0.1, width: 0.4, height: 0.4 }], 'prop'),
  { x: 0.9, y: 0, width: 0.1, height: 0.3 },
  'przycięte do kadru'
);

// --- margines i minimalny rozmiar
const padded = padRect({ x: 0.4, y: 0.4, width: 0.2, height: 0.2 }, 0.02);
assert.equal(padded.x, 0.38, 'margines z lewej');
assert.equal(padded.width, 0.24, 'margines z obu stron');
const edge = padRect({ x: 0.0, y: 0.9, width: 0.2, height: 0.1 }, 0.05);
assert.equal(edge.x, 0, 'nie wychodzi za lewą krawędź');
assert.equal(edge.y + edge.height <= 1.0001, true, 'nie wychodzi za dół');

const tiny = ensureUsable({ x: 0.5, y: 0.5, width: 0.01, height: 0.02 });
assert.ok(tiny.width >= MIN_ISOLATION_SIZE && tiny.height >= MIN_ISOLATION_SIZE, 'mały element dostaje chwyt');
assert.ok(tiny.x >= 0 && tiny.x + tiny.width <= 1.0001, 'po powiększeniu nadal w kadrze');
const corner = ensureUsable({ x: 0.99, y: 0.99, width: 0.01, height: 0.01 });
assert.ok(corner.x + corner.width <= 1.0001 && corner.y + corner.height <= 1.0001, 'narożnik nie ucieka z kadru');

// --- styl welonu
const style = veilStyle({ x: 0.4, y: 0.3, width: 0.2, height: 0.5 });
assert.equal(style.left, '38%', 'lewo w procentach');
assert.equal(style.top, '28%', 'góra w procentach');
assert.equal(style.width, '24%', 'szerokość z marginesem');
assert.equal(style.height, '54%', 'wysokość z marginesem');

// --- opisy
assert.equal(describeFocus(null), 'Brak izolacji', 'brak');
assert.equal(describeFocus('speaker'), 'Mówiący', 'domyślna nazwa');
assert.equal(describeFocus('speaker', 'Ryszard'), 'Ryszard', 'nazwa postaci');
assert.equal(describeFocus('extra-0', 'Zbyszek'), 'Obsada: Zbyszek', 'obsada z nazwą');
assert.equal(describeFocus('extra-2'), 'Obsada: postać 3', 'obsada bez nazwy');
assert.equal(describeFocus('prop'), 'Rekwizyt', 'rekwizyt');
assert.equal(describeFocus('background'), 'Tło', 'tło');

// --- krążenie Tabem
const targets = ['speaker', 'extra-0', 'prop', 'text', 'background'];
assert.equal(cycleFocus(targets, null), 'speaker', 'start od pierwszej');
assert.equal(cycleFocus(targets, 'speaker'), 'extra-0', 'następny');
assert.equal(cycleFocus(targets, 'background'), 'speaker', 'zawija do początku');
assert.equal(cycleFocus(targets, 'speaker', -1), 'background', 'w tył zawija na koniec');
assert.equal(cycleFocus([], 'speaker'), null, 'brak elementów');
assert.equal(cycleFocus(targets, 'nieznany'), 'speaker', 'nieznany focus wraca na start');

// --- elementy sceny
assert.deepEqual(
  sceneFocusTargets({ speakerId: 'ryszard', extras: [{}, {}], prop: { id: 'piwo' }, text: 'Kwestia' }),
  ['speaker', 'extra-0', 'extra-1', 'prop', 'text', 'background'],
  'pełna scena'
);
assert.deepEqual(
  sceneFocusTargets({ speakerId: 'narrator', extras: [], prop: { id: 'none' }, text: '' }),
  ['background'],
  'scena z samym tłem'
);
assert.deepEqual(sceneFocusTargets({ text: '  ' }), ['background'], 'biały tekst nie liczy się jako napis');

console.log('Izolacja elementu: OK');
