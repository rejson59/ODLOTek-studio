import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { MONTE_THUMBNAILS } from '../data/monteThumbnailGallery';

export function MonteThumbnailGallery() {
  const [selectedId, setSelectedId] = useState<string>(MONTE_THUMBNAILS[0].id);
  const selected = MONTE_THUMBNAILS.find(item => item.id === selectedId) ?? MONTE_THUMBNAILS[0];
  return (
    <section aria-labelledby="monte-thumbnails-title" className="space-y-3 rounded-2xl border border-yellow-300/30 bg-[#14171e] p-3 lg:p-5">
      <h2 id="monte-thumbnails-title" className="text-lg font-extrabold text-yellow-300">Monte Casino — 3 gotowe miniaturki</h2>
      <p className="text-sm text-slate-300">Do tytułu „JAK POWSTAŁO MONTE CASINO?”. Kliknij wariant, aby go powiększyć. JPG 1280×720, gotowe do YouTube.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {MONTE_THUMBNAILS.map(item => (
          <div key={item.id} className={`overflow-hidden rounded-xl border ${selected.id === item.id ? 'border-yellow-300' : 'border-slate-700'}`}>
            <button type="button" aria-pressed={selected.id === item.id} onClick={() => setSelectedId(item.id)} className="block w-full cursor-pointer text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
              <img src={item.src} alt={item.title} width={1280} height={720} className="aspect-video w-full object-contain" />
              <span className="block px-3 pt-2 text-sm font-bold text-white">{item.title}</span>
              <span className="block min-h-16 px-3 py-2 text-xs text-slate-400">{item.description}</span>
            </button>
            <a href={item.src} download={`${item.id}.jpg`} className="m-3 inline-flex items-center gap-2 rounded-lg bg-yellow-300 px-3 py-2 text-xs font-bold text-slate-950"><Download size={14} />Pobierz JPG</a>
          </div>
        ))}
      </div>
      <figure className="mx-auto max-w-4xl">
        <img src={selected.src} alt={`Powiększenie: ${selected.title}`} width={1280} height={720} className="aspect-video w-full rounded-xl" />
        <figcaption className="mt-2 text-xs text-slate-400">Podgląd: {selected.title}. Gotowe obrazy są niezależne od edytora poniżej — wybór podglądu nie nadpisuje jego ustawień ani miniatury na YouTube.</figcaption>
      </figure>
    </section>
  );
}
