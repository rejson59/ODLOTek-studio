import { decryptSecretJson, encryptSecretJson } from './crypto.js';
import { httpError, supabaseRest } from './supabase.js';

export const PLATFORMS = ['youtube', 'tiktok', 'instagram'];

export function getPublicOrigin(req) {
  if (process.env.PUBLIC_SITE_URL) {
    return process.env.PUBLIC_SITE_URL.replace(/\/+$/, '');
  }
  const proto = req.headers?.['x-forwarded-proto'] || 'https';
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || 'odlotek.vercel.app';
  return `${proto}://${host}`.replace(/\/+$/, '');
}

export function getOAuthCallbackUrl(req, platform) {
  const origin = getPublicOrigin(req);
  // TikTok Developer Portal rejects query parameters in Web Redirect URIs.
  // Vercel internally rewrites this clean public path to the shared OAuth callback handler.
  if (platform === 'tiktok') return `${origin}/api/tiktok/callback`;
  return `${origin}/api/admin/social-oauth?action=callback&platform=${platform}`;
}

const OAUTH_APPS_SETTINGS_KEY = 'social_oauth_apps';
let oauthAppsCache = null;

function maskHint(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}•••${s.slice(-2)}`;
  return `${s.slice(0, 6)}…${s.slice(-4)}`;
}

export function clearOAuthAppsCache() {
  oauthAppsCache = null;
}

/** Loads decrypted OAuth app keys stored in Supabase `odlotek_admin_settings` (never leaves server). */
async function loadStoredOAuthApps(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && oauthAppsCache && now < oauthAppsCache.expiresAt) {
    return oauthAppsCache.value;
  }
  const empty = {
    youtubeClientId: '',
    youtubeClientSecret: '',
    youtubeApiKey: '',
    tiktokClientKey: '',
    tiktokClientSecret: '',
    metaAppId: '',
    metaAppSecret: '',
  };
  try {
    const { data } = await supabaseRest(
      `odlotek_admin_settings?key=eq.${encodeURIComponent(OAUTH_APPS_SETTINGS_KEY)}&select=value_json&limit=1`
    );
    const enc = data?.[0]?.value_json?.enc;
    const dec = enc ? decryptSecretJson(enc) : null;
    const value = dec && typeof dec === 'object' ? { ...empty, ...dec } : empty;
    oauthAppsCache = { value, expiresAt: now + 30_000 };
    return value;
  } catch {
    return empty;
  }
}

/** Returns merged OAuth app credentials: panel-saved (encrypted in Supabase) take priority over process.env. */
export async function getOAuthAppConfig(forceRefresh = false) {
  const saved = await loadStoredOAuthApps(forceRefresh);
  return {
    youtubeClientId: (saved.youtubeClientId || process.env.YOUTUBE_CLIENT_ID || '').trim(),
    youtubeClientSecret: (saved.youtubeClientSecret || process.env.YOUTUBE_CLIENT_SECRET || '').trim(),
    youtubeApiKey: (saved.youtubeApiKey || process.env.YOUTUBE_API_KEY || '').trim(),
    tiktokClientKey: (saved.tiktokClientKey || process.env.TIKTOK_CLIENT_KEY || '').trim(),
    tiktokClientSecret: (saved.tiktokClientSecret || process.env.TIKTOK_CLIENT_SECRET || '').trim(),
    metaAppId: (saved.metaAppId || process.env.META_APP_ID || '').trim(),
    metaAppSecret: (saved.metaAppSecret || process.env.META_APP_SECRET || '').trim(),
    _saved: saved,
  };
}

/** Safe, masked summary for /panel UI (NEVER exposes raw secrets!). */
export async function getOAuthConfigSummary(forceRefresh = false) {
  const cfg = await getOAuthAppConfig(forceRefresh);
  const s = cfg._saved;
  const src = (savedVal, envVal) => (savedVal ? 'panel' : envVal ? 'env' : 'none');
  return {
    readiness: {
      youtube: Boolean(cfg.youtubeClientId && cfg.youtubeClientSecret),
      youtubeApiKey: Boolean(cfg.youtubeApiKey),
      tiktok: Boolean(cfg.tiktokClientKey && cfg.tiktokClientSecret),
      instagram: Boolean(cfg.metaAppId && cfg.metaAppSecret),
    },
    masked: {
      youtube: {
        hasClientId: Boolean(cfg.youtubeClientId),
        hasClientSecret: Boolean(cfg.youtubeClientSecret),
        hasApiKey: Boolean(cfg.youtubeApiKey),
        clientIdHint: maskHint(cfg.youtubeClientId),
        apiKeyHint: maskHint(cfg.youtubeApiKey),
        source: src(s.youtubeClientId && s.youtubeClientSecret, process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
        apiKeySource: src(s.youtubeApiKey, process.env.YOUTUBE_API_KEY),
      },
      tiktok: {
        hasClientId: Boolean(cfg.tiktokClientKey),
        hasClientSecret: Boolean(cfg.tiktokClientSecret),
        clientIdHint: maskHint(cfg.tiktokClientKey),
        source: src(s.tiktokClientKey && s.tiktokClientSecret, process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET),
      },
      instagram: {
        hasClientId: Boolean(cfg.metaAppId),
        hasClientSecret: Boolean(cfg.metaAppSecret),
        clientIdHint: maskHint(cfg.metaAppId),
        source: src(s.metaAppId && s.metaAppSecret, process.env.META_APP_ID && process.env.META_APP_SECRET),
      },
    },
  };
}

/** Saves (or clears) encrypted OAuth app credentials for one platform inside Supabase `odlotek_admin_settings`. */
export async function saveOAuthAppConfig(platform, patch = {}, { clear = false } = {}) {
  const prev = await loadStoredOAuthApps(true);
  const next = { ...prev };
  const clean = (v) => String(v ?? '').trim().slice(0, 400);

  if (platform === 'youtube') {
    if (clear) {
      next.youtubeClientId = '';
      next.youtubeClientSecret = '';
      next.youtubeApiKey = '';
    } else {
      if (patch.clientId !== undefined && clean(patch.clientId)) next.youtubeClientId = clean(patch.clientId);
      if (patch.clientSecret !== undefined && clean(patch.clientSecret)) next.youtubeClientSecret = clean(patch.clientSecret);
      if (patch.apiKey !== undefined) {
        if (clean(patch.apiKey)) next.youtubeApiKey = clean(patch.apiKey);
        else if (patch.clearApiKey) next.youtubeApiKey = '';
      }
    }
  } else if (platform === 'tiktok') {
    if (clear) {
      next.tiktokClientKey = '';
      next.tiktokClientSecret = '';
    } else {
      if (patch.clientId !== undefined && clean(patch.clientId)) next.tiktokClientKey = clean(patch.clientId);
      if (patch.clientSecret !== undefined && clean(patch.clientSecret)) next.tiktokClientSecret = clean(patch.clientSecret);
    }
  } else if (platform === 'instagram') {
    if (clear) {
      next.metaAppId = '';
      next.metaAppSecret = '';
    } else {
      if (patch.clientId !== undefined && clean(patch.clientId)) next.metaAppId = clean(patch.clientId);
      if (patch.clientSecret !== undefined && clean(patch.clientSecret)) next.metaAppSecret = clean(patch.clientSecret);
    }
  } else {
    throw new Error('Nieprawidłowa platforma.');
  }

  const nowIso = new Date().toISOString();
  await supabaseRest('odlotek_admin_settings?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: [{
      key: OAUTH_APPS_SETTINGS_KEY,
      value_json: {
        v: 1,
        enc: encryptSecretJson(next),
        updatedAt: nowIso,
      },
      updated_at: nowIso,
    }],
  });
  oauthAppsCache = { value: next, expiresAt: Date.now() + 30_000 };
  return getOAuthConfigSummary(false);
}

export async function getOAuthReadinessAsync() {
  const { readiness } = await getOAuthConfigSummary();
  return readiness;
}

export function getOAuthReadiness() {
  return {
    youtube: Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
    youtubeApiKey: Boolean(process.env.YOUTUBE_API_KEY),
    tiktok: Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET),
    instagram: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
  };
}

export function todayIsoUtc() {
  return new Date().toISOString().slice(0, 10);
}

function toInt(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

/** Parse ISO 8601 YouTube duration (e.g. "PT3M21S") into seconds */
function parseIsoDurationSec(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso);
  if (!m) return null;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  if (!res.ok) {
    const detail =
      json?.error?.message ||
      json?.error_description ||
      json?.message ||
      (typeof json?.error === 'string' ? json.error : null) ||
      `HTTP ${res.status}`;
    throw httpError(detail, res.status);
  }
  return json;
}

export async function recordDailySnapshot(platform, stats, source) {
  const row = {
    platform,
    snapshot_date: todayIsoUtc(),
    followers: toInt(stats.followers),
    total_views: toInt(stats.total_views),
    total_likes: toInt(stats.total_likes),
    total_comments: toInt(stats.total_comments),
    video_count: toInt(stats.video_count),
    source: source || 'manual',
  };
  await supabaseRest('odlotek_social_snapshots?on_conflict=platform,snapshot_date', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: [row],
  });
}

async function upsertVideosPreservingEpisodeLink(rows) {
  if (!rows || rows.length === 0) return;
  // Fetch existing episode_key links so API re-sync NEVER wipes the user's episode grouping!
  const platform = rows[0].platform;
  const existingMap = new Map();
  try {
    const existing = await supabaseRest(
      `odlotek_social_videos?platform=eq.${encodeURIComponent(platform)}&select=id,episode_key`
    );
    if (Array.isArray(existing.data)) {
      for (const item of existing.data) {
        if (item.episode_key) existingMap.set(item.id, item.episode_key);
      }
    }
  } catch {}

  const merged = rows.map((r) => ({
    ...r,
    episode_key: existingMap.get(r.id) ?? r.episode_key ?? null,
    updated_at: new Date().toISOString(),
  }));

  await supabaseRest('odlotek_social_videos?on_conflict=id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: merged,
  });
}

async function getAccountRow(platform) {
  const { data } = await supabaseRest(
    `odlotek_social_accounts?platform=eq.${encodeURIComponent(platform)}&limit=1`
  );
  return Array.isArray(data) && data[0] ? data[0] : null;
}

async function markAccountError(platform, message) {
  await supabaseRest(`odlotek_social_accounts?platform=eq.${encodeURIComponent(platform)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: {
      last_error: String(message || 'Nieznany błąd synchronizacji').slice(0, 400),
      updated_at: new Date().toISOString(),
    },
  });
}

export function sanitizeAccountForClient(row) {
  return {
    platform: row.platform,
    status: row.status,
    handle: row.handle || '',
    displayName: row.display_name || 'ODLOTek',
    avatarUrl: row.avatar_url || null,
    externalId: row.external_id || null,
    hasOAuthToken: Boolean(row.token_enc),
    followers: Number(row.followers || 0),
    totalViews: Number(row.total_views || 0),
    totalLikes: Number(row.total_likes || 0),
    totalComments: Number(row.total_comments || 0),
    videoCount: Number(row.video_count || 0),
    lastSyncAt: row.last_sync_at || null,
    lastSyncSource: row.last_sync_source || null,
    lastError: row.last_error || null,
  };
}

// ============================================================
// YOUTUBE SYNC (supports BOTH OAuth 2.0 AND free YOUTUBE_API_KEY!)
// ============================================================
async function refreshYouTubeTokenIfNeeded(tokenObj) {
  const now = Date.now();
  if (tokenObj.accessToken && tokenObj.expiresAt && tokenObj.expiresAt > now + 60_000) {
    return { tokenObj, updated: false };
  }
  const cfg = await getOAuthAppConfig();
  if (!tokenObj.refreshToken || !cfg.youtubeClientId || !cfg.youtubeClientSecret) {
    return { tokenObj, updated: false };
  }
  const params = new URLSearchParams({
    client_id: cfg.youtubeClientId,
    client_secret: cfg.youtubeClientSecret,
    refresh_token: tokenObj.refreshToken,
    grant_type: 'refresh_token',
  });
  const data = await fetchJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  return {
    updated: true,
    tokenObj: {
      ...tokenObj,
      accessToken: data.access_token,
      expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    },
  };
}

export async function syncYouTubeAccount(fallbackHandle = '@ODLOTek-yt') {
  const [row, cfg] = await Promise.all([getAccountRow('youtube'), getOAuthAppConfig()]);
  let tokenObj = row?.token_enc ? decryptSecretJson(row.token_enc) : null;
  const apiKey = cfg.youtubeApiKey || '';
  const useOAuth = Boolean(tokenObj?.accessToken || tokenObj?.refreshToken);

  if (row?.token_enc && !tokenObj) {
    // Koperta jest, ale się nie odszyfrowała → zmienił się sekret szyfrujący.
    // Bez tego sprawdzenia użytkownik widziałby „konto niepołączone" bez
    // wyjaśnienia i szukałby przyczyny w kluczach. Rozwiązanie jest proste:
    // połączyć konto ponownie (nadpisuje stary token), nic nie trzeba odzyskiwać.
    const reason =
      'Nie udało się odczytać tokena YouTube — zmienił się sekret szyfrujący. ' +
      'Połącz konto ponownie w Panelu → Integracje (stary token zostanie nadpisany).';
    await markAccountError('youtube', reason);
    return { ok: false, skipped: true, reason, needsReconnect: true };
  }

  if (!useOAuth && !apiKey) {
    return { ok: false, skipped: true, reason: 'Konto YouTube nie jest jeszcze połączone (brak OAuth ani klucza API).' };
  }

  try {
    let tokenEncNext = row?.token_enc ?? null;
    const headers = {};
    let channelUrl = '';
    let source = 'public_api';

    if (useOAuth) {
      const refreshed = await refreshYouTubeTokenIfNeeded(tokenObj);
      tokenObj = refreshed.tokenObj;
      if (refreshed.updated) tokenEncNext = encryptSecretJson(tokenObj);
      headers.Authorization = `Bearer ${tokenObj.accessToken}`;
      channelUrl = 'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true';
      source = 'oauth';
    } else {
      const handleClean = (row?.handle || fallbackHandle || '@ODLOTek-yt').replace(/^@+/, '');
      channelUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&forHandle=${encodeURIComponent(handleClean)}&key=${encodeURIComponent(apiKey)}`;
    }

    const chJson = await fetchJson(channelUrl, { headers });
    const ch = Array.isArray(chJson?.items) ? chJson.items[0] : null;
    if (!ch) {
      throw new Error('Nie znaleziono kanału YouTube dla podanego konta / nicku.');
    }

    const uploadsId = ch.contentDetails?.relatedPlaylists?.uploads;
    const videoRows = [];
    let sumLikes = 0;
    let sumComments = 0;

    if (uploadsId) {
      const authParam = useOAuth ? '' : `&key=${encodeURIComponent(apiKey)}`;
      const plJson = await fetchJson(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(uploadsId)}&maxResults=30${authParam}`,
        { headers }
      ).catch(() => null);

      const ids = (plJson?.items || [])
        .map((it) => it?.contentDetails?.videoId)
        .filter(Boolean);

      if (ids.length > 0) {
        const vJson = await fetchJson(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(ids.join(','))}${authParam}`,
          { headers }
        ).catch(() => null);

        for (const v of vJson?.items || []) {
          const likes = toInt(v.statistics?.likeCount);
          const comments = toInt(v.statistics?.commentCount);
          const views = toInt(v.statistics?.viewCount);
          sumLikes += likes;
          sumComments += comments;
          const thumb =
            v.snippet?.thumbnails?.medium?.url ||
            v.snippet?.thumbnails?.high?.url ||
            v.snippet?.thumbnails?.default?.url ||
            null;
          videoRows.push({
            id: `youtube:${v.id}`,
            platform: 'youtube',
            external_id: v.id,
            title: String(v.snippet?.title || 'Bez tytułu').slice(0, 200),
            url: `https://www.youtube.com/watch?v=${v.id}`,
            thumbnail_url: thumb,
            published_at: v.snippet?.publishedAt || null,
            views,
            likes,
            comments,
            shares: 0,
            duration_sec: parseIsoDurationSec(v.contentDetails?.duration),
            source,
          });
        }
      }
    }

    const customUrl = ch.snippet?.customUrl;
    const handle = customUrl
      ? (customUrl.startsWith('@') ? customUrl : `@${customUrl}`)
      : (row?.handle || fallbackHandle);

    const stats = {
      followers: toInt(ch.statistics?.subscriberCount),
      total_views: toInt(ch.statistics?.viewCount),
      total_likes: sumLikes,
      total_comments: sumComments,
      video_count: toInt(ch.statistics?.videoCount),
    };

    const nowIso = new Date().toISOString();
    await supabaseRest('odlotek_social_accounts?on_conflict=platform', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: [{
        platform: 'youtube',
        status: 'connected',
        handle,
        display_name: ch.snippet?.title || 'ODLOTek',
        avatar_url: ch.snippet?.thumbnails?.default?.url || ch.snippet?.thumbnails?.medium?.url || null,
        external_id: ch.id,
        token_enc: tokenEncNext,
        ...stats,
        last_sync_at: nowIso,
        last_sync_source: source,
        last_error: null,
        updated_at: nowIso,
      }],
    });

    await upsertVideosPreservingEpisodeLink(videoRows);
    await recordDailySnapshot('youtube', stats, source);
    return { ok: true, platform: 'youtube', source, syncedVideos: videoRows.length };
  } catch (err) {
    await markAccountError('youtube', err?.message);
    return { ok: false, platform: 'youtube', error: err?.message || 'Błąd YouTube API' };
  }
}

// ============================================================
// TIKTOK SYNC (Open API v2)
// ============================================================
async function refreshTikTokTokenIfNeeded(tokenObj) {
  if (tokenObj.accessToken && tokenObj.expiresAt && tokenObj.expiresAt > Date.now() + 60_000) {
    return { tokenObj, updated: false };
  }
  const cfg = await getOAuthAppConfig();
  if (!tokenObj.refreshToken || !cfg.tiktokClientKey || !cfg.tiktokClientSecret) {
    return { tokenObj, updated: false };
  }
  const params = new URLSearchParams({
    client_key: cfg.tiktokClientKey,
    client_secret: cfg.tiktokClientSecret,
    grant_type: 'refresh_token',
    refresh_token: tokenObj.refreshToken,
  });
  const data = await fetchJson('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  return {
    updated: true,
    tokenObj: {
      ...tokenObj,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || tokenObj.refreshToken,
      expiresAt: Date.now() + Number(data.expires_in || 86400) * 1000,
    },
  };
}

export async function syncTikTokAccount(fallbackHandle = '@rejson059') {
  const row = await getAccountRow('tiktok');
  let tokenObj = row?.token_enc ? decryptSecretJson(row.token_enc) : null;

  if (row?.token_enc && !tokenObj) {
    // Jak wyżej: koperta istnieje, ale nie da się jej otworzyć. Mówimy to
    // wprost i podajemy jedyne potrzebne działanie — ponowne połączenie.
    const reason =
      'Nie udało się odczytać tokena TikTok — zmienił się sekret szyfrujący. ' +
      'Połącz konto ponownie w Panelu → Integracje (stary token zostanie nadpisany).';
    await markAccountError('tiktok', reason);
    return { ok: false, skipped: true, reason, needsReconnect: true };
  }

  if (!tokenObj?.accessToken && !tokenObj?.refreshToken) {
    return { ok: false, skipped: true, reason: 'Konto TikTok nie jest jeszcze połączone przez OAuth.' };
  }

  try {
    let tokenEncNext = row.token_enc;
    const refreshed = await refreshTikTokTokenIfNeeded(tokenObj);
    tokenObj = refreshed.tokenObj;
    if (refreshed.updated) tokenEncNext = encryptSecretJson(tokenObj);

    const headers = { Authorization: `Bearer ${tokenObj.accessToken}` };
    const userJson = await fetchJson(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username,avatar_url,follower_count,likes_count,video_count',
      { headers }
    );
    const u = userJson?.data?.user || {};

    // Fetch up to 20 recent videos for total views & per-video analytics
    const videoRows = [];
    let sumViews = 0;
    let sumComments = 0;
    let cursor = 0;
    let hasMore = true;
    let pages = 0;
    while (hasMore && pages < 3) {
      pages++;
      const listJson = await fetchJson(
        'https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,share_url,cover_image_url,create_time,duration,view_count,like_count,comment_count,share_count',
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ max_count: 20, ...(cursor ? { cursor } : {}) }),
        }
      ).catch(() => null);

      const videos = listJson?.data?.videos || [];
      for (const v of videos) {
        const views = toInt(v.view_count);
        const likes = toInt(v.like_count);
        const comments = toInt(v.comment_count);
        const shares = toInt(v.share_count);
        sumViews += views;
        sumComments += comments;
        videoRows.push({
          id: `tiktok:${v.id}`,
          platform: 'tiktok',
          external_id: String(v.id),
          title: String(v.title || v.video_description || 'Film TikTok').slice(0, 200),
          url: v.share_url || null,
          thumbnail_url: v.cover_image_url || null,
          published_at: v.create_time ? new Date(Number(v.create_time) * 1000).toISOString() : null,
          views,
          likes,
          comments,
          shares,
          duration_sec: v.duration ? toInt(v.duration) : null,
          source: 'oauth',
        });
      }
      hasMore = Boolean(listJson?.data?.has_more && listJson?.data?.cursor);
      cursor = listJson?.data?.cursor || 0;
    }

    const handle = u.username ? (u.username.startsWith('@') ? u.username : `@${u.username}`) : (row?.handle || fallbackHandle);
    const stats = {
      followers: toInt(u.follower_count),
      total_views: sumViews,
      total_likes: toInt(u.likes_count),
      total_comments: sumComments,
      video_count: toInt(u.video_count, videoRows.length),
    };

    const nowIso = new Date().toISOString();
    await supabaseRest('odlotek_social_accounts?on_conflict=platform', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: [{
        platform: 'tiktok',
        status: 'connected',
        handle,
        display_name: u.display_name || 'ODLOTek',
        avatar_url: u.avatar_url || null,
        external_id: u.open_id || tokenObj.openId || null,
        token_enc: tokenEncNext,
        ...stats,
        last_sync_at: nowIso,
        last_sync_source: 'oauth',
        last_error: null,
        updated_at: nowIso,
      }],
    });

    await upsertVideosPreservingEpisodeLink(videoRows);
    await recordDailySnapshot('tiktok', stats, 'oauth');
    return { ok: true, platform: 'tiktok', source: 'oauth', syncedVideos: videoRows.length };
  } catch (err) {
    await markAccountError('tiktok', err?.message);
    return { ok: false, platform: 'tiktok', error: err?.message || 'Błąd TikTok API' };
  }
}

// ============================================================
// INSTAGRAM SYNC (Meta Graph API v21.0 — Creator / Business)
// ============================================================
export async function syncInstagramAccount(fallbackHandle = '@odlotek_yt') {
  const row = await getAccountRow('instagram');
  const tokenObj = row?.token_enc ? decryptSecretJson(row.token_enc) : null;
  if (!tokenObj?.accessToken || !tokenObj?.igUserId) {
    return { ok: false, skipped: true, reason: 'Konto Instagram nie jest jeszcze połączone przez OAuth.' };
  }

  try {
    const token = encodeURIComponent(tokenObj.accessToken);
    const igId = encodeURIComponent(tokenObj.igUserId);
    const profile = await fetchJson(
      `https://graph.facebook.com/v21.0/${igId}?fields=id,username,name,followers_count,media_count,profile_picture_url&access_token=${token}`
    );

    const mediaJson = await fetchJson(
      `https://graph.facebook.com/v21.0/${igId}/media?fields=id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count&limit=25&access_token=${token}`
    ).catch(() => ({ data: [] }));

    const items = Array.isArray(mediaJson?.data) ? mediaJson.data : [];
    const videoRows = [];
    let sumViews = 0;
    let sumLikes = 0;
    let sumComments = 0;

    for (const m of items) {
      const likes = toInt(m.like_count);
      const comments = toInt(m.comments_count);
      sumLikes += likes;
      sumComments += comments;

      let views = 0;
      if (m.media_type === 'VIDEO' || m.media_product_type === 'REELS') {
        const ins = await fetchJson(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(m.id)}/insights?metric=views&access_token=${token}`
        ).catch(() =>
          fetchJson(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(m.id)}/insights?metric=plays&access_token=${token}`
          ).catch(() => null)
        );
        views = toInt(ins?.data?.[0]?.values?.[0]?.value);
        sumViews += views;
      }

      const rawCaption = String(m.caption || '').split('\n')[0].trim();
      videoRows.push({
        id: `instagram:${m.id}`,
        platform: 'instagram',
        external_id: String(m.id),
        title: (rawCaption || 'Rolka Instagram').slice(0, 200),
        url: m.permalink || null,
        thumbnail_url: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : null) || null,
        published_at: m.timestamp || null,
        views,
        likes,
        comments,
        shares: 0,
        duration_sec: null,
        source: 'oauth',
      });
    }

    const handle = profile.username ? `@${profile.username}` : (row?.handle || fallbackHandle);
    const stats = {
      followers: toInt(profile.followers_count),
      total_views: sumViews,
      total_likes: sumLikes,
      total_comments: sumComments,
      video_count: toInt(profile.media_count, videoRows.length),
    };

    const nowIso = new Date().toISOString();
    await supabaseRest('odlotek_social_accounts?on_conflict=platform', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: [{
        platform: 'instagram',
        status: 'connected',
        handle,
        display_name: profile.name || 'ODLOTek',
        avatar_url: profile.profile_picture_url || null,
        external_id: profile.id || tokenObj.igUserId,
        token_enc: row.token_enc,
        ...stats,
        last_sync_at: nowIso,
        last_sync_source: 'oauth',
        last_error: null,
        updated_at: nowIso,
      }],
    });

    await upsertVideosPreservingEpisodeLink(videoRows);
    await recordDailySnapshot('instagram', stats, 'oauth');
    return { ok: true, platform: 'instagram', source: 'oauth', syncedVideos: videoRows.length };
  } catch (err) {
    await markAccountError('instagram', err?.message);
    return { ok: false, platform: 'instagram', error: err?.message || 'Błąd Instagram Graph API' };
  }
}

export async function syncPlatform(platform, fallbackHandles = {}) {
  if (platform === 'youtube') return syncYouTubeAccount(fallbackHandles.youtube);
  if (platform === 'tiktok') return syncTikTokAccount(fallbackHandles.tiktok);
  if (platform === 'instagram') return syncInstagramAccount(fallbackHandles.instagram);
  return { ok: false, error: 'Nieznana platforma' };
}
