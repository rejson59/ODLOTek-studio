import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Panel administracyjny to JEDNA funkcja serverless (api/admin/[endpoint].js),
// bo plan Hobby Vercela dopuszcza 12 funkcji na wdrożenie. Ten test pilnuje
// trzech rzeczy: że routing nie zgubił żadnego endpointu, że nieznana nazwa
// kończy się czytelnym 404 i że limit funkcji znów nie został przekroczony.

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const { default: handler, HANDLERS } = await import('../api/admin/[endpoint].js');

assert.deepEqual(
  Object.keys(HANDLERS).sort(),
  ['audio', 'panel', 'publish', 'social-oauth', 'stories', 'workspace'],
  'Dispatcher panelu musi obsługiwać dokładnie sześć dotychczasowych endpointów',
);

for (const [name, fn] of Object.entries(HANDLERS)) {
  assert.equal(typeof fn, 'function', `Handler "${name}" musi być funkcją`);
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(key, value) {
      this.headers[key.toLowerCase()] = value;
    },
    end(chunk) {
      this.body += chunk ?? '';
    },
  };
}

// 1. Parametr trasy nie może kraść `?action=`, którego używają handlery.
const resKnown = makeRes();
await handler(
  { method: 'POST', query: { endpoint: 'publish', action: 'save' }, headers: {} },
  resKnown,
);
assert.notEqual(resKnown.statusCode, 404, 'Trasa /api/admin/publish?action=save musi trafić do handlera');

// 2. Nieznany endpoint → 404 z listą dostępnych.
const resUnknown = makeRes();
await handler({ method: 'GET', query: { endpoint: 'nie-ma-takiego' }, headers: {} }, resUnknown);
assert.equal(resUnknown.statusCode, 404, 'Nieznany endpoint musi zwrócić 404');
const payload = JSON.parse(resUnknown.body);
assert.match(payload.error, /nie-ma-takiego/, 'Komunikat musi podać nazwę nieznanego endpointu');
assert.match(payload.error, /social-oauth/, 'Komunikat musi wymienić dostępne endpointy');

// 3. Limit 12 funkcji na wdrożenie (plan Hobby) — liczymy pliki routowane
//    w api/ (katalogi i pliki z podkreślnikiem nie są funkcjami).
function countFunctions(dir) {
  let total = 0;
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith('_')) continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      total += countFunctions(full);
    } else if (/\.(js|mjs|ts)$/.test(entry)) {
      total += 1;
    }
  }
  return total;
}

const functions = countFunctions(path.join(root, 'api'));
assert.ok(
  functions <= 12,
  `Vercel Hobby dopuszcza 12 funkcji, a api/ ma ${functions}. Scal endpointy (jak panel) albo przenieś logikę do api/_lib/.`,
);

// 4. Handlery leżą poza routingiem, więc nie zajmują limitu.
const adminDir = path.join(root, 'api', 'admin');
const adminFiles = readdirSync(adminDir).filter((f) => /\.(js|mjs|ts)$/.test(f));
assert.deepEqual(adminFiles, ['[endpoint].js'], 'api/admin/ ma zawierać tylko dispatcher');

const moved = readFileSync(path.join(root, 'api', '_lib', 'adminHandlers', 'workspace.js'), 'utf8');
assert.ok(
  moved.includes("from '../retiredEpisodes.js'"),
  'Po przeniesieniu do api/_lib/adminHandlers importy muszą wskazywać ../ zamiast ../_lib/',
);

console.log(`Router panelu i limit funkcji: OK (${functions}/12)`);
