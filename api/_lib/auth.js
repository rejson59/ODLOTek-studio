import crypto from 'node:crypto';

const COOKIE_NAME = 'odlotek_studio_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

// Lightweight per-instance brute-force limiter (8 failed tries / 15 min per IP hash)
const failedAttempts = new Map();
const MAX_FAILS = 8;
const WINDOW_MS = 15 * 60 * 1000;

export function getClientIp(req) {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const xri = req.headers?.['x-real-ip'];
  if (typeof xri === 'string' && xri.trim()) return xri.trim();
  return req.socket?.remoteAddress || 'unknown';
}

export function hashIp(ip) {
  const salt = process.env.STUDIO_SESSION_SECRET || 'odlotek-rate-salt';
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

export function isAuthConfigured() {
  return Boolean(process.env.STUDIO_PASSWORD && process.env.STUDIO_PASSWORD.length >= 6);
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

export function verifyPassword(candidate) {
  if (typeof candidate !== 'string' || !isAuthConfigured()) return false;
  const expected = process.env.STUDIO_PASSWORD;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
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

export function createSessionToken() {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(JSON.stringify({ role: 'owner', exp, nonce })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySession(req) {
  if (!isAuthConfigured()) return false;
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data?.role !== 'owner') return false;
    if (typeof data?.exp !== 'number' || data.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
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
