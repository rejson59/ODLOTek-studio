// Publiczny „scraper” TikToka i Instagrama — bez OAuth, bez kluczy, bez logowania.
//
// Wywołanie: GET /api/social-public?action=refresh  (zalogowany admin)
//            GET /api/social-public                  (tylko odczyt, do panelu)
//
// Co robi: czyta publiczne strony profili (`@handle` z panelu / brandingu),
// wyciąga liczby obserwujących, polubień i filmów, zapisuje w
// `odlotek_social_accounts`. Jeśli serwis każe się zalogować, wynik jest pusty
// — wtedy zostaje ręczne dodanie filmu (`action=add-video`).

import { readJsonBody, sendJson, verifySessionAsync } from './_lib/auth.js';
import { isSupabaseConfigured, supabaseRest } from './_lib/supabase.js';
import { manualVideo, scrapeInstagramProfile, scrapeTikTokProfile } from './_lib/publicSocial.js';

const DEFAULT_HANDLES = {
  tiktok: 'rejson059',
  instagram: 'odlotek_yt',
};

/** Handle z panelu (baza) albo z brandingu studia, na końcu domyślny. */
async function resolveHandles() {
  const handles = { ...DEFAULT_HANDLES };
  try {
    const [accRes, wsRes] = await Promise.all([
      supabaseRest('odlotek_social_accounts?select=platform,handle'),
      supabaseRest('odlotek_workspace?id=eq.main&select=branding&limit=1').catch(() => null),
    ]);
    for (const row of Array.isArray(accRes.data) ? accRes.data : []) {
      if (row?.platform && row?.handle) handles[row.platform] = String(row.handle).replace(/^@+/, '');
    }
    const branding = Array.isArray(wsRes?.data) ? wsRes.data[0]?.branding : null;
    if (branding?.tiktokHandle) handles.tiktok = String(branding.tiktokHandle).replace(/^@+/, '');
    if (branding?.instagramHandle) handles.instagram = String(branding.instagramHandle).replace(/^@+/, '');
  } catch {
    /* brak bazy = zostają domyślne uchwyty */
  }
  return handles;
}

async function saveAccountStats(profile) {
  const nowIso = new Date().toISOString();
  await supabaseRest(`odlotek_social_accounts?platform=eq.${encodeURIComponent(profile.platform)}`, {
    method: 'PATCH',
    body: {
      handle: profile.handle,
      followers: profile.followers,
      video_count: profile.videoCount,
      last_sync_at: nowIso,
      last_sync_source: 'public',
      status: 'connected',
      last_error: null,
      updated_at: nowIso,
    },
  });
}

export default async function handler(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const action = url.searchParams.get('action') || '';

  if (req.method === 'GET') {
    if (!isSupabaseConfigured()) {
      return sendJson(res, 200, { configured: false, accounts: [] });
    }
    try {
      const { data } = await supabaseRest(
        'odlotek_social_accounts?select=platform,handle,followers,video_count,last_sync_at,last_sync_source,status'
      );
      const accounts = (Array.isArray(data) ? data : []).filter((a) =>
        ['tiktok', 'instagram'].includes(a.platform)
      );
      return sendJson(res, 200, { configured: true, accounts }, { 'Cache-Control': 'no-store' });
    } catch (err) {
      return sendJson(res, 200, { configured: false, accounts: [], error: err?.message || 'Błąd bazy.' });
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Metoda niedozwolona.' });
  }

  const session = await verifySessionAsync(req);
  if (!session) return sendJson(res, 401, { error: 'Brak dostępu.' });

  let body = {};
  try {
    body = await readJsonBody(req);
  } catch {
    body = {};
  }
  const effectiveAction = action || String(body?.action || '');

  // Ręczne dodanie filmu — działa ZAWSZE, także gdy scraper nie ma dostępu.
  if (effectiveAction === 'add-video') {
    const platform = String(body?.platform || '').toLowerCase();
    if (!['tiktok', 'instagram'].includes(platform)) {
      return sendJson(res, 400, { error: 'Wybierz TikTok albo Instagram.' });
    }
    const row = manualVideo({
      platform,
      url: body?.url,
      title: body?.title,
      thumbnailUrl: body?.thumbnailUrl,
      publishedAt: body?.publishedAt,
    });
    if (!row) return sendJson(res, 400, { error: 'Podaj poprawny link https:// do filmu.' });
    try {
      await supabaseRest('odlotek_social_videos?on_conflict=id', {
        method: 'POST',
        body: row,
        prefer: 'resolution=merge-duplicates,return=minimal',
      });
      return sendJson(res, 200, { ok: true, video: row });
    } catch (err) {
      return sendJson(res, 500, { error: err?.message || 'Nie udało się zapisać filmu.' });
    }
  }

  if (effectiveAction !== 'refresh' && effectiveAction !== '') {
    return sendJson(res, 400, { error: 'Nieznana akcja.' });
  }

  // Odświeżenie publiczne: TT i IG równolegle, każdy osobno może zawieść.
  const handles = await resolveHandles();
  const [tiktok, instagram] = await Promise.all([
    scrapeTikTokProfile(handles.tiktok).catch(() => null),
    scrapeInstagramProfile(handles.instagram).catch(() => null),
  ]);

  const results = { tiktok: tiktok ? 'ok' : 'blocked', instagram: instagram ? 'ok' : 'blocked' };
  await Promise.all([tiktok, instagram].filter(Boolean).map((p) => saveAccountStats(p).catch(() => {})));

  const { data } = await supabaseRest(
    'odlotek_social_accounts?select=platform,handle,followers,video_count,last_sync_at,last_sync_source,status'
  ).catch(() => ({ data: [] }));
  const accounts = (Array.isArray(data) ? data : []).filter((a) => ['tiktok', 'instagram'].includes(a.platform));
  return sendJson(res, 200, { ok: true, results, accounts }, { 'Cache-Control': 'no-store' });
}
