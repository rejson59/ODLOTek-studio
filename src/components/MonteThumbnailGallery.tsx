import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { MONTE_THUMBNAILS } from '../data/monteThumbnailGallery';

/** One cover per publishing use, one preview, one download. No archive or competing editor. */
export function MonteThumbnailGallery() {
  const [selectedId, setSelectedId] = useState<string>(MONTE_THUMBNAILS[0].id);
  const selected = MONTE_THUMBNAILS.find(item => item.id === selectedId) ?? MONTE_THUMBNAILS[0];
  return <section aria-labelledby="monte-thumbnails-title" className="space-y-4">
    <header>
      <h2 id="monte-thumbnails-title" className="text-lg font-bold text-white">Miniatury Monte Casino</h2>
      <p className="mt-1 text-xs text-slate-500">Trzy okładki, po jednej do każdego zastosowania.</p>
    </header>
    <div className="grid grid-cols-3 gap-2" aria-label="Wybierz okładkę">
      {MONTE_THUMBNAILS.map(item => <button key={item.id} type="button" aria-pressed={selected.id === item.id} onClick={() => setSelectedId(item.id)} className={`min-w-0 rounded-xl border px-3 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${selected.id === item.id ? 'border-slate-500 bg-[#232a36] text-white' : 'border-[#282e3a] bg-[#14171e] text-slate-400 hover:border-slate-500 hover:text-white'}`}>
        <span className="block text-xs font-semibold sm:text-sm">{item.title}</span>
        <span className="mt-1 block font-mono text-[10px] text-slate-500">{item.format}</span>
      </button>)}
    </div>
    <figure className="overflow-hidden rounded-xl border border-[#282e3a] bg-[#0a0d12]">
      <div className="flex min-h-48 items-center justify-center p-2 sm:p-4">
        <img src={selected.src} alt={selected.description} width={selected.width} height={selected.height} className="max-h-[55vh] w-auto max-w-full rounded-md object-contain" />
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-[#282e3a] bg-[#14171e] p-3 sm:px-4">
        <div><p className="text-sm font-semibold text-slate-200">{selected.title}</p><p className="mt-1 text-[11px] text-slate-500">{selected.src.endsWith('.png') ? 'PNG' : 'JPG'} · {selected.width} × {selected.height}</p></div>
        <a href={selected.src} download={selected.src.split('/').pop()} className="inline-flex items-center gap-2 rounded-lg bg-yellow-300 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-yellow-200"><Download size={14} />Pobierz okładkę</a>
      </figcaption>
    </figure>
    <p className="text-[11px] text-slate-500">Wybór nie nadpisuje ustawień edytora ani miniatury na YouTube.</p>
  </section>;
}
