import type { CharacterConfig } from '../types/studio';

/**
 * Obsada odcinka „Woda na telefonie” („Wylałem wodę na telefon… i sprzedała mnie na Vinted”).
 *
 * - `woda-odlotek-czapka`: identyczny ODLOTek jak w studiu, ale w swojej czapce z daszkiem
 *   (sceny 1–18). W scenie 19 czapka wyskakuje mu z głowy po komunikacie „SPRZEDANE”,
 *   a od sceny 20 do finału występuje już bazowy, „gołogłowy” `odlotek`.
 * - `woda-kupujacy`: lakoniczny łowca okazji z Vinted w ostatnim gagu pod drzwiami.
 *
 * Wszystkie postacie mają `bodyShape: 'pill'`, żeby podgląd w studiu i eksport MP4
 * wyglądały identycznie (zgodnie z `src/lib/characterStyle.ts`).
 */
export const WODA_ODLOTEK_CZAPKA = 'woda-odlotek-czapka';
export const WODA_KUPUJACY = 'woda-kupujacy';

export const WODA_CAST: CharacterConfig[] = [
  {
    id: WODA_ODLOTEK_CZAPKA,
    name: 'ODLOTek',
    role: 'Woda na telefonie • ODLOTek w czapce (sceny 1–18)',
    tagColor: '#ffe600',
    bodyShape: 'pill',
    widthScale: 1.02,
    heightScale: 1.0,
    strokeWidth: 14,
    bodyColor: '#ffffff',
    strokeColor: '#0e1014',
    eyeStyle: 'dots-wide',
    eyeSpacing: 1.1,
    eyeSize: 1.0,
    noseStyle: 'curve',
    browStyle: 'calm-flat',
    defaultEmotion: 'chill',
    outfit: 'hoodie',
    outfitColor: '#1b1f29',
    outfitAccent: '#ffe600',
    badge: 'plane',
    headgear: 'cap',
    headgearColor: '#1b1f29',
    capLabel: 'ODLOT',
    glasses: 'none',
    facialHair: 'none',
    defaultVoicePreset: 'clean',
    demoPitchHz: 185,
  },
  {
    id: WODA_KUPUJACY,
    name: 'Kupujący z Vinted',
    role: 'Woda na telefonie • gość od „A za 15 pójdzie?”',
    tagColor: '#09b1ba',
    bodyShape: 'pill',
    widthScale: 1.05,
    heightScale: 1.02,
    strokeWidth: 14,
    bodyColor: '#ffffff',
    strokeColor: '#0e1014',
    eyeStyle: 'half-lid',
    eyeSpacing: 1.06,
    eyeSize: 0.94,
    noseStyle: 'angled',
    browStyle: 'one-raised',
    defaultEmotion: 'suspicious',
    outfit: 'sweater',
    outfitColor: '#3f5a4a',
    outfitAccent: '#d4ccb8',
    badge: 'none',
    headgear: 'beanie',
    headgearColor: '#2a2e38',
    glasses: 'rect',
    facialHair: 'stubble',
    defaultVoicePreset: 'buddy',
    demoPitchHz: 152,
  },
];

export const WODA_CAST_BY_ID = new Map(WODA_CAST.map((character) => [character.id, character]));
