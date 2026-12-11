import crypto from 'node:crypto';
import { readJsonBody, sendJson, verifySessionAsync } from '../_lib/auth.js';
import { isSupabaseConfigured, parseTotalFromRange, supabaseRest } from '../_lib/supabase.js';
import {
  getOAuthCallbackUrl,
  getOAuthConfigSummary,
  PLATFORMS,
  recordDailySnapshot,
  sanitizeAccountForClient,
  syncPlatform,
} from '../_lib/socialSync.js';
import { refreshMedia } from '../_lib/mediaAutoRefresh.js';

function cleanInt(v, max = 1_000_000_000_000) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.round(n));
}

function cleanHandle(v, fallback) {
  const s = String(v ?? '').trim().replace(/^@+/, '').replace(/\s+/g, '');
  if (!s) return fallback;
  return `@${s.slice(0, 48)}`;
}

function cleanUrl(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) return null;
  return s.slice(0, 500);
}

const DEFAULT_HANDLES = {
  youtube: '@ODLOTek-yt',
  tiktok: '@rejson059',
  instagram: '@odlotek_yt',
};

async function buildPanelPayload(req) {
  const cutoff = new Date(Date.now() - 95 * 86_400_000).toISOString().slice(0, 10);

  const [accRes, snapRes, vidRes, wsRes, storiesRes] = await Promise.all([
    supabaseRest('odlotek_social_accounts?select=*'),
    supabaseRest(
      `odlotek_social_snapshots?snapshot_date=gte.${cutoff}&order=snapshot_date.asc&select=platform,snapshot_date,followers,total_views,total_likes,total_comments,video_count,source`
    ),
    supabaseRest(
      'odlotek_social_videos?order=views.desc,published_at.desc.nullslast&limit=120&select=id,platform,external_id,episode_key,title,url,thumbnail_url,published_at,views,likes,comments,shares,duration_sec,source,updated_at'
    ),
    supabaseRest('odlotek_workspace?id=eq.main&select=episodes,branding&limit=1').catch(() => null),
    supabaseRest('odlotek_stories?select=id&status=eq.new&limit=1', { prefer: 'count=exact' }).catch(() => null),
  ]);

  const rawAccounts = new Map();
  for (const row of Array.isArray(accRes.data) ? accRes.data : []) {
    rawAccounts.set(row.platform, row);
  }

  const wsRow = Array.isArray(wsRes?.data) && wsRes.data[0] ? wsRes.data[0] : null;
  const branding = wsRow?.branding || {};
  const episodes = Array.isArray(wsRow?.episodes) ? wsRow.episodes : [];

  const studioEpisodes = episodes.map((ep) => {
    const scenes = Array.isArray(ep.scenes) ? ep.scenes : [];
    const recorded = scenes.filter((s) => Boolean(s?.audioId)).length;
    return {
      id: ep.id,
      title: ep.title || 'Bez tytułu',
      aspectRatio: ep.aspectRatio || '16:9',
      sceneCount: scenes.length,
      recordedCount: recorded,
    };
  });

  const totalScenes = studioEpisodes.reduce((a, e) => a + e.sceneCount, 0);
  const recordedScenes = studioEpisodes.reduce((a, e) => a + e.recordedCount, 0);

  // API video rows can arrive before (or independently from) an account-level total.
  // Never hide real per-video views just because the account record is still empty/stale.
  const videoMetrics = new Map();
  for (const row of Array.isArray(vidRes.data) ? vidRes.data : []) {
    const current = videoMetrics.get(row.platform) || { views: 0, likes: 0, comments: 0, count: 0 };
    current.views += Number(row.views || 0);
    current.likes += Number(row.likes || 0);
    current.comments += Number(row.comments || 0);
    current.count += 1;
    videoMetrics.set(row.platform, current);
  }

  const accounts = PLATFORMS.map((p) => {
    const existing = rawAccounts.get(p);
    if (existing) return sanitizeAccountForClient(existing);
    const brKey = p === 'youtube' ? 'youtubeHandle' : p === 'tiktok' ? 'tiktokHandle' : 'instagramHandle';
    return {
      platform: p,
      status: 'disconnected',
      handle: cleanHandle(branding[brKey], DEFAULT_HANDLES[p]),
      displayName: 'ODLOTek',
      avatarUrl: null,
      externalId: null,
      hasOAuthToken: false,
      followers: 0,
      totalViews: 0,
      totalLikes: 0,
      totalComments: 0,
      videoCount: 0,
      lastSyncAt: null,
      lastSyncSource: null,
      lastError: null,
    };
  });

  for (const account of accounts) {
    const fromVideos = videoMetrics.get(account.platform);
    if (!fromVideos) continue;
    account.totalViews = Math.max(Number(account.totalViews || 0), fromVideos.views);
    account.totalLikes = Math.max(Number(account.totalLikes || 0), fromVideos.likes);
    account.totalComments = Math.max(Number(account.totalComments || 0), fromVideos.comments);
    account.videoCount = Math.max(Number(account.videoCount || 0), fromVideos.count);
  }

  const totals = accounts.reduce(
    (acc, item) => ({
      views: acc.views + item.totalViews,
      followers: acc.followers + item.followers,
      likes: acc.likes + item.totalLikes,
      comments: acc.comments + item.totalComments,
      videoCount: acc.videoCount + item.videoCount,
    }),
    { views: 0, followers: 0, likes: 0, comments: 0, videoCount: 0 }
  );

  // Compute real delta vs the most recent earlier snapshot date (per platform, carried forward)
  const snapshots = (Array.isArray(snapRes.data) ? snapRes.data : []).map((s) => ({
    platform: s.platform,
    date: String(s.snapshot_date).slice(0, 10),
    followers: Number(s.followers || 0),
    totalViews: Number(s.total_views || 0),
    totalLikes: Number(s.total_likes || 0),
    totalComments: Number(s.total_comments || 0),
    videoCount: Number(s.video_count || 0),
    source: s.source || 'manual',
  }));

  const uniqueDates = Array.from(new Set(snapshots.map((s) => s.date))).sort();
  let deltas = null;
  if (uniqueDates.length >= 2) {
    const prevDate = uniqueDates[uniqueDates.length - 2];
    const latestPrev = {};
    for (const s of snapshots) {
      if (s.date <= prevDate) latestPrev[s.platform] = s;
    }
    const prevViews = Object.values(latestPrev).reduce((a, s) => a + s.totalViews, 0);
    const prevFollowers = Object.values(latestPrev).reduce((a, s) => a + s.followers, 0);
    const prevLikes = Object.values(latestPrev).reduce((a, s) => a + s.totalLikes, 0);
    deltas = {
      vsDate: prevDate,
      views: totals.views - prevViews,
      followers: totals.followers - prevFollowers,
      likes: totals.likes - prevLikes,
    };
  }

  const videos = (Array.isArray(vidRes.data) ? vidRes.data : []).map((v) => ({
    id: v.id,
    platform: v.platform,
    externalId: v.external_id || null,
    episodeKey: v.episode_key || null,
    title: v.title,
    url: v.url || null,
    thumbnailUrl: v.thumbnail_url || null,
    publishedAt: v.published_at || null,
    views: Number(v.views || 0),
    likes: Number(v.likes || 0),
    comments: Number(v.comments || 0),
    shares: Number(v.shares || 0),
    durationSec: v.duration_sec !== null && v.duration_sec !== undefined ? Number(v.duration_sec) : null,
    source: v.source || 'manual',
    updatedAt: v.updated_at || null,
  }));

  const oauthSummary = await getOAuthConfigSummary();
  return {
    accounts,
    totals,
    deltas,
    snapshots,
    videos,
    branding,
    studioStats: {
      episodeCount: studioEpisodes.length,
      totalScenes,
      recordedScenes,
      newStoriesCount: storiesRes ? parseTotalFromRange(storiesRes.contentRange) : 0,
      episodes: studioEpisodes,
    },
    oauthReady: oauthSummary.readiness,
    oauthMasked: oauthSummary.masked,
    callbacks: {
      youtube: getOAuthCallbackUrl(req, 'youtube'),
      tiktok: getOAuthCallbackUrl(req, 'tiktok'),
      instagram: getOAuthCallbackUrl(req, 'instagram'),
    },
  };
}

export default async function handler(req, res) {
  if (!(await verifySessionAsync(req))) {
    return sendJson(res, 401, { error: 'Brak autoryzacji. Zaloguj się ponownie.' });
  }
  if (!isSupabaseConfigured()) {
    return sendJson(res, 503, { error: 'Supabase nie jest skonfigurowany.' });
  }

  if (req.method === 'GET') {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      // Automat: jeśli cokolwiek jest starsze niż ~45 min, dociągamy świeże
      // liczby ZANIM pokażemy panel. Cap 6 s — gdy źródło muli, oddajemy to,
      // co jest w bazie, zamiast trzymać użytkownika przed spinnerem.
      // `?auto=0` wyłącza (używane po ręcznym odświeżeniu w interfejsie).
      if (url.searchParams.get('auto') !== '0') {
        await Promise.race([
          refreshMedia({ force: false, handles: DEFAULT_HANDLES }).catch(() => null),
          new Promise((resolve) => setTimeout(resolve, 6000)),
        ]);
      }
      const payload = await buildPanelPayload(req);
      return sendJson(res, 200, payload);
    } catch (err) {
      console.error('Panel GET error:', err?.message);
      return sendJson(res, 500, { error: err?.message || 'Błąd odczytu panelu.' });
    }
  }

  if (req.method === 'POST') {
    let body = {};
    try {
      body = await readJsonBody(req, 128 * 1024);
    } catch (err) {
      return sendJson(res, 400, { error: 'Nieprawidłowy JSON w żądaniu.' });
    }

    const action = String(body.action || '');

    try {
      if (action === 'sync' || action === 'refresh_all') {
        const target = String(body.platform || 'all');
        const targets = target === 'all' ? PLATFORMS : PLATFORMS.includes(target) ? [target] : [];
        if (targets.length === 0) {
          return sendJson(res, 400, { error: 'Nieznana platforma.' });
        }
        // Jeden wspólny silnik: OAuth/API tam, gdzie jest klucz, a obok tego
        // publiczny licznik TT/IG — bez pytania użytkownika o cokolwiek.
        const refresh = await refreshMedia({ force: true, platforms: targets, handles: DEFAULT_HANDLES });
        const results = refresh.results.length > 0
          ? refresh.results
          : await Promise.all(targets.map((p) => syncPlatform(p, DEFAULT_HANDLES)));
        const payload = await buildPanelPayload(req);
        return sendJson(res, 200, { ...payload, syncResults: results, autoMode: refresh.mode });
      }

      if (action === 'manual_account') {
        const platform = String(body.platform || '');
        if (!PLATFORMS.includes(platform)) {
          return sendJson(res, 400, { error: 'Nieznana platforma.' });
        }
        const existing = await supabaseRest(
          `odlotek_social_accounts?platform=eq.${platform}&limit=1`
        );
        const cur = Array.isArray(existing.data) && existing.data[0] ? existing.data[0] : null;
        const stats = {
          followers: cleanInt(body.followers),
          total_views: cleanInt(body.totalViews),
          total_likes: cleanInt(body.totalLikes),
          total_comments: cleanInt(body.totalComments),
          video_count: cleanInt(body.videoCount, 100_000),
        };
        const nowIso = new Date().toISOString();
        await supabaseRest('odlotek_social_accounts?on_conflict=platform', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: [{
            platform,
            status: cur?.token_enc ? 'connected' : 'manual',
            handle: cleanHandle(body.handle, cur?.handle || DEFAULT_HANDLES[platform]),
            display_name: cur?.display_name || 'ODLOTek',
            avatar_url: cur?.avatar_url || null,
            external_id: cur?.external_id || null,
            token_enc: cur?.token_enc || null,
            ...stats,
            last_sync_at: nowIso,
            last_sync_source: 'manual',
            last_error: null,
            updated_at: nowIso,
          }],
        });
        await recordDailySnapshot(platform, stats, 'manual');
        const payload = await buildPanelPayload(req);
        return sendJson(res, 200, payload);
      }

      if (action === 'upsert_video') {
        const platform = String(body.platform || '');
        if (!PLATFORMS.includes(platform)) {
          return sendJson(res, 400, { error: 'Wybierz platformę (YouTube, TikTok lub Instagram).' });
        }
        const title = String(body.title ?? '').trim().slice(0, 200);
        if (title.length < 2) {
          return sendJson(res, 400, { error: 'Podaj tytuł filmu (min. 2 znaki).' });
        }
        const rawId = typeof body.id === 'string' && body.id.trim() ? body.id.trim().slice(0, 120) : '';
        const id = rawId || `manual:${crypto.randomUUID()}`;
        const publishedAt = body.publishedAt && !Number.isNaN(Date.parse(body.publishedAt))
          ? new Date(body.publishedAt).toISOString()
          : new Date().toISOString();
        const episodeKey =
          typeof body.episodeKey === 'string' && body.episodeKey.trim()
            ? body.episodeKey.trim().slice(0, 80)
            : null;

        await supabaseRest('odlotek_social_videos?on_conflict=id', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: [{
            id,
            platform,
            title,
            url: cleanUrl(body.url),
            episode_key: episodeKey,
            published_at: publishedAt,
            views: cleanInt(body.views),
            likes: cleanInt(body.likes),
            comments: cleanInt(body.comments),
            shares: cleanInt(body.shares),
            source: rawId && !rawId.startsWith('manual:') ? 'oauth' : 'manual',
            updated_at: new Date().toISOString(),
          }],
        });
        const payload = await buildPanelPayload(req);
        return sendJson(res, 200, payload);
      }

      if (action === 'link_video_episode') {
        const id = String(body.id || '').trim();
        if (!id) return sendJson(res, 400, { error: 'Brak ID filmu.' });
        const episodeKey =
          typeof body.episodeKey === 'string' && body.episodeKey.trim()
            ? body.episodeKey.trim().slice(0, 80)
            : null;
        await supabaseRest(`odlotek_social_videos?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          prefer: 'return=minimal',
          body: { episode_key: episodeKey, updated_at: new Date().toISOString() },
        });
        const payload = await buildPanelPayload(req);
        return sendJson(res, 200, payload);
      }

      if (action === 'delete_video') {
        const id = String(body.id || '').trim();
        if (!id) return sendJson(res, 400, { error: 'Brak ID filmu.' });
        await supabaseRest(`odlotek_social_videos?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          prefer: 'return=minimal',
        });
        const payload = await buildPanelPayload(req);
        return sendJson(res, 200, payload);
      }

      if (action === 'disconnect') {
        const platform = String(body.platform || '');
        if (!PLATFORMS.includes(platform)) {
          return sendJson(res, 400, { error: 'Nieznana platforma.' });
        }
        await supabaseRest(`odlotek_social_accounts?platform=eq.${platform}`, {
          method: 'PATCH',
          prefer: 'return=minimal',
          body: {
            status: 'disconnected',
            token_enc: null,
            last_error: null,
            updated_at: new Date().toISOString(),
          },
        });
        const payload = await buildPanelPayload(req);
        return sendJson(res, 200, payload);
      }

      return sendJson(res, 400, { error: `Nieznana akcja: ${action}` });
    } catch (err) {
      console.error('Panel POST error:', err?.message);
      return sendJson(res, 500, { error: err?.message || 'Błąd zapisu w panelu.' });
    }
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}
