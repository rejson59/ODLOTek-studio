import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Heart,
  HelpCircle,
  Inbox,
  Instagram,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  LogOut,
  MessageCircle,
  MoreVertical,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  TrendingUp,
  Unlink,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import { DEFAULT_BRANDING } from '../data/presets';
import { getSocials } from '../data/socials';
import type { BrandingConfig } from '../types/studio';
import { TikTokRenameReminder } from './TikTokRenameReminder';
import { ChangePasswordModal } from './ChangePasswordModal';
import { TemplatesKit } from './TemplatesKit';
import { PublishHubTab } from './PublishHubTab';
import { OAuthConnectModal, type OAuthMaskedMap } from './OAuthConnectModal';
import { useConfirm } from './ConfirmDialog';

type PlatformId = 'youtube' | 'tiktok' | 'instagram';

interface PanelAccount {
  platform: PlatformId;
  status: 'disconnected' | 'connected' | 'manual' | 'error';
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  externalId: string | null;
  hasOAuthToken: boolean;
  followers: number;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  videoCount: number;
  lastSyncAt: string | null;
  lastSyncSource: string | null;
  lastError: string | null;
}

interface PanelSnapshot {
  platform: PlatformId;
  date: string;
  followers: number;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  videoCount: number;
  source: string;
}

interface PanelVideo {
  id: string;
  platform: PlatformId;
  externalId: string | null;
  episodeKey: string | null;
  title: string;
  url: string | null;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  durationSec: number | null;
  source: string;
  updatedAt: string | null;
}

interface StudioEpisodeLite {
  id: string;
  title: string;
  aspectRatio: string;
  sceneCount: number;
  recordedCount: number;
}

interface PanelPayload {
  accounts: PanelAccount[];
  totals: {
    views: number;
    followers: number;
    likes: number;
    comments: number;
    videoCount: number;
  };
  deltas: {
    vsDate: string;
    views: number;
    followers: number;
    likes: number;
  } | null;
  snapshots: PanelSnapshot[];
  videos: PanelVideo[];
  branding?: Partial<BrandingConfig>;
  studioStats: {
    episodeCount: number;
    totalScenes: number;
    recordedScenes: number;
    newStoriesCount: number;
    episodes: StudioEpisodeLite[];
  };
  oauthReady: {
    youtube: boolean;
    youtubeApiKey: boolean;
    tiktok: boolean;
    instagram: boolean;
  };
  oauthMasked?: Partial<OAuthMaskedMap>;
  callbacks: Record<PlatformId, string>;
}

interface PanelPageProps {
  onLogout?: () => Promise<void>;
  localDev?: boolean;
}

const GOALS_STORAGE_KEY = 'odlotek_v1_panel_goals';

interface PanelGoals {
  views: number;
  followers: number;
  likes: number;
}

function loadGoals(): PanelGoals {
  try {
    const raw = localStorage.getItem(GOALS_STORAGE_KEY);
    if (raw) {
      const g = JSON.parse(raw) as Partial<PanelGoals>;
      return {
        views: Math.max(100, Number(g.views) || 10_000),
        followers: Math.max(10, Number(g.followers) || 1_000),
        likes: Math.max(10, Number(g.likes) || 500),
      };
    }
  } catch {}
  return { views: 10_000, followers: 1_000, likes: 500 };
}

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
  </svg>
);

const PLATFORM_META: Record<
  PlatformId,
  {
    name: string;
    short: string;
    color: string;
    badgeCls: string;
    followerLabel: string;
    profileUrl: (h: string) => string;
    icon: (cls?: string) => React.ReactNode;
  }
> = {
  youtube: {
    name: 'YouTube',
    short: 'YT',
    color: '#ff3d1f',
    badgeCls: 'border-[#ff3d1f]/40 bg-[#ff3d1f]/15 text-[#ff8672]',
    followerLabel: 'Subskrypcje',
    profileUrl: (h) => `https://www.youtube.com/${h.startsWith('@') ? h : `@${h}`}`,
    icon: (cls = 'h-4 w-4') => <Youtube className={cls} />,
  },
  tiktok: {
    name: 'TikTok',
    short: 'TT',
    color: '#00f2ea',
    badgeCls: 'border-[#00f2ea]/40 bg-[#00f2ea]/15 text-[#7ef9f4]',
    followerLabel: 'Obserwujący',
    profileUrl: (h) => `https://www.tiktok.com/${h.startsWith('@') ? h : `@${h}`}`,
    icon: (cls = 'h-4 w-4') => <TikTokIcon className={cls} />,
  },
  instagram: {
    name: 'Instagram',
    short: 'IG',
    color: '#e1306c',
    badgeCls: 'border-[#e1306c]/40 bg-[#e1306c]/15 text-[#f9a8d4]',
    followerLabel: 'Obserwujący',
    profileUrl: (h) => `https://www.instagram.com/${h.replace(/^@+/, '')}/`,
    icon: (cls = 'h-4 w-4') => <Instagram className={cls} />,
  },
};

function fmtNum(n: number): string {
  return Math.round(n || 0).toLocaleString('pl-PL');
}

function fmtCompact(n: number): string {
  const v = Math.round(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',')} mln`;
  if (v >= 10_000) return `${(v / 1_000).toFixed(1).replace('.', ',')} tys.`;
  return v.toLocaleString('pl-PL');
}

function fmtRelTime(iso: string | null): string {
  if (!iso) return 'nigdy';
  const dt = Date.now() - Date.parse(iso);
  if (!Number.isFinite(dt) || dt < 0) return 'przed chwilą';
  const mins = Math.floor(dt / 60_000);
  if (mins < 1) return 'przed chwilą';
  if (mins < 60) return `${mins} min temu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} godz. temu`;
  const days = Math.floor(hrs / 24);
  return `${days} d. temu`;
}

function fmtShortDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}`;
}

function fmtDelta(val: number): string {
  if (val > 0) return `+${fmtCompact(val)}`;
  if (val < 0) return fmtCompact(val);
  return '0';
}

export const PanelPage: React.FC<PanelPageProps> = ({ onLogout, localDev }) => {
  const [data, setData] = useState<PanelPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [syncing, setSyncing] = useState<PlatformId | 'all' | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Chart state
  const [chartMetric, setChartMetric] = useState<'views' | 'followers'>('views');
  const [chartDays, setChartDays] = useState<7 | 30 | 90>(30);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Record<'total' | PlatformId, boolean>>({
    total: true,
    youtube: true,
    tiktok: true,
    instagram: true,
  });

  // Videos table state
  const [videoViewMode, setVideoViewMode] = useState<'list' | 'episodes'>('list');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [sortBy, setSortBy] = useState<'views' | 'recent' | 'likes' | 'er'>('views');

  // Modals
  const [setupPlatform, setSetupPlatform] = useState<PlatformId | null>(null);
  const [manualAcc, setManualAcc] = useState<{
    platform: PlatformId;
    handle: string;
    followers: string;
    totalViews: string;
    totalLikes: string;
    totalComments: string;
    videoCount: string;
  } | null>(null);
  const [videoDraft, setVideoDraft] = useState<{
    id?: string;
    platform: PlatformId;
    title: string;
    url: string;
    episodeKey: string;
    publishedAt: string;
    views: string;
    likes: string;
    comments: string;
    shares: string;
  } | null>(null);
  const [savingModal, setSavingModal] = useState(false);

  // Milestones
  const [goals, setGoals] = useState<PanelGoals>(loadGoals);
  const [editingGoals, setEditingGoals] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  /** Kiedy panel ostatni raz dostał świeże dane — do „na żywo”. */
  const [lastLoadedAt, setLastLoadedAt] = useState<number | null>(null);
  const [liveMode, setLiveMode] = useState(true);
  /** „⋯” na kartach platform: klucze API, ręczny wpis, odłączenie. */
  const [showAdvanced, setShowAdvanced] = useState(false);
  /** Ręczne wklejanie filmów TT/IG — schowane, bo zwykle robi to automat. */
  const [showSocialManual, setShowSocialManual] = useState(false);
  /** Sekundy do następnego automatycznego odświeżenia (widoczne w nagłówku). */
  const [autoIn, setAutoIn] = useState(60);
  const [panelTab, setPanelTab] = useState<'stats' | 'queue' | 'templates'>(() => {
    if (typeof window === 'undefined') return 'stats';
    if (window.location.hash === '#kolejka') return 'queue';
    if (window.location.hash === '#szablony') return 'templates';
    return 'stats';
  });

  useEffect(() => {
    document.title = 'ODLOTek — Panel analityczny';
  }, []);

  const fetchPanel = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (!opts.silent) setLoadError(null);
    try {
      const res = await fetch('/api/admin/panel', { credentials: 'include' });
      if (res.status === 401) {
        onLogout?.();
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setData(json as PanelPayload);
      setLastLoadedAt(Date.now());
    } catch (err: any) {
      // Ciche odświeżenie nie może podmienić ekranu na błąd — panel zostaje.
      if (!opts.silent) {
        if (localDev) {
          setLoadError('Lokalny Vite dev server nie uruchamia funkcji /api/admin/panel — otwórz odlotek.vercel.app/panel.');
        } else {
          setLoadError(err?.message || 'Nie udało się wczytać danych panelu.');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [localDev, onLogout]);

  useEffect(() => {
    fetchPanel();
  }, [fetchPanel]);

  // Panel „na żywo”: co 60 s ciche odświeżenie (bez spinnera, bez migania).
  // Gdy karta jest w tle — pauza, żeby nie strzelać do bazy bez potrzeby;
  // po powrocie od razu dociągamy świeże dane.
  const liveBusyRef = useRef(false);
  useEffect(() => {
    if (!liveMode) return;
    liveBusyRef.current = false;
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const remaining = Math.max(0, 60 - Math.round((Date.now() - (lastLoadedAt || 0)) / 1000));
      setAutoIn(remaining);
      if (remaining <= 0 && !liveBusyRef.current) {
        liveBusyRef.current = true;
        void fetchPanel({ silent: true }).finally(() => {
          liveBusyRef.current = false;
        });
      }
    };
    const id = window.setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void fetchPanel({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [liveMode, lastLoadedAt, fetchPanel]);

  // Handle OAuth redirect feedback (?connected=... / ?oauth_error=...)
  useEffect(() => {
    const url = new URL(window.location.href);
    const connected = url.searchParams.get('connected') as PlatformId | null;
    const oauthErr = url.searchParams.get('oauth_error');
    const plat = (url.searchParams.get('platform') || 'youtube') as PlatformId;
    const detail = url.searchParams.get('detail') || '';

    if (connected && PLATFORM_META[connected]) {
      setBanner({
        kind: 'ok',
        text: `Połączono konto ${PLATFORM_META[connected].name} i pobrano świeże statystyki!`,
      });
      url.search = '';
      window.history.replaceState({}, '', url.pathname);
    } else if (oauthErr) {
      if (oauthErr === 'missing_env' && PLATFORM_META[plat]) {
        setSetupPlatform(plat);
        setBanner({
          kind: 'info',
          text: `Brakuje jeszcze kluczy API dla ${PLATFORM_META[plat].name} — wklej je prosto w panelu, bez Vercela.`,
        });
      } else {
        setBanner({
          kind: 'err',
          text: `Nie udało się połączyć (${oauthErr})${detail ? `: ${detail}` : ''}.`,
        });
      }
      url.search = '';
      window.history.replaceState({}, '', url.pathname);
    }
  }, []);

  const copyText = (key: string, txt: string) => {
    navigator.clipboard?.writeText(txt).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
  };

  const postPanel = async (body: Record<string, unknown>) => {
    const res = await fetch('/api/admin/panel', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      onLogout?.();
      throw new Error('Sesja wygasła.');
    }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
      throw new Error(json?.error || `HTTP ${res.status}`);
    }
    return json;
  };

  const handleSync = async (target: PlatformId | 'all') => {
    setSyncing(target);
    setBanner(null);
    try {
      const json = await postPanel({ action: 'refresh_all', platform: target });
      setData(json as PanelPayload);
      const results = (json.syncResults || []) as Array<{
        platform?: string;
        ok?: boolean;
        skipped?: boolean;
        syncedVideos?: number;
        error?: string;
      }>;
      const okList = results.filter((r) => r.ok);
      const errList = results.filter((r) => !r.ok && !r.skipped);
      if (errList.length > 0) {
        setBanner({
          kind: 'err',
          text: `Błąd synchronizacji: ${errList.map((e) => `${e.platform}: ${e.error}`).join(' • ')}`,
        });
      } else if (okList.length > 0) {
        setBanner({
          kind: 'ok',
          text: `Zsynchronizowano: ${okList
            .map((r) => `${r.platform} (${r.syncedVideos ?? 0} filmów)`)
            .join(', ')}.`,
        });
      } else {
        setBanner({
          kind: 'info',
          text: 'Odświeżono to, co dało się odczytać publicznie. Reszta dociągnie się sama przy kolejnym odświeżeniu.',
        });
      }
    } catch (err: any) {
      setBanner({ kind: 'err', text: err?.message || 'Błąd synchronizacji.' });
    } finally {
      setSyncing(null);
    }
  };

  const handleConnectClick = (platform: PlatformId) => {
    const ready = data?.oauthReady;
    if (platform === 'youtube' && ready?.youtube) {
      window.location.href = '/api/admin/social-oauth?action=start&platform=youtube';
      return;
    }
    if (platform === 'youtube' && ready?.youtubeApiKey) {
      handleSync('youtube');
      return;
    }
    if (platform === 'tiktok' && ready?.tiktok) {
      window.location.href = '/api/admin/social-oauth?action=start&platform=tiktok';
      return;
    }
    if (platform === 'instagram' && ready?.instagram) {
      window.location.href = '/api/admin/social-oauth?action=start&platform=instagram';
      return;
    }
    setSetupPlatform(platform);
  };

  const handleDisconnect = async (platform: PlatformId) => {
    const accepted = await confirm({
      title: `Odłączyć ${PLATFORM_META[platform].name}?`,
      description: 'Token OAuth zostanie usunięty. Historia wykresu i zapisane statystyki pozostaną w panelu.',
      confirmLabel: 'Odłącz',
      tone: 'warning',
    });
    if (!accepted) return;
    try {
      const json = await postPanel({ action: 'disconnect', platform });
      setData(json as PanelPayload);
      setBanner({ kind: 'info', text: `Odłączono ${PLATFORM_META[platform].name}.` });
    } catch (err: any) {
      setBanner({ kind: 'err', text: err?.message || 'Nie udało się odłączyć.' });
    }
  };

  const handleSaveManualAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualAcc) return;
    setSavingModal(true);
    try {
      const json = await postPanel({
        action: 'manual_account',
        platform: manualAcc.platform,
        handle: manualAcc.handle,
        followers: Number(manualAcc.followers) || 0,
        totalViews: Number(manualAcc.totalViews) || 0,
        totalLikes: Number(manualAcc.totalLikes) || 0,
        totalComments: Number(manualAcc.totalComments) || 0,
        videoCount: Number(manualAcc.videoCount) || 0,
      });
      setData(json as PanelPayload);
      setManualAcc(null);
      setBanner({
        kind: 'ok',
        text: `Zapisano dzisiejsze statystyki dla ${PLATFORM_META[manualAcc.platform].name} (+ punkt na wykresie)!`,
      });
    } catch (err: any) {
      setBanner({ kind: 'err', text: err?.message || 'Błąd zapisu.' });
    } finally {
      setSavingModal(false);
    }
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoDraft) return;
    setSavingModal(true);
    try {
      const json = await postPanel({
        action: 'upsert_video',
        id: videoDraft.id,
        platform: videoDraft.platform,
        title: videoDraft.title,
        url: videoDraft.url,
        episodeKey: videoDraft.episodeKey || null,
        publishedAt: videoDraft.publishedAt || undefined,
        views: Number(videoDraft.views) || 0,
        likes: Number(videoDraft.likes) || 0,
        comments: Number(videoDraft.comments) || 0,
        shares: Number(videoDraft.shares) || 0,
      });
      setData(json as PanelPayload);
      setVideoDraft(null);
      setBanner({ kind: 'ok', text: 'Zapisano film w panelu!' });
    } catch (err: any) {
      setBanner({ kind: 'err', text: err?.message || 'Błąd zapisu filmu.' });
    } finally {
      setSavingModal(false);
    }
  };

  // ── TikTok / Instagram bez logowania ─────────────────────────────────────
  // Publiczne strony profili dają liczby obserwujących/polubień bez OAuth.
  // Pojedyncze filmy można dopisać ręką — to działa zawsze.
  const [publicSyncBusy, setPublicSyncBusy] = useState(false);
  const [publicNote, setPublicNote] = useState<string | null>(null);
  const [manualSocial, setManualSocial] = useState({ platform: 'tiktok' as 'tiktok' | 'instagram', url: '', title: '' });

  const refreshPublicSocials = async () => {
    setPublicSyncBusy(true);
    setPublicNote(null);
    try {
      const res = await fetch('/api/social-public?action=refresh', { method: 'POST', credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onLogout?.();
        return;
      }
      if (!res.ok) throw new Error(json?.error || 'Nie udało się odświeżyć.');
      const r = json?.results || {};
      setPublicNote(
        `TikTok: ${r.tiktok === 'ok' ? 'odczytane' : 'blokada logowania'} • Instagram: ${r.instagram === 'ok' ? 'odczytane' : 'blokada logowania'}.`
      );
      const fresh = await fetch('/api/admin/panel', { credentials: 'include' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (fresh) setData(fresh as PanelPayload);
    } catch (err: any) {
      setPublicNote(err?.message || 'Błąd odświeżania.');
    } finally {
      setPublicSyncBusy(false);
    }
  };

  const addManualSocialVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSocial.url.trim()) return;
    setSavingModal(true);
    try {
      const res = await fetch('/api/social-public?action=add-video', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: manualSocial.platform, url: manualSocial.url.trim(), title: manualSocial.title.trim() || 'Film' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Nie udało się dodać filmu.');
      setManualSocial((m) => ({ ...m, url: '', title: '' }));
      setPublicNote('Film dodany ręcznie — widać go już na liście filmów.');
      const fresh = await fetch('/api/admin/panel', { credentials: 'include' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (fresh) setData(fresh as PanelPayload);
    } catch (err: any) {
      setPublicNote(err?.message || 'Błąd dodawania filmu.');
    } finally {
      setSavingModal(false);
    }
  };

  const handleLinkVideoEpisode = async (videoId: string, episodeKey: string) => {
    try {
      const json = await postPanel({
        action: 'link_video_episode',
        id: videoId,
        episodeKey: episodeKey || null,
      });
      setData(json as PanelPayload);
    } catch (err: any) {
      setBanner({ kind: 'err', text: err?.message || 'Nie udało się przypiąć odcinka.' });
    }
  };

  const handleDeleteVideo = async (videoId: string, title: string) => {
    const accepted = await confirm({
      title: `Usunąć „${title}”?`,
      description: 'Film zniknie z listy w panelu. Nie usuwa go z YouTube ani TikToka.',
      confirmLabel: 'Usuń z listy',
      tone: 'danger',
    });
    if (!accepted) return;
    try {
      const json = await postPanel({ action: 'delete_video', id: videoId });
      setData(json as PanelPayload);
    } catch (err: any) {
      setBanner({ kind: 'err', text: err?.message || 'Nie udało się usunąć.' });
    }
  };

  const saveGoals = (next: PanelGoals) => {
    setGoals(next);
    try {
      localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  // Build carried-forward daily multi-platform chart series
  const chartSeries = useMemo(() => {
    if (!data || data.snapshots.length === 0) return [];
    const cutoff = new Date(Date.now() - chartDays * 86_400_000).toISOString().slice(0, 10);
    const byDate = new Map<string, Partial<Record<PlatformId, PanelSnapshot>>>();
    const sorted = [...data.snapshots].sort((a, b) => a.date.localeCompare(b.date));
    const running: Record<PlatformId, number> = { youtube: 0, tiktok: 0, instagram: 0 };

    for (const s of sorted) {
      if (s.date < cutoff) {
        running[s.platform] = chartMetric === 'views' ? s.totalViews : s.followers;
        continue;
      }
      const map = byDate.get(s.date) || {};
      map[s.platform] = s;
      byDate.set(s.date, map);
    }

    const dates = Array.from(byDate.keys()).sort();
    return dates.map((date) => {
      const entries = byDate.get(date)!;
      for (const p of ['youtube', 'tiktok', 'instagram'] as const) {
        if (entries[p]) {
          running[p] = chartMetric === 'views' ? entries[p]!.totalViews : entries[p]!.followers;
        }
      }
      return {
        date,
        youtube: running.youtube,
        tiktok: running.tiktok,
        instagram: running.instagram,
        total: running.youtube + running.tiktok + running.instagram,
      };
    });
  }, [data, chartDays, chartMetric]);

  const filteredVideos = useMemo(() => {
    const list = (data?.videos || []).filter(
      (v) => platformFilter === 'all' || v.platform === platformFilter
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'views') return b.views - a.views;
      if (sortBy === 'likes') return b.likes - a.likes;
      if (sortBy === 'er') {
        const erA = a.views > 0 ? (a.likes + a.comments) / a.views : 0;
        const erB = b.views > 0 ? (b.likes + b.comments) / b.views : 0;
        return erB - erA;
      }
      return (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0);
    });
  }, [data?.videos, platformFilter, sortBy]);

  const episodeRollups = useMemo(() => {
    if (!data) return [];
    const epTitleMap = new Map(data.studioStats.episodes.map((e) => [e.id, e.title]));
    const groups = new Map<
      string,
      {
        key: string;
        title: string;
        totalViews: number;
        totalLikes: number;
        totalComments: number;
        totalShares: number;
        byPlatform: Record<PlatformId, number>;
        count: number;
      }
    >();

    for (const v of data.videos) {
      const key = v.episodeKey || '__unlinked__';
      const existing = groups.get(key) || {
        key,
        title: key === '__unlinked__' ? 'Nieprzypisane filmy' : (epTitleMap.get(key) || key),
        totalViews: 0,
        totalLikes: 0,
        totalComments: 0,
        totalShares: 0,
        byPlatform: { youtube: 0, tiktok: 0, instagram: 0 },
        count: 0,
      };
      existing.totalViews += v.views;
      existing.totalLikes += v.likes;
      existing.totalComments += v.comments;
      existing.totalShares += v.shares;
      existing.byPlatform[v.platform] += v.views;
      existing.count += 1;
      groups.set(key, existing);
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (a.key === '__unlinked__') return 1;
      if (b.key === '__unlinked__') return -1;
      return b.totalViews - a.totalViews;
    });
  }, [data]);

  const mergedBranding: BrandingConfig = useMemo(
    () => ({ ...DEFAULT_BRANDING, ...(data?.branding || {}) }),
    [data?.branding]
  );
  const socials = useMemo(() => getSocials(mergedBranding), [mergedBranding]);

  const totals = data?.totals || { views: 0, followers: 0, likes: 0, comments: 0, videoCount: 0 };
  const engagementRate =
    totals.views > 0 ? (((totals.likes + totals.comments) / totals.views) * 100).toFixed(1) : '0.0';
  const connectedCount = (data?.accounts || []).filter((a) => a.status === 'connected').length;

  // SVG chart coordinates
  const svgW = 720;
  const svgH = 220;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;
  const chartMax = useMemo(() => {
    if (chartSeries.length === 0) return 100;
    let m = 0;
    for (const pt of chartSeries) {
      if (visibleSeries.total) m = Math.max(m, pt.total);
      if (visibleSeries.youtube) m = Math.max(m, pt.youtube);
      if (visibleSeries.tiktok) m = Math.max(m, pt.tiktok);
      if (visibleSeries.instagram) m = Math.max(m, pt.instagram);
    }
    return Math.max(10, Math.ceil(m * 1.15));
  }, [chartSeries, visibleSeries]);

  const ptX = (i: number) =>
    chartSeries.length <= 1
      ? padL + innerW / 2
      : padL + (i / (chartSeries.length - 1)) * innerW;
  const ptY = (v: number) => padT + innerH - (Math.max(0, v) / chartMax) * innerH;
  const makeLinePath = (key: 'total' | PlatformId) =>
    chartSeries.map((pt, i) => `${i === 0 ? 'M' : 'L'}${ptX(i).toFixed(1)},${ptY(pt[key]).toFixed(1)}`).join(' ');

  const hoveredPoint = hoverIdx !== null && chartSeries[hoverIdx] ? chartSeries[hoverIdx] : null;

  return (
    <>
      {confirmDialog}
    <div className="min-h-screen bg-[#0d0f13] text-[#f4f5f7] flex flex-col">
      {/* Sticky Private Header */}
      <header className="sticky top-0 z-40 border-b border-[#252b38] bg-[#101217]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 h-13">
          <div className="flex items-center gap-2.5 min-w-0">
            <a href="/panel" className="flex items-center gap-2 shrink-0">
              <img
                src="/branding/odlotek-logo.png"
                alt="ODLOTek"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </a>
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#00d8ff]/40 bg-[#00d8ff]/12 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#7cecff]">
              <BarChart3 className="h-3 w-3" />
              Panel
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Wskaźnik „na żywo”: pokazuje, że panel sam się odświeża. */}
            <button
              type="button"
              onClick={() => setLiveMode((v) => !v)}
              aria-pressed={liveMode}
              title={
                liveMode
                  ? 'Panel odświeża się sam co 60 s. Kliknij, żeby zatrzymać.'
                  : 'Panel zatrzymany. Kliknij, żeby wrócić do odświeżania na żywo.'
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                liveMode
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                  : 'border-[#2a3040] bg-[#181c26] text-slate-400'
              }`}
            >
              <span className="relative flex h-2 w-2">
                {liveMode && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${liveMode ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              </span>
              <span>{liveMode ? `NA ŻYWO · ${autoIn}s` : 'PAUZA'}</span>
            </button>
            <button
              type="button"
              disabled={syncing !== null || loading}
              onClick={() => handleSync('all')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffe600] px-2.5 sm:px-3 py-1.5 text-[11px] font-extrabold text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 transition cursor-pointer"
              title="Pobierz teraz najświeższe dane ze wszystkich mediów"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing === 'all' ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{syncing === 'all' ? 'Odświeżam...' : 'Odśwież'}</span>
            </button>
            <a
              href="/studio"
              className="inline-flex items-center gap-1 rounded-lg border border-[#2a3040] bg-[#181c26] px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#ffe600]/60 hover:text-[#ffe600] transition"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              <span>Studio</span>
            </a>
            <a
              href="/"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#2a3040] px-2 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-[#1e2330] hover:text-white transition"
            >
              <ExternalLink className="h-3 w-3" />
              Strona
            </a>
            {!localDev && (
              <button
                type="button"
                onClick={() => setPasswordModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#2a3040] px-2 py-1.5 text-[11px] font-bold text-slate-300 hover:border-[#ffe600]/60 hover:bg-[#ffe600]/12 hover:text-[#ffe600] transition cursor-pointer"
                title="Zmień hasło do /studio i /panel"
                aria-label="Zmień hasło"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Hasło</span>
              </button>
            )}
            {onLogout && !localDev && (
              <button
                type="button"
                onClick={() => onLogout()}
                className="hidden sm:inline-flex rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:border-[#ff3d1f]/60 hover:bg-[#ff3d1f]/15 hover:text-[#ff6b52] transition cursor-pointer"
                title="Wyloguj się"
                aria-label="Wyloguj"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Mobile clean overflow menu (⋮) */}
            <div className="relative sm:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="inline-flex items-center justify-center rounded-lg border border-[#2a3040] bg-[#181c26] p-1.5 text-slate-200 hover:border-[#ffe600]/60 cursor-pointer"
                aria-label="Więcej opcji"
                aria-expanded={mobileMenuOpen}
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {mobileMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMobileMenuOpen(false)} />
                  <div className="absolute right-0 top-10 z-50 w-52 overflow-hidden rounded-xl border border-[#2d3548] bg-[#141822] p-1.5 shadow-2xl shadow-black/60">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setSetupPlatform('youtube');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold text-slate-200 hover:bg-[#1e2433] cursor-pointer"
                    >
                      <Link2 className="h-4 w-4 text-[#00d8ff]" />
                      Konfiguracja API
                    </button>
                    <a
                      href="/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold text-slate-200 hover:bg-[#1e2433]"
                    >
                      <ExternalLink className="h-4 w-4 text-slate-400" />
                      Strona publiczna
                    </a>
                    {!localDev && (
                      <>
                        <div className="my-1 border-t border-[#252c3d]" />
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setPasswordModalOpen(true);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold text-slate-200 hover:bg-[#1e2433] cursor-pointer"
                        >
                          <KeyRound className="h-4 w-4 text-[#ffe600]" />
                          Zmień hasło
                        </button>
                      </>
                    )}
                    {onLogout && !localDev && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onLogout();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#ff7b66] hover:bg-[#ff3d1f]/15 cursor-pointer"
                      >
                        <LogOut className="h-4 w-4" />
                        Wyloguj się
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Private TikTok Dec 12 rename reminder */}
      <TikTokRenameReminder
        branding={mergedBranding}
        onOpenBranding={() => {
          window.location.href = '/studio';
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 sm:px-6 py-5 sm:py-7">
        {/* Pasek „na żywo” — pierwsza rzecz, jaką widać. Pokazuje, że dane
            odświeżają się same, kiedy ostatnio przyszły i ile zostało do następnego. */}
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border px-4 py-2.5 text-xs font-bold ${
          liveMode
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
            : 'border-[#2a3040] bg-[#14171e] text-slate-400'
        }`}>
          <span className="inline-flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {liveMode && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${liveMode ? 'bg-emerald-400' : 'bg-slate-500'}`} />
            </span>
            {liveMode ? 'Dane aktualizują się same' : 'Automat wstrzymany'}
          </span>
          <span className="text-slate-300/70">•</span>
          <span>
            Ostatnia aktualizacja:{' '}
            <strong className="font-mono text-white">
              {lastLoadedAt ? new Date(lastLoadedAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}
            </strong>
          </span>
          {liveMode && (
            <>
              <span className="text-slate-300/70">•</span>
              <span>Następna za <strong className="font-mono text-white">{autoIn}s</strong></span>
            </>
          )}
          <button
            type="button"
            onClick={() => setLiveMode((v) => !v)}
            className="ml-auto rounded-lg border border-current/30 px-2.5 py-1 text-[11px] font-extrabold hover:bg-white/10 transition cursor-pointer"
          >
            {liveMode ? 'Wstrzymaj' : 'Wznów'}
          </button>
          <button
            type="button"
            onClick={() => fetchPanel({ silent: true })}
            className="rounded-lg border border-current/30 px-2.5 py-1 text-[11px] font-extrabold hover:bg-white/10 transition cursor-pointer"
          >
            Odśwież teraz
          </button>
        </div>

        {/* Title Row */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1
              className="text-2xl sm:text-3xl font-black text-white tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Łączne statystyki ODLOTek
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              <span className="font-mono text-slate-300">{socials.youtube.handle}</span> •{' '}
              <span className="font-mono text-slate-300">{socials.tiktok.handle}</span> •{' '}
              <span className="font-mono text-slate-300">{socials.instagram.handle}</span>
              <span className="text-slate-500"> — dane uzupełniają się same.</span>
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <span className="rounded-full border border-[#2a3040] bg-[#151923] px-3 py-1 text-slate-300">
              Automat: <strong className="text-emerald-300">{connectedCount}/3</strong>
            </span>
          </div>
        </div>

        {/* TikTok i Instagram bez logowania — publiczne dane + ręczne wklejenie */}
        <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-white">TikTok i Instagram bez logowania</h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Obserwujący i polubienia prosto z publicznych stron. Filmy, których nie da się odczytać, wklej ręcznie.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshPublicSocials}
              disabled={publicSyncBusy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2d3446] bg-[#1b1f29] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-[#ffe600] hover:text-white transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${publicSyncBusy ? 'animate-spin' : ''}`} />
              Odśwież bez logowania
            </button>
          </div>
          {publicNote && <p className="mt-2 rounded-lg bg-[#0f1218] px-3 py-2 text-[11px] text-slate-300">{publicNote}</p>}
          {(data?.accounts || []).some((a) => (a.platform === 'tiktok' || a.platform === 'instagram') && a.lastSyncSource === 'public') && (
            <p className="mt-2 text-[11px] text-emerald-300">✓ TikTok i Instagram czytane bez logowania — liczby są aktualne.</p>
          )}
          <button
            type="button"
            onClick={() => setShowSocialManual((v) => !v)}
            aria-expanded={showSocialManual}
            className="mt-2 text-[11px] font-bold text-slate-400 underline decoration-dotted hover:text-white cursor-pointer"
          >
            {showSocialManual ? 'Ukryj ręczne wklejanie' : 'Wklej film ręcznie (gdy scraper nie ma dostępu)'}
          </button>
          {showSocialManual && (
          <form onSubmit={addManualSocialVideo} className="mt-2 grid gap-2 sm:grid-cols-[auto_1fr_1fr_auto]">
            <select
              value={manualSocial.platform}
              onChange={(e) => setManualSocial((m) => ({ ...m, platform: e.target.value as 'tiktok' | 'instagram' }))}
              className="rounded-lg border border-[#2d3446] bg-[#0f1218] px-2.5 py-2 text-xs font-bold text-white"
              aria-label="Platforma"
            >
              <option value="tiktok">TikTok</option>
              <option value="instagram">Instagram</option>
            </select>
            <input
              value={manualSocial.url}
              onChange={(e) => setManualSocial((m) => ({ ...m, url: e.target.value }))}
              placeholder="Link do filmu (https://…)"
              className="rounded-lg border border-[#2d3446] bg-[#0f1218] px-2.5 py-2 text-xs text-white placeholder:text-slate-500"
              aria-label="Link do filmu"
            />
            <input
              value={manualSocial.title}
              onChange={(e) => setManualSocial((m) => ({ ...m, title: e.target.value }))}
              placeholder="Tytuł (opcjonalnie)"
              className="rounded-lg border border-[#2d3446] bg-[#0f1218] px-2.5 py-2 text-xs text-white placeholder:text-slate-500"
              aria-label="Tytuł filmu"
            />
            <button type="submit" disabled={savingModal} className="rounded-lg bg-[#ffe600] px-3 py-2 text-xs font-black text-[#0e1014] disabled:opacity-60">
              Dodaj film
            </button>
          </form>
          )}
        </div>

        {/* Section switcher: Statystyki | Kolejka i wrzutki | Opisy i szablony */}
        <div className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto rounded-xl border border-[#2a3040] bg-[#14171e] p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              setPanelTab('stats');
              if (window.location.hash) {
                window.history.replaceState(null, '', '/panel');
              }
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3.5 py-2 text-[11px] sm:text-xs font-black transition cursor-pointer ${
              panelTab === 'stats'
                ? 'bg-[#ffe600] text-[#0e1014]'
                : 'text-slate-300 hover:bg-[#1e2330] hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Statystyki</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPanelTab('queue');
              window.history.replaceState(null, '', '/panel#kolejka');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3.5 py-2 text-[11px] sm:text-xs font-black transition cursor-pointer ${
              panelTab === 'queue'
                ? 'bg-[#ff3d1f] text-white'
                : 'text-slate-300 hover:bg-[#1e2330] hover:text-white'
            }`}
          >
            <Inbox className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden truncate">Kolejka</span>
            <span className="hidden sm:inline">Kolejka i wrzutki</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPanelTab('templates');
              window.history.replaceState(null, '', '/panel#szablony');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 sm:px-3.5 py-2 text-[11px] sm:text-xs font-black transition cursor-pointer ${
              panelTab === 'templates'
                ? 'bg-[#00d8ff] text-[#0e1014]'
                : 'text-slate-300 hover:bg-[#1e2330] hover:text-white'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden truncate">Opisy</span>
            <span className="hidden sm:inline">Opisy i szablony</span>
          </button>
        </div>

        {panelTab === 'templates' ? (
          <TemplatesKit branding={mergedBranding} />
        ) : panelTab === 'queue' ? (
          <PublishHubTab
            localDev={localDev}
            onOpenSetupGuide={(pf) => setSetupPlatform(pf)}
          />
        ) : (
        <>

        {/* Status Toast / Feedback Banner */}
        {banner && (
          <div
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium ${
              banner.kind === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                : banner.kind === 'err'
                ? 'border-red-500/40 bg-red-500/12 text-red-200'
                : 'border-[#00d8ff]/40 bg-[#00d8ff]/10 text-[#b8f3ff]'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.kind === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-[#252b38] bg-[#14171e] py-20 text-sm text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-[#ffe600]" />
            Ładowanie statystyk z chmury...
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-sm text-amber-200 space-y-2">
            <p className="font-bold">{loadError}</p>
            <button
              type="button"
              onClick={() => fetchPanel()}
              className="rounded-lg bg-[#ffe600] px-3 py-1.5 text-xs font-extrabold text-[#0e1014] cursor-pointer"
            >
              Spróbuj ponownie
            </button>
          </div>
        ) : (
          <>
            {/* ================= 4 COMBINED KPI HERO CARDS ================= */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              {/* Total Views */}
              <div className="rounded-2xl border border-[#262c3b] bg-[#141821] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Wyświetlenia
                  </span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-[#ffe600]/15 text-[#ffe600]">
                    <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                </div>
                <div>
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-white font-mono" title={fmtNum(totals.views)}>
                      {fmtCompact(totals.views)}
                    </span>
                    {data?.deltas && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono font-bold ${
                          data.deltas.views > 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-[#202635] text-slate-400'
                        }`}
                        title={`Zmiana względem ${data.deltas.vsDate}`}
                      >
                        {fmtDelta(data.deltas.views)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500">YT + TikTok + IG</p>
                </div>
                <PlatformRatioBar
                  accounts={data?.accounts || []}
                  valueOf={(a) => a.totalViews}
                />
              </div>

              {/* Total Followers */}
              <div className="rounded-2xl border border-[#262c3b] bg-[#141821] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Społeczność
                  </span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-[#00d8ff]/15 text-[#00d8ff]">
                    <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                </div>
                <div>
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-white font-mono" title={fmtNum(totals.followers)}>
                      {fmtCompact(totals.followers)}
                    </span>
                    {data?.deltas && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono font-bold ${
                          data.deltas.followers > 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-[#202635] text-slate-400'
                        }`}
                        title={`Zmiana względem ${data.deltas.vsDate}`}
                      >
                        {fmtDelta(data.deltas.followers)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500">Suby + obserwujący</p>
                </div>
                <PlatformRatioBar
                  accounts={data?.accounts || []}
                  valueOf={(a) => a.followers}
                />
              </div>

              {/* Likes & Engagement */}
              <div className="rounded-2xl border border-[#262c3b] bg-[#141821] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Polubienia
                  </span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-[#ff3d1f]/15 text-[#ff6b52]">
                    <Heart className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                </div>
                <div>
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-white font-mono" title={fmtNum(totals.likes)}>
                      {fmtCompact(totals.likes)}
                    </span>
                    <span className="rounded-md bg-[#202635] px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#ffe600]">
                      ER {engagementRate}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <MessageCircle className="h-3 w-3 shrink-0" />
                    {fmtNum(totals.comments)} kom.
                  </p>
                </div>
                <PlatformRatioBar
                  accounts={data?.accounts || []}
                  valueOf={(a) => a.totalLikes}
                />
              </div>

              {/* Published + Studio Production */}
              <div className="rounded-2xl border border-[#262c3b] bg-[#141821] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Filmy i studio
                  </span>
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <Film className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                </div>
                <div>
                  <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-white font-mono">
                      {fmtNum(totals.videoCount)}
                    </span>
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-400">filmów</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-400">
                    <span>
                      🎙️ <strong className="text-slate-200">{data?.studioStats.recordedScenes ?? 0}</strong>/
                      {data?.studioStats.totalScenes ?? 0}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Inbox className="h-3 w-3 text-[#00d8ff]" />
                      <strong className="text-slate-200">{data?.studioStats.newStoriesCount ?? 0}</strong> nowych
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1f2533]">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all"
                    style={{
                      width: `${
                        data?.studioStats.totalScenes
                          ? Math.min(100, Math.round((data.studioStats.recordedScenes / data.studioStats.totalScenes) * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </section>

            {/* ================= 3 PLATFORM CONNECTION CARDS ================= */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(data?.accounts || []).map((acc) => {
                const meta = PLATFORM_META[acc.platform];
                const canAutoSync =
                  acc.hasOAuthToken || (acc.platform === 'youtube' && Boolean(data?.oauthReady.youtubeApiKey));
                const oauthConfigured =
                  acc.platform === 'youtube'
                    ? Boolean(data?.oauthReady.youtube || data?.oauthReady.youtubeApiKey)
                    : acc.platform === 'tiktok'
                    ? Boolean(data?.oauthReady.tiktok)
                    : Boolean(data?.oauthReady.instagram);

                const statusPill =
                  acc.status === 'connected'
                    ? { label: acc.lastSyncSource === 'public_api' ? 'API Key (live)' : 'Połączono (OAuth)', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' }
                    : acc.status === 'manual'
                    ? { label: 'Wpis ręczny', cls: 'bg-amber-500/15 text-amber-200 border-amber-500/35' }
                    : acc.status === 'error'
                    ? { label: 'Błąd sync', cls: 'bg-red-500/15 text-red-300 border-red-500/35' }
                    : { label: 'Niepołączono', cls: 'bg-[#1f2431] text-slate-400 border-[#2e364a]' };

                return (
                  <div
                    key={acc.platform}
                    className="rounded-2xl border border-[#262c3b] bg-[#141821] p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {acc.avatarUrl ? (
                            <img
                              src={acc.avatarUrl}
                              alt={meta.name}
                              className="h-10 w-10 rounded-xl border border-[#2d3548] object-cover shrink-0"
                            />
                          ) : (
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/30"
                              style={{ backgroundColor: `${meta.color}20`, color: meta.color }}
                            >
                              {meta.icon('h-5 w-5')}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h2 className="text-sm font-black text-white">{meta.name}</h2>
                              <a
                                href={meta.profileUrl(acc.handle)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-slate-400 hover:text-white transition"
                                title="Otwórz profil"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                            <p className="truncate font-mono text-[11px] text-slate-400">{acc.handle}</p>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusPill.cls}`}>
                          {statusPill.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-[#0f1219] border border-[#1f2533] px-3 py-2">
                          <div className="text-[10px] font-semibold text-slate-500">Wyświetlenia</div>
                          <div className="mt-0.5 font-mono text-base font-black text-white" title={fmtNum(acc.totalViews)}>
                            {fmtCompact(acc.totalViews)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#0f1219] border border-[#1f2533] px-3 py-2">
                          <div className="text-[10px] font-semibold text-slate-500">{meta.followerLabel}</div>
                          <div className="mt-0.5 font-mono text-base font-black text-white" title={fmtNum(acc.followers)}>
                            {fmtCompact(acc.followers)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#0f1219] border border-[#1f2533] px-3 py-2">
                          <div className="text-[10px] font-semibold text-slate-500">Polubienia</div>
                          <div className="mt-0.5 font-mono text-sm font-bold text-slate-200">
                            {fmtCompact(acc.totalLikes)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#0f1219] border border-[#1f2533] px-3 py-2">
                          <div className="text-[10px] font-semibold text-slate-500">Filmy</div>
                          <div className="mt-0.5 font-mono text-sm font-bold text-slate-200">
                            {fmtNum(acc.videoCount)}
                          </div>
                        </div>
                      </div>

                      {acc.lastError && (
                        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[10.5px] text-red-200">
                          {acc.lastError}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-[#202635] pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Jedno główne działanie. Reszta (klucze, wpis ręczny) jest schowana. */}
                        <button
                          type="button"
                          disabled={syncing !== null}
                          onClick={() => handleSync(acc.platform)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-3 py-1.5 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 transition cursor-pointer"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${syncing === acc.platform ? 'animate-spin' : ''}`} />
                          Odśwież
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAdvanced((v) => !v)}
                          aria-expanded={showAdvanced}
                          className="rounded-xl border border-[#2d3548] bg-[#1a1f2b] px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:border-[#ffe600]/60 hover:text-white transition cursor-pointer"
                          title="Klucze API, połączenie konta, wpis ręczny"
                        >
                          ⋯
                        </button>
                      </div>
                      {showAdvanced && (
                      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#252b38] bg-[#101319] p-2">
                        {!canAutoSync && (
                          <button
                            type="button"
                            onClick={() => handleConnectClick(acc.platform)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer"
                            style={{
                              borderColor: `${meta.color}66`,
                              backgroundColor: `${meta.color}1c`,
                              color: '#ffffff',
                            }}
                          >
                            <Link2 className="h-3 w-3" style={{ color: meta.color }} />
                            {oauthConfigured ? 'Połącz konto' : 'Podepnij API'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setManualAcc({
                              platform: acc.platform,
                              handle: acc.handle,
                              followers: String(acc.followers),
                              totalViews: String(acc.totalViews),
                              totalLikes: String(acc.totalLikes),
                              totalComments: String(acc.totalComments),
                              videoCount: String(acc.videoCount),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[#2d3548] bg-[#1a1f2b] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-[#ffe600]/60 transition cursor-pointer"
                          title="Wpisz aktualne liczby ręcznie i zapisz punkt na wykresie"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Wpisz
                        </button>
                        <button
                          type="button"
                          onClick={() => setSetupPlatform(acc.platform)}
                          className="rounded-xl border border-[#2d3548] bg-[#1a1f2b] p-1.5 text-slate-400 hover:text-[#00d8ff] transition cursor-pointer"
                          title="Instrukcja konfiguracji API / OAuth"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                        </button>
                        {acc.hasOAuthToken && (
                          <button
                            type="button"
                            onClick={() => handleDisconnect(acc.platform)}
                            className="rounded-xl border border-[#2d3548] bg-[#1a1f2b] p-1.5 text-slate-400 hover:border-red-500/50 hover:text-red-300 transition cursor-pointer"
                            title="Odłącz konto OAuth"
                          >
                            <Unlink className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      )}
                      <p className="text-[10px] text-slate-500">
                        Ostatnia aktualizacja: <span className="text-slate-400">{fmtRelTime(acc.lastSyncAt)}</span>
                      </p>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* ================= CHART + GOALS GRID ================= */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Multi-platform SVG Trend Chart */}
              <div className="lg:col-span-8 rounded-2xl border border-[#262c3b] bg-[#141821] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[#ffe600]" />
                    <h2 className="text-sm font-black text-white">Wzrost dzienny (wszystkie platformy)</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex rounded-lg border border-[#2a3040] bg-[#0f1219] p-0.5 text-[11px] font-bold">
                      {(['views', 'followers'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setChartMetric(m)}
                          className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                            chartMetric === m ? 'bg-[#ffe600] text-[#0e1014]' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {m === 'views' ? 'Wyświetlenia' : 'Obserwujący'}
                        </button>
                      ))}
                    </div>
                    <div className="flex rounded-lg border border-[#2a3040] bg-[#0f1219] p-0.5 text-[11px] font-bold">
                      {([7, 30, 90] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setChartDays(d)}
                          className={`rounded-md px-2 py-1 transition cursor-pointer ${
                            chartDays === d ? 'bg-[#00d8ff] text-[#0e1014]' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {d}d
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Series Legend Toggles */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  {(
                    [
                      { key: 'total', label: 'Łącznie', color: '#ffe600' },
                      { key: 'youtube', label: 'YouTube', color: '#ff3d1f' },
                      { key: 'tiktok', label: 'TikTok', color: '#00f2ea' },
                      { key: 'instagram', label: 'Instagram', color: '#e1306c' },
                    ] as const
                  ).map((s) => {
                    const active = visibleSeries[s.key];
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() =>
                          setVisibleSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 transition cursor-pointer ${
                          active
                            ? 'border-[#323b50] bg-[#1a1f2c] text-white'
                            : 'border-[#202635] bg-transparent text-slate-500 opacity-60'
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.label}
                      </button>
                    );
                  })}
                  {hoveredPoint && (
                    <span className="ml-auto font-mono text-[10.5px] text-slate-300">
                      {hoveredPoint.date}: <strong className="text-[#ffe600]">{fmtNum(hoveredPoint.total)}</strong>
                      {' '}(YT {fmtCompact(hoveredPoint.youtube)} • TT {fmtCompact(hoveredPoint.tiktok)} • IG {fmtCompact(hoveredPoint.instagram)})
                    </span>
                  )}
                </div>

                {chartSeries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2c3448] bg-[#0f1219] px-4 py-12 text-center">
                    <BarChart3 className="mb-2 h-7 w-7 text-slate-600" />
                    <p className="text-xs font-bold text-slate-300">Brak jeszcze zapisanych punktów na wykresie</p>
                    <p className="mt-1 max-w-md text-[11px] text-slate-500">
                      Każda synchronizacja API lub kliknięcie <strong>„Wpisz”</strong> na karcie platformy zapisuje dzisiejszy wynik do historii i buduje wykres wzrostu.
                    </p>
                  </div>
                ) : (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full h-52 sm:h-56 select-none"
                      onMouseLeave={() => setHoverIdx(null)}
                    >
                      {/* Gridlines */}
                      {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                        const y = padT + innerH * (1 - r);
                        const val = Math.round(chartMax * r);
                        return (
                          <g key={r}>
                            <line
                              x1={padL}
                              x2={svgW - padR}
                              y1={y}
                              y2={y}
                              stroke="#232a3a"
                              strokeDasharray={r === 0 ? undefined : '3 4'}
                            />
                            <text
                              x={padL - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              fill="#64748b"
                              fontSize="10"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {fmtCompact(val)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Soft area under total */}
                      {visibleSeries.total && chartSeries.length > 1 && (
                        <path
                          d={`${makeLinePath('total')} L${ptX(chartSeries.length - 1).toFixed(1)},${(padT + innerH).toFixed(1)} L${ptX(0).toFixed(1)},${(padT + innerH).toFixed(1)} Z`}
                          fill="#ffe600"
                          fillOpacity="0.08"
                        />
                      )}

                      {/* Lines */}
                      {(['youtube', 'tiktok', 'instagram', 'total'] as const).map((key) => {
                        if (!visibleSeries[key] || chartSeries.length < 2) return null;
                        const color = key === 'total' ? '#ffe600' : PLATFORM_META[key].color;
                        return (
                          <path
                            key={key}
                            d={makeLinePath(key)}
                            fill="none"
                            stroke={color}
                            strokeWidth={key === 'total' ? 2.8 : 1.9}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                        );
                      })}

                      {/* Dots + X labels + hover targets */}
                      {chartSeries.map((pt, i) => {
                        const x = ptX(i);
                        const step = Math.max(1, Math.ceil(chartSeries.length / 8));
                        const showLabel = i === 0 || i === chartSeries.length - 1 || i % step === 0;
                        const colW = chartSeries.length <= 1 ? innerW : innerW / (chartSeries.length - 1);
                        return (
                          <g key={pt.date}>
                            {hoverIdx === i && (
                              <line x1={x} x2={x} y1={padT} y2={padT + innerH} stroke="#ffe600" strokeOpacity="0.35" />
                            )}
                            {(['youtube', 'tiktok', 'instagram', 'total'] as const).map((key) => {
                              if (!visibleSeries[key]) return null;
                              if (chartSeries.length > 16 && hoverIdx !== i) return null;
                              const color = key === 'total' ? '#ffe600' : PLATFORM_META[key].color;
                              return (
                                <circle
                                  key={key}
                                  cx={x}
                                  cy={ptY(pt[key])}
                                  r={hoverIdx === i ? 4.5 : key === 'total' ? 3.5 : 2.6}
                                  fill={color}
                                  stroke="#0d0f13"
                                  strokeWidth="1.4"
                                />
                              );
                            })}
                            {showLabel && (
                              <text
                                x={x}
                                y={svgH - 8}
                                textAnchor="middle"
                                fill="#64748b"
                                fontSize="10"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {fmtShortDate(pt.date)}
                              </text>
                            )}
                            <rect
                              x={Math.max(padL, x - colW / 2)}
                              y={padT}
                              width={colW}
                              height={innerH}
                              fill="transparent"
                              onMouseEnter={() => setHoverIdx(i)}
                            />
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}
              </div>

              {/* Right column: Platform share + Milestone goals */}
              <div className="lg:col-span-4 space-y-4">
                {/* Share breakdown */}
                <div className="rounded-2xl border border-[#262c3b] bg-[#141821] p-4 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                    Udział w wyświetleniach
                  </h3>
                  <div className="space-y-2.5">
                    {(data?.accounts || []).map((acc) => {
                      const meta = PLATFORM_META[acc.platform];
                      const pct = totals.views > 0 ? Math.round((acc.totalViews / totals.views) * 100) : 0;
                      return (
                        <div key={acc.platform} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                              <span style={{ color: meta.color }}>{meta.icon('h-3.5 w-3.5')}</span>
                              {meta.name}
                            </span>
                            <span className="font-mono text-[11px] text-slate-300">
                              {fmtCompact(acc.totalViews)} <span className="text-slate-500">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#1f2533]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: meta.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Milestone Goals */}
                <div className="rounded-2xl border border-[#262c3b] bg-[#141821] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-300">
                      <Target className="h-3.5 w-3.5 text-[#ffe600]" />
                      Cele kanału
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingGoals((v) => !v)}
                      className="text-[11px] font-bold text-[#00d8ff] hover:underline cursor-pointer"
                    >
                      {editingGoals ? 'Gotowe' : 'Edytuj'}
                    </button>
                  </div>

                  {editingGoals ? (
                    <div className="space-y-2 text-xs">
                      <label className="block">
                        <span className="text-[10px] text-slate-400">Cel wyświetleń (łącznie)</span>
                        <input
                          type="number"
                          min={100}
                          value={goals.views}
                          onChange={(e) => saveGoals({ ...goals, views: Math.max(100, Number(e.target.value) || 100) })}
                          className="mt-0.5 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-1 font-mono text-white"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-slate-400">Cel społeczności (suby + obs.)</span>
                        <input
                          type="number"
                          min={10}
                          value={goals.followers}
                          onChange={(e) => saveGoals({ ...goals, followers: Math.max(10, Number(e.target.value) || 10) })}
                          className="mt-0.5 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-1 font-mono text-white"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-slate-400">Cel polubień</span>
                        <input
                          type="number"
                          min={10}
                          value={goals.likes}
                          onChange={(e) => saveGoals({ ...goals, likes: Math.max(10, Number(e.target.value) || 10) })}
                          className="mt-0.5 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-1 font-mono text-white"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {[
                        { label: 'Wyświetlenia', cur: totals.views, target: goals.views, color: '#ffe600' },
                        { label: 'Społeczność', cur: totals.followers, target: goals.followers, color: '#00d8ff' },
                        { label: 'Polubienia', cur: totals.likes, target: goals.likes, color: '#ff3d1f' },
                      ].map((g) => {
                        const pct = Math.min(100, Math.round((g.cur / Math.max(1, g.target)) * 100));
                        return (
                          <div key={g.label} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-300">{g.label}</span>
                              <span className="font-mono text-slate-400">
                                <strong className="text-white">{fmtCompact(g.cur)}</strong> / {fmtCompact(g.target)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1f2533]">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${pct}%`, backgroundColor: g.color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* ================= VIDEOS & CROSS-PLATFORM EPISODE ROLLUP ================= */}
            <section className="rounded-2xl border border-[#262c3b] bg-[#141821] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-xl border border-[#2a3040] bg-[#0f1219] p-0.5 text-xs font-extrabold">
                    <button
                      type="button"
                      onClick={() => setVideoViewMode('list')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer ${
                        videoViewMode === 'list' ? 'bg-[#ffe600] text-[#0e1014]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Film className="h-3.5 w-3.5" />
                      Wszystkie filmy ({data?.videos.length ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoViewMode('episodes')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer ${
                        videoViewMode === 'episodes' ? 'bg-[#00d8ff] text-[#0e1014]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Wyniki per odcinek
                    </button>
                  </div>

                  {videoViewMode === 'list' && (
                    <>
                      <select
                        value={platformFilter}
                        onChange={(e) => setPlatformFilter(e.target.value as 'all' | PlatformId)}
                        className="rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-1.5 text-xs font-semibold text-slate-200"
                      >
                        <option value="all">Wszystkie platformy</option>
                        <option value="youtube">Tylko YouTube</option>
                        <option value="tiktok">Tylko TikTok</option>
                        <option value="instagram">Tylko Instagram</option>
                      </select>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as 'views' | 'recent' | 'likes' | 'er')}
                        className="rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-1.5 text-xs font-semibold text-slate-200"
                      >
                        <option value="views">Sortuj: wyświetlenia</option>
                        <option value="recent">Sortuj: najnowsze</option>
                        <option value="likes">Sortuj: polubienia</option>
                        <option value="er">Sortuj: % zaangażowania</option>
                      </select>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setVideoDraft({
                      platform: 'youtube',
                      title: '',
                      url: '',
                      episodeKey: data?.studioStats.episodes[0]?.id || '',
                      publishedAt: new Date().toISOString().slice(0, 10),
                      views: '0',
                      likes: '0',
                      comments: '0',
                      shares: '0',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f2636] border border-[#323b50] px-3 py-1.5 text-xs font-bold text-white hover:border-[#ffe600] hover:text-[#ffe600] transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Dodaj film ręcznie
                </button>
              </div>

              {(data?.videos.length ?? 0) === 0 ? (
                <div className="rounded-xl border border-dashed border-[#2c3448] bg-[#0f1219] px-4 py-10 text-center">
                  <p className="text-xs font-bold text-slate-300">Brak jeszcze opublikowanych filmów w panelu</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Gdy opublikujesz odcinek (np. „Śliskie wyjście na sushi”) i zsynchronizujesz konto — albo dodasz link ręcznie — połączysz tu wyświetlenia z YT + TikToka + Instagrama dla jednego odcinka!
                  </p>
                </div>
              ) : videoViewMode === 'episodes' ? (
                <div className="space-y-2.5">
                  {episodeRollups.map((g) => {
                    const ytPct = g.totalViews > 0 ? (g.byPlatform.youtube / g.totalViews) * 100 : 0;
                    const ttPct = g.totalViews > 0 ? (g.byPlatform.tiktok / g.totalViews) * 100 : 0;
                    const igPct = g.totalViews > 0 ? (g.byPlatform.instagram / g.totalViews) * 100 : 0;
                    return (
                      <div
                        key={g.key}
                        className="rounded-xl border border-[#222838] bg-[#0f1219] p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-white">{g.title}</h3>
                            <p className="text-[11px] text-slate-400">
                              {g.count} {g.count === 1 ? 'wrzutka' : g.count < 5 ? 'wrzutki' : 'wrzutek'} •
                              YT <strong className="text-[#ff8672]">{fmtCompact(g.byPlatform.youtube)}</strong> •
                              TT <strong className="text-[#7ef9f4]">{fmtCompact(g.byPlatform.tiktok)}</strong> •
                              IG <strong className="text-[#f9a8d4]">{fmtCompact(g.byPlatform.instagram)}</strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-4 font-mono text-xs">
                            <div className="text-right">
                              <div className="text-base font-black text-[#ffe600]">{fmtCompact(g.totalViews)}</div>
                              <div className="text-[10px] text-slate-500">wyświetleń</div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-white">{fmtCompact(g.totalLikes)}</div>
                              <div className="text-[10px] text-slate-500">polubień</div>
                            </div>
                          </div>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#1e2432]">
                          {ytPct > 0 && <div style={{ width: `${ytPct}%`, backgroundColor: '#ff3d1f' }} />}
                          {ttPct > 0 && <div style={{ width: `${ttPct}%`, backgroundColor: '#00f2ea' }} />}
                          {igPct > 0 && <div style={{ width: `${igPct}%`, backgroundColor: '#e1306c' }} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Mobile clean card list (no cramped horizontal table scroll) */}
                  <div className="space-y-2.5 md:hidden">
                    {filteredVideos.map((v) => {
                      const meta = PLATFORM_META[v.platform];
                      const er = v.views > 0 ? (((v.likes + v.comments) / v.views) * 100).toFixed(1) : '—';
                      return (
                        <div
                          key={v.id}
                          className="rounded-xl border border-[#242b3c] bg-[#10141c] p-3 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              {v.thumbnailUrl && (
                                <img
                                  src={v.thumbnailUrl}
                                  alt=""
                                  className="h-10 w-14 shrink-0 rounded object-cover border border-[#2a3142]"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                  <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${meta.badgeCls}`}>
                                    {meta.icon('h-2.5 w-2.5')}
                                    {meta.short}
                                  </span>
                                  {v.publishedAt && (
                                    <span className="text-[10px] text-slate-500">
                                      {v.publishedAt.slice(0, 10)}
                                    </span>
                                  )}
                                </div>
                                {v.url ? (
                                  <a
                                    href={v.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="line-clamp-2 text-xs font-bold text-white hover:text-[#ffe600]"
                                  >
                                    {v.title}
                                  </a>
                                ) : (
                                  <span className="line-clamp-2 text-xs font-bold text-white">{v.title}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setVideoDraft({
                                    id: v.id,
                                    platform: v.platform,
                                    title: v.title,
                                    url: v.url || '',
                                    episodeKey: v.episodeKey || '',
                                    publishedAt: (v.publishedAt || new Date().toISOString()).slice(0, 10),
                                    views: String(v.views),
                                    likes: String(v.likes),
                                    comments: String(v.comments),
                                    shares: String(v.shares),
                                  })
                                }
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#232938] hover:text-white cursor-pointer"
                                aria-label="Edytuj"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteVideo(v.id, v.title)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                                aria-label="Usuń"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#161b26] px-2.5 py-1.5 text-center font-mono">
                            <div>
                              <div className="text-[9px] text-slate-500 font-sans">Wyśw.</div>
                              <div className="text-[11px] font-bold text-white">{fmtCompact(v.views)}</div>
                            </div>
                            <div>
                              <div className="text-[9px] text-slate-500 font-sans">Lajki</div>
                              <div className="text-[11px] font-semibold text-slate-200">{fmtCompact(v.likes)}</div>
                            </div>
                            <div>
                              <div className="text-[9px] text-slate-500 font-sans">Kom.</div>
                              <div className="text-[11px] font-semibold text-slate-300">{fmtCompact(v.comments)}</div>
                            </div>
                            <div>
                              <div className="text-[9px] text-slate-500 font-sans">ER</div>
                              <div className="text-[11px] font-bold text-[#ffe600]">{er === '—' ? '—' : `${er}%`}</div>
                            </div>
                          </div>

                          <select
                            value={v.episodeKey || ''}
                            onChange={(e) => handleLinkVideoEpisode(v.id, e.target.value)}
                            className="w-full rounded-lg border border-[#2a3142] bg-[#0d1017] px-2.5 py-1.5 text-[11px] text-slate-300"
                          >
                            <option value="">Odcinek ze studia: — brak —</option>
                            {(data?.studioStats.episodes || []).map((ep) => (
                              <option key={ep.id} value={ep.id}>
                                Odcinek: {ep.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop full table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#222838] text-[10.5px] uppercase tracking-wider text-slate-500">
                        <th className="py-2 pr-3">Platforma</th>
                        <th className="py-2 pr-3">Film</th>
                        <th className="py-2 pr-3">Odcinek ze studia</th>
                        <th className="py-2 pr-3 text-right">Wyświetlenia</th>
                        <th className="py-2 pr-3 text-right">Polubienia</th>
                        <th className="py-2 pr-3 text-right">Kom.</th>
                        <th className="py-2 pr-2 text-right">ER</th>
                        <th className="py-2 text-right">Akcje</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1d2230]">
                      {filteredVideos.map((v) => {
                        const meta = PLATFORM_META[v.platform];
                        const er = v.views > 0 ? (((v.likes + v.comments) / v.views) * 100).toFixed(1) : '—';
                        return (
                          <tr key={v.id} className="hover:bg-[#181d28]/70 transition">
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}>
                                {meta.icon('h-3 w-3')}
                                {meta.short}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 max-w-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {v.thumbnailUrl && (
                                  <img
                                    src={v.thumbnailUrl}
                                    alt=""
                                    className="h-8 w-12 shrink-0 rounded object-cover border border-[#2a3142]"
                                  />
                                )}
                                <div className="min-w-0">
                                  {v.url ? (
                                    <a
                                      href={v.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="truncate block font-semibold text-white hover:text-[#ffe600]"
                                    >
                                      {v.title}
                                    </a>
                                  ) : (
                                    <span className="truncate block font-semibold text-white">{v.title}</span>
                                  )}
                                  {v.publishedAt && (
                                    <span className="text-[10px] text-slate-500">
                                      {v.publishedAt.slice(0, 10)} • {v.source === 'manual' ? 'ręczny' : 'API'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 pr-3">
                              <select
                                value={v.episodeKey || ''}
                                onChange={(e) => handleLinkVideoEpisode(v.id, e.target.value)}
                                className="max-w-[165px] rounded-md border border-[#2a3142] bg-[#0f1219] px-2 py-1 text-[11px] text-slate-300"
                              >
                                <option value="">— brak —</option>
                                {(data?.studioStats.episodes || []).map((ep) => (
                                  <option key={ep.id} value={ep.id}>
                                    {ep.title}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-bold text-white whitespace-nowrap">
                              {fmtNum(v.views)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-slate-300 whitespace-nowrap">
                              {fmtNum(v.likes)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-slate-400 whitespace-nowrap">
                              {fmtNum(v.comments)}
                            </td>
                            <td className="py-2.5 pr-2 text-right font-mono text-[11px] text-[#ffe600] whitespace-nowrap">
                              {er === '—' ? '—' : `${er}%`}
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVideoDraft({
                                      id: v.id,
                                      platform: v.platform,
                                      title: v.title,
                                      url: v.url || '',
                                      episodeKey: v.episodeKey || '',
                                      publishedAt: (v.publishedAt || new Date().toISOString()).slice(0, 10),
                                      views: String(v.views),
                                      likes: String(v.likes),
                                      comments: String(v.comments),
                                      shares: String(v.shares),
                                    })
                                  }
                                  className="rounded p-1 text-slate-400 hover:bg-[#232938] hover:text-white cursor-pointer"
                                  title="Edytuj"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVideo(v.id, v.title)}
                                  className="rounded p-1 text-slate-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                                  title="Usuń"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
        </>
        )}
      </main>

      {/* ================= MODAL: MANUAL ACCOUNT STATS ================= */}
      {manualAcc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveManualAccount}
            className="w-full max-w-md rounded-2xl border border-[#2d3446] bg-[#14171e] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">
                Wpisz statystyki: {PLATFORM_META[manualAcc.platform].name}
              </h3>
              <button
                type="button"
                onClick={() => setManualAcc(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Działa od razu bez kluczy API — aktualizuje łączne sumy i zapisuje dzisiejszy punkt na wykresie wzrostu.
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="col-span-2 block">
                <span className="text-[11px] text-slate-400">Nick / handle</span>
                <input
                  value={manualAcc.handle}
                  onChange={(e) => setManualAcc({ ...manualAcc, handle: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Łączne wyświetlenia</span>
                <input
                  type="number"
                  min={0}
                  value={manualAcc.totalViews}
                  onChange={(e) => setManualAcc({ ...manualAcc, totalViews: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">{PLATFORM_META[manualAcc.platform].followerLabel}</span>
                <input
                  type="number"
                  min={0}
                  value={manualAcc.followers}
                  onChange={(e) => setManualAcc({ ...manualAcc, followers: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Polubienia</span>
                <input
                  type="number"
                  min={0}
                  value={manualAcc.totalLikes}
                  onChange={(e) => setManualAcc({ ...manualAcc, totalLikes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Komentarze</span>
                <input
                  type="number"
                  min={0}
                  value={manualAcc.totalComments}
                  onChange={(e) => setManualAcc({ ...manualAcc, totalComments: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-[11px] text-slate-400">Liczba opublikowanych filmów</span>
                <input
                  type="number"
                  min={0}
                  value={manualAcc.videoCount}
                  onChange={(e) => setManualAcc({ ...manualAcc, videoCount: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualAcc(null)}
                className="rounded-xl border border-[#2d3548] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={savingModal}
                className="rounded-xl bg-[#ffe600] px-5 py-2 text-xs font-extrabold text-[#0e1014] disabled:opacity-50 cursor-pointer"
              >
                {savingModal ? 'Zapisywanie...' : 'Zapisz snapshot'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: ADD / EDIT VIDEO ================= */}
      {videoDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveVideo}
            className="w-full max-w-md rounded-2xl border border-[#2d3446] bg-[#14171e] p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">
                {videoDraft.id ? 'Edytuj film' : 'Dodaj opublikowany film'}
              </h3>
              <button
                type="button"
                onClick={() => setVideoDraft(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="text-[11px] text-slate-400">Platforma</span>
                <select
                  value={videoDraft.platform}
                  disabled={Boolean(videoDraft.id && !videoDraft.id.startsWith('manual:'))}
                  onChange={(e) => setVideoDraft({ ...videoDraft, platform: e.target.value as PlatformId })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-2 text-white"
                >
                  <option value="youtube">YouTube</option>
                  <option value="tiktok">TikTok</option>
                  <option value="instagram">Instagram</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Data publikacji</span>
                <input
                  type="date"
                  value={videoDraft.publishedAt}
                  onChange={(e) => setVideoDraft({ ...videoDraft, publishedAt: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-2 text-white"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-[11px] text-slate-400">Tytuł filmu</span>
                <input
                  required
                  minLength={2}
                  value={videoDraft.title}
                  onChange={(e) => setVideoDraft({ ...videoDraft, title: e.target.value })}
                  placeholder="np. Śliskie wyjście na sushi | Animowana Historia"
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 text-white"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-[11px] text-slate-400">Link do filmu (opcjonalnie)</span>
                <input
                  type="url"
                  value={videoDraft.url}
                  onChange={(e) => setVideoDraft({ ...videoDraft, url: e.target.value })}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 text-white"
                />
              </label>
              <label className="col-span-2 block">
                <span className="text-[11px] text-slate-400">Powiąż z odcinkiem (do sumy YT+TT+IG!)</span>
                <select
                  value={videoDraft.episodeKey}
                  onChange={(e) => setVideoDraft({ ...videoDraft, episodeKey: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-2.5 py-2 text-white"
                >
                  <option value="">— brak —</option>
                  {(data?.studioStats.episodes || []).map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Wyświetlenia</span>
                <input
                  type="number"
                  min={0}
                  value={videoDraft.views}
                  onChange={(e) => setVideoDraft({ ...videoDraft, views: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Polubienia</span>
                <input
                  type="number"
                  min={0}
                  value={videoDraft.likes}
                  onChange={(e) => setVideoDraft({ ...videoDraft, likes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Komentarze</span>
                <input
                  type="number"
                  min={0}
                  value={videoDraft.comments}
                  onChange={(e) => setVideoDraft({ ...videoDraft, comments: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Udostępnienia</span>
                <input
                  type="number"
                  min={0}
                  value={videoDraft.shares}
                  onChange={(e) => setVideoDraft({ ...videoDraft, shares: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2d3548] bg-[#0f1219] px-3 py-2 font-mono text-white"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVideoDraft(null)}
                className="rounded-xl border border-[#2d3548] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={savingModal}
                className="rounded-xl bg-[#ffe600] px-5 py-2 text-xs font-extrabold text-[#0e1014] disabled:opacity-50 cursor-pointer"
              >
                {savingModal ? 'Zapisywanie...' : 'Zapisz'}
              </button>
            </div>
          </form>
        </div>
      )}

      <OAuthConnectModal
        platform={setupPlatform}
        onChangePlatform={setSetupPlatform}
        onClose={() => setSetupPlatform(null)}
        readiness={data?.oauthReady}
        masked={data?.oauthMasked}
        callbacks={data?.callbacks}
        onSaved={({ readiness, masked }) => {
          setData((prev) => (prev ? { ...prev, oauthReady: readiness, oauthMasked: masked } : prev));
          setBanner({ kind: 'ok', text: 'Klucze zapisane bezpośrednio w panelu — Vercel nie jest potrzebny.' });
        }}
        onSyncYouTube={() => handleSync('youtube')}
      />
      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onUnauthorized={() => {
          setPasswordModalOpen(false);
          onLogout?.();
        }}
      />
    </div>
    </>
  );
};

const PlatformRatioBar: React.FC<{
  accounts: PanelAccount[];
  valueOf: (a: PanelAccount) => number;
}> = ({ accounts, valueOf }) => {
  const sum = accounts.reduce((acc, a) => acc + Math.max(0, valueOf(a)), 0);
  if (sum <= 0) {
    return <div className="h-1.5 w-full rounded-full bg-[#1f2533]" />;
  }
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#1f2533]">
      {accounts.map((a) => {
        const pct = (Math.max(0, valueOf(a)) / sum) * 100;
        if (pct <= 0) return null;
        return (
          <div
            key={a.platform}
            style={{ width: `${pct}%`, backgroundColor: PLATFORM_META[a.platform].color }}
            title={`${PLATFORM_META[a.platform].name}: ${fmtNum(valueOf(a))} (${Math.round(pct)}%)`}
          />
        );
      })}
    </div>
  );
};

export default PanelPage;
