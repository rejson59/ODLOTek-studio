import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Film,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { blobToDataUrl, dataUrlToBlob, loadAudioBlob, saveAudioBlob } from '../lib/audioStore';
import { parseScriptToScenes, SCRIPT_TEMPLATES } from '../lib/scriptParser';
import type { AspectRatio, CharacterConfig, Episode } from '../types/studio';

interface EpisodesTabProps {
  episodes: Episode[];
  activeEpisodeId: string;
  characters: CharacterConfig[];
  onSelectEpisode: (id: string) => void;
  onChangeEpisodes: (next: Episode[]) => void;
  onChangeCharacters: (next: CharacterConfig[]) => void;
  onOpenStudio: () => void;
}

export const EpisodesTab: React.FC<EpisodesTabProps> = ({
  episodes,
  activeEpisodeId,
  characters,
  onSelectEpisode,
  onChangeEpisodes,
  onChangeCharacters,
  onOpenStudio,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [newAspect, setNewAspect] = useState<AspectRatio>('9:16');
  const [rawScript, setRawScript] = useState(SCRIPT_TEMPLATES[0].script);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const createFromScript = () => {
    const scenes = parseScriptToScenes(rawScript, characters, newAspect === '9:16' ? 'solid-cyan' : 'solid-blue');
    if (scenes.length === 0) {
      flash('Wpisz chociaż jedną linijkę scenariusza!');
      return;
    }
    const id = `ep-${Date.now()}`;
    const ep: Episode = {
      id,
      title: newTitle.trim() || `Nowy odcinek (${newAspect})`,
      description: 'Wygenerowano z tekstu scenariusza',
      aspectRatio: newAspect,
      subtitleStyle: newAspect === '9:16' ? 'shorts-pop' : 'classic',
      bgmId: 'elevator',
      bgmVolume: 0.13,
      bgmDucking: true,
      boilEnabled: true,
      includeIntro: true,
      includeOutro: true,
      outroText: 'SUBSKRYBUJ ODLOTek!',
      demoVoiceMode: 'babble',
      updatedAt: Date.now(),
      scenes,
    };
    onChangeEpisodes([ep, ...episodes]);
    onSelectEpisode(id);
    setNewTitle('');
    onOpenStudio();
  };

  const deleteEpisode = (id: string) => {
    if (episodes.length <= 1) return;
    const next = episodes.filter((e) => e.id !== id);
    onChangeEpisodes(next);
    if (activeEpisodeId === id) onSelectEpisode(next[0].id);
  };

  /** Export full studio backup including microphone recordings */
  const handleExportBackup = async () => {
    const audioMap: Record<string, string> = {};
    for (const ep of episodes) {
      for (const sc of ep.scenes) {
        if (sc.audioId && !audioMap[sc.audioId]) {
          const blob = await loadAudioBlob(sc.audioId);
          if (blob) audioMap[sc.audioId] = await blobToDataUrl(blob);
        }
      }
    }
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      characters,
      episodes,
      audioMap,
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ODLOTek-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Zapisano pełną kopię zapasową (z postaciami i nagraniami audio)!');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data.audioMap && typeof data.audioMap === 'object') {
        for (const [id, dataUrl] of Object.entries(data.audioMap)) {
          if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
            const b = await dataUrlToBlob(dataUrl);
            await saveAudioBlob(id, b);
          }
        }
      }
      if (Array.isArray(data.characters) && data.characters.length > 0) {
        onChangeCharacters(data.characters);
      }
      if (Array.isArray(data.episodes) && data.episodes.length > 0) {
        onChangeEpisodes(data.episodes);
        onSelectEpisode(data.episodes[0].id);
      }
      flash('Wczytano kopię zapasową studia!');
    } catch {
      flash('Błąd: nieprawidłowy plik kopii zapasowej JSON.');
    }
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 lg:space-y-6 p-3 lg:p-6">
      {statusMsg && (
        <div className="rounded-xl border border-[#ffe600]/40 bg-[#ffe600]/15 px-4 py-2.5 text-xs font-semibold text-[#ffe600]">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Saved episodes */}
        <div className="space-y-3.5 lg:space-y-4 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-bold text-white">Twoje odcinki ({episodes.length})</h2>
            <div className="flex gap-1.5">
              <button
                onClick={handleExportBackup}
                className="flex items-center gap-1 rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#ffe600] active:scale-95 cursor-pointer"
                title="Pobierz kopię wszystkich projektów i nagrań"
              >
                <Download className="h-3.5 w-3.5" /> Backup
              </button>
              <button
                onClick={() => importRef.current?.click()}
                className="flex items-center gap-1 rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#00d8ff] active:scale-95 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" /> Wczytaj
              </button>
              <input ref={importRef} type="file" accept="application/json" onChange={handleImportBackup} className="hidden" />
            </div>
          </div>

          <div className="space-y-2.5">
            {episodes.map((ep) => {
              const active = ep.id === activeEpisodeId;
              const recorded = ep.scenes.filter((s) => Boolean(s.audioId)).length;
              const est = ep.scenes.reduce((a, s) => a + (s.audioDurationSec || s.durationSec) + s.pauseAfterSec, 0);
              return (
                <div
                  key={ep.id}
                  className={`rounded-2xl border p-4 transition ${
                    active ? 'border-[#ffe600] bg-[#1e2330]' : 'border-[#2a3040] bg-[#14171e] hover:border-[#3b445c]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            ep.aspectRatio === '9:16'
                              ? 'bg-[#00d8ff]/20 text-[#00d8ff]'
                              : 'bg-[#ffe600]/20 text-[#ffe600]'
                          }`}
                        >
                          {ep.aspectRatio === '9:16' ? 'SHORT 9:16' : 'YT 16:9'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {ep.scenes.length} scen • ~{est.toFixed(0)}s
                        </span>
                      </div>
                      <h3 className="mt-1.5 truncate text-sm font-bold text-white">{ep.title}</h3>
                      {ep.description && (
                        <p className="mt-0.5 text-xs text-slate-400 line-clamp-2">{ep.description}</p>
                      )}
                    </div>
                    {episodes.length > 1 && (
                      <button
                        onClick={() => deleteEpisode(ep.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                        title="Usuń odcinek"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-300">
                      <Mic className={`h-3.5 w-3.5 ${recorded === ep.scenes.length ? 'text-emerald-400' : 'text-amber-400'}`} />
                      Nagrano: <strong>{recorded}/{ep.scenes.length}</strong>
                    </span>
                    <button
                      onClick={() => {
                        onSelectEpisode(ep.id);
                        onOpenStudio();
                      }}
                      className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                        active
                          ? 'bg-[#ffe600] text-[#0e1014]'
                          : 'bg-[#252b3b] text-white hover:bg-[#ffe600] hover:text-[#0e1014]'
                      }`}
                    >
                      <Film className="h-3.5 w-3.5" />
                      Otwórz w Studio
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Launch checklist */}
          <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#00d8ff]">
              Checklista startu kanału ODLOTek
            </h3>
            {[
              'Ustaw wygląd swojego ODLOTka w zakładce „Postacie” i pobierz Avatar PNG',
              'Pobierz Baner 2560×1440 (z Twoim logo ODLOTek) z zakładki „Branding”',
              'Mów ok. 15–20 cm od nowego mikrofonu, lekko z boku (zero dmuchania w P/B)',
              'Dograj kwestie pilota — włączone są automatycznie: bramka szumów, kompresor i normalizacja',
              'Dla Szefa / Seby / Pani nie musisz zmieniać głosu na siłę — kliknij gotowy preset w zmieniaczu!',
              'Na start wrzuć 1 Shorta (9:16) co 2–3 dni + 1 dłuższy odcinek (16:9) w weekend',
            ].map((item, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Script-to-Episode fast importer */}
        <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-3.5 lg:p-5 space-y-3.5 lg:space-y-4 lg:col-span-7">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <FileText className="h-5 w-5 text-[#ffe600]" />
              Szybki generator odcinka z tekstu pasty
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Wklej scenariusz po jednej linijce. Studio samo rozpozna postacie, emocje w nawiasach <code className="rounded bg-[#101319] px-1 text-[#ffe600]">[szok]</code>, krzyki WIELKIMI LITERAMI (automatycznie dodaje trzęsienie kamery!) oraz dźwięki <code className="rounded bg-[#101319] px-1 text-[#00d8ff]">(sfx:boom)</code>.
            </p>
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
            <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-[#ffe600]" /> Szablony:
            </span>
            {SCRIPT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.title}
                onClick={() => {
                  setNewTitle(tpl.title.replace(/^(Short|Pasta):\s*/, ''));
                  setNewAspect(tpl.format);
                  setRawScript(tpl.script);
                }}
                className="shrink-0 rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#ffe600] hover:text-[#ffe600] active:scale-95 cursor-pointer"
              >
                {tpl.title}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tytuł nowego odcinka..."
              className="sm:col-span-2 rounded-xl border border-[#2d3446] bg-[#101319] px-3.5 py-2 text-xs font-semibold text-white focus:border-[#ffe600] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#2d3446] bg-[#101319] p-1">
              {(['9:16', '16:9'] as const).map((ar) => (
                <button
                  key={ar}
                  onClick={() => setNewAspect(ar)}
                  className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                    newAspect === ar ? 'bg-[#ffe600] text-[#0e1014]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {ar === '9:16' ? '9:16 Short' : '16:9 YT'}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={10}
            value={rawScript}
            onChange={(e) => setRawScript(e.target.value)}
            className="w-full rounded-xl border border-[#2d3446] bg-[#0f1218] p-3 lg:p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:border-[#ffe600] focus:outline-none"
            placeholder="ODLOTEK [chill]: Wchodzę do sklepu...&#10;SZEF [wkurzony]: ZAMYKAMY! (sfx:boom)"
          />

          <div className="rounded-xl bg-[#101319] p-3 text-[11px] text-slate-400 space-y-1">
            <div>
              <strong className="text-slate-200">Postacie:</strong>{' '}
              <code>ODLOTEK</code>, <code>ZIOMEK</code>, <code>MAJA</code>, <code>ZUZIA</code>, <code>SZEF</code>, <code>BABA</code>, <code>SEBA</code>, <code>POLICJANT</code>, <code>NARRATOR</code>
            </div>
            <div>
              <strong className="text-slate-200">Emocje:</strong>{' '}
              <code>[chill]</code>, <code>[deadpan]</code>, <code>[ironiczny]</code>, <code>[powazny]</code>, <code>[podejrzliwy]</code>, <code>[szok]</code>, <code>[wkurzony]</code>, <code>[beka]</code>, <code>[smutny]</code>, <code>[panika]</code>, <code>[niezrecznie]</code>, <code>[chad]</code>, <code>[zielony]</code>, <code>[sztuczny]</code>, <code>[troll]</code>
            </div>
            <div>
              <strong className="text-slate-200">SFX:</strong>{' '}
              <code>(sfx:boom)</code>, <code>(sfx:drama)</code>, <code>(sfx:beep)</code>, <code>(sfx:scratch)</code>, <code>(sfx:trombone)</code>, <code>(sfx:pop)</code>, <code>(sfx:slap)</code>, <code>(sfx:ding)</code>, <code>(sfx:boing)</code>, <code>(sfx:whoosh)</code>, <code>(sfx:airhorn)</code>, <code>(sfx:crickets)</code>, <code>(sfx:ping)</code>, <code>(sfx:tada)</code>
            </div>
          </div>

          <button
            onClick={createFromScript}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffe600] py-3 text-sm font-extrabold text-[#0e1014] hover:bg-[#ffed4a] transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Zamień scenariusz w gotowy odcinek i otwórz w Studio
          </button>
        </div>
      </div>
    </div>
  );
};
