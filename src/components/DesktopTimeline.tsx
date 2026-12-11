import { StudioContextMenu } from './StudioContextMenu';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  Clock,
  Copy,
  Crosshair,
  Film,
  LayoutTemplate,
  MessageSquareText,
  Mic,
  Plus,
  Redo2,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Users,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EMOTIONS } from '../data/presets';
import type { CharacterConfig, Episode, Scene } from '../types/studio';

export interface TimelineSegment {
  id: string;
  start: number;
  dur: number;
  speak: number;
}

export interface TimelineLayoutBlock {
  kind: 'intro' | 'scene' | 'outro';
  id: string;
  scene?: Scene;
  sceneIndex?: number;
  startSec: number;
  durSec: number;
  speakSec: number;
  leftPx: number;
  widthPx: number;
}

export interface TimelineLayout {
  blocks: TimelineLayoutBlock[];
  totalWidthPx: number;
  totalSec: number;
  secToPx: (sec: number) => number;
  pxToSec: (px: number) => number;
}

interface DesktopTimelineProps {
  episode: Episode;
  characters: CharacterConfig[];
  segments: TimelineSegment[];
  introDur: number;
  outroDur: number;
  totalSec: number;
  selectedSceneId: string;
  activePlaySceneId: string | null;
  isPlaying: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  playheadRef: React.RefObject<HTMLDivElement | null>;
  onLayoutChange: (layout: TimelineLayout) => void;
  onSceneContextMenu: (id: string, x: number, y: number) => void;
  onVoiceContextMenu: (id: string, x: number, y: number) => void;
  onSelectScene: (sceneId: string) => void;
  onSelectSceneAudio: (sceneId: string) => void;
  onScrubSec: (sec: number, commit: boolean) => void;
  onAddScene: () => void;
  onAddNarratorCard: () => void;
  onAddSceneTemplate: (kind: 'talk' | 'reaction' | 'dialogue') => void;
  onDuplicateScene: (scene: Scene) => void;
  onDeleteScene: (scene: Scene) => void;
  onReorderScene: (fromIdx: number, toIdx: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Zmiana pola sceny — panel notatek zapisuje w miejscu, bez skakania do sceny. */
  onUpdateScene?: (sceneId: string, patch: Partial<Scene>) => void;
  /** Notatki całego odcinka — kartka pod ręką, obok osi czasu. */
  episodeNotes?: string;
  onEpisodeNotesChange?: (notes: string) => void;
  /** Zmiana licznika otwiera panel notatek (przycisk „N notatek” w pasku studia). */
  openNotesSignal?: number;
}

/**
 * Wiersz „dodaj notatkę do sceny, która jej nie ma”. Bez niego panel pokazywał
 * tylko istniejące notatki, więc nową trzeba było wpisać w panelu sceny —
 * czyli tam, gdzie szukanie notatek zaczynało się od klikania.
 */
const SceneWithoutNote: React.FC<{
  scenes: Scene[];
  onAdd: (sceneId: string, note: string) => void;
}> = ({ scenes, onAdd }) => {
  const withoutNote = scenes.filter((s) => !s.collabNote?.trim());
  const [sceneId, setSceneId] = useState('');
  const [note, setNote] = useState('');
  if (withoutNote.length === 0) {
    return (
      <p className="px-1 py-1 text-[10px] text-emerald-400/80">
        Wszystkie sceny mają notatkę.
      </p>
    );
  }
  const target = sceneId || withoutNote[0].id;
  const submit = () => {
    const clean = note.trim();
    if (!clean) return;
    onAdd(target, clean.slice(0, 350));
    setNote('');
    setSceneId('');
  };
  return (
    <div className="flex items-center gap-2 rounded-lg border border-dashed border-[#2d3446] bg-[#0f1218] px-2 py-1">
      <Plus className="h-3 w-3 shrink-0 text-slate-500" />
      <select
        value={target}
        onChange={(e) => setSceneId(e.target.value)}
        className="w-24 shrink-0 rounded-md border border-[#2d3446] bg-[#12151f] px-1 py-0.5 text-[10px] text-slate-200 outline-none focus:border-violet-400"
      >
        {withoutNote.map((s, i) => (
          <option key={s.id} value={s.id}>
            scena {scenes.findIndex((x) => x.id === s.id) + 1}
            {s.text ? `: ${s.text.slice(0, 18)}` : ` (${i + 1})`}
          </option>
        ))}
      </select>
      <input
        type="text"
        value={note}
        maxLength={350}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
        }}
        placeholder="Nowa notatka do tej sceny…"
        className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-[10.5px] text-white outline-none placeholder:text-slate-600 hover:border-violet-500/30 focus:border-violet-400 focus:bg-[#181c25]"
      />
      <button
        type="button"
        onClick={submit}
        disabled={!note.trim()}
        title="Dodaj notatkę (Enter)"
        className="shrink-0 rounded-md border border-violet-400/40 bg-violet-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-violet-200 hover:bg-violet-500/25 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        Dodaj
      </button>
    </div>
  );
};

function fmtShortTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export const DesktopTimeline: React.FC<DesktopTimelineProps> = ({
  episode,
  characters,
  segments,
  introDur,
  outroDur,
  totalSec,
  selectedSceneId,
  activePlaySceneId,
  isPlaying,
  canUndo,
  canRedo,
  undoLabel,
  playheadRef,
  onLayoutChange,
  onSceneContextMenu,
  onVoiceContextMenu,
  onSelectScene,
  onSelectSceneAudio,
  onScrubSec,
  onAddScene,
  onAddNarratorCard,
  onAddSceneTemplate,
  onDuplicateScene,
  onDeleteScene,
  onReorderScene,
  onUndo,
  onRedo,
  onUpdateScene,
  episodeNotes,
  onEpisodeNotesChange,
  openNotesSignal,
}) => {
  const [timelineMenu, setTimelineMenu] = useState<{ x: number; y: number; sec?: number } | null>(null);
  // Notatka odcinka prosto z osi czasu — bez wchodzenia w kartę odcinka.
  const [episodeNoteOpen, setEpisodeNoteOpen] = useState(false);
  const [pxPerSec, setPxPerSec] = useState(46); // Zoom range: 26..92 px/s
  // Tryb zwarty TYLKO dla naprawdę niskich okien. Wcześniej włączało go samo
  // „pointer: coarse", czyli każdy tablet — przez co na 1280×800 ścieżki miały
  // 48 px, a 3. wiersz był ucięty. Wysokość nadal liczy JS, ale bez nożyczek.
  const [compactHeight, setCompactHeight] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerHeight <= 720;
  });
  // Na starcie timeline jest zwinięty (pas 44 px), żeby od razu było widać kadr.
  // Rozwija się przyciskiem w pasku — wtedy pokazuje wszystkie wiersze ścieżek.
  // Timeline startuje ROZWINIĘTY. Wcześniej zwijał się na każdym ekranie
  // węższym niż 1440 px lub niższym niż 900 px, a zwinięty pokazuje tylko
  // pasek scen — bez ścieżki głosu. Efekt: użytkownik nagrywał głosy
  // i ich nie widział, bo dok był domyślnie zwinięty.
  // Preferencję użytkownika (raz zwinięty = zostaje zwinięty) trzymamy
  // w localStorage, żeby nie wracał na siłę.
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = localStorage.getItem('odlotek_timeline_collapsed');
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch { /* Storage może być zablokowany. */ }
    return false;
  });
  useEffect(() => {
    try { localStorage.setItem('odlotek_timeline_collapsed', collapsed ? '1' : '0'); } catch { /* j.w. */ }
  }, [collapsed]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [showVoice, setShowVoice] = useState(true);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  // Panel notatek: wszystkie naraz, edytowalne w miejscu. Wcześniej jedyny
  // dostęp był przez „Dodatkowe informacje” w panelu sceny — jedno kliknięcie
  // w scenę, drugie w <details>, trzecie w pole. Przy 20 scenach to 60 kliknięć.
  const [notesOpen, setNotesOpen] = useState(false);
  const [dropTargetIdx, setDropTargetIdx] = useState<number | null>(null);

  useEffect(() => {
    const syncCompact = () => setCompactHeight(window.innerHeight <= 720);
    window.addEventListener('resize', syncCompact);
    return () => window.removeEventListener('resize', syncCompact);
  }, []);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rulerScrubbingRef = useRef(false);

  const charMap = useMemo(() => {
    const m = new Map<string, CharacterConfig>();
    for (const c of characters) m.set(c.id, c);
    return m;
  }, [characters]);

  const emotionMap = useMemo(() => {
    const m = new Map<string, { label: string; badge: string }>();
    for (const em of EMOTIONS) m.set(em.id, { label: em.label, badge: em.badge });
    return m;
  }, []);

  const notesScenes = useMemo(
    () => episode.scenes.filter((s) => Boolean(s.collabNote?.trim())),
    [episode.scenes]
  );
  const recordedCount = useMemo(
    () => episode.scenes.filter((s) => Boolean(s.audioId)).length,
    [episode.scenes]
  );

  // Jeśli odcinek ma notatki, panel otwiera się sam przy wejściu. Wcześniej
  // trzeba było domyślić się, że ikonka z licznikiem cokolwiek otwiera —
  // stąd „dalej nie widzę notatek na timeline”.
  // Przycisk „N notatek” w górnym pasku studia otwiera ten sam panel.
  useEffect(() => {
    if (openNotesSignal) setNotesOpen(true);
  }, [openNotesSignal]);

  const notesAutoOpened = useRef(false);
  useEffect(() => {
    if (notesAutoOpened.current || notesScenes.length === 0) return;
    notesAutoOpened.current = true;
    setNotesOpen(true);
  }, [notesScenes.length]);

  // Build piecewise-linear time <-> pixel mapping so short punchline scenes stay comfortably readable
  const layout = useMemo<TimelineLayout>(() => {
    const blocks: TimelineLayoutBlock[] = [];
    const minSceneW = Math.max(76, Math.round(pxPerSec * 1.95));
    const minCardW = Math.max(54, Math.round(pxPerSec * 1.1));
    let x = 0;

    if (introDur > 0) {
      const w = Math.max(minCardW, Math.round(introDur * pxPerSec));
      blocks.push({
        kind: 'intro',
        id: '__intro__',
        startSec: 0,
        durSec: introDur,
        speakSec: introDur,
        leftPx: x,
        widthPx: w,
      });
      x += w;
    }

    episode.scenes.forEach((sc, i) => {
      const seg = segments[i];
      const dur = seg?.dur ?? Math.max(0.5, sc.durationSec + sc.pauseAfterSec);
      const start = seg?.start ?? introDur;
      const speak = seg?.speak ?? sc.durationSec;
      const w = Math.max(minSceneW, Math.round(dur * pxPerSec));
      blocks.push({
        kind: 'scene',
        id: sc.id,
        scene: sc,
        sceneIndex: i,
        startSec: start,
        durSec: dur,
        speakSec: speak,
        leftPx: x,
        widthPx: w,
      });
      x += w;
    });

    if (outroDur > 0) {
      const w = Math.max(minCardW, Math.round(outroDur * pxPerSec));
      blocks.push({
        kind: 'outro',
        id: '__outro__',
        startSec: Math.max(0, totalSec - outroDur),
        durSec: outroDur,
        speakSec: outroDur,
        leftPx: x,
        widthPx: w,
      });
      x += w;
    }

    const totalWidthPx = Math.max(600, x + 28);

    const secToPx = (sec: number): number => {
      if (blocks.length === 0) return 0;
      const clamped = Math.max(0, Math.min(totalSec, sec));
      for (const b of blocks) {
        if (clamped <= b.startSec + b.durSec) {
          const frac = b.durSec > 0 ? Math.max(0, Math.min(1, (clamped - b.startSec) / b.durSec)) : 0;
          return b.leftPx + frac * b.widthPx;
        }
      }
      const last = blocks[blocks.length - 1];
      return last.leftPx + last.widthPx;
    };

    const pxToSec = (px: number): number => {
      if (blocks.length === 0) return 0;
      const clamped = Math.max(0, px);
      for (const b of blocks) {
        if (clamped <= b.leftPx + b.widthPx) {
          const frac = b.widthPx > 0 ? Math.max(0, Math.min(1, (clamped - b.leftPx) / b.widthPx)) : 0;
          return b.startSec + frac * b.durSec;
        }
      }
      return totalSec;
    };

    return { blocks, totalWidthPx, totalSec, secToPx, pxToSec };
  }, [episode.scenes, segments, introDur, outroDur, totalSec, pxPerSec]);

  useEffect(() => {
    onLayoutChange(layout);
  }, [layout, onLayoutChange]);

  // Smoothly auto-scroll active clip into view while playing (or when switching via arrow keys)
  useEffect(() => {
    if (!autoFollow) return;
    const targetId = isPlaying && activePlaySceneId ? activePlaySceneId : selectedSceneId;
    const scroller = scrollRef.current;
    if (!scroller || !targetId) return;
    const blk = layout.blocks.find((b) => b.id === targetId);
    if (!blk) return;
    const viewL = scroller.scrollLeft;
    const viewR = viewL + scroller.clientWidth;
    const margin = 80;
    if (blk.leftPx < viewL + margin) {
      scroller.scrollTo({ left: Math.max(0, blk.leftPx - margin), behavior: isPlaying ? 'smooth' : 'auto' });
    } else if (blk.leftPx + blk.widthPx > viewR - margin) {
      scroller.scrollTo({
        left: Math.max(0, blk.leftPx - scroller.clientWidth * 0.35),
        behavior: isPlaying ? 'smooth' : 'auto',
      });
    }
  }, [activePlaySceneId, selectedSceneId, isPlaying, autoFollow, layout.blocks]);

  // Pointer scrubbing on the time ruler
  const scrubFromPointer = (clientX: number, commit: boolean) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const x = clientX - rect.left + scroller.scrollLeft;
    onScrubSec(layout.pxToSec(x), commit);
  };

  // Horizontal mouse-wheel convenience (shift+wheel or vertical wheel when hovering timeline tracks)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setPxPerSec((p) => Math.max(26, Math.min(92, p + (e.deltaY < 0 ? 8 : -8))));
      } else {
        scroller.scrollLeft += e.deltaY;
      }
    }
  };

  const jumpToNextNote = () => {
    if (notesScenes.length === 0) return;
    const curPos = notesScenes.findIndex((s) => s.id === selectedSceneId);
    const next = notesScenes[(curPos + 1) % notesScenes.length];
    onSelectScene(next.id);
  };

  // Ruler ticks (every 5s or 10s depending on zoom)
  const tickStep = pxPerSec >= 60 ? 2 : pxPerSec >= 38 ? 5 : 10;
  const ticks = useMemo(() => {
    const out: Array<{ sec: number; leftPx: number }> = [];
    for (let s = 0; s <= Math.ceil(totalSec); s += tickStep) {
      out.push({ sec: s, leftPx: layout.secToPx(s) });
    }
    return out;
  }, [totalSec, tickStep, layout]);

  const sceneTrackH = compactHeight ? 'h-[48px]' : 'h-[78px]';
  const voiceTrackH = compactHeight ? 'h-[18px]' : 'h-[27px]';
  // Ścieżka notatek to osobny, niski wiersz pod głosem — nie panel na pół ekranu.
  const notesTrackH = compactHeight ? 'h-[20px]' : 'h-[26px]';
  const notesTrackVisible = !collapsed && notesScenes.length > 0;

  return (
    <section
      onContextMenu={(e) => {
        e.preventDefault();
        const scroller = scrollRef.current;
        const inTracks = !collapsed && scroller?.contains(e.target as Node);
        const sec = inTracks && scroller ? layout.pxToSec(e.clientX - scroller.getBoundingClientRect().left + scroller.scrollLeft) : undefined;
        setTimelineMenu({ x: e.clientX, y: e.clientY, sec });
      }}
      aria-label="Oś czasu scen (Timeline)"
      /* Zwinięty pas musi pomieścić pasek narzędzi, wiersz zegara i pasek scen.
         84 px ucinało trzeci wiersz na laptopach 1440×900 — stąd 104 px.
         `overflow: hidden` na doku (index.css) zamieniał brak miejsca na cięcie,
         więc podnosimy wysokość zamiast zmniejszać zawartość.
         Panel notatek MUSI powiększyć dok — wcześniej otwarcie „Notatek”
         wypychało ścieżkę głosu pod krawędź i użytkownik widział „brak
         głosów” zamiast własnych nagrań. Panel ma `max-h-36` (144 px)
         plus obramowanie i padding, więc rezerwujemy 150 px. */
      /* Jeden pasek narzędzi zamiast dwóch — dok jest niższy o ~30 px,
         więc podgląd sceny rośnie. Wartości przeliczone: pasek 34 px
         + linijka 22 px + ścieżka scen 78/48 px + ścieżka głosu 27/18 px. */
      style={{ '--timeline-height': `${(collapsed ? 88 : (compactHeight ? 128 : 168) - (showVoice ? 0 : compactHeight ? 18 : 27)) + (notesTrackVisible ? (compactHeight ? 20 : 26) : 0) + (showTemplates ? 48 : 0)}px` } as React.CSSProperties}
      className={`studio-timeline-dock relative hidden lg:flex flex-col shrink-0 border-t-2 border-[#262c3b] bg-[#0e1117] select-none ${collapsed ? 'studio-timeline-is-collapsed' : ''}`}
    >
      {/* Pasek narzędzi osi czasu — SAME IKONY (zasada 5 z AGENT.md:
          więcej ikon, mniej tekstu). Podpis żyje w `title` (tooltip) i
          `aria-label` (czytnik ekranu), a liczby (scen, nagrań, notatek)
          zostały, bo niosą informację, nie nazwę. Wcześniej były tu dwa
          paski z napisami: „Oś czasu / Scena / Szablony / Narracja /
          Notatki (12) / Odcinek” i drugi „Głos / Śledź / Zwiń timeline”. */}
      <div className="studio-timeline-toolbar flex items-center justify-between gap-2 border-b border-[#1f2533] bg-[#131720] px-2 py-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#1d2230] text-[#ffe600]"
            title="Oś czasu"
            aria-hidden="true"
          >
            <Film className="h-3.5 w-3.5" />
          </span>
          <span
            className="rounded-md bg-[#1d2230] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300"
            title={`${episode.scenes.length} scen • ${fmtShortTime(totalSec)}`}
          >
            {episode.scenes.length} • {fmtShortTime(totalSec)}
          </span>
          {/* Licznik nagrań. Bez niego zwinięty dok wyglądał, jakby głosów
              nie było — a one były, tylko schowane pod ścieżką. */}
          <button
            type="button"
            onClick={() => setShowVoice(true)}
            disabled={showVoice && !collapsed}
            aria-label={`Nagrane głosy: ${recordedCount} z ${episode.scenes.length}`}
            title={recordedCount > 0 ? `Nagrane głosy: ${recordedCount} z ${episode.scenes.length} scen` : 'Brak nagranych głosów'}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold transition ${
              recordedCount > 0
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-white/5 text-slate-500'
            } disabled:cursor-default`}
          >
            <Mic className="h-2.5 w-2.5" />
            {recordedCount}/{episode.scenes.length}
          </button>

          <div className="h-4 w-px bg-[#262c3b]" />

          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Cofnij"
              title={undoLabel ? `Cofnij: ${undoLabel} (Ctrl+Z)` : 'Cofnij (Ctrl+Z)'}
              className="grid h-7 w-7 place-items-center rounded-md border border-[#282f40] bg-[#191e2a] text-slate-300 hover:border-[#ffe600]/60 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Ponów"
              title="Ponów (Ctrl+Shift+Z)"
              className="grid h-7 w-7 place-items-center rounded-md border border-[#282f40] bg-[#191e2a] text-slate-300 hover:border-[#ffe600]/60 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-[#262c3b]" />

          {/* Nowa scena / szablony / plansza narracji — same ikony */}
          <button
            type="button"
            onClick={onAddScene}
            aria-label="Dodaj scenę"
            title="Dodaj scenę po aktywnej (N)"
            className="grid h-7 w-7 place-items-center rounded-lg bg-[#232838] text-[#ffe600] transition hover:bg-[#2f364c] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            aria-expanded={showTemplates}
            aria-label="Szablony scen"
            title="Szablony scen (rozmowa / dwie osoby / reakcja)"
            className={`grid h-7 w-7 place-items-center rounded-lg transition cursor-pointer ${
              showTemplates ? 'bg-[#ffe600] text-[#0e1014]' : 'text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <LayoutTemplate className="h-3.5 w-3.5" />
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={onAddNarratorCard}
              aria-label="Dodaj planszę narracji"
              title="Dodaj planszę narracji (tekst na jednolitym tle)"
              className="grid h-7 w-7 place-items-center rounded-lg border border-[#00d8ff]/35 bg-[#00d8ff]/10 text-[#00d8ff] transition hover:bg-[#00d8ff]/20 cursor-pointer"
            >
              <Type className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Notatki do scen — ikona z licznikiem w rogu */}
          {!collapsed && (
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              aria-expanded={notesOpen}
              aria-label={`Notatki do scen: ${notesScenes.length}`}
              title={`Notatki do scen (${notesScenes.length}) — wszystkie w jednym miejscu`}
              className={`relative grid h-7 w-7 place-items-center rounded-lg border transition cursor-pointer ${
                notesOpen
                  ? 'border-violet-400/70 bg-violet-500/30 text-white'
                  : 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              {notesScenes.length > 0 && (
                <span className="absolute -right-1 -top-1 grid h-3.5 min-w-[14px] place-items-center rounded-full bg-violet-400 px-0.5 font-mono text-[8px] font-black leading-none text-[#0e1014]">
                  {notesScenes.length}
                </span>
              )}
            </button>
          )}

          {/* Notatka CAŁEGO odcinka — wcześniej tylko w panelu „Odcinki”
              po prawej, czyli trzy kliknięcia od miejsca, w którym się
              montuje. Tu jest pod ręką, obok scen. */}
          {!collapsed && onEpisodeNotesChange && (
            <button
              type="button"
              onClick={() => setEpisodeNoteOpen((v) => !v)}
              aria-expanded={episodeNoteOpen}
              aria-label="Notatka do odcinka"
              title={episodeNotes?.trim() ? 'Notatka do odcinka (jest wpisana)' : 'Notatka do całego odcinka'}
              className={`relative grid h-7 w-7 place-items-center rounded-lg border transition cursor-pointer ${
                episodeNoteOpen
                  ? 'border-[#ffe600] bg-[#ffe600]/25 text-white'
                  : episodeNotes?.trim()
                    ? 'border-[#ffe600]/40 bg-[#ffe600]/10 text-[#ffe600] hover:bg-[#ffe600]/20'
                    : 'border-[#2b3346] bg-[#191e2a] text-slate-400 hover:text-slate-200'
              }`}
            >
              <StickyNote className="h-3.5 w-3.5" />
              {episodeNotes?.trim() ? <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#ffe600]" /> : null}
            </button>
          )}
        </div>

        {/* Prawa strona: głos, śledzenie, zoom, gęstość, zwinięcie — ikony */}
        <div className="flex shrink-0 items-center gap-1.5">
          {!collapsed && (
            <>
              <button
                type="button"
                onClick={() => setShowVoice((v) => !v)}
                aria-pressed={showVoice}
                aria-label={showVoice ? 'Ukryj ścieżkę głosu' : 'Pokaż ścieżkę głosu'}
                title={showVoice ? 'Ukryj ścieżkę głosu' : 'Pokaż ścieżkę głosu'}
                className={`grid h-7 w-7 place-items-center rounded-md border transition cursor-pointer ${
                  showVoice
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#252b38] bg-[#181c25] text-slate-500 hover:text-slate-300'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAutoFollow((v) => !v)}
                aria-pressed={autoFollow}
                aria-label="Śledź odtwarzanie"
                title={autoFollow ? 'Śledzenie odtwarzania włączone' : 'Śledź odtwarzanie'}
                className={`grid h-7 w-7 place-items-center rounded-md border transition cursor-pointer ${
                  autoFollow
                    ? 'border-[#ffe600]/60 bg-[#ffe600]/15 text-[#ffe600]'
                    : 'border-[#252b38] bg-[#181c25] text-slate-400 hover:text-white'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {!collapsed && (
            <>
          <div className="flex items-center gap-1 rounded-lg border border-[#262c3b] bg-[#181c25] px-1 py-0.5">
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.max(26, p - 10))}
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Oddal oś czasu"
              title="Oddal oś czasu"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <input
              type="range"
              min={26}
              max={92}
              step={2}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-14 accent-[#ffe600]"
              aria-label="Zoom osi czasu"
              title={`Zoom osi czasu: ${pxPerSec} px/s`}
            />
            <button
              type="button"
              onClick={() => setPxPerSec((p) => Math.min(92, p + 10))}
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Przybliż oś czasu"
              title="Przybliż oś czasu"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCompactHeight((v) => !v)}
            title={compactHeight ? 'Rozwiń wysokość ścieżek' : 'Zagęść ścieżki'}
            aria-label={compactHeight ? 'Rozwiń ścieżki' : 'Zagęść ścieżki'}
            className="grid h-7 w-7 place-items-center rounded-md border border-[#262c3b] bg-[#181c25] text-slate-400 hover:text-white cursor-pointer"
          >
            {compactHeight ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Pokaż pełny timeline' : 'Zwiń timeline, aby powiększyć podgląd'}
            aria-label={collapsed ? 'Pokaż pełny timeline' : 'Zwiń timeline'}
            aria-expanded={!collapsed}
            aria-controls="studio-full-tracks"
            className={`grid h-7 w-7 place-items-center rounded-md border transition cursor-pointer ${
              collapsed
                ? 'border-white/10 bg-white/[.04] text-slate-300 hover:text-white'
                : 'border-[#262c3b] bg-[#181c25] text-slate-300 hover:text-white'
            }`}
          >
            {collapsed ? <ChevronsUp className="h-3.5 w-3.5" /> : <ChevronsDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Notatka odcinka — edytor. Osobny pasek, nie modal: przy montażu
          chce się widzieć sceny równocześnie z notatką. */}
      {episodeNoteOpen && !collapsed && onEpisodeNotesChange && (
        <div className="absolute inset-x-1 top-[38px] z-40 rounded-xl border border-[#ffe600]/35 bg-[#0b0e14]/97 px-3 py-2 shadow-[0_20px_50px_rgba(0,0,0,.55)] backdrop-blur-sm">
          <textarea
            value={episodeNotes ?? ''}
            onChange={(e) => onEpisodeNotesChange(e.target.value)}
            maxLength={4000}
            rows={3}
            placeholder="Np. „nagraj ponownie scenę 4”, „kolega prosił o zmianę nicku”, „dokończyć puentę”…"
            aria-label="Notatka do odcinka"
            className="w-full resize-y rounded-lg border border-[#252b38] bg-[#12151f] px-2.5 py-2 text-[11.5px] leading-relaxed text-white outline-none placeholder:text-slate-600 focus:border-[#ffe600]"
          />
        </div>
      )}

      {/* ── Panel notatek ──────────────────────────────────────────────────
          Wszystkie notatki do scen w jednym miejscu: edycja w polu, „✓”
          usuwa notatkę, „Przejdź” przeskakuje do sceny. Wpisanie notatki
          w scenie bez notatki dodaje ją od razu na listę. */}
      {notesOpen && !collapsed && (
        <div className="absolute inset-x-1 top-[38px] bottom-1 z-40 flex flex-col overflow-hidden rounded-xl border border-violet-500/35 bg-[#0b0e14]/97 shadow-[0_20px_50px_rgba(0,0,0,.55)] backdrop-blur-sm">
          <div className="flex items-center justify-between gap-2 border-b border-[#1f2533] px-3 py-1.5">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-violet-300">
              Notatki do scen
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-500">
                {notesScenes.length === 0 ? 'brak — wpisz niżej, żeby dodać' : `${notesScenes.length} ${notesScenes.length === 1 ? 'notatka' : 'notatki'}`}
              </span>
              {notesScenes.length > 1 && (
                <button
                  type="button"
                  onClick={jumpToNextNote}
                  className="rounded-md border border-violet-400/40 bg-violet-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-violet-200 hover:bg-violet-500/25 cursor-pointer"
                >
                  Następna →
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotesOpen(false)}
                title="Zamknij notatki"
                className="rounded-md p-0.5 text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-1.5">
            {notesScenes.map((sc) => {
              const idx = episode.scenes.findIndex((x) => x.id === sc.id);
              return (
                <div
                  key={sc.id}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-0.5 ${
                    sc.id === selectedSceneId
                      ? 'border-violet-400/60 bg-violet-500/10'
                      : 'border-[#252b38] bg-[#12151f]'
                  }`}
                >
                  <span className="shrink-0 font-mono text-[9.5px] font-bold text-slate-500">
                    {idx + 1}
                  </span>
                  <span
                    className="w-20 shrink-0 truncate text-[10px] text-slate-400"
                    title={sc.text}
                  >
                    {sc.text || '(bez tekstu)'}
                  </span>
                  <input
                    type="text"
                    maxLength={350}
                    value={sc.collabNote ?? ''}
                    onChange={(e) => onUpdateScene?.(sc.id, { collabNote: e.target.value || undefined })}
                    className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-[10.5px] text-white outline-none placeholder:text-slate-600 hover:border-violet-500/30 focus:border-violet-400 focus:bg-[#181c25]"
                  />
                  <button
                    type="button"
                    onClick={() => { onSelectScene(sc.id); setNotesOpen(false); }}
                    title="Przejdź do tej sceny (zamyka listę)"
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-bold text-[#00d8ff] hover:bg-[#00d8ff]/15 cursor-pointer"
                  >
                    Przejdź
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateScene?.(sc.id, { collabNote: undefined })}
                    title="Notatka zrobiona — usuń"
                    className="shrink-0 rounded-md p-0.5 text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

            {/* Dodaj notatkę do sceny, która jej jeszcze nie ma. */}
            <SceneWithoutNote
              scenes={episode.scenes}
              onAdd={(id, note) => onUpdateScene?.(id, { collabNote: note })}
            />
          </div>
        </div>
      )}

      <div className={`studio-template-drawer ${showTemplates ? 'is-open' : ''}`} aria-hidden={!showTemplates} inert={!showTemplates}><div><div className="flex flex-wrap items-center gap-2 border-b border-[#252a34] px-3 py-2 text-xs text-slate-400"><span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500"><Plus className="h-3 w-3" />Nowa scena</span>{([['talk', 'Rozmowa', MessageSquareText], ['dialogue', 'Dwie osoby', Users], ['reaction', 'Reakcja', Zap]] as const).map(([kind, label, Icon]) => <button type="button" key={kind} onClick={() => { onAddSceneTemplate(kind); setShowTemplates(false); }} className="inline-flex items-center gap-1.5 rounded-lg bg-[#202632] px-3 py-1.5 text-slate-200 transition hover:bg-[#30394a] cursor-pointer"><Icon className="h-3.5 w-3.5 text-[#ffe600]" />{label}</button>)}</div></div></div>
      <div className="studio-timeline-views">
      <div className={`studio-timeline-view ${collapsed ? 'is-visible' : ''}`} aria-hidden={!collapsed} inert={!collapsed}>
        <div className="studio-timeline-collapsed-strip flex min-h-0 items-stretch gap-1 overflow-x-auto px-2 py-1.5">
          {episode.scenes.map((scene, index) => {
            const character = charMap.get(scene.speakerId);
            const isSelected = scene.id === selectedSceneId;
            return (
              <button
                key={scene.id}
                type="button"
                onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setTimelineMenu(null); onSceneContextMenu(scene.id, e.clientX, e.clientY); }}
                onClick={() => onSelectScene(scene.id)}
                title={`Scena ${index + 1}: ${scene.text}`}
                className={`min-w-[104px] max-w-[150px] flex-none overflow-hidden rounded-md border px-2 py-1 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-[#ffe600] bg-[#ffe600]/12 text-white'
                    : 'border-[#2a3040] bg-[#151923] text-slate-300 hover:border-[#56617a]'
                }`}
              >
                <span className="flex items-center gap-1 text-[9px] font-bold">
                  <span className="font-mono text-[#ffe600]">#{index + 1}</span>
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: character?.tagColor || '#a855f7' }} />
                  <span className="truncate">{character?.name || 'Plansza'}</span>
                  <span className="ml-auto shrink-0 font-mono text-slate-500">{scene.durationSec.toFixed(1)}s</span>
                </span>
                <span className="mt-0.5 block truncate text-[9px] text-slate-400">{scene.text}</span>
              </button>
            );
          })}
        </div>
      </div>
      {/* Track Headers + Horizontal Scrollable Multi-Track Canvas, kept mounted for both-way transitions */}
      <div id="studio-full-tracks" className={`studio-timeline-view studio-timeline-tracks ${!collapsed ? 'is-visible' : ''}`} aria-hidden={collapsed} inert={collapsed}>
      <div className="flex min-h-0 h-full overflow-hidden">
        {/* Sticky left track label column */}
        {/* Kolumna opisów ścieżek — tylko ikony; nazwy w tooltipach.
            Wcześniej stały tu trzy podpisy („CZAS / Sceny / Głos”), które
            zabierały 74 px szerokości i powtarzały to, co widać po kolorze
            i kształcie pasa. Teraz 48 px i miejsce dla scen. */}
        <div className={`${compactHeight ? 'w-[40px]' : 'w-[48px]'} shrink-0 border-r border-[#222838] bg-[#11151d] flex flex-col text-[9.5px] font-bold uppercase tracking-wider text-slate-400`}>
          <div className="h-[22px] border-b border-[#1d2331] flex items-center justify-center text-slate-500" title="Czas" aria-hidden="true">
            <Clock className="h-3 w-3" />
          </div>
          <div className={`${sceneTrackH} border-b border-[#1d2331] flex items-center justify-center px-1`} title="Sceny" aria-hidden="true">
            <Film className="h-3.5 w-3.5 text-[#ffe600]" />
          </div>
          <div className={`studio-voice-drawer ${showVoice ? 'is-open' : ''}`} aria-hidden={!showVoice} inert={!showVoice}><div><div className={`${voiceTrackH} border-b border-[#1d2331] flex items-center justify-center px-1`} title="Głos" aria-hidden="true">
            <Mic className="h-3 w-3 text-emerald-400" />
          </div></div></div>

        </div>

        {/* Scrollable Tracks */}
        <div
          ref={scrollRef}
          onWheel={handleWheel}
          className="relative flex-1 overflow-x-auto overflow-y-hidden bg-[#0c0f15]"
        >
          <div className="relative" style={{ width: `${layout.totalWidthPx}px` }}>
            {/* ---- TIME RULER (click/drag to scrub!) ---- */}
            <div
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                rulerScrubbingRef.current = true;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                scrubFromPointer(e.clientX, false);
              }}
              onPointerMove={(e) => {
                if (!rulerScrubbingRef.current) return;
                scrubFromPointer(e.clientX, false);
              }}
              onPointerUp={(e) => {
                if (!rulerScrubbingRef.current) return;
                rulerScrubbingRef.current = false;
                scrubFromPointer(e.clientX, true);
              }}
              className="relative h-[22px] border-b border-[#222838] bg-[#121620] cursor-ew-resize"
              title="Kliknij lub przeciągnij, żeby przewinąć odcinek"
            >
              {ticks.map((tk) => (
                <div
                  key={tk.sec}
                  className="absolute top-0 bottom-0 border-l border-[#2c3447] pl-1 text-[9px] font-mono text-slate-400 leading-[22px] pointer-events-none"
                  style={{ left: `${tk.leftPx}px` }}
                >
                  {fmtShortTime(tk.sec)}
                </div>
              ))}
            </div>

            {/* ---- TRACK 1: SCENES ---- */}
            <div className={`relative ${sceneTrackH} border-b border-[#1b202d]`}>
              {layout.blocks.map((b) => {
                if (b.kind === 'intro' || b.kind === 'outro') {
                  const playingHere = activePlaySceneId === b.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => onScrubSec(b.startSec, true)}
                      style={{ left: `${b.leftPx + 1}px`, width: `${Math.max(24, b.widthPx - 2)}px` }}
                      className={`absolute top-1 bottom-1 rounded-lg border flex flex-col items-center justify-center text-[10px] font-extrabold uppercase tracking-wider cursor-pointer transition ${
                        playingHere
                          ? 'border-[#ffe600] bg-[#ffe600]/20 text-[#ffe600]'
                          : 'border-[#2c3345] bg-[#171c27] text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      <span>{b.kind === 'intro' ? 'INTRO' : 'OUTRO'}</span>
                      <span className="font-mono text-[8.5px] opacity-70">{b.durSec.toFixed(1)}s</span>
                    </div>
                  );
                }

                const sc = b.scene!;
                const idx = b.sceneIndex!;
                const isSelected = sc.id === selectedSceneId;
                const isActivePlay = sc.id === activePlaySceneId;
                const isSolid = sc.background.startsWith('solid-');
                const isNarratorIntertitle = sc.speakerId === 'narrator';
                const char = charMap.get(sc.speakerId);
                const emo = emotionMap.get(sc.emotion);
                const stripeColor = isNarratorIntertitle
                  ? '#a855f7'
                  : isSolid
                  ? '#ffe600'
                  : sc.background === 'custom'
                  ? '#ec4899'
                  : '#00d8ff';
                const hasNote = Boolean(sc.collabNote?.trim());
                const isDropHere = dropTargetIdx === idx && dragIdx !== null && dragIdx !== idx;

                return (
                  <div
                    key={sc.id}
                    draggable
                    onDragStart={(e) => {
                      setDragIdx(idx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(idx));
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dropTargetIdx !== idx) setDropTargetIdx(idx);
                    }}
                    onDragLeave={() => {
                      if (dropTargetIdx === idx) setDropTargetIdx(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = dragIdx ?? Number(e.dataTransfer.getData('text/plain'));
                      setDragIdx(null);
                      setDropTargetIdx(null);
                      if (Number.isInteger(from) && from !== idx) {
                        onReorderScene(from, idx);
                      }
                    }}
                    onDragEnd={() => {
                      setDragIdx(null);
                      setDropTargetIdx(null);
                    }}
                    onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setTimelineMenu(null); onSceneContextMenu(sc.id, e.clientX, e.clientY); }}
                    onClick={() => onSelectScene(sc.id)}
                    style={{
                      left: `${b.leftPx + 1.5}px`,
                      width: `${Math.max(40, b.widthPx - 3)}px`,
                    }}
                    className={`group absolute top-1 bottom-1 overflow-hidden rounded-lg border transition cursor-pointer flex flex-col ${
                      isSelected
                        ? 'border-[#ffe600] bg-[#212737] ring-1 ring-[#ffe600]/60 z-10'
                        : isActivePlay
                        ? 'border-[#00d8ff] bg-[#1a2232]'
                        : 'border-[#272e3f] bg-[#161a24] hover:border-[#3e4861] hover:bg-[#1b202d]'
                    } ${dragIdx === idx ? 'opacity-45' : ''}`}
                  >
                    {hasNote && (
                      <span className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-violet-400" aria-hidden />
                    )}
                    {/* Left drop insertion line */}
                    {isDropHere && (
                      <div className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-[#ffe600] z-20" />
                    )}

                    {/* Top color stripe: Yellow = solid narrator card, Cyan = room scene */}
                    <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: stripeColor }} />

                    {/* Header row inside clip */}
                    <div className="flex items-center justify-between gap-1 px-1.5 pt-1 text-[9.5px] leading-none">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-mono font-extrabold text-[#ffe600]">#{idx + 1}</span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0 border border-black/50"
                          style={{ backgroundColor: char?.tagColor || '#a855f7' }}
                        />
                        <span className="truncate font-bold text-slate-200">
                          {isNarratorIntertitle ? 'Plansza' : char?.name || sc.speakerId}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {hasNote && (
                          <span
                            title={`Notatka: ${sc.collabNote}`}
                            className="inline-flex items-center text-violet-300"
                          >
                            <MessageSquareText className="h-2.5 w-2.5" />
                          </span>
                        )}
                        <span className="font-mono text-[8.5px] text-slate-400">
                          {b.durSec.toFixed(1)}s
                        </span>
                      </div>
                    </div>

                    {/* Script text snippet */}
                    <p
                      className={`px-1.5 pt-1 text-[10px] leading-[1.2] text-slate-300 overflow-hidden ${
                        compactHeight ? 'line-clamp-1' : 'line-clamp-2'
                      }`}
                    >
                      {sc.text || <span className="italic text-slate-500">(pusta)</span>}
                    </p>

                    {/* Footer chip (emotion + narrator indicator) */}
                    {!compactHeight && (
                      <div className="mt-auto flex items-center justify-between px-1.5 pb-1 text-[8.5px] text-slate-400">
                        <span className="truncate">
                          {emo?.badge ? `${emo.badge} ` : ''}
                          {isSolid ? 'narracja' : sc.background.replace('room-', '')}
                        </span>
                      </div>
                    )}

                    {/* Subtle hover actions (duplicate / delete) */}
                    <div className="hidden group-hover:flex items-center gap-0.5 absolute right-1 bottom-1 rounded bg-[#0d1017]/90 border border-[#2d3548] p-0.5 shadow">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateScene(sc);
                        }}
                        title="Duplikuj scenę"
                        className="p-0.5 text-slate-300 hover:text-[#ffe600] cursor-pointer"
                      >
                        <Copy className="h-2.5 w-2.5" />
                      </button>
                      {episode.scenes.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteScene(sc);
                          }}
                          title="Usuń scenę (możesz cofnąć Ctrl+Z)"
                          className="p-0.5 text-slate-300 hover:text-[#ff4d35] cursor-pointer"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ---- TRACK 2: VOICE / MIC ---- */}
            <div className={`studio-voice-drawer ${showVoice ? 'is-open' : ''}`} aria-hidden={!showVoice} inert={!showVoice}><div><div className={`relative ${voiceTrackH} border-b border-[#1b202d] bg-[#0d1118]`}>
              {layout.blocks.map((b) => {
                if (b.kind !== 'scene' || !b.scene) return null;
                const sc = b.scene;
                const speakRatio = b.durSec > 0 ? Math.min(1, Math.max(0.2, b.speakSec / b.durSec)) : 1;
                const w = Math.max(20, Math.round((b.widthPx - 3) * speakRatio));
                const recorded = Boolean(sc.audioId);
                const bars = sc.audioWaveform;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setTimelineMenu(null); onVoiceContextMenu(sc.id, e.clientX, e.clientY); }}
                    onClick={() => onSelectSceneAudio(sc.id)}
                    title={
                      recorded
                        ? `Nagrany głos (${(sc.audioDurationSec ?? b.speakSec).toFixed(1)}s) — kliknij aby edytować`
                        : 'Brak nagrania — kliknij aby nagrać'
                    }
                    style={{ left: `${b.leftPx + 1.5}px`, width: `${w}px` }}
                    className={`absolute top-[3px] bottom-[3px] rounded px-1 flex items-center gap-0.5 overflow-hidden border transition cursor-pointer ${
                      recorded
                        ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                        : 'border-dashed border-[#2b3346] bg-[#141925] text-slate-500 hover:border-[#ffe600]/50 hover:text-slate-300'
                    }`}
                  >
                    {recorded ? (
                      bars && bars.length > 0 ? (
                        <div className="flex h-full w-full items-center gap-[1px]">
                          {bars.slice(0, Math.max(8, Math.floor(w / 3.5))).map((amp, bi) => (
                            <span
                              key={bi}
                              className="flex-1 rounded-full bg-emerald-400/85"
                              style={{ height: `${Math.max(18, Math.min(92, Math.round(amp * 100)))}%` }}
                            />
                          ))}
                        </div>
                      ) : (
                        <span className="truncate text-[8.5px] font-extrabold">MIC ✓</span>
                      )
                    ) : (
                      <span className="truncate text-[8px] font-semibold">
                        {episode.demoVoiceMode === 'silent' ? 'cisza' : 'demo'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div></div></div>

            {/* ---- TRACK 3: NOTATKI DO SCEN ----
                 Notatka leży na osi czasu jak głos: niski wiersz z chipami przy
                 scenach, do których należy. Wcześniej jedynym miejscem był panel
                 zajmujący pół ekranu — twórca słusznie tego nie chciał. */}
            {notesTrackVisible && (
              <div className={`relative ${notesTrackH} border-b border-[#1b202d] bg-[#120f1a]`}>
                {layout.blocks.map((b) => {
                  if (b.kind !== 'scene' || !b.scene) return null;
                  const sc = b.scene;
                  const note = sc.collabNote?.trim();
                  if (!note) return null;
                  const idx = episode.scenes.findIndex((x) => x.id === sc.id);
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => onSelectScene(sc.id)}
                      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setTimelineMenu(null); onSceneContextMenu(sc.id, e.clientX, e.clientY); }}
                      title={`Notatka do sceny ${idx + 1}: ${note}`}
                      style={{ left: `${b.leftPx + 1.5}px`, width: `${Math.max(38, b.widthPx - 3)}px` }}
                      className="absolute top-[2px] bottom-[2px] z-10 flex items-start gap-1 overflow-hidden rounded border border-violet-400/60 bg-violet-500/25 px-1 py-[2px] text-left text-violet-50 transition hover:bg-violet-500/40 cursor-pointer"
                    >
                      <StickyNote className="mt-[1px] h-2.5 w-2.5 shrink-0 text-violet-300" />
                      <span className={`text-[9px] font-semibold leading-[1.1] ${compactHeight ? 'truncate' : 'line-clamp-2'}`}>{note}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* ---- LIVE PLAYHEAD NEEDLE (positioned directly via DOM ref — zero React re-renders!) ---- */}
            <div
              ref={playheadRef}
              style={{ left: '0px' }}
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-[#ffe600] shadow-[0_0_8px_rgba(255,230,0,0.75)]"
            >
              <div className="absolute -left-[5px] top-0 h-0 w-0 border-l-[6px] border-r-[6px] border-t-[9px] border-l-transparent border-r-transparent border-t-[#ffe600]" />
            </div>
          </div>
        </div>
      </div>
      </div>
      </div>
      {timelineMenu && <StudioContextMenu x={timelineMenu.x} y={timelineMenu.y} title="Oś czasu" onClose={() => setTimelineMenu(null)} items={[
        ...(timelineMenu.sec !== undefined ? [{ label: `Przejdź do ${fmtShortTime(timelineMenu.sec)}`, icon: <Film />, action: () => onScrubSec(timelineMenu.sec!, true) }] : []),
        { label: 'Dodaj scenę', icon: <Plus />, action: onAddScene },
        { label: 'Dodaj planszę', icon: <Film />, action: onAddNarratorCard },
        { label: collapsed ? 'Pokaż ścieżki' : 'Zwiń ścieżki', icon: <ChevronDown />, action: () => setCollapsed((v) => !v) },
        { label: showVoice ? 'Ukryj ścieżkę głosu' : 'Pokaż ścieżkę głosu', icon: <Mic />, action: () => setShowVoice((v) => !v) },
        { label: 'Przybliż oś', icon: <ZoomIn />, disabled: pxPerSec >= 92, action: () => setPxPerSec((p) => Math.min(92, p + 8)) },
        { label: 'Oddal oś', icon: <ZoomOut />, disabled: pxPerSec <= 26, action: () => setPxPerSec((p) => Math.max(26, p - 8)) },
        { label: autoFollow ? 'Wyłącz śledzenie' : 'Włącz śledzenie', icon: <Film />, action: () => setAutoFollow((v) => !v) },
        { label: 'Cofnij', icon: <Undo2 />, disabled: !canUndo, action: onUndo, hint: 'Ctrl+Z' },
        { label: 'Ponów', icon: <Redo2 />, disabled: !canRedo, action: onRedo },
      ]} />}
    </section>
  );
};
