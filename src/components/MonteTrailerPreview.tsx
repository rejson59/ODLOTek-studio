import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { CharacterConfig, Episode } from '../types/studio';
import { getAudioContext } from '../lib/audioEngine';
import { createMonteTrailerPreview } from '../lib/videoExporter';

type Preview = Awaited<ReturnType<typeof createMonteTrailerPreview>>;
const clock = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

export function MonteTrailerPreview({episode, characters, active = true}: {episode: Episode; characters: CharacterConfig[]; active?: boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<Preview | null>(null);
  const source = useRef<AudioBufferSourceNode | null>(null);
  const raf = useRef(0);
  const position = useRef(0);
  const epoch = useRef(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [missing, setMissing] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const stop = () => {
    epoch.current++;
    cancelAnimationFrame(raf.current);
    if (source.current) { source.current.onended = null; source.current.stop(); source.current.disconnect(); source.current = null; }
  };
  const draw = (seconds: number) => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) preview.current?.render(ctx, seconds);
  };
  const pause = () => { stop(); setPlaying(false); setTime(position.current); };

  useEffect(() => {
    const controller = new AbortController();
    stop(); position.current = 0; preview.current = null;
    setReady(false); setPlaying(false); setTime(0); setError('');
    void createMonteTrailerPreview(episode, characters, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      preview.current = result; setDuration(result.duration); setMissing(result.missingRecordings);
      setReady(true); draw(0);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Nie udało się przygotować podglądu.'); });
    return () => { controller.abort(); stop(); preview.current = null; };
  }, [episode, characters, attempt]);

  useEffect(() => { if (!active) pause(); }, [active]);
  useEffect(() => {
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  const play = async () => {
    const data = preview.current;
    if (!data || !active) return;
    stop(); const token = epoch.current;
    try {
      const ctx = getAudioContext();
      await ctx.resume();
      if (epoch.current !== token) return;
      const offset = position.current >= data.duration - .05 ? 0 : position.current;
      const node = ctx.createBufferSource(); node.buffer = data.audio; node.connect(ctx.destination);
      source.current = node;
      const started = ctx.currentTime - offset;
      node.onended = () => { if (epoch.current !== token) return; stop(); position.current = data.duration; setTime(data.duration); setPlaying(false); draw(data.duration); };
      node.start(0, offset); setPlaying(true); setError('');
      let lastUi = -1;
      const tick = () => {
        if (epoch.current !== token) return;
        const t = Math.min(data.duration, Math.max(0, ctx.currentTime - started));
        position.current = t;
        try { draw(t); } catch (reason) { pause(); setError(reason instanceof Error ? reason.message : 'Błąd podglądu.'); return; }
        if (Math.floor(t * 10) !== lastUi) { lastUi = Math.floor(t * 10); setTime(t); }
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (reason) { pause(); setError(reason instanceof Error ? reason.message : 'Nie można uruchomić dźwięku.'); }
  };
  const seek = (seconds: number) => { pause(); position.current = seconds; setTime(seconds); draw(seconds); };

  return <section className="my-4 rounded-xl border border-[#30394e] bg-black/30 p-3" aria-label="Podgląd zwiastuna">
    <div className="relative mx-auto aspect-[9/16] max-h-[48vh] w-auto max-w-full overflow-hidden rounded-lg bg-black" style={{height:'48vh'}}>
      <canvas ref={canvas} width={540} height={960} aria-label="Obraz zwiastuna 9:16" className="h-full w-full object-contain" />
      {!ready && !error && <div className="absolute inset-0 grid place-items-center p-5 text-center text-xs text-slate-300" role="status">Przygotowywanie obrazu i nagrań…</div>}
    </div>
    <div className="mt-3 flex items-center gap-3">
      <button type="button" disabled={!ready || !active} onClick={() => playing ? pause() : void play()} aria-label={playing ? 'Pauza zwiastuna' : 'Odtwórz zwiastun'} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-yellow-300 text-slate-950 disabled:opacity-40">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
      <button type="button" disabled={!ready} onClick={() => seek(0)} aria-label="Zwiastun od początku" className="p-2 text-slate-400 disabled:opacity-40"><RotateCcw className="h-4 w-4" /></button>
      <input type="range" min={0} max={duration || 1} step={.05} value={time} disabled={!ready} onChange={event => seek(Number(event.target.value))} aria-label="Przewiń zwiastun" className="min-w-0 flex-1 accent-yellow-300" />
      <span className="shrink-0 font-mono text-[10px] text-slate-400">{clock(time)} / {clock(duration)}</span>
    </div>
    <p className="mt-2 text-[10px] text-slate-500">Podgląd na żywo • obraz 9:16 i oryginalne nagrania • bez renderowania MP4. Przewijanie zatrzymuje odtwarzanie.</p>
    {missing.length > 0 && ready && <p role="status" className="mt-2 text-xs text-amber-200">Brak nagrań w scenach: {missing.join(', ')}. Te kwestie w podglądzie są bez głosu — eksport wymaga wszystkich nagrań.</p>}
    {error && <div role="alert" className="mt-2 text-xs text-red-300">{error} <button type="button" onClick={() => setAttempt(n => n + 1)} className="underline">Ponów przygotowanie</button></div>}
  </section>;
}
