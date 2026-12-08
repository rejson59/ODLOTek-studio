import { cloneVoicePreset } from './presets';
import type {
  ArmPose,
  BackgroundId,
  CameraMove,
  Emotion,
  Episode,
  OverlayEffect,
  Scene,
  SceneCastMember,
  SceneProp,
  SfxCue,
  StageSlot,
} from '../types/studio';

/** Source id in the private stories inbox. This is not a generic AI story template. */
export const MMA_NA_AUTOBUS_STORY_ID = '494fcf4c-4638-4c44-a9ac-6948f67350b9';

export function hasProducedStoryEpisode(storyId: string): boolean {
  return storyId === MMA_NA_AUTOBUS_STORY_ID;
}

type MmaShot = {
  id: string;
  text: string;
  direction: string;
  delivery: string;
  background: BackgroundId;
  camera: CameraMove;
  overlay?: OverlayEffect;
  emotion?: Emotion;
  armPose?: ArmPose;
  speakerSlot?: StageSlot;
  speakerScale?: number;
  speakerFlipX?: boolean;
  extras?: SceneCastMember[];
  prop?: SceneProp;
  sfx?: SfxCue[];
  pauseAfterSec?: number;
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

const shotDuration = (text: string) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(3.1, Math.min(13, Number((words / 2.65 + 0.95).toFixed(1))));
};

const makeShot = (shot: MmaShot): Scene => ({
  id: shot.id,
  speakerId: 'odlotek',
  text: shot.text,
  emotion: shot.emotion ?? 'chill',
  armPose: shot.armPose ?? 'rest',
  speakerSlot: shot.speakerSlot ?? 'peek-left',
  speakerFlipX: shot.speakerFlipX ?? false,
  speakerScale: shot.speakerScale ?? 0.48,
  extras: shot.extras ?? [],
  background: shot.background,
  camera: shot.camera,
  overlay: shot.overlay ?? 'none',
  ...(shot.prop ? { prop: shot.prop } : {}),
  sfx: shot.sfx ?? [],
  durationSec: shotDuration(shot.text),
  pauseAfterSec: shot.pauseAfterSec ?? 0.16,
  voiceEffects: cloneVoicePreset('clean'),
  // The creator's production notes stay verbatim on every split beat, never replaced by generated script text.
  voiceNote: shot.delivery,
  collabNote: shot.direction,
});

const SOURCE = {
  one: {
    direction: '[SCENA 1: Intro – postać ODLOTka i w tle postać ziomka z podbitym okiem i przekrzywioną koroną z kartonu po piwie tyskim na głowie]',
    delivery: '(Mówisz konspiracyjnym, lekko zszokowanym tonem)',
  },
  two: {
    direction: '[SCENA 2: Wnętrze pustego nocnego autobusu, postać śpi z głową przyklejoną do szyby]',
    delivery: '(Spokojnie, narracyjnie)',
  },
  three: {
    direction: '[SCENA 3: Zbliżenie na tył autobusu – grupka żuli stoi w idealnym kółku, w środku dym i kurz jak w kreskówce]',
    delivery: '(Przyspieszasz, ton pełen niedowierzania)',
  },
  four: {
    direction: '[SCENA 4: Menele odwracają głowy w stronę bohatera, wskazują na niego palcami, zaciągają go za bluzę do środka]',
    delivery: '(Dramatycznie, z lekką paniką)',
  },
  five: {
    direction: '[SCENA 5: Postać w gardzie bokserskiej naprzeciwko wkurzonego kierowcy w czapce z daszkiem]',
    delivery: '(Dynamicznie, jak komentator sportowy)',
  },
  six: {
    direction: '[SCENA 6: Cisza w autobusie, menele klękają, jeden z nich uroczyście nakłada mu na głowę karton po czteropaku Tyskiego]',
    delivery: '(Podniosły, patetyczny głos – jak na koronacji króla)',
  },
  seven: {
    direction: '[SCENA 7: Postać w kartonowej koronie siedzi w budce z kebabem otoczona świtą meneli, każdy trzyma gigantyczne rollo]',
    delivery: '(Normalny, luźny ton na puentę)',
  },
} as const;

/**
 * Exact production treatment for the creator-submitted "MMA na autobusie" script.
 * Spoken words are only split at the original sentence boundaries; nothing is rewritten or added.
 */
export function createMmaNaAutobusEpisode(): Episode {
  return {
    id: 'ep-mma-autobus',
    title: 'MMA na autobusie',
    description: 'MMA na autobusie',
    aspectRatio: '16:9',
    subtitleStyle: 'classic',
    bgmId: 'detective',
    bgmVolume: 0.12,
    bgmDucking: true,
    boilEnabled: true,
    includeIntro: true,
    includeOutro: true,
    outroText: 'Wyślij swoją historię: odlotek.vercel.app',
    demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes: [
      // SCENA 1 — three fast opening beats: host, rule, then the crown reveal.
      makeShot({
        id: 'mma01-hook',
        text: 'Słuchajcie, Załoga.',
        ...SOURCE.one,
        background: 'solid-cyan',
        camera: 'punch-zoom',
        emotion: 'shock',
        armPose: 'wave',
        speakerSlot: 'peek-left',
        speakerScale: 0.48,
        extras: [cast('mma-ziomek', 'right', 'chad', 'rest', true, 0.91)],
        prop: { id: 'kartonowa-korona', x: 0.77, y: 0.31, scale: 0.67, rotation: 8, stickerOutline: true, anchor: 'free' },
        sfx: [cue('mma-sfx-01', 'drama', 'start', 0.3)],
      }),
      makeShot({
        id: 'mma02-rule',
        text: 'Pamiętacie tę zasadę, żeby nigdy, ale to przenigdy nie zasypiać w nocnym autobusie?',
        ...SOURCE.one,
        background: 'room-bus-night',
        camera: 'pan-right',
        overlay: 'vignette',
        emotion: 'serious',
        armPose: 'point',
        speakerSlot: 'peek-left',
        speakerScale: 0.48,
        extras: [cast('mma-ziomek', 'right', 'sick', 'rest', true, 0.85)],
      }),
      makeShot({
        id: 'mma03-monarch',
        text: 'Mój ziomek o niej zapomniał i przez przypadek został monarchą.',
        ...SOURCE.one,
        background: 'room-bus-night',
        camera: 'zoom-out',
        overlay: 'spotlight',
        emotion: 'chad',
        armPose: 'shrug',
        extras: [cast('mma-ziomek', 'center', 'chad', 'rest', false, 1.0)],
        prop: { id: 'kartonowa-korona', x: 0.5, y: 0.24, scale: 0.74, rotation: -4, stickerOutline: true, anchor: 'free' },
        sfx: [cue('mma-sfx-03', 'tada', 'end', 0.28)],
        pauseAfterSec: 0.28,
      }),

      // SCENA 2 — wake-up gets four distinct visual beats instead of one static shot.
      makeShot({
        id: 'mma04-impreza',
        text: 'Wracał sobie chłop z grubej imprezy.',
        ...SOURCE.two,
        background: 'room-bus-night',
        camera: 'pan-left',
        overlay: 'flashback',
        emotion: 'chill',
        armPose: 'rest',
        extras: [cast('mma-ziomek', 'center', 'chill', 'rest', false, 0.94)],
      }),
      makeShot({
        id: 'mma05-odpływa',
        text: 'Zmęczenie weszło za mocno, oczy się zamknęły i odpłynął.',
        ...SOURCE.two,
        background: 'room-bus-morning',
        camera: 'slow-zoom',
        overlay: 'vignette',
        emotion: 'sick',
        armPose: 'rest',
        extras: [cast('mma-ziomek', 'center', 'sick', 'rest', false, 0.98)],
        sfx: [cue('mma-sfx-05', 'whoosh', 'end', 0.22)],
      }),
      makeShot({
        id: 'mma06-zegarek',
        text: 'Budzi się – patrzy na zegarek, dochodzi szósta rano.',
        ...SOURCE.two,
        background: 'room-bus-morning',
        camera: 'punch-zoom',
        emotion: 'shock',
        armPose: 'hold',
        speakerSlot: 'peek-left',
        speakerScale: 0.48,
        extras: [cast('mma-ziomek', 'closeup-right', 'shock', 'rest', true, 0.88)],
        prop: { id: 'zegarek', x: 0.46, y: 0.59, scale: 0.82, rotation: -8, stickerOutline: false, anchor: 'hand' },
        sfx: [cue('mma-sfx-06', 'ding', 'mid', 0.25)],
      }),
      makeShot({
        id: 'mma07-helikopter',
        text: 'W głowie helikopter, w ustach pustynia, a w autobusie… dziwnie głośno jak na poranny kurs.',
        ...SOURCE.two,
        background: 'room-bus-morning',
        camera: 'dutch-tilt',
        overlay: 'vignette',
        emotion: 'sick',
        armPose: 'facepalm',
        extras: [cast('mma-ziomek', 'center', 'sick', 'facepalm', false, 0.97)],
        sfx: [cue('mma-sfx-07', 'drama', 'end', 0.22)],
      }),

      // SCENA 3 — establish the ring, then give the fight and validators their own cuts.
      makeShot({
        id: 'mma08-ring',
        text: 'Rozgląda się, a na końcu pojazdu stoi ekipa lokalnych meneli, ustawiona w idealny okrąg – normalnie nielegalny Fight Club na kółkach.',
        ...SOURCE.three,
        background: 'room-bus-morning',
        camera: 'pan-right',
        overlay: 'fight-dust',
        emotion: 'suspicious',
        armPose: 'point',
        extras: [cast('mma-menel-1', 'center', 'angry', 'flex', false, 0.91), cast('mma-kierowca', 'right', 'angry', 'both-up', true, 0.9)],
        sfx: [cue('mma-sfx-08', 'drama', 'start', 0.32)],
      }),
      makeShot({
        id: 'mma09-bójka',
        text: 'A w samym środku tego kręgu… kierowca autobusu naparza się na gołe pięści z jednym z nich!',
        ...SOURCE.three,
        background: 'room-bus-morning',
        camera: 'punch-zoom',
        overlay: 'fight-dust',
        emotion: 'angry',
        armPose: 'both-up',
        extras: [cast('mma-menel-1', 'center', 'angry', 'flex', false, 0.99), cast('mma-kierowca', 'right', 'angry', 'both-up', true, 0.94)],
        sfx: [cue('mma-sfx-09a', 'slap', 'mid', 0.42), cue('mma-sfx-09b', 'whoosh', 'end', 0.31)],
      }),
      makeShot({
        id: 'mma10-kasowniki',
        text: 'Zero hamulców, pełen oktagon między kasownikami.',
        ...SOURCE.three,
        background: 'room-bus-morning',
        camera: 'shake',
        overlay: 'fight-dust',
        emotion: 'shock',
        armPose: 'shrug',
        extras: [cast('mma-menel-1', 'center', 'angry', 'flex', false, 0.97), cast('mma-kierowca', 'right', 'angry', 'both-up', true, 0.92)],
        sfx: [cue('mma-sfx-10', 'boom', 'end', 0.35)],
      }),

      // SCENA 4 — a reaction cut and a separate forced-entry cut give the ambush room to breathe.
      makeShot({
        id: 'mma11-namierzony',
        text: 'Ziomek tylko podniósł głowę, przetarł oczy, a oni od razu go namierzyli.',
        ...SOURCE.four,
        background: 'room-bus-morning',
        camera: 'micro-shake',
        overlay: 'red-alert',
        emotion: 'panic',
        armPose: 'both-up',
        extras: [cast('mma-ziomek', 'center', 'panic', 'facepalm', false, 0.99), cast('mma-menel-1', 'right', 'serious', 'point', true, 0.92)],
        sfx: [cue('mma-sfx-11', 'ping', 'mid', 0.26)],
      }),
      makeShot({
        id: 'mma12-do-pętli',
        text: 'Zanim zdążył powiedzieć „przepraszam, ja tylko do pętli”, złapali go za fraki i wrzucili w sam środek tego ringu!',
        ...SOURCE.four,
        background: 'room-bus-morning',
        camera: 'pan-right',
        overlay: 'red-alert',
        emotion: 'panic',
        armPose: 'both-up',
        extras: [cast('mma-ziomek', 'center', 'panic', 'both-up', false, 1.0), cast('mma-kierowca', 'right', 'serious', 'point', true, 0.92)],
        sfx: [cue('mma-sfx-12', 'whoosh', 'end', 0.48)],
      }),

      // SCENA 5 — five fast cuts make the exchange play as action rather than a single illustrated frame.
      makeShot({
        id: 'mma13-brak-odwrotu',
        text: 'Nie było odwrotu – albo bijesz, albo cię skasują razem z biletem.',
        ...SOURCE.five,
        background: 'room-bus-morning',
        camera: 'dutch-tilt',
        overlay: 'red-alert',
        emotion: 'serious',
        armPose: 'shrug',
        extras: [cast('mma-ziomek', 'center', 'panic', 'both-up', false, 0.99), cast('mma-kierowca', 'right', 'angry', 'both-up', true, 0.9)],
        prop: { id: 'bilet-ulgowy', x: 0.76, y: 0.43, scale: 0.69, rotation: -11, stickerOutline: true, anchor: 'free' },
        sfx: [cue('mma-sfx-13', 'drama', 'start', 0.3)],
      }),
      makeShot({
        id: 'mma14-tryb-przetrwania',
        text: 'No to ziomek odpala tryb przetrwania, wchodzi w wymianę z kierowcą…',
        ...SOURCE.five,
        background: 'room-bus-morning',
        camera: 'punch-zoom',
        overlay: 'fight-dust',
        emotion: 'chad',
        armPose: 'flex',
        extras: [cast('mma-ziomek', 'center', 'chad', 'flex', false, 1.02), cast('mma-kierowca', 'right', 'angry', 'both-up', true, 0.94)],
        sfx: [cue('mma-sfx-14', 'whoosh', 'mid', 0.38)],
      }),
      makeShot({
        id: 'mma15-lewy-prawy',
        text: 'lewy, prawy, unik przed kasownikiem i BUM!',
        ...SOURCE.five,
        background: 'room-bus-morning',
        camera: 'shake',
        overlay: 'fight-dust',
        emotion: 'chad',
        armPose: 'flex',
        extras: [cast('mma-ziomek', 'center', 'chad', 'flex', false, 1.04), cast('mma-kierowca', 'right', 'angry', 'both-up', true, 0.95)],
        sfx: [cue('mma-sfx-15a', 'slap', 'start', 0.5), cue('mma-sfx-15b', 'boom', 'end', 0.6)],
        pauseAfterSec: 0.24,
      }),
      makeShot({
        id: 'mma16-nokaut',
        text: 'Czysty nokaut!',
        ...SOURCE.five,
        background: 'room-bus-morning',
        camera: 'flash-invert',
        overlay: 'speed-lines',
        emotion: 'chad',
        armPose: 'both-up',
        extras: [cast('mma-ziomek', 'center', 'chad', 'flex', false, 1.04), cast('mma-kierowca', 'right', 'sick', 'rest', true, 0.88)],
        sfx: [cue('mma-sfx-16', 'boom', 'start', 0.62)],
        pauseAfterSec: 0.36,
      }),
      makeShot({
        id: 'mma17-bilet-po-kontroli',
        text: 'Kierowca leży na podłodze jak bilet ulgowy po kontroli.',
        ...SOURCE.five,
        background: 'room-bus-morning',
        camera: 'zoom-out',
        emotion: 'deadpan',
        armPose: 'shrug',
        extras: [cast('mma-ziomek', 'center', 'chad', 'rest', false, 0.96), cast('mma-kierowca', 'right', 'sick', 'rest', true, 0.75)],
        prop: { id: 'bilet-ulgowy', x: 0.52, y: 0.74, scale: 0.87, rotation: 7, stickerOutline: false, anchor: 'surface' },
        sfx: [cue('mma-sfx-17', 'trombone', 'end', 0.25)],
        pauseAfterSec: 0.34,
      }),

      // SCENA 6 — pause, ceremony, then title-card reveal.
      makeShot({
        id: 'mma18-cisza',
        text: 'W autobusie zapadła absolutna cisza.',
        ...SOURCE.six,
        background: 'room-bus-morning',
        camera: 'static',
        overlay: 'spotlight',
        emotion: 'serious',
        armPose: 'rest',
        extras: [cast('mma-ziomek', 'center', 'shock', 'rest', false, 0.97), cast('mma-menel-1', 'right', 'serious', 'rest', true, 0.82)],
        sfx: [cue('mma-sfx-18', 'crickets', 'start', 0.22)],
        pauseAfterSec: 0.42,
      }),
      makeShot({
        id: 'mma19-koronacja',
        text: 'Nagle cała ekipa żuli podchodzi, kłania się w pas i z pełną powagą zakłada mu na głowę koronę… zrobioną z rozdartego kartonu po Tyskim.',
        ...SOURCE.six,
        background: 'room-bus-morning',
        camera: 'zoom-out',
        overlay: 'spotlight',
        emotion: 'chad',
        armPose: 'both-up',
        extras: [cast('mma-ziomek', 'center', 'chad', 'both-up', false, 1.03), cast('mma-menel-1', 'right', 'serious', 'shrug', true, 0.86)],
        prop: { id: 'kartonowa-korona', x: 0.5, y: 0.25, scale: 0.76, rotation: 0, stickerOutline: true, anchor: 'free' },
        sfx: [cue('mma-sfx-19', 'tada', 'end', 0.38)],
      }),
      makeShot({
        id: 'mma20-król',
        text: 'Ogłosili go swoim nowym królem.',
        ...SOURCE.six,
        background: 'solid-cyan',
        camera: 'punch-zoom',
        overlay: 'spotlight',
        emotion: 'chad',
        armPose: 'wave',
        speakerSlot: 'peek-left',
        speakerScale: 0.48,
        extras: [cast('mma-ziomek', 'right', 'chad', 'both-up', true, 0.98)],
        prop: { id: 'kartonowa-korona', x: 0.75, y: 0.27, scale: 0.69, rotation: 6, stickerOutline: true, anchor: 'free' },
        sfx: [cue('mma-sfx-20', 'airhorn', 'end', 0.3)],
        pauseAfterSec: 0.3,
      }),

      // SCENA 7 — the epilogue gets a walk-up, meal reveal, final punchline and author credit.
      makeShot({
        id: 'mma21-władca',
        text: 'A jak wiadomo, każdy szanujący się władca musi zadbać o swój lud.',
        ...SOURCE.seven,
        background: 'room-sushi-street',
        camera: 'pan-right',
        emotion: 'chad',
        armPose: 'point',
        speakerSlot: 'peek-left',
        speakerScale: 0.48,
        extras: [cast('mma-ziomek', 'right', 'chad', 'crossed', true, 0.88)],
      }),
      makeShot({
        id: 'mma22-rollo',
        text: 'Więc po południu całą świtą pomaszerowali prosto do Turka na mega rollo z ostrym.',
        ...SOURCE.seven,
        background: 'room-sushi-street',
        camera: 'pan-right',
        emotion: 'smile',
        armPose: 'hold',
        extras: [cast('mma-ziomek', 'center', 'chad', 'hold', false, 0.95), cast('mma-menel-1', 'right', 'smile', 'hold', true, 0.8)],
        prop: { id: 'kebab', x: 0.54, y: 0.67, scale: 0.9, rotation: -3, stickerOutline: false, anchor: 'free' },
        sfx: [cue('mma-sfx-22', 'ping', 'end', 0.28)],
      }),
      makeShot({
        id: 'mma23-szacunek',
        text: 'I tak właśnie zdobywa się szacunek na dzielni!',
        ...SOURCE.seven,
        background: 'room-sushi-street',
        camera: 'zoom-out',
        emotion: 'chad',
        armPose: 'wave',
        extras: [cast('mma-ziomek', 'center', 'chad', 'hold', false, 0.93), cast('mma-menel-1', 'right', 'smile', 'hold', true, 0.78)],
        prop: { id: 'kebab', x: 0.55, y: 0.67, scale: 0.86, rotation: -3, stickerOutline: false, anchor: 'free' },
        sfx: [cue('mma-sfx-23', 'tada', 'end', 0.26)],
        pauseAfterSec: 0.28,
      }),
      makeShot({
        id: 'mma24-dzięki',
        text: 'Pozdrawiam Jajasamuraja2137 i dzięki za pomysł!',
        ...SOURCE.seven,
        background: 'solid-cyan',
        camera: 'slow-zoom',
        emotion: 'smile',
        armPose: 'wave',
        speakerSlot: 'peek-left',
        speakerScale: 0.48,
        sfx: [cue('mma-sfx-24', 'ping', 'end', 0.24)],
        pauseAfterSec: 0.58,
      }),
    ],
  };
}

/** Returns the authored production only for its exact private inbox story id. */
export function getProducedStoryEpisode(storyId: string): Episode | null {
  return storyId === MMA_NA_AUTOBUS_STORY_ID ? createMmaNaAutobusEpisode() : null;
}
