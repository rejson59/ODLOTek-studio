/**
 * Presety studia w chmurze (#28).
 *
 * Jedna spłaszczona tabela `odlotek_presets` trzyma trzy rodzaje presetów
 * (ustawienie sceny, brzmienie głosu, seria). Front wysyła całość jako JSON,
 * serwer tylko waliduje rozmiar i kształt — żeby nikt nie wpisał 20 MB śmieci.
 *
 * Dostęp wyłącznie po zalogowaniu do studia (`verifySessionAsync`) i tylko
 * przez service_role, więc RLS na tabeli nie musi nikogo wpuszczać.
 */
import { readJsonBody, sendJson, verifySessionAsync } from './_lib/auth.js';
import { isSupabaseConfigured, supabaseRest } from './_lib/supabase.js';

const PRESETS_ID = 'main';
const MAX_BYTES = 256 * 1024;
const noIndex = { 'X-Robots-Tag': 'noindex, nofollow' };

/** Dozwolone sekcje — nie przyjmujemy dowolnych kluczy z sieci. */
const SECTIONS = ['staging', 'voice', 'series'];

function sanitizeSection(value, maxItems) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string')
    .slice(0, maxItems);
}

export default async function handler(req, res) {
  if (!(await verifySessionAsync(req))) {
    return sendJson(res, 401, { error: 'Brak autoryzacji. Zaloguj się do studia.' }, noIndex);
  }

  if (!isSupabaseConfigured()) {
    return sendJson(res, 503, { error: 'Supabase nie jest skonfigurowane.' }, noIndex);
  }

  if (req.method === 'GET') {
    try {
      const { data } = await supabaseRest(
        `odlotek_presets?id=eq.${PRESETS_ID}&select=id,payload,updated_at&limit=1`
      );
      const row = Array.isArray(data) ? data[0] : null;
      return sendJson(
        res,
        200,
        {
          configured: true,
          updatedAt: row?.updated_at ?? null,
          presets: row?.payload ?? {},
        },
        noIndex
      );
    } catch (err) {
      return sendJson(res, 500, { error: 'Nie udało się odczytać presetów z chmury.' }, noIndex);
    }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req, MAX_BYTES);
    } catch (err) {
      const tooBig = err && (err.message === 'PAYLOAD_TOO_LARGE' || err.code === 'BODY_TOO_LARGE');
      return sendJson(
        res,
        tooBig ? 413 : 400,
        { error: tooBig ? 'Presety są za duże (limit 256 KB).' : 'Nieprawidłowe dane.' },
        noIndex
      );
    }

    const incoming = body && typeof body === 'object' ? body.presets ?? body : {};
    /** @type {Record<string, unknown[]>} */
    const payload = {};
    for (const section of SECTIONS) {
      const cleaned = sanitizeSection(incoming?.[section], section === 'series' ? 12 : 24);
      if (cleaned.length > 0) payload[section] = cleaned;
    }
    const total = (payload.staging?.length ?? 0) + (payload.voice?.length ?? 0) + (payload.series?.length ?? 0);
    if (total === 0) {
      return sendJson(res, 400, { error: 'Brak poprawnych presetów do zapisania.' }, noIndex);
    }

    try {
      await supabaseRest(`odlotek_presets?on_conflict=id`, {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: [
          {
            id: PRESETS_ID,
            payload,
            updated_at: new Date().toISOString(),
            updated_by: 'studio',
          },
        ],
      });
      return sendJson(
        res,
        200,
        {
          ok: true,
          counts: {
            staging: payload.staging?.length ?? 0,
            voice: payload.voice?.length ?? 0,
            series: payload.series?.length ?? 0,
          },
        },
        noIndex
      );
    } catch (err) {
      return sendJson(res, 500, { error: 'Nie udało się zapisać presetów w chmurze.' }, noIndex);
    }
  }

  res.setHeader('Allow', 'GET, PUT, POST');
  return sendJson(res, 405, { error: 'Metoda nieobsługiwana.' }, noIndex);
}
