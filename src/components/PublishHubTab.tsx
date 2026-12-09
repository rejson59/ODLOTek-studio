import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useConfirm } from './ConfirmDialog';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  ImagePlus,
  Instagram,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
  Youtube,
} from 'lucide-react';

type Platform = 'youtube' | 'tiktok' | 'instagram';
type QueueStatus =
  | 'idea'
  | 'draft'
  | 'ready'
  | 'scheduled'
  | 'uploading'
  | 'sent_draft'
  | 'published'
  | 'failed';

interface QueueItem {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: 'owner' | 'agent';
  platform: Platform;
  kind: 'video' | 'short' | 'part' | 'teaser' | 'reel';
  status: QueueStatus;
  episodeId: string | null;
  partLabel: string;
  title: string;
  caption: string;
  pinnedComment: string;
  tags: string;
  visibility: 'private' | 'unlisted' | 'public' | 'draft';
  scheduledFor: string | null;
  mediaPath: string | null;
  mediaFilename: string | null;
  mediaSizeBytes: number | null;
  thumbPath: string | null;
  remoteId: string | null;
  remoteUrl: string | null;
  lastError: string | null;
  notes: string;
}

interface AccountCap {
  platform: Platform;
  connected: boolean;
  handle: string;
  canPublish: boolean;
  hasReadOnlyToken: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  callbackUrl: string;
}

interface Readiness {
  youtube: boolean;
  youtubeApiKey: boolean;
  tiktok: boolean;
  instagram: boolean;
}

interface PublishHubTabProps {
  localDev?: boolean;
  onOpenSetupGuide: (platform: Platform) => void;
}

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
  </svg>
);

const STATUS_META: Record<QueueStatus, { label: string; cls: string }> = {
  idea: { label: 'Pomysł', cls: 'border-violet-400/35 bg-violet-500/15 text-violet-200' },
  draft: { label: 'Szkic', cls: 'border-slate-500/40 bg-slate-500/15 text-slate-200' },
  ready: { label: 'Gotowy', cls: 'border-[#ffe600]/45 bg-[#ffe600]/15 text-[#ffe600]' },
  scheduled: { label: 'Zaplanowany', cls: 'border-[#00d8ff]/45 bg-[#00d8ff]/15 text-[#7cecff]' },
  uploading: { label: 'Wysyłanie...', cls: 'border-amber-400/45 bg-amber-500/15 text-amber-200' },
  sent_draft: { label: 'Wysłany szkic', cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200' },
  published: { label: 'Opublikowany', cls: 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200' },
  failed: { label: 'Błąd', cls: 'border-red-400/50 bg-red-500/15 text-red-200' },
};

const PLATFORM_INFO: Record<Platform, { label: string; cls: string; envKeys: string[] }> = {
  youtube: {
    label: 'YouTube',
    cls: 'border-[#ff3d1f]/40 bg-[#ff3d1f]/12 text-[#ff8b78]',
    envKeys: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'],
  },
  tiktok: {
    label: 'TikTok',
    cls: 'border-[#00f2ea]/40 bg-[#00f2ea]/10 text-[#6dfaf4]',
    envKeys: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
  },
  instagram: {
    label: 'Instagram',
    cls: 'border-pink-500/40 bg-pink-500/12 text-pink-300',
    envKeys: ['META_APP_ID', 'META_APP_SECRET'],
  },
};

function safeCopy(text: string): void {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text: string): void {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch {}
}

function fmtMb(bytes?: number | null): string {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
}

function putFileWithProgress(
  url: string,
  file: File,
  contentType: string,
  onPct: (pct: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Content-Type', contentType || file.type || 'application/octet-stream');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onPct(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onPct(100);
        resolve(xhr.responseText || '');
      } else {
        reject(new Error(`Upload HTTP ${xhr.status}: ${(xhr.responseText || '').slice(0, 140)}`));
      }
    };
    xhr.onerror = () => reject(new Error('Błąd sieci podczas wysyłania pliku (CORS lub połączenie).'));
    xhr.send(file);
  });
}

export const PublishHubTab: React.FC<PublishHubTabProps> = ({ localDev, onOpenSetupGuide }) => {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [accounts, setAccounts] = useState<AccountCap[]>([]);
  const [readiness, setReadiness] = useState<Readiness>({
    youtube: false,
    youtubeApiKey: false,
    tiktok: false,
    instagram: false,
  });
  const [filter, setFilter] = useState<'all' | Platform | 'agent'>('all');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [showCliHelp, setShowCliHelp] = useState(false);

  // Per-item active upload progress
  const [busyMap, setBusyMap] = useState<Record<string, { label: string; pct?: number }>>({});

  // Edit / New modal draft
  const [draft, setDraft] = useState<Partial<QueueItem> | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const loadData = useCallback(async () => {
    if (localDev) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const r = await fetch('/api/admin/publish');
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setItems(j.items || []);
      setAccounts(j.accounts || []);
      if (j.readiness) setReadiness(j.readiness);
    } catch (e: any) {
      setToast({ kind: 'err', text: e?.message || 'Nie udało się pobrać kolejki.' });
    } finally {
      setLoading(false);
    }
  }, [localDev]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const setItemBusy = (id: string, val: { label: string; pct?: number } | null) => {
    setBusyMap((prev) => {
      const next = { ...prev };
      if (val) next[id] = val;
      else delete next[id];
      return next;
    });
  };

  const copyTxt = (key: string, txt: string) => {
    safeCopy(txt);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
  };

  const accByPlatform = useMemo(() => {
    const m: Partial<Record<Platform, AccountCap>> = {};
    for (const a of accounts) m[a.platform] = a;
    return m;
  }, [accounts]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'agent') return items.filter((i) => i.createdBy === 'agent');
    return items.filter((i) => i.platform === filter);
  }, [items, filter]);

  const agentCount = useMemo(
    () => items.filter((i) => i.createdBy === 'agent').length,
    [items]
  );

  const firstMissingPlatform = (['youtube', 'tiktok', 'instagram'] as const).find(
    (pf) => !readiness[pf]
  ) || 'youtube';
  const needsSetup = (['youtube', 'tiktok', 'instagram'] as const).some((pf) => !readiness[pf]);

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSavingDraft(true);
    try {
      const r = await fetch('/api/admin/publish?action=save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, clearError: true }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      setDraft(null);
      setToast({ kind: 'ok', text: 'Zapisano wpis w kolejce.' });
      await loadData();
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Błąd zapisu.' });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDelete = async (item: QueueItem) => {
    const accepted = await confirm({
      title: 'Usunąć wpis z kolejki?',
      description: `„${item.title || item.id}” zniknie z kolejki publikacji. Samego filmu na YouTube to nie usuwa.`,
      confirmLabel: 'Usuń wpis',
      tone: 'danger',
    });
    if (!accepted) return;
    try {
      const r = await fetch('/api/admin/publish?action=delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Nie udało się usunąć.' });
    }
  };

  // Direct browser -> Supabase Storage signed upload (skips Vercel 4.5 MB limit!)
  const handleAttachFile = async (item: QueueItem, file: File, role: 'video' | 'thumb') => {
    setItemBusy(item.id, {
      label: role === 'thumb' ? 'Wysyłanie miniatury...' : 'Wgrywanie wideo do bufora...',
      pct: 2,
    });
    try {
      const signRes = await fetch('/api/admin/publish?action=media-upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId: item.id, role, filename: file.name }),
      });
      const signJson = await signRes.json();
      if (!signRes.ok || !signJson.uploadUrl) {
        throw new Error(signJson?.error || 'Nie udało się wygenerować linku uploadu.');
      }
      await putFileWithProgress(
        signJson.uploadUrl,
        file,
        file.type || (role === 'thumb' ? 'image/png' : 'video/mp4'),
        (pct) =>
          setItemBusy(item.id, {
            label: role === 'thumb' ? 'Miniatura...' : 'Wgrywanie MP4...',
            pct,
          })
      );
      const savePayload =
        role === 'thumb'
          ? { ...item, thumbPath: signJson.path }
          : {
              ...item,
              mediaPath: signJson.path,
              mediaFilename: file.name,
              mediaSizeBytes: file.size,
              status: item.status === 'idea' || item.status === 'draft' ? 'ready' : item.status,
            };
      // Plik jest już w Storage — jeśli zapisu metadanych nie sprawdzimy,
      // użytkownik zobaczy „sukces”, a w kolejce zostanie wpis bez pliku.
      const saveRes = await fetch('/api/admin/publish?action=save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savePayload),
      });
      if (!saveRes.ok) {
        const saveErr = await saveRes.json().catch(() => ({}));
        throw new Error(
          saveErr?.error ||
            `Plik wysłany, ale nie udało się zapisać wpisu (HTTP ${saveRes.status}). Spróbuj ponownie.`
        );
      }
      setToast({
        kind: 'ok',
        text: role === 'thumb' ? 'Miniatura podpięta.' : `Podpięto ${file.name} (${fmtMb(file.size)}).`,
      });
      await loadData();
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Błąd wysyłania pliku.' });
    } finally {
      setItemBusy(item.id, null);
    }
  };

  const handleCleanupMedia = async (item: QueueItem) => {
    try {
      const cleanupRes = await fetch('/api/admin/publish?action=media-cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId: item.id }),
      });
      if (!cleanupRes.ok) {
        const info = await cleanupRes.json().catch(() => ({}));
        throw new Error(info?.error || 'Nie udało się usunąć pliku z chmury.');
      }
      setToast({ kind: 'ok', text: 'Usunięto tymczasowy plik z chmury.' });
      await loadData();
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Błąd czyszczenia.' });
    }
  };

  // Direct browser -> YouTube Resumable Upload (handles large 1080p MP4s straight from PC!)
  const handleDirectYouTubeUpload = async (item: QueueItem, file: File) => {
    const safeVis = item.visibility === 'public' ? 'public' : item.visibility === 'unlisted' ? 'unlisted' : 'private';
    if (
      safeVis === 'public' &&
      !(await confirm({
        title: 'Publikacja PUBLICZNA na YouTube',
        description: 'Ten wpis ma widoczność publiczną. Film będzie od razu widoczny dla wszystkich.',
        confirmLabel: 'Publikuj publicznie',
        tone: 'warning',
      }))
    ) {
      return;
    }
    setItemBusy(item.id, { label: 'Łączenie z YouTube...', pct: 1 });
    try {
      const initRes = await fetch('/api/admin/publish?action=youtube-init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queueId: item.id,
          fileSize: file.size,
          mimeType: file.type || 'video/mp4',
          title: item.title,
          caption: item.caption,
          tags: item.tags,
          visibility: safeVis,
        }),
      });
      const initJson = await initRes.json();
      if (!initRes.ok || !initJson.uploadUrl) {
        throw new Error(initJson?.error || 'Błąd inicjalizacji uploadu YouTube.');
      }

      const respText = await putFileWithProgress(
        initJson.uploadUrl,
        file,
        file.type || 'video/mp4',
        (pct) => setItemBusy(item.id, { label: 'Wysyłanie na YouTube...', pct })
      );
      const uploaded = JSON.parse(respText || '{}');
      const videoId = uploaded?.id;
      if (!videoId) throw new Error('YouTube nie zwrócił ID filmu.');

      setItemBusy(item.id, { label: 'Zapisywanie + miniatura...', pct: 100 });
      const compRes = await fetch('/api/admin/publish?action=youtube-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queueId: item.id,
          videoId,
          visibility: safeVis,
          thumbPath: item.thumbPath,
          pinnedComment: item.pinnedComment,
          postComment: Boolean(item.pinnedComment?.trim() && safeVis !== 'private'),
        }),
      });
      const compJson = await compRes.json();
      if (!compRes.ok) throw new Error(compJson?.error || 'Błąd finalizacji YT.');
      const warn = compJson.warnings?.length ? ` (${compJson.warnings.join(', ')})` : '';
      setToast({ kind: 'ok', text: `Wgrano na YouTube jako ${safeVis.toUpperCase()}!${warn}` });
      await loadData();
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Upload YouTube nie powiódł się.' });
      await loadData();
    } finally {
      setItemBusy(item.id, null);
    }
  };

  const handleUpdateYouTubeMeta = async (item: QueueItem) => {
    if (!item.remoteId) return;
    setItemBusy(item.id, { label: 'Aktualizacja metadanych YT...' });
    try {
      const r = await fetch('/api/admin/publish?action=youtube-update-meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queueId: item.id,
          videoId: item.remoteId,
          title: item.title,
          caption: item.caption,
          tags: item.tags,
          visibility: item.visibility,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || 'Błąd aktualizacji YT.');
      setToast({ kind: 'ok', text: 'Zaktualizowano tytuł/opis na YouTube.' });
      await loadData();
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Błąd.' });
    } finally {
      setItemBusy(item.id, null);
    }
  };

  const handleSendTikTokDraft = async (item: QueueItem) => {
    if (!item.mediaPath) {
      setToast({ kind: 'err', text: 'Najpierw kliknij „Podepnij MP4” przy tym wpisie.' });
      return;
    }
    if (
      !(await confirm({
        title: 'Wyślij szkic do TikToka',
        description: 'Plik trafi do skrzynki jako szkic — nie opublikuje się publicznie bez Twojej akceptacji w aplikacji.',
        confirmLabel: 'Wyślij szkic',
        tone: 'default',
      }))
    ) {
      return;
    }
    setItemBusy(item.id, { label: 'Wysyłanie szkicu do TikToka...' });
    try {
      const r = await fetch('/api/admin/publish?action=tiktok-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueId: item.id, mediaPath: item.mediaPath }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || 'Błąd wysyłki na TikToka.');
      setToast({
        kind: 'ok',
        text: j.note || 'Wysłano do skrzynki TikToka jako szkic! Otwórz powiadomienie w apce.',
      });
      await loadData();
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Błąd TikToka.' });
      await loadData();
    } finally {
      setItemBusy(item.id, null);
    }
  };

  const handlePublishIgReel = async (item: QueueItem) => {
    if (!item.mediaPath) {
      setToast({ kind: 'err', text: 'Najpierw podepnij pionowy plik MP4 (9:16).' });
      return;
    }
    if (
      !(await confirm({
        title: 'Rolka zostanie opublikowana',
        description:
          'Instagram API nie obsługuje prywatnych szkiców — po przetworzeniu Rolka będzie widoczna publicznie na @odlotek_yt.',
        confirmLabel: 'Opublikuj Rolku',
        tone: 'warning',
      }))
    ) {
      return;
    }
    setItemBusy(item.id, { label: 'Przesyłanie Rolki do Meta...' });
    try {
      const cRes = await fetch('/api/admin/publish?action=instagram-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queueId: item.id,
          mediaPath: item.mediaPath,
          thumbPath: item.thumbPath,
          caption: item.caption,
        }),
      });
      const cJson = await cRes.json();
      if (!cRes.ok || !cJson.containerId) throw new Error(cJson?.error || 'Błąd kontenera IG.');

      // Poll until FINISHED (up to ~60s)
      let ready = false;
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => window.setTimeout(r, 4000));
        setItemBusy(item.id, { label: `Instagram przetwarza wideo (${i + 1}/15)...` });
        const sRes = await fetch('/api/admin/publish?action=instagram-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ containerId: cJson.containerId }),
        });
        const sJson = await sRes.json();
        if (sJson.statusCode === 'FINISHED') {
          ready = true;
          break;
        }
        if (sJson.statusCode === 'ERROR' || sJson.statusCode === 'EXPIRED') {
          throw new Error(`Meta odrzuciło plik: ${sJson.detail || sJson.statusCode}`);
        }
      }
      if (!ready) {
        throw new Error('Przetwarzanie trwa dłużej — spróbuj ponownie za chwilę.');
      }

      setItemBusy(item.id, { label: 'Publikowanie Rolki...' });
      const pRes = await fetch('/api/admin/publish?action=instagram-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queueId: item.id,
          containerId: cJson.containerId,
          pinnedComment: item.pinnedComment,
          postComment: Boolean(item.pinnedComment?.trim()),
        }),
      });
      const pJson = await pRes.json();
      if (!pRes.ok) throw new Error(pJson?.error || 'Błąd publikacji Rolki.');
      setToast({ kind: 'ok', text: 'Rolka opublikowana na Instagramie!' });
      await loadData();
    } catch (err: any) {
      setToast({ kind: 'err', text: err?.message || 'Błąd Instagrama.' });
      await loadData();
    } finally {
      setItemBusy(item.id, null);
    }
  };

  if (localDev) {
    return (
      <div className="rounded-2xl border border-[#2a3142] bg-[#141821] p-6 text-center text-xs text-slate-300">
        Kolejka publikacji i OAuth działają na produkcji (<strong>odlotek.vercel.app/panel#kolejka</strong>) z podpiętym Supabase.
      </div>
    );
  }

  return (
    <>
      {confirmDialog}
    <div className="space-y-4">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
            toast.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
              : 'border-red-500/40 bg-red-500/12 text-red-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.kind === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            )}
            {toast.text}
          </span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Visual setup runway — replaces a wall of tutorial text */}
      {needsSetup && (
        <section className="relative overflow-hidden rounded-3xl border border-[#33425a] bg-[#111824] p-4 sm:p-5">
          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-[#00d8ff]/15 blur-3xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="odlot-float flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#0e1014] bg-[#ffe600] text-lg shadow-[3px_3px_0_#0e1014]">🎮</span>
              <div>
                <h2 className="text-sm font-black text-white">Podłączanie bez czytania instrukcji</h2>
                <p className="text-[10.5px] font-medium text-slate-400">3 ruchy • bez Vercela • klucze zostają u Ciebie</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenSetupGuide(firstMissingPlatform)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffe600] px-3.5 py-2 text-xs font-black text-[#0e1014] shadow-[2px_2px_0_#0e1014] hover:-translate-y-0.5 transition cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Zacznij
            </button>
          </div>
          <div className="relative mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { no: '01', icon: <span className="flex -space-x-1"><Youtube className="h-5 w-5 text-[#ff3d1f]" /><TikTokIcon className="h-5 w-5 text-[#00f2ea]" /><Instagram className="h-5 w-5 text-[#e1306c]" /></span>, title: 'WYBIERZ', note: 'konto' },
              { no: '02', icon: <Copy className="h-5 w-5 text-[#ffe600]" />, title: 'WKLEJ', note: 'adres + klucze' },
              { no: '03', icon: <Link2 className="h-5 w-5 text-emerald-300" />, title: 'POŁĄCZ', note: 'i gotowe' },
            ].map((step, i) => (
              <div key={step.no} className="relative min-h-[98px] rounded-2xl border border-[#2d384d] bg-[#171f2d] p-3">
                {i < 2 && <span className="absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 text-lg font-black text-[#00d8ff] sm:block">→</span>}
                <div className="mb-2 flex items-start justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a475e] bg-[#0d111a]">{step.icon}</span><span className="font-mono text-[9px] font-black text-slate-500">{step.no}</span></div>
                <div className="text-[10px] font-black tracking-wide text-white">{step.title}</div>
                <div className="text-[9.5px] font-medium text-slate-400">{step.note}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3 Connected accounts control bar */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {(['youtube', 'tiktok', 'instagram'] as const).map((pf) => {
          const cap = accByPlatform[pf];
          const envReady = readiness[pf];
          const info = PLATFORM_INFO[pf];
          const Icon = pf === 'youtube' ? Youtube : pf === 'instagram' ? Instagram : TikTokIcon;
          return (
            <div
              key={pf}
              className="rounded-2xl border border-[#262c3b] bg-[#141821] p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl border ${info.cls}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-xs font-black text-white">{info.label}</div>
                    <div className="font-mono text-[10.5px] text-slate-400">
                      {cap?.handle || (pf === 'youtube' ? '@ODLOTek-yt' : pf === 'tiktok' ? '@rejson059' : '@odlotek_yt')}
                    </div>
                  </div>
                </div>
                {cap?.canPublish ? (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-black text-emerald-300">
                    Pełna kontrola
                  </span>
                ) : cap?.hasReadOnlyToken ? (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-black text-amber-200">
                    Tylko staty
                  </span>
                ) : (
                  <span className="rounded-full border border-[#2f3649] bg-[#1b202d] px-2 py-0.5 text-[9.5px] font-bold text-slate-400">
                    {envReady ? 'Gotowe do połączenia' : 'Brak kluczy — dodaj w panelu'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {envReady ? (
                  <a
                    href={`/api/admin/social-oauth?action=start&platform=${pf}&mode=publish`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#ffe600] px-2.5 py-1.5 text-[11px] font-extrabold text-[#0e1014] hover:bg-[#ffed4a] transition"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {cap?.canPublish ? 'Połącz ponownie' : 'Połącz pełny dostęp'}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSetupGuide(pf)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#00d8ff]/45 bg-[#00d8ff]/12 px-2.5 py-1.5 text-[11px] font-extrabold text-[#7cecff] hover:bg-[#00d8ff]/20 cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Podłącz konto bez Vercela
                  </button>
                )}
                {cap?.callbackUrl && (
                  <button
                    type="button"
                    onClick={() => copyTxt(`cb-${pf}`, cap.callbackUrl)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2c3346] bg-[#10131b] px-2 py-1.5 text-[10px] font-bold text-slate-300 hover:text-white cursor-pointer"
                    title={cap.callbackUrl}
                  >
                    {copiedKey === `cb-${pf}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    URI
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-500">
                {pf === 'youtube'
                  ? 'Upload MP4 (bez limitu 4.5 MB, domyślnie Prywatny) + miniatura + opis.'
                  : pf === 'tiktok'
                  ? 'Wysyła MP4 prosto do skrzynki TikToka jako SZKIC (Draft).'
                  : 'Reels 9:16 + okładka + opis (konto Twórcy/Firmowe + strona FB).'}
              </p>
            </div>
          );
        })}
      </section>

      {/* Toolbar: filters + New entry + CLI help */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: `Wszystko (${items.length})` },
              { id: 'agent', label: `✨ Propozycje (${agentCount})` },
              { id: 'youtube', label: 'YouTube' },
              { id: 'tiktok', label: 'TikTok' },
              { id: 'instagram', label: 'Instagram' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                filter === f.id
                  ? 'border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600]'
                  : 'border-[#2a3142] bg-[#141821] text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCliHelp((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2c3346] bg-[#141821] px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5 text-[#00d8ff]" />
            Skrypt PC
          </button>
          <button
            type="button"
            onClick={loadData}
            className="rounded-lg border border-[#2c3346] bg-[#141821] p-1.5 text-slate-300 hover:text-white cursor-pointer"
            title="Odśwież kolejkę"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() =>
              setDraft({
                platform: 'youtube',
                kind: 'video',
                status: 'draft',
                visibility: 'private',
                title: '',
                caption: '',
                pinnedComment: '',
                tags: '',
                partLabel: '',
                notes: '',
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#ffe600] px-3 py-1.5 text-[11px] font-black text-[#0e1014] hover:bg-[#ffed4a] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Nowy wpis
          </button>
        </div>
      </div>

      {showCliHelp && (
        <div className="rounded-2xl border border-[#00d8ff]/35 bg-[#111622] p-4 space-y-2 text-[11px] text-slate-300">
          <div className="flex items-center justify-between">
            <span className="font-black text-[#7cecff] flex items-center gap-1.5">
              <Terminal className="h-4 w-4" />
              Lokalny skrypt na PC (`scripts/odlotek-cli.mjs`)
            </span>
            <button type="button" onClick={() => setShowCliHelp(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-slate-400">
            Wrzuć do lokalnego <code className="text-slate-200">.env.local</code> klucze z Vercel
            (<code className="text-slate-200">SUPABASE_URL</code>,{' '}
            <code className="text-slate-200">SUPABASE_SERVICE_ROLE_KEY</code>,{' '}
            <code className="text-slate-200">STUDIO_SESSION_SECRET</code>) i odpalaj z repo:
          </p>
          <pre className="overflow-x-auto rounded-lg bg-[#090c12] p-2.5 font-mono text-[10.5px] text-[#ffe600]">
{`npm run cli -- status
npm run cli -- queue
npm run cli -- export-pack q-sushi-yt-full
npm run cli -- upload-yt ./sushi-1080p.mp4 --id q-sushi-yt-full --thumb ./miniatura.png --privacy private`}
          </pre>
        </div>
      )}

      {/* Queue cards */}
      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#262c3b] bg-[#141821] p-10 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Ładowanie kolejki...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[#262c3b] bg-[#141821] p-8 text-center text-xs text-slate-400">
          Brak wpisów w tym filtrze. Dodaj nowy szkic albo wyślij prosto ze Studio → Eksport.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredItems.map((it) => {
            const pf = PLATFORM_INFO[it.platform];
            const st = STATUS_META[it.status] || STATUS_META.draft;
            const cap = accByPlatform[it.platform];
            const busy = busyMap[it.id];
            const PfIcon =
              it.platform === 'youtube' ? Youtube : it.platform === 'instagram' ? Instagram : TikTokIcon;

            return (
              <div
                key={it.id}
                className="rounded-2xl border border-[#262d3e] bg-[#141821] p-3.5 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  {/* Top badges */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${pf.cls}`}>
                        <PfIcon className="h-3 w-3" />
                        {pf.label}
                      </span>
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                      {it.createdBy === 'agent' && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-[#ffe600]/35 bg-[#ffe600]/10 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#ffe600]">
                          <Sparkles className="h-2.5 w-2.5" /> Propozycja
                        </span>
                      )}
                      {it.partLabel && (
                        <span className="text-[10px] font-semibold text-slate-400">{it.partLabel}</span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setDraft({ ...it })}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-[#222838] hover:text-white cursor-pointer"
                        title="Edytuj"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(it)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                        title="Usuń"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title + preview */}
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-white leading-snug">
                      {it.title || '(bez tytułu)'}
                    </h4>
                    {it.caption && (
                      <p className="mt-1 line-clamp-3 whitespace-pre-line text-[11px] leading-relaxed text-slate-300">
                        {it.caption}
                      </p>
                    )}
                    {it.notes && (
                      <p className="mt-1.5 rounded-lg bg-[#0f131c] px-2.5 py-1.5 text-[10.5px] text-slate-400">
                        💡 {it.notes}
                      </p>
                    )}
                  </div>

                  {/* Attached media / remote link */}
                  {(it.mediaFilename || it.thumbPath || it.remoteUrl) && (
                    <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                      {it.mediaFilename && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 border border-emerald-500/30 px-2 py-0.5 text-emerald-200">
                          🎬 {it.mediaFilename} ({fmtMb(it.mediaSizeBytes)})
                        </span>
                      )}
                      {it.thumbPath && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#00d8ff]/12 border border-[#00d8ff]/30 px-2 py-0.5 text-[#7cecff]">
                          🖼️ Miniatura OK
                        </span>
                      )}
                      {(it.mediaPath || it.thumbPath) && (
                        <button
                          type="button"
                          onClick={() => handleCleanupMedia(it)}
                          className="text-slate-400 hover:text-red-300 underline cursor-pointer"
                        >
                          Wyczyść plik
                        </button>
                      )}
                      {it.remoteUrl && (
                        <a
                          href={it.remoteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto inline-flex items-center gap-1 font-bold text-[#ffe600] hover:underline"
                        >
                          Otwórz <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {it.lastError && (
                    <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-[10.5px] text-red-200">
                      ⚠️ {it.lastError}
                    </div>
                  )}

                  {busy && (
                    <div className="space-y-1 rounded-lg border border-[#00d8ff]/35 bg-[#0f131b] p-2">
                      <div className="flex items-center justify-between text-[10.5px] text-[#7cecff]">
                        <span className="flex items-center gap-1.5">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          {busy.label}
                        </span>
                        {busy.pct !== undefined && <span className="font-mono font-bold">{busy.pct}%</span>}
                      </div>
                      {busy.pct !== undefined && (
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#1e2434]">
                          <div
                            className="h-full bg-[#ffe600] transition-all"
                            style={{ width: `${busy.pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Action bar */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#212736]">
                  {/* Copy helpers */}
                  <button
                    type="button"
                    onClick={() => copyTxt(`c-${it.id}`, it.caption || it.title)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2c3346] bg-[#10131b] px-2 py-1.5 text-[10.5px] font-bold text-slate-200 hover:border-[#ffe600] cursor-pointer"
                  >
                    {copiedKey === `c-${it.id}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    Opis
                  </button>
                  {it.pinnedComment && (
                    <button
                      type="button"
                      onClick={() => copyTxt(`p-${it.id}`, it.pinnedComment)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2c3346] bg-[#10131b] px-2 py-1.5 text-[10.5px] font-bold text-slate-200 hover:border-[#00d8ff] cursor-pointer"
                    >
                      {copiedKey === `p-${it.id}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      Kom.
                    </button>
                  )}

                  {/* Thumbnail attach (for YT & IG) */}
                  {(it.platform === 'youtube' || it.platform === 'instagram') && (
                    <label className="inline-flex items-center gap-1 rounded-lg border border-[#2c3346] bg-[#10131b] px-2 py-1.5 text-[10.5px] font-bold text-slate-300 hover:text-white cursor-pointer">
                      <ImagePlus className="h-3 w-3" />
                      Okładka
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={Boolean(busy)}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleAttachFile(it, f, 'thumb');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}

                  {/* Platform-specific direct send */}
                  {it.platform === 'youtube' ? (
                    cap?.canPublish ? (
                      <>
                        <label className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#ff3d1f] px-2.5 py-1.5 text-[10.5px] font-extrabold text-white hover:bg-[#ff5338] cursor-pointer">
                          <Upload className="h-3 w-3" />
                          Wgraj MP4 ({it.visibility === 'public' ? 'Publiczny' : it.visibility === 'unlisted' ? 'Niepubl.' : 'Prywatny'})
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            disabled={Boolean(busy)}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleDirectYouTubeUpload(it, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {it.remoteId && (
                          <button
                            type="button"
                            disabled={Boolean(busy)}
                            onClick={() => handleUpdateYouTubeMeta(it)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#ffe600]/45 bg-[#ffe600]/12 px-2 py-1.5 text-[10.5px] font-bold text-[#ffe600] cursor-pointer"
                            title="Wyślij zmieniony tytuł, opis i tagi na YouTube"
                          >
                            Sync YT
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenSetupGuide('youtube')}
                        className="ml-auto text-[10.5px] font-bold text-slate-400 hover:text-[#ffe600] cursor-pointer"
                      >
                        Połącz YT, by wysyłać →
                      </button>
                    )
                  ) : (
                    <>
                      <label className="inline-flex items-center gap-1 rounded-lg border border-[#2c3346] bg-[#10131b] px-2 py-1.5 text-[10.5px] font-bold text-slate-300 hover:text-white cursor-pointer">
                        <Upload className="h-3 w-3" />
                        {it.mediaPath ? 'Zmień MP4' : 'Podepnij MP4'}
                        <input
                          type="file"
                          accept="video/mp4,video/quicktime"
                          className="hidden"
                          disabled={Boolean(busy)}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleAttachFile(it, f, 'video');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {cap?.canPublish ? (
                        <button
                          type="button"
                          disabled={Boolean(busy) || !it.mediaPath}
                          onClick={() =>
                            it.platform === 'tiktok'
                              ? handleSendTikTokDraft(it)
                              : handlePublishIgReel(it)
                          }
                          className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#ffe600] px-2.5 py-1.5 text-[10.5px] font-extrabold text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-35 cursor-pointer"
                        >
                          <Send className="h-3 w-3" />
                          {it.platform === 'tiktok' ? 'Wyślij jako SZKIC' : 'Opublikuj Rolkę'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenSetupGuide(it.platform)}
                          className="ml-auto text-[10.5px] font-bold text-slate-400 hover:text-[#7cecff] cursor-pointer"
                        >
                          Połącz {pf.label} →
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit modal */}
      {draft && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveDraft}
            className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-2xl sm:rounded-2xl border border-[#2d3548] bg-[#141821] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#242b3b] px-4 py-3">
              <h3 className="text-sm font-black text-white">
                {draft.id ? 'Edytuj wpis w kolejce' : 'Nowy wpis w kolejce'}
              </h3>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 p-4 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-400">Platforma</label>
                  <select
                    value={draft.platform || 'youtube'}
                    onChange={(e) => setDraft({ ...draft, platform: e.target.value as Platform })}
                    className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2 py-1.5 text-white"
                  >
                    <option value="youtube">YouTube</option>
                    <option value="tiktok">TikTok</option>
                    <option value="instagram">Instagram</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-400">Status</label>
                  <select
                    value={draft.status || 'draft'}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as QueueStatus })}
                    className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2 py-1.5 text-white"
                  >
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-400">Widoczność</label>
                  <select
                    value={draft.visibility || 'private'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        visibility: e.target.value as QueueItem['visibility'],
                      })
                    }
                    className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2 py-1.5 text-white"
                  >
                    <option value="private">Prywatny</option>
                    <option value="draft">Szkic</option>
                    <option value="unlisted">Niepubliczny</option>
                    <option value="public">Publiczny</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[10px] font-bold text-slate-400">Tytuł</label>
                  <input
                    required
                    value={draft.title || ''}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="np. Śliskie wyjście na sushi | ODLOTek"
                    className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2.5 py-1.5 text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-slate-400">Etykieta</label>
                  <input
                    value={draft.partLabel || ''}
                    onChange={(e) => setDraft({ ...draft, partLabel: e.target.value })}
                    placeholder="np. Zwiastun YT"
                    className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400">Opis / Caption</label>
                <textarea
                  rows={5}
                  value={draft.caption || ''}
                  onChange={(e) => setDraft({ ...draft, caption: e.target.value })}
                  className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2.5 py-1.5 text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400">
                  Przypięty / pierwszy komentarz
                </label>
                <textarea
                  rows={2}
                  value={draft.pinnedComment || ''}
                  onChange={(e) => setDraft({ ...draft, pinnedComment: e.target.value })}
                  className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2.5 py-1.5 text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400">
                  Tagi (po przecinku)
                </label>
                <input
                  value={draft.tags || ''}
                  onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                  className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-slate-400">
                  Notatka (tylko dla Ciebie)
                </label>
                <input
                  value={draft.notes || ''}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  placeholder="np. Wrzucić 2h po premierze na YT"
                  className="w-full rounded-lg border border-[#2d3548] bg-[#0f131b] px-2.5 py-1.5 text-slate-300"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#242b3b] px-4 py-3">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-lg border border-[#2d3548] px-3.5 py-1.5 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={savingDraft}
                className="rounded-lg bg-[#ffe600] px-4 py-1.5 text-xs font-black text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 cursor-pointer"
              >
                {savingDraft ? 'Zapisywanie...' : 'Zapisz'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
    </>
  );
};
