import crypto from 'node:crypto';
import { readJsonBody, sendJson, verifySessionAsync } from '../_lib/auth.js';
import { decryptSecretJson, encryptSecretJson } from '../_lib/crypto.js';
import { getSupabaseConfig, isSupabaseConfigured, supabaseRest } from '../_lib/supabase.js';
import {
  getOAuthAppConfig,
  getOAuthCallbackUrl,
  getOAuthConfigSummary,
  PLATFORMS,
  saveOAuthAppConfig,
} from '../_lib/socialSync.js';

const MEDIA_BUCKET = 'odlotek-media';
const ALLOWED_KINDS = new Set(['video', 'short', 'part', 'teaser', 'reel']);
const ALLOWED_STATUSES = new Set([
  'idea',
  'draft',
  'ready',
  'scheduled',
  'uploading',
  'sent_draft',
  'published',
  'failed',
]);
const ALLOWED_VIS = new Set(['private', 'unlisted', 'public', 'draft']);

function hasPublishScope(platform, scopeStr = '') {
  const s = String(scopeStr || '').toLowerCase();
  if (platform === 'youtube') return s.includes('youtube.upload') || s.includes('youtube.force-ssl');
  if (platform === 'tiktok') return s.includes('video.upload') || s.includes('video.publish');
  if (platform === 'instagram') return s.includes('instagram_content_publish');
  return false;
}

/**
 * Normalizuje ścieżkę obiektu w buckecie Storage.
 *
 * Wcześniejsza wersja usuwała `..` jednym przebiegiem, więc `....//` po
 * sklejeniu znowu dawało `..`. Teraz każdy segment jest walidowany osobno:
 * żadnych pustych, kropkowych ani zaczynających się od kropki segmentów,
 * więc nie da się wyjść z katalogu ani trafić w ukryty plik.
 */
function sanitizeStoragePath(raw) {
  const segments = String(raw || '')
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.replace(/[^a-zA-Z0-9_.-]/g, '-').replace(/^[.]+$/, ''))
    .filter((seg) => seg && seg !== '.' && seg !== '..' && !seg.startsWith('.'));

  if (!segments.length) throw new Error('INVALID_STORAGE_PATH');
  return segments.join('/').slice(0, 180);
}

async function createSignedUploadUrl(objectPath) {
  const { baseUrl, serviceKey } = getSupabaseConfig();
  const safe = sanitizeStoragePath(objectPath);
  const res = await fetch(
    `${baseUrl}/storage/v1/object/upload/sign/${MEDIA_BUCKET}/${safe}`,
    {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );
  const data = /** @type {any} */ (await res.json()).catch(() => ({}));
  if (!res.ok || (!data?.url && !data?.token)) {
    throw new Error(data?.message || data?.error || `Storage sign HTTP ${res.status}`);
  }
  const rel = data.url || `/object/upload/sign/${MEDIA_BUCKET}/${safe}?token=${encodeURIComponent(data.token)}`;
  const fullUrl = rel.startsWith('http')
    ? rel
    : `${baseUrl}/storage/v1${rel.startsWith('/') ? '' : '/'}${rel}`;
  return { path: safe, uploadUrl: fullUrl, token: data.token || null };
}

async function createSignedDownloadUrl(objectPath, expiresInSec = 1200) {
  const { baseUrl, serviceKey } = getSupabaseConfig();
  const safe = sanitizeStoragePath(objectPath);
  const res = await fetch(
    `${baseUrl}/storage/v1/object/sign/${MEDIA_BUCKET}/${safe}`,
    {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: expiresInSec }),
    }
  );
  const data = /** @type {any} */ (await res.json()).catch(() => ({}));
  if (!res.ok || !data?.signedURL) {
    throw new Error(data?.message || data?.error || `Sign download HTTP ${res.status}`);
  }
  const rel = data.signedURL;
  return rel.startsWith('http')
    ? rel
    : `${baseUrl}/storage/v1${rel.startsWith('/') ? '' : '/'}${rel}`;
}

async function deleteStorageObject(objectPath) {
  if (!objectPath) return;
  try {
    const { baseUrl, serviceKey } = getSupabaseConfig();
    const safe = sanitizeStoragePath(objectPath);
    await fetch(`${baseUrl}/storage/v1/object/${MEDIA_BUCKET}/${safe}`, {
      method: 'DELETE',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
  } catch {}
}

async function loadAccountWithToken(platform) {
  const { data } = await supabaseRest(
    `odlotek_social_accounts?platform=eq.${encodeURIComponent(platform)}&limit=1`
  );
  const row = data?.[0];
  if (!row || !row.token_enc) {
    throw new Error(`Konto ${platform} nie jest połączone przez OAuth.`);
  }
  const tok = decryptSecretJson(row.token_enc);
  if (!tok?.accessToken) {
    // Rozróżniamy dwa przypadki, bo wymagają różnych działań:
    // (a) koperta istnieje, ale nie da się jej odszyfrować → zmienił się sekret
    //     szyfrujący; jedyne wyjście to połączyć konto na nowo (2 kliknięcia),
    //     nie trzeba nic odzyskiwać ani nic wiedzieć o kluczach;
    // (b) koperta się odszyfrowała, ale brak w niej accessToken → zwykłe wygaśnięcie.
    const undecryptable = !tok;
    throw new Error(
      undecryptable
        ? `Nie udało się odczytać tokena ${platform} (zmienił się sekret szyfrujący). ` +
          `Nie trzeba nic naprawiać ręcznie — wystarczy połączyć konto ponownie: ` +
          `Panel → Integracje → „Połącz ${platform}”. Stare połączenie zostanie nadpisane.`
        : `Brak ważnego tokena dla ${platform}. Połącz konto ponownie w Panelu → Integracje.`
    );
  }
  return { row, tok };
}

async function ensureYouTubeToken() {
  const { row, tok } = await loadAccountWithToken('youtube');
  if (!tok.expiresAt || Date.now() < tok.expiresAt - 120_000) {
    return { row, tok };
  }
  const appCfg = await getOAuthAppConfig();
  if (!tok.refreshToken || !appCfg.youtubeClientId || !appCfg.youtubeClientSecret) {
    return { row, tok };
  }
  const params = new URLSearchParams({
    client_id: appCfg.youtubeClientId,
    client_secret: appCfg.youtubeClientSecret,
    refresh_token: tok.refreshToken,
    grant_type: 'refresh_token',
  });
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const j = /** @type {any} */ (await r.json()).catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Error(j?.error_description || 'Nie udało się odświeżyć tokena YouTube.');
  }
  const nextTok = {
    ...tok,
    accessToken: j.access_token,
    expiresAt: Date.now() + Number(j.expires_in || 3600) * 1000,
    scope: j.scope || tok.scope || '',
  };
  await supabaseRest('odlotek_social_accounts?platform=eq.youtube', {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: { token_enc: encryptSecretJson(nextTok), updated_at: new Date().toISOString() },
  });
  return { row, tok: nextTok };
}

async function ensureTikTokToken() {
  const { row, tok } = await loadAccountWithToken('tiktok');
  if (!tok.expiresAt || Date.now() < tok.expiresAt - 120_000) {
    return { row, tok };
  }
  const appCfg = await getOAuthAppConfig();
  if (!tok.refreshToken || !appCfg.tiktokClientKey || !appCfg.tiktokClientSecret) {
    return { row, tok };
  }
  const params = new URLSearchParams({
    client_key: appCfg.tiktokClientKey,
    client_secret: appCfg.tiktokClientSecret,
    grant_type: 'refresh_token',
    refresh_token: tok.refreshToken,
  });
  const r = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const j = /** @type {any} */ (await r.json()).catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Error(j?.error_description || 'Nie udało się odświeżyć tokena TikTok.');
  }
  const nextTok = {
    ...tok,
    accessToken: j.access_token,
    refreshToken: j.refresh_token || tok.refreshToken,
    expiresAt: Date.now() + Number(j.expires_in || 86400) * 1000,
    scope: j.scope || tok.scope || '',
  };
  await supabaseRest('odlotek_social_accounts?platform=eq.tiktok', {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: { token_enc: encryptSecretJson(nextTok), updated_at: new Date().toISOString() },
  });
  return { row, tok: nextTok };
}

async function patchQueueRow(id, patch) {
  await supabaseRest(`odlotek_publish_queue?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: { ...patch, updated_at: new Date().toISOString() },
  });
}

async function getQueueMediaForTikTok(queueId, requestedPath) {
  if (!queueId) throw new Error('Brak wpisu kolejki TikTok.');
  const { data } = await supabaseRest(
    `odlotek_publish_queue?id=eq.${encodeURIComponent(queueId)}&select=media_path,media_size_bytes&limit=1`
  );
  const row = data?.[0];
  const mediaPath = sanitizeStoragePath(row?.media_path || '');
  const requested = sanitizeStoragePath(requestedPath);
  const mediaSizeBytes = Number(row?.media_size_bytes || 0);
  if (!mediaPath || !requested || mediaPath !== requested) {
    throw new Error('Nie znaleziono przypiętego MP4 dla tego wpisu kolejki.');
  }
  if (!Number.isFinite(mediaSizeBytes) || mediaSizeBytes < 1) {
    throw new Error('Brak rozmiaru MP4. Podepnij plik ponownie przed wysyłką.');
  }
  return { mediaPath, mediaSizeBytes };
}

async function uploadStoredVideoToTikTok(uploadUrl, signedVideoUrl, videoSizeBytes) {
  // FILE_UPLOAD avoids verifying the private Supabase storage hostname. The owner file never travels through
  // the browser again: Vercel pulls a small range at a time and forwards it to TikTok's upload endpoint.
  const chunkSize = 5 * 1024 * 1024;
  const totalChunks = Math.ceil(videoSizeBytes / chunkSize);
  for (let index = 0; index < totalChunks; index += 1) {
    const start = index * chunkSize;
    const end = Math.min(videoSizeBytes - 1, start + chunkSize - 1);
    const sourceRes = await fetch(signedVideoUrl, {
      headers: { Range: `bytes=${start}-${end}` },
    });
    if (!sourceRes.ok) {
      throw new Error(`Nie udało się odczytać MP4 z prywatnego magazynu (HTTP ${sourceRes.status}).`);
    }
    const chunk = Buffer.from(await sourceRes.arrayBuffer());
    const expectedBytes = end - start + 1;
    if (chunk.length !== expectedBytes) {
      throw new Error('Prywatny magazyn zwrócił niepełny fragment MP4. Podepnij plik ponownie i spróbuj jeszcze raz.');
    }
    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(chunk.length),
        'Content-Range': `bytes ${start}-${end}/${videoSizeBytes}`,
      },
      body: chunk,
    });
    if (!uploadRes.ok) {
      const detail = await uploadRes.text().catch(() => '');
      throw new Error(`TikTok nie przyjął fragmentu ${index + 1}/${totalChunks} (HTTP ${uploadRes.status})${detail ? `: ${detail.slice(0, 160)}` : ''}`);
    }
  }
}

function mapQueueRow(r) {
  return {
    id: r.id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    createdBy: r.created_by || 'owner',
    platform: r.platform,
    kind: r.kind || 'video',
    status: r.status || 'idea',
    episodeId: r.episode_id || null,
    partLabel: r.part_label || '',
    title: r.title || '',
    caption: r.caption || '',
    pinnedComment: r.pinned_comment || '',
    tags: r.tags || '',
    visibility: r.visibility || 'private',
    scheduledFor: r.scheduled_for || null,
    mediaPath: r.media_path || null,
    mediaFilename: r.media_filename || null,
    mediaSizeBytes: r.media_size_bytes ? Number(r.media_size_bytes) : null,
    thumbPath: r.thumb_path || null,
    remoteId: r.remote_id || null,
    remoteUrl: r.remote_url || null,
    lastError: r.last_error || null,
    notes: r.notes || '',
  };
}

export default async function handler(req, res) {
  if (!(await verifySessionAsync(req))) {
    return sendJson(res, 401, { error: 'Brak autoryzacji. Zaloguj się ponownie.' });
  }
  if (!isSupabaseConfigured()) {
    return sendJson(res, 503, { error: 'Supabase nie jest skonfigurowany.' });
  }

  const url = new URL(req.url || '/', 'https://odlotek.vercel.app');
  const action = url.searchParams.get('action') || 'list';

  try {
    // ── GET: list publish queue + account publish readiness (never leaks raw tokens!) ──
    if (req.method === 'GET') {
      const [qRes, accRes] = await Promise.all([
        supabaseRest('odlotek_publish_queue?order=updated_at.desc&limit=150'),
        // token_enc jest potrzebny WYŁĄCZNIE do odczytu zapisanych uprawnień
        // (scope). Szyfrogram nie trafia do odpowiedzi — do klienta idą tylko
        // pola pochodne: connected / canPublish / hasReadOnlyToken.
        supabaseRest('odlotek_social_accounts?select=platform,status,handle,token_enc,last_sync_at,last_error'),
      ]);

      const accounts = (accRes.data || []).map((a) => {
        // Uprawnienia są zapisane w kopercie tokena (pole `scope`), nie w kolumnie.
        let scope = '';
        if (a.token_enc) {
          try {
            scope = decryptSecretJson(a.token_enc)?.scope || '';
          } catch {
            scope = '';
          }
        }
        return {
          platform: a.platform,
          connected: a.status === 'connected' && Boolean(a.token_enc),
          handle: a.handle || '',
          canPublish: a.status === 'connected' && hasPublishScope(a.platform, scope),
          hasReadOnlyToken:
            a.status === 'connected' && Boolean(a.token_enc) && !hasPublishScope(a.platform, scope),
          lastSyncedAt: a.last_sync_at || null,
          lastError: a.last_error || null,
          callbackUrl: getOAuthCallbackUrl(req, a.platform),
        };
      });

      const oauthSummary = await getOAuthConfigSummary();
      return sendJson(res, 200, {
        ok: true,
        items: (qRes.data || []).map(mapQueueRow),
        accounts,
        readiness: oauthSummary.readiness,
        oauthMasked: oauthSummary.masked,
      });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const body = await readJsonBody(req, 256 * 1024);

    // ── SAVE / CLEAR OAUTH APP CREDENTIALS DIRECTLY FROM /panel (AES-256-GCM in Supabase, zero Vercel editing!) ──
    if (action === 'save-oauth-config' || action === 'clear-oauth-config') {
      const pf = String(body?.platform || '');
      if (!PLATFORMS.includes(pf)) {
        return sendJson(res, 400, { error: 'Nieprawidłowa platforma.' });
      }
      const summary = await saveOAuthAppConfig(
        pf,
        {
          clientId: body?.clientId,
          clientSecret: body?.clientSecret,
          apiKey: body?.apiKey,
          clearApiKey: Boolean(body?.clearApiKey),
        },
        { clear: action === 'clear-oauth-config' }
      );
      return sendJson(res, 200, { ok: true, ...summary });
    }

    // ── SAVE / UPSERT QUEUE ITEM ──
    if (action === 'save') {
      const platform = String(body?.platform || 'youtube');
      if (!PLATFORMS.includes(platform)) {
        return sendJson(res, 400, { error: 'Nieprawidłowa platforma.' });
      }
      const id =
        typeof body?.id === 'string' && body.id.trim().length >= 3
          ? body.id.trim().slice(0, 80).replace(/[^a-zA-Z0-9_-]/g, '')
          : `q-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

      const kind = ALLOWED_KINDS.has(body?.kind) ? body.kind : 'video';
      const status = ALLOWED_STATUSES.has(body?.status) ? body.status : 'draft';
      const visibility = ALLOWED_VIS.has(body?.visibility)
        ? body.visibility
        : platform === 'youtube'
        ? 'private'
        : 'draft';

      const row = {
        id,
        updated_at: new Date().toISOString(),
        created_by: body?.createdBy === 'agent' ? 'agent' : 'owner',
        platform,
        kind,
        status,
        episode_id: body?.episodeId ? String(body.episodeId).slice(0, 80) : null,
        part_label: String(body?.partLabel || '').slice(0, 60),
        title: String(body?.title || '').slice(0, 200),
        caption: String(body?.caption || '').slice(0, 5000),
        pinned_comment: String(body?.pinnedComment || '').slice(0, 2000),
        tags: String(body?.tags || '').slice(0, 1200),
        visibility,
        scheduled_for: body?.scheduledFor ? new Date(body.scheduledFor).toISOString() : null,
        notes: String(body?.notes || '').slice(0, 1500),
      };

      if (body?.mediaPath !== undefined) row.media_path = body.mediaPath ? sanitizeStoragePath(body.mediaPath) : null;
      if (body?.mediaFilename !== undefined) row.media_filename = body.mediaFilename ? String(body.mediaFilename).slice(0, 180) : null;
      if (body?.mediaSizeBytes !== undefined) row.media_size_bytes = body.mediaSizeBytes ? Math.max(0, Math.round(Number(body.mediaSizeBytes))) : null;
      if (body?.thumbPath !== undefined) row.thumb_path = body.thumbPath ? sanitizeStoragePath(body.thumbPath) : null;
      if (body?.clearError) row.last_error = null;

      const { data } = await supabaseRest('odlotek_publish_queue?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=representation',
        body: [row],
      });
      return sendJson(res, 200, { ok: true, item: mapQueueRow(data?.[0] || row) });
    }

    // ── DELETE QUEUE ITEM (+ temp media cleanup) ──
    if (action === 'delete') {
      const id = String(body?.id || '').trim();
      if (!id) return sendJson(res, 400, { error: 'Brak id.' });
      const prev = await supabaseRest(
        `odlotek_publish_queue?id=eq.${encodeURIComponent(id)}&limit=1`
      );
      const item = prev.data?.[0];
      if (item?.media_path) await deleteStorageObject(item.media_path);
      if (item?.thumb_path) await deleteStorageObject(item.thumb_path);
      await supabaseRest(`odlotek_publish_queue?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        prefer: 'return=minimal',
      });
      return sendJson(res, 200, { ok: true });
    }

    // ── SIGNED DIRECT UPLOAD URL (bypasses Vercel 4.5 MB limit!) ──
    if (action === 'media-upload-url') {
      const queueId = String(body?.queueId || 'misc').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
      const role = body?.role === 'thumb' ? 'thumb' : 'video';
      const rawName = String(body?.filename || (role === 'thumb' ? 'thumb.png' : 'video.mp4'));
      const extMatch = /\.([a-zA-Z0-9]{2,5})$/.exec(rawName);
      const ext = (extMatch?.[1] || (role === 'thumb' ? 'png' : 'mp4')).toLowerCase();
      const allowedExt = role === 'thumb' ? ['png', 'jpg', 'jpeg', 'webp'] : ['mp4', 'webm', 'mov'];
      if (!allowedExt.includes(ext)) {
        return sendJson(res, 400, { error: `Niedozwolony format pliku (.${ext}).` });
      }
      const objectPath = `${queueId}/${role}-${Date.now()}.${ext}`;
      const signed = await createSignedUploadUrl(objectPath);
      return sendJson(res, 200, { ok: true, ...signed });
    }

    // ── CLEAN UP TEMP MEDIA FROM SUPABASE STORAGE ──
    if (action === 'media-cleanup') {
      const queueId = String(body?.queueId || '').trim();
      if (!queueId) return sendJson(res, 400, { error: 'Brak queueId.' });
      const { data } = await supabaseRest(
        `odlotek_publish_queue?id=eq.${encodeURIComponent(queueId)}&limit=1`
      );
      const row = data?.[0];
      if (row?.media_path) await deleteStorageObject(row.media_path);
      if (row?.thumb_path) await deleteStorageObject(row.thumb_path);
      await patchQueueRow(queueId, {
        media_path: null,
        media_filename: null,
        media_size_bytes: null,
        thumb_path: null,
      });
      return sendJson(res, 200, { ok: true });
    }

    // ── YOUTUBE: INITIATE RESUMABLE UPLOAD (browser streams MP4 straight to Google!) ──
    if (action === 'youtube-init') {
      const queueId = String(body?.queueId || '').trim();
      const contentLength = Number(body?.fileSize || 0);
      const mimeType = String(body?.mimeType || 'video/mp4');
      const { tok } = await ensureYouTubeToken();
      if (!hasPublishScope('youtube', tok.scope)) {
        return sendJson(res, 403, {
          error: 'Konto YouTube ma teraz tylko dostęp do statystyk. Kliknij „Połącz pełny dostęp”.',
        });
      }

      const originHeader = req.headers?.origin || 'https://odlotek.vercel.app';
      const title = String(body?.title || 'Nowy odcinek | ODLOTek').trim().slice(0, 100);
      const description = String(body?.caption || '').slice(0, 5000);
      const tags = String(body?.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 35);
      // Safe default: ALWAYS private unless user explicitly passed unlisted/public!
      const privacyStatus =
        body?.visibility === 'unlisted' || body?.visibility === 'public'
          ? body.visibility
          : 'private';

      const metadata = {
        snippet: {
          title,
          description,
          tags,
          categoryId: '23', // Comedy / Animation storytime
          defaultLanguage: 'pl',
          defaultAudioLanguage: 'pl',
        },
        status: {
          privacyStatus,
          selfDeclaredMadeForKids: false,
        },
      };

      const headers = {
        Authorization: `Bearer ${tok.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        Origin: originHeader,
      };
      if (contentLength > 0) headers['X-Upload-Content-Length'] = String(Math.round(contentLength));

      const initRes = await fetch(
        'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
        {
          method: 'POST',
          headers,
          body: JSON.stringify(metadata),
        }
      );
      const uploadUrl = initRes.headers.get('location');
      if (!initRes.ok || !uploadUrl) {
        const errJson = /** @type {any} */ (await initRes.json()).catch(() => ({}));
        const msg = errJson?.error?.message || `YouTube init HTTP ${initRes.status}`;
        if (queueId) await patchQueueRow(queueId, { status: 'failed', last_error: msg });
        return sendJson(res, 502, { error: msg });
      }

      if (queueId) {
        await patchQueueRow(queueId, { status: 'uploading', last_error: null });
      }
      return sendJson(res, 200, { ok: true, uploadUrl, privacyStatus });
    }

    // ── YOUTUBE: COMPLETE UPLOAD (record ID + optional thumbnail & first comment) ──
    if (action === 'youtube-complete') {
      const queueId = String(body?.queueId || '').trim();
      const videoId = String(body?.videoId || '').trim();
      if (!videoId) return sendJson(res, 400, { error: 'Brak videoId.' });
      const { tok } = await ensureYouTubeToken();
      const warnings = [];

      // Optional PNG/JPG thumbnail fetched from odlotek-media
      if (body?.thumbPath) {
        try {
          const signedThumb = await createSignedDownloadUrl(body.thumbPath, 300);
          const tRes = await fetch(signedThumb);
          if (tRes.ok) {
            const buf = Buffer.from(await tRes.arrayBuffer());
            const ct = tRes.headers.get('content-type') || 'image/png';
            const setRes = await fetch(
              `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${tok.accessToken}`,
                  'Content-Type': ct,
                },
                body: buf,
              }
            );
            if (!setRes.ok) {
              const ej = /** @type {any} */ (await setRes.json()).catch(() => ({}));
              warnings.push(`Miniatura: ${ej?.error?.message || `HTTP ${setRes.status}`}`);
            }
          }
        } catch (e) {
          warnings.push(`Miniatura: ${e?.message || 'błąd'}`);
        }
      }

      // Optional first comment
      if (body?.postComment && String(body?.pinnedComment || '').trim()) {
        try {
          const cRes = await fetch(
            'https://www.googleapis.com/youtube/v3/commentThreads?part=snippet',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${tok.accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                snippet: {
                  videoId,
                  topLevelComment: {
                    snippet: { textOriginal: String(body.pinnedComment).trim().slice(0, 1500) },
                  },
                },
              }),
            }
          );
          if (!cRes.ok) {
            const ej = /** @type {any} */ (await cRes.json()).catch(() => ({}));
            warnings.push(`Komentarz: ${ej?.error?.message || `HTTP ${cRes.status}`}`);
          }
        } catch (e) {
          warnings.push(`Komentarz: ${e?.message || 'błąd'}`);
        }
      }

      const visibility = body?.visibility === 'public' ? 'public' : body?.visibility || 'private';
      const remoteUrl = `https://studio.youtube.com/video/${encodeURIComponent(videoId)}/edit`;
      if (queueId) {
        await patchQueueRow(queueId, {
          status: visibility === 'public' ? 'published' : 'sent_draft',
          remote_id: videoId,
          remote_url: remoteUrl,
          last_error: warnings.length > 0 ? warnings.join(' • ') : null,
        });
      }
      return sendJson(res, 200, { ok: true, videoId, remoteUrl, warnings });
    }

    // ── YOUTUBE: UPDATE TITLE / DESCRIPTION / TAGS / PRIVACY ON EXISTING VIDEO ──
    if (action === 'youtube-update-meta') {
      const videoId = String(body?.videoId || '').trim();
      const queueId = String(body?.queueId || '').trim();
      if (!videoId) return sendJson(res, 400, { error: 'Brak videoId.' });
      const { tok } = await ensureYouTubeToken();
      if (!hasPublishScope('youtube', tok.scope)) {
        return sendJson(res, 403, { error: 'Brak uprawnień zapisu YouTube (połącz pełny dostęp).' });
      }
      const tags = String(body?.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 35);
      const updRes = await fetch(
        'https://www.googleapis.com/youtube/v3/videos?part=snippet,status',
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${tok.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            id: videoId,
            snippet: {
              title: String(body?.title || '').trim().slice(0, 100),
              description: String(body?.caption || '').slice(0, 5000),
              tags,
              categoryId: '23',
            },
            status: {
              privacyStatus:
                body?.visibility === 'public' || body?.visibility === 'unlisted'
                  ? body.visibility
                  : 'private',
              selfDeclaredMadeForKids: false,
            },
          }),
        }
      );
      const updJson = /** @type {any} */ (await updRes.json()).catch(() => ({}));
      if (!updRes.ok) {
        return sendJson(res, 502, {
          error: updJson?.error?.message || `YouTube update HTTP ${updRes.status}`,
        });
      }
      if (queueId) {
        await patchQueueRow(queueId, {
          status: body?.visibility === 'public' ? 'published' : 'sent_draft',
          last_error: null,
        });
      }
      return sendJson(res, 200, { ok: true, videoId });
    }

    // ── TIKTOK: SEND VIDEO TO CREATOR INBOX AS DRAFT (safe, works in unaudited apps!) ──
    if (action === 'tiktok-draft') {
      const queueId = String(body?.queueId || '').trim();
      const mediaPath = String(body?.mediaPath || '').trim();
      if (!mediaPath) {
        return sendJson(res, 400, { error: 'Najpierw podepnij plik MP4 do tego wpisu.' });
      }
      const { tok } = await ensureTikTokToken();
      if (!hasPublishScope('tiktok', tok.scope)) {
        return sendJson(res, 403, {
          error: 'Konto TikTok ma teraz tylko statystyki. Kliknij „Połącz pełny dostęp” (video.upload).',
        });
      }
      const { mediaPath: trustedMediaPath, mediaSizeBytes } = await getQueueMediaForTikTok(queueId, mediaPath);
      const chunkSize = 5 * 1024 * 1024;
      const totalChunkCount = Math.ceil(mediaSizeBytes / chunkSize);
      const ttRes = await fetch(
        'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tok.accessToken}`,
            'Content-Type': 'application/json; charset=UTF-8',
          },
          body: JSON.stringify({
            source_info: {
              source: 'FILE_UPLOAD',
              video_size: mediaSizeBytes,
              chunk_size: chunkSize,
              total_chunk_count: totalChunkCount,
            },
          }),
        }
      );
      const ttJson = /** @type {any} */ (await ttRes.json()).catch(() => ({}));
      const errCode = ttJson?.error?.code;
      if (!ttRes.ok || (errCode && errCode !== 'ok')) {
        const msg =
          ttJson?.error?.message ||
          errCode ||
          `TikTok upload HTTP ${ttRes.status}`;
        if (queueId) await patchQueueRow(queueId, { status: 'failed', last_error: msg });
        return sendJson(res, 502, { error: msg });
      }

      const publishId = ttJson?.data?.publish_id || '';
      const uploadUrl = ttJson?.data?.upload_url || '';
      if (!uploadUrl) {
        const msg = 'TikTok nie zwrócił bezpiecznego adresu do wysłania MP4.';
        if (queueId) await patchQueueRow(queueId, { status: 'failed', last_error: msg });
        return sendJson(res, 502, { error: msg });
      }

      try {
        await patchQueueRow(queueId, { status: 'uploading', last_error: null });
        const signedVideoUrl = await createSignedDownloadUrl(trustedMediaPath, 1200);
        await uploadStoredVideoToTikTok(uploadUrl, signedVideoUrl, mediaSizeBytes);
      } catch (err) {
        const msg = err?.message || 'Wysyłka MP4 do TikToka nie powiodła się.';
        await patchQueueRow(queueId, { status: 'failed', last_error: msg });
        return sendJson(res, 502, { error: msg });
      }

      await patchQueueRow(queueId, {
        status: 'sent_draft',
        remote_id: publishId || null,
        last_error: null,
      });
      return sendJson(res, 200, {
        ok: true,
        publishId,
        note: 'Wideo wysłane do skrzynki TikToka jako SZKIC (otwórz powiadomienie w aplikacji TikTok).',
      });
    }

    // ── INSTAGRAM REELS: CREATE MEDIA CONTAINER ──
    if (action === 'instagram-reel') {
      const queueId = String(body?.queueId || '').trim();
      const mediaPath = String(body?.mediaPath || '').trim();
      if (!mediaPath) {
        return sendJson(res, 400, { error: 'Najpierw podepnij plik MP4 (9:16) do tego wpisu.' });
      }
      const { row, tok } = await loadAccountWithToken('instagram');
      const igUserId = tok.igUserId || row.external_id;
      if (!igUserId) {
        return sendJson(res, 400, { error: 'Brak ID konta Instagram. Połącz konto ponownie.' });
      }
      if (!hasPublishScope('instagram', tok.scope)) {
        return sendJson(res, 403, {
          error: 'Konto Instagram ma tylko statystyki. Kliknij „Połącz pełny dostęp” (instagram_content_publish).',
        });
      }

      const videoUrl = await createSignedDownloadUrl(mediaPath, 1800);
      const params = new URLSearchParams({
        media_type: 'REELS',
        video_url: videoUrl,
        caption: String(body?.caption || '').slice(0, 2200),
        share_to_feed: 'true',
        access_token: tok.accessToken,
      });
      if (body?.thumbPath) {
        const coverUrl = await createSignedDownloadUrl(body.thumbPath, 1800);
        params.set('cover_url', coverUrl);
      }

      const cRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        }
      );
      const cJson = /** @type {any} */ (await cRes.json()).catch(() => ({}));
      if (!cRes.ok || !cJson?.id) {
        const msg = cJson?.error?.message || `Instagram container HTTP ${cRes.status}`;
        if (queueId) await patchQueueRow(queueId, { status: 'failed', last_error: msg });
        return sendJson(res, 502, { error: msg });
      }
      if (queueId) {
        await patchQueueRow(queueId, {
          status: 'uploading',
          remote_id: cJson.id,
          last_error: null,
        });
      }
      return sendJson(res, 200, { ok: true, containerId: cJson.id });
    }

    // ── INSTAGRAM REELS: POLL CONTAINER STATUS ──
    if (action === 'instagram-status') {
      const containerId = String(body?.containerId || '').trim();
      if (!containerId) return sendJson(res, 400, { error: 'Brak containerId.' });
      const { tok } = await loadAccountWithToken('instagram');
      const sRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(containerId)}?fields=status_code,status&access_token=${encodeURIComponent(tok.accessToken)}`
      );
      const sJson = /** @type {any} */ (await sRes.json()).catch(() => ({}));
      if (!sRes.ok) {
        return sendJson(res, 502, { error: sJson?.error?.message || `IG status HTTP ${sRes.status}` });
      }
      return sendJson(res, 200, {
        ok: true,
        statusCode: sJson.status_code || 'UNKNOWN',
        detail: sJson.status || '',
      });
    }

    // ── INSTAGRAM REELS: PUBLISH READY CONTAINER ──
    if (action === 'instagram-publish') {
      const queueId = String(body?.queueId || '').trim();
      const containerId = String(body?.containerId || '').trim();
      if (!containerId) return sendJson(res, 400, { error: 'Brak containerId.' });
      const { row, tok } = await loadAccountWithToken('instagram');
      const igUserId = tok.igUserId || row.external_id;

      const pParams = new URLSearchParams({
        creation_id: containerId,
        access_token: tok.accessToken,
      });
      const pRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: pParams.toString(),
        }
      );
      const pJson = /** @type {any} */ (await pRes.json()).catch(() => ({}));
      if (!pRes.ok || !pJson?.id) {
        const msg = pJson?.error?.message || `IG publish HTTP ${pRes.status}`;
        if (queueId) await patchQueueRow(queueId, { status: 'failed', last_error: msg });
        return sendJson(res, 502, { error: msg });
      }

      // Optional first comment
      const warnings = [];
      if (body?.postComment && String(body?.pinnedComment || '').trim()) {
        try {
          const cmParams = new URLSearchParams({
            message: String(body.pinnedComment).trim().slice(0, 1500),
            access_token: tok.accessToken,
          });
          const cmRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(pJson.id)}/comments`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: cmParams.toString(),
            }
          );
          if (!cmRes.ok) {
            const ej = /** @type {any} */ (await cmRes.json()).catch(() => ({}));
            warnings.push(`Komentarz: ${ej?.error?.message || `HTTP ${cmRes.status}`}`);
          }
        } catch (e) {
          warnings.push(`Komentarz: ${e?.message || 'błąd'}`);
        }
      }

      const permalinkRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(pJson.id)}?fields=permalink&access_token=${encodeURIComponent(tok.accessToken)}`
      ).catch(() => null);
      const permJson = permalinkRes ? await permalinkRes.json().catch(() => ({})) : {};
      const remoteUrl = permJson?.permalink || 'https://www.instagram.com/odlotek_yt/';

      if (queueId) {
        await patchQueueRow(queueId, {
          status: 'published',
          remote_id: pJson.id,
          remote_url: remoteUrl,
          last_error: warnings.length > 0 ? warnings.join(' • ') : null,
        });
      }
      return sendJson(res, 200, { ok: true, mediaId: pJson.id, remoteUrl, warnings });
    }

    return sendJson(res, 400, { error: `Nieznana akcja: ${action}` });
  } catch (err) {
    console.error(`api/admin/publish error (${action}):`, err?.message);
    return sendJson(res, 500, { error: err?.message || 'Błąd serwera publikacji.' });
  }
}
