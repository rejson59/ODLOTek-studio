import React, { useMemo } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Clapperboard, Eye, Film, MapPin, Play, UsersRound, Volume2 } from 'lucide-react';
import { BACKGROUNDS, CAMERA_MOVES } from '../data/presets';
import { MMA_SHOT_PLANS, getMmaShotPlan } from '../data/mmaShotPlan';
import type { Episode, Scene } from '../types/studio';

interface ProductionReviewBoardProps {
  episode: Episode;
  selectedSceneId: string;
  onSelectScene: (sceneId: string) => void;
  /** Starts a real chronological episode pass at the selected shot, so direction is evaluated in motion and in context. */
  onPlayFromScene?: (sceneId: string) => void;
  isPlaying?: boolean;
}

const labelForBackground = (id: Scene['background']) =>
  BACKGROUNDS.find((item) => item.id === id)?.label ?? id;

const labelForCamera = (id: Scene['camera']) =>
  CAMERA_MOVES.find((item) => item.id === id)?.label ?? id;

const sceneReview = (scene: Scene, sceneNumber: number): readonly [string, string, string] => {
  const castCount = (scene.speakerId === 'narrator' ? 0 : 1) + scene.extras.length;
  return [
    `czy ${labelForBackground(scene.background).toLowerCase()} ma głębię i kontakt z podłogą`,
    castCount > 1 ? `czy blocking ${castCount} postaci prowadzi wzrok` : 'czy bohater ma czytelny plan i miejsce na napis',
    scene.sfx.length > 0 ? `czy ${scene.sfx.length} cue SFX wspiera ${labelForCamera(scene.camera).toLowerCase()}` : `czy ${labelForCamera(scene.camera).toLowerCase()} wspiera beat sceny ${sceneNumber}`,
  ] as const;
};

/**
 * A compact review lane for every Studio episode. MMA receives its dedicated,
 * creator-safe visual bible; future productions automatically get the same
 * coverage route from their real set, cast, camera and sound data.
 */
export const ProductionReviewBoard: React.FC<ProductionReviewBoardProps> = ({
  episode,
  selectedSceneId,
  onSelectScene,
  onPlayFromScene,
  isPlaying = false,
}) => {
  const planned = useMemo(
    () => MMA_SHOT_PLANS.filter((plan) => episode.scenes.some((scene) => scene.id === plan.id)),
    [episode.scenes]
  );
  const isMmaProduction = planned.length > 0;
  const selectedScene = episode.scenes.find((scene) => scene.id === selectedSceneId) ?? episode.scenes[0];
  const selectedIndex = Math.max(0, episode.scenes.findIndex((scene) => scene.id === selectedScene?.id));
  const selectedPlan = getMmaShotPlan(selectedScene?.id);

  const groups = useMemo(() => {
    if (isMmaProduction) {
      return [1, 2, 3, 4]
        .map((act) => ({
          id: `act-${act}`,
          label: planned.find((plan) => plan.act === act)?.actLabel.replace('AKT ', '') ?? '',
          scenes: planned.filter((plan) => plan.act === act).map((plan) => episode.scenes.find((scene) => scene.id === plan.id)).filter(Boolean) as Scene[],
        }))
        .filter((group) => group.scenes.length > 0);
    }
    const chunkSize = Math.max(4, Math.ceil(episode.scenes.length / 4));
    return Array.from({ length: Math.ceil(episode.scenes.length / chunkSize) }, (_, index) => {
      const start = index * chunkSize;
      const scenes = episode.scenes.slice(start, start + chunkSize);
      return {
        id: `review-${index}`,
        label: `UJĘCIA ${start + 1}–${start + scenes.length}`,
        scenes,
      };
    });
  }, [episode.scenes, isMmaProduction, planned]);

  if (!selectedScene || episode.scenes.length === 0) return null;

  const castCount = (selectedScene.speakerId === 'narrator' ? 0 : 1) + selectedScene.extras.length;
  const visualIntent = selectedPlan?.visualIntent
    ?? `Kadr ${selectedIndex + 1}: ${labelForBackground(selectedScene.background)} z ruchem „${labelForCamera(selectedScene.camera)}”.`;
  const review = selectedPlan?.review ?? sceneReview(selectedScene, selectedIndex + 1);
  const scenicCount = episode.scenes.filter((scene) => BACKGROUNDS.find((item) => item.id === scene.background)?.group === 'scene').length;
  const stagedCount = episode.scenes.filter((scene) => scene.extras.length > 0 || !!scene.prop).length;
  const previousScene = episode.scenes[selectedIndex - 1];
  const nextScene = episode.scenes[selectedIndex + 1];

  return (
    <section className="space-y-2 rounded-xl border border-[#00d8ff]/30 bg-[#00d8ff]/[0.055] p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7ceeff]">
            <Clapperboard className="h-3.5 w-3.5" /> {isMmaProduction ? 'Biblia ujęć MMA' : 'Kontrola produkcji'}
          </div>
          <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
            {isMmaProduction
              ? `${planned.length}/${episode.scenes.length} scen ma własny beat scenograficzny, blocking i test odbioru.`
              : `${scenicCount}/${episode.scenes.length} scen na planie · ${stagedCount}/${episode.scenes.length} ze stagingiem postaci lub rekwizytem.`}
          </p>
        </div>
        <span className="shrink-0 rounded-md border border-[#00d8ff]/30 bg-[#0c1720] px-1.5 py-0.5 text-[9px] font-bold text-[#7ceeff]">
          SCENA {selectedIndex + 1}
        </span>
      </div>

      <div className="flex items-center gap-1 rounded-lg border border-[#365166] bg-[#0e151e] p-1.5">
        <button
          type="button"
          title="Poprzednie ujęcie"
          aria-label="Poprzednie ujęcie"
          disabled={!previousScene}
          onClick={() => previousScene && onSelectScene(previousScene.id)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#33485b] text-slate-300 transition hover:border-[#00d8ff] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Odtwórz chronologiczny pass od tego ujęcia"
          onClick={() => onPlayFromScene?.(selectedScene.id)}
          disabled={!onPlayFromScene}
          className="flex min-w-0 flex-1 items-center justify-center gap-1 rounded border border-[#00d8ff]/40 bg-[#123346] px-1.5 py-1 text-[9px] font-extrabold text-[#bdeefe] transition hover:bg-[#16465f] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Play className="h-3 w-3 shrink-0 fill-current" />
          {isPlaying ? 'TRWA PASS PRODUKCYJNY' : 'PASS OD TEGO UJĘCIA'}
        </button>
        <button
          type="button"
          title="Następne ujęcie"
          aria-label="Następne ujęcie"
          disabled={!nextScene}
          onClick={() => nextScene && onSelectScene(nextScene.id)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#33485b] text-slate-300 transition hover:border-[#00d8ff] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="px-1 text-[8px] leading-snug text-slate-500">Przejście od wybranego kadru zachowuje kolejność, timing, głos i SFX całego dalszego odcinka.</p>

      <div className="grid grid-cols-2 gap-1">
        {groups.map((group) => (
          <div key={group.id} className="rounded-lg border border-[#27394a] bg-[#101721]/80 p-1.5">
            <p className="mb-1 truncate text-[8px] font-extrabold uppercase tracking-wide text-[#ffe600]">{group.label}</p>
            <div className="flex flex-wrap gap-1">
              {group.scenes.map((scene) => {
                const number = episode.scenes.findIndex((item) => item.id === scene.id) + 1;
                const selected = scene.id === selectedScene.id;
                const hasSfx = scene.sfx.length > 0;
                return (
                  <button
                    type="button"
                    key={scene.id}
                    onClick={() => onSelectScene(scene.id)}
                    title={getMmaShotPlan(scene.id)?.shortLabel ?? `Kadr ${number}: ${labelForBackground(scene.background)}`}
                    className={`relative flex h-6 min-w-6 items-center justify-center rounded-md border px-1 text-[9px] font-black transition cursor-pointer ${
                      selected
                        ? 'border-[#ffe600] bg-[#ffe600] text-[#101319] shadow-[0_0_10px_rgba(255,230,0,.18)]'
                        : 'border-[#2c4052] bg-[#172331] text-slate-300 hover:border-[#00d8ff] hover:text-white'
                    }`}
                  >
                    {number}
                    {hasSfx && <span className={`absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full ${selected ? 'bg-[#ff3d1f]' : 'bg-emerald-400'}`} />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-[#365166] bg-[#0e151e] p-2">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-white">
          <Eye className="h-3.5 w-3.5 text-[#ffe600]" /> {selectedPlan?.shortLabel ?? `Kadr ${selectedIndex + 1}`}
        </div>
        <p className="mt-1 text-[10px] leading-snug text-slate-300">{visualIntent}</p>
        <div className="mt-2 grid grid-cols-3 gap-1 text-[8px] text-slate-300">
          <span className="flex min-w-0 items-center gap-1 rounded border border-[#33485b] bg-[#162230] px-1 py-1"><MapPin className="h-3 w-3 shrink-0 text-[#7ceeff]" /><span className="truncate">{labelForBackground(selectedScene.background)}</span></span>
          <span className="flex min-w-0 items-center gap-1 rounded border border-[#33485b] bg-[#162230] px-1 py-1"><Film className="h-3 w-3 shrink-0 text-[#ffe600]" /><span className="truncate">{labelForCamera(selectedScene.camera)}</span></span>
          <span className="flex min-w-0 items-center gap-1 rounded border border-[#33485b] bg-[#162230] px-1 py-1"><UsersRound className="h-3 w-3 shrink-0 text-emerald-400" /><span className="truncate">{castCount} w kadrze</span></span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {review.map((item) => (
            <span key={item} className="flex items-center gap-1 rounded-md border border-[#33485b] bg-[#162230] px-1.5 py-0.5 text-[9px] text-[#bdeefe]">
              <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-[#00d8ff]" /> {item}
            </span>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[9px] text-slate-400">
          <Volume2 className="h-3 w-3 text-emerald-400" />
          {selectedScene.sfx.length > 0 ? `${selectedScene.sfx.length} cue${selectedScene.sfx.length === 1 ? '' : 's'} SFX w tej scenie` : 'Sprawdź rytm BGM i oddech przed następnym cięciem'}
        </div>
      </div>
    </section>
  );
};
