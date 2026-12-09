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

/** Private inbox source IDs: these authored productions are always tied to their real submitted stories. */
export const MMA_ZULI_AUTOBUS_STORY_ID = '494fcf4c-4638-4c44-a9ac-6948f67350b9';
export const PAJACZEK_LOPATA_STORY_ID = '60a4d73c-36bd-4dc7-9fa2-42fe20698076';
export const MMA_ZULI_AUTOBUS_EPISODE_ID = 'ep-mma-zuli-w-autobusie';
export const PAJACZEK_LOPATA_EPISODE_ID = 'ep-pajaczek-lopata';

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

const shotDuration = (text: string, min = 2.35, max = 13) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(min, Math.min(max, Number((words / 2.65 + 0.82).toFixed(2))));
};

const cast = (
  characterId: string,
  slot: StageSlot,
  emotion: Emotion,
  armPose: ArmPose,
  flipX: boolean,
  scale: number
): SceneCastMember => ({ characterId, slot, emotion, armPose, flipX, scale });

const cue = (id: string, sfxId: SfxCue['sfxId'], at: SfxCue['at'], volume: number): SfxCue => ({ id, sfxId, at, volume });

type AuthoredShot = {
  id: string;
  text: string;
  voiceNote: string;
  background: BackgroundId;
  camera: CameraMove;
  speakerId?: string;
  emotion?: Emotion;
  armPose?: ArmPose;
  speakerSlot?: StageSlot;
  speakerFlipX?: boolean;
  speakerScale?: number;
  extras?: SceneCastMember[];
  overlay?: OverlayEffect;
  prop?: Scene['prop'];
  sfx?: SfxCue[];
  bannerText?: string;
  pauseAfterSec?: number;
  voiceEffects?: VoiceEffectSettings;
  muteBgm?: boolean;
};

const makeShot = (shot: AuthoredShot): Scene => ({
  id: shot.id,
  speakerId: shot.speakerId ?? 'odlotek',
  text: shot.text,
  emotion: shot.emotion ?? 'chill',
  armPose: shot.armPose ?? 'rest',
  speakerSlot: shot.speakerSlot ?? 'peek-left',
  speakerFlipX: shot.speakerFlipX ?? false,
  speakerScale: shot.speakerScale ?? 0.5,
  extras: shot.extras ?? [],
  background: shot.background,
  camera: shot.camera,
  overlay: shot.overlay ?? 'none',
  ...(shot.prop ? { prop: shot.prop } : {}),
  sfx: shot.sfx ?? [],
  durationSec: shotDuration(shot.text),
  pauseAfterSec: shot.pauseAfterSec ?? 0.16,
  voiceEffects: shot.voiceEffects ?? cleanVoice(),
  voiceNote: shot.voiceNote,
  ...(shot.bannerText ? { bannerText: shot.bannerText } : {}),
  ...(shot.muteBgm ? { muteBgm: true } : {}),
});

/**
 * New visual production of the actual inbox story "MMA żuli w autobusie".
 * Narration is only separated at submitted sentence boundaries: no substitute plot or invented dialogue.
 */
export function createMmaZuliAutobusEpisode(): Episode {
  return {
    id: MMA_ZULI_AUTOBUS_EPISODE_ID,
    title: 'MMA żuli w autobusie',
    description: 'Z życia wzięta • zgłoszenie Jajasamuraja2137. Autorska historia z listy zgłoszeń, zrealizowana od nowa w jednym spójnym autobusie 2D.',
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
      makeShot({
        id: 'mma-zuli-01-intro',
        text: 'Słuchajcie, Załoga.',
        voiceNote: 'Konspiracyjnie i lekko zszokowanym tonem — bez dopowiadania tekstu.',
        background: 'solid-cyan',
        camera: 'punch-zoom',
        emotion: 'shock', armPose: 'wave', speakerSlot: 'closeup-center', speakerScale: 1.02,
        bannerText: 'HISTORIA WIDZA • MMA W AUTOBUSIE',
        sfx: [cue('mma-zuli-sfx-01', 'drama', 'start', 0.28)],
      }),
      makeShot({
        id: 'mma-zuli-02-rule',
        text: 'Pamiętacie tę zasadę, żeby nigdy, ale to przenigdy nie zasypiać w nocnym autobusie?',
        voiceNote: 'Konspiracyjnie; zaakcentuj „przenigdy”.',
        background: 'room-bus-night',
        camera: 'pan-right',
        emotion: 'serious', armPose: 'point', speakerSlot: 'peek-left', speakerScale: 0.5,
        extras: [cast('mma-spioch', 'right', 'deadpan', 'rest', true, 0.84)],
        overlay: 'vignette',
      }),
      makeShot({
        id: 'mma-zuli-03-monarch',
        text: 'Mój ziomek o niej zapomniał i przez przypadek został monarchą.',
        voiceNote: 'Z lekkim niedowierzaniem. Zostaw pauzę przed „monarchą”.',
        background: 'room-bus-night',
        camera: 'zoom-out',
        emotion: 'chad', armPose: 'shrug', speakerSlot: 'peek-left', speakerScale: 0.5,
        extras: [cast('mma-spioch-korona', 'right', 'chad', 'rest', true, 0.9)],
        overlay: 'spotlight', sfx: [cue('mma-zuli-sfx-03', 'tada', 'end', 0.24)],
        pauseAfterSec: 0.26,
      }),
      makeShot({
        id: 'mma-zuli-04-sleep',
        text: 'Wracał sobie chłop z grubej imprezy. Zmęczenie weszło za mocno, oczy się zamknęły i odpłynął.',
        voiceNote: 'Spokojnie, narracyjnie. Nie dodawaj własnych żartów między zdaniami.',
        background: 'room-bus-night',
        camera: 'slow-zoom',
        emotion: 'chill', armPose: 'rest', speakerSlot: 'peek-left', speakerScale: 0.5,
        extras: [cast('mma-spioch', 'right', 'deadpan', 'rest', true, 0.82)],
        overlay: 'vignette', sfx: [cue('mma-zuli-sfx-04', 'whoosh', 'end', 0.18)],
      }),
      makeShot({
        id: 'mma-zuli-05-wakeup',
        text: 'Budzi się – patrzy na zegarek, dochodzi szósta rano. W głowie helikopter, w ustach pustynia, a w autobusie… dziwnie głośno jak na poranny kurs.',
        voiceNote: 'Najpierw zdziwienie, potem narastająca dezorientacja.',
        background: 'room-bus-morning',
        camera: 'dutch-tilt',
        emotion: 'sick', armPose: 'facepalm', speakerSlot: 'peek-left', speakerScale: 0.5,
        extras: [cast('mma-spioch', 'center', 'sick', 'facepalm', false, 0.94)],
        overlay: 'vignette', sfx: [cue('mma-zuli-sfx-05', 'ding', 'start', 0.22)],
      }),
      makeShot({
        id: 'mma-zuli-06-circle',
        text: 'Rozgląda się, a na końcu pojazdu stoi ekipa lokalnych meneli, ustawiona w idealny okrąg – normalnie nielegalny Fight Club na kółkach.',
        voiceNote: 'Przyspiesz, ton pełen niedowierzania.',
        background: 'room-bus-morning',
        camera: 'pan-right',
        emotion: 'suspicious', armPose: 'point', speakerSlot: 'peek-left', speakerScale: 0.5,
        extras: [cast('mma-typ-z-kregu', 'center', 'angry', 'guard', false, 0.92), cast('mma-kierowca-nocny', 'right', 'angry', 'guard', true, 0.88)],
        overlay: 'fight-dust', sfx: [cue('mma-zuli-sfx-06', 'drama', 'start', 0.3)],
      }),
      makeShot({
        id: 'mma-zuli-07-driver',
        text: 'A w samym środku tego kręgu… kierowca autobusu naparza się na gołe pięści z jednym z nich! Zero hamulców, pełen oktagon między kasownikami.',
        voiceNote: 'Dynamicznie, jak komentator sportowy.',
        background: 'room-bus-morning',
        camera: 'punch-zoom',
        emotion: 'shock', armPose: 'both-up', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-typ-z-kregu', 'left', 'angry', 'jab', false, 0.92), cast('mma-kierowca-nocny', 'right', 'angry', 'guard', true, 0.9)],
        overlay: 'fight-dust', sfx: [cue('mma-zuli-sfx-07', 'slap', 'mid', 0.33), cue('mma-zuli-sfx-07b', 'boom', 'end', 0.27)],
      }),
      makeShot({
        id: 'mma-zuli-08-target',
        text: 'Ziomek tylko podniósł głowę, przetarł oczy, a oni od razu go namierzyli.',
        voiceNote: 'Dramatycznie, z lekką paniką.',
        background: 'room-bus-morning',
        camera: 'micro-shake',
        emotion: 'panic', armPose: 'both-up', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch', 'center', 'panic', 'facepalm', false, 0.96), cast('mma-typ-z-kregu', 'right', 'serious', 'point', true, 0.86)],
        overlay: 'red-alert', sfx: [cue('mma-zuli-sfx-08', 'ping', 'mid', 0.22)],
      }),
      makeShot({
        id: 'mma-zuli-09-ring',
        text: 'Zanim zdążył powiedzieć „przepraszam, ja tylko do pętli”, złapali go za fraki i wrzucili w sam środek tego ringu!',
        voiceNote: 'Dramatycznie, ale czytelnie — pauza po cytacie.',
        background: 'room-bus-morning',
        camera: 'pan-right',
        emotion: 'panic', armPose: 'both-up', speakerSlot: 'peek-left', speakerScale: 0.5,
        extras: [cast('mma-spioch', 'center', 'panic', 'both-up', false, 0.98), cast('mma-typ-z-kregu', 'right', 'serious', 'point', true, 0.9)],
        overlay: 'red-alert', sfx: [cue('mma-zuli-sfx-09', 'whoosh', 'end', 0.4)],
      }),
      makeShot({
        id: 'mma-zuli-10-survival',
        text: 'Nie było odwrotu – albo bijesz, albo cię skasują razem z biletem.',
        voiceNote: 'Szybko i nisko, jak komentator. Nie zmieniaj słów.',
        background: 'room-bus-morning',
        camera: 'slow-zoom',
        emotion: 'serious', armPose: 'guard', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch', 'left', 'serious', 'guard', false, 0.91), cast('mma-kierowca-nocny', 'right', 'angry', 'guard', true, 0.9)],
        overlay: 'fight-dust',
      }),
      makeShot({
        id: 'mma-zuli-11-knockout',
        text: 'No to ziomek odpala tryb przetrwania, wchodzi w wymianę z kierowcą… lewy, prawy, unik przed kasownikiem i BUM! Czysty nokaut! Kierowca leży na podłodze jak bilet ulgowy po kontroli.',
        voiceNote: 'Dynamicznie jak komentator sportowy; BUM ma być pojedynczym, mocnym akcentem.',
        background: 'room-bus-morning',
        camera: 'shake',
        emotion: 'angry', armPose: 'jab', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch', 'left', 'angry', 'jab', false, 0.94), cast('mma-kierowca-nocny', 'right', 'shock', 'guard', true, 0.88)],
        overlay: 'fight-dust', sfx: [cue('mma-zuli-sfx-11', 'boom', 'mid', 0.42)],
      }),
      makeShot({
        id: 'mma-zuli-12-silence',
        text: 'W autobusie zapadła absolutna cisza.',
        voiceNote: 'Powoli, całkowita cisza po zdaniu.',
        background: 'room-bus-morning',
        camera: 'static',
        emotion: 'awkward', armPose: 'rest', speakerSlot: 'peek-left', speakerScale: 0.47,
        extras: [cast('mma-spioch', 'center', 'shock', 'rest', false, 0.92), cast('mma-typ-z-kregu', 'right', 'serious', 'rest', true, 0.8)],
        muteBgm: true, sfx: [cue('mma-zuli-sfx-12', 'crickets', 'start', 0.17)], pauseAfterSec: 0.42,
      }),
      makeShot({
        id: 'mma-zuli-13-crown',
        text: 'Nagle cała ekipa żuli podchodzi, kłania się w pas i z pełną powagą zakłada mu na głowę koronę… zrobioną z rozdartego kartonu po Tyskim.',
        voiceNote: 'Podniośle, patetycznie — jak na koronacji króla.',
        background: 'room-bus-morning',
        camera: 'zoom-out',
        emotion: 'chad', armPose: 'both-up', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch-korona', 'center', 'chad', 'both-up', false, 1.0), cast('mma-typ-z-kregu', 'right', 'serious', 'both-up', true, 0.84)],
        overlay: 'spotlight', sfx: [cue('mma-zuli-sfx-13', 'tada', 'end', 0.34)],
      }),
      makeShot({
        id: 'mma-zuli-14-king',
        text: 'Ogłosili go swoim nowym królem.',
        voiceNote: 'Krótko i podniośle.',
        background: 'room-bus-morning',
        camera: 'punch-zoom',
        emotion: 'chad', armPose: 'wave', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch-korona', 'right', 'chad', 'both-up', true, 0.98)],
        overlay: 'spotlight', sfx: [cue('mma-zuli-sfx-14', 'airhorn', 'end', 0.24)],
      }),
      makeShot({
        id: 'mma-zuli-15-ruler',
        text: 'A jak wiadomo, każdy szanujący się władca musi zadbać o swój lud.',
        voiceNote: 'Normalny, luźny ton na puentę.',
        background: 'room-sushi-street',
        camera: 'pan-right',
        emotion: 'chad', armPose: 'point', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch-korona', 'right', 'chad', 'crossed', true, 0.88)],
      }),
      makeShot({
        id: 'mma-zuli-16-rollo',
        text: 'Więc po południu całą świtą pomaszerowali prosto do Turka na mega rollo z ostrym.',
        voiceNote: 'Luźno i z satysfakcją.',
        background: 'room-sushi-street',
        camera: 'pan-right',
        emotion: 'smile', armPose: 'hold', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch-korona', 'center', 'chad', 'hold', false, 0.94), cast('mma-typ-z-kregu', 'right', 'smile', 'hold', true, 0.8)],
        sfx: [cue('mma-zuli-sfx-16', 'ping', 'end', 0.22)],
      }),
      makeShot({
        id: 'mma-zuli-17-credit',
        text: 'I tak właśnie zdobywa się szacunek na dzielni! Pozdrawiam Jajasamuraja2137 i dzięki za pomysł!',
        voiceNote: 'Luźny finał, z wyraźnym podziękowaniem autorowi zgłoszenia.',
        background: 'room-sushi-street',
        camera: 'slow-zoom',
        emotion: 'smile', armPose: 'wave', speakerSlot: 'peek-left', speakerScale: 0.48,
        extras: [cast('mma-spioch-korona', 'right', 'chad', 'hold', true, 0.78)],
        sfx: [cue('mma-zuli-sfx-17', 'tada', 'end', 0.23)], pauseAfterSec: 0.58,
      }),
    ],
  };
}

/**
 * Literal short production of the current inbox story "Tajemniczy pajączek".
 * Set rule from the creator: plain colour, a single door and no furniture.
 */
export function createPajaczekLopataEpisode(): Episode {
  return {
    id: PAJACZEK_LOPATA_EPISODE_ID,
    title: 'Tajemniczy pajączek',
    description: 'Z życia wzięta • zgłoszenie @ODLOTek-yt. Krótki Short o pajączku, łopacie i jednym pytaniu powtarzanym przez trzy dni.',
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
      // Narrator scenes deliberately have no on-stage speaker: the man's face remains perfectly still.
      makeShot({
        id: 'spider-lopata-01-narrator-arrival',
        speakerId: 'narrator',
        text: 'Pewien mężczyzna wraca zmęczony do mieszkania, a tu nagle pajączek zjeżdża na nitce i pyta: „A masz łopatę?”.',
        voiceNote: 'Narrator: zwyczajnie, a pytanie pajączka podaj spokojnie i tajemniczo. Mężczyzna na ekranie nie mówi.',
        background: 'room-spider-door',
        camera: 'slow-zoom',
        extras: [
          cast('spider-mezczyzna', 'left', 'sick', 'rest', false, 0.88),
          cast('pajaczek-mietek', 'right', 'suspicious', 'rest', true, 0.94),
        ],
        sfx: [cue('spider-lopata-sfx-01', 'ping', 'end', 0.18)],
      }),
      // Only the three direct answers use the man's character as speaker, so only these have lip-sync.
      makeShot({
        id: 'spider-lopata-02-man-no',
        speakerId: 'spider-mezczyzna',
        text: 'Nie, nie mam.',
        voiceNote: 'Mężczyzna mówi wyłącznie tę odpowiedź. Krótko i zwyczajnie.',
        background: 'room-spider-door',
        camera: 'static',
        emotion: 'awkward', armPose: 'shrug', speakerSlot: 'left', speakerScale: 0.88,
        extras: [cast('pajaczek-mietek', 'right', 'chill', 'rest', true, 0.88)],
      }),
      makeShot({
        id: 'spider-lopata-03-narrator-corner-one',
        speakerId: 'narrator',
        text: 'Więc pajączek wraca z powrotem do kąta.',
        voiceNote: 'Narrator: sucho, bez dodatkowej puenty. Usta mężczyzny pozostają nieruchome.',
        background: 'room-spider-door',
        camera: 'zoom-out',
        extras: [
          cast('spider-mezczyzna', 'left', 'deadpan', 'rest', false, 0.88),
          cast('pajaczek-mietek', 'right', 'chill', 'rest', true, 0.82),
        ],
        pauseAfterSec: 0.34,
      }),
      makeShot({
        id: 'spider-lopata-04-narrator-day-two',
        speakerId: 'narrator',
        text: 'Następnego dnia mężczyzna znowu wraca zmęczony do mieszkania, a pajączek znów zjeżdża na nitce i pyta: „Masz łopatę?”.',
        voiceNote: 'Narrator prowadzi powtórkę serio. Mężczyzna tylko słucha; bez ruchu ust.',
        background: 'room-spider-door',
        camera: 'slow-zoom',
        extras: [
          cast('spider-mezczyzna', 'right', 'sick', 'rest', true, 0.88),
          cast('pajaczek-mietek', 'left', 'suspicious', 'rest', false, 0.94),
        ],
      }),
      makeShot({
        id: 'spider-lopata-05-man-no-shovel',
        speakerId: 'spider-mezczyzna',
        text: 'Nie, nie mam łopaty.',
        voiceNote: 'Mężczyzna mówi tylko swoją drugą odpowiedź. To jedyny moment ruchu jego ust w tej wymianie.',
        background: 'room-spider-door',
        camera: 'static',
        emotion: 'awkward', armPose: 'shrug', speakerSlot: 'right', speakerScale: 0.88,
        extras: [cast('pajaczek-mietek', 'left', 'chill', 'rest', false, 0.88)],
      }),
      makeShot({
        id: 'spider-lopata-06-narrator-corner-two',
        speakerId: 'narrator',
        text: 'Więc pajączek wraca z powrotem do kąta.',
        voiceNote: 'Narrator: powtórz sucho. Mężczyzna nie mówi.',
        background: 'room-spider-door',
        camera: 'zoom-out',
        extras: [
          cast('spider-mezczyzna', 'right', 'deadpan', 'rest', true, 0.88),
          cast('pajaczek-mietek', 'left', 'chill', 'rest', false, 0.82),
        ],
        pauseAfterSec: 0.36,
      }),
      makeShot({
        id: 'spider-lopata-07-narrator-day-three',
        speakerId: 'narrator',
        text: 'Trzeciego dnia, jak się domyślacie, mężczyzna przynosi tą łopatę, a pajączek znowu zjeżdża i pyta: „Masz łopatę?”.',
        voiceNote: 'Narrator buduje napięcie, ale nie zdradza puenty. Mężczyzna nadal nie mówi.',
        background: 'room-spider-door',
        camera: 'punch-zoom',
        extras: [
          // He enters holding the shovel; the renderer pins it to this extra's hand during the narrated arrival.
          cast('spider-mezczyzna', 'left', 'shock', 'hold', false, 0.88),
          cast('pajaczek-mietek', 'center', 'suspicious', 'rest', false, 0.98),
        ],
        prop: { id: 'lopata', x: 0.27, y: 0.56, scale: 0.92, rotation: -16, stickerOutline: false, anchor: 'hand' },
        overlay: 'speed-lines', sfx: [cue('spider-lopata-sfx-07', 'drama', 'start', 0.17)],
      }),
      makeShot({
        id: 'spider-lopata-08-man-yes',
        speakerId: 'spider-mezczyzna',
        text: 'Tak, mam łopatę.',
        voiceNote: 'Mężczyzna mówi tę odpowiedź z ulgą; usta ruszają się tylko tutaj.',
        background: 'room-spider-door',
        camera: 'slow-zoom',
        emotion: 'smile', armPose: 'hold', speakerSlot: 'left', speakerScale: 0.88,
        extras: [cast('pajaczek-mietek', 'right', 'chill', 'rest', true, 0.9)],
        prop: { id: 'lopata', x: 0.27, y: 0.56, scale: 0.92, rotation: -16, stickerOutline: false, anchor: 'hand' },
        sfx: [cue('spider-lopata-sfx-08', 'ding', 'end', 0.18)],
      }),
      makeShot({
        id: 'spider-lopata-09-narrator-corner-final',
        speakerId: 'narrator',
        text: 'A pajączek wraca z powrotem do kąta.',
        voiceNote: 'Narrator: zostaw dłuższą ciszę na absurdalną puentę. Mężczyzna już nie mówi.',
        background: 'room-spider-door',
        camera: 'zoom-out',
        extras: [
          cast('spider-mezczyzna', 'left', 'deadpan', 'hold', false, 0.88),
          cast('pajaczek-mietek', 'right', 'chad', 'rest', true, 0.84),
        ],
        sfx: [cue('spider-lopata-sfx-09', 'trombone', 'end', 0.18)], pauseAfterSec: 0.64,
      }),
    ],
  };
}
