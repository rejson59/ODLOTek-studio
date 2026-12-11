import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Vercel Hobby pozwala na 12 funkcji serverless w jednym wdrożeniu. Przekroczenie
// limitu nie daje błędu w UI — deploy po prostu kończy się `ERROR`
// (`exceeded_serverless_functions_per_deployment`), a produkcja zostaje na
// starym buildzie. Ten test trzyma nas pod limitem i pilnuje dwóch pułapek,
// na które już się nadzialiśmy (2026-12-11).

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const apiDir = path.join(root, 'api');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

// 1. Limit funkcji. Katalogi i pliki z `_` nie są routowane, więc nie liczą się
//    do limitu (dlatego `api/_lib/` może rosnąć bez końca).
const files = walk(apiDir);
const functions = files
  .map((f) => path.relative(apiDir, f))
  .filter((rel) => !rel.split(path.sep).some((part) => part.startsWith('_')))
  .filter((rel) => /\.(js|mjs|ts)$/.test(rel));

assert.ok(
  functions.length <= 12,
  `Vercel Hobby dopuszcza 12 funkcji, a api/ ma ${functions.length}: ${functions.join(', ')}. ` +
    'Scal endpoint z istniejącym (rewrite w vercel.json) albo zrób z niego plik statyczny.',
);

// 2. Żadnych dynamicznych tras API. Plik `api/admin/[endpoint].js` buduje się
//    jako funkcja, ale Vercel go NIE dopasowuje — żądanie spada do SPA
//    (`/(.*)` → `/index.html`), więc GET zwraca HTML landingu, a PUT/POST
//    kończą się `405 Method Not Allowed`. Sprawdzone na produkcji.
const bracketed = files.filter((f) => /\[[^\]]+\]/.test(path.basename(f)));
assert.deepEqual(
  bracketed.map((f) => path.relative(root, f)),
  [],
  'Pliki z nawiasami nie działają jako trasy API na Vercelu — użyj osobnego pliku na endpoint',
);

// 3. Każdy endpoint panelu to osobny plik z domyślnym handlerem.
for (const name of ['audio', 'panel', 'publish', 'social-oauth', 'stories', 'workspace']) {
  const file = path.join(apiDir, 'admin', `${name}.js`);
  assert.ok(existsSync(file), `Brak api/admin/${name}.js`);
  const src = readFileSync(file, 'utf8');
  assert.match(src, /export default (async )?function handler/, `api/admin/${name}.js musi eksportować handler`);
  assert.doesNotMatch(
    src,
    /from '\.\.\/(auth|supabase|crypto|socialSync|publicStories|retiredEpisodes|mediaAutoRefresh)\.js'/,
    `api/admin/${name}.js musi importować moduły przez ../_lib/`,
  );
}

// 4. `/api/capabilities` to plik statyczny — nie zajmuje limitu funkcji.
assert.ok(!existsSync(path.join(apiDir, 'capabilities.js')), '/api/capabilities nie może być funkcją (limit 12)');
const caps = JSON.parse(readFileSync(path.join(root, 'public', 'capabilities.json'), 'utf8'));
assert.equal(caps.serverMp4, false, 'public/capabilities.json musi mieć serverMp4: false');

// 5. Rewrite musi istnieć i być PRZED fallbackiem SPA, inaczej `/api/capabilities`
//    zwróci index.html zamiast JSON-a.
const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const rewrites = vercel.rewrites ?? [];
const capIndex = rewrites.findIndex((r) => r.source === '/api/capabilities');
const spaIndex = rewrites.findIndex((r) => r.destination === '/index.html');
assert.ok(capIndex >= 0, 'vercel.json musi przekierowywać /api/capabilities na /capabilities.json');
assert.equal(rewrites[capIndex].destination, '/capabilities.json', 'Cel rewrite dla /api/capabilities');
assert.ok(
  spaIndex === -1 || capIndex < spaIndex,
  'Rewrite /api/capabilities musi być przed fallbackiem SPA',
);

console.log(`Powierzchnia API: OK (${functions.length}/12 funkcji, capabilities statyczne)`);
