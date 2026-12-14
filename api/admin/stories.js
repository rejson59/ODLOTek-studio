import screenplayHandler from '../_lib/screenplay.js';
import { safeVideoUrl } from '../_lib/publicStories.js';
import { readJsonBody, sendJson, verifySessionAsync } from '../_lib/auth.js';
import { isSupabaseConfigured, supabaseRest } from '../_lib/supabase.js';

const ALLOWED_STATUSES = new Set(['new', 'planned', 'processing', 'recorded', 'rejected']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  if (new URL(req.url || '/', 'http://localhost').searchParams.get('action') === 'screenplay') return screenplayHandler(req, res);
  const noIndex = { 'X-Robots-Tag': 'noindex, nofollow' };

  if (!(await verifySessionAsync(req))) {
    return sendJson(res, 401, { error: 'Brak autoryzacji. Zaloguj się do studia.' }, noIndex);
  }

  if (!isSupabaseConfigured()) {
    return sendJson(res, 503, { error: 'Supabase nie jest skonfigurowane.' }, noIndex);
  }

  if (req.method === 'GET') {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const status = url.searchParams.get('status');
      const filter = status && ALLOWED_STATUSES.has(status) ? `&status=eq.${status}` : '';
      const { data } = await supabaseRest(
        `odlotek_stories?select=id,created_at,story_type,is_anonymous,author_name,category,title,content,status,admin_note,public_title,video_url,sort_order${filter}&order=sort_order.asc.nullslast,created_at.desc&limit=200`
      );
      const stories = Array.isArray(data) ? data : [];
      return sendJson(res, 200, { stories }, noIndex);
    } catch (err) {
      console.error('Admin stories list error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się pobrać historii.' }, noIndex);
    }
  }

  if (req.method === 'PATCH') {
    let body;
    try {
      body = await readJsonBody(req, 32 * 1024);
    } catch (err) {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'Historia jest za długa (maks. 6000 znaków).' }, noIndex);
      }
      return sendJson(res, 400, { error: 'Nieprawidłowe dane.' }, noIndex);
    }

    const id = String(body?.id || '');
    if (!UUID_RE.test(id)) {
      return sendJson(res, 400, { error: 'Nieprawidłowe ID historii.' }, noIndex);
    }

    const patch = {};
    if (body?.status !== undefined) {
      if (!ALLOWED_STATUSES.has(body.status)) {
        return sendJson(res, 400, { error: 'Nieprawidłowy status.' }, noIndex);
      }
      patch.status = body.status;
    }
    if (body?.videoUrl !== undefined) {
      const raw = String(body.videoUrl || '').trim();
      const safe = raw ? safeVideoUrl(raw) : null;
      if (raw && !safe) return sendJson(res, 400, { error: 'Podaj prawidłowy link HTTPS do YouTube, TikToka lub Instagrama.' }, noIndex);
      patch.video_url = safe;
    }
    if (body?.adminNote !== undefined) {
      patch.admin_note = String(body.adminNote || '').trim().slice(0, 500) || null;
    }
    // Ręczna kolejność na stronie głównej. `null` = oddaj automatowi.
    if (body?.sortOrder !== undefined) {
      if (body.sortOrder === null) {
        patch.sort_order = null;
      } else {
        const n = Number(body.sortOrder);
        if (!Number.isInteger(n) || n < -100000 || n > 100000) {
          return sendJson(res, 400, { error: 'Nieprawidłowa kolejność.' }, noIndex);
        }
        patch.sort_order = n;
      }
    }
    if (body?.title !== undefined) {
      const title = String(body.title || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      if (title.length < 3) {
        return sendJson(res, 400, { error: 'Tytuł musi mieć co najmniej 3 znaki.' }, noIndex);
      }
      patch.title = title;
    }
    if (body?.content !== undefined) {
      const content = String(body.content || '')
        .replace(/\r\n/g, '\n')
        .trim()
        .slice(0, 6000);
      if (content.length < 30) {
        return sendJson(res, 400, { error: 'Treść historii musi mieć co najmniej 30 znaków.' }, noIndex);
      }
      patch.content = content;
    }
    if (Object.keys(patch).length === 0) {
      return sendJson(res, 400, { error: 'Brak zmian do zapisania.' }, noIndex);
    }

    try {
      const { data } = await supabaseRest(
        `odlotek_stories?id=eq.${encodeURIComponent(id)}&select=id,status,admin_note,title,content,public_title,video_url,sort_order`,
        { method: 'PATCH', prefer: 'return=representation', body: patch }
      );
      const story = Array.isArray(data) ? data[0] : data;
      if (!story) return sendJson(res, 404, { error: 'Nie znaleziono historii.' }, noIndex);
      return sendJson(res, 200, { ok: true, story }, noIndex);
    } catch (err) {
      console.error('Admin story update error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się zaktualizować historii.' }, noIndex);
    }
  }

  if (req.method === 'DELETE') {
    const url = new URL(req.url || '/', 'http://localhost');
    let id = url.searchParams.get('id') || '';
    if (!id) {
      try {
        const body = await readJsonBody(req, 2048);
        id = String(body?.id || '');
      } catch {}
    }
    if (!UUID_RE.test(id)) {
      return sendJson(res, 400, { error: 'Nieprawidłowe ID historii.' }, noIndex);
    }
    try {
      await supabaseRest(`odlotek_stories?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
      return sendJson(res, 200, { ok: true }, noIndex);
    } catch (err) {
      console.error('Admin story delete error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się usunąć historii.' }, noIndex);
    }
  }

  res.setHeader('Allow', 'GET, PATCH, DELETE');
  return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, noIndex);
}
