// Automatyczne odświeżanie mediów (YouTube / TikTok / Instagram).
//
// Cel: panel ma pokazywać świeże liczby BEZ klikania. Ten moduł sam decyduje,
// które platformy odświeżyć — tylko te, które nie mają świeżych danych.
// Nie wywala się, gdy jedna platforma zawiedzie: każda jest osobnym try/catch.

import { PLATFORMS, syncPlatform } from './socialSync.js';
import { isSupabaseConfigured, supabaseRest } from './supabase.js';
import { scrapeInstagramProfile, scrapeTikTokProfile } from './publicSocial.js';

/** Po ilu minutach dane uznajemy za nieświeże. */
const FRESH_MS = 45 * 60 * 1000;

export function isStale(lastSyncAt, now = Date.now()) {
  if (!lastSyncAt) return true;
  const t = Date.parse(lastSyncAt);
  if (!Number.isFinite(t)) return true;
  return now - t > FRESH_MS;
}

/**
 * Uzupełnia publiczne liczby TT/IG (obserwujący, filmów) bez logowania.
 * Ciche — brak dostępu po prostu pomija platformę.
 */
async function refreshPublicStats(platforms) {
  const handles = { tiktok: 'rejson059', instagram: 'odlotek_yt' };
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
    /* zostają domyślne uchwyty */
  }

  const jobs = [];
  if (platforms.includes('tiktok')) {
    jobs.push(
      scrapeTikTokProfile(handles.tiktok)
        .then((p) => (p ? savePublicStats(p) : null))
        .catch(() => null)
    );
  }
  if (platforms.includes('instagram')) {
    jobs.push(
      scrapeInstagramProfile(handles.instagram)
        .then((p) => (p ? savePublicStats(p) : null))
        .catch(() => null)
    );
  }
  await Promise.all(jobs);
}

async function savePublicStats(profile) {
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
  }).catch(() => {});
}

/**
 * Główna funkcja: odświeża to, co nieświeże.
 * @param {{ force?: boolean, platforms?: string[], handles?: Record<string,string> }} opts
 * @returns {Promise<{ ran: string[], skipped: string[], results: any[], mode: string }>}
 */
export async function refreshMedia({ force = false, platforms = PLATFORMS, handles = {} } = {}) {
  if (!isSupabaseConfigured()) {
    return { ran: [], skipped: platforms, results: [], mode: 'not-configured' };
  }

  let rows = [];
  try {
    const { data } = await supabaseRest('odlotek_social_accounts?select=platform,last_sync_at,status');
    rows = Array.isArray(data) ? data : [];
  } catch {
    rows = [];
  }
  const byPlatform = new Map(rows.map((r) => [r.platform, r]));

  const due = platforms.filter((p) => {
    if (force) return true;
    const row = byPlatform.get(p);
    // YouTube z kluczem API/OAuth warto ruszać zawsze, gdy dane są stare;
    // TT/IG bez tokena i tak czyta publiczny scraper, więc też tylko gdy stare.
    return isStale(row?.last_sync_at);
  });
  if (due.length === 0) {
    return { ran: [], skipped: platforms, results: [], mode: 'fresh' };
  }

  const results = await Promise.all(
    due.map(async (platform) => {
      const account = byPlatform.get(platform);
      // TT/IG bez OAuth: najpierw licznik publiczny (tanie, bez kluczy).
      if ((platform === 'tiktok' || platform === 'instagram') && account?.status !== 'connected') {
        try {
          await refreshPublicStats([platform]);
        } catch {
          /* poniżej i tak próbujemy OAuth, może jest token */
        }
      }
      try {
        return await syncPlatform(platform, handles);
      } catch (err) {
        return { ok: false, platform, error: err?.message || 'Błąd synchronizacji.' };
      }
    })
  );

  // TT/IG: nawet gdy OAuth nie istnieje, publiczny licznik ma wartość.
  const publicTargets = due.filter((p) => p === 'tiktok' || p === 'instagram');
  if (publicTargets.length > 0) {
    await refreshPublicStats(publicTargets).catch(() => {});
  }

  return { ran: due, skipped: platforms.filter((p) => !due.includes(p)), results, mode: 'refreshed' };
}
