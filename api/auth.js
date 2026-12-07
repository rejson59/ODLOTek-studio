import {
  clearFailedAttempts,
  clearSessionCookie,
  createSessionToken,
  getClientIp,
  hashIp,
  isAuthConfigured,
  isRateLimited,
  readJsonBody,
  recordFailedAttempt,
  sendJson,
  setSessionCookie,
  verifyPassword,
  verifySession,
} from './_lib/auth.js';

export default async function handler(req, res) {
  const noIndex = { 'X-Robots-Tag': 'noindex, nofollow' };

  if (req.method === 'GET') {
    return sendJson(
      res,
      200,
      {
        configured: isAuthConfigured(),
        authenticated: verifySession(req),
      },
      noIndex
    );
  }

  if (req.method === 'POST') {
    if (!isAuthConfigured()) {
      return sendJson(
        res,
        503,
        { error: 'Hasło studia (STUDIO_PASSWORD) nie jest jeszcze skonfigurowane na serwerze.' },
        noIndex
      );
    }

    const ipKey = hashIp(getClientIp(req));
    if (isRateLimited(ipKey)) {
      return sendJson(
        res,
        429,
        { error: 'Za dużo nieudanych prób logowania. Spróbuj ponownie za 15 minut.' },
        noIndex
      );
    }

    let body;
    try {
      body = await readJsonBody(req, 4096);
    } catch {
      return sendJson(res, 400, { error: 'Nieprawidłowe dane żądania.' }, noIndex);
    }

    const password = typeof body?.password === 'string' ? body.password : '';
    if (!verifyPassword(password)) {
      recordFailedAttempt(ipKey);
      // Tiny delay slows brute-force bots without hurting UX
      await new Promise((r) => setTimeout(r, 350));
      return sendJson(res, 401, { error: 'Nieprawidłowe hasło.' }, noIndex);
    }

    clearFailedAttempts(ipKey);
    const token = createSessionToken();
    setSessionCookie(req, res, token);
    return sendJson(res, 200, { authenticated: true }, noIndex);
  }

  if (req.method === 'DELETE') {
    clearSessionCookie(req, res);
    return sendJson(res, 200, { authenticated: false }, noIndex);
  }

  res.setHeader('Allow', 'GET, POST, DELETE');
  return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, noIndex);
}
