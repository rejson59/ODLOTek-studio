import type { VoiceEffectSettings, VoicePresetId } from '../types/studio';

/**
 * Bank własnych brzmień głosu (#12).
 *
 * Wbudowane presety (`VOICE_PRESETS` w `data/presets.ts`) to dwa gotowce.
 * Tu twórca zapisuje **swoje** ustawienie efektów (np. „menel nosowy”,
 * „szef przez telefon”) i nakłada je jednym klikiem na kolejne scenie.
 *
 * Zapisujemy wyłącznie `VoiceEffectSettings` — nie nagranie, nie przycięcie.
 * Dzięki temu bank działa tak samo w podglądzie i w eksporcie (efekt i tak
 * przechodzi przez `processVoiceBuffer`), a presety można przenosić między
 * odcinkami.
 */

export interface VoiceSoundPreset {
  id: string;
  name: string;
  createdAt: number;
  effects: VoiceEffectSettings;
}

export const VOICE_BANK_KEY = 'odlotek.voicePresets.v1';
export const MAX_VOICE_PRESETS = 24;
export const MAX_VOICE_PRESET_NAME = 32;

const CLAMP = {
  pitchSemitones: [-12, 12],
  speed: [0.7, 1.5],
  gain: [0.3, 2.5],
  echoAmount: [0, 0.8],
  reverbAmount: [0, 0.8],
} as const;

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, num));
}

/** Kopiuje efekty i przycina wartości do zakresów suwaków w studiu. */
export function normalizeVoiceEffects(raw: Partial<VoiceEffectSettings> | null | undefined): VoiceEffectSettings {
  const src = raw ?? {};
  return {
    presetId: (src.presetId ?? 'original') as VoicePresetId,
    pitchSemitones: clamp(src.pitchSemitones, CLAMP.pitchSemitones[0], CLAMP.pitchSemitones[1], 0),
    speed: clamp(src.speed, CLAMP.speed[0], CLAMP.speed[1], 1),
    gain: clamp(src.gain, CLAMP.gain[0], CLAMP.gain[1], 1),
    noiseGate: Boolean(src.noiseGate),
    compressor: Boolean(src.compressor),
    normalize: Boolean(src.normalize),
    echoAmount: clamp(src.echoAmount, CLAMP.echoAmount[0], CLAMP.echoAmount[1], 0),
    reverbAmount: clamp(src.reverbAmount, CLAMP.reverbAmount[0], CLAMP.reverbAmount[1], 0),
    filterMode: src.filterMode ?? 'none',
    subLayer: Boolean(src.subLayer),
    studioEnhance: Boolean(src.studioEnhance),
    deEsser: Boolean(src.deEsser),
  };
}

/** Zapisuje obecne brzmienie sceny jako preset. Pusta nazwa → „Moje brzmienie”. */
export function captureVoicePreset(
  effects: VoiceEffectSettings,
  name: string,
  now = Date.now()
): VoiceSoundPreset {
  const cleanName = name.trim().slice(0, MAX_VOICE_PRESET_NAME) || 'Moje brzmienie';
  return {
    id: `voice-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    createdAt: now,
    effects: normalizeVoiceEffects(effects),
  };
}

/** Efekty z presetu — nowy obiekt, więc edycja scen nie psuje banku. */
export function applyVoicePreset(preset: VoiceSoundPreset): VoiceEffectSettings {
  return normalizeVoiceEffects(preset.effects);
}

/** Dodaje preset: nowy na początku, ta sama nazwa nadpisuje, twardy limit. */
export function addVoicePreset(
  list: VoiceSoundPreset[],
  preset: VoiceSoundPreset
): VoiceSoundPreset[] {
  const name = preset.name.trim().toLowerCase();
  const withoutSameName = list.filter((p) => p.name.trim().toLowerCase() !== name);
  return [preset, ...withoutSameName].slice(0, MAX_VOICE_PRESETS);
}

export function removeVoicePreset(list: VoiceSoundPreset[], id: string): VoiceSoundPreset[] {
  return list.filter((p) => p.id !== id);
}

export function renameVoicePreset(
  list: VoiceSoundPreset[],
  id: string,
  name: string
): VoiceSoundPreset[] {
  const clean = name.trim().slice(0, MAX_VOICE_PRESET_NAME);
  if (!clean) return list;
  return list.map((p) => (p.id === id ? { ...p, name: clean } : p));
}

export function findVoicePreset(
  list: VoiceSoundPreset[],
  id: string | null | undefined
): VoiceSoundPreset | null {
  if (!id) return null;
  return list.find((p) => p.id === id) ?? null;
}

/** Preset nakładany na wszystkie sceny jednej postaci (np. gdy zmieniono mikrofon). */
export function scenesWithSpeaker<T extends { speakerId: string }>(
  scenes: T[],
  speakerId: string
): T[] {
  return scenes.filter((scene) => scene.speakerId === speakerId);
}

function sanitize(raw: unknown): VoiceSoundPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<VoiceSoundPreset>;
  if (!item.id || typeof item.id !== 'string') return null;
  if (!item.effects || typeof item.effects !== 'object') return null;
  const name = String(item.name ?? '').trim().slice(0, MAX_VOICE_PRESET_NAME);
  if (!name) return null;
  return {
    id: item.id,
    name,
    createdAt: Number(item.createdAt) || Date.now(),
    effects: normalizeVoiceEffects(item.effects as Partial<VoiceEffectSettings>),
  };
}

export function loadVoicePresets(): VoiceSoundPreset[] {
  try {
    const raw = localStorage.getItem(VOICE_BANK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const clean: VoiceSoundPreset[] = [];
    for (const entry of parsed) {
      const preset = sanitize(entry);
      if (!preset) continue;
      const key = preset.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      clean.push(preset);
    }
    return clean.slice(0, MAX_VOICE_PRESETS);
  } catch {
    return [];
  }
}

export function persistVoicePresets(list: VoiceSoundPreset[]): void {
  try {
    localStorage.setItem(VOICE_BANK_KEY, JSON.stringify(list.slice(0, MAX_VOICE_PRESETS)));
  } catch {
    /* brak miejsca / tryb prywatny — bank zostaje w pamięci sesji */
  }
}
