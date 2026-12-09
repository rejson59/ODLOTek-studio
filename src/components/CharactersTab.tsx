import React, { useState } from 'react';
import { Copy, Download, Mic, Plus, Sparkles, Trash2, Volume2 } from 'lucide-react';
import {
  HERO_ARCHETYPES,
  AVAILABLE_VOICE_PRESETS,
  ARM_POSES,
  EMOTIONS,
  VOICE_PRESETS,
} from '../data/presets';
import { renderAvatar } from '../lib/drawScene';
import type {
  ArmPose,
  BadgeStyle,
  BodyShape,
  BrowStyle,
  CharacterConfig,
  Emotion,
  EyeStyle,
  FacialHairStyle,
  GlassesStyle,
  HeadgearStyle,
  NoseStyle,
  OutfitStyle,
  VoicePresetId,
} from '../types/studio';
import { CharacterPreview } from './CharacterPreview';

interface CharactersTabProps {
  characters: CharacterConfig[];
  onChangeCharacters: (next: CharacterConfig[]) => void;
  onSetAvatarChar: (charId: string, emotion: Emotion) => void;
}

const QUICK_COLORS = [
  '#ffffff', '#0e1014', '#1b1f29', '#2f3542', '#ffe600', '#ff3d1f',
  '#00d8ff', '#0b2bff', '#14803c', '#ff66a8', '#8b3dff', '#6b3a12', '#f5b7c8', '#d4d8e0',
];

const BODY_SHAPES: Array<{ id: BodyShape; label: string }> = [
  { id: 'pill', label: 'Klasyczna kapsuła (ODLOTek)' },
  { id: 'egg', label: 'Gładki owal (czajnik)' },
  { id: 'block', label: 'Kanciasty (pewniak)' },
  { id: 'tall', label: 'Wyższy / smukły' },
  { id: 'athletic', label: 'Atletyczny (lekko umięśniony)' },
  { id: 'buff', label: 'Napakowany (Dres)' },
  { id: 'bird-odlot', label: 'Maskotka ODLOTek' },
  { id: 'cat-mask', label: 'Minimal Uszka' },
  { id: 'spider', label: 'Pajączek (8 nóżek)' },
];

export const CharactersTab: React.FC<CharactersTabProps> = ({
  characters,
  onChangeCharacters,
  onSetAvatarChar,
}) => {
  const [selectedId, setSelectedId] = useState(characters[0]?.id ?? 'odlotek');
  const [previewEmotion, setPreviewEmotion] = useState<Emotion>('chill');
  const [previewPose, setPreviewPose] = useState<ArmPose>('crossed');
  const [previewBg, setPreviewBg] = useState('#0b2bff');
  const [talkTest, setTalkTest] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const selected = characters.find((c) => c.id === selectedId) ?? characters[0];

  const updateChar = (patch: Partial<CharacterConfig>) => {
    onChangeCharacters(
      characters.map((c) => (c.id === selected.id ? { ...c, ...patch } : c))
    );
  };

  const applyArchetype = (patch: Partial<CharacterConfig>, label: string) => {
    updateChar(patch);
    if (patch.defaultEmotion) setPreviewEmotion(patch.defaultEmotion);
    setSavedToast(`Zastosowano styl „${label}” dla ${selected.name}`);
    setTimeout(() => setSavedToast(null), 2200);
  };

  const addCharacter = () => {
    const id = `char-${Date.now()}`;
    const nc: CharacterConfig = {
      id,
      name: `Nowa postać ${characters.length + 1}`,
      role: 'Postać poboczna',
      tagColor: '#00d8ff',
      bodyShape: 'pill',
      widthScale: 1,
      heightScale: 1,
      strokeWidth: 14,
      bodyColor: '#ffffff',
      strokeColor: '#0e1014',
      eyeStyle: 'dots-wide',
      eyeSpacing: 1.08,
      eyeSize: 1,
      noseStyle: 'curve',
      browStyle: 'calm-flat',
      defaultEmotion: 'chill',
      outfit: 'hoodie',
      outfitColor: '#2563eb',
      outfitAccent: '#ffe600',
      badge: 'none',
      headgear: 'none',
      headgearColor: '#14171e',
      glasses: 'none',
      facialHair: 'none',
      defaultVoicePreset: 'buddy',
      demoPitchHz: 205,
    };
    onChangeCharacters([...characters, nc]);
    setSelectedId(id);
  };

  const duplicateChar = () => {
    const id = `char-${Date.now()}`;
    const copy: CharacterConfig = {
      ...selected,
      id,
      name: `${selected.name} (kopia)`,
    };
    onChangeCharacters([...characters, copy]);
    setSelectedId(id);
  };

  const deleteChar = () => {
    if (characters.length <= 1 || selected.id === 'odlotek') return;
    const next = characters.filter((c) => c.id !== selected.id);
    onChangeCharacters(next);
    setSelectedId(next[0].id);
  };

  const downloadQuickAvatar = () => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 800;
    const ctx = c.getContext('2d')!;
    renderAvatar(
      ctx,
      {
        channelName: 'ODLOTek',
        tagline: '',
        avatarCharId: selected.id,
        avatarEmotion: previewEmotion,
        avatarBgColor: previewBg,
        avatarMode: 'closeup',
        avatarOutlineColor: '#ff3d1f',
        bannerSubtitle: '',
        bannerShowChar: false,
        bannerCharSide: 'right',
        bannerShowSafeZones: false,
      },
      selected
    );
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `ODLOTek-avatar-${selected.id}.png`;
    a.click();
    onSetAvatarChar(selected.id, previewEmotion);
    setSavedToast('Pobrano Avatar PNG 800×800 i ustawiono w Brandingu!');
    setTimeout(() => setSavedToast(null), 2600);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 lg:space-y-5 p-3 lg:p-6">
      {/* Top 6 sharp deadpan ODLOTek hero presets — swipeable strip on phone, 6-col grid on desktop */}
      <div className="rounded-2xl border border-[#2a3040] bg-[#14171e] p-3 lg:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
              <Sparkles className="h-4 w-4 shrink-0 text-[#ffe600]" />
              <span>6 wariantów ogarniętej postaci — kliknij, żeby użyć</span>
            </h2>
            <p className="text-[11px] lg:text-xs text-slate-400">
              Czysta kreska wektorowa ODLOTka. Przesuń w bok na telefonie, a poniżej dopracuj każdy detal.
            </p>
          </div>
          {savedToast && (
            <span className="rounded-full bg-[#ffe600] px-3 py-1 text-[11px] font-bold text-[#0e1014]">
              {savedToast}
            </span>
          )}
        </div>
        <div className="no-scrollbar flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-1 lg:grid lg:grid-cols-6 lg:overflow-visible lg:pb-0">
          {HERO_ARCHETYPES.map((arch, idx) => {
            const demoChar: CharacterConfig = { ...selected, ...arch.patch };
            const bgList = ['#0b2bff', '#ffe600', '#00d8ff', '#1b1f29', '#8b3dff', '#22b8a0'];
            const isMask = arch.id === 'bird-mascot';
            return (
              <button
                key={arch.id}
                onClick={() => applyArchetype(arch.patch, arch.label)}
                className="group snap-start shrink-0 w-[138px] lg:w-auto flex flex-col items-center rounded-xl border border-[#2a3040] bg-[#1b1f29] p-2 text-left hover:border-[#ffe600] hover:bg-[#222736] active:scale-[0.98] transition cursor-pointer"
              >
                <div className="overflow-hidden rounded-lg border border-black/30 shadow-sm">
                  <CharacterPreview
                    character={demoChar}
                    size={112}
                    bgColor={bgList[idx % bgList.length]}
                    emotion={arch.patch.defaultEmotion ?? 'deadpan'}
                    armPose="crossed"
                    closeup={isMask}
                    overrideStrokeColor={isMask ? '#ff5da2' : undefined}
                  />
                </div>
                <div className="mt-1.5 w-full">
                  <div className="text-[11px] font-bold text-white group-hover:text-[#ffe600] truncate">
                    {arch.label}
                  </div>
                  <div className="mt-0.5 text-[10px] leading-tight text-slate-400 line-clamp-2">
                    {arch.vibe}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 3-column Character Studio */}
      <div className="grid grid-cols-1 gap-4 lg:gap-5 lg:grid-cols-12">
        {/* Cast roster — horizontal pill swipe row on phone, vertical sidebar on desktop */}
        <div className="space-y-2 rounded-2xl border border-[#2a3040] bg-[#14171e] p-3 lg:p-3.5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Ekipa ({characters.length})
            </h3>
            <button
              onClick={addCharacter}
              className="flex items-center gap-1 rounded-lg bg-[#ffe600] px-2.5 py-1 text-xs font-bold text-[#0e1014] hover:bg-[#ffed4a] active:scale-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Nowa
            </button>
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:pb-0">
            {characters.map((c) => {
              const active = c.id === selected.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedId(c.id);
                    setPreviewEmotion(c.defaultEmotion);
                  }}
                  className={`flex shrink-0 lg:w-full items-center gap-2 rounded-xl border p-1.5 pr-3 lg:p-2 text-left transition active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'border-[#ffe600] bg-[#222838]'
                      : 'border-[#252a38] lg:border-transparent bg-[#1b1f29] hover:border-[#343c52]'
                  }`}
                >
                  <CharacterPreview
                    character={c}
                    size={40}
                    bgColor={c.tagColor}
                    closeup
                    className="rounded-lg border border-black/40"
                  />
                  <div className="min-w-0 lg:flex-1">
                    <div className="truncate text-xs font-bold text-white max-w-[120px] lg:max-w-none">{c.name}</div>
                    <div className="hidden lg:block truncate text-[11px] text-slate-400">{c.role}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[#00d8ff]">
                      <Mic className="h-2.5 w-2.5" />
                      <span className="truncate max-w-[96px] lg:max-w-none">
                        {VOICE_PRESETS[c.defaultVoicePreset]?.label.split(' ')[0]}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Stage + 12 Expression Grid */}
        <div className="space-y-4 rounded-2xl border border-[#2a3040] bg-[#14171e] p-3.5 lg:p-4 lg:col-span-4">
          <div className="flex flex-col items-center">
            <div className="overflow-hidden rounded-2xl border-2 border-[#2e3548] shadow-xl">
              <CharacterPreview
                character={selected}
                size={236}
                emotion={previewEmotion}
                armPose={previewPose}
                bgColor={previewBg}
                animateTalk={talkTest}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
              {['#0b2bff', '#ffe600', '#00d8ff', '#ff66a8', '#8b3dff', '#2b3a55', '#12151c'].map((col) => (
                <button
                  key={col}
                  onClick={() => setPreviewBg(col)}
                  style={{ backgroundColor: col }}
                  className={`h-7 w-7 lg:h-6 lg:w-6 rounded-full border-2 cursor-pointer ${
                    previewBg === col ? 'border-white scale-110' : 'border-black/40'
                  }`}
                  title="Zmień tło podglądu"
                />
              ))}
            </div>

            <div className="mt-3 flex w-full gap-2">
              <button
                onClick={() => setTalkTest((v) => !v)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition active:scale-95 cursor-pointer ${
                  talkTest
                    ? 'bg-[#00d8ff] text-[#0e1014]'
                    : 'bg-[#1f2533] text-slate-200 hover:bg-[#2a3245]'
                }`}
              >
                <Volume2 className="h-4 w-4" />
                {talkTest ? 'Stop lip-sync' : 'Test lip-sync'}
              </button>
              <button
                onClick={downloadQuickAvatar}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-3 py-2.5 text-xs font-extrabold text-[#0e1014] hover:bg-[#ffed4a] active:scale-95 transition cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Avatar PNG
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Poza rąk (podgląd)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ARM_POSES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPreviewPose(p.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium active:scale-95 cursor-pointer ${
                    previewPose === p.id
                      ? 'bg-[#ffe600] text-[#0e1014] font-bold'
                      : 'bg-[#1b1f29] text-slate-300 hover:bg-[#252b3b]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {EMOTIONS.length} min na żywo (kliknij)
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {EMOTIONS.map((em) => (
                <button
                  key={em.id}
                  onClick={() => setPreviewEmotion(em.id)}
                  className={`flex flex-col items-center rounded-lg border p-1 transition active:scale-95 cursor-pointer ${
                    previewEmotion === em.id
                      ? 'border-[#ffe600] bg-[#242a3a]'
                      : 'border-[#252a38] bg-[#1b1f29] hover:border-[#3c455d]'
                  }`}
                >
                  <CharacterPreview
                    character={selected}
                    size={54}
                    emotion={em.id}
                    bgColor="#f4f6fa"
                    closeup
                    className="rounded"
                  />
                  <span className="mt-0.5 truncate w-full text-center text-[10px] text-slate-300">
                    {em.label.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Detailed Vector Customizer — natural page scroll on mobile, sidebar scroll on desktop */}
        <div className="space-y-4 rounded-2xl border border-[#2a3040] bg-[#14171e] p-3.5 lg:p-4 lg:col-span-5 lg:max-h-[780px] lg:overflow-y-auto">
          <div className="flex items-center justify-between border-b border-[#252a38] pb-3">
            <h3 className="text-sm font-bold text-white">Edytuj: {selected.name}</h3>
            <div className="flex gap-1.5">
              <button
                onClick={duplicateChar}
                className="flex items-center gap-1 rounded-lg border border-[#2d3446] px-2.5 py-1 text-xs text-slate-300 hover:bg-[#232836] cursor-pointer"
                title="Duplikuj"
              >
                <Copy className="h-3.5 w-3.5" /> Kopiuj
              </button>
              {selected.id !== 'odlotek' && (
                <button
                  onClick={deleteChar}
                  className="rounded-lg border border-red-500/30 p-1.5 text-red-400 hover:bg-red-500/10 cursor-pointer"
                  title="Usuń postać"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Imię postaci</label>
              <input
                value={selected.name}
                onChange={(e) => updateChar({ name: e.target.value })}
                className="w-full rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2.5 py-1.5 text-xs text-white focus:border-[#ffe600] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Rola / opis</label>
              <input
                value={selected.role}
                onChange={(e) => updateChar({ role: e.target.value })}
                className="w-full rounded-lg border border-[#2d3446] bg-[#1b1f29] px-2.5 py-1.5 text-xs text-white focus:border-[#ffe600] focus:outline-none"
              />
            </div>
          </div>

          {/* Silhouette */}
          <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#ffe600]">
              1. Sylwetka i grubość markera
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {BODY_SHAPES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => updateChar({ bodyShape: s.id })}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    selected.bodyShape === s.id
                      ? 'bg-[#ffe600] text-[#0e1014]'
                      : 'bg-[#101319] text-slate-300 hover:bg-[#232838]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Szerokość</span>
                  <span>{Math.round(selected.widthScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.78}
                  max={1.35}
                  step={0.02}
                  value={selected.widthScale}
                  onChange={(e) => updateChar({ widthScale: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Wysokość</span>
                  <span>{Math.round(selected.heightScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.82}
                  max={1.22}
                  step={0.02}
                  value={selected.heightScale}
                  onChange={(e) => updateChar({ heightScale: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Kontur</span>
                  <span>{selected.strokeWidth}px</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={20}
                  step={1}
                  value={selected.strokeWidth}
                  onChange={(e) => updateChar({ strokeWidth: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
              <label className="flex items-center gap-1.5 text-slate-300">
                Ciało:
                <input
                  type="color"
                  value={selected.bodyColor}
                  onChange={(e) => updateChar({ bodyColor: e.target.value })}
                  className="h-6 w-8 cursor-pointer rounded border border-[#2d3446] bg-transparent"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-300">
                Kontur:
                <input
                  type="color"
                  value={selected.strokeColor}
                  onChange={(e) => updateChar({ strokeColor: e.target.value })}
                  className="h-6 w-8 cursor-pointer rounded border border-[#2d3446] bg-transparent"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-300">
                Kolor tagu:
                <input
                  type="color"
                  value={selected.tagColor}
                  onChange={(e) => updateChar({ tagColor: e.target.value })}
                  className="h-6 w-8 cursor-pointer rounded border border-[#2d3446] bg-transparent"
                />
              </label>
            </div>
          </div>

          {/* Face */}
          <div className="space-y-2.5 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#00d8ff]">
              2. Twarz (minimalizm BEczKI)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Oczy</span>
                <select
                  value={selected.eyeStyle}
                  onChange={(e) => updateChar({ eyeStyle: e.target.value as EyeStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="dots-wide">Szerokie kropki •   •</option>
                  <option value="dots">Normalne kropki • •</option>
                  <option value="half-lid">Przymrużone (luz)</option>
                  <option value="sharp">Ostre</option>
                  <option value="oval">Owalne</option>
                </select>
              </div>
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Nos</span>
                <select
                  value={selected.noseStyle}
                  onChange={(e) => updateChar({ noseStyle: e.target.value as NoseStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="curve">Ukośny łuk ( ) )</option>
                  <option value="angled">Ostry kreskówkowy (&gt;)</option>
                  <option value="none">Brak (ultra minimal)</option>
                  <option value="pill">Kreska BEczKA (▬)</option>
                  <option value="dash">Krótka kreska (-)</option>
                </select>
              </div>
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Brwi domyślne</span>
                <select
                  value={selected.browStyle}
                  onChange={(e) => updateChar({ browStyle: e.target.value as BrowStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="none">Brak</option>
                  <option value="single-bar">Jedna gruba brew</option>
                  <option value="calm-flat">Dwie spokojne</option>
                  <option value="one-raised">Jedna uniesiona</option>
                  <option value="sharp">Lekko skośne</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Rozstaw oczu</span>
                  <span>{Math.round(selected.eyeSpacing * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.68}
                  max={1.32}
                  step={0.02}
                  value={selected.eyeSpacing}
                  onChange={(e) => updateChar({ eyeSpacing: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Rozmiar oczu</span>
                  <span>{Math.round(selected.eyeSize * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.35}
                  step={0.02}
                  value={selected.eyeSize}
                  onChange={(e) => updateChar({ eyeSize: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Okulary</span>
                <select
                  value={selected.glasses}
                  onChange={(e) => updateChar({ glasses: e.target.value as GlassesStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="none">Brak</option>
                  <option value="shades">Ciemne (Sigma)</option>
                  <option value="round">Okrągłe</option>
                  <option value="rect">Prostokątne</option>
                </select>
              </div>
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Zarost</span>
                <select
                  value={selected.facialHair}
                  onChange={(e) => updateChar({ facialHair: e.target.value as FacialHairStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="none">Brak</option>
                  <option value="stubble">Lekki zarost</option>
                  <option value="mustache">Wąs (Szef / Stary)</option>
                  <option value="beard">Broda</option>
                </select>
              </div>
            </div>
          </div>

          {/* Outfit & Headgear */}
          <div className="space-y-2.5 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#ff7a00]">
              3. Ubranie i głowa
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Ubranie</span>
                <select
                  value={selected.outfit}
                  onChange={(e) => updateChar({ outfit: e.target.value as OutfitStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="none">Brak (czysty biały ludzik)</option>
                  <option value="hoodie">Bluza z kapturem</option>
                  <option value="sweater">Golf / sweter</option>
                  <option value="tshirt">Koszulka</option>
                  <option value="suit">Garnitur + krawat</option>
                  <option value="tracksuit">Dres z paskami</option>
                  <option value="tank">Podkoszulek (Stary)</option>
                </select>
              </div>
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Znaczek na piersi</span>
                <select
                  value={selected.badge}
                  onChange={(e) => updateChar({ badge: e.target.value as BadgeStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="none">Brak</option>
                  <option value="plane">Samolocik ODLOTek</option>
                  <option value="dot">Trójkącik (minimal)</option>
                  <option value="bolt">Piorun</option>
                </select>
              </div>
            </div>

            {selected.outfit !== 'none' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10px] text-slate-400">Kolor:</span>
                {QUICK_COLORS.map((col) => (
                  <button
                    key={col}
                    onClick={() => updateChar({ outfitColor: col })}
                    style={{ backgroundColor: col }}
                    className={`h-5 w-5 rounded border cursor-pointer ${
                      selected.outfitColor === col ? 'border-white scale-110' : 'border-black/50'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={selected.outfitAccent}
                  onChange={(e) => updateChar({ outfitAccent: e.target.value })}
                  title="Kolor detalu (sznurki / krawat / samolocik)"
                  className="ml-auto h-6 w-7 rounded border border-[#2d3446] bg-transparent cursor-pointer"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Włosy / czapka</span>
                <select
                  value={selected.headgear}
                  onChange={(e) => updateChar({ headgear: e.target.value as HeadgearStyle })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2 py-1.5 text-xs text-white"
                >
                  <option value="none">Brak (klasyk łysa głowa)</option>
                  <option value="headphones">Słuchawki studyjne</option>
                  <option value="short-neat">Krótka fryzura</option>
                  <option value="tuft">3 kreski / kosmyk</option>
                  <option value="messy">Rozczochrane</option>
                  <option value="beanie">Czapka beanie</option>
                  <option value="cap">Czapka z daszkiem (Szef)</option>
                  <option value="bob">Bob (kobieca)</option>
                  <option value="ponytail">Kucyk</option>
                </select>
              </div>
              {selected.headgear !== 'none' && (
                <div>
                  <span className="mb-1 block text-[10px] text-slate-400">Kolor nakrycia</span>
                  <input
                    type="color"
                    value={selected.headgearColor}
                    onChange={(e) => updateChar({ headgearColor: e.target.value })}
                    className="h-8 w-full rounded-lg border border-[#2d3446] bg-[#101319] px-1 cursor-pointer"
                  />
                </div>
              )}
            </div>

            {selected.headgear === 'cap' && (
              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Napis na czapce (opcjonalnie, np. SZEF)</span>
                <input
                  value={selected.capLabel ?? ''}
                  maxLength={10}
                  placeholder="np. SZEFUNCIO"
                  onChange={(e) => updateChar({ capLabel: e.target.value })}
                  className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            )}
          </div>

          {/* Default voice preset */}
          <div className="space-y-2 rounded-xl border border-[#252a38] bg-[#181c25] p-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              4. Domyślny głos
            </label>
            <select
              value={selected.defaultVoicePreset}
              onChange={(e) => updateChar({ defaultVoicePreset: e.target.value as VoicePresetId })}
              className="w-full rounded-lg border border-[#2d3446] bg-[#101319] px-2.5 py-2 text-xs text-white"
            >
              {!AVAILABLE_VOICE_PRESETS.some(id => id === selected.defaultVoicePreset) && <option value={selected.defaultVoicePreset} disabled>Poprzedni efekt (zachowany)</option>}
              {AVAILABLE_VOICE_PRESETS.map((id) => (
                <option key={id} value={id}>{VOICE_PRESETS[id].label} — {VOICE_PRESETS[id].desc}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
