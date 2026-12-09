import { readJsonBody, sendJson, verifySessionAsync } from '../_lib/auth.js';

const noIndex = { 'X-Robots-Tag': 'noindex, nofollow' };

/**
 * Ręczna publikacja strony na produkcję.
 *
 * Auto-deploy z GitHuba jest w tym projekcie WYŁĄCZONY
 * (`createDeployments: disabled`), więc push do repo nie odświeża
 * `odlotek.vercel.app`. Ten endpoint wywołuje **Deploy Hook** Vercela,
 * dzięki czemu właściciel może wypchnąć aktualną wersję jednym kliknięciem
 * z panelu chmury w studiu.
 *
 * Konfiguracja (Vercel → Settings → Git → Deploy Hooks):
 *   1. Utwórz hook dla brancha produkcyjnego.
 *   2. Skopiuj URL i ustaw jako `VERCEL_DEPLOY_HOOK` w zmiennych środowiskowych.
 *
 * Bez tej zmiennej endpoint zwraca 501 z jasnym komunikatem — przycisk
 * w UI pokaże wtedy, że publikacja nie jest skonfigurowana.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, noIndex);
  }

  // verifySessionAsync zwraca boolean; res jest opcjonalne (tak jak w workspace.js).
  const authenticated = await verifySessionAsync(req);
  if (!authenticated) {
    return sendJson(res, 401, { error: 'Brak autoryzacji.' }, noIndex);
  }

  // Ciało jest opcjonalne (może nieść etykietę publikacji), ale nie ufamy mu.
  try {
    await readJsonBody(req, 4 * 1024);
  } catch {
    /* puste lub niepoprawne ciało nie blokuje publikacji */
  }

  const hookUrl = process.env.VERCEL_DEPLOY_HOOK;
  if (!hookUrl) {
    return sendJson(
      res,
      501,
      {
        error:
          'Publikacja nie jest skonfigurowana. Dodaj zmienną VERCEL_DEPLOY_HOOK (Deploy Hook z Vercela) i wdróż ponownie.',
        configured: false,
      },
      noIndex
    );
  }

  // Zawsze HTTPS — hook zawiera sekret, nie może polecieć po HTTP.
  let parsed;
  try {
    parsed = new URL(hookUrl);
  } catch {
    return sendJson(res, 500, { error: 'VERCEL_DEPLOY_HOOK ma nieprawidłowy format.' }, noIndex);
  }
  if (parsed.protocol !== 'https:') {
    return sendJson(res, 500, { error: 'VERCEL_DEPLOY_HOOK musi używać HTTPS.' }, noIndex);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const upstream = await fetch(parsed.toString(), { method: 'POST', signal: controller.signal });
    clearTimeout(timer);

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      console.error('Deploy hook error:', upstream.status, detail.slice(0, 200));
      return sendJson(
        res,
        502,
        { error: `Vercel odrzucił publikację (HTTP ${upstream.status}).` },
        noIndex
      );
    }

    /** @type {any} */
    let job = null;
    try {
      job = /** @type {any} */ (await upstream.json());
    } catch {
      job = null;
    }

    return sendJson(
      res,
      200,
      {
        ok: true,
        // Vercel zwraca m.in. `job.id` i `job.url` (podgląd statusu).
        jobId: job?.job?.id || job?.id || null,
        inspectUrl: job?.job?.url || job?.url || null,
        message: 'Publikowanie uruchomione.',
      },
      noIndex
    );
  } catch (err) {
    const aborted = err?.name === 'AbortError';
    console.error('Deploy hook exception:', err?.message);
    return sendJson(
      res,
      504,
      { error: aborted ? 'Vercel nie odpowiedział na czas.' : 'Nie udało się połączyć z Verclem.' },
      noIndex
    );
  }
}
