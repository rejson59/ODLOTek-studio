import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';

const outdir = path.resolve('tmp/plural-test');
await build({
  entryPoints: ['src/lib/pluralizePl.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
const { pluralizePl, withCountPl, PLURAL } = await import(`${outdir}/pluralizePl.js`);

// Formy podstawowe
assert.equal(pluralizePl(1, PLURAL.historia), 'historia');
assert.equal(pluralizePl(2, PLURAL.historia), 'historie');
assert.equal(pluralizePl(3, PLURAL.historia), 'historie');
assert.equal(pluralizePl(4, PLURAL.historia), 'historie');
assert.equal(pluralizePl(5, PLURAL.historia), 'historii');
assert.equal(pluralizePl(0, PLURAL.historia), 'historii');

// Pułapki: nastki i duże liczby (tu wcześniej było „22 historie”)
assert.equal(pluralizePl(12, PLURAL.historia), 'historii');
assert.equal(pluralizePl(13, PLURAL.historia), 'historii');
assert.equal(pluralizePl(14, PLURAL.historia), 'historii');
assert.equal(pluralizePl(21, PLURAL.historia), 'historia');
assert.equal(pluralizePl(22, PLURAL.historia), 'historie');
assert.equal(pluralizePl(25, PLURAL.historia), 'historii');
assert.equal(pluralizePl(112, PLURAL.historia), 'historii');
assert.equal(pluralizePl(122, PLURAL.historia), 'historie');
assert.equal(pluralizePl(1022, PLURAL.historia), 'historie');

// Odporność na śmieci
assert.equal(pluralizePl(-3, PLURAL.historia), 'historie');
assert.equal(pluralizePl(Number.NaN, PLURAL.historia), 'historii');
assert.equal(pluralizePl(2.7, PLURAL.historia), 'historie');

// Inne rzeczowniki używane w UI
assert.equal(pluralizePl(1, PLURAL.odcinek), 'odcinek');
assert.equal(pluralizePl(3, PLURAL.odcinek), 'odcinki');
assert.equal(pluralizePl(7, PLURAL.odcinek), 'odcinków');
assert.equal(pluralizePl(22, PLURAL.nagranie), 'nagrania');
assert.equal(pluralizePl(5, PLURAL.part), 'partów');

// Łączenie z liczbą: niełamliwa spacja
assert.equal(withCountPl(22, PLURAL.historia), '22\u00a0historie');

fs.rmSync(outdir, { recursive: true, force: true });
console.log('Odmiana polskich rzeczowników: OK');
