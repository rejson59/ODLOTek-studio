import type { BrandingConfig } from '../types/studio';

export const SITE_URL = 'https://odlotek.vercel.app';
export const SITE_DOMAIN = 'odlotek.vercel.app';

export const DEFAULT_YOUTUBE_HANDLE = '@ODLOTek-yt';
export const DEFAULT_TIKTOK_HANDLE = '@rejson059';
export const DEFAULT_INSTAGRAM_HANDLE = '@odlotek_yt';

/** Temporary TikTok handle that can be renamed starting 12 December 2026 */
export const TEMP_TIKTOK_HANDLE = '@rejson059';
export const TIKTOK_RENAME_DATE_ISO = '2026-12-12';
export const TIKTOK_SUGGESTED_HANDLE = '@odlotek_yt';

export function normalizeHandle(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/^https?:\/\/(www\.)?(youtube\.com|tiktok\.com|instagram\.com)\//i, '')
    .replace(/\/.*$/, '')
    .replace(/\s+/g, '');
  if (!cleaned) return fallback;
  return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
}

export function stripAt(handle: string): string {
  return handle.replace(/^@+/, '');
}

export interface SocialLinkItem {
  id: 'youtube' | 'tiktok' | 'instagram';
  label: string;
  handle: string;
  url: string;
  uploadUrl: string;
  accent: string;
}

export interface ResolvedSocials {
  youtube: SocialLinkItem;
  tiktok: SocialLinkItem;
  instagram: SocialLinkItem;
  list: [SocialLinkItem, SocialLinkItem, SocialLinkItem];
  isTempTikTok: boolean;
}

export function getSocials(branding?: Partial<BrandingConfig>): ResolvedSocials {
  const yt = normalizeHandle(branding?.youtubeHandle, DEFAULT_YOUTUBE_HANDLE);
  const tt = normalizeHandle(branding?.tiktokHandle, DEFAULT_TIKTOK_HANDLE);
  const ig = normalizeHandle(branding?.instagramHandle, DEFAULT_INSTAGRAM_HANDLE);

  const youtube: SocialLinkItem = {
    id: 'youtube',
    label: 'YouTube',
    handle: yt,
    url: `https://www.youtube.com/${yt}`,
    uploadUrl: 'https://studio.youtube.com/',
    accent: '#ff3d1f',
  };
  const tiktok: SocialLinkItem = {
    id: 'tiktok',
    label: 'TikTok',
    handle: tt,
    url: `https://www.tiktok.com/${tt}`,
    uploadUrl: 'https://www.tiktok.com/tiktokstudio/upload',
    accent: '#00f2ea',
  };
  const instagram: SocialLinkItem = {
    id: 'instagram',
    label: 'Instagram',
    handle: ig,
    url: `https://www.instagram.com/${stripAt(ig)}/`,
    uploadUrl: 'https://www.instagram.com/',
    accent: '#e1306c',
  };

  return {
    youtube,
    tiktok,
    instagram,
    list: [youtube, tiktok, instagram],
    isTempTikTok: tt.toLowerCase() === TEMP_TIKTOK_HANDLE.toLowerCase(),
  };
}

/** Local calendar day difference from today to 2026-12-12 (>0 = days remaining, 0 = TODAY, <0 = overdue) */
export function getDaysUntilTikTokRename(now: Date = new Date()): number {
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = TIKTOK_RENAME_DATE_ISO.split('-').map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export function formatLocalDateIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
