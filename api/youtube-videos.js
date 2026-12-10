// Publiczna lista odcinków z YouTube dla strony głównej (sekcja „Zobacz odcinki").
//
// Źródło danych: tabela `odlotek_social_videos`, którą wypełnia synchronizacja
// z YouTube (api/_lib/socialSync.js). To te same tytuły i miniaturki, które
// widz widzi na YouTube — wcześniej strona rysowała własny kadr ze studia
// i linkowała na sztywno do jednego filmu.
//
// Gdyby baza była pusta lub nieosiągalna, sięgamy po publiczny kanał RSS.
// Dzięki temu sekcja nie znika po cichu.

import { sendJson } from './_lib/auth.js';
import { isSupabaseConfigured, supabaseRest } from './_lib/supabase.js';

const DEFAULT_HANDLE = 'odlotek-yt';
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_VIDEOS = 12;

/** Cache w pamięci instancji lambdy — chroni bazę i YouTube przed każdym wejściem. */
let cache = { at: 0, payload: null };

function decodeEntities(str) {
  return String(str ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .trim();
}

function stripTags(str) {
  return String(str ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Miniatura w rozmiarze, który da się pokazać na stronie.
 * YouTube trzyma ten sam obrazek w kilku rozmiarach; `hqdefault` (480×360)
 * istnieje dla KAŻDEGO filmu i przy `object-cover` w kadrze 16:9 wychodzi
 * dokładnie to, co widać na YouTube. `maxresdefault` bywa zastępczym szarym
 * obrazkiem, więc go nie używamy.
 */
function betterThumbnail(videoId, fallback) {
  if (/^[\w-]{6,20}$/.test(videoId)) return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return /^https:\/\//.test(String(fallback ?? '')) ? fallback : null;
}

/** Wyciąga listę filmów z XML-a kanału YouTube (format stabilny od lat). */
export function parseYouTubeFeed(xml) {
  const entries = String(xml ?? '').split('<entry>').slice(1);
  const videos = [];
  for (const entry of entries) {
    const id = /<yt:videoId>([\w-]{6,20})<\/yt:videoId>/.exec(entry)?.[1];
    const title = /<title>([\s\S]*?)<\/title>/.exec(entry)?.[1];
    const published = /<published>([\s\S]*?)<\/published>/.exec(entry)?.[1];
    if (!id) continue;
    const cleanTitle = decodeEntities(stripTags(title));
    if (!cleanTitle) continue;
    videos.push({
      id,
      title: cleanTitle.slice(0, 200),
      url: `https://www.youtube.com/watch?v=${id}`,
      thumbnailUrl: betterThumbnail(id, null),
      publishedAt: published || null,
    });
  }
  return videos;
}

async function fetchFromDatabase() {
  if (!isSupabaseConfigured()) return [];
  const { data } = await supabaseRest(
    `odlotek_social_videos?select=external_id,title,url,thumbnail_url,published_at&platform=eq.youtube&order=published_at.desc.nullslast&limit=${MAX_VIDEOS}`
  );
  const rows = Array.isArray(data) ? data : [];
  return rows
    .map((row) => {
      const id = String(row?.external_id ?? '').trim();
      const title = stripTags(decodeEntities(row?.title));
      if (!id || !title) return null;
      return {
        id,
        title: title.slice(0, 200),
        url: `https://www.youtube.com/watch?v=${id}`,
        thumbnailUrl: betterThumbnail(id, row?.thumbnail_url),
        publishedAt: row?.published_at || null,
      };
    })
    .filter(Boolean);
}

async function fetchFromFeed() {
  const handle = (process.env.YOUTUBE_CHANNEL_HANDLE || DEFAULT_HANDLE).replace(/^@+/, '');
  const channelId = process.env.YOUTUBE_CHANNEL_ID || '';
  const feedUrl = channelId
    ? `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`
    : `https://www.youtube.com/feeds/videos.xml?user=${encodeURIComponent(handle)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(feedUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'ODLOTek-site/1.0 (+https://odlotek.vercel.app)' },
    });
    if (!upstream.ok) return [];
    return parseYouTubeFeed(await upstream.text()).slice(0, MAX_VIDEOS);
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const headers = { 'X-Robots-Tag': 'noindex, nofollow' };
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, headers);
  }

  const now = Date.now();
  if (cache.payload && now - cache.at < CACHE_TTL_MS) {
    return sendJson(res, 200, { ...cache.payload, cached: true }, { ...headers, 'Cache-Control': 'public, max-age=300, s-maxage=600' });
  }

  let videos = [];
  try {
    videos = await fetchFromDatabase();
  } catch (err) {
    console.error('YouTube videos (db):', err?.message);
  }
  if (videos.length === 0) {
    try {
      videos = await fetchFromFeed();
    } catch (err) {
      console.error('YouTube videos (feed):', err?.message);
    }
  }

  if (videos.length === 0) {
    // Awaria źródła nie może wywalić sekcji — oddajemy ostatnią znaną listę.
    if (cache.payload) return sendJson(res, 200, { ...cache.payload, stale: true }, headers);
    return sendJson(res, 200, { videos: [], configured: false }, headers);
  }

  const payload = { videos, configured: true, fetchedAt: new Date().toISOString() };
  cache = { at: now, payload };
  return sendJson(res, 200, payload, { ...headers, 'Cache-Control': 'public, max-age=300, s-maxage=600' });
}
