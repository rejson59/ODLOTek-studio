import { sendJson, verifySessionAsync } from '../_lib/auth.js';
import { getSupabaseConfig, isSupabaseConfigured } from '../_lib/supabase.js';

const BUCKET = 'odlotek-audio';
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{3,120}$/;
const MAX_UPLOAD_BYTES = 4.2 * 1024 * 1024; // Fits comfortably under Vercel 4.5 MB body cap

async function readRawBody(req, maxBytes) {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) throw new Error('PAYLOAD_TOO_LARGE');
    return req.body;
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  const noIndex = { 'X-Robots-Tag': 'noindex, nofollow, noarchive' };

  if (!(await verifySessionAsync(req))) {
    return sendJson(res, 401, { error: 'Brak autoryzacji.' }, noIndex);
  }
  if (!isSupabaseConfigured()) {
    return sendJson(res, 503, { error: 'Supabase nie jest skonfigurowane.' }, noIndex);
  }

  const { baseUrl, serviceKey } = getSupabaseConfig();
  const url = new URL(req.url || '/', 'http://localhost');

  // List all stored audio clip IDs in private bucket
  if (req.method === 'GET' && url.searchParams.get('list') === '1') {
    try {
      const r = await fetch(`${baseUrl}/storage/v1/object/list/${BUCKET}`, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prefix: '',
          limit: 1000,
          offset: 0,
          sortBy: { column: 'updated_at', order: 'desc' },
        }),
      });
      if (!r.ok) {
        const txt = await r.text();
        throw new Error(`Storage list HTTP ${r.status}: ${txt.slice(0, 180)}`);
      }
      const items = await r.json();
      const ids = Array.isArray(items)
        ? items.map((it) => it?.name).filter((n) => typeof n === 'string' && SAFE_ID_RE.test(n))
        : [];
      return sendJson(res, 200, { ids }, noIndex);
    } catch (err) {
      console.error('Audio list error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się pobrać listy nagrań.' }, noIndex);
    }
  }

  const id = String(url.searchParams.get('id') || '').trim();
  if (!SAFE_ID_RE.test(id)) {
    return sendJson(res, 400, { error: 'Nieprawidłowe ID nagrania audio.' }, noIndex);
  }

  const objectUrl = `${baseUrl}/storage/v1/object/${BUCKET}/${encodeURIComponent(id)}`;

  if (req.method === 'GET') {
    try {
      const r = await fetch(objectUrl, {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      });
      if (r.status === 404 || r.status === 400) {
        return sendJson(res, 404, { error: 'Nagranie nie istnieje w chmurze.' }, noIndex);
      }
      if (!r.ok) {
        throw new Error(`Storage get HTTP ${r.status}`);
      }
      const buf = Buffer.from(await r.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', r.headers.get('content-type') || 'audio/webm');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.end(buf);
      return;
    } catch (err) {
      console.error('Audio GET error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się pobrać nagrania.' }, noIndex);
    }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    let rawBuf;
    try {
      rawBuf = await readRawBody(req, MAX_UPLOAD_BYTES);
    } catch (err) {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'Plik audio przekracza 4.2 MB.' }, noIndex);
      }
      return sendJson(res, 400, { error: 'Błąd odczytu pliku audio.' }, noIndex);
    }

    if (!rawBuf || rawBuf.length === 0) {
      return sendJson(res, 400, { error: 'Pusty plik audio.' }, noIndex);
    }

    const rawMime = String(req.headers['content-type'] || 'audio/webm').split(';')[0].trim().toLowerCase();
    const contentType =
      rawMime.startsWith('audio/') || rawMime === 'video/webm' ? rawMime : 'audio/webm';

    try {
      const r = await fetch(objectUrl, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': contentType,
          'x-upsert': 'true',
        },
        body: rawBuf,
      });
      if (!r.ok) {
        const txt = await r.text();
        throw new Error(`Storage upload HTTP ${r.status}: ${txt.slice(0, 180)}`);
      }
      return sendJson(res, 200, { ok: true, id, bytes: rawBuf.length, contentType }, noIndex);
    } catch (err) {
      console.error('Audio PUT error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się wysłać nagrania do chmury.' }, noIndex);
    }
  }

  if (req.method === 'DELETE') {
    try {
      const r = await fetch(objectUrl, {
        method: 'DELETE',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      });
      if (!r.ok && r.status !== 404) {
        throw new Error(`Storage delete HTTP ${r.status}`);
      }
      return sendJson(res, 200, { ok: true, id }, noIndex);
    } catch (err) {
      console.error('Audio DELETE error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się usunąć nagrania z chmury.' }, noIndex);
    }
  }

  res.setHeader('Allow', 'GET, PUT, POST, DELETE');
  return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, noIndex);
}
