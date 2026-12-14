import type { CharacterConfig } from '../types/studio';

const character = (
  id: string,
  name: string,
  role: string,
  color: string,
  outfit: CharacterConfig['outfit'],
  outfitColor: string,
  bodyShape: CharacterConfig['bodyShape'],
  options: Partial<CharacterConfig> = {},
): CharacterConfig => ({
  id, name, role, tagColor: color, bodyShape,
  widthScale: 1, heightScale: 1, strokeWidth: 13,
  bodyColor: '#fffaf0', strokeColor: '#171717',
  eyeStyle: 'dots-wide', eyeSpacing: 1, eyeSize: 1,
  noseStyle: 'curve', browStyle: 'calm-flat', defaultEmotion: 'chill',
  outfit, outfitColor, outfitAccent: color,
  badge: 'none', headgear: 'none', headgearColor: '#171717',
  glasses: 'none', facialHair: 'none', defaultVoicePreset: 'clean', demoPitchHz: 170,
  ...options,
});

/** Oryginalne projekty postaci przygotowane wyłącznie do krakowskiego odcinka. */
export const KRAKOW_CAST: CharacterConfig[] = [
  character('krakow-andrzej', 'Andrzej Cieślik', 'Bohater krakowskiej historii • skromny płaszcz i zbyt wielka pewność siebie', '#f3b24b', 'hoodie', '#657080', 'pill', {
    widthScale: 0.88, heightScale: 0.9, bodyColor: '#f3d5ad', eyeStyle: 'dots-wide', eyeSize: 1.08,
    browStyle: 'one-raised', headgear: 'messy', headgearColor: '#4b352b', facialHair: 'stubble',
    defaultEmotion: 'awkward', defaultVoicePreset: 'buddy', demoPitchHz: 158,
  }),
  character('krakow-andrzej-zastepca', 'Andrzej • zastępca', 'Finałowa wersja Andrzeja • garnitur, okulary i plakietka „ZASTĘPCA”', '#ffe600', 'suit', '#233247', 'block', {
    widthScale: 1.05, heightScale: 1.02, bodyColor: '#f3d5ad', eyeStyle: 'sharp', glasses: 'rect',
    headgear: 'short-neat', headgearColor: '#4b352b', facialHair: 'stubble', defaultEmotion: 'chad',
    defaultVoicePreset: 'buddy', demoPitchHz: 165,
  }),
  character('krakow-lebron', 'LeBron James', 'Gościnnie • dwumetrowy król koszykówki w złoto-purpurowym stroju', '#ffc928', 'tshirt', '#7026a8', 'buff', {
    widthScale: 1.32, heightScale: 1.42, bodyColor: '#8d5239', eyeStyle: 'dots-wide', eyeSpacing: 1.08,
    eyeSize: 1.03, noseStyle: 'angled', browStyle: 'sharp', headgear: 'none', headgearColor: '#222',
    glasses: 'none', facialHair: 'none', defaultEmotion: 'ironic', defaultVoicePreset: 'boss', demoPitchHz: 104,
  }),
  character('krakow-hejnalista', 'Hejnalista', 'Stworzony do tej historii • trębacz z wieży Mariackiej', '#db6e3c', 'sweater', '#78402d', 'tall', {
    widthScale: 0.76, heightScale: 1.12, headgear: 'cap', headgearColor: '#b84428',
    facialHair: 'mustache', defaultEmotion: 'serious', defaultVoicePreset: 'clean', demoPitchHz: 205,
  }),
  character('krakow-budowlaniec', 'Brygadzista', 'Nowa postać odcinka • kask, kamizelka i plan budowy', '#f59e0b', 'tracksuit', '#dd7a21', 'buff', {
    widthScale: 1.12, heightScale: 1.03, bodyColor: '#edc39b', headgear: 'cap', headgearColor: '#ffce42',
    capLabel: 'BUDOWA', defaultEmotion: 'serious', facialHair: 'mustache', defaultVoicePreset: 'boss', demoPitchHz: 135,
  }),
  character('krakow-gapiowie', 'Krakowiacy i gapie', 'Zbiorowa postać odcinka • mieszkańcy Rynku', '#77b7d8', 'sweater', '#4187a4', 'egg', {
    widthScale: 0.92, heightScale: 0.96, bodyColor: '#f0c9a6', headgear: 'beanie', headgearColor: '#3b5673',
    defaultEmotion: 'shock', demoPitchHz: 190,
  }),
  character('krakow-gołąb', 'Gołąb z Rynku', 'Mała, nowa postać tła • ucieka przed odrzutowcem', '#aab6c3', 'none', '#aab6c3', 'bird-odlot', {
    widthScale: 0.7, heightScale: 0.64, bodyColor: '#c1c9d3', eyeStyle: 'dots', headgear: 'none',
    defaultEmotion: 'panic', demoPitchHz: 280,
  }),
];
