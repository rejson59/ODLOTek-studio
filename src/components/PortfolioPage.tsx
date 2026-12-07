import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Flame,
  Instagram,
  Laugh,
  Mail,
  Mic,
  PenLine,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserX,
  Youtube,
} from 'lucide-react';
import { DEFAULT_CHARACTERS, DEFAULT_EPISODES } from '../data/presets';
import { getSocials } from '../data/socials';
import { preloadStaticImage } from '../lib/audioStore';
import { drawCharacter } from '../lib/drawCharacter';
import { renderSceneFrame } from '../lib/drawScene';
import { CharacterPreview } from './CharacterPreview';
import type { ArmPose, Emotion, Episode } from '../types/studio';

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
  </svg>
);

const DEFAULT_SOCIALS = getSocials();

const HERO_MOODS: Array<{ emotion: Emotion; armPose: ArmPose; quote: string; bg: string; label: string }> = [
  {
    emotion: 'ironic',
    armPose: 'wave',
    quote: 'Siema! Masz jakiś przypał z życia? Wyślij, zrobię z tego odcinek.',
    bg: '#ffe600',
    label: 'Ironia',
  },
  {
    emotion: 'laugh',
    armPose: 'both-up',
    quote: 'Tego się nawet nie dało wymyślić... a jednak się wydarzyło XD',
    bg: '#00d8ff',
    label: 'Beka (XD)',
  },
  {
    emotion: 'deadpan',
    armPose: 'shrug',
    quote: 'Tego się nawet nie smaży. 40 minut czekania na surową rybę.',
    bg: '#ff9f1c',
    label: 'Deadpan',
  },
  {
    emotion: 'serious',
    armPose: 'point',
    quote: 'To nie jest żadne laboratorium smaków. To czysta polska codzienność.',
    bg: '#fffef2',
    label: 'Poważny',
  },
  {
    emotion: 'chad',
    armPose: 'crossed',
    quote: 'Czosnkowy. Zawsze czosnkowy. Bez dyskusji.',
    bg: '#22c55e',
    label: 'Pewniak',
  },
  {
    emotion: 'suspicious',
    armPose: 'rest',
    quote: 'Kabanos patrzy na mnie. Ja patrzę na kabanosa.',
    bg: '#38bdf8',
    label: 'Podejrzliwy',
  },
];

const CREW_EMOTIONS: Array<{ id: Emotion; label: string }> = [
  { id: 'chill', label: 'Luzik' },
  { id: 'deadpan', label: 'Deadpan' },
  { id: 'ironic', label: 'Ironia' },
  { id: 'laugh', label: 'Beka XD' },
  { id: 'serious', label: 'Poważny' },
  { id: 'suspicious', label: 'Podejrzliwy' },
];

const STORY_CATEGORIES: Array<{ id: string; label: string; emoji: string }> = [
  { id: 'codziennosc', label: 'Codzienność', emoji: '🚌' },
  { id: 'sklep', label: 'Sklep / kolejka', emoji: '🛒' },
  { id: 'znajomi', label: 'Ze znajomymi', emoji: '🍕' },
  { id: 'szkola_praca', label: 'Szkoła / praca', emoji: '💼' },
  { id: 'przypal', label: 'Totalny przypał', emoji: '💀' },
  { id: 'inne', label: 'Inne / absurd', emoji: '🌀' },
];

/** Live-animated ODLOTek canvas mascot inside the Hero comic panel */
function HeroMascotCanvas({ emotion, armPose, bg }: { emotion: Emotion; armPose: ArmPose; bg: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const odlotek = useMemo(() => DEFAULT_CHARACTERS[0], []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();
    let lastDraw = 0;

    const loop = (now: number) => {
      // Crisp 24 fps cartoon cadence (lightweight on phones!)
      if (now - lastDraw >= 40) {
        lastDraw = now;
        const t = (now - start) / 1000;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Flat narrator card background + subtle halftone comic corners
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = 'rgba(14, 16, 20, 0.08)';
        for (let x = 16; x < w; x += 26) {
          for (let y = 16; y < h; y += 26) {
            ctx.beginPath();
            ctx.arc(x, y, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Cute subtle comic speed burst rays behind mascot
        ctx.save();
        ctx.translate(w * 0.5, h * 0.58);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + t * 0.12;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, w * 0.85, a, a + 0.11);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Flying paper airplane doodle top-right
        ctx.save();
        const px = w * 0.81 + Math.sin(t * 2.1) * 8;
        const py = h * 0.2 + Math.cos(t * 2.1) * 6;
        ctx.translate(px, py);
        ctx.rotate(-0.28 + Math.sin(t * 2.1) * 0.08);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0e1014';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-26, 8);
        ctx.lineTo(28, -10);
        ctx.lineTo(-4, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(28, -10);
        ctx.lineTo(-10, 14);
        ctx.stroke();
        ctx.restore();

        const blink = (t % 3.4) > 3.24;
        drawCharacter(ctx, odlotek, {
          x: w * 0.5,
          y: h * 0.87,
          scale: 1.05,
          emotion,
          armPose,
          mouthOpen: emotion === 'laugh' ? 0.35 + Math.sin(t * 9) * 0.12 : 0,
          blink,
          flipX: false,
          isSpeaking: false,
          time: t,
          boilEnabled: true,
        });
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [odlotek, emotion, armPose, bg]);

  return (
    <canvas
      ref={canvasRef}
      width={440}
      height={380}
      className="h-full w-full block select-none"
    />
  );
}

/** One-shot authentic still frame pulled straight from the ODLOTek scene engine (cached, zero CPU loop!) */
function EpisodeStill({ episode, sceneId }: { episode: Episode; sceneId: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scene = useMemo(
    () => episode.scenes.find((s) => s.id === sceneId) ?? episode.scenes[0],
    [episode, sceneId]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const draw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderSceneFrame(
        ctx,
        { ...scene, bannerText: undefined },
        DEFAULT_CHARACTERS,
        '16:9',
        'none',
        false,
        0.55,
        2.5,
        0.15,
        false,
        { previewCache: false, fastMode: false }
      );
    };
    let alive = true;
    draw();
    preloadStaticImage('logo', '/branding/odlotek-logo.png')
      .then(() => {
        if (alive) draw();
      })
      .catch(() => {});
    if (document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          if (alive) draw();
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [scene]);

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={360}
      className="h-full w-full object-cover block"
    />
  );
}

export const PortfolioPage: React.FC = () => {
  const [moodIdx, setMoodIdx] = useState(0);
  const [crewEmotion, setCrewEmotion] = useState<Emotion>('ironic');
  const [totalStories, setTotalStories] = useState<number | null>(null);
  const [socials, setSocials] = useState(DEFAULT_SOCIALS);

  // Story submission form state
  const [storyType, setStoryType] = useState<'real' | 'fiction'>('real');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [authorName, setAuthorName] = useState('');
  const [category, setCategory] = useState('codziennosc');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [consentYoutube, setConsentYoutube] = useState(false);
  const [website, setWebsite] = useState(''); // invisible honeypot
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const activeMood = HERO_MOODS[moodIdx];

  useEffect(() => {
    document.title = 'ODLOTek — Animowane historie i pasty 2D';
    let cancelled = false;
    fetch('/api/stories')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d) {
          if (typeof d.totalCount === 'number') setTotalStories(d.totalCount);
          if (d.socials && typeof d.socials === 'object') {
            setSocials(
              getSocials({
                youtubeHandle: d.socials.youtubeHandle || undefined,
                tiktokHandle: d.socials.tiktokHandle || undefined,
                instagramHandle: d.socials.instagramHandle || undefined,
              })
            );
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const upcomingCards = useMemo(() => {
    const epSushi = DEFAULT_EPISODES.find((e) => e.id === 'ep-sushi-main');
    const epZabka = DEFAULT_EPISODES.find((e) => e.id === 'ep-pilot-zabka');
    const epMic = DEFAULT_EPISODES.find((e) => e.id === 'ep-pilot-mic');
    return [
      epSushi && {
        episode: epSushi,
        sceneId: 'su23',
        badge: 'ODCINEK #1 • 16:9',
        badgeBg: 'bg-[#ffe600] text-[#0e1014]',
        tagline: 'Dwie koleżanki, jeden za słony sos sojowy i ziomek, który na koniec musiał coś palnąć.',
        duration: '~2:30 min',
      },
      epZabka && {
        episode: epZabka,
        sceneId: 'z16',
        badge: 'PILOT • 16:9',
        badgeBg: 'bg-[#22c55e] text-[#0e1014]',
        tagline: '22:58, kolejka z kuponami, ostatni kabanos na rolkach i nocna solidarność na ławce.',
        duration: '~1:10 min',
      },
      epMic && {
        episode: epMic,
        sceneId: 'm7',
        badge: 'SHORTS • 9:16',
        badgeBg: 'bg-[#00d8ff] text-[#0e1014]',
        tagline: 'Test nowego mikrofonu o 23:14 w bloku, który zakończył się wizytą policji pod drzwiami.',
        duration: '~0:45 min',
      },
    ].filter(Boolean) as Array<{
      episode: Episode;
      sceneId: string;
      badge: string;
      badgeBg: string;
      tagline: string;
      duration: string;
    }>;
  }, []);

  const handleSubmitStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (title.trim().length < 3) {
      setSubmitError('Wpisz krótki tytuł historii (min. 3 znaki).');
      return;
    }
    if (!isAnonymous && authorName.trim().length < 2) {
      setSubmitError('Podaj podpis (min. 2 znaki) albo przełącz na „Anonimowo”.');
      return;
    }
    if (content.trim().length < 30) {
      setSubmitError('Napisz trochę więcej — minimum 30 znaków, żebym miał co zanimować!');
      return;
    }
    if (!consentYoutube) {
      setSubmitError('Zaznacz zgodę na wykorzystanie historii w odcinku na kanale ODLOTek.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyType,
          isAnonymous,
          authorName: isAnonymous ? null : authorName.trim(),
          category,
          title: title.trim(),
          content: content.trim(),
          consentYoutube,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(data?.error || 'Coś poszło nie tak podczas wysyłania. Spróbuj ponownie.');
        return;
      }
      setSubmittedOk(true);
      setTotalStories((prev) => (prev === null ? 1 : prev + 1));
      setTitle('');
      setContent('');
      setAuthorName('');
      setConsentYoutube(false);
    } catch {
      setSubmitError('Brak połączenia z serwerem. Sprawdź internet i spróbuj jeszcze raz.');
    } finally {
      setSubmitting(false);
    }
  };

  const charCount = content.trim().length;

  return (
    <div className="min-h-screen bg-[#121417] text-[#f4f5f7] bg-odlot-dots overflow-x-hidden">
      {/* Subtle sticky comic navbar — strictly public, ZERO links to /studio */}
      <header className="sticky top-0 z-40 border-b-[3px] border-[#0e1014] bg-[#121417]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 group focus:outline-none">
            <img
              src="/branding/odlotek-logo.png"
              alt="ODLOTek"
              className="h-9 sm:h-11 w-auto object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] transition-transform group-hover:-rotate-2"
            />
          </a>

          <nav className="hidden md:flex items-center gap-1.5 text-sm font-bold text-slate-200">
            <a
              href="#o-kanale"
              className="rounded-xl px-3 py-1.5 hover:bg-[#1e232e] hover:text-[#ffe600] transition"
            >
              O kanale
            </a>
            <a
              href="#ekipa"
              className="rounded-xl px-3 py-1.5 hover:bg-[#1e232e] hover:text-[#00d8ff] transition"
            >
              Ekipa
            </a>
            <a
              href="#zapowiedzi"
              className="rounded-xl px-3 py-1.5 hover:bg-[#1e232e] hover:text-[#ffe600] transition"
            >
              Zapowiedzi
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <a
              href={socials.youtube.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2e3545] bg-[#1b1f29] px-3 py-1.5 text-xs font-extrabold text-slate-200 hover:border-[#ff3d1f] hover:text-white transition"
              title={`YouTube ${socials.youtube.handle}`}
            >
              <Youtube className="h-4 w-4 text-[#ff3d1f]" />
              <span>{socials.youtube.handle}</span>
            </a>
            <a
              href={socials.tiktok.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center justify-center rounded-xl border-2 border-[#2e3545] bg-[#1b1f29] p-1.5 text-slate-200 hover:border-[#00f2ea] hover:text-[#00f2ea] transition"
              title={`TikTok ${socials.tiktok.handle}`}
              aria-label={`TikTok ${socials.tiktok.handle}`}
            >
              <TikTokIcon className="h-4 w-4" />
            </a>
            <a
              href={socials.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center justify-center rounded-xl border-2 border-[#2e3545] bg-[#1b1f29] p-1.5 text-slate-200 hover:border-[#e1306c] hover:text-[#f472b6] transition"
              title={`Instagram ${socials.instagram.handle}`}
              aria-label={`Instagram ${socials.instagram.handle}`}
            >
              <Instagram className="h-4 w-4" />
            </a>
            <a
              href="#wyslij-historie"
              className="comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#ffe600] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-[#0e1014]"
            >
              <Send className="h-3.5 w-3.5" />
              Wyślij historię
            </a>
          </div>
        </div>
      </header>

      {/* ================= HERO ================= */}
      <section id="top" className="relative mx-auto max-w-6xl px-4 pt-10 pb-14 sm:px-6 sm:pt-14 sm:pb-20">
        {/* Soft comic ambient glow blobs */}
        <div className="pointer-events-none absolute -top-8 left-1/4 h-64 w-64 rounded-full bg-[#ffe600]/10 blur-3xl" />
        <div className="pointer-events-none absolute top-24 right-10 h-64 w-64 rounded-full bg-[#00d8ff]/10 blur-3xl" />

        <div className="relative grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left column: copy & CTAs */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="comic-card-sm inline-flex items-center gap-1.5 rounded-full bg-[#ff3d1f] px-3.5 py-1 text-xs font-black uppercase tracking-wide text-white -rotate-1">
                <span className="h-2 w-2 rounded-full bg-[#ffe600] animate-rec" />
                Kanały już działają • Premiera wkrótce
              </span>
              {totalStories !== null && totalStories > 0 && (
                <span className="comic-card-sm inline-flex items-center gap-1.5 rounded-full bg-[#00d8ff] px-3 py-1 text-xs font-black text-[#0e1014]">
                  <Mail className="h-3.5 w-3.5" />
                  {totalStories} {totalStories === 1 ? 'historia' : totalStories < 5 ? 'historie' : 'historii'} od widzów
                </span>
              )}
            </div>

            <div className="pt-1">
              <img
                src="/branding/odlotek-logo.png"
                alt="Logo kanału ODLOTek"
                className="h-20 sm:h-24 md:h-28 w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
              />
            </div>

            <h1
              className="text-3xl sm:text-5xl lg:text-[52px] font-black leading-[1.06] tracking-tight text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Prawdziwe przypały i pasty,{' '}
              <span className="inline-block rounded-xl bg-[#ffe600] px-2.5 py-0.5 text-[#0e1014] border-[3px] border-[#0e1014] -rotate-1">
                animowane w 2D
              </span>{' '}
              bez zbędnego nadęcia.
            </h1>

            <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-300">
              Siema, tu <strong className="text-[#ffe600]">ODLOTek</strong>! Robię krótkie i dłuższe
              animowane historie w prostym, memicznym stylu Paint — o niezręcznych wyjściach na sushi,
              kolejkach w Żabce o 22:58 i absurdach polskiej codzienności. Masz własną historię?
              Podeślij ją poniżej — anonimowo albo z podpisem!
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="#wyslij-historie"
                className="comic-btn inline-flex items-center gap-2 rounded-2xl bg-[#ffe600] px-6 py-3.5 text-base font-black text-[#0e1014]"
              >
                <PenLine className="h-5 w-5" />
                Wyślij swoją historię
              </a>
              <a
                href={socials.youtube.url}
                target="_blank"
                rel="noopener noreferrer"
                className="comic-btn inline-flex items-center gap-2 rounded-2xl bg-[#1f2430] px-5 py-3.5 text-sm sm:text-base font-extrabold text-white hover:bg-[#272d3d]"
              >
                <Youtube className="h-5 w-5 text-[#ff3d1f]" />
                Subskrybuj {socials.youtube.handle}
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
            </div>

            {/* Direct social links */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={socials.tiktok.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2a3142] bg-[#171b24] px-3 py-1.5 text-xs font-extrabold text-slate-200 hover:border-[#00f2ea] hover:text-[#00f2ea] transition"
              >
                <TikTokIcon className="h-3.5 w-3.5 text-[#00f2ea]" />
                TikTok: {socials.tiktok.handle}
              </a>
              <a
                href={socials.instagram.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2a3142] bg-[#171b24] px-3 py-1.5 text-xs font-extrabold text-slate-200 hover:border-[#e1306c] hover:text-[#f472b6] transition"
              >
                <Instagram className="h-3.5 w-3.5 text-[#e1306c]" />
                Instagram: {socials.instagram.handle}
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-bold text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Film className="h-4 w-4 text-[#ffe600]" />
                Odcinki 16:9 + Shortsy 9:16
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mic className="h-4 w-4 text-[#00d8ff]" />
                100% własny głos i montaż
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Laugh className="h-4 w-4 text-[#ff3d1f]" />
                Gruba kreska, suchy humor
              </span>
            </div>
          </div>

          {/* Right column: interactive live comic frame with ODLOTek! */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-md">
              {/* Hand-drawn speech bubble */}
              <div
                className="comic-card-sm relative mb-3 rounded-2xl bg-[#fffef5] px-4 py-3 text-sm sm:text-[15px] font-bold text-[#0e1014] leading-snug"
                style={{ fontFamily: 'var(--font-comic)' }}
              >
                „{activeMood.quote}”
                <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 h-4 w-4 rotate-45 bg-[#fffef5] border-r-[2.5px] border-b-[2.5px] border-[#0e1014]" />
              </div>

              {/* Clickable animated mascot frame */}
              <button
                type="button"
                onClick={() => setMoodIdx((i) => (i + 1) % HERO_MOODS.length)}
                title="Kliknij, żeby zmienić minę ODLOTka!"
                className="group relative w-full overflow-hidden rounded-3xl comic-card bg-[#ffe600] cursor-pointer focus:outline-none focus:ring-4 focus:ring-[#00d8ff]/50"
              >
                <div className="aspect-[440/380] w-full">
                  <HeroMascotCanvas
                    emotion={activeMood.emotion}
                    armPose={activeMood.armPose}
                    bg={activeMood.bg}
                  />
                </div>
                <div className="flex items-center justify-between border-t-[3px] border-[#0e1014] bg-[#161922] px-4 py-2.5 text-left">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-[#ffe600]">
                      Mina: {activeMood.label}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-300">
                      Kliknij ludzika, żeby zmienić reakcję!
                    </p>
                  </div>
                  <span className="rounded-lg border-2 border-[#0e1014] bg-[#ffe600] px-2.5 py-1 text-[11px] font-black text-[#0e1014] group-hover:scale-105 transition">
                    TAP! 👆
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================= O KANALE ================= */}
      <section id="o-kanale" className="border-y-[3px] border-[#0e1014] bg-[#171a22] py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-block rounded-lg border-2 border-[#0e1014] bg-[#00d8ff] px-2.5 py-0.5 text-xs font-black uppercase text-[#0e1014] mb-2">
                Klimat kanału
              </span>
              <h2
                className="text-2xl sm:text-4xl font-black text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                O co tu właściwie chodzi?
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-300">
              Prosta forma, zero udawania — liczy się dobra historia, tempo puenty i krzywa mina w odpowiedniej sekundzie.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <article className="comic-card rounded-3xl bg-[#ffe600] p-6 text-[#0e1014] bg-odlot-dots-dark flex flex-col justify-between">
              <div>
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-white text-2xl">
                  🔥
                </div>
                <h3 className="text-xl font-black mb-2" style={{ fontFamily: 'var(--font-display)' }}>
                  Z życia wzięte &amp; pasty
                </h3>
                <p className="text-sm font-semibold leading-relaxed text-[#1f2430]">
                  Od krępujących randek i nocnych wypraw do Żabki po kompletnie zmyślone, absurdalne historie z twistem na końcu.
                </p>
              </div>
              <span className="mt-5 inline-block text-xs font-black uppercase tracking-wider opacity-75">
                Retrospektywna narracja
              </span>
            </article>

            <article className="comic-card rounded-3xl bg-[#00d8ff] p-6 text-[#0e1014] bg-odlot-dots-dark flex flex-col justify-between">
              <div>
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-white text-2xl">
                  🖍️
                </div>
                <h3 className="text-xl font-black mb-2" style={{ fontFamily: 'var(--font-display)' }}>
                  Surowy styl 2D Paint
                </h3>
                <p className="text-sm font-semibold leading-relaxed text-[#10202b]">
                  Grube czarne kontury, kolorowe karty narratora, białe ludziki, przewrócone XD i lekko drgająca kreska jak z klasycznych polskich animacji.
                </p>
              </div>
              <span className="mt-5 inline-block text-xs font-black uppercase tracking-wider opacity-75">
                Prosto, czytelnie, śmiesznie
              </span>
            </article>

            <article className="comic-card rounded-3xl bg-[#ff3d1f] p-6 text-white bg-odlot-dots-dark flex flex-col justify-between">
              <div>
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#ffe600] text-2xl text-[#0e1014]">
                  ✉️
                </div>
                <h3 className="text-xl font-black mb-2" style={{ fontFamily: 'var(--font-display)' }}>
                  Twoje historie na YouTube
                </h3>
                <p className="text-sm font-semibold leading-relaxed text-white/90">
                  Najlepsze zgłoszenia od widzów zamieniam w pełne odcinki z głosem i postaciami. Chcesz pełnej anonimowości? Żaden problem. Chcesz pozdro z nickiem? Zrobione!
                </p>
              </div>
              <a
                href="#wyslij-historie"
                className="mt-5 inline-flex items-center gap-1 text-xs font-black uppercase tracking-wider text-[#ffe600] underline underline-offset-4"
              >
                Przejdź do formularza →
              </a>
            </article>
          </div>
        </div>
      </section>

      {/* ================= POZNAJ EKIPĘ ================= */}
      <section id="ekipa" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-block rounded-lg border-2 border-[#0e1014] bg-[#ffe600] px-2.5 py-0.5 text-xs font-black uppercase text-[#0e1014] mb-2">
              Obsada odcinków
            </span>
            <h2
              className="text-2xl sm:text-4xl font-black text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Poznaj ekipę ODLOTka
            </h2>
          </div>

          {/* Interactive mood switcher for ALL 8 characters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CREW_EMOTIONS.map((em) => {
              const active = crewEmotion === em.id;
              return (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => setCrewEmotion(em.id)}
                  className={`rounded-xl border-2 border-[#0e1014] px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                    active
                      ? 'bg-[#ffe600] text-[#0e1014] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                      : 'bg-[#1f2430] text-slate-200 hover:bg-[#2a3040]'
                  }`}
                >
                  {em.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-4">
          {DEFAULT_CHARACTERS.map((char) => (
            <div
              key={char.id}
              className="comic-card-sm overflow-hidden rounded-2xl bg-[#1b1f29] transition-transform hover:-translate-y-1"
            >
              <div
                className="flex items-center justify-center p-3 border-b-[2.5px] border-[#0e1014] bg-odlot-dots-dark"
                style={{ backgroundColor: `${char.tagColor}28` }}
              >
                <CharacterPreview
                  character={char}
                  emotion={crewEmotion}
                  size={122}
                  bgColor={char.id === 'odlotek' ? '#ffe600' : '#fffef5'}
                  className="rounded-xl border-2 border-[#0e1014]"
                />
              </div>
              <div className="p-3">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#0e1014]"
                    style={{ backgroundColor: char.tagColor }}
                  />
                  <h3 className="truncate text-sm font-black text-white">{char.name}</h3>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">
                  {char.role}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ================= ZAPOWIEDZI ODCINKÓW ================= */}
      <section id="zapowiedzi" className="border-y-[3px] border-[#0e1014] bg-[#171a22] py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-block rounded-lg border-2 border-[#0e1014] bg-[#ff3d1f] px-2.5 py-0.5 text-xs font-black uppercase text-white mb-2">
                W produkcji
              </span>
              <h2
                className="text-2xl sm:text-4xl font-black text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Pierwsze odcinki w drodze
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2d3446] bg-[#121417] px-3.5 py-1.5 text-xs font-bold text-slate-300">
              <Clock className="h-3.5 w-3.5 text-[#ffe600]" />
              Nagrywanie głosu trwa • Premiera wkrótce
            </span>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {upcomingCards.map((card) => (
              <article
                key={card.episode.id}
                className="comic-card group overflow-hidden rounded-3xl bg-[#1f2430] flex flex-col"
              >
                <div className="relative aspect-video w-full overflow-hidden border-b-[3px] border-[#0e1014] bg-[#0e1014]">
                  <EpisodeStill episode={card.episode} sceneId={card.sceneId} />
                  <span
                    className={`absolute left-3 top-3 rounded-lg border-2 border-[#0e1014] px-2.5 py-0.5 text-[10px] font-black uppercase shadow-[2px_2px_0_#0e1014] ${card.badgeBg}`}
                  >
                    {card.badge}
                  </span>
                  <span className="absolute right-3 bottom-3 rounded-lg border border-black/60 bg-[#0e1014]/85 px-2 py-0.5 text-[11px] font-mono font-bold text-[#ffe600]">
                    {card.duration}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3
                      className="text-lg font-black text-white leading-snug"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {card.episode.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {card.tagline}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#2e3545] pt-3 text-xs font-bold text-slate-400">
                    <span>{card.episode.scenes.length} scen</span>
                    <a
                      href={socials.youtube.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#ffe600] hover:underline"
                    >
                      Wkrótce na {socials.youtube.handle}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ================= FORMULARZ: WYŚLIJ HISTORIĘ ================= */}
      <section id="wyslij-historie" className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="comic-card overflow-hidden rounded-[2rem] bg-[#fffef5] text-[#0e1014]">
          {/* Yellow comic top banner */}
          <div className="border-b-[3px] border-[#0e1014] bg-[#ffe600] px-6 py-6 sm:px-9 sm:py-7 bg-odlot-dots-dark">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#0e1014] bg-white px-2.5 py-0.5 text-[11px] font-black uppercase text-[#0e1014] mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#ff3d1f]" />
                  Skrzynka na odcinki
                </span>
                <h2
                  className="text-2xl sm:text-4xl font-black leading-tight text-[#0e1014]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Wyślij swoją historię!
                </h2>
                <p className="mt-1.5 max-w-xl text-sm sm:text-base font-semibold text-[#1f2430]">
                  Przydarzyło Ci się coś absurdalnego albo masz w głowie genialną zmyśloną pastę?
                  Wrzuć ją tutaj — może wpadnie do kolejnego filmu ODLOTek!
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <CharacterPreview
                  character={DEFAULT_CHARACTERS[0]}
                  emotion={submittedOk ? 'laugh' : 'chad'}
                  size={92}
                  bgColor="#ffffff"
                  className="rounded-2xl border-[3px] border-[#0e1014] shadow-[4px_4px_0_#0e1014] rotate-2"
                />
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-9">
            {submittedOk ? (
              <div className="flex flex-col items-center text-center py-6 space-y-4">
                <div className="inline-flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-[#0e1014] bg-[#22c55e] text-[#0e1014] shadow-[4px_4px_0_#0e1014]">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h3
                  className="text-2xl sm:text-3xl font-black text-[#0e1014]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Historia poleciała do skrzynki!
                </h3>
                <p className="max-w-md text-sm sm:text-base font-semibold text-slate-700">
                  Wielkie dzięki! Twoja historia jest już bezpiecznie zapisana i widoczna tylko dla mnie.
                  Jeśli trafi do odcinka, {isAnonymous ? 'zostanie w pełni anonimowa.' : 'pojawi się z Twoim podpisem!'}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedOk(false)}
                  className="comic-btn mt-2 inline-flex items-center gap-2 rounded-2xl bg-[#ffe600] px-6 py-3 text-sm font-black text-[#0e1014] cursor-pointer"
                >
                  <PenLine className="h-4 w-4" />
                  Wyślij kolejną historię
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitStory} className="space-y-6" noValidate>
                {/* Invisible anti-spam honeypot */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="story-website">Strona www</label>
                  <input
                    id="story-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                </div>

                {/* Row 1: Story type + Anonymity toggles */}
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                      1. Rodzaj historii
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStoryType('real')}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-[#0e1014] px-3 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
                          storyType === 'real'
                            ? 'bg-[#ffe600] text-[#0e1014] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                            : 'bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Flame className="h-5 w-5 text-[#ff3d1f]" />
                        Z życia wzięta
                      </button>
                      <button
                        type="button"
                        onClick={() => setStoryType('fiction')}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-[#0e1014] px-3 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
                          storyType === 'fiction'
                            ? 'bg-[#00d8ff] text-[#0e1014] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                            : 'bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Sparkles className="h-5 w-5 text-[#0e1014]" />
                        Wymyślona / pasta
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                      2. Jak Cię podpisać?
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsAnonymous(true)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-[#0e1014] px-3 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
                          isAnonymous
                            ? 'bg-[#121417] text-[#ffe600] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                            : 'bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <UserX className="h-5 w-5" />
                        Anonimowo
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAnonymous(false)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-[#0e1014] px-3 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
                          !isAnonymous
                            ? 'bg-[#22c55e] text-[#0e1014] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                            : 'bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <UserCheck className="h-5 w-5" />
                        Z podpisem
                      </button>
                    </div>
                  </div>
                </div>

                {/* Author signature input when signed */}
                {!isAnonymous && (
                  <div className="rounded-2xl border-2 border-[#0e1014] bg-[#ecfdf5] p-4">
                    <label
                      htmlFor="story-author"
                      className="block text-xs font-black uppercase tracking-wider text-[#0e1014] mb-1.5"
                    >
                      Twój nick, imię lub @kanał
                    </label>
                    <input
                      id="story-author"
                      type="text"
                      maxLength={50}
                      placeholder="np. Kuba z Krakowa albo @twojnick"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      className="w-full rounded-xl border-2 border-[#0e1014] bg-white px-3.5 py-2.5 text-sm font-bold text-[#0e1014] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#22c55e]"
                    />
                  </div>
                )}

                {/* Category pills */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
                    3. Klimat / kategoria
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {STORY_CATEGORIES.map((cat) => {
                      const active = category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategory(cat.id)}
                          className={`rounded-xl border-2 border-[#0e1014] px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                            active
                              ? 'bg-[#ffe600] text-[#0e1014] shadow-[2px_2px_0_#0e1014]'
                              : 'bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {cat.emoji} {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Title */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="story-title"
                      className="text-xs font-black uppercase tracking-wider text-slate-700"
                    >
                      4. Tytuł historii
                    </label>
                    <span className="text-[11px] font-mono font-bold text-slate-500">
                      {title.trim().length}/120
                    </span>
                  </div>
                  <input
                    id="story-title"
                    type="text"
                    required
                    maxLength={120}
                    placeholder="np. Jak niechcący zamówiłem 40 pierogów na pierwszą randkę"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-2xl border-[2.5px] border-[#0e1014] bg-white px-4 py-3 text-sm sm:text-base font-bold text-[#0e1014] placeholder:text-slate-400 focus:outline-none focus:ring-3 focus:ring-[#ffe600]"
                  />
                </div>

                {/* Content */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="story-content"
                      className="text-xs font-black uppercase tracking-wider text-slate-700"
                    >
                      5. Twoja historia
                    </label>
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        charCount > 0 && charCount < 30 ? 'text-[#ff3d1f]' : 'text-slate-500'
                      }`}
                    >
                      {charCount}/6000 {charCount > 0 && charCount < 30 ? '(min. 30)' : ''}
                    </span>
                  </div>
                  <textarea
                    id="story-content"
                    required
                    rows={7}
                    maxLength={6000}
                    placeholder="Opisz sytuację swoimi słowami — może być luźno, z dialogami albo jak klasyczna pasta. Nie przejmuj się interpunkcją, i tak wszystko przeczytam i przerobię pod animację!"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full resize-y rounded-2xl border-[2.5px] border-[#0e1014] bg-white px-4 py-3 text-sm sm:text-base font-medium leading-relaxed text-[#0e1014] placeholder:text-slate-400 focus:outline-none focus:ring-3 focus:ring-[#ffe600]"
                  />
                </div>

                {/* Consent checkbox */}
                <label className="flex items-start gap-3 rounded-2xl border-2 border-[#0e1014]/25 bg-slate-100/80 p-3.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentYoutube}
                    onChange={(e) => setConsentYoutube(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#0e1014] cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm font-semibold leading-snug text-slate-700">
                    Zgadzam się na przeczytanie, lekką redakcję i zanimowanie tej historii w odcinku
                    lub Shortsie na kanale <strong className="text-[#0e1014]">ODLOTek</strong>{' '}
                    ({isAnonymous ? 'jako zgłoszenie anonimowe' : 'z podanym wyżej podpisem'}).
                  </span>
                </label>

                {submitError && (
                  <div className="rounded-xl border-2 border-[#0e1014] bg-[#fee2e2] px-4 py-3 text-sm font-bold text-[#991b1b]">
                    ⚠️ {submitError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <ShieldCheck className="h-4 w-4 text-[#16a34a] shrink-0" />
                    Zgłoszenia są prywatne — trafiają wyłącznie do twórcy.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="comic-btn inline-flex items-center justify-center gap-2 rounded-2xl bg-[#ff3d1f] px-7 py-3.5 text-base font-black text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Wysyłanie...' : 'Wyślij historię'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* ================= STOPKA (zero linków do /studio!) ================= */}
      <footer className="border-t-[3px] border-[#0e1014] bg-[#0d0f13] py-8">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs font-bold text-slate-400">
          <div className="flex items-center gap-3">
            <img
              src="/branding/odlotek-logo.png"
              alt="ODLOTek"
              className="h-8 w-auto object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
            />
            <span>© {new Date().getFullYear()} ODLOTek • Animowane historie 2D</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href={socials.youtube.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-[#ff3d1f] transition"
            >
              <Youtube className="h-3.5 w-3.5 text-[#ff3d1f]" />
              {socials.youtube.handle}
            </a>
            <a
              href={socials.tiktok.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-[#00f2ea] transition"
            >
              <TikTokIcon className="h-3.5 w-3.5 text-[#00f2ea]" />
              {socials.tiktok.handle}
            </a>
            <a
              href={socials.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-[#f472b6] transition"
            >
              <Instagram className="h-3.5 w-3.5 text-[#e1306c]" />
              {socials.instagram.handle}
            </a>
            <span className="hidden sm:inline text-slate-600">•</span>
            <a href="#o-kanale" className="hover:text-[#ffe600] transition">
              O kanale
            </a>
            <a href="#ekipa" className="hover:text-[#00d8ff] transition">
              Ekipa
            </a>
            <a href="#wyslij-historie" className="hover:text-[#ffe600] transition">
              Wyślij historię
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
