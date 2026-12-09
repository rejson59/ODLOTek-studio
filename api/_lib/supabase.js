/**
 * Klient Supabase REST używany wyłącznie po stronie serwera (service_role).
 * Plik jest w JS + `checkJs`, żeby literówki w nazwach pól nie przechodziły builda.
 */

/**
 * @typedef {Object} SupabaseRequestOptions
 * @property {string} [method] Metoda HTTP (domyślnie GET).
 * @property {unknown} [body] Treść żądania (zostanie zserializowana do JSON).
 * @property {string} [prefer] Nagłówek `Prefer` (np. `count=exact`).
 */

/**
 * @param {string} message
 * @param {number} status
 * @returns {Error & { status?: number }}
 */
export function httpError(message, status) {
  const err = /** @type {Error & { status?: number }} */ (new Error(message));
  err.status = status;
  return err;
}

export function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * @param {string} pathWithQuery
 * @param {SupabaseRequestOptions} [opts]
 * @returns {Promise<{ data: any, contentRange: string }>}
 */
export async function supabaseRest(pathWithQuery, { method = 'GET', body, prefer } = {}) {
  const baseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

  /** @type {Record<string, string>} */
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${baseUrl}/rest/v1/${pathWithQuery}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  /** @type {any} */
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
  }

  if (!res.ok) {
    const msg = json?.message || json?.error || `Supabase HTTP ${res.status}`;
    throw httpError(msg, res.status);
  }

  return { data: json, contentRange: res.headers.get('content-range') || '' };
}

export function parseTotalFromRange(contentRange) {
  const m = /\/(\d+)$/.exec(contentRange || '');
  return m ? Number(m[1]) : 0;
}

export function getSupabaseConfig() {
  const baseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey) throw new Error('SUPABASE_NOT_CONFIGURED');
  return { baseUrl, serviceKey };
}
