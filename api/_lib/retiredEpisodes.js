/**
 * JEDNO źródło prawdy dla listy wycofanych odcinków demo.
 *
 * Moduł jest współdzielony przez frontend (`src/lib/episodePolicy.ts`)
 * i backend (`api/_lib/adminHandlers/workspace.js`). Wcześniej lista istniała w dwóch
 * kopiach i się rozjechała: `src/` znał `ep-mma-autobus`, a `api/` nie,
 * więc wycofany odcinek wracał po synchronizacji z chmurą.
 *
 * Gdy wycofujesz kolejny odcinek — dopisz go TYLKO tutaj.
 * Test `scripts/test-episode-policy.mjs` pilnuje, żeby oba pakiety
 * widziały tę samą listę.
 */

/** @type {readonly string[]} */
export const RETIRED_DEMO_EPISODE_IDS = Object.freeze(['ep-pilot-mic', 'ep-pilot-zabka', 'ep-mma-autobus']);
