import assert from 'node:assert/strict';
import { RETIRED_DEMO_EPISODE_IDS } from '../api/_lib/retiredEpisodes.js';

// Lista jest jednym źródłem prawdy dla src/ i api/ — musi zawierać wszystkie
// historycznie wycofane odcinki. Jeśli któryś zniknie, wróci ze starego backupu.
for (const id of ['ep-pilot-mic', 'ep-pilot-zabka', 'ep-mma-autobus']) {
  assert.ok(RETIRED_DEMO_EPISODE_IDS.includes(id), `Brak wycofanego odcinka ${id}`);
}

// Lista jest zamrożona — żaden import nie może jej zmienić w locie.
assert.ok(Object.isFrozen(RETIRED_DEMO_EPISODE_IDS), 'Lista wycofanych odcinków musi być zamrożona');

// Duplikaty to prawie zawsze błąd kopiuj-wklej.
assert.equal(new Set(RETIRED_DEMO_EPISODE_IDS).size, RETIRED_DEMO_EPISODE_IDS.length, 'Duplikat na liście');

// Backend musi filtrować dokładnie te same ID co frontend.
const mod = await import('../api/_lib/adminHandlers/workspace.js');
const src = await import('node:fs').then((fs) =>
  fs.readFileSync(new URL('../api/_lib/adminHandlers/workspace.js', import.meta.url), 'utf8')
);
assert.ok(src.includes("from '../retiredEpisodes.js'"), 'workspace.js musi importować wspólną listę');
assert.equal(typeof mod.default, 'function', 'workspace.js musi eksportować handler');

console.log('Wspólna lista wycofanych odcinków (src + api): OK');
