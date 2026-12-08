import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileUp,
  Instagram,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';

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
    steps: string[];
    extraNote?: string;
  }
> = {
  youtube: {
    name: 'YouTube',
    color: '#ff3d1f',
    time: '~3 min • bez weryfikacji',
    portalUrl: 'https://console.cloud.google.com/apis/credentials',
    portalLabel: 'Otwórz Google Cloud',
    idLabel: 'Client ID',
    idPlaceholder: '1234567890-abc...apps.googleusercontent.com',
    secretLabel: 'Client Secret',
    secretPlaceholder: 'GOCSPX-...',
    steps: [
      'Utwórz projekt (np. ODLOTek) i włącz „YouTube Data API v3” (Biblioteka).',
      'W „Ekran zgody OAuth” wybierz Zewnętrzny (tryb testowy) i dodaj swój e-mail jako testera.',
      'W „Dane logowania → Utwórz → Identyfikator klienta OAuth (Aplikacja internetowa)” wklej poniższy adres Redirect URI.',
      'Skopiuj Client ID + Secret (albo pobierz plik JSON i wrzuć go niżej). Zero grzebania w Vercel!',
    ],
  },
  tiktok: {
    name: 'TikTok',
    color: '#00f2ea',
    time: '~5 min • wysyła jako szkic',
    portalUrl: 'https://developers.tiktok.com/apps/',
    portalLabel: 'Otwórz TikTok Dev',
    idLabel: 'Client Key',
    idPlaceholder: 'aw123456...',
    secretLabel: 'Client Secret',
    secretPlaceholder: 'wklej Client Secret z apki TikTok',
    steps: [
      'Kliknij „Create app” i dodaj produkty: Login Kit oraz Content Posting API (tryb Draft/Sandbox działa bez pełnego review dla Twojego konta).',
      'W „Redirect URI” wklej poniższy adres i dodaj uprawnienia user.info.*, video.list, video.upload.',
      'Wklej niżej Client Key + Client Secret i kliknij „Zapisz i połącz”.',
    ],
  },
  instagram: {
    name: 'Instagram',
    color: '#e1306c',
    time: '~5 min • konto Twórcy/Firmowe',
    portalUrl: 'https://developers.facebook.com/apps/',
    portalLabel: 'Otwórz Meta Dev',
    idLabel: 'App ID',
    idPlaceholder: '123456789012345',
    secretLabel: 'App Secret',
    secretPlaceholder: 'wklej App Secret (Ustawienia → Podstawowe)',
    steps: [
      'Przełącz @odlotek_yt w aplikacji IG na konto Twórcy i podepnij do dowolnej Strony FB (może być pusta).',
      'W Meta for Developers utwórz apkę, dodaj „Facebook Login” i wklej poniższy Redirect URI.',
      'Wklej niżej App ID + App Secret i kliknij „Zapisz i połącz”.',
    ],
  },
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
  const [clientSecret, setClientSecret] = useState('');
  const [ytApiKey, setYtApiKey] = useState('');
  const [showSteps, setShowSteps] = useState(true);
  const [saving, setSaving] = useState<'save' | 'connect' | 'apikey' | 'clear' | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCb, setCopiedCb] = useState(false);
  const [jsonLoaded, setJsonLoaded] = useState<string | null>(null);

  useEffect(() => {
    setClientId('');
    setClientSecret('');
    setYtApiKey('');
    setMsg(null);
    setJsonLoaded(null);
  }, [platform]);

  if (!platform) return null;

  const doc = DOCS[platform];
  const cbUrl =
    callbacks?.[platform] ||
    `https://odlotek.vercel.app/api/admin/social-oauth?action=callback&platform=${platform}`;
  const isReady =
    platform === 'youtube'
      ? Boolean(readiness?.youtube)
      : platform === 'tiktok'
      ? Boolean(readiness?.tiktok)
      : Boolean(readiness?.instagram);
  const info = masked?.[platform];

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
    if (!window.confirm(`Usunąć zapisane w panelu klucze dla ${doc.name}?`)) return;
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl sm:rounded-2xl border border-[#2d3446] bg-[#14171e] shadow-2xl overflow-hidden">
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

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 text-xs">
          {/* Status badge + portal link */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-black text-white">{doc.name}</div>
              <div className="text-[10.5px] text-slate-400">{doc.time}</div>
            </div>
            <a
              href={doc.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#00d8ff]/40 bg-[#00d8ff]/12 px-3 py-1.5 text-[11px] font-extrabold text-[#7cecff] hover:bg-[#00d8ff]/20"
            >
              {doc.portalLabel}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {msg && (
            <div
              className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                msg.kind === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                  : 'border-red-500/40 bg-red-500/12 text-red-200'
              }`}
            >
              {msg.text}
            </div>
          )}

          {/* Copyable Redirect URI */}
          <div className="rounded-xl border border-[#2a3142] bg-[#0e1118] p-2.5 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                1. Skopiuj Redirect URI (wklej w apce {doc.name})
              </span>
              <button
                type="button"
                onClick={() => {
                  safeCopy(cbUrl);
                  setCopiedCb(true);
                  window.setTimeout(() => setCopiedCb(false), 1500);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-[#ffe600] px-2 py-0.5 text-[10px] font-black text-[#0e1014] cursor-pointer"
              >
                {copiedCb ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedCb ? 'Skopiowano' : 'Kopiuj'}
              </button>
            </div>
            <p className="break-all font-mono text-[10px] text-[#7cecff] select-all">{cbUrl}</p>
          </div>

          {/* Collapsible 3-step cheat sheet */}
          <div className="rounded-xl border border-[#252b3b] bg-[#181c26]">
            <button
              type="button"
              onClick={() => setShowSteps((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-bold text-slate-200 cursor-pointer"
            >
              <span>2. Skąd wziąć klucze? ({doc.steps.length} krótkie kroki)</span>
              {showSteps ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            {showSteps && (
              <ol className="list-decimal pl-7 pr-3 pb-3 space-y-1 text-[11px] leading-relaxed text-slate-300">
                {doc.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            )}
          </div>

          {/* Credentials form right inside /panel! */}
          <div className="rounded-xl border border-[#2d3548] bg-[#10141e] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black text-white">
                3. Wklej tutaj (pełny dostęp: staty + wrzutki)
              </span>
              {isReady && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 text-[9.5px] font-black text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Zapisane ({info?.source === 'panel' ? 'w panelu' : 'Vercel'})
                </span>
              )}
            </div>

            {platform === 'youtube' && (
              <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#00d8ff]/45 bg-[#00d8ff]/8 px-3 py-2 text-[11px] font-bold text-[#7cecff] hover:bg-[#00d8ff]/15 cursor-pointer transition">
                <FileUp className="h-3.5 w-3.5" />
                {jsonLoaded
                  ? `Wczytano: ${jsonLoaded}`
                  : 'Masz plik client_secret_*.json z Google? Kliknij i wrzuć!'}
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleGoogleJsonFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            )}

            <div>
              <label className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400">
                <span>{doc.idLabel}</span>
                {info?.clientIdHint && (
                  <span className="font-mono text-emerald-300">obecny: {info.clientIdHint}</span>
                )}
              </label>
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder={isReady ? 'Zostaw puste, żeby nie zmieniać' : doc.idPlaceholder}
                className="w-full rounded-lg border border-[#2d3548] bg-[#0b0e15] px-2.5 py-2 font-mono text-[11px] text-white placeholder:text-slate-600 focus:border-[#ffe600] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400">
                <span>{doc.secretLabel}</span>
                {info?.hasClientSecret && (
                  <span className="font-mono text-emerald-300">•••••••• zapisany</span>
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder={isReady ? 'Zostaw puste, żeby nie zmieniać' : doc.secretPlaceholder}
                className="w-full rounded-lg border border-[#2d3548] bg-[#0b0e15] px-2.5 py-2 font-mono text-[11px] text-white placeholder:text-slate-600 focus:border-[#ffe600] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => submitSave(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-3 py-2.5 text-xs font-black text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 cursor-pointer"
              >
                {saving === 'connect' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                {isReady && !clientId && !clientSecret
                  ? `Połącz ${doc.name} teraz`
                  : `Zapisz i połącz ${doc.name}`}
              </button>
              {(clientId.trim() || clientSecret.trim()) && (
                <button
                  type="button"
                  disabled={saving !== null}
                  onClick={() => submitSave(false)}
                  className="rounded-xl border border-[#2d3548] bg-[#181c26] px-3 py-2.5 text-xs font-bold text-slate-200 hover:bg-[#23293a] cursor-pointer"
                >
                  {saving === 'save' ? '...' : 'Zapisz'}
                </button>
              )}
              {info?.source === 'panel' && (
                <button
                  type="button"
                  disabled={saving !== null}
                  onClick={handleClear}
                  className="rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-red-300 hover:bg-red-500/20 cursor-pointer"
                  title="Usuń zapisane klucze"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Super fast 30-second YouTube API Key shortcut (read-only stats only!) */}
          {platform === 'youtube' && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-emerald-300">
                  ⚡ Szybka opcja: same statystyki YT (1 klucz, 30 s)
                </span>
                {info?.apiKeyHint && (
                  <span className="font-mono text-[10px] text-emerald-200">{info.apiKeyHint}</span>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={ytApiKey}
                  onChange={(e) => setYtApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="min-w-0 flex-1 rounded-lg border border-emerald-500/30 bg-[#0b0e15] px-2.5 py-1.5 font-mono text-[11px] text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={saving !== null || !ytApiKey.trim()}
                  onClick={() => submitSave(false, true)}
                  className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-[#07150d] hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                >
                  {saving === 'apikey' ? '...' : 'Zapisz'}
                </button>
              </div>
            </div>
          )}

          <p className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <Lock className="h-3 w-3 shrink-0" />
            Klucze i tokeny są szyfrowane po stronie serwera (AES-256-GCM) w Twojej bazie Supabase — przeglądarka nigdy nie dostaje ich z powrotem.
          </p>
        </div>
      </div>
    </div>
  );
};
