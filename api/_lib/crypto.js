import crypto from 'node:crypto';

/**
 * Szyfrowanie tokenów OAuth.
 *
 * Format koperty: `<wersja>.<iv>.<tag>.<szyfrogram>` (base64url).
 *
 * Historia i kompatybilność:
 * - `v1` — klucz wyliczany z `STUDIO_SESSION_SECRET`, a gdy go brakło,
 *   z `STUDIO_PASSWORD`. Wadą było to, że zmiana hasła w panelu
 *   unieważniała wszystkie zapisane tokeny OAuth.
 * - `v2` — klucz wyłącznie z dedykowanego `SOCIAL_TOKEN_SECRET`
 *   (fallback: `STUDIO_SESSION_SECRET`). Nowe zapisy zawsze używają `v2`.
 *
 * Odczytywane są obie wersje, więc tokeny zapisane przed migracją działają,
 * a po pierwszym odświeżeniu same przechodzą na `v2`.
 *
 * ZASADA: klucz `v2` celowo NIE zależy od `STUDIO_PASSWORD`. Dzięki temu
 * zmiana hasła nie unieważnia tokenów integracji — i tylko tego tu pilnujemy.
 * Świadomie NIE dodajemy tu kolejnych zależności od zmiennych środowiskowych:
 * każda taka zależność to okazja, żeby „wystarczy zmienić jedną zmienną"
 * cicho zablokowało połączenie z YouTube/TikTokiem.
 */

const KEY_CONTEXT = 'odlotek-aes256';

/**
 * Klucz dla nowych zapisów (`v2`). Celowo NIE zależy od `STUDIO_PASSWORD`,
 * żeby zmiana hasła nie unieważniała tokenów integracji.
 * @returns {Buffer}
 */
function deriveKeyV2() {
  const source = process.env.SOCIAL_TOKEN_SECRET || process.env.STUDIO_SESSION_SECRET || '';
  if (!source || source.length < 6) {
    throw new Error('ENCRYPTION_SECRET_NOT_CONFIGURED');
  }
  return crypto.createHash('sha256').update(`${KEY_CONTEXT}:v2:${source}`).digest();
}

/** Klucz w wersji `v1` — tylko do odczytu starych kopert, nigdy do zapisu. */
function deriveLegacyKeyV1() {
  const source = process.env.STUDIO_SESSION_SECRET || process.env.STUDIO_PASSWORD || '';
  if (!source || source.length < 6) return null;
  return crypto.createHash('sha256').update(`${KEY_CONTEXT}:${source}`).digest();
}

/** Klucz używany do nowych zapisów. */
function getEncryptionKey() {
  return deriveKeyV2();
}

/**
 * Szyfruje obiekt JSON algorytmem AES-256-GCM.
 * @param {unknown} obj
 * @returns {string}
 */
export function encryptSecretJson(obj) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2.${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

/**
 * Odszyfrowuje kopertę `v1` lub `v2`. Zwraca `null` zamiast rzucać wyjątkiem.
 * @param {unknown} raw
 * @returns {any}
 */
export function decryptSecretJson(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split('.');
  if (parts.length !== 4) return null;

  const version = parts[0];
  if (version !== 'v1' && version !== 'v2') return null;

  // v1 używał innego kontekstu klucza (i mógł zależeć od hasła) — odtwarzamy go tylko do odczytu.
  const key = version === 'v1' ? deriveLegacyKeyV1() : deriveKeyV2();
  if (!key) return null;

  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(plain);
  } catch {
    return null;
  }
}

/**
 * Tworzy zaszyfrowany, czasowy stan OAuth (10 min; mieści też verifier PKCE).
 * @param {Record<string, unknown>} payload
 * @param {number} [ttlSec]
 * @returns {string}
 */
export function createOAuthState(payload, ttlSec = 600) {
  return encryptSecretJson({
    ...payload,
    nonce: crypto.randomBytes(10).toString('hex'),
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  });
}

/**
 * @param {unknown} raw
 * @param {string} [expectedPlatform]
 * @returns {any}
 */
export function verifyOAuthState(raw, expectedPlatform) {
  try {
    const data = decryptSecretJson(raw);
    if (!data || typeof data.exp !== 'number') return null;
    if (data.exp < Math.floor(Date.now() / 1000)) return null;
    if (expectedPlatform && data.platform !== expectedPlatform) return null;
    return data;
  } catch {
    return null;
  }
}

/** Generuje parę PKCE (RFC 7636, S256) — wymagane przez TikTok Login Kit v2. */
export function createPkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

/** Wersja klucza aktywnego dla nowych zapisów (diagnostyka w panelu). */
export function getActiveKeyVersion() {
  try {
    deriveKeyV2();
    return 'v2';
  } catch {
    return null;
  }
}
