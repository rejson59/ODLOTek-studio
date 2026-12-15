import React, { useEffect, useRef } from 'react';
import { Film, Image, Layers, Mic, Pencil, MoreHorizontal, Plus, SlidersHorizontal, Sparkles, Users, type LucideIcon } from 'lucide-react';
import type { CharacterConfig, Episode, Scene } from '../types/studio';
import { SceneThumbnail } from './SceneThumbnail';

type Tab = 'text' | 'voice' | 'scene' | 'background';

export function MobileStoryboard({ episode, characters, selectedId, expanded, templatesOpen, onToggle, onSelect, onOptions, onAdd, onTemplates, onTemplate, onNarrator }: {
  episode: Episode; characters: CharacterConfig[]; selectedId: string; expanded: boolean; templatesOpen: boolean;
  onToggle: () => void; onSelect: (id: string) => void; onOptions: (scene: Scene, x: number, y: number) => void;
  onAdd: () => void; onTemplates: () => void; onTemplate: (type: 'talk' | 'reaction' | 'dialogue') => void; onNarrator: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = ref.current;
    const selected = Array.from(strip?.children ?? []).find(el => (el as HTMLElement).dataset.sceneId === selectedId) as HTMLElement | undefined;
    if (!strip || !selected) return;
    if (selected.offsetLeft < strip.scrollLeft || selected.offsetLeft + selected.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: Math.max(0, selected.offsetLeft - strip.clientWidth / 2 + selected.offsetWidth / 2), behavior: 'smooth' });
    }
  }, [selectedId, episode.id, episode.scenes.length, expanded]);
  const index = episode.scenes.findIndex(s => s.id === selectedId);
  return <div className="mobile-storyboard order-2 lg:hidden">
    <div className="mobile-storyboard-header">
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-h-10 items-center gap-2 text-left text-xs font-bold text-white"><Film className="h-4 w-4 text-[#ffe600]" /> Sceny <span className="text-slate-400">{Math.max(index + 1, 0)} / {episode.scenes.length}</span><span className="text-slate-500">{expanded ? '⌄' : '›'}</span></button>
      <div className="flex items-center"><button type="button" onClick={onTemplates} aria-label="Szablony scen" aria-expanded={templatesOpen} className="grid h-10 w-10 place-items-center text-slate-300"><Sparkles className="h-4 w-4" /></button><button type="button" onClick={onAdd} aria-label="Dodaj scenę" className="grid h-10 w-10 place-items-center text-[#ffe600]"><Plus className="h-5 w-5" /></button></div>
    </div>
    {templatesOpen && <div className="flex gap-2 overflow-x-auto px-3 pb-2">{([['talk', 'Rozmowa'], ['dialogue', 'Dwie osoby'], ['reaction', 'Reakcja']] as const).map(([type, label]) => <button key={type} type="button" onClick={() => onTemplate(type)} className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white">{label}</button>)}<button type="button" onClick={onNarrator} className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white">Plansza</button></div>}
    {expanded && <div ref={ref} className="mobile-scene-strip flex gap-2 overflow-x-auto px-3 pb-2" aria-label="Sceny odcinka">{episode.scenes.map((scene, idx) => <div key={scene.id} data-scene-id={scene.id} className={`relative w-[104px] shrink-0 overflow-hidden rounded-lg border ${scene.id === selectedId ? 'border-[#ffe600] bg-[#222838]' : 'border-white/10 bg-[#171c26]'}`}>
      <button type="button" onClick={() => onSelect(scene.id)} aria-label={`Wybierz scenę ${idx + 1}`} aria-pressed={scene.id === selectedId} className="block w-full text-left"><SceneThumbnail scene={scene} characters={characters} aspect={episode.aspectRatio} /><span className="flex items-center gap-1 px-1.5 py-1 text-[10px] font-bold text-slate-300"><span className="text-[#ffe600]">{idx + 1}</span><span className="min-w-0 flex-1 truncate">{characters.find(c => c.id === scene.speakerId)?.name ?? 'Plansza'}</span>{scene.audioId && <Mic className="h-3 w-3 text-emerald-400" />}</span></button>
      <button type="button" aria-label={`Opcje sceny ${idx + 1}`} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); onOptions(scene, r.left, r.bottom); }} className="absolute right-0 top-0 grid h-10 w-10 place-items-center rounded-bl-lg bg-black/70 text-white"><MoreHorizontal className="h-5 w-5" /></button>
    </div>)}</div>}
  </div>;
}

export function MobileEditorDock({ activeTab, panelOpen, moreOpen, storyboardOpen, onTab, onScenes, onMore }: {
  activeTab: string; panelOpen: boolean; moreOpen: boolean; storyboardOpen: boolean;
  onTab: (tab: Tab) => void; onScenes: () => void; onMore: () => void;
}) {
  // Bez podpisów: ikony mówią same, a nazwa zostaje w aria-label dla czytników
  // ekranu i w tooltipie. Podpisy pod każdą ikoną to był duplikat informacji,
  // który zabierał 18px pionu na każdej scenie.
  const entries: Array<{ label: string; icon: LucideIcon; active: boolean; action: () => void }> = [
    { label: 'Sceny', icon: Layers, active: storyboardOpen && !panelOpen && !moreOpen, action: onScenes },
    { label: 'Tekst', icon: Pencil, active: panelOpen && activeTab === 'text', action: () => onTab('text') },
    { label: 'Głos', icon: Mic, active: panelOpen && activeTab === 'voice', action: () => onTab('voice') },
    { label: 'Postacie', icon: Users, active: panelOpen && activeTab === 'scene', action: () => onTab('scene') },
    { label: 'Tło', icon: Image, active: panelOpen && activeTab === 'background', action: () => onTab('background') },
    { label: 'Więcej narzędzi', icon: SlidersHorizontal, active: moreOpen || (panelOpen && !['text', 'voice', 'scene', 'background'].includes(activeTab)), action: onMore },
  ];
  return <nav aria-label="Narzędzia sceny" className="mobile-editor-dock order-4 lg:hidden">{entries.map(({ label, icon: Icon, active, action }) => <button type="button" key={label} aria-pressed={active} aria-label={label} title={label} onClick={action} className={`grid place-items-center rounded-xl transition-colors ${active ? 'bg-[#ffe600]/10 text-[#ffe600]' : 'text-slate-300 active:bg-white/10'}`}><Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 1.9} /></button>)}{moreOpen && <span className="sr-only">Otwarto więcej narzędzi</span>}</nav>;
}
