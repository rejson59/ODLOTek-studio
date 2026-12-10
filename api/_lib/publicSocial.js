// Publiczne dane z TikToka i Instagrama — bez logowania, bez OAuth, bez tokenów.
//
// Po co to jest: w panelu ręczna „synchronizacja” TT/IG wymaga kluczy i zgód,
// które się psują. Ten moduł czyta to, co i tak widzi każdy odwiedzający:
//  - TikTok: publiczny licznik w stronie profilu (`SIGI_STATE` / `__UNIVERSAL_DATA`),
//  - Instagram: meta tagi profilu (`og:description`) i JSON osadzonej strony.
// Jeśli serwis zmieni format, wynik jest po prostu pusty — nic się nie wywala,
// a wpisy można wtedy dopisać ręką (patrz `manualVideo` poniżej).

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36';

/** Wspólny `fetch` z limitem czasu — bez tego jeden wolny serwis wiesza całe API. */
async function fetchText(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.8',
        'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 12,3 tys. / 1,2 mln → liczba. TikTok podaje to w polskim UI. */
export function parseCompactNumber(raw) {
  // „1 234” = tysiące (spacja), „12,3” = dziesiętne (przecinek). Kolejność ma znaczenie!
  const s = String(raw ?? '').trim().toLowerCase().replace(/\s/g, '').replace(/,/g, '.');
  if (!s) return 0;
  const m = /^(\d+(?:\.\d+)?)(tys\.?|tyś\.?|k|mln|m|mld|b)?\.?$/.exec(s);
  if (!m) return 0;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return 0;
  const unit = (m[2] || '').replace(/\.$/, '');
  const mult = { tys: 1e3, 'tyś': 1e3, k: 1e3, mln: 1e6, m: 1e6, mld: 1e9, b: 1e9 }[unit];
  return Math.round(n * (mult || 1));
}

/** Zamienia wpis „1 234 obserwujących” / „12,3 tys. polubień” na liczbę. */
function numberFromLabel(text, label) {
  const m = new RegExp(`([\\d.,]+\\s*(?:tys|tyś|k|mln|mld|m|b)?)\\s*(?:${label})`, 'i').exec(text || '');
  return m ? parseCompactNumber(m[1]) : 0;
}

/**
 * TikTok: profil publiczny. Metryki siedzą w JSON-ie strony.
 * Zwraca `null`, gdy TikTok serwuje ścianę logowania albo zmienił format.
 */
export async function scrapeTikTokProfile(handle) {
  const clean = String(handle ?? '').trim().replace(/^@+/, '');
  if (!/^[\w.]{2,32}$/.test(clean)) return null;
  const html = await fetchText(`https://www.tiktok.com/@${encodeURIComponent(clean)}`);
  if (!html) return null;

  let stats = null;
  const jsonMatch = /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/.exec(html)
    || /<script id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      const user = parsed?.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo?.stats
        || parsed?.UserModule?.stats
        || null;
      if (user) {
        stats = {
          followers: Number(user.followerCount) || 0,
          likes: Number(user.heartCount || user.heart || 0) || 0,
          videos: Number(user.videoCount) || 0,
        };
      }
    } catch {
      /* JSON bywa ucięty — schodzimy na meta tagi niżej */
    }
  }

  if (!stats) {
    const desc = /<meta[^>]+name="description"[^>]+content="([^"]*)"/i.exec(html)?.[1] || '';
    const followers = numberFromLabel(desc, 'obserwujących|followers|obserwujących');
    const likes = numberFromLabel(desc, 'polubień|likes|polubień');
    if (followers || likes) stats = { followers, likes, videos: 0 };
  }

  if (!stats) return null;
  return {
    platform: 'tiktok',
    handle: `@${clean}`,
    followers: stats.followers,
    likes: stats.likes,
    videoCount: stats.videos,
    url: `https://www.tiktok.com/@${clean}`,
  };
}

/**
 * Instagram: publiczny profil. `og:description` zawiera
 * „1 234 obserwujących, 56 obserwowanych, 78 postów”.
 * Instagram coraz częściej wymaga logowania — wtedy `null` (bez błędu).
 */
export async function scrapeInstagramProfile(handle) {
  const clean = String(handle ?? '').trim().replace(/^@+/, '');
  if (!/^[\w.]{2,30}$/.test(clean)) return null;
  const html = await fetchText(`https://www.instagram.com/${encodeURIComponent(clean)}/`);
  if (!html) return null;

  const desc = /<meta[^>]+property="og:description"[^>]+content="([^"]*)"/i.exec(html)?.[1]
    || /<meta[^>]+name="description"[^>]+content="([^"]*)"/i.exec(html)?.[1]
    || '';
  if (!desc) return null;

  const followers = numberFromLabel(desc, 'obserwujących|followers|obserwujących');
  const posts = numberFromLabel(desc, 'postów|posts|posty');
  if (!followers && !posts) return null;
  return {
    platform: 'instagram',
    handle: `@${clean}`,
    followers,
    likes: 0,
    videoCount: posts,
    url: `https://www.instagram.com/${clean}/`,
  };
}

/**
 * Wpis dodany ręcznie — jedyny pewny sposób na pojedynczy film, gdy scraper
 * nie ma do niego dostępu. Kształt zgodny z `odlotek_social_videos`.
 */
export function manualVideo({ platform, url, title, thumbnailUrl = null, publishedAt = null }) {
  const id = String(url ?? '').trim();
  if (!/^https:\/\//.test(id)) return null;
  return {
    id: `${platform}:manual:${id.replace(/[^a-zA-Z0-9]/g, '').slice(-24)}`,
    platform,
    external_id: id.slice(-64),
    title: String(title ?? 'Film').slice(0, 200),
    url: id,
    thumbnail_url: /^https:\/\//.test(String(thumbnailUrl ?? '')) ? thumbnailUrl : null,
    published_at: publishedAt || null,
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    duration_sec: null,
    source: 'manual',
  };
}
