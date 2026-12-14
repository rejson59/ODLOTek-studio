import { readJsonBody, sendJson, verifySessionAsync } from './auth.js';
import { isSupabaseConfigured, supabaseRest } from './supabase.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
};

import { cleanScreenplay } from './screenplayPayload.js';
export { cleanScreenplay } from './screenplayPayload.js';

/** Zależności można podstawić w testach bez połączenia z produkcyjną bazą. */
export function createScreenplayHandler({
  verify = verifySessionAsync,
  configured = isSupabaseConfigured,
  rest = supabaseRest,
  readBody = readJsonBody,
} = {}) {
  return async function handler(req, res) {
    if (!(await verify(req)))
      return sendJson(res, 401, { error: 'Zaloguj się do studia.' }, headers);
    if (!configured())
      return sendJson(res, 503, { error: 'Brak połączenia z bazą.' }, headers);
    if (req.method === 'GET') {
      const id =
        new URL(req.url || '/', 'http://localhost').searchParams.get('id') ||
        '';
      if (id && !UUID.test(id))
        return sendJson(res, 400, { error: 'Nieprawidłowe ID.' }, headers);
      try {
        const { data } = await rest(
          id
            ? `odlotek_story_screenplays?story_id=eq.${id}&select=revision,payload,updated_at`
            : 'odlotek_story_screenplays?select=story_id,updated_at&order=updated_at.desc&limit=200',
        );
        return sendJson(
          res,
          200,
          id
            ? { draft: data?.[0] || null }
            : { drafts: Array.isArray(data) ? data : [] },
          headers,
        );
      } catch {
        return sendJson(
          res,
          500,
          { error: 'Nie udało się pobrać scenariuszy.' },
          headers,
        );
      }
    }
    if (req.method === 'PUT') {
      let body;
      try {
        body = await readBody(req, 256 * 1024);
      } catch (error) {
        return sendJson(
          res,
          error?.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400,
          { error: 'Nieprawidłowy lub zbyt duży scenariusz.' },
          headers,
        );
      }
      const { id, revision, payload } = body || {};
      const clean = cleanScreenplay(payload);
      if (
        typeof id !== 'string' ||
        !UUID.test(id) ||
        !Number.isSafeInteger(revision) ||
        revision < 0 ||
        revision >= 2147483647 ||
        !clean
      ) {
        return sendJson(
          res,
          400,
          {
            error:
              'Sprawdź pola scenariusza (maksymalnie 100 scen, unikalne ID).',
          },
          headers,
        );
      }
      const conflict = () =>
        sendJson(
          res,
          409,
          {
            error:
              'Scenariusz zmienił się w innym miejscu. Twoja kopia pozostaje na urządzeniu — pobierz ją przed wczytaniem wersji z chmury.',
          },
          headers,
        );
      try {
        const result =
          revision === 0
            ? await rest(
                'odlotek_story_screenplays?select=revision,payload,updated_at',
                {
                  method: 'POST',
                  prefer: 'return=representation',
                  body: { story_id: id, revision: 1, payload: clean },
                },
              )
            : await rest(
                `odlotek_story_screenplays?story_id=eq.${id}&revision=eq.${revision}&select=revision,payload,updated_at`,
                {
                  method: 'PATCH',
                  prefer: 'return=representation',
                  body: {
                    revision: revision + 1,
                    payload: clean,
                    updated_at: new Date().toISOString(),
                  },
                },
              );
        if (!result.data?.[0]) return conflict();
        return sendJson(res, 200, { draft: result.data[0] }, headers);
      } catch (error) {
        if (error?.code === '23503')
          return sendJson(
            res,
            404,
            { error: 'Historia już nie istnieje.' },
            headers,
          );
        if (error?.status === 409) return conflict();
        return sendJson(
          res,
          500,
          {
            error:
              'Nie udało się zapisać scenariusza. Twoja kopia pozostaje na urządzeniu.',
          },
          headers,
        );
      }
    }
    res.setHeader('Allow', 'GET, PUT');
    return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, headers);
  };
}

export default createScreenplayHandler();
