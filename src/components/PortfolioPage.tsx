import { subscribeStoryBoardUpdates } from '../lib/storyBoardUpdates';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Bus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Flame,
  Instagram,
  Laugh,
  Mail,
  Menu,
  Mic,
  PenLine,
  Play,
  Pizza,
  Send,
  ShieldCheck,
  ShoppingCart,
  Skull,
  Sparkles,
  UserCheck,
  UserX,
  X,
  Youtube,
} from 'lucide-react';
import { DEFAULT_CHARACTERS, DEFAULT_EPISODES } from '../data/presets';
import { getSocials } from '../data/socials';
import { drawCharacter } from '../lib/drawCharacter';
import { PLURAL, withCountPl } from '../lib/pluralizePl';
import { preloadStaticImage } from '../lib/audioStore';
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
    quote: 'Siema załoga. Masz jakiś przypał z życia? Wyślij niżej, może zrobię z tego film.',
    bg: '#ffe600',
    label: 'Ironia',
  },
  {
    emotion: 'laugh',
    armPose: 'both-up',
    quote: 'Pół stołu było w ryżu jak parsknąłem śmiechem XD',
    bg: '#00d8ff',
    label: 'Beka',
  },
  {
    emotion: 'deadpan',
    armPose: 'shrug',
    quote: 'Tego się nawet nie smaży. Co oni, dopiero tę rybę łowią w Wiśle?',
    bg: '#ff9f1c',
    label: 'Deadpan',
  },
  {
    emotion: 'serious',
    armPose: 'point',
    quote: 'Mój żołądek to nie jest żadne laboratorium smaków.',
    bg: '#e7dec6',
    label: 'Poważny',
  },
  {
    emotion: 'chad',
    armPose: 'crossed',
    quote: 'Kebab. Zawsze kebab.',
    bg: '#22c55e',
    label: 'Pewniak',
  },
  {
    emotion: 'suspicious',
    armPose: 'rest',
    quote: 'Dobra, lecę zanim zapadnę się pod ziemię.',
    bg: '#38bdf8',
    label: 'Podejrzliwy',
  },
];

// Ikony (lucide) zamiast emoji — spójny wygląd na każdym systemie.
const STORY_CATEGORIES: Array<{ id: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'codziennosc', label: 'Zwykły dzień', icon: Bus },
  { id: 'sklep', label: 'Sklep / miasto', icon: ShoppingCart },
  { id: 'znajomi', label: 'Ze znajomymi', icon: Pizza },
  { id: 'szkola_praca', label: 'Szkoła / praca', icon: Briefcase },
  { id: 'przypal', label: 'Przypał', icon: Skull },
  { id: 'inne', label: 'Inne', icon: Sparkles },
];

/**
 * Kwadratowy „badge" z prawdziwym ODLOTkiem — ten sam rysownik, co w studiu
 * (`drawCharacter`), więc mina i ciuch są identyczne z tym, co ląduje w odcinku.
 * Lekki import (~47 kB), bez silnika scen i bez animacji: jeden kadr.
 */
function MascotBadge({
  emotion,
  size,
  armPose = 'rest',
  className,
}: {
  emotion: Emotion;
  size: number;
  armPose?: ArmPose;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const px = Math.round(size * dpr);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const s = px / 300; // postać ma ~260 px wysokości przy skali 1

    ctx.clearRect(0, 0, px, px);
    ctx.fillStyle = '#efe9d8';
    ctx.fillRect(0, 0, px, px);

    ctx.fillStyle = 'rgba(14, 16, 20, 0.06)';
    const step = 16 * (px / size);
    for (let x = step / 2; x < px; x += step) {
      for (let y = step / 2; y < px; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2 * (px / size), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawCharacter(ctx, DEFAULT_CHARACTERS[0], {
      x: px / 2,
      y: px * 0.93,
      scale: s * 0.86,
      emotion,
      armPose,
      mouthOpen: 0,
      isSpeaking: false,
      hideShadow: true,
      boilEnabled: false,
      time: 0.3,
    });
  }, [emotion, armPose, px, size]);

  return (
    <canvas
      ref={canvasRef}
      width={px}
      height={px}
      className={className}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

/**
 * Maskotka w sekcji hero — ODLOTek rysowany TYM SAMYM rysownikiem, co postacie
 * w studiu (`drawCharacter`), a nie osobną karykaturą.
 *
 * Wcześniej stał tu własny mini-renderer („kreskówkowa owieczka”), który rósł
 * w siłę wraz z poprawkami i w końcu narysował coś, czego nie ma w żadnym
 * odcinku. Teraz jest jeden rysownik na całe studio i stronę — postać na
 * stronie głównej wygląda dokładnie jak w filmie.
 *
 * Silnik scen (`drawScene`, ~250 kB) nadal NIE jest tu ładowany: wchodzi
 * tylko rysownik postaci (~47 kB), więc start strony się nie wydłuża.
 */
function HeroMascotCanvas({ emotion, armPose, bg }: { emotion: Emotion; armPose: ArmPose; bg: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const odlotek = useMemo(() => DEFAULT_CHARACTERS[0], []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    let raf = 0;
    const start = performance.now();
    let lastDraw = 0;

    const drawMascot = (t: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h * 0.58;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Kropki halftone (komiksowa faktura tła)
      ctx.fillStyle = 'rgba(14, 16, 20, 0.07)';
      for (let x = 14; x < w; x += 24) {
        for (let y = 14; y < h; y += 24) {
          ctx.beginPath();
          ctx.arc(x, y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Promienie komiksowe za postacią
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.06);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 118, a, a + 0.16);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Samolocik — znak firmowy ODLOTka
      ctx.save();
      const planeX = w * 0.83 + Math.sin(t * 1.4) * 6;
      const planeY = h * 0.16 + Math.cos(t * 1.6) * 5;
      ctx.translate(planeX, planeY);
      ctx.rotate(-0.22 + Math.sin(t * 1.4) * 0.06);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 3.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-21, 6);
      ctx.lineTo(23, -8);
      ctx.lineTo(-3, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(23, -8);
      ctx.lineTo(-8, 11);
      ctx.stroke();
      ctx.restore();

      // Postać: ten sam rysownik co w odcinkach. Ruch = delikatne unoszenie.
      // Skala dobrana tak, żeby postać zajmowała kadr, ale nie dotykała górnej
      // krawędzi — przy scale 1 postać ma ~260 px wysokości.
      const scale = Math.min(w, h) / 345;
      const bounce = Math.sin(t * 1.8) * 3;
      drawCharacter(ctx, odlotek, {
        x: cx,
        y: h * 0.9 + bounce,
        scale,
        emotion,
        armPose,
        mouthOpen: emotion === 'laugh' ? 0.35 + Math.sin(t * 9) * 0.12 : 0,
        blink: t % 3.4 > 3.24,
        flipX: false,
        isSpeaking: false,
        time: t,
        boilEnabled: true,
      });
    };

    const loop = (now: number) => {
      // 24 fps wystarczy dla kreskówki i oszczędza baterię.
      if (now - lastDraw >= 40) {
        lastDraw = now;
        drawMascot((now - start) / 1000);
      }
      raf = requestAnimationFrame(loop);
    };

    // Przy „reduce motion” rysujemy jedną klatkę zamiast pętli.
    if (reducedMotion) {
      drawMascot(0);
      return () => cancelAnimationFrame(raf);
    }

    raf = requestAnimationFrame(loop);
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) loop(performance.now());
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [odlotek, emotion, armPose, bg]);

  return <canvas ref={canvasRef} width={440} height={380} className="h-full w-full block select-none" />;
}

/**
 * Kadr z odcinka. Silnik scen jest ciężki (~250 kB), więc ładujemy go
 * dopiero, gdy kadr faktycznie wchodzi w widok — strona główna startuje bez niego.
 */
function EpisodeStill({ episode, sceneId }: { episode: Episode; sceneId: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [paints, setPaints] = useState(0);

  useEffect(() => {
    const node = canvasRef.current;
    if (!node || engineReady || typeof IntersectionObserver === 'undefined') {
      if (typeof IntersectionObserver === 'undefined') setEngineReady(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEngineReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [engineReady]);

  useEffect(() => {
    if (!engineReady) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scene = episode.scenes.find((s) => s.id === sceneId) ?? episode.scenes[0];
    if (!scene) return;

    let alive = true;
    const draw = () => {
      if (!alive) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      // Dynamiczny import: silnik trafia do osobnego chunku dopiero tutaj.
      void import('../lib/drawScene').then(({ renderSceneFrame }) => {
        if (!alive) return;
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
        setPaints((n) => n + 1);
      });
    };

    draw();
    preloadStaticImage('logo', '/branding/odlotek-logo.png')
      .then(draw)
      .catch(() => {});
    if (document.fonts?.ready) document.fonts.ready.then(draw).catch(() => {});
    return () => {
      alive = false;
    };
  }, [engineReady, episode, sceneId]);

  // `paints` jest tylko wyzwalaczem ponownego rysowania po wczytaniu czcionek.
  void paints;

  return <canvas ref={canvasRef} width={640} height={360} className="h-full w-full object-cover block" />;
}

/** Klucz szkicu formularza historii (localStorage). */
const STORY_DRAFT_KEY = 'odlotek_v1_story_draft';

export const PortfolioPage: React.FC = () => {
  const [moodIdx, setMoodIdx] = useState(0);
  const [totalStories, setTotalStories] = useState<number | null>(null);
  const [socials, setSocials] = useState(DEFAULT_SOCIALS);
  /** Menu sekcji na telefonie — na desktopie pasek nawigacji jest zawsze widoczny. */
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [publicStories, setPublicStories] = useState<Array<{ title: string | null; status: 'new' | 'planned' | 'processing' | 'recorded'; videoUrl: string | null }>>([]);
  /**
   * Filmy prosto z kanału YouTube (nie ze studia!). Wcześniej sekcja
   * „Zobacz odcinki" rysowała własny kadr ze scen odcinka i linkowała na
   * sztywno do JEDNEGO filmu — dlatego brakowało pozostałych i miniatury nie
   * zgadzały się z YouTube.
   */
  const [youtubeVideos, setYoutubeVideos] = useState<Array<{ id: string; title: string; url: string; thumbnailUrl: string; publishedAt: string | null }>>([]);
  const [youtubeFallback, setYoutubeFallback] = useState(false);
  const [storyPage, setStoryPage] = useState(0);
  const [storyListError, setStoryListError] = useState(false);
  const [storyListLoading, setStoryListLoading] = useState(true);
  const [publicStoryCount, setPublicStoryCount] = useState(0);
  const storyRequestRef = useRef<AbortController | null>(null);
  const loadedStoryPageRef = useRef(0);
  const loadPublicStories = async (page = 0, background = false) => {
    // Never let polling race pagination or append a duplicate page.
    if (storyRequestRef.current) return;
    const controller = new AbortController();
    storyRequestRef.current = controller;
    if (!background) { setStoryListLoading(true); setStoryListError(false); }
    try {
      const lastPage = background ? loadedStoryPageRef.current : page;
      const pages = background ? Array.from({length:lastPage + 1}, (_, i) => i) : [page];
      const results = await Promise.all(pages.map(async index => {
        const res = await fetch(`/api/stories?page=${index}`, {cache:'no-store', signal:controller.signal});
        if (!res.ok) throw new Error('fetch');
        const data = await res.json();
        if (!data.configured) throw new Error('not configured');
        return data;
      }));
      if (controller.signal.aborted) return;
      const data = results[0];
      const stories = results.flatMap(result => result.stories || []);
      setPublicStories(prev => background || page === 0 ? stories : [...prev, ...stories]);
      loadedStoryPageRef.current = lastPage;
      setStoryPage(lastPage);
      if (typeof data.totalCount === 'number') setTotalStories(data.totalCount);
      if (typeof data.publicCount === 'number') setPublicStoryCount(data.publicCount);
      if (data.socials && typeof data.socials === 'object') setSocials(getSocials({ youtubeHandle: data.socials.youtubeHandle || undefined, tiktokHandle: data.socials.tiktokHandle || undefined, instagramHandle: data.socials.instagramHandle || undefined }));
      setStoryListError(false);
    } catch {
      if (!controller.signal.aborted && !background) setStoryListError(true);
    } finally {
      if (storyRequestRef.current === controller) storyRequestRef.current = null;
      if (!controller.signal.aborted && !background) setStoryListLoading(false);
    }
  };

  // Story submission form state
  const [storyType, setStoryType] = useState<'real' | 'fiction' | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [authorName, setAuthorName] = useState('');
  const [category, setCategory] = useState('codziennosc');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [consentYoutube, setConsentYoutube] = useState(false);
  /** Czy szkic formularza został odtworzony z poprzedniej wizyty. */
  const [draftRestored, setDraftRestored] = useState(false);
  const [website, setWebsite] = useState(''); // invisible honeypot
  /**
   * Kiedy użytkownik pierwszy raz dotknął formularza. Wysyłane do serwera,
   * żeby odróżnić człowieka (kilka–kilkanaście sekund) od bota (1 sekunda).
   * Brak wartości nie blokuje wysyłki — to tylko jedna z warstw antyspamu.
   */
  const formOpenedAtRef = useRef<number>(0);
  const markFormOpened = () => {
    if (!formOpenedAtRef.current) formOpenedAtRef.current = Date.now();
  };
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const activeMood = HERO_MOODS[moodIdx];

  // ── Autosave szkicu historii ────────────────────────────────────────────
  // Długa historia + zerwane połączenie albo przypadkowe zamknięcie karty
  // oznaczało utratę wszystkiego. Szkic ląduje w localStorage (tylko treść,
  // nigdy dane osobowe z podpisem) i wraca przy następnej wizycie.
  useEffect(() => {
    let draft: { title?: string; content?: string; category?: string; storyType?: string } | null = null;
    try {
      const raw = localStorage.getItem(STORY_DRAFT_KEY);
      draft = raw ? JSON.parse(raw) : null;
    } catch {
      draft = null;
    }
    if (draft && (draft.content?.trim() || draft.title?.trim())) {
      if (draft.title) setTitle(draft.title);
      if (draft.content) setContent(draft.content);
      if (draft.category) setCategory(draft.category);
      // Require a conscious choice even for drafts saved with the old default ‘real’.
      setStoryType(null);
      setDraftRestored(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Nie zapisujemy pustego formularza ani po udanym wysłaniu.
    if (submittedOk) return;
    if (!title.trim() && !content.trim()) {
      try {
        localStorage.removeItem(STORY_DRAFT_KEY);
      } catch {
        /* brak dostępu do localStorage */
      }
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          STORY_DRAFT_KEY,
          JSON.stringify({ title, content, category, storyType, savedAt: new Date().toISOString() })
        );
      } catch {
        /* limit pamięci — trudno, szkic zostaje tylko w karcie */
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [title, content, category, storyType, submittedOk]);


  useEffect(() => {
    document.title = 'ODLOTek | Animowane historie i pasty';
    void loadPublicStories();
    let cancelled = false;
    fetch('/api/youtube-videos')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        if (Array.isArray(d.videos) && d.videos.length > 0) setYoutubeVideos(d.videos);
        else setYoutubeFallback(true);
      })
      .catch(() => { if (!cancelled) setYoutubeFallback(true); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeStoryBoardUpdates(() => { void loadPublicStories(0, true); });
    return () => {
      unsubscribe();
      storyRequestRef.current?.abort();
      storyRequestRef.current = null;
    };
  }, []);

  const upcomingCards = useMemo(() => {
    const epSushi = DEFAULT_EPISODES.find((e) => e.id === 'ep-sushi-main');
    return [
      epSushi && {
        episode: epSushi,
        sceneId: 'su23',
        badge: 'JUŻ DOSTĘPNY • 16:9',
        badgeBg: 'bg-[#ffe600] text-[#0e1014]',
        tagline: 'Dwie laseczki, sos sojowy jak magi x10 i ziomek, który na sam koniec musiał coś palnąć.',
        duration: 'YouTube',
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

    if (!storyType) {
      setSubmitError('Najpierw wybierz: historia z życia czy wymyślona.');
      return;
    }
    if (title.trim().length < 3) {
      setSubmitError('Daj jakiś krótki tytuł (min. 3 znaki).');
      return;
    }
    if (!isAnonymous && authorName.trim().length < 2) {
      setSubmitError('Wpisz swój nick albo przełącz na „Anonimowo”.');
      return;
    }
    if (content.trim().length < 30) {
      setSubmitError('Trochę za krótko, napisz chociaż 30 znaków żebym miał co nagrać.');
      return;
    }
    if (!consentYoutube) {
      setSubmitError('Zaznacz jeszcze zgodę żebym mógł to wrzucić na kanał.');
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
          formOpenedAt: formOpenedAtRef.current || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(data?.error || 'Coś nie poszło przy wysyłaniu, spróbuj jeszcze raz.');
        return;
      }
      setSubmittedOk(true);
      setStoryType(null);
      storyRequestRef.current?.abort();
      storyRequestRef.current = null;
      void loadPublicStories();
      try {
        localStorage.removeItem(STORY_DRAFT_KEY);
      } catch {
        /* brak dostępu do localStorage */
      }
      setDraftRestored(false);
      setTitle('');
      setContent('');
      setAuthorName('');
      setConsentYoutube(false);
      formOpenedAtRef.current = Date.now();
    } catch {
      setSubmitError('Nie da się połączyć z serwerem. Sprawdź neta i kliknij jeszcze raz.');
    } finally {
      setSubmitting(false);
    }
  };

  const charCount = content.trim().length;

  return (
    <div className="min-h-screen bg-[#121417] text-[#f4f5f7] bg-odlot-dots overflow-x-hidden">
      {/* Strictly public navbar — ZERO links to /studio or /panel */}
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
              O co tu chodzi
            </a>
            <a
              href="#jak-to-leci"
              className="rounded-xl px-3 py-1.5 hover:bg-[#1e232e] hover:text-[#ffe600] transition"
            >
              Jak to leci
            </a>
            <a
              href="#zapowiedzi"
              className="rounded-xl px-3 py-1.5 hover:bg-[#1e232e] hover:text-[#ffe600] transition"
            >
              Filmy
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
            {/* Menu mobilne: na desktopie sekcje są w pasku, na telefonie pasek jest
                ukryty i bez tego nie da się przeskoczyć do sekcji. */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-nav"
              aria-label={mobileNavOpen ? 'Zamknij menu' : 'Otwórz menu'}
              className="md:hidden grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-[#2e3545] bg-[#1b1f29] text-slate-200 active:scale-95"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <nav
            id="mobile-nav"
            aria-label="Sekcje strony"
            className="md:hidden border-t-2 border-[#0e1014] bg-[#121417] px-4 py-3"
          >
            <ul className="flex flex-col gap-1">
              {[
                ['#o-kanale', 'O co tu chodzi'],
                ['#jak-to-leci', 'Jak to leci'],
                ['#zapowiedzi', 'Filmy'],
                ['#wyslane-historie', 'Wysłane historie'],
              ].map(([href, label]) => (
                <li key={href}>
                  <a
                    href={href}
                    onClick={() => setMobileNavOpen(false)}
                    className="flex min-h-12 items-center rounded-xl px-3 text-sm font-bold text-slate-200 active:bg-[#1e232e]"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      {/* ================= HERO ================= */}
      <section id="top" className="relative mx-auto max-w-6xl px-4 pt-7 pb-12 sm:px-6 sm:pt-14 sm:pb-20">
        <div className="pointer-events-none absolute -top-8 left-1/4 h-64 w-64 rounded-full bg-[#ffe600]/10 blur-3xl" />
        <div className="pointer-events-none absolute top-24 right-10 h-64 w-64 rounded-full bg-[#00d8ff]/10 blur-3xl" />

        <div className="relative grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left column: copy & CTAs */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="comic-card-sm inline-flex items-center gap-1.5 rounded-full bg-[#ff3d1f] px-3.5 py-1 text-xs font-black uppercase tracking-wide text-white -rotate-1">
                <span className="h-2 w-2 rounded-full bg-[#ffe600] animate-rec" />
                Animowane historie • Nowe filmy na kanale
              </span>
              {totalStories !== null && totalStories > 0 && (
                <span className="comic-card-sm inline-flex items-center gap-1.5 rounded-full bg-[#00d8ff] px-3 py-1 text-xs font-black text-[#0e1014]">
                  <Mail className="h-3.5 w-3.5" />
                  {withCountPl(totalStories, PLURAL.historia)} w skrzynce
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
              className="text-3xl sm:text-5xl lg:text-[52px] font-black leading-[1.07] tracking-tight text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Przypały z życia i pasty,{' '}
              <span className="inline-block rounded-xl bg-[#ffe600] px-2.5 py-0.5 text-[#0e1014] border-[3px] border-[#0e1014] -rotate-1">
                w prostych animacjach
              </span>{' '}
              bez spinania się.
            </h1>

            <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-300">
              Masz przypał albo dobrą pastę? Wyślij. Ja z tego robię prostą animację —
              <strong className="text-[#ffe600]"> bez spiny i bez udawania.</strong>
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-2">
              <a
                href="#wyslij-historie"
                className="comic-btn inline-flex items-center justify-center gap-2 rounded-2xl bg-[#ffe600] px-6 py-3.5 text-base font-black text-[#0e1014]"
              >
                <PenLine className="h-5 w-5" />
                Podeślij historię
              </a>
              <a
                href={socials.youtube.url}
                target="_blank"
                rel="noopener noreferrer"
                className="comic-btn inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1f2430] px-5 py-3.5 text-sm sm:text-base font-extrabold text-white hover:bg-[#272d3d]"
              >
                <Youtube className="h-5 w-5 text-[#ff3d1f]" />
                YouTube {socials.youtube.handle}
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
                Odcinki na YT + Shortsy i TikToki
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mic className="h-4 w-4 text-[#00d8ff]" />
                Sam nagrywam i składam
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Laugh className="h-4 w-4 text-[#ff3d1f]" />
                Proste ludziki, luźne gadanie
              </span>
            </div>
          </div>

          {/* Right column: interactive live comic frame with ODLOTek */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-md">
              {/* Speech bubble */}
              <div
                className="comic-card-sm relative mb-3 rounded-2xl bg-[#efe9d8] px-4 py-3 text-sm sm:text-[15px] font-bold text-[#0e1014] leading-snug"
                style={{ fontFamily: 'var(--font-comic)' }}
              >
                „{activeMood.quote}”
                <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 h-4 w-4 rotate-45 bg-[#efe9d8] border-r-[2.5px] border-b-[2.5px] border-[#0e1014]" />
              </div>

              {/* Clickable animated mascot frame */}
              <button
                type="button"
                onClick={() => setMoodIdx((i) => (i + 1) % HERO_MOODS.length)}
                title="Kliknij żeby zmienić minę"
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
                      Kliknij na ludzika, to zmieni minę
                    </p>
                  </div>
                  <span className="rounded-lg border-2 border-[#0e1014] bg-[#ffe600] px-2.5 py-1 text-[11px] font-black text-[#0e1014] group-hover:scale-105 transition">
                    KLIK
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
                W skrócie
              </span>
              <h2
                className="text-2xl sm:text-4xl font-black text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Co tu w ogóle jest?
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-300">
              Akcja → głos → proste ludziki → odcinek. Tyle filozofii.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <article className="comic-card rounded-3xl bg-[#ffe600] p-6 text-[#0e1014] bg-odlot-dots-dark flex flex-col justify-between">
              <div>
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#f4efe1] text-2xl">
                  🔥
                </div>
                <h3 className="text-xl font-black mb-2" style={{ fontFamily: 'var(--font-display)' }}>
                  Akcje z życia i pasty
                </h3>
                <p className="text-sm font-semibold leading-relaxed text-[#1f2430]">
                  Prawdziwe przypały albo totalnie zmyślone pasty. Ma być śmiesznie.
                </p>
              </div>
              <span className="mt-5 inline-block text-xs font-black uppercase tracking-wider opacity-75">
                Bez udawania
              </span>
            </article>

            <article className="comic-card rounded-3xl bg-[#00d8ff] p-6 text-[#0e1014] bg-odlot-dots-dark flex flex-col justify-between">
              <div>
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#f4efe1] text-2xl">
                  🖍️
                </div>
                <h3 className="text-xl font-black mb-2" style={{ fontFamily: 'var(--font-display)' }}>
                  Proste rysunki 2D
                </h3>
                <p className="text-sm font-semibold leading-relaxed text-[#10202b]">
                  Gruba kreska, krzywe miny i klimat starego Painta.
                </p>
              </div>
              <span className="mt-5 inline-block text-xs font-black uppercase tracking-wider opacity-75">
                Prosto i na luzie
              </span>
            </article>

            <article className="comic-card rounded-3xl bg-[#ff3d1f] p-6 text-white bg-odlot-dots-dark flex flex-col justify-between">
              <div>
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#ffe600] text-2xl text-[#0e1014]">
                  ✉️
                </div>
                <h3 className="text-xl font-black mb-2" style={{ fontFamily: 'var(--font-display)' }}>
                  Historie od was
                </h3>
                <p className="text-sm font-semibold leading-relaxed text-white/90">
                  Anonimowo albo z nickiem. Wysyłasz — reszta jest po mojej stronie.
                </p>
              </div>
              <a
                href="#wyslij-historie"
                className="mt-5 inline-flex items-center gap-1 text-xs font-black uppercase tracking-wider text-[#ffe600] underline underline-offset-4"
              >
                Idź do formularza →
              </a>
            </article>
          </div>
        </div>
      </section>

      {/* ================= JAK TO LECI — visual storyboard, not a wall of copy ================= */}
      <section id="jak-to-leci" className="border-b-[3px] border-[#0e1014] bg-[#202634] py-14 sm:py-18 overflow-hidden">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#0e1014] bg-[#ff3d1f] px-2.5 py-0.5 text-xs font-black uppercase text-white mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                Prosty przepis
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-white" style={{ fontFamily: 'var(--font-display)' }}>
                Jak z przypału robi się odcinek?
              </h2>
            </div>
            <span className="rounded-full bg-[#121417] px-3 py-1.5 text-xs font-bold text-[#ffe600] border border-[#384154]">3 ruchy. Gotowe.</span>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <article className="comic-card relative min-h-[235px] overflow-hidden rounded-3xl bg-[#ff3d1f] p-5 text-white">
              <span className="absolute -right-3 -top-7 text-[112px] font-black leading-none text-white/10">1</span>
              <div className="relative flex h-full flex-col justify-between">
                <div>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#ffe600] text-[#0e1014]"><Send className="h-6 w-6" /></span>
                  <h3 className="mt-4 text-2xl font-black" style={{ fontFamily: 'var(--font-display)' }}>Ty wysyłasz</h3>
                  <p className="mt-1 text-sm font-bold text-white/90">przypał, pastę albo dziwną akcję</p>
                </div>
                <div className="relative rounded-2xl border-[2.5px] border-[#0e1014] bg-[#f5efe1] p-3 text-sm font-black text-[#0e1014] shadow-[3px_3px_0_#0e1014]">
                  „Stary, sos smakował jak Maggi x10..."
                  <span className="absolute -bottom-2 left-7 h-4 w-4 rotate-45 border-r-[2.5px] border-b-[2.5px] border-[#0e1014] bg-[#f5efe1]" />
                </div>
              </div>
            </article>

            <article className="comic-card relative min-h-[235px] overflow-hidden rounded-3xl bg-[#00d8ff] p-5 text-[#0e1014]">
              <span className="absolute -right-3 -top-7 text-[112px] font-black leading-none text-[#0e1014]/10">2</span>
              <div className="relative flex h-full flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#f5efe1]"><Mic className="h-6 w-6" /></span>
                    <h3 className="mt-4 text-2xl font-black" style={{ fontFamily: 'var(--font-display)' }}>Ja składam</h3>
                    <p className="mt-1 text-sm font-bold text-[#10202b]">głos + rysunki + beka</p>
                  </div>
                  <MascotBadge emotion="laugh" size={84} className="rounded-2xl border-[3px] border-[#0e1014] shadow-[3px_3px_0_#0e1014] -rotate-3" />
                </div>
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wide"><span className="h-2 w-2 rounded-full bg-[#ff3d1f] animate-rec" /> rec • kreska • montaż</div>
              </div>
            </article>

            <article className="comic-card relative min-h-[235px] overflow-hidden rounded-3xl bg-[#ffe600] p-5 text-[#0e1014]">
              <span className="absolute -right-3 -top-7 text-[112px] font-black leading-none text-[#0e1014]/10">3</span>
              <div className="relative flex h-full flex-col justify-between">
                <div>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#ff3d1f] text-white"><Youtube className="h-6 w-6" /></span>
                  <h3 className="mt-4 text-2xl font-black" style={{ fontFamily: 'var(--font-display)' }}>Wlatuje</h3>
                  <p className="mt-1 text-sm font-bold text-[#1f2430]">na YT, Shorts i TikToka</p>
                </div>
                <a href={socials.youtube.url} target="_blank" rel="noopener noreferrer" className="comic-btn inline-flex w-fit items-center gap-2 rounded-xl bg-[#121417] px-4 py-2.5 text-xs font-black text-white"><Youtube className="h-4 w-4 text-[#ff3d1f]" /> Zobacz kanał <ExternalLink className="h-3 w-3" /></a>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ================= ZAPOWIEDZI ODCINKÓW ================= */}
      <section id="zapowiedzi" className="border-b-[3px] border-[#0e1014] bg-[#14171f] py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-block rounded-lg border-2 border-[#0e1014] bg-[#ff3d1f] px-2.5 py-0.5 text-xs font-black uppercase text-white mb-2">
                Już na kanale
              </span>
              <h2
                className="text-2xl sm:text-4xl font-black text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Zobacz odcinki
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2d3446] bg-[#121417] px-3.5 py-1.5 text-xs font-bold text-slate-300">
              <Clock className="h-3.5 w-3.5 text-[#ffe600]" />
              Więcej filmów na kanale
            </span>
          </div>

          <a href={socials.youtube.url} target="_blank" rel="noopener noreferrer" className="mb-5 inline-flex items-center gap-2 rounded-xl bg-[#ffe600] px-4 py-2 text-sm font-bold text-[#111]">Wszystkie filmy na kanale <ExternalLink className="h-4 w-4" /></a>

          {youtubeVideos.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {youtubeVideos.map((video) => (
                <a
                  key={video.id}
                  href={video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="comic-card group flex flex-col overflow-hidden rounded-3xl bg-[#1f2430] transition hover:-translate-y-0.5"
                  title={video.title}
                >
                  <div className="relative aspect-video w-full overflow-hidden border-b-[3px] border-[#0e1014] bg-[#0e1014]">
                    {/* Miniatura jest tą samą, którą widz widzi na YouTube (autor ją ustawia na YT). */}
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      loading="lazy"
                      decoding="async"
                      width={640}
                      height={360}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
                      <span className="grid h-12 w-12 place-items-center rounded-full border-[3px] border-[#0e1014] bg-[#ffe600] text-[#0e1014] shadow-[3px_3px_0_#0e1014]">
                        <Play className="h-5 w-5 fill-current" />
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <h3 className="line-clamp-2 text-sm font-black leading-snug text-white" style={{ fontFamily: 'var(--font-display)' }}>
                      {video.title}
                    </h3>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ffe600]">
                      <Youtube className="h-3.5 w-3.5" />
                      {video.publishedAt ? new Date(video.publishedAt).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Obejrzyj'}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <>
              {!youtubeFallback && youtubeVideos.length === 0 && (
                <p className="mb-4 text-sm text-slate-400">Ładuję filmy z kanału…</p>
              )}
              <div className="grid max-w-xl gap-6">
                {upcomingCards.map((card) => (
                  <article key={card.episode.id} className="comic-card group overflow-hidden rounded-3xl bg-[#1f2430] flex flex-col">
                    <div className="relative aspect-video w-full overflow-hidden border-b-[3px] border-[#0e1014] bg-[#0e1014]">
                      <EpisodeStill episode={card.episode} sceneId={card.sceneId} />
                      <span className={`absolute left-3 top-3 rounded-lg border-2 border-[#0e1014] px-2.5 py-0.5 text-[10px] font-black uppercase shadow-[2px_2px_0_#0e1014] ${card.badgeBg}`}>
                        {card.badge}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <h3 className="text-lg font-black text-white leading-snug" style={{ fontFamily: 'var(--font-display)' }}>
                          {card.episode.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-300">{card.tagline}</p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-[#2e3545] pt-3 text-xs font-bold text-slate-400">
                        <span>{card.episode.scenes.length} scen</span>
                        <a href={socials.youtube.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#ffe600] hover:underline">
                          Oglądaj na kanale
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      <section id="wyslane-historie" className="border-b-[3px] border-[#0e1014] bg-[#202634] py-14 sm:py-18">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><span className="rounded-lg bg-[#ffe600] px-2.5 py-1 text-xs font-black uppercase text-[#101319]">Od was</span><h2 className="mt-3 text-2xl font-black text-white sm:text-4xl">Wysłane historie</h2><p className="mt-2 text-sm text-slate-300">Tytuły i statusy wszystkich wysłanych historii. Treść i podpis pozostają prywatne.</p></div><a href="#wyslij-historie" className="rounded-xl bg-[#ff3d1f] px-4 py-2 text-sm font-bold text-white">Wyślij historię</a></div>
          <div className="overflow-hidden rounded-2xl border-2 border-[#0e1014] bg-[#151a23]">
            {storyListError && <div className="p-5 text-sm text-slate-300">Nie udało się pobrać historii. <button type="button" onClick={() => loadPublicStories(0)} className="font-bold text-[#ffe600] underline">Spróbuj ponownie</button></div>}
            {!storyListError && !storyListLoading && publicStories.length === 0 && <p className="p-5 text-sm text-slate-300">Na razie nie ma tu historii.</p>}
            {publicStories.length > 0 && <table className="w-full text-left text-sm"><thead className="bg-black/20 text-[10px] uppercase tracking-wide text-slate-400"><tr><th scope="col" className="px-4 py-3">Historia</th><th scope="col" className="px-3 py-3">Status</th><th scope="col" className="px-3 py-3">Film</th></tr></thead><tbody>{publicStories.map((story, i) => <tr key={`${story.title}-${i}`} className="border-t border-white/5"><td className="px-4 py-3"><span className="block break-words font-bold text-white">{story.title || 'Historia'}</span></td><td className="px-3 py-3"><span className={`inline-block rounded-full px-2 py-1 text-[11px] font-bold ${story.status === 'recorded' ? 'bg-emerald-500/15 text-emerald-300' : story.status === 'processing' ? 'bg-orange-500/15 text-orange-300' : story.status === 'planned' ? 'bg-cyan-500/15 text-cyan-300' : 'bg-white/10 text-slate-300'}`}>{({ new: 'Wysłana', planned: 'W planach', processing: 'Robi się', recorded: 'Zrobione' })[story.status]}</span></td><td className="px-3 py-3">{story.videoUrl ? <a href={story.videoUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-[#ffe600] underline">Oglądaj ↗</a> : <span className="text-slate-500">—</span>}</td></tr>)}</tbody></table>}
            {storyListLoading && <p className="p-4 text-sm text-slate-400">Ładowanie…</p>}
          </div>
          {totalStories !== null && publicStories.length < publicStoryCount && !storyListError && <button type="button" disabled={storyListLoading} onClick={() => loadPublicStories(storyPage + 1)} className="mt-4 rounded-xl border border-white/20 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Pokaż więcej</button>}
        </div>
      </section>

      {/* ================= FORMULARZ: WYŚLIJ HISTORIĘ ================= */}
      <section id="wyslij-historie" className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="comic-card overflow-hidden rounded-[2rem] bg-[#ede7d7] text-[#0e1014]">
          {/* Yellow comic top banner */}
          <div className="border-b-[3px] border-[#0e1014] bg-[#ffe600] px-6 py-6 sm:px-9 sm:py-7 bg-odlot-dots-dark">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#0e1014] bg-[#f4efe1] px-2.5 py-0.5 text-[11px] font-black uppercase text-[#0e1014] mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#ff3d1f]" />
                  Skrzynka
                </span>
                <h2
                  className="text-2xl sm:text-4xl font-black leading-tight text-[#0e1014]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Wyślij swoją historię
                </h2>
                <p className="mt-1.5 max-w-xl text-sm sm:text-base font-semibold text-[#1f2430]">
                  Stało Ci się coś głupiego albo masz dobrą zmyśloną pastę? Wrzuć tutaj, czytam wszystko. Może trafi do następnego odcinka.
                </p>
              </div>
              <div className="hidden sm:block shrink-0">
                <MascotBadge
                  emotion={submittedOk ? 'laugh' : 'chad'}
                  size={92}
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
                  Poszło!
                </h3>
                <p className="max-w-md text-sm sm:text-base font-semibold text-slate-800">
                  Dzięki, historia jest już w skrzynce. Jej treść i podpis pozostają prywatne. Tytuł i status pojawią się na liście tylko za Twoją zgodą. Jak wrzucę ją kiedyś do filmu, to{' '}
                  {isAnonymous ? 'poleci anonimowo.' : 'podpiszę Cię tak jak podałeś.'}
                </p>
                <a href="#wyslane-historie" className="font-bold text-[#173e72] underline">Zobacz wysłane historie</a>
                <button
                  type="button"
                  onClick={() => setSubmittedOk(false)}
                  className="comic-btn mt-2 inline-flex items-center gap-2 rounded-2xl bg-[#ffe600] px-6 py-3 text-sm font-black text-[#0e1014] cursor-pointer"
                >
                  <PenLine className="h-4 w-4" />
                  Wyślij kolejną
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitStory} className="space-y-6" noValidate>
                {draftRestored && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-xl border-2 border-[#0e1014]/20 bg-[#e8f4d8] px-3.5 py-2.5 text-xs font-bold text-[#2f4a1c]"
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span className="flex-1">Przywrócono Twój wcześniejszy szkic.</span>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          localStorage.removeItem(STORY_DRAFT_KEY);
                        } catch {
                          /* brak dostępu */
                        }
                        setDraftRestored(false);
                        setTitle('');
                        setContent('');
                      }}
                      className="rounded-lg p-1 text-[#2f4a1c]/70 transition hover:bg-[#2f4a1c]/10 hover:text-[#2f4a1c]"
                      aria-label="Odrzuć szkic"
                      title="Odrzuć szkic"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
                {/* Znacznik czasu: pierwszy ruch w formularzu = człowiek. */}
                <div onPointerDown={markFormOpened} onKeyDown={markFormOpened} onFocusCapture={markFormOpened}>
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
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-800 mb-2">
                      1. Prawda czy zmyślone?
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStoryType('real')}
                        aria-pressed={storyType === 'real'}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-[#0e1014] px-3 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
                          storyType === 'real'
                            ? 'bg-[#ffe600] text-[#0e1014] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                            : 'bg-[#f6f1e4] text-slate-800 hover:bg-[#e5decb]'
                        }`}
                      >
                        <Flame className="h-5 w-5 text-[#ff3d1f]" />
                        Z życia
                      </button>
                      <button
                        type="button"
                        onClick={() => setStoryType('fiction')}
                        aria-pressed={storyType === 'fiction'}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-[#0e1014] px-3 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
                          storyType === 'fiction'
                            ? 'bg-[#00d8ff] text-[#0e1014] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                            : 'bg-[#f6f1e4] text-slate-800 hover:bg-[#e5decb]'
                        }`}
                      >
                        <Sparkles className="h-5 w-5 text-[#0e1014]" />
                        Pasta / wymyślone
                      </button>
                    </div>
                  </div>

                  {storyType && (
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-slate-800 mb-2">
                      2. Podpisać Cię?
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsAnonymous(true)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-[#0e1014] px-3 py-3 text-xs sm:text-sm font-black transition cursor-pointer ${
                          isAnonymous
                            ? 'bg-[#121417] text-[#ffe600] shadow-[3px_3px_0_#0e1014] -translate-y-0.5'
                            : 'bg-[#f6f1e4] text-slate-800 hover:bg-[#e5decb]'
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
                            : 'bg-[#f6f1e4] text-slate-800 hover:bg-[#e5decb]'
                        }`}
                      >
                        <UserCheck className="h-5 w-5" />
                        Z nickiem
                      </button>
                    </div>
                  </div>
                  )}
                </div>

                {storyType ? <>
                {/* Author signature input when signed */}
                {!isAnonymous && (
                  <div className="rounded-2xl border-2 border-[#0e1014] bg-[#dcefe2] p-4">
                    <label
                      htmlFor="story-author"
                      className="block text-xs font-black uppercase tracking-wider text-[#0e1014] mb-1.5"
                    >
                      Nick, imię albo @kanał
                    </label>
                    <input
                      id="story-author"
                      type="text"
                      maxLength={50}
                      placeholder="np. @twojnick"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      className="w-full rounded-xl border-2 border-[#0e1014] bg-[#f6f1e4] px-3.5 py-2.5 text-sm font-bold text-[#0e1014] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#22c55e]"
                    />
                  </div>
                )}

                {/* Category pills */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-800 mb-2">
                    3. O czym to mniej więcej?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {STORY_CATEGORIES.map((cat) => {
                      const active = category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategory(cat.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#0e1014] px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                            active
                              ? 'bg-[#ffe600] text-[#0e1014] shadow-[2px_2px_0_#0e1014]'
                              : 'bg-[#f6f1e4] text-slate-800 hover:bg-[#e5decb]'
                          }`}
                        >
                          <cat.icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {cat.label}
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
                      className="text-xs font-black uppercase tracking-wider text-slate-800"
                    >
                      4. Tytuł
                    </label>
                    <span className="text-[11px] font-mono font-bold text-slate-600">
                      {title.trim().length}/120
                    </span>
                  </div>
                  <input
                    id="story-title"
                    type="text"
                    required
                    maxLength={120}
                    placeholder="np. Jak wyszedłem na sushi i zrobiłem sobie wstyd"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-2xl border-[2.5px] border-[#0e1014] bg-[#f6f1e4] px-4 py-3 text-sm sm:text-base font-bold text-[#0e1014] placeholder:text-slate-500 focus:outline-none focus:ring-3 focus:ring-[#ffe600]"
                  />
                </div>

                {/* Content */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="story-content"
                      className="text-xs font-black uppercase tracking-wider text-slate-800"
                    >
                      5. Historia
                    </label>
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        charCount > 0 && charCount < 30 ? 'text-[#ff3d1f]' : 'text-slate-600'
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
                    placeholder="Pisz normalnie po swojemu, mogą być dialogi albo zwykły tekst. Przecinkami i błędami się nie przejmuj, i tak sobie to dopasuję przy nagrywaniu."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full resize-y rounded-2xl border-[2.5px] border-[#0e1014] bg-[#f6f1e4] px-4 py-3 text-sm sm:text-base font-medium leading-relaxed text-[#0e1014] placeholder:text-slate-500 focus:outline-none focus:ring-3 focus:ring-[#ffe600]"
                  />
                </div>

                
                {/* Consent checkbox */}
                <label className="flex items-start gap-3 rounded-2xl border-2 border-[#0e1014]/25 bg-[#e2dbc7] p-3.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentYoutube}
                    onChange={(e) => setConsentYoutube(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#0e1014] cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm font-semibold leading-snug text-slate-800">
                    Ok, możesz to przeczytać, lekko przerobić pod nagranie i wrzucić w odcinku albo Shortsie na{' '}
                    <strong className="text-[#0e1014]">ODLOTek</strong>{' '}
                    ({isAnonymous ? 'anonimowo' : 'z moim podpisem'}).{' '}
                    <span className="whitespace-nowrap">
                      Szczegóły:{' '}
                      <a href="/privacy" className="font-black underline decoration-[#0e1014]/30 hover:decoration-[#0e1014]">
                        prywatność
                      </a>{' '}
                      ·{' '}
                      <a href="/terms" className="font-black underline decoration-[#0e1014]/30 hover:decoration-[#0e1014]">
                        regulamin
                      </a>
                    </span>
                  </span>
                </label>

                {submitError && (
                  <div className="rounded-xl border-2 border-[#0e1014] bg-[#f8d0d0] px-4 py-3 text-sm font-bold text-[#881616]">
                    ⚠️ {submitError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <ShieldCheck className="h-4 w-4 text-[#15803d] shrink-0" />
                    Treść i podpis są prywatne. Tytuł i status pojawią się na stronie tylko za Twoją zgodą.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="comic-btn inline-flex items-center justify-center gap-2 rounded-2xl bg-[#ff3d1f] px-7 py-3.5 text-base font-black text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Wysyłam...' : 'Wyślij'}
                  </button>
                </div>
                </> : <p role="status" className="mt-4 rounded-xl border-2 border-dashed border-[#0e1014]/30 p-4 text-sm font-bold text-slate-700">Najpierw wybierz „Z życia” albo „Pasta / wymyślone”. Potem pojawi się formularz historii.</p>}
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* ================= STOPKA (zero linków do /studio i /panel!) ================= */}
      <footer className="border-t-[3px] border-[#0e1014] bg-[#0d0f13] py-8">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs font-bold text-slate-400">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <div className="flex items-center gap-3">
              <img
                src="/branding/odlotek-logo.png"
                alt="ODLOTek"
                width={120}
                height={32}
                loading="lazy"
                decoding="async"
                className="h-8 w-auto object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
              />
              <span>© {new Date().getFullYear()} ODLOTek • Trzymajcie się, załoga!</span>
            </div>
            {/* Kontakt wymagany przez RODO: musi być łatwo dostępny z każdej strony. */}
            <a
              href="mailto:kontakt@odlotek.pl"
              className="inline-flex items-center gap-1.5 text-slate-400 transition hover:text-[#ffe600]"
              title="Napisz w sprawie swojej historii lub danych osobowych"
            >
              <Mail className="h-3.5 w-3.5" />
              kontakt@odlotek.pl
            </a>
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
              O co tu chodzi
            </a>
            <a href="#jak-to-leci" className="hover:text-[#ff3d1f] transition">
              Jak to leci
            </a>
            <a href="#zapowiedzi" className="hover:text-[#00d8ff] transition">
              Filmy
            </a>
            <a href="#wyslane-historie" className="hover:text-[#ffe600] transition">Statusy historii</a>
            <a href="#wyslij-historie" className="hover:text-[#ffe600] transition">
              Wyślij historię
            </a>
            <a href="/privacy" className="hover:text-[#00d8ff] transition">
              Prywatność
            </a>
            <a href="/terms" className="hover:text-[#00d8ff] transition">
              Zasady
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
