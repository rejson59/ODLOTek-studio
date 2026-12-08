import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Hash,
  Instagram,
  Link2,
  MessageSquare,
  Plus,
  Trash2,
  Youtube,
} from 'lucide-react';
import { getSocials, SITE_DOMAIN, SITE_URL, TIKTOK_SUGGESTED_HANDLE } from '../data/socials';
import type { BrandingConfig } from '../types/studio';

interface TemplatesKitProps {
  branding?: Partial<BrandingConfig>;
  /** Extra spacing/header tweaks when embedded inside /studio BrandingTab */
  compact?: boolean;
}

type CategoryFilter = 'all' | 'links' | 'videos' | 'comments';
type ShortPlatform = 'tiktok' | 'shorts' | 'reels';

interface CustomTemplate {
  id: string;
  title: string;
  body: string;
}

const CUSTOM_TEMPLATES_KEY = 'odlotek_v1_custom_templates';

const CHANNEL_TAGS =
  'odlotek, animowane historie, animowana pasta, pasty, storytime po polsku, śmieszne animacje, animacja 2d, paint animacja, kreskówki po polsku, polski youtube, załoga, shortsy, humor, przypał, śmieszne historie';

const SUSHI_BLURB =
  'Poszedłem ze znajomymi na sushi i okazało się, że mój żołądek jednak woli kebaba. Sos sojowy jak magi x10 i ziomek, który na sam koniec musiał coś palnąć.';

function loadCustomTemplates(): CustomTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomTemplate =>
        item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.body === 'string'
    );
  } catch {
    return [];
  }
}

function saveCustomTemplates(list: CustomTemplate[]) {
  try {
    localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(list));
  } catch {}
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const TemplatesKit: React.FC<TemplatesKitProps> = ({ branding, compact = false }) => {
  const socials = useMemo(() => getSocials(branding), [branding]);

  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Interactive quick-fill state for phone convenience
  const [tiktokHasLink, setTiktokHasLink] = useState(false);
  const [ytBlurb, setYtBlurb] = useState(SUSHI_BLURB);
  const [ytIncludeChapters, setYtIncludeChapters] = useState(false);
  const [shortPlatform, setShortPlatform] = useState<ShortPlatform>('tiktok');
  const [shortHook, setShortHook] = useState('Nigdy więcej nie zamaczam sushi w tym sosie XD');
  const [extraTags, setExtraTags] = useState('#sushi');

  // Optional user-saved custom templates (localStorage)
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>(loadCustomTemplates);
  const [addingCustom, setAddingCustom] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');

  const handleCopy = (key: string, text: string) => {
    void copyToClipboard(text);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1700);
  };

  const profileLinks = useMemo(
    () => [
      {
        id: 'site',
        platform: 'Strona (formularz)',
        title: 'Wyślij swoją historię',
        altTitle: 'Podeślij historię',
        url: SITE_URL,
        accent: 'text-[#ffe600]',
        badgeBg: 'bg-[#ffe600]/15 text-[#ffe600]',
        note: 'Najważniejszy link — zbiera anonimowe i podpisane historie do odcinków.',
        icon: <Globe className="h-4 w-4" />,
      },
      {
        id: 'yt',
        platform: 'YouTube',
        title: 'YouTube (pełne odcinki)',
        altTitle: 'YouTube',
        url: socials.youtube.url,
        accent: 'text-[#ff6b52]',
        badgeBg: 'bg-[#ff3d1f]/15 text-[#ff6b52]',
        note: `Aktualny nick: ${socials.youtube.handle}`,
        icon: <Youtube className="h-4 w-4" />,
      },
      {
        id: 'tt',
        platform: 'TikTok',
        title: 'TikTok',
        altTitle: 'TikTok',
        url: socials.tiktok.url,
        accent: 'text-[#00f2ea]',
        badgeBg: 'bg-[#00f2ea]/15 text-[#00f2ea]',
        note: socials.isTempTikTok
          ? `Tymczasowo ${socials.tiktok.handle} — po 12.12 zmień na ${TIKTOK_SUGGESTED_HANDLE} w /studio → Branding, tutaj zaktualizuje się samo.`
          : `Aktualny nick: ${socials.tiktok.handle}`,
        icon: <span className="text-[11px] font-black">TT</span>,
      },
      {
        id: 'ig',
        platform: 'Instagram',
        title: 'Instagram',
        altTitle: 'Instagram',
        url: socials.instagram.url,
        accent: 'text-[#f472b6]',
        badgeBg: 'bg-[#e1306c]/15 text-[#f472b6]',
        note: `Aktualny nick: ${socials.instagram.handle}`,
        icon: <Instagram className="h-4 w-4" />,
      },
    ],
    [socials]
  );

  const ytChannelDescription = useMemo(
    () =>
      `Siema załoga, tu ODLOTek.
Robię tu proste animacje 2D o dziwnych akcjach z życia, krzywych wyjściach na miasto i zmyślonych pastach. Bez spinania się, sam nagrywam i składam.

Masz jakąś śmieszną albo głupią historię? Podeślij tutaj (można anonimowo), może zrobię z tego odcinek:
${SITE_URL}

Inne miejsca gdzie wrzucam:
TikTok: ${socials.tiktok.url}
Instagram: ${socials.instagram.url}

Jak siądzie to zostaw suba, na starcie dużo to daje.`,
    [socials]
  );

  const tiktokBio = useMemo(
    () =>
      tiktokHasLink
        ? `Animowane historie i pasty 2D\nYT: ${socials.youtube.handle}\nWyślij swoją historię 👇`
        : `Animowane historie i pasty 2D\nYT: ${socials.youtube.handle}\nHistorie: ${SITE_DOMAIN}`,
    [socials, tiktokHasLink]
  );

  const instagramBio = useMemo(
    () =>
      `Proste animacje 2D i pasty ✈️\nPełne odcinki na YT: ${socials.youtube.handle}\nMasz jakiś przypał z życia? Wyślij niżej (można anonimowo) 👇`,
    [socials]
  );

  const ytVideoDescription = useMemo(() => {
    const cleanBlurb = ytBlurb.trim() || '[1–2 zdania o czym jest film, po swojemu]';
    const cleanExtra = extraTags.trim();
    const parts = [
      cleanBlurb,
      '',
      'Masz własny przypał albo dobrą pastę? Podeślij tutaj (anonimowo albo z nickiem), może wpadnie do odcinka:',
      SITE_URL,
    ];
    if (ytIncludeChapters) {
      parts.push('', '0:00 Początek', '0:30 [kolejny moment]', '1:30 [puenta]');
    }
    parts.push(
      '',
      'Socialki:',
      `TikTok: ${socials.tiktok.url}`,
      `Instagram: ${socials.instagram.url}`,
      '',
      'Dzięki za oglądanie, trzymajcie się załoga!',
      '',
      `#odlotek #animacja #storytime #pasty #humor${cleanExtra ? ' ' + cleanExtra : ''}`
    );
    return parts.join('\n');
  }, [ytBlurb, ytIncludeChapters, extraTags, socials]);

  const shortCaption = useMemo(() => {
    const hook = shortHook.trim() || '[krótkie zdanie z filmu]';
    const cleanExtra = extraTags.trim();
    const platformTag =
      shortPlatform === 'tiktok'
        ? '#polskitiktok'
        : shortPlatform === 'shorts'
        ? '#shorts'
        : '#reels #reelspl';
    return `${hook}

Cały odcinek na YT: ${socials.youtube.handle}
Twoja historia do animacji (można anonimowo): ${SITE_DOMAIN}

#odlotek #animacja #storytime #humor ${platformTag}${cleanExtra ? ' ' + cleanExtra : ''}`;
  }, [shortHook, shortPlatform, extraTags, socials]);

  const pinnedCommentLong = `Mieliście kiedyś podobną akcję? Piszcie w kom albo wrzućcie dłuższą historię tutaj (można anonimowo), może ją zanimuję: ${SITE_DOMAIN}`;
  const pinnedCommentShort = `Cały odcinek wisi już na YT (${socials.youtube.handle}). Jak macie własny przypał do animacji, to można podesłać anonimowo na ${SITE_DOMAIN}`;

  const basicHashtags = '#odlotek #animacja #animacja2d #storytime #pasty #humor #polskiyoutube';

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const t = draftTitle.trim();
    const b = draftBody.trim();
    if (!t || !b) return;
    const next: CustomTemplate[] = [
      { id: `tpl-${Date.now().toString(36)}`, title: t, body: b },
      ...customTemplates,
    ];
    setCustomTemplates(next);
    saveCustomTemplates(next);
    setDraftTitle('');
    setDraftBody('');
    setAddingCustom(false);
  };

  const handleDeleteCustom = (id: string) => {
    const next = customTemplates.filter((item) => item.id !== id);
    setCustomTemplates(next);
    saveCustomTemplates(next);
  };

  const CopyBtn: React.FC<{
    id: string;
    text: string;
    label?: string;
    accentClass?: string;
  }> = ({ id, text, label = 'Kopiuj', accentClass = 'text-[#ffe600]' }) => {
    const ok = copiedKey === id;
    return (
      <button
        type="button"
        onClick={() => handleCopy(id, text)}
        className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
          ok
            ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
            : `border-[#2c3345] bg-[#1b202b] ${accentClass} hover:bg-[#242b3a]`
        }`}
      >
        {ok ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{ok ? 'Skopiowano' : label}</span>
      </button>
    );
  };

  const showLinks = filter === 'all' || filter === 'links';
  const showVideos = filter === 'all' || filter === 'videos';
  const showComments = filter === 'all' || filter === 'comments';

  const tiktokLen = Array.from(tiktokBio).length;
  const igLen = Array.from(instagramBio).length;
  const ytDescLen = Array.from(ytChannelDescription).length;

  return (
    <div className="space-y-4">
      {/* Header + category pills */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className={`${compact ? 'text-sm' : 'text-lg sm:text-xl'} font-black text-white flex items-center gap-2`}>
            <FileText className="h-4 w-4 text-[#ffe600]" />
            Opisy, linki i szablony do kopiowania
          </h2>
          <p className="mt-0.5 text-[11.5px] text-slate-400">
            Wszystkie linki i nicki podstawiają się automatycznie z ustawień kanału (1 klik = skopiowane).
          </p>
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {(
            [
              { id: 'all', label: 'Wszystko' },
              { id: 'links', label: 'Linki i BIO' },
              { id: 'videos', label: 'Pod filmy' },
              { id: 'comments', label: 'Komentarze i tagi' },
            ] as const
          ).map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'border-[#ffe600] bg-[#ffe600] text-[#0e1014]'
                    : 'border-[#2a3142] bg-[#151923] text-slate-300 hover:bg-[#1e2432]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= 1. LINKI DO PROFILI ================= */}
      {showLinks && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[#00d8ff]" />
                <h3 className="text-xs sm:text-sm font-black text-white">
                  Linki i nazwy do wpisania w profilach (YT / IG / TikTok)
                </h3>
              </div>
              <CopyBtn
                id="all-links"
                label="Kopiuj listę"
                accentClass="text-[#00d8ff]"
                text={profileLinks.map((l) => `${l.title}: ${l.url}`).join('\n')}
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {profileLinks.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#242a38] bg-[#0f1218] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.badgeBg}`}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-white truncate">{item.title}</p>
                        <p className="text-[10px] font-mono text-slate-400 truncate">{item.url}</p>
                      </div>
                    </div>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 rounded-lg border border-[#283042] p-1.5 text-slate-400 hover:text-white transition"
                      title={`Otwórz ${item.url}`}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                  <p className="text-[10.5px] leading-snug text-slate-400">{item.note}</p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <CopyBtn
                      id={`link-title-${item.id}`}
                      text={item.title}
                      label="Kopiuj tytuł"
                      accentClass="text-slate-200"
                    />
                    <CopyBtn
                      id={`link-url-${item.id}`}
                      text={item.url}
                      label="Kopiuj link"
                      accentClass={item.accent}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* BIO & Opis kanału */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Opis kanału YT */}
            <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                      <Youtube className="h-4 w-4 text-[#ff3d1f]" />
                      Opis kanału na YouTube
                    </h3>
                    <p className="text-[10.5px] text-slate-400">
                      Sekcja „Informacje” •{' '}
                      <span className="font-mono text-slate-300">{ytDescLen}/1000</span> znaków
                    </p>
                  </div>
                  <CopyBtn id="yt-channel-desc" text={ytChannelDescription} />
                </div>
                <pre className="whitespace-pre-wrap rounded-xl border border-[#222836] bg-[#0f1218] p-3 font-sans text-xs leading-relaxed text-slate-200 select-all">
                  {ytChannelDescription}
                </pre>
              </div>
            </div>

            {/* BIO TikTok + BIO Instagram */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#00f2ea]/20 text-[9px] font-black text-[#00f2ea]">
                        TT
                      </span>
                      BIO na TikToka
                    </h3>
                    <p className="text-[10.5px] text-slate-400">
                      Limit TikToka:{' '}
                      <span
                        className={`font-mono font-bold ${
                          tiktokLen <= 80 ? 'text-emerald-400' : 'text-[#ff6b52]'
                        }`}
                      >
                        {tiktokLen}/80
                      </span>{' '}
                      znaków
                    </p>
                  </div>
                  <CopyBtn id="tt-bio" text={tiktokBio} accentClass="text-[#00f2ea]" />
                </div>

                <div className="inline-flex rounded-lg border border-[#283042] bg-[#0f1218] p-0.5 text-[10.5px] font-bold">
                  <button
                    type="button"
                    onClick={() => setTiktokHasLink(false)}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      !tiktokHasLink ? 'bg-[#00f2ea]/20 text-[#00f2ea]' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Bez linku (&lt;1000 obs.)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTiktokHasLink(true)}
                    className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                      tiktokHasLink ? 'bg-[#00f2ea]/20 text-[#00f2ea]' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Z klikalnym linkiem
                  </button>
                </div>

                <pre className="whitespace-pre-wrap rounded-xl border border-[#222836] bg-[#0f1218] p-3 font-sans text-xs leading-relaxed text-slate-200 select-all">
                  {tiktokBio}
                </pre>
              </div>

              <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                      <Instagram className="h-4 w-4 text-[#f472b6]" />
                      BIO na Instagrama
                    </h3>
                    <p className="text-[10.5px] text-slate-400">
                      Limit IG:{' '}
                      <span
                        className={`font-mono font-bold ${
                          igLen <= 150 ? 'text-emerald-400' : 'text-[#ff6b52]'
                        }`}
                      >
                        {igLen}/150
                      </span>{' '}
                      znaków (+ linki dodaj w polu „Linki”)
                    </p>
                  </div>
                  <CopyBtn id="ig-bio" text={instagramBio} accentClass="text-[#f472b6]" />
                </div>
                <pre className="whitespace-pre-wrap rounded-xl border border-[#222836] bg-[#0f1218] p-3 font-sans text-xs leading-relaxed text-slate-200 select-all">
                  {instagramBio}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2. SZABLONY POD FILMY ================= */}
      {showVideos && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Pełny film na YouTube */}
          <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                <Film className="h-4 w-4 text-[#ffe600]" />
                Opis pod pełny film na YouTube
              </h3>
              <CopyBtn id="yt-video-tpl" text={ytVideoDescription} label="Kopiuj opis" />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label htmlFor="tpl-yt-blurb" className="text-[10.5px] font-bold text-slate-300">
                  1–2 zdania o odcinku (podstawia się na górze):
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setYtBlurb(SUSHI_BLURB);
                      setExtraTags('#sushi');
                    }}
                    className="rounded-md border border-[#ffe600]/35 bg-[#ffe600]/10 px-2 py-0.5 text-[10px] font-bold text-[#ffe600] hover:bg-[#ffe600]/20 cursor-pointer"
                  >
                    Gotowiec: Sushi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setYtBlurb('');
                      setExtraTags('');
                    }}
                    className="rounded-md border border-[#2c3345] bg-[#1b202b] px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Pusty szablon
                  </button>
                </div>
              </div>
              <textarea
                id="tpl-yt-blurb"
                rows={2}
                value={ytBlurb}
                onChange={(e) => setYtBlurb(e.target.value)}
                placeholder="Wpisz krótko o czym jest film..."
                className="w-full rounded-xl border border-[#2a3245] bg-[#0f1218] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={ytIncludeChapters}
                    onChange={(e) => setYtIncludeChapters(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#ffe600] cursor-pointer"
                  />
                  Dodaj miejsce na rozdziały (0:00...)
                </label>
                <input
                  type="text"
                  value={extraTags}
                  onChange={(e) => setExtraTags(e.target.value)}
                  placeholder="Dodatkowe #tagi (np. #sushi)"
                  className="w-full sm:w-44 rounded-lg border border-[#2a3245] bg-[#0f1218] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                />
              </div>
            </div>

            <pre className="whitespace-pre-wrap rounded-xl border border-[#222836] bg-[#0f1218] p-3 font-sans text-xs leading-relaxed text-slate-200 select-all">
              {ytVideoDescription}
            </pre>
          </div>

          {/* Krótki film: TikTok / YT Shorts / IG Reels */}
          <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-[#00d8ff]" />
                  Opis pod Shorts / TikTok / Reels
                </h3>
                <CopyBtn
                  id="short-tpl"
                  text={shortCaption}
                  label="Kopiuj opis"
                  accentClass="text-[#00d8ff]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'tiktok', label: 'TikTok' },
                    { id: 'shorts', label: 'YT Shorts' },
                    { id: 'reels', label: 'IG Reels' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setShortPlatform(p.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      shortPlatform === p.id
                        ? 'border-[#00d8ff] bg-[#00d8ff]/15 text-[#7cecff]'
                        : 'border-[#2a3245] bg-[#0f1218] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="tpl-short-hook" className="text-[10.5px] font-bold text-slate-300">
                    Pierwsze zdanie (hook):
                  </label>
                  <button
                    type="button"
                    onClick={() => setShortHook('')}
                    className="text-[10px] font-bold text-slate-400 hover:text-white cursor-pointer"
                  >
                    Wyczyść
                  </button>
                </div>
                <input
                  id="tpl-short-hook"
                  type="text"
                  value={shortHook}
                  onChange={(e) => setShortHook(e.target.value)}
                  placeholder="np. Nigdy więcej nie zamaczam sushi w tym sosie XD"
                  className="w-full rounded-xl border border-[#2a3245] bg-[#0f1218] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00d8ff] focus:outline-none"
                />
              </div>

              <pre className="whitespace-pre-wrap rounded-xl border border-[#222836] bg-[#0f1218] p-3 font-sans text-xs leading-relaxed text-slate-200 select-all">
                {shortCaption}
              </pre>
            </div>

            <p className="text-[10.5px] text-slate-400">
              Automatyczne rozdziały i napisy <code className="text-slate-300">.SRT</code> pod konkretny odcinek generujesz też w{' '}
              <strong className="text-slate-200">/studio → Eksport → Pakiet publikacji</strong>.
            </p>
          </div>
        </div>
      )}

      {/* ================= 3. KOMENTARZE, TAGI I WŁASNE SZABLONY ================= */}
      {showComments && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Przypięte komentarze */}
            <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-3">
              <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                Przypięty komentarz pod filmem
              </h3>

              <div className="space-y-2 rounded-xl border border-[#222836] bg-[#0f1218] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-300">Pod pełny odcinek (YT)</span>
                  <CopyBtn id="pin-long" text={pinnedCommentLong} accentClass="text-emerald-300" />
                </div>
                <p className="text-xs leading-relaxed text-slate-200 select-all">{pinnedCommentLong}</p>
              </div>

              <div className="space-y-2 rounded-xl border border-[#222836] bg-[#0f1218] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-300">
                    Pod Shorts / TikTok / Reels
                  </span>
                  <CopyBtn id="pin-short" text={pinnedCommentShort} accentClass="text-emerald-300" />
                </div>
                <p className="text-xs leading-relaxed text-slate-200 select-all">{pinnedCommentShort}</p>
              </div>
            </div>

            {/* Tagi i hashtagi */}
            <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-3">
              <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                <Hash className="h-4 w-4 text-[#00d8ff]" />
                Tagi kanału i bazowe hashtagi
              </h3>

              <div className="space-y-2 rounded-xl border border-[#222836] bg-[#0f1218] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-300">
                    Tagi kanału YouTube (słowa kluczowe)
                  </span>
                  <CopyBtn id="yt-tags" text={CHANNEL_TAGS} label="Kopiuj tagi" accentClass="text-[#00d8ff]" />
                </div>
                <p className="font-mono text-[11px] leading-relaxed text-slate-300 select-all">
                  {CHANNEL_TAGS}
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-[#222836] bg-[#0f1218] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-300">Podstawowe hashtagi</span>
                  <CopyBtn id="base-hash" text={basicHashtags} label="Kopiuj" accentClass="text-[#ffe600]" />
                </div>
                <p className="font-mono text-[11px] leading-relaxed text-slate-300 select-all">
                  {basicHashtags}
                </p>
              </div>
            </div>
          </div>

          {/* Własne zapisane szablony */}
          <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-white">Twoje własne szablony</h3>
                <p className="text-[10.5px] text-slate-400">
                  Zapisywane lokalnie w tej przeglądarce — możesz tu wrzucić dowolne teksty pod ręką.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddingCustom((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#ffe600]/45 bg-[#ffe600]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#ffe600] hover:bg-[#ffe600]/20 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {addingCustom ? 'Zamknij' : 'Dodaj własny'}
              </button>
            </div>

            {addingCustom && (
              <form
                onSubmit={handleAddCustom}
                className="space-y-2.5 rounded-xl border border-[#2c3448] bg-[#0f1218] p-3"
              >
                <input
                  type="text"
                  maxLength={80}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Nazwa (np. Opis na Discorda / odpowiedź na komentarz)"
                  className="w-full rounded-lg border border-[#2a3245] bg-[#141821] px-3 py-2 text-xs font-bold text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                />
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder="Treść szablonu..."
                  className="w-full rounded-lg border border-[#2a3245] bg-[#141821] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingCustom(false)}
                    className="rounded-lg border border-[#2a3245] px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-[#1e2432] cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    disabled={!draftTitle.trim() || !draftBody.trim()}
                    className="rounded-lg bg-[#ffe600] px-3.5 py-1.5 text-[11px] font-black text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-45 cursor-pointer"
                  >
                    Zapisz
                  </button>
                </div>
              </form>
            )}

            {customTemplates.length > 0 && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {customTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-[#222836] bg-[#0f1218] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{tpl.title}</span>
                      <div className="flex items-center gap-1">
                        <CopyBtn id={`custom-${tpl.id}`} text={tpl.body} />
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(tpl.id)}
                          className="rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:border-[#ff3d1f]/60 hover:text-[#ff6b52] transition cursor-pointer"
                          title="Usuń szablon"
                          aria-label="Usuń szablon"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-slate-300 select-all">
                      {tpl.body}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
