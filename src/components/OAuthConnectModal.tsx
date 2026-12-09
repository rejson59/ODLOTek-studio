import React, { useEffect, useState } from 'react';
import {
  Check,
  AppWindow,
  ArrowRight,
  BadgeCheck,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileUp,
  Instagram,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useConfirm } from './ConfirmDialog';

export type OAuthPlatform = 'youtube' | 'tiktok' | 'instagram';

export interface OAuthReadinessMap {
  youtube: boolean;
  youtubeApiKey: boolean;
  tiktok: boolean;
  instagram: boolean;
}

export interface OAuthMaskedPlatform {
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasApiKey?: boolean;
  clientIdHint: string;
  apiKeyHint?: string;
  source: 'panel' | 'env' | 'none';
  apiKeySource?: 'panel' | 'env' | 'none';
}

export type OAuthMaskedMap = Record<OAuthPlatform, OAuthMaskedPlatform>;

interface OAuthConnectModalProps {
  platform: OAuthPlatform | null;
  onChangePlatform: (p: OAuthPlatform) => void;
  onClose: () => void;
  readiness?: OAuthReadinessMap;
  masked?: Partial<OAuthMaskedMap>;
  callbacks?: Partial<Record<OAuthPlatform, string>>;
  onSaved: (next: { readiness: OAuthReadinessMap; masked: OAuthMaskedMap }) => void;
  onSyncYouTube?: () => void;
}

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
  </svg>
);

const DOCS: Record<
  OAuthPlatform,
  {
    name: string;
    color: string;
    time: string;
    portalUrl: string;
    portalLabel: string;
    idLabel: string;
    idPlaceholder: string;
    secretLabel: string;
    secretPlaceholder: string;
    tip: string;
    guide: Array<{ step: string; title: string; note: string; Icon: LucideIcon }>;
  }
> = {
  youtube: {
    name: 'YouTube',
    color: '#ff3d1f',
    time: 'około 3 min',
    portalUrl: 'https://console.cloud.google.com/apis/credentials',
    portalLabel: 'Google Cloud',
    idLabel: 'Client ID',
    idPlaceholder: '1234567890-abc...apps.googleusercontent.com',
    secretLabel: 'Client Secret',
    secretPlaceholder: 'GOCSPX-...',
    tip: 'W Google włącz tylko YouTube Data API v3.',
    guide: [
      { step: '01', title: 'Otwórz apkę', note: 'Google Cloud', Icon: AppWindow },
      { step: '02', title: 'Wklej adres', note: 'Redirect URI', Icon: ClipboardCheck },
      { step: '03', title: 'Wrzuć klucze', note: 'ID + Secret', Icon: KeyRound },
    ],
  },
  tiktok: {
    name: 'TikTok',
    color: '#00f2ea',
    time: 'około 5 min',
    portalUrl: 'https://developers.tiktok.com/apps/',
    portalLabel: 'TikTok Dev',
    idLabel: 'Client Key',
    idPlaceholder: 'aw123456...',
    secretLabel: 'Client Secret',
    secretPlaceholder: 'Secret z apki TikTok',
    tip: 'Dodaj Login Kit + Content Posting API. Film poleci jako szkic.',
    guide: [
      { step: '01', title: 'Create app', note: 'TikTok Dev', Icon: AppWindow },
      { step: '02', title: 'Wklej adres', note: 'Redirect URI', Icon: ClipboardCheck },
      { step: '03', title: 'Wrzuć klucze', note: 'Key + Secret', Icon: KeyRound },
    ],
  },
  instagram: {
    name: 'Instagram',
    color: '#e1306c',
    time: 'około 5 min',
    portalUrl: 'https://developers.facebook.com/apps/',
    portalLabel: 'Meta Dev',
    idLabel: 'App ID',
    idPlaceholder: '123456789012345',
    secretLabel: 'App Secret',
    secretPlaceholder: 'Secret z Meta → Basic settings',
    tip: 'Potrzebne konto Twórcy/Firmowe + podpięta Strona FB.',
    guide: [
      { step: '01', title: 'Utwórz apkę', note: 'Meta Dev', Icon: AppWindow },
      { step: '02', title: 'Wklej adres', note: 'Redirect URI', Icon: ClipboardCheck },
      { step: '03', title: 'Wrzuć klucze', note: 'ID + Secret', Icon: KeyRound },
    ],
  },
};

const TIKTOK_APP_SETUP = {
  description: 'A private creator studio for managing and uploading original animated videos to the owner’s TikTok account.',
  terms: 'https://odlotek.vercel.app/terms',
  privacy: 'https://odlotek.vercel.app/privacy',
  review:
    'ODLOTek is a private web studio used only by the owner of the @rejson059 TikTok account. It helps create and manage original 2D animated videos. Login Kit connects only the owner’s TikTok account. Content Posting API is triggered only after the owner selects a queued video in the private panel. The integration sends the selected MP4 to TikTok as a draft for the owner to review. ODLOTek does not auto-post, publish content without an explicit owner action, or manage third-party accounts.',
  scopes: ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list', 'video.upload'],
};

function safeCopy(text: string): void {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
}

export const OAuthConnectModal: React.FC<OAuthConnectModalProps> = ({
  platform,
  onChangePlatform,
  onClose,
  readiness,
  masked,
  callbacks,
  onSaved,
  onSyncYouTube,
}) => {
  const [clientId, setClientId] = useState('');
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [clientSecret, setClientSecret] = useState('');
  const [ytApiKey, setYtApiKey] = useState('');
  const [saving, setSaving] = useState<'save' | 'connect' | 'apikey' | 'clear' | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCb, setCopiedCb] = useState(false);
  const [copiedSetup, setCopiedSetup] = useState<string | null>(null);
  const [jsonLoaded, setJsonLoaded] = useState<string | null>(null);

  useEffect(() => {
    setClientId('');
    setClientSecret('');
    setYtApiKey('');
    setMsg(null);
    setJsonLoaded(null);
    setCopiedSetup(null);
  }, [platform]);

  if (!platform) return null;

  const doc = DOCS[platform];
  const fallbackCallback =
    platform === 'tiktok'
      ? 'https://odlotek.vercel.app/api/tiktok/callback'
      : `https://odlotek.vercel.app/api/admin/social-oauth?action=callback&platform=${platform}`;
  const cbUrl = callbacks?.[platform] || fallbackCallback;
  const isReady =
    platform === 'youtube'
      ? Boolean(readiness?.youtube)
      : platform === 'tiktok'
      ? Boolean(readiness?.tiktok)
      : Boolean(readiness?.instagram);
  const info = masked?.[platform];
  const PlatformIcon = platform === 'youtube' ? Youtube : platform === 'instagram' ? Instagram : TikTokIcon;
  const copySetup = (key: string, value: string) => {
    safeCopy(value);
    setCopiedSetup(key);
    window.setTimeout(() => setCopiedSetup((current) => (current === key ? null : current)), 1600);
  };

  const handleGoogleJsonFile = async (file: File) => {
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      const block = parsed?.web || parsed?.installed || parsed;
      const id = String(block?.client_id || '').trim();
      const sec = String(block?.client_secret || '').trim();
      if (!id || !sec) {
        setMsg({
          kind: 'err',
          text: 'W tym pliku JSON nie ma client_id / client_secret (pobierz JSON z Google Cloud → Dane logowania → OAuth).',
        });
        return;
      }
      setClientId(id);
      setClientSecret(sec);
      setJsonLoaded(file.name);
      setMsg({ kind: 'ok', text: `Wczytano klucze z ${file.name}! Kliknij „Zapisz i połącz”.` });
    } catch {
      setMsg({ kind: 'err', text: 'Nie udało się odczytać pliku JSON.' });
    }
  };

  const submitSave = async (thenConnect: boolean, onlyApiKey = false) => {
    setMsg(null);
    if (onlyApiKey) {
      if (!ytApiKey.trim()) {
        setMsg({ kind: 'err', text: 'Wklej najpierw klucz YouTube API.' });
        return;
      }
    } else if (!isReady && (!clientId.trim() || !clientSecret.trim())) {
      setMsg({
        kind: 'err',
        text: `Wpisz oba pola: ${doc.idLabel} i ${doc.secretLabel}.`,
      });
      return;
    } else if (isReady && !clientId.trim() && !clientSecret.trim() && thenConnect) {
      window.location.href = `/api/admin/social-oauth?action=start&platform=${platform}&mode=publish`;
      return;
    }

    setSaving(onlyApiKey ? 'apikey' : thenConnect ? 'connect' : 'save');
    try {
      const r = await fetch('/api/admin/publish?action=save-oauth-config', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          onlyApiKey
            ? { platform: 'youtube', apiKey: ytApiKey.trim() }
            : {
                platform,
                clientId: clientId.trim() || undefined,
                clientSecret: clientSecret.trim() || undefined,
              }
        ),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.ok) throw new Error(j?.error || `HTTP ${r.status}`);

      if (j.readiness && j.masked) {
        onSaved({ readiness: j.readiness, masked: j.masked });
      }
      setClientId('');
      setClientSecret('');
      setYtApiKey('');

      if (thenConnect) {
        window.location.href = `/api/admin/social-oauth?action=start&platform=${platform}&mode=publish`;
        return;
      }
      if (onlyApiKey) {
        setMsg({ kind: 'ok', text: 'Zapisano klucz API YouTube (zaszyfrowany w Supabase)!' });
        onSyncYouTube?.();
      } else {
        setMsg({
          kind: 'ok',
          text: `Zapisano klucze ${doc.name} (zaszyfrowane AES-256). Możesz od razu kliknąć „Połącz”!`,
        });
      }
    } catch (e: any) {
      setMsg({ kind: 'err', text: e?.message || 'Nie udało się zapisać kluczy.' });
    } finally {
      setSaving(null);
    }
  };

  const handleClear = async () => {
    const accepted = await confirm({
      title: `Usunąć klucze ${doc.name}?`,
      description: 'Zapisane Client ID / Secret znikną z bazy. Aplikację w konsoli dostawcy i tak trzeba odwołać ręcznie.',
      confirmLabel: 'Usuń klucze',
      tone: 'danger',
    });
    if (!accepted) return;
    setSaving('clear');
    setMsg(null);
    try {
      const r = await fetch('/api/admin/publish?action=clear-oauth-config', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      if (j.readiness && j.masked) {
        onSaved({ readiness: j.readiness, masked: j.masked });
      }
      setMsg({ kind: 'ok', text: `Wyczyszczono klucze ${doc.name}.` });
    } catch (e: any) {
      setMsg({ kind: 'err', text: e?.message || 'Błąd czyszczenia.' });
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      {confirmDialog}
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-2xl sm:rounded-2xl border border-[#2d3446] bg-[#14171e] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252a38] px-4 sm:px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#ffe600]" />
            <div>
              <h3 className="text-sm font-black text-white">Podpinanie kont (bez Vercela)</h3>
              <p className="text-[10.5px] text-slate-400">
                Wklejasz raz tutaj — działa od razu, zero restartów
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-[#222838] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Platform tabs */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-[#252a38] bg-[#10131a] px-4 py-2.5">
          {(['youtube', 'tiktok', 'instagram'] as const).map((p) => {
            const d = DOCS[p];
            const ok =
              p === 'youtube'
                ? Boolean(readiness?.youtube || readiness?.youtubeApiKey)
                : p === 'tiktok'
                ? Boolean(readiness?.tiktok)
                : Boolean(readiness?.instagram);
            const Icon = p === 'youtube' ? Youtube : p === 'instagram' ? Instagram : TikTokIcon;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onChangePlatform(p)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold transition cursor-pointer ${
                  platform === p
                    ? 'border-[#ffe600] bg-[#ffe600]/15 text-white'
                    : 'border-[#262c3b] bg-[#181c26] text-slate-400 hover:text-white'
                }`}
              >
                <span style={{ color: d.color }}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                {d.name}
                {ok && <Check className="h-3 w-3 text-emerald-400" />}
              </button>
            );
          })}
        </div>

        {/* Graphic, scan-first guide */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          <section className="relative overflow-hidden rounded-2xl border border-[#313a50] bg-[#101622] p-4 sm:p-5">
            <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full blur-3xl" style={{ background: doc.color, opacity: 0.32 }} />
            <div className="relative flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="odlot-float flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#0e1014] bg-[#f5efe1] shadow-[3px_3px_0_#0e1014]"
                  style={{ color: doc.color }}
                >
                  <PlatformIcon className="h-7 w-7" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-base font-black text-white">Podłącz {doc.name}</h4>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-slate-300">{doc.time}</span>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-slate-300">{doc.tip}</p>
                </div>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-400/10 px-2 py-1 text-[9.5px] font-black text-emerald-300">
                <Lock className="h-3 w-3" /> bez Vercela
              </span>
            </div>
          </section>

          {msg && (
            <div className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${msg.kind === 'ok' ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200' : 'border-red-500/40 bg-red-500/12 text-red-200'}`}>
              {msg.text}
            </div>
          )}

          {/* Visual guide: cards are deliberately readable without a wall of copy */}
          <section>
            <div className="mb-2 flex items-center justify-between px-0.5">
              <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Trzy ruchy i git</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#ffe600]"><Sparkles className="h-3 w-3" /> bez deploya</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {doc.guide.map(({ step, title, note, Icon }, index) => {
                const action = index === 0 ? 'portal' : index === 1 ? 'copy' : 'form';
                const contents = <>
                  <div className="mb-3 flex items-start justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0e1014] bg-[#f5efe1] text-[#0e1014] shadow-[2px_2px_0_#0e1014]"><Icon className="h-4 w-4" /></span>
                    <span className="font-mono text-[10px] font-black text-slate-500">{step}</span>
                  </div>
                  <div className="text-[11px] font-black leading-tight text-white">{title}</div>
                  <div className="mt-0.5 text-[9.5px] font-medium text-slate-400">{note}</div>
                </>;
                const cls = `relative min-h-[124px] overflow-hidden rounded-2xl border p-3 text-left transition ${action === 'portal' ? 'border-[#00d8ff]/50 bg-[#00d8ff]/10 hover:bg-[#00d8ff]/18' : action === 'copy' ? 'border-[#ffe600]/50 bg-[#ffe600]/10 hover:bg-[#ffe600]/18' : 'border-[#e1306c]/40 bg-[#e1306c]/10'}`;
                if (action === 'portal') return <a key={step} href={doc.portalUrl} target="_blank" rel="noopener noreferrer" className={cls}>{contents}<ExternalLink className="absolute bottom-3 right-3 h-3.5 w-3.5 text-[#7cecff]" /></a>;
                if (action === 'copy') return <button key={step} type="button" onClick={() => { safeCopy(cbUrl); setCopiedCb(true); window.setTimeout(() => setCopiedCb(false), 1500); }} className={`${cls} cursor-pointer`}>{contents}<span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#ffe600] px-1.5 py-0.5 text-[8.5px] font-black text-[#0e1014]">{copiedCb ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}{copiedCb ? 'OK' : 'KOPIUJ'}</span></button>;
                return <div key={step} className={cls}>{contents}<ArrowRight className="absolute bottom-3 right-3 h-3.5 w-3.5 text-pink-300" /></div>;
              })}
            </div>
          </section>

          {/* Copyable URI, still present but tucked into a compact visual strip */}
          <div className="flex items-center gap-2 rounded-xl border border-[#2a3142] bg-[#0b0f18] p-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#ffe600] text-[#0e1014]"><Copy className="h-3.5 w-3.5" /></span>
            <p className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-[#7cecff] select-all">{cbUrl}</p>
            <button type="button" onClick={() => { safeCopy(cbUrl); setCopiedCb(true); window.setTimeout(() => setCopiedCb(false), 1500); }} className="shrink-0 rounded-lg border border-[#354158] bg-[#1b2231] px-2 py-1 text-[10px] font-black text-white hover:border-[#ffe600] cursor-pointer">{copiedCb ? 'Skopiowane' : 'Adres'}</button>
          </div>

          {/* TikTok requires these public app details before its products can be configured. */}
          {platform === 'tiktok' && (
            <section className="overflow-hidden rounded-2xl border border-[#00f2ea]/45 bg-[#07191b] p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00f2ea] text-[#071012]">🎬</span><div><h5 className="text-[12px] font-black text-white">TikTok Dev: wypełnij apkę</h5><p className="text-[9.5px] text-[#b8faf7]/70">Zapisz. Review i demo zostaw na sam koniec.</p></div></div>
                <span className="rounded-full border border-[#00f2ea]/35 bg-[#00f2ea]/10 px-2 py-0.5 text-[9px] font-black text-[#6dfaf4]">PRODUCTION</span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-[132px_1fr]">
                <div className="rounded-xl border border-[#00f2ea]/35 bg-[#0d1219] p-2">
                  <img src="/branding/odlotek-tiktok-app-icon.png" alt="Ikona aplikacji ODLOTek do TikTok Dev" className="aspect-square w-full rounded-lg object-cover" />
                  <a href="/branding/odlotek-tiktok-app-icon.png" download className="mt-2 flex items-center justify-center gap-1 rounded-lg bg-[#00f2ea] px-2 py-1.5 text-[9.5px] font-black text-[#071012] hover:bg-[#8cfff9]"><FileUp className="h-3 w-3" /> Pobierz PNG</a>
                  <a href="/review/ODLOTek-TikTok-sandbox-review-demo.mp4" download className="mt-1.5 flex items-center justify-center gap-1 rounded-lg border border-[#00f2ea]/45 bg-[#00f2ea]/10 px-2 py-1.5 text-[9.5px] font-black text-[#a7fffb] hover:bg-[#00f2ea]/18"><FileUp className="h-3 w-3" /> Pobierz demo MP4</a>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#2a4950] bg-[#0d1219] p-3"><div className="text-[9px] font-black uppercase tracking-wide text-[#6dfaf4]">Basic info</div><div className="mt-1 text-[11px] font-bold text-white">Kategoria: Entertainment</div><div className="text-[10px] text-slate-400">Platforma: tylko Web</div></div>
                  <div className="rounded-xl border border-[#2a4950] bg-[#0d1219] p-3"><div className="text-[9px] font-black uppercase tracking-wide text-[#6dfaf4]">Następnie</div><div className="mt-1 text-[11px] font-bold text-white">Products</div><div className="text-[10px] text-slate-400">Login Kit + Content Posting API</div></div>
                  <button type="button" onClick={() => copySetup('tt-description', TIKTOK_APP_SETUP.description)} className="relative min-h-[72px] rounded-xl border border-[#2a4950] bg-[#0d1219] p-3 text-left hover:border-[#00f2ea]/70 cursor-pointer"><div className="text-[9px] font-black uppercase tracking-wide text-[#6dfaf4]">Opis aplikacji</div><div className="mt-1 pr-8 text-[10px] leading-snug text-slate-300">{TIKTOK_APP_SETUP.description}</div><span className="absolute right-2 top-2 rounded bg-[#00f2ea] px-1.5 py-0.5 text-[8px] font-black text-[#071012]">{copiedSetup === 'tt-description' ? 'OK' : 'KOPIUJ'}</span></button>
                  <button type="button" onClick={() => copySetup('tt-review', TIKTOK_APP_SETUP.review)} className="relative min-h-[72px] rounded-xl border border-[#2a4950] bg-[#0d1219] p-3 text-left hover:border-[#00f2ea]/70 cursor-pointer"><div className="text-[9px] font-black uppercase tracking-wide text-[#6dfaf4]">App review</div><div className="mt-1 pr-8 text-[10px] leading-snug text-slate-300">Gotowy angielski opis działania — wklej niżej w TikTok Dev.</div><span className="absolute right-2 top-2 rounded bg-[#00f2ea] px-1.5 py-0.5 text-[8px] font-black text-[#071012]">{copiedSetup === 'tt-review' ? 'OK' : 'KOPIUJ'}</span></button>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { key: 'tt-terms', label: 'Terms URL', value: TIKTOK_APP_SETUP.terms },
                  { key: 'tt-privacy', label: 'Privacy URL', value: TIKTOK_APP_SETUP.privacy },
                ].map((item) => (
                  <button key={item.key} type="button" onClick={() => copySetup(item.key, item.value)} className="flex items-center gap-2 rounded-xl border border-[#2a4950] bg-[#0d1219] p-2.5 text-left hover:border-[#00f2ea]/70 cursor-pointer"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00f2ea]/15 text-[#6dfaf4]"><Copy className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1"><span className="block text-[9px] font-black uppercase tracking-wide text-slate-400">{item.label}</span><span className="block truncate font-mono text-[9.5px] text-white">{item.value}</span></span><span className="text-[8px] font-black text-[#6dfaf4]">{copiedSetup === item.key ? 'OK' : 'KOPIUJ'}</span></button>
                ))}
              </div>

              <div className="rounded-xl border border-[#2a4950] bg-[#0d1219] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] font-black text-white">Scopes do zaznaczenia</span><span className="text-[9px] font-bold text-slate-500">Redirect URI skopiujesz z żółtej karty wyżej</span></div><div className="mt-2 flex flex-wrap gap-1.5">{TIKTOK_APP_SETUP.scopes.map((scope) => <span key={scope} className="rounded-md border border-[#00f2ea]/30 bg-[#00f2ea]/10 px-1.5 py-1 font-mono text-[9px] font-bold text-[#a7fffb]">{scope}</span>)}</div></div>
            </section>
          )}

          {/* Credentials form right inside /panel */}
          <section className="relative overflow-hidden rounded-2xl border border-[#35405a] bg-[#101621] p-3.5 sm:p-4 space-y-3">
            <div className="pointer-events-none absolute right-3 top-3 opacity-[0.13]" style={{ color: doc.color }}><KeyRound className="h-16 w-16" /></div>
            <div className="relative flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#ffe600] text-[10px] font-black text-[#0e1014]">3</span><span className="text-[12px] font-black text-white">Wklej klucze</span></div>
              {isReady && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-black text-emerald-300"><BadgeCheck className="h-3 w-3" /> jest zapisane</span>}
            </div>

            {platform === 'youtube' && (
              <label className="relative flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#00d8ff]/45 bg-[#00d8ff]/8 px-3 py-2 text-center text-[11px] font-bold text-[#7cecff] hover:bg-[#00d8ff]/15 cursor-pointer transition">
                <FileUp className="h-5 w-5 shrink-0" />
                <span>{jsonLoaded ? `Wczytano: ${jsonLoaded}` : 'Masz plik client_secret_*.json? Wrzuć go tutaj.'}</span>
                <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleGoogleJsonFile(f); e.target.value = ''; }} />
              </label>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="block rounded-xl border border-[#2d3548] bg-[#0b0e15] p-2.5">
                <span className="mb-1 flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wide text-slate-400"><span>{doc.idLabel}</span>{info?.clientIdHint && <span className="font-mono normal-case text-emerald-300">{info.clientIdHint}</span>}</span>
                <input type="text" autoComplete="off" spellCheck={false} value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder={isReady ? 'zostaw puste' : doc.idPlaceholder} className="w-full bg-transparent font-mono text-[11px] text-white placeholder:text-slate-600 focus:outline-none" />
              </label>
              <label className="block rounded-xl border border-[#2d3548] bg-[#0b0e15] p-2.5">
                <span className="mb-1 flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wide text-slate-400"><span>{doc.secretLabel}</span>{info?.hasClientSecret && <span className="normal-case text-emerald-300">•••• zapisany</span>}</span>
                <input type="password" autoComplete="new-password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} placeholder={isReady ? 'zostaw puste' : doc.secretPlaceholder} className="w-full bg-transparent font-mono text-[11px] text-white placeholder:text-slate-600 focus:outline-none" />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button type="button" disabled={saving !== null} onClick={() => submitSave(true)} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-3 py-2.5 text-xs font-black text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 cursor-pointer">
                {saving === 'connect' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                {isReady && !clientId && !clientSecret ? `Połącz ${doc.name}` : `Zapisz + połącz`}
              </button>
              {(clientId.trim() || clientSecret.trim()) && <button type="button" disabled={saving !== null} onClick={() => submitSave(false)} className="rounded-xl border border-[#3a455e] bg-[#1b2230] px-3 py-2.5 text-xs font-bold text-slate-200 hover:bg-[#283248] cursor-pointer">{saving === 'save' ? '...' : 'Zapisz'}</button>}
              {info?.source === 'panel' && <button type="button" disabled={saving !== null} onClick={handleClear} className="rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-red-300 hover:bg-red-500/20 cursor-pointer" title="Usuń zapisane klucze"><Trash2 className="h-3.5 w-3.5" /></button>}
            </div>
          </section>

          {platform === 'youtube' && (
            <section className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-3">
              <div className="mb-2 flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-400 text-[#07150d]"><Sparkles className="h-4 w-4" /></span><div><div className="text-[11px] font-black text-emerald-200">Tylko statystyki?</div><div className="text-[9.5px] text-emerald-100/75">Jeden API key, bez OAuth.</div></div>{info?.apiKeyHint && <span className="ml-auto font-mono text-[9px] text-emerald-200">{info.apiKeyHint}</span>}</div>
              <div className="flex gap-1.5"><input type="password" autoComplete="new-password" value={ytApiKey} onChange={(e) => setYtApiKey(e.target.value)} placeholder="AIzaSy..." className="min-w-0 flex-1 rounded-lg border border-emerald-500/30 bg-[#0b0e15] px-2.5 py-1.5 font-mono text-[11px] text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none" /><button type="button" disabled={saving !== null || !ytApiKey.trim()} onClick={() => submitSave(false, true)} className="shrink-0 rounded-lg bg-emerald-400 px-3 py-1.5 text-[11px] font-black text-[#07150d] hover:bg-emerald-300 disabled:opacity-40 cursor-pointer">{saving === 'apikey' ? '...' : 'Zapisz'}</button></div>
            </section>
          )}

          <p className="flex items-center justify-center gap-1.5 text-center text-[9.5px] text-slate-500"><Lock className="h-3 w-3 shrink-0" /> Klucze są szyfrowane AES-256 i nie wracają do przeglądarki.</p>
        </div>
      </div>
    </div>
    </>
  );
};
