import {
  clearFailedAttempts,
  clearSessionCookie,
  createSessionToken,
  getAuthState,
  getClientIp,
  hashIp,
  isAuthConfiguredAsync,
  isRateLimited,
  readJsonBody,
  recordFailedAttempt,
  sendJson,
  setSessionCookie,
  updateStudioPassword,
  verifyPasswordAsync,
  verifySessionAsync,
} from './_lib/auth.js';

export default async function handler(req, res) {
  const noIndex = { 'X-Robots-Tag': 'noindex, nofollow' };

  if (req.method === 'GET') {
    const configured = await isAuthConfiguredAsync();
    const authenticated = configured ? await verifySessionAsync(req) : false;
    if (!authenticated) {
      return sendJson(res, 200, { configured, authenticated: false }, noIndex);
    }
    let meta = {};
    try {
      const state = await getAuthState();
      meta = {
        passwordSource: state.source,
        passwordChangedAt: state.changedAt,
        canChangePassword: state.canChangePassword,
      };
    } catch {}
    return sendJson(res, 200, { configured, authenticated: true, ...meta }, noIndex);
  }

  if (req.method === 'POST') {
    const configured = await isAuthConfiguredAsync();
    if (!configured) {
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
    let valid = false;
    try {
      valid = await verifyPasswordAsync(password);
    } catch {
      return sendJson(res, 503, { error: 'Chwilowy problem z weryfikacją hasła. Spróbuj za moment.' }, noIndex);
    }

    if (!valid) {
      recordFailedAttempt(ipKey);
      // Tiny delay slows brute-force bots without hurting UX
      await new Promise((r) => setTimeout(r, 350));
      return sendJson(res, 401, { error: 'Nieprawidłowe hasło.' }, noIndex);
    }

    clearFailedAttempts(ipKey);
    const state = await getAuthState();
    const token = createSessionToken(state.sessionVersion);
    setSessionCookie(req, res, token);
    return sendJson(res, 200, { authenticated: true }, noIndex);
  }

  if (req.method === 'PATCH') {
    const authenticated = await verifySessionAsync(req, { forceRefresh: true });
    if (!authenticated) {
      return sendJson(res, 401, { error: 'Brak autoryzacji. Zaloguj się ponownie.' }, noIndex);
    }

    const ipKey = hashIp(getClientIp(req));
    if (isRateLimited(ipKey)) {
      return sendJson(
        res,
        429,
        { error: 'Za dużo nieudanych prób. Spróbuj ponownie za 15 minut.' },
        noIndex
      );
    }

    let body;
    try {
      body = await readJsonBody(req, 4096);
    } catch {
      return sendJson(res, 400, { error: 'Nieprawidłowe dane żądania.' }, noIndex);
    }

    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword) {
      return sendJson(res, 400, { error: 'Wpisz obecne hasło.' }, noIndex);
    }
    if (newPassword.length < 8) {
      return sendJson(res, 400, { error: 'Nowe hasło musi mieć minimum 8 znaków.' }, noIndex);
    }
    if (newPassword.length > 128) {
      return sendJson(res, 400, { error: 'Nowe hasło może mieć maksymalnie 128 znaków.' }, noIndex);
    }
    if (newPassword === currentPassword) {
      return sendJson(res, 400, { error: 'Nowe hasło musi różnić się od obecnego.' }, noIndex);
    }

    let currentValid = false;
    try {
      currentValid = await verifyPasswordAsync(currentPassword);
    } catch {
      return sendJson(res, 503, { error: 'Nie udało się zweryfikować obecnego hasła.' }, noIndex);
    }

    if (!currentValid) {
      recordFailedAttempt(ipKey);
      await new Promise((r) => setTimeout(r, 350));
      return sendJson(res, 401, { error: 'Obecne hasło jest nieprawidłowe.' }, noIndex);
    }

    clearFailedAttempts(ipKey);
    try {
      const nextState = await updateStudioPassword(newPassword);
      const token = createSessionToken(nextState.sessionVersion);
      setSessionCookie(req, res, token);
      return sendJson(
        res,
        200,
        {
          ok: true,
          passwordSource: nextState.source,
          passwordChangedAt: nextState.changedAt,
        },
        noIndex
      );
    } catch (err) {
      return sendJson(
        res,
        500,
        { error: err?.message || 'Nie udało się zapisać nowego hasła.' },
        noIndex
      );
    }
  }

  if (req.method === 'DELETE') {
    clearSessionCookie(req, res);
    return sendJson(res, 200, { authenticated: false }, noIndex);
  }

  res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
  return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, noIndex);
}
