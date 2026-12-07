import crypto from 'node:crypto';

function getEncryptionKey() {
  const base =
    process.env.SOCIAL_TOKEN_SECRET ||
    process.env.STUDIO_SESSION_SECRET ||
    process.env.STUDIO_PASSWORD ||
    '';
  if (!base || base.length < 6) {
    throw new Error('ENCRYPTION_SECRET_NOT_CONFIGURED');
  }
  return crypto.createHash('sha256').update(`odlotek-aes256:${base}`).digest();
}

/** Encrypts a JSON-serializable object with AES-256-GCM ("v1.<iv>.<tag>.<ciphertext>") */
export function encryptSecretJson(obj) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

/** Decrypts a token payload created by encryptSecretJson() */
export function decryptSecretJson(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  const key = getEncryptionKey();
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const ciphertext = Buffer.from(parts[3], 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(plain);
}

/** Creates an encrypted, time-limited OAuth state (10 min TTL; safely holds PKCE verifier!) */
export function createOAuthState(payload, ttlSec = 600) {
  return encryptSecretJson({
    ...payload,
    nonce: crypto.randomBytes(10).toString('hex'),
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  });
}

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

/** Generate RFC 7636 PKCE verifier + S256 challenge (required by TikTok Login Kit v2) */
export function createPkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}
