import assert from 'node:assert/strict';
import { isStale } from '../api/_lib/mediaAutoRefresh.js';

// Świeże dane (10 min) → nie ruszamy.
const now = Date.parse('2026-12-10T12:00:00Z');
assert.equal(isStale('2026-12-10T11:50:00Z', now), false);
// Stare dane (2 h) → odświeżamy.
assert.equal(isStale('2026-12-10T10:00:00Z', now), true);
// Brak danych / śmieci → odświeżamy.
assert.equal(isStale(null, now), true);
assert.equal(isStale('', now), true);
assert.equal(isStale('nie-data', now), true);
// Dokładnie na granicy 45 min → jeszcze świeże.
assert.equal(isStale('2026-12-10T11:15:00Z', now), false);
console.log('Auto-refresh freshness rules: OK');
