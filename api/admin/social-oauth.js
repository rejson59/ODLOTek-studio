import { verifySessionAsync } from '../_lib/auth.js';
import {
  createOAuthState,
  createPkcePair,
  decryptSecretJson,
  encryptSecretJson,
  verifyOAuthState,
} from '../_lib/crypto.js';
import { isSupabaseConfigured, supabaseRest } from '../_lib/supabase.js';
import {
  getOAuthAppConfig,
  getOAuthCallbackUrl,
  PLATFORMS,
  syncInstagramAccount,
  syncTikTokAccount,
  syncYouTubeAccount,
} from '../_lib/socialSync.js';

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

function panelErr(res, platform, code, detail = '') {
  const qs = new URLSearchParams({ oauth_error: code, platform });
  if (detail) qs.set('detail', String(detail).slice(0, 180));
  return redirect(res, `/panel?${qs.toString()}`);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end('Method not allowed');
    return;
  }

  const url = new URL(req.url || '/', 'https://odlotek.vercel.app');
  const action = url.searchParams.get('action') || 'start';
  const platform = url.searchParams.get('platform') || '';

  if (!PLATFORMS.includes(platform)) {
    return panelErr(res, 'youtube', 'bad_platform');
  }

  // Require active owner session cookie for BOTH start and callback (SameSite=Lax allows top-level OAuth redirects!)
  if (!(await verifySessionAsync(req))) {
    return redirect(res, '/panel?oauth_error=unauthorized');
  }

  if (!isSupabaseConfigured()) {
    return panelErr(res, platform, 'no_db');
  }

  const redirectUri = getOAuthCallbackUrl(req, platform);

  // ============================================================
  // START OAUTH REDIRECT (mode=publish default for full control; mode=read for stats only)
  // ============================================================
  const mode = url.searchParams.get('mode') === 'read' ? 'read' : 'publish';
  const appCfg = await getOAuthAppConfig(true);

  if (action === 'start') {
    if (platform === 'youtube') {
      const clientId = appCfg.youtubeClientId;
      if (!clientId || !appCfg.youtubeClientSecret) {
        return panelErr(res, 'youtube', 'missing_env');
      }
      const pkce = createPkcePair();
      const state = createOAuthState({ platform: 'youtube', mode, verifier: pkce.verifier });
      const ytScope =
        mode === 'read'
          ? 'https://www.googleapis.com/auth/youtube.readonly'
          : [
              'https://www.googleapis.com/auth/youtube.readonly',
              'https://www.googleapis.com/auth/youtube.upload',
              'https://www.googleapis.com/auth/youtube.force-ssl',
            ].join(' ');
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: ytScope,
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        code_challenge: pkce.challenge,
        code_challenge_method: 'S256',
        state,
      });
      return redirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
    }

    if (platform === 'tiktok') {
      const clientKey = appCfg.tiktokClientKey;
      if (!clientKey || !appCfg.tiktokClientSecret) {
        return panelErr(res, 'tiktok', 'missing_env');
      }
      const pkce = createPkcePair();
      const state = createOAuthState({ platform: 'tiktok', verifier: pkce.verifier, mode });
      const ttScope =
        mode === 'read'
          ? 'user.info.basic,user.info.profile,user.info.stats,video.list'
          : 'user.info.basic,user.info.profile,user.info.stats,video.list,video.upload';
      const params = new URLSearchParams({
        client_key: clientKey,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: ttScope,
        code_challenge: pkce.challenge,
        code_challenge_method: 'S256',
        state,
      });
      return redirect(res, `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`);
    }

    if (platform === 'instagram') {
      const appId = appCfg.metaAppId;
      if (!appId || !appCfg.metaAppSecret) {
        return panelErr(res, 'instagram', 'missing_env');
      }
      const state = createOAuthState({ platform: 'instagram', mode });
      const igScope =
        mode === 'read'
          ? 'instagram_basic,instagram_manage_insights,pages_show_list'
          : 'instagram_basic,instagram_manage_insights,pages_show_list,instagram_content_publish,instagram_manage_comments';
      const params = new URLSearchParams({
        client_id: appId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: igScope,
        state,
      });
      return redirect(res, `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`);
    }
  }

  // ============================================================
  // OAUTH CALLBACK → TOKEN EXCHANGE + ENCRYPTED SAVE + INITIAL SYNC
  // ============================================================
  if (action === 'callback') {
    const providerErr = url.searchParams.get('error');
    if (providerErr) {
      return panelErr(
        res,
        platform,
        'denied',
        url.searchParams.get('error_description') || providerErr
      );
    }

    const code = url.searchParams.get('code') || '';
    const stateRaw = url.searchParams.get('state') || '';
    const state = verifyOAuthState(stateRaw, platform);
    if (!code || !state) {
      return panelErr(res, platform, 'invalid_state');
    }

    try {
      if (platform === 'youtube') {
        const params = new URLSearchParams({
          code,
          client_id: appCfg.youtubeClientId,
          client_secret: appCfg.youtubeClientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        });
        if (state.verifier) params.set('code_verifier', String(state.verifier));
        const tokRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        });
        const tok = /** @type {any} */ (await tokRes.json());
        if (!tokRes.ok || !tok.access_token) {
          throw new Error(tok?.error_description || tok?.error || 'Błąd wymiany tokena Google');
        }

        // Preserve earlier refreshToken if Google omitted it on re-consent
        const prev = await supabaseRest('odlotek_social_accounts?platform=eq.youtube&limit=1');
        const prevTok = prev.data?.[0]?.token_enc ? decryptSecretJson(prev.data[0].token_enc) : null;
        const tokenEnc = encryptSecretJson({
          accessToken: tok.access_token,
          refreshToken: tok.refresh_token || prevTok?.refreshToken || null,
          expiresAt: Date.now() + Number(tok.expires_in || 3600) * 1000,
          scope: tok.scope || '',
        });

        await supabaseRest('odlotek_social_accounts?on_conflict=platform', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: [{
            platform: 'youtube',
            status: 'connected',
            handle: prev.data?.[0]?.handle || '@ODLOTek-yt',
            token_enc: tokenEnc,
            last_error: null,
            updated_at: new Date().toISOString(),
          }],
        });

        await syncYouTubeAccount();
        return redirect(res, '/panel?connected=youtube');
      }

      if (platform === 'tiktok') {
        const params = new URLSearchParams({
          client_key: appCfg.tiktokClientKey,
          client_secret: appCfg.tiktokClientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code_verifier: state.verifier || '',
        });
        const tokRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        });
        const tok = /** @type {any} */ (await tokRes.json());
        if (!tokRes.ok || !tok.access_token) {
          throw new Error(tok?.error_description || tok?.error || 'Błąd wymiany tokena TikTok');
        }

        const prev = await supabaseRest('odlotek_social_accounts?platform=eq.tiktok&limit=1');
        const tokenEnc = encryptSecretJson({
          accessToken: tok.access_token,
          refreshToken: tok.refresh_token || null,
          openId: tok.open_id || null,
          expiresAt: Date.now() + Number(tok.expires_in || 86400) * 1000,
          scope: tok.scope || '',
        });

        await supabaseRest('odlotek_social_accounts?on_conflict=platform', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: [{
            platform: 'tiktok',
            status: 'connected',
            handle: prev.data?.[0]?.handle || '@rejson059',
            external_id: tok.open_id || null,
            token_enc: tokenEnc,
            last_error: null,
            updated_at: new Date().toISOString(),
          }],
        });

        await syncTikTokAccount();
        return redirect(res, '/panel?connected=tiktok');
      }

      if (platform === 'instagram') {
        const appId = appCfg.metaAppId;
        const appSecret = appCfg.metaAppSecret;
        const exUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
        exUrl.searchParams.set('client_id', appId);
        exUrl.searchParams.set('client_secret', appSecret);
        exUrl.searchParams.set('redirect_uri', redirectUri);
        exUrl.searchParams.set('code', code);

        const shortRes = await fetch(exUrl.toString());
        const shortTok = /** @type {any} */ (await shortRes.json());
        if (!shortRes.ok || !shortTok.access_token) {
          throw new Error(shortTok?.error?.message || 'Błąd wymiany tokena Meta');
        }

        // Exchange short-lived user token for 60-day long-lived token
        const llUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
        llUrl.searchParams.set('grant_type', 'fb_exchange_token');
        llUrl.searchParams.set('client_id', appId);
        llUrl.searchParams.set('client_secret', appSecret);
        llUrl.searchParams.set('fb_exchange_token', shortTok.access_token);

        const llRes = await fetch(llUrl.toString());
        const llTok = /** @type {any} */ (await llRes.json()).catch(() => ({}));
        const accessToken = llTok.access_token || shortTok.access_token;
        const expiresIn = Number(llTok.expires_in || shortTok.expires_in || 5_184_000);

        // Locate connected Instagram Business / Creator account linked to user's Facebook Page
        const pagesRes = await fetch(
          `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,instagram_business_account&access_token=${encodeURIComponent(accessToken)}`
        );
        const pagesJson = /** @type {any} */ (await pagesRes.json());
        const linkedPage = (pagesJson?.data || []).find((p) => p?.instagram_business_account?.id);
        const igUserId = linkedPage?.instagram_business_account?.id;
        if (!igUserId) {
          throw new Error(
            'Nie znaleziono konta Instagram (Twórcy/Firmowego) połączonego ze stroną na Facebooku.'
          );
        }

        const prev = await supabaseRest('odlotek_social_accounts?platform=eq.instagram&limit=1');
        // Record granted Meta permissions so /panel knows if Reels publish is authorized
        let grantedScope =
          state.mode === 'read'
            ? 'instagram_basic,instagram_manage_insights,pages_show_list'
            : 'instagram_basic,instagram_manage_insights,pages_show_list,instagram_content_publish';
        try {
          const permRes = await fetch(
            `https://graph.facebook.com/v21.0/me/permissions?access_token=${encodeURIComponent(accessToken)}`
          );
          const permJson = /** @type {any} */ (await permRes.json());
          if (Array.isArray(permJson?.data)) {
            const list = permJson.data
              .filter((p) => p?.status === 'granted' && p?.permission)
              .map((p) => p.permission);
            if (list.length > 0) grantedScope = list.join(',');
          }
        } catch {}

        const tokenEnc = encryptSecretJson({
          accessToken,
          igUserId,
          expiresAt: Date.now() + expiresIn * 1000,
          scope: grantedScope,
        });

        await supabaseRest('odlotek_social_accounts?on_conflict=platform', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: [{
            platform: 'instagram',
            status: 'connected',
            handle: prev.data?.[0]?.handle || '@odlotek_yt',
            external_id: igUserId,
            token_enc: tokenEnc,
            last_error: null,
            updated_at: new Date().toISOString(),
          }],
        });

        await syncInstagramAccount();
        return redirect(res, '/panel?connected=instagram');
      }
    } catch (err) {
      console.error(`OAuth callback error (${platform}):`, err?.message);
      return panelErr(res, platform, 'exchange_failed', err?.message);
    }
  }

  return redirect(res, '/panel');
}
