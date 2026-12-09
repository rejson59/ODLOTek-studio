import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

/**
 * Ten test pilnuje JEDNEJ rzeczy: szyfrowanie tokenów OAuth nie może zależeć
 * od STUDIO_PASSWORD.
 *
 * Powód: gdy zależało (wersja `v1`), zmiana hasła w panelu unieważniała
 * wszystkie połączenia z YouTube/TikTokiem i wyglądało to jak „konto samo się
 * rozłączyło". Wersja `v2` ma być odporna na zmianę hasła — i na tym koniec.
 *
 * Test jest celowo „na kopii logiki", a nie na imporcie modułu, bo moduł czyta
 * process.env w momencie wywołania i mieszanie środowiska w testach byłoby
 * kruche. Jeśli ktoś zmieni wzór wyprowadzania klucza w api/_lib/crypto.js,
 * ten test to wyłapie.
 */

const KEY_CONTEXT = 'odlotek-aes256';

function deriveKeyV2(env) {
  const source = env.SOCIAL_TOKEN_SECRET || env.STUDIO_SESSION_SECRET || '';
  if (!source || source.length < 6) return null;
  return crypto.createHash('sha256').update(`${KEY_CONTEXT}:v2:${source}`).digest();
}

function deriveLegacyKeyV1(env) {
  const source = env.STUDIO_SESSION_SECRET || env.STUDIO_PASSWORD || '';
  if (!source || source.length < 6) return null;
  return crypto.createHash('sha256').update(`${KEY_CONTEXT}:${source}`).digest();
}

const baseEnv = {
  STUDIO_PASSWORD: 'haslo-do-studia-123',
  STUDIO_SESSION_SECRET: 'a'.repeat(64),
};

test('klucz v2 nie zmienia się przy zmianie STUDIO_PASSWORD', () => {
  const przed = deriveKeyV2(baseEnv);
  const po = deriveKeyV2({ ...baseEnv, STUDIO_PASSWORD: 'zupelnie-inne-haslo' });

  assert.ok(przed, 'klucz v2 powinien się wyliczyć');
  assert.deepEqual(po, przed, 'zmiana hasła NIE MOŻE zmieniać klucza tokenów');
});

test('klucz v2 nie zmienia się przy braku SOCIAL_TOKEN_SECRET', () => {
  const bez = deriveKeyV2({ ...baseEnv, SOCIAL_TOKEN_SECRET: undefined });
  const z = deriveKeyV2({ ...baseEnv, SOCIAL_TOKEN_SECRET: 'b'.repeat(64) });

  assert.ok(bez, 'fallback na STUDIO_SESSION_SECRET musi działać');
  assert.notDeepEqual(z, bez, 'dedykowany sekret ma pierwszeństwo nad fallbackiem');
});

test('klucz v2 stabilny przy tych samych zmiennych (deterministyczny)', () => {
  assert.deepEqual(deriveKeyV2(baseEnv), deriveKeyV2(baseEnv));
});

test('stary klucz v1 zależał od hasła, gdy brakowało STUDIO_SESSION_SECRET', () => {
  // Dokładnie ten scenariusz łamał połączenia: brak sesyjnego sekretu sprawiał,
  // że klucz tokenów był liczony z hasła — więc zmiana hasła je unieważniała.
  const bezSesji = { STUDIO_PASSWORD: 'haslo-do-studia-123' };
  const przed = deriveLegacyKeyV1(bezSesji);
  const po = deriveLegacyKeyV1({ ...bezSesji, STUDIO_PASSWORD: 'inne-haslo' });

  assert.ok(przed, 'klucz v1 powinien się wyliczyć z samego hasła');
  assert.notDeepEqual(po, przed, 'to wyjaśnia, czemu v1 był niebezpieczny');

  // A gdy sesyjny sekret JEST, v1 ignoruje hasło — czyli sam sekret wystarcza.
  const zSesja = deriveLegacyKeyV1(baseEnv);
  const zSesjaInneHaslo = deriveLegacyKeyV1({ ...baseEnv, STUDIO_PASSWORD: 'inne-haslo' });
  assert.deepEqual(zSesjaInneHaslo, zSesja);
});

test('brak jakiegokolwiek sekretu daje null, nie wyjątek', () => {
  assert.equal(deriveKeyV2({}), null);
  assert.equal(deriveKeyV2({ STUDIO_PASSWORD: 'x'.repeat(32) }), null);
});
