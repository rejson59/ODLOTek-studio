export function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function supabaseRest(pathWithQuery, { method = 'GET', body, prefer } = {}) {
  const baseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !serviceKey) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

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
    const err = new Error(msg);
    err.status = res.status;
    throw err;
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

