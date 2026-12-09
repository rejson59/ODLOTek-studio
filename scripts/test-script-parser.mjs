import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';

const outdir = path.resolve('tmp/script-parser-test');
await build({
  entryPoints: ['src/lib/scriptParser.ts', 'src/data/presets.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  splitting: true,
  logLevel: 'silent',
});
const { parseScriptToScenes, foldPolish } = await import(`${outdir}/lib/scriptParser.js`);
const { DEFAULT_CHARACTERS } = await import(`${outdir}/data/presets.js`);

const parse = (text) => parseScriptToScenes(text, DEFAULT_CHARACTERS, 'solid-blue');

// 1) Polskie „ł” musi być zdejmowane przy porównywaniu mówcy.
assert.equal(foldPolish('Łukasz'), 'lukasz');
assert.equal(foldPolish('SŁUCHAJCIE'), 'sluchajcie');
assert.equal(foldPolish('Zażółć gęślą jaźń'), 'zazolc gesla jazn');

// 2) REGRESJA: zwykłe zdanie z dwukropkiem nie może stać się mówcą.
const shout = parse('Słuchajcie: to był spokojny wtorek.');
assert.equal(shout.length, 1);
assert.equal(shout[0].text, 'Słuchajcie: to był spokojny wtorek.');
assert.notEqual(shout[0].speakerId, 'sluchajcie');

const lower = parse('dzisiaj: nic się nie stało');
assert.equal(lower[0].text, 'dzisiaj: nic się nie stało');

// 3) Jawny mówca dalej działa — po nazwie, z emocją i bez.
const named = parse('ODLOTEK [szok]: Co ty robisz z tym czajnikiem?!');
assert.equal(named[0].speakerId, DEFAULT_CHARACTERS[0].id);
assert.equal(named[0].emotion, 'shock');
assert.equal(named[0].text, 'Co ty robisz z tym czajnikiem?!');

// 4) Narrator i aliasy.
assert.equal(parse('NARRATOR: Pięć minut później...')[0].speakerId, 'narrator');
assert.equal(parse('napis: plansza tytułowa')[0].speakerId, 'narrator');

// 5) Imię postaci z polskimi znakami (wielkość liter i diakrytyki bez znaczenia).
const second = DEFAULT_CHARACTERS[1];
const byUpper = parse(`${second.name.toUpperCase()} [zły]: no i masz`);
assert.equal(byUpper[0].speakerId, second.id);
assert.equal(byUpper[0].emotion, 'angry');

// 6) Emocje z ogonkami i bez.
assert.equal(parse('ODLOTEK [zmęczony]: ehh')[0].emotion, 'tired');
assert.equal(parse('ODLOTEK [zmeczony]: ehh')[0].emotion, 'tired');
assert.equal(parse('ODLOTEK [pijany]: zdrowie')[0].emotion, 'drunk');

// 7) Adnotacje (sfx:...) znikają, ale tekst zostaje.
assert.equal(parse('ODLOTEK: idzie (sfx: krok) i staje')[0].text, 'idzie i staje');

// 8) Puste linie i komentarze są pomijane.
assert.equal(parse('\n\n# komentarz\n// inny\nODLOTEK: cześć').length, 1);

// 9) Każda scena ma unikalne id i dodatnią długość.
const many = parse('ODLOTEK: raz\nODLOTEK: dwa\nODLOTEK: trzy');
assert.equal(new Set(many.map((s) => s.id)).size, 3);
assert.ok(many.every((s) => s.durationSec > 0));

fs.rmSync(outdir, { recursive: true, force: true });
console.log('Parser scenariusza (mówca, ł, emocje, sfx): OK');
