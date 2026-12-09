import crypto from 'node:crypto';
import { isSupabaseConfigured, supabaseRest } from './supabase.js';

const COOKIE_NAME = 'odlotek_studio_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const SETTINGS_KEY = 'studio_auth';
const AUTH_CACHE_TTL_MS = 15_000;

// Lightweight per-instance brute-force limiter (8 failed tries / 15 min per IP hash)
const failedAttempts = new Map();
const MAX_FAILS = 8;
const WINDOW_MS = 15 * 60 * 1000;

let authStateCache = null; // { value, expiresAt }

/**
 * Zwraca adres klienta odporny na podszywanie się.
 *
 * Na Vercelu `x-forwarded-for` jest doklejany przez proxy, ale klient może
 * dosłać własny nagłówek. Dlatego kolejność zaufania jest taka:
 *   1. `x-vercel-ip` (ustawiany wyłącznie przez infrastrukturę Vercel),
 *   2. `x-real-ip` (proxy hostingowe),
 *   3. **ostatni** wpis `x-forwarded-for` (dopisywany przez najbliższe proxy),
 *   4. adres gniazda.
 * Wcześniejsza wersja brała pierwszy wpis XFF — dowolny klient mógł go
 * spreparować i obejść limit prób logowania oraz limit wysyłki historii.
 */
export function getClientIp(req) {
  const vercelIp = req.headers?.['x-vercel-ip'];
  if (typeof vercelIp === 'string' && vercelIp.trim()) return vercelIp.trim();

  const xri = req.headers?.['x-real-ip'];
  if (typeof xri === 'string' && xri.trim()) return xri.trim();

  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const parts = xff.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }

  return req.socket?.remoteAddress || 'unknown';
}

export function hashIp(ip) {
  // Bez własnego sekretu fallback był stały i publiczny (kod jest w repo),
  // więc hash IP dało się odwrócić siłowo dla znanych pul adresów.
  const salt =
    process.env.STORY_IP_SALT ||
    process.env.STUDIO_SESSION_SECRET ||
    crypto.createHash('sha256').update(`odlotek-ip:${process.env.STUDIO_PASSWORD || ''}`).digest('hex');
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

export function isRateLimited(ipKey) {
  const now = Date.now();
  const rec = failedAttempts.get(ipKey);
  if (!rec) return false;
  if (now > rec.resetAt) {
    failedAttempts.delete(ipKey);
    return false;
  }
  return rec.count >= MAX_FAILS;
}

export function recordFailedAttempt(ipKey) {
  const now = Date.now();
  const rec = failedAttempts.get(ipKey);
  if (!rec || now > rec.resetAt) {
    failedAttempts.set(ipKey, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

export function clearFailedAttempts(ipKey) {
  failedAttempts.delete(ipKey);
}

export function clearAuthStateCache() {
  authStateCache = null;
}

export function isAuthConfigured() {
  return Boolean(process.env.STUDIO_PASSWORD && process.env.STUDIO_PASSWORD.length >= 6);
}

/**
 * Odcisk hasła ze zmiennej srodowiskowej sluzy wykryciu rotacji w Vercel
 * (jesli zmienisz STUDIO_PASSWORD, nadpisanie w bazie ma przestac dzialac).
 *
 * Dawniej byl to golу SHA-256 z hasla — można go było odwrócić słownikiem,
 * bo cała sól („odlotek-env-fp:”) jest publiczna w repo. Teraz jest to HMAC
 * z kluczem serwerowym, a odczytać trzeba go tak samo (patrz
 * `legacyEnvPasswordFingerprint`).
 */
function getEnvPasswordFingerprint() {
  const envPw = process.env.STUDIO_PASSWORD || '';
  if (!envPw) return '';
  const key = process.env.STUDIO_SESSION_SECRET || process.env.SOCIAL_TOKEN_SECRET || 'odlotek-env-fp';
  return crypto.createHmac('sha256', key).update(envPw).digest('hex');
}

/** Stary, niezasolony odcisk — tylko po to, by wykryć poprzednie zapisy i je zmigrować. */
function legacyEnvPasswordFingerprint() {
  const envPw = process.env.STUDIO_PASSWORD || '';
  if (!envPw) return '';
  return crypto.createHash('sha256').update(`odlotek-env-fp:${envPw}`).digest('hex');
}

/** Czy zapisany odcisk odpowiada aktualnemu hasłu (nowy lub stary format). */
export function fingerprintMatches(storedFp) {
  if (!storedFp) return false;
  const current = getEnvPasswordFingerprint();
  const legacy = legacyEnvPasswordFingerprint();
  return storedFp === current || (legacy !== '' && storedFp === legacy);
}

function getSigningSecret() {
  if (process.env.STUDIO_SESSION_SECRET && process.env.STUDIO_SESSION_SECRET.length >= 16) {
    return process.env.STUDIO_SESSION_SECRET;
  }
  // Derive deterministic secret from STUDIO_PASSWORD only if STUDIO_SESSION_SECRET is omitted
  return crypto
    .createHash('sha256')
    .update(`odlotek-session:${process.env.STUDIO_PASSWORD || ''}`)
    .digest('hex');
}

export function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length < 8 || plain.length > 128) {
    throw new Error('Hasło musi mieć od 8 do 128 znaków.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$v1$${salt}$${derived}`;
}

export function verifyScryptHash(candidate, stored) {
  if (typeof candidate !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt' || parts[1] !== 'v1') return false;
  const [, , salt, expectedHex] = parts;
  if (!salt || !expectedHex || expectedHex.length !== 128) return false;
  try {
    const derived = crypto.scryptSync(candidate, salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyEnvPassword(candidate) {
  if (typeof candidate !== 'string' || !isAuthConfigured()) return false;
  const expected = process.env.STUDIO_PASSWORD;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// Synchronous check against env var (prefer verifyPasswordAsync in request handlers)
export function verifyPassword(candidate) {
  return verifyEnvPassword(candidate);
}

/**
 * Loads owner password override & sessionVersion from Supabase (cached briefly).
 * Emergency recovery: if the owner later changes STUDIO_PASSWORD in Vercel Dashboard,
 * its SHA-256 fingerprint differs from the one saved at override time, so the new
 * Vercel STUDIO_PASSWORD takes over automatically and prevents lockouts.
 */
export async function getAuthState(forceRefresh = false) {
  /**
   * @type {{
   *   passwordHash: string | null,
   *   sessionVersion: number,
   *   source: 'env' | 'database',
   *   changedAt: string | null,
   *   canChangePassword: boolean,
   *   legacyFingerprint?: boolean,
   * }}
   */
  const defaultState = {
    passwordHash: null,
    sessionVersion: 1,
    source: 'env',
    changedAt: null,
    canChangePassword: isSupabaseConfigured(),
  };

  if (!isSupabaseConfigured()) {
    return defaultState;
  }

  const now = Date.now();
  if (!forceRefresh && authStateCache && now < authStateCache.expiresAt) {
    return authStateCache.value;
  }

  try {
    const { data } = await supabaseRest(
      `odlotek_admin_settings?key=eq.${encodeURIComponent(SETTINGS_KEY)}&select=value_json,updated_at&limit=1`
    );
    const row = Array.isArray(data) && data.length > 0 ? data[0] : null;
    const val = row?.value_json && typeof row.value_json === 'object' ? row.value_json : null;

    let next = { ...defaultState };
    if (val) {
      const storedFp = typeof val.envFingerprint === 'string' ? val.envFingerprint : '';
      const envWasRotated = Boolean(storedFp ? !fingerprintMatches(storedFp) : false);
      // Stary, niezasolony odcisk zostaje zastąpiony nowym przy najbliższym zapisie.
      const legacyFingerprint = Boolean(storedFp && storedFp !== getEnvPasswordFingerprint());
      const sv = Number(val.sessionVersion);
      const sessionVersion = Number.isFinite(sv) && sv >= 1 ? Math.floor(sv) : 1;

      if (!envWasRotated && typeof val.passwordHash === 'string' && val.passwordHash.startsWith('scrypt$v1$')) {
        next = {
          passwordHash: val.passwordHash,
          sessionVersion,
          source: 'database',
          changedAt: typeof val.changedAt === 'string' ? val.changedAt : row?.updated_at || null,
          canChangePassword: true,
          legacyFingerprint,
        };
      } else {
        next = {
          passwordHash: null,
          sessionVersion,
          source: 'env',
          changedAt: null,
          canChangePassword: true,
          legacyFingerprint,
        };
      }
    }

    authStateCache = { value: next, expiresAt: now + AUTH_CACHE_TTL_MS };
    return next;
  } catch (err) {
    // Missing table or transient error: reuse stale cache if available, otherwise fail closed on DB write
    if (authStateCache?.value) {
      return authStateCache.value;
    }
    if (err?.status === 404 || err?.status === 400) {
      return defaultState;
    }
    throw err;
  }
}

export async function isAuthConfiguredAsync() {
  if (isAuthConfigured()) return true;
  try {
    const state = await getAuthState();
    return Boolean(state.passwordHash);
  } catch {
    return false;
  }
}

export async function verifyPasswordAsync(candidate) {
  if (typeof candidate !== 'string' || !candidate) return false;
  const state = await getAuthState(true);
  if (state.passwordHash) {
    return verifyScryptHash(candidate, state.passwordHash);
  }
  return verifyEnvPassword(candidate);
}

export async function updateStudioPassword(newPassword) {
  if (!isSupabaseConfigured()) {
    throw new Error('Brak połączenia z bazą Supabase — zmień hasło przez zmienną STUDIO_PASSWORD w Vercel.');
  }
  const current = await getAuthState(true);
  const nextVersion = current.sessionVersion + 1;
  const changedAt = new Date().toISOString();
  const passwordHash = hashPassword(newPassword);

  const payload = {
    key: SETTINGS_KEY,
    value_json: {
      passwordHash,
      sessionVersion: nextVersion,
      envFingerprint: getEnvPasswordFingerprint(),
      changedAt,
    },
    updated_at: changedAt,
  };

  await supabaseRest('odlotek_admin_settings?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: payload,
  });

  const nextState = {
    passwordHash,
    sessionVersion: nextVersion,
    source: 'database',
    changedAt,
    canChangePassword: true,
  };
  authStateCache = { value: nextState, expiresAt: Date.now() + AUTH_CACHE_TTL_MS };
  return nextState;
}

function parseCookies(req) {
  const header = req.headers?.cookie;
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function createSessionToken(sessionVersion = 1) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const nonce = crypto.randomBytes(12).toString('hex');
  const v = Number.isFinite(sessionVersion) && sessionVersion >= 1 ? Math.floor(sessionVersion) : 1;
  const payload = Buffer.from(JSON.stringify({ role: 'owner', exp, nonce, v })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function parseVerifiedSessionPayload(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data?.role !== 'owner') return null;
    if (typeof data?.exp !== 'number' || data.exp < Math.floor(Date.now() / 1000)) return null;
    const tokenVersion = typeof data?.v === 'number' && Number.isFinite(data.v) ? data.v : 1;
    return { ...data, v: tokenVersion };
  } catch {
    return null;
  }
}

export function verifySession(req) {
  if (!isAuthConfigured()) return false;
  return parseVerifiedSessionPayload(req) !== null;
}

export async function verifySessionAsync(req, { forceRefresh = false } = {}) {
  const data = parseVerifiedSessionPayload(req);
  if (!data) return false;
  try {
    const state = await getAuthState(forceRefresh);
    if (!isAuthConfigured() && !state.passwordHash) return false;
    return data.v >= state.sessionVersion;
  } catch {
    // If Supabase has a brief outage when verifying an already-signed cookie, fall back only if env auth exists
    return false;
  }
}

export function setSessionCookie(req, res, token) {
  const isHttps = req.headers?.['x-forwarded-proto'] === 'https' || process.env.VERCEL === '1';
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SEC}`,
  ];
  if (isHttps) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req, res) {
  const isHttps = req.headers?.['x-forwarded-proto'] === 'https' || process.env.VERCEL === '1';
  const attrs = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export async function readJsonBody(req, maxBytes = 64 * 1024) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}');
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export function sendJson(res, status, data, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(data));
}
