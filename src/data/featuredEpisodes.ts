import type {
  ArmPose,
  BackgroundId,
  CameraMove,
  Emotion,
  Episode,
  OverlayEffect,
  Scene,
  SceneCastMember,
  SfxCue,
  StageSlot,
  VoiceEffectSettings,
} from '../types/studio';

/** Rebooted authored episodes: these are original studio projects, not inbox conversions. */
export const MMA_GYM_EPISODE_ID = 'ep-mma-pierwszy-dzwonek';
export const SPIDER_SHORT_EPISODE_ID = 'ep-pajaczek-wspollokator';

const cleanVoice = (): VoiceEffectSettings => ({
  presetId: 'clean',
  pitchSemitones: 0,
  speed: 1,
  gain: 1.05,
  noiseGate: true,
  compressor: true,
  normalize: true,
  echoAmount: 0,
  reverbAmount: 0,
  filterMode: 'none',
  subLayer: false,
  studioEnhance: true,
  deEsser: true,
});

const narratorVoice = (): VoiceEffectSettings => cleanVoice();

const wordsDuration = (text: string, min = 2.5, max = 8.2) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(min, Math.min(max, Number((words / 2.7 + 0.65).toFixed(2))));
};

const cast = (
  characterId: string,
  slot: StageSlot,
  emotion: Emotion,
  armPose: ArmPose,
  flipX: boolean,
  scale: number
): SceneCastMember => ({ characterId, slot, emotion, armPose, flipX, scale });

const cue = (id: string, sfxId: SfxCue['sfxId'], at: SfxCue['at'], volume: number): SfxCue => ({
  id,
  sfxId,
  at,
  volume,
});

type FeaturedShot = {
  id: string;
  speakerId?: string;
  text: string;
  voiceNote: string;
  background: BackgroundId;
  camera: CameraMove;
  emotion?: Emotion;
  armPose?: ArmPose;
  speakerSlot?: StageSlot;
  speakerFlipX?: boolean;
  speakerScale?: number;
  extras?: SceneCastMember[];
  overlay?: OverlayEffect;
  sfx?: SfxCue[];
  bannerText?: string;
  pauseAfterSec?: number;
  voiceEffects?: VoiceEffectSettings;
  muteBgm?: boolean;
};

const makeShot = (shot: FeaturedShot): Scene => ({
  id: shot.id,
  speakerId: shot.speakerId ?? 'odlotek',
  text: shot.text,
  emotion: shot.emotion ?? 'chill',
  armPose: shot.armPose ?? 'rest',
  speakerSlot: shot.speakerSlot ?? 'left',
  speakerFlipX: shot.speakerFlipX ?? false,
  speakerScale: shot.speakerScale ?? 0.92,
  extras: shot.extras ?? [],
  background: shot.background,
  camera: shot.camera,
  overlay: shot.overlay ?? 'none',
  sfx: shot.sfx ?? [],
  durationSec: wordsDuration(shot.text),
  pauseAfterSec: shot.pauseAfterSec ?? 0.18,
  voiceEffects: shot.voiceEffects ?? narratorVoice(),
  voiceNote: shot.voiceNote,
  ...(shot.bannerText ? { bannerText: shot.bannerText } : {}),
  ...(shot.muteBgm ? { muteBgm: true } : {}),
});

/**
 * New MMA story built from the ground up around one readable lesson: control beats panic.
 * Its entire action plays in one persistent illustrated gym, not in the retired bus episode.
 */
export function createMmaPierwszyDzwonekEpisode(): Episode {
  return {
    id: MMA_GYM_EPISODE_ID,
    title: 'MMA: pierwszy dzwonek',
    description: 'Nowa historia MMA od zera: pierwszy sparing Maksa, spokojny trener i lekcja, że najpierw wygrywa się własną panikę. Jedna spójna, ilustrowana sala treningowa.',
    aspectRatio: '16:9',
    subtitleStyle: 'classic',
    bgmId: 'detective',
    bgmVolume: 0.11,
    bgmDucking: true,
    boilEnabled: true,
    includeIntro: true,
    includeOutro: true,
    outroText: 'ODLOTek • kolejne historie już wkrótce',
    demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes: [
      makeShot({
        id: 'mma-gym-01-hook',
        text: 'Mój kumpel Maks poszedł na pierwszy trening MMA z jednym planem: przeżyć rozgrzewkę i nie umrzeć ze wstydu.',
        voiceNote: 'Szybko, z lekkim humorem — mocny hak do kamery.',
        background: 'solid-cyan',
        camera: 'punch-zoom',
        emotion: 'shock',
        armPose: 'wave',
        speakerSlot: 'closeup-center',
        speakerScale: 1.04,
        bannerText: 'MMA • PIERWSZY DZWONEK',
        sfx: [cue('mma-gym-sfx-01', 'drama', 'start', 0.25)],
      }),
      makeShot({
        id: 'mma-gym-02-rule',
        speakerId: 'mma-trenerka-nela',
        text: 'Dzisiaj nie walczymy o ego. Dzisiaj uczymy się nie panikować.',
        voiceNote: 'Spokojnie, pewnie i bez krzyku — trenerka ustawia ton całej historii.',
        background: 'room-mma-gym',
        camera: 'slow-zoom',
        emotion: 'serious',
        armPose: 'point',
        speakerSlot: 'left',
        speakerScale: 0.9,
        extras: [cast('mma-maks', 'right', 'awkward', 'guard', true, 0.89)],
        sfx: [cue('mma-gym-sfx-02', 'ding', 'start', 0.19)],
      }),
      makeShot({
        id: 'mma-gym-03-partner',
        text: 'Brzmiało mądrze, dopóki Maks zobaczył partnera. Dawid wyglądał, jakby otwierał słoiki bez odkręcania zakrętki.',
        voiceNote: 'Rozbawiona obserwacja. Zostaw pauzę przed porównaniem do słoika.',
        background: 'room-mma-gym',
        camera: 'pan-right',
        emotion: 'ironic',
        armPose: 'shrug',
        speakerSlot: 'peek-left',
        speakerScale: 0.52,
        extras: [cast('mma-maks', 'left', 'panic', 'guard', false, 0.91), cast('mma-dawid', 'right', 'chad', 'guard', true, 0.96)],
        overlay: 'vignette',
      }),
      makeShot({
        id: 'mma-gym-04-light-sparring',
        speakerId: 'mma-dawid',
        text: 'Spokojnie. To tylko lekki sparing.',
        voiceNote: 'Ciepło i rzeczowo; Dawid ma być dużym, ale bezpiecznym partnerem.',
        background: 'room-mma-gym',
        camera: 'punch-zoom',
        emotion: 'smile',
        armPose: 'guard',
        speakerSlot: 'right',
        speakerFlipX: true,
        speakerScale: 0.95,
        extras: [cast('mma-maks', 'left', 'panic', 'guard', false, 0.88)],
        pauseAfterSec: 0.28,
      }),
      makeShot({
        id: 'mma-gym-05-first-bell',
        text: 'Dzwonek. Maks zrobił trzy kroki w tył i prawie sam wyszedł z maty.',
        voiceNote: 'Przyspiesz „trzy kroki”, potem zrób krótką pauzę na puentę.',
        background: 'room-mma-gym',
        camera: 'micro-shake',
        emotion: 'panic',
        armPose: 'both-up',
        speakerSlot: 'peek-left',
        speakerScale: 0.5,
        extras: [cast('mma-maks', 'left', 'panic', 'both-up', false, 0.9), cast('mma-dawid', 'right', 'serious', 'guard', true, 0.94)],
        overlay: 'speed-lines',
        sfx: [cue('mma-gym-sfx-05', 'ding', 'start', 0.24), cue('mma-gym-sfx-05b', 'whoosh', 'end', 0.2)],
      }),
      makeShot({
        id: 'mma-gym-06-breath',
        speakerId: 'mma-trenerka-nela',
        text: 'Stój. Broda niżej, ręce wyżej. I oddychaj.',
        voiceNote: 'Trzy krótkie, spokojne komendy. Każda ma dostać swój oddech.',
        background: 'room-mma-gym',
        camera: 'static',
        emotion: 'serious',
        armPose: 'point',
        speakerSlot: 'left',
        speakerScale: 0.87,
        extras: [cast('mma-maks', 'right', 'serious', 'guard', true, 0.9)],
        muteBgm: true,
      }),
      makeShot({
        id: 'mma-gym-07-first-block',
        text: 'Maks przestał machać rękami. Zrobił krok w bok, zasłonił się i nagle sala zrobiła się dużo większa.',
        voiceNote: 'Coraz spokojniej. To jest moment, w którym widz ma zobaczyć zmianę, nie „cios”.',
        background: 'room-mma-gym',
        camera: 'pan-left',
        emotion: 'serious',
        armPose: 'guard',
        speakerSlot: 'peek-left',
        speakerScale: 0.5,
        extras: [cast('mma-maks', 'left', 'serious', 'guard', false, 0.92), cast('mma-dawid', 'right', 'serious', 'jab', true, 0.93)],
        overlay: 'none',
        sfx: [cue('mma-gym-sfx-07', 'whoosh', 'mid', 0.16)],
      }),
      makeShot({
        id: 'mma-gym-08-touch',
        text: 'Potem dotknął Dawida prostym w rękawicę. Lekko. Czysto. W sam raz.',
        voiceNote: 'Z satysfakcją, ale bez agresji — trzy krótkie akcenty na końcu.',
        background: 'room-mma-gym',
        camera: 'slow-zoom',
        emotion: 'chad',
        armPose: 'jab',
        speakerSlot: 'peek-left',
        speakerScale: 0.48,
        extras: [cast('mma-maks', 'left', 'chad', 'jab', false, 0.91), cast('mma-dawid', 'right', 'smile', 'guard', true, 0.93)],
        sfx: [cue('mma-gym-sfx-08', 'slap', 'mid', 0.17)],
      }),
      makeShot({
        id: 'mma-gym-09-lesson',
        speakerId: 'mma-dawid',
        text: 'No. Teraz się uczysz, a nie uciekasz.',
        voiceNote: 'Z uznaniem. To ma brzmieć jak wsparcie od partnera, nie przechwałka.',
        background: 'room-mma-gym',
        camera: 'zoom-out',
        emotion: 'smile',
        armPose: 'wave',
        speakerSlot: 'right',
        speakerFlipX: true,
        speakerScale: 0.94,
        extras: [cast('mma-maks', 'left', 'smile', 'guard', false, 0.9)],
      }),
      makeShot({
        id: 'mma-gym-10-second-training',
        text: 'Po treningu Maks dostał tylko jedną odznakę: „Wróć jutro”. I pierwszy raz serio chciał ją zaliczyć.',
        voiceNote: 'Ciepła puenta. Nie przyspieszaj ostatniego zdania.',
        background: 'room-mma-gym',
        camera: 'slow-zoom',
        emotion: 'smile',
        armPose: 'wave',
        speakerSlot: 'peek-left',
        speakerScale: 0.5,
        extras: [cast('mma-maks', 'center', 'smile', 'guard', false, 0.94), cast('mma-trenerka-nela', 'right', 'smile', 'wave', true, 0.79)],
        sfx: [cue('mma-gym-sfx-10', 'tada', 'end', 0.22)],
        pauseAfterSec: 0.5,
      }),
    ],
  };
}

/**
 * Deliberately tiny vertical Short: one flat colour, one door, and a friendly eight-legged tenant.
 * There is no room set or furniture by design.
 */
export function createPajaczekWspollokatorEpisode(): Episode {
  return {
    id: SPIDER_SHORT_EPISODE_ID,
    title: 'Pajączek i drzwi',
    description: 'Krótki, prosty Short o najmniejszym współlokatorze. Jedyny element scenografii to drzwi na jednolitym tle.',
    aspectRatio: '9:16',
    subtitleStyle: 'shorts-pop',
    bgmId: 'elevator',
    bgmVolume: 0.12,
    bgmDucking: true,
    boilEnabled: true,
    includeIntro: false,
    includeOutro: false,
    outroText: '',
    demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes: [
      makeShot({
        id: 'spider-01-hook',
        text: 'Najgroźniejszy współlokator? Pajączek. Mały jak przecinek.',
        voiceNote: 'Krótko, konspiracyjnie. Pauza przed „Pajączek”.',
        background: 'solid-purple',
        camera: 'punch-zoom',
        emotion: 'suspicious',
        armPose: 'point',
        speakerSlot: 'closeup-center',
        speakerScale: 1.02,
        bannerText: 'NOWY WSPÓŁLOKATOR',
        sfx: [cue('spider-sfx-01', 'drama', 'start', 0.18)],
        pauseAfterSec: 0.12,
      }),
      makeShot({
        id: 'spider-02-door',
        text: 'Zobaczyłem go przy drzwiach i od razu ustaliliśmy zasady.',
        voiceNote: 'Normalnie, jak w relacji o poważnym spotkaniu lokatorów.',
        background: 'room-spider-door',
        camera: 'slow-zoom',
        emotion: 'serious',
        armPose: 'point',
        speakerSlot: 'left',
        speakerScale: 0.83,
        extras: [cast('pajaczek-mietek', 'peek-right', 'chill', 'rest', true, 0.68)],
      }),
      makeShot({
        id: 'spider-03-rules',
        text: 'Ty nie wchodzisz do mojego pokoju. Ja nie wchodzę do twojego kąta.',
        voiceNote: 'Rzeczowo i bardzo poważnie, jak regulamin budynku.',
        background: 'room-spider-door',
        camera: 'static',
        emotion: 'serious',
        armPose: 'point',
        speakerSlot: 'left',
        speakerScale: 0.82,
        extras: [cast('pajaczek-mietek', 'right', 'serious', 'rest', true, 0.66)],
      }),
      makeShot({
        id: 'spider-04-stare',
        text: 'Pajączek spojrzał na mnie osiem razy. Czyli negocjacje zakończone.',
        voiceNote: 'Sucha puenta. Wypowiedz „osiem razy” odrobinę wolniej.',
        background: 'room-spider-door',
        camera: 'punch-zoom',
        emotion: 'awkward',
        armPose: 'shrug',
        speakerSlot: 'peek-left',
        speakerScale: 0.5,
        extras: [cast('pajaczek-mietek', 'center', 'serious', 'rest', false, 0.82)],
        sfx: [cue('spider-sfx-04', 'ping', 'end', 0.2)],
      }),
      makeShot({
        id: 'spider-05-other-side',
        text: 'Otwieram drzwi. A on już jest po drugiej stronie.',
        voiceNote: 'Najpierw cisza, potem szybkie „A on już…”.',
        background: 'room-spider-door',
        camera: 'micro-shake',
        emotion: 'shock',
        armPose: 'both-up',
        speakerSlot: 'left',
        speakerScale: 0.83,
        extras: [cast('pajaczek-mietek', 'right', 'chad', 'rest', true, 0.72)],
        overlay: 'speed-lines',
        sfx: [cue('spider-sfx-05', 'whoosh', 'mid', 0.25)],
      }),
      makeShot({
        id: 'spider-06-rent',
        text: 'Nie wiem, jak przeszedł. Wiem tylko, że teraz płacę mu czynsz w muchach.',
        voiceNote: 'Luźno, z uśmiechem — ostatnie słowo ma być czytelną puentą.',
        background: 'room-spider-door',
        camera: 'zoom-out',
        emotion: 'ironic',
        armPose: 'wave',
        speakerSlot: 'left',
        speakerScale: 0.82,
        extras: [cast('pajaczek-mietek', 'right', 'chad', 'rest', true, 0.7)],
        sfx: [cue('spider-sfx-06', 'tada', 'end', 0.18)],
        pauseAfterSec: 0.55,
      }),
    ],
  };
}
