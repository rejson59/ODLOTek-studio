import { useState, type ReactNode } from 'react';
import { ChevronRight, Film, Link2, Scissors } from 'lucide-react';
import type { Episode } from '../types/studio';
import { MONTE_EPISODE_ID, MONTE_TRAILER_END } from '../lib/monteTrailer';

/** A project owns its derived cuts. Source scenes/audio are never copied for the Monte recipe. */
export function EpisodeProjectBranch({ episode, children, cuts, activeId, onSelect, onTrailer, onCreateCut }: {
  episode: Episode; children: ReactNode; cuts: Episode[]; activeId: string;
  onSelect: (id: string) => void; onTrailer: (episode: Episode) => void; onCreateCut: (episode: Episode) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const monte = episode.id === MONTE_EPISODE_ID && episode.scenes.some(s => s.id === MONTE_TRAILER_END);
  return <div className="py-1" data-project-id={episode.id}>
    <div className="flex items-center gap-0.5">
      <button type="button" onClick={() => setExpanded(v => !v)} aria-expanded={expanded} aria-label={`${expanded ? 'Zwiń' : 'Rozwiń'} projekt: ${episode.title}`} className="grid h-9 w-6 shrink-0 place-items-center rounded text-slate-400 hover:bg-white/10 hover:text-white">
        <ChevronRight className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} />
      </button><div className="min-w-0 flex-1">{children}</div>
    </div>
    {expanded && <div className="ml-3 border-l border-[#343c4d] pl-4 pt-1 space-y-1" aria-label={`Materiały: ${episode.title}`}>
      <button type="button" onClick={() => onSelect(episode.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[11px] text-slate-400 hover:bg-white/5 hover:text-white"><Film className="h-3.5 w-3.5" /> Film główny <span className="ml-auto font-mono text-[10px]">{episode.aspectRatio}</span></button>
      {monte && <button type="button" onClick={() => onTrailer(episode)} className="flex w-full items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/5 px-2 py-2.5 text-left text-xs text-cyan-200 hover:bg-cyan-300/15"><Scissors className="h-3.5 w-3.5 shrink-0" /><span className="flex-1">Zwiastun<span className="mt-0.5 block text-[10px] text-slate-500">Połączony z filmem głównym</span></span><span className="font-mono text-[10px]">9:16</span></button>}
      {cuts.map(cut => <button key={cut.id} type="button" aria-current={activeId === cut.id ? 'true' : undefined} onClick={() => onSelect(cut.id)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-white/10 ${activeId === cut.id ? 'bg-yellow-300/10 text-yellow-200' : 'text-slate-300'}`}><Link2 className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 flex-1 truncate">{cut.title}</span><span className="text-[10px]">{cut.aspectRatio}</span></button>)}
      <button type="button" onClick={() => onCreateCut(episode)} className="w-full rounded-lg px-2 py-2 text-left text-[11px] text-slate-500 hover:bg-white/5 hover:text-cyan-200">+ Dodaj short / wycinek</button>
    </div>}
  </div>;
}
