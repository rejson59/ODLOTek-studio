import type {
  ArmPose,
  BackgroundId,
  CameraMove,
  CastKeyframe,
  CastMotionPreset,
  Emotion,
  Episode,
  OverlayEffect,
  Scene,
  SceneCastMember,
  StageSlot,
  VoiceEffectSettings,
} from '../types/studio';
import {
  KRAKOW_ANDRZEJ,
  KRAKOW_ANDRZEJ_ZASTEPCA,
  KRAKOW_BUDOWLANIEC,
  KRAKOW_BUDOWLANIEC_SZEF,
  KRAKOW_GAP,
  KRAKOW_GAP_DRUGI,
  KRAKOW_HEJNALISTA,
  KRAKOW_LEBRON,
  KRAKOW_LEBRON_HABIT,
} from './krakowCast';

/**
 * ODCINEK 23-UJĘCIOWY (Rev 30): „2,50 zł, odrzutowiec i klasztor w Krakowie”.
 *
 * Scenariusz właściciela, punkt po punkcie, w kolejności Scena 1 → Scena 23:
 *   1  narrator otwiera odcinek (żółta klamra ODLOTka)
 *   2  wielki szyld KASYNO, przed nim mały Andrzej Cieślik
 *   3  Andrzej wrzuca 2 zł + 50 gr (cały majątek)
 *   4  narrator: za 2,50 zł była bułka z serem
 *   5  pociągnięcie wajchy, bębny się kręcą
 *   6  bębny stają: cytryny + „SPRÓBUJ PONOWNIE, FRAJERZE”
 *   7  Andrzej: to były ostatnie pieniądze
 *   8  narrator podsumowuje stratę (2,50 zł)
 *   9  wyjście z kasyna, trzaśnięcie drzwiami, kopnięta puszka HARNAŚ
 *  10  odrzutowiec ląduje na Rynku Głównym
 *  11  schody, LeBron James schodzi na Rynek
 *  12  LeBron rzuca plany treningowe (papiery lecą)
 *  13  pluje w dłonie, przyjeżdża 10 ekip budowlanych
 *  14  hejnalista na wieży: hejnał przerwany przez odrzutowiec
 *  15  ekipy biegną, z gruzów wyrasta Monte Cassino 1:1
 *  16  narrator: zbroja + lampy LED (słońce LED)
 *  17  narrator: LeBron w habicie dwa razy większy od ODLOTka
 *  18  LeBron jako patron na murze klasztoru
 *  19  narrator: a Andrzej? Andrzej dalej smutny
 *  20  Andrzej w autobusie, o mało się nie wywraca
 *  21  LeBron w habicie wita Andrzeja na murze, gapiowie fotografują
 *  22  LeBron mianuje Andrzeja zastępcą i rzuca mu 5 zł myta
 *  23  narrator zamyka odcinek — Andrzej w końcu kupuje bułkę z serem
 *
 * Wszystko, co się rusza (bębny automatu, wajcha, kopnięta puszka, lądujący
 * odrzutowiec, spadające papiery, nadjeżdżające busy, wyrastający klasztor,
 * promienie LED, rzut monetą) jest rysowane proceduralnie w
 * `src/lib/monteCassino.ts` — żadnych statycznych obrazków udających ruch.
 */
export const KRAKOW_MONTE_CASSINO_STORY_ID = 'krakow-kasyno-lebron-2-50';
export const KRAKOW_MONTE_CASSINO_EPISODE_ID = 'ep-krakow-monte-cassino';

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

const darkBoss = (): VoiceEffectSettings => ({ ...cleanVoice(), presetId: 'boss' });

/** Czas ujęcia z liczby słów — ta sama matematyka, co w pozostałych odcinkach. */
const shotDuration = (text: string, min = 2.35, max = 13) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(min, Math.min(max, Number((words / 2.65 + 0.82).toFixed(2))));
};

type ActorOptions = {
  emotion?: Emotion;
  armPose?: ArmPose;
  flipX?: boolean;
  scale?: number;
  x?: number;
  y?: number;
  rotation?: number;
  motion?: CastMotionPreset;
  z?: number;
  keys?: CastKeyframe[];
  enterAt?: number;
  exitAt?: number;
};

/** Obsada w kadrze: nowa postać odcinka + opcjonalnie dokładna pozycja stóp. */
const actor = (characterId: string, slot: StageSlot, options: ActorOptions = {}): SceneCastMember => ({
  characterId,
  slot,
  emotion: options.emotion ?? 'chill',
  armPose: options.armPose ?? 'rest',
  flipX: options.flipX ?? false,
  scale: options.scale ?? 0.94,
  ...(options.x !== undefined ? { x: options.x } : {}),
  ...(options.y !== undefined ? { y: options.y } : {}),
  ...(options.rotation !== undefined ? { rotation: options.rotation } : {}),
  ...(options.motion ? { motion: options.motion } : {}),
  ...(options.z !== undefined ? { z: options.z } : {}),
  ...(options.keys ? { keys: options.keys } : {}),
  ...(options.enterAt !== undefined ? { enterAt: options.enterAt } : {}),
  ...(options.exitAt !== undefined ? { exitAt: options.exitAt } : {}),
});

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
  bannerText?: string;
  pauseAfterSec?: number;
  voiceEffects?: VoiceEffectSettings;
  muteBgm?: boolean;
  minDurationSec?: number;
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
  durationSec: shotDuration(shot.text, shot.minDurationSec),
  pauseAfterSec: shot.pauseAfterSec ?? 0.16,
  voiceEffects: shot.voiceEffects ?? cleanVoice(),
  voiceNote: shot.voiceNote,
  ...(shot.bannerText ? { bannerText: shot.bannerText } : {}),
  ...(shot.muteBgm ? { muteBgm: true } : {}),
});

/** Wszystkie ID ujęć w kolejności — używane przez test odcinka i migrację. */
export const KRAKOW_MONTE_CASSINO_SCENE_IDS = [
  'krakow-01-intro',
  'krakow-02-szyld',
  'krakow-03-monety',
  'krakow-04-bulka',
  'krakow-05-wajcha',
  'krakow-06-lemony',
  'krakow-07-andrzej',
  'krakow-08-strata',
  'krakow-09-wyjscie',
  'krakow-10-ladowanie',
  'krakow-11-schody',
  'krakow-12-papiery',
  'krakow-13-ekipy',
  'krakow-14-hejnal',
  'krakow-15-budowa',
  'krakow-16-zbroja',
  'krakow-17-skala',
  'krakow-18-patron',
  'krakow-19-andrzej-smutny',
  'krakow-20-autobus',
  'krakow-21-powrot',
  'krakow-22-zastepca',
  'krakow-23-outro',
] as const;

export function createKrakowMonteCassinoEpisode(): Episode {
  return {
    id: KRAKOW_MONTE_CASSINO_EPISODE_ID,
    title: '2,50 zł, odrzutowiec i klasztor w Krakowie',
    description:
      'Pasta • 23 ujęcia. Andrzej Cieślik przegrywa w kasynie dwa złote i pięćdziesiąt groszy, a chwilę później LeBron James ląduje odrzutowcem na Rynku Głównym, stawia klasztor Monte Cassino 1:1 ze zbroją i lampami LED i robi z Andrzeja swojego zastępcę.',
    aspectRatio: '16:9',
    subtitleStyle: 'classic',
    bgmId: 'chaos',
    bgmVolume: 0.11,
    bgmDucking: true,
    boilEnabled: true,
    includeIntro: true,
    includeOutro: true,
    outroText: 'SUBSKRYBUJ ODLOTek!',
    demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes: [
      // ---------- SCENA 1: ŻÓŁTA KLAMRA — NARRATOR OTWIERA ODCINEK ----------
      makeShot({
        id: 'krakow-01-intro',
        text: 'Słuchajcie, Załoga! Dziś Kraków, wielki szyld KASYNO i facet, który w czterdzieści sekund stracił cały majątek. Cały majątek, czyli dwa złote i pięćdziesiąt groszy.',
        voiceNote:
          'Żółta klamra ODLOTka. Energicznie, prosto do widza, z lekkim niedowierzaniem na „cały majątek”.',
        background: 'solid-yellow',
        camera: 'slow-zoom',
        emotion: 'ironic',
        armPose: 'point',
        speakerSlot: 'closeup-center',
        speakerScale: 1.04,
        bannerText: 'ODCINEK • KRAKÓW: KASYNO I LEBRON',
        pauseAfterSec: 0.22,
      }),

      // ---------- SCENA 2: WIELKI SZYLD KASYNO + MAŁY ANDRZEJ ----------
      makeShot({
        id: 'krakow-02-szyld',
        text: 'Wieczór. Kraków. Wielki neon KASYNO i Andrzej Cieślik, który w kieszeni ma dokładnie dwa złote i pięćdziesiąt groszy.',
        voiceNote:
          'Spokojny establishing shot. Zwolnij na „dwa złote i pięćdziesiąt groszy” — to będzie puenta całego odcinka.',
        background: 'room-kasyno-street',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [actor(KRAKOW_ANDRZEJ, 'center', { emotion: 'chill', armPose: 'rest', x: 0.27, y: 0.8, scale: 0.62 })],
        overlay: 'vignette',
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 3: WRZUCA 2 ZŁ + 50 GR ----------
      makeShot({
        id: 'krakow-03-monety',
        text: 'Wrzuca dwie złotówki i pięćdziesiąt groszy. Cały wkład własny, jaki poszedł w tę maszynę.',
        voiceNote: 'Cicho, niemal dokumentalnie. Monety mają „zadzwonić” w głowie widza.',
        background: 'room-kasyno',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [actor(KRAKOW_ANDRZEJ, 'left', { emotion: 'serious', armPose: 'hold', x: 0.3, y: 0.79, scale: 0.98 })],
        pauseAfterSec: 0.2,
      }),

      // ---------- SCENA 4: NARRATOR — ZA TO BYŁA BUŁKA Z SEREM ----------
      makeShot({
        id: 'krakow-04-bulka',
        text: 'Za te pieniądze można było kupić bułkę z serem. Podkreślam: bułkę z serem. Z serem, Załoga.',
        voiceNote: 'Z niedowierzaniem, wolniej na drugim „bułkę z serem”. Puenta na karcie narratora.',
        background: 'solid-dark',
        camera: 'punch-zoom',
        emotion: 'serious',
        armPose: 'point',
        speakerSlot: 'closeup-center',
        speakerScale: 0.98,
        prop: {
          id: 'bulka-z-serem',
          x: 0.75,
          y: 0.38,
          scale: 0.95,
          rotation: -10,
          stickerOutline: true,
          anchor: 'free',
        },
        bannerText: '2,50 ZŁ = BUŁKA Z SEREM',
        pauseAfterSec: 0.34,
      }),

      // ---------- SCENA 5: POCIĄGA WAJCHĘ ----------
      makeShot({
        id: 'krakow-05-wajcha',
        text: 'I wtedy Andrzej robi jedyną rzecz, jaką robi człowiek w kasynie. Pociąga wajchę.',
        voiceNote:
          'Krótka, rytmiczna narracja. Pauza po „w kasynie”, potem sucho: „Pociąga wajchę”.',
        background: 'room-kasyno',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [actor(KRAKOW_ANDRZEJ, 'left', { emotion: 'serious', armPose: 'hold', x: 0.29, y: 0.79, scale: 0.98 })],
        pauseAfterSec: 0.18,
      }),

      // ---------- SCENA 6: CYTRYNY + „SPRÓBUJ PONOWNIE, FRAJERZE” ----------
      makeShot({
        id: 'krakow-06-lemony',
        text: 'Bębny stają. Cytryna, cytryna, cytryna. Na ekranie zapala się napis, który zna każdy: „Spróbuj ponownie, frajerze”.',
        voiceNote:
          'Każde „cytryna” równo z kolejnym bębnem. Ostatnie zdanie odczytaj jak lektora reklamy — z fałszywą uprzejmością.',
        background: 'room-kasyno',
        camera: 'punch-zoom',
        speakerId: 'narrator',
        extras: [actor(KRAKOW_ANDRZEJ, 'left', { emotion: 'shock', armPose: 'both-up', x: 0.24, y: 0.8, scale: 0.72 })],
        pauseAfterSec: 0.4,
      }),

      // ---------- SCENA 7: ANDRZEJ — OSTATNIE PIENIĄDZE ----------
      makeShot({
        id: 'krakow-07-andrzej',
        speakerId: KRAKOW_ANDRZEJ,
        text: 'To były ostatnie pieniądze, jakie miałem.',
        voiceNote:
          'Bez histerii, cicho i prosto — jak człowiek, który właśnie zrozumiał, że nie zje dziś kolacji. Nie przyspieszaj.',
        background: 'room-kasyno',
        camera: 'slow-zoom',
        emotion: 'sad',
        armPose: 'shrug',
        speakerSlot: 'closeup-center',
        speakerScale: 0.98,
        voiceEffects: { ...cleanVoice(), presetId: 'buddy', pitchSemitones: -1 },
        bannerText: '2,50 ZŁ • KONIEC',
        pauseAfterSec: 0.55,
      }),

      // ---------- SCENA 8: NARRATOR PODSUMOWUJE STRATĘ ----------
      makeShot({
        id: 'krakow-08-strata',
        text: 'Dwa złote i pięćdziesiąt groszy. W kasynie to czterdzieści sekund. W bułce z serem — całe popołudnie.',
        voiceNote: 'Sucha puenta. Zostaw wyraźną pauzę między „sekund” i „popołudnie”.',
        background: 'solid-cyan',
        camera: 'zoom-out',
        emotion: 'deadpan',
        armPose: 'shrug',
        speakerSlot: 'closeup-center',
        speakerScale: 1.0,
        prop: {
          id: 'monety-2-50',
          x: 0.76,
          y: 0.4,
          scale: 0.88,
          rotation: 8,
          stickerOutline: true,
          anchor: 'free',
        },
        bannerText: '2,50 ZŁ • PRZEGRANE',
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 9: WYJŚCIE, DRZWI, KOPNIĘTA PUSZKA HARNAŚ ----------
      makeShot({
        id: 'krakow-09-wyjscie',
        text: 'Andrzej wychodzi, trzaska drzwiami i kopie puszkę po Harnasiu. Puszka leci dalej niż jego oszczędności.',
        voiceNote:
          'Trzy uderzenia: drzwi, krok, kopnięcie. Ostatnie zdanie rzuć lekko, jak komentarz z offu.',
        background: 'room-kasyno-street',
        camera: 'pan-right',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'angry',
            armPose: 'point',
            x: 0.26,
            y: 0.8,
            scale: 0.74,
            keys: [
              { t: 0, x: 0.2, y: 0.8 },
              { t: 0.4, x: 0.26, y: 0.8 },
              { t: 1, x: 0.32, y: 0.8 },
            ],
          }),
        ],
        overlay: 'speed-lines',
        pauseAfterSec: 0.2,
      }),

      // ---------- SCENA 10: ODRZUTOWIEC LĄDUJE NA RYNKU ----------
      makeShot({
        id: 'krakow-10-ladowanie',
        text: 'I wtedy, Załoga, nad Rynkiem Głównym pojawia się odrzutowiec. Ląduje. Na Rynku. Między gołębiami.',
        voiceNote:
          'Eskalacja. Trzy krótkie zdania jak uderzenia. Na „między gołębiami” — zupełnie spokojnie.',
        background: 'room-rynek',
        camera: 'shake',
        speakerId: 'narrator',
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 11: SCHODY, LEBRON SCHODZI ----------
      makeShot({
        id: 'krakow-11-schody',
        text: 'Klapka się otwiera, schody wyjeżdżają, a po nich schodzi LeBron James. We własnej osobie, na Rynku Głównym.',
        voiceNote:
          'Z rosnącym podziwem. Zwolnij na „we własnej osobie” — to ma zabrzmieć jak zapowiedź gościa w programie.',
        background: 'room-rynek',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_LEBRON, 'center', {
            emotion: 'chad',
            armPose: 'rest',
            scale: 0.96,
            keys: [
              { t: 0, x: 0.28, y: 0.5 },
              { t: 0.35, x: 0.36, y: 0.63 },
              { t: 0.7, x: 0.46, y: 0.73 },
              { t: 1, x: 0.5, y: 0.79 },
            ],
            enterAt: 0.05,
          }),
        ],
        pauseAfterSec: 0.22,
      }),

      // ---------- SCENA 12: LEBRON RZUCA PLANY TRENINGOWE ----------
      makeShot({
        id: 'krakow-12-papiery',
        speakerId: KRAKOW_LEBRON,
        text: 'Nie przyleciałem tu po pamiątki. Przyleciałem zbudować klasztor. I mam na to plany.',
        voiceNote:
          'Głęboki, pewny głos. Każde zdanie krócej. Na „plany” — rzut papierami, więc ostatnie słowo mocno.',
        background: 'room-rynek',
        camera: 'punch-zoom',
        emotion: 'chad',
        armPose: 'point',
        speakerSlot: 'center',
        speakerScale: 0.98,
        voiceEffects: darkBoss(),
        prop: {
          id: 'papiery-trening',
          x: 0.62,
          y: 0.4,
          scale: 0.72,
          rotation: -14,
          stickerOutline: true,
          anchor: 'free',
        },
        bannerText: 'PLANY TRENINGOWE • RZUT',
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 13: PLUJE W DŁONIE, 10 EKIP PRZYJEŻDŻA ----------
      makeShot({
        id: 'krakow-13-ekipy',
        speakerId: KRAKOW_LEBRON,
        text: 'Dawać mi tu dziesięć ekip budowlanych!',
        voiceNote: 'Ryk przez cały Rynek, ale bez złości — to rozkaz człowieka, który wie, że zostanie wykonany.',
        background: 'room-rynek',
        camera: 'shake',
        emotion: 'serious',
        armPose: 'both-up',
        speakerSlot: 'center',
        speakerScale: 1.0,
        voiceEffects: darkBoss(),
        overlay: 'speed-lines',
        bannerText: '10 EKIP BUDOWLANYCH',
        pauseAfterSec: 0.26,
      }),

      // ---------- SCENA 14: HEJNALISTA — HEJNAŁ PRZERWANY ----------
      makeShot({
        id: 'krakow-14-hejnal',
        speakerId: KRAKOW_HEJNALISTA,
        text: 'Gram hejnał, patrzę w dół, a tam odrzutowiec na Rynku. Hejnał przerwany.',
        voiceNote:
          'Zaczynasz spokojnie jak co dzień, w połowie zdania wchodzi szok. „Hejnał przerwany” — urwij, jak trąbka.',
        background: 'room-hejnal-tower',
        camera: 'punch-zoom',
        emotion: 'shock',
        armPose: 'hold',
        speakerSlot: 'closeup-center',
        speakerScale: 0.98,
        prop: {
          id: 'trabka',
          x: 0.64,
          y: 0.655,
          scale: 1.5,
          rotation: -6,
          stickerOutline: true,
          anchor: 'free',
        },
        voiceEffects: { ...cleanVoice(), presetId: 'studio_pro', pitchSemitones: 1 },
        bannerText: 'HEJNAŁ • PRZERWANY',
        pauseAfterSec: 0.34,
      }),

      // ---------- SCENA 15: EKIPY BIEGNĄ, KLASZTOR WYRASTA Z GRUZÓW ----------
      makeShot({
        id: 'krakow-15-budowa',
        text: 'Dziesięć ekip rusza do pracy. Z gruzów, cegła po cegle, wyrasta klasztor Monte Cassino. W skali jeden do jednego.',
        voiceNote:
          'Tempo budowy: szybko, rytmicznie, jak relacja z placu budowy. „Jeden do jednego” — z naciskiem.',
        background: 'room-rynek-gruz',
        camera: 'pan-right',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_BUDOWLANIEC, 'left', {
            emotion: 'smile',
            armPose: 'flex',
            scale: 0.66,
            motion: 'bob',
            keys: [
              { t: 0, x: 0.13, y: 0.8 },
              { t: 0.6, x: 0.2, y: 0.795 },
              { t: 1, x: 0.25, y: 0.8 },
            ],
          }),
          actor(KRAKOW_BUDOWLANIEC_SZEF, 'right', {
            emotion: 'serious',
            armPose: 'point',
            scale: 0.7,
            flipX: true,
            motion: 'bob',
            keys: [
              { t: 0, x: 0.87, y: 0.795 },
              { t: 0.55, x: 0.8, y: 0.795 },
              { t: 1, x: 0.75, y: 0.8 },
            ],
          }),
        ],
        overlay: 'speed-lines',
        pauseAfterSec: 0.26,
      }),

      // ---------- SCENA 16: ZBROJA + LAMPY LED ----------
      makeShot({
        id: 'krakow-16-zbroja',
        text: 'Do środka wjeżdża zbroja, a na dach wchodzą lampy LED. Bo klasztor bez zbroi to tylko budynek.',
        voiceNote: 'Dumny, rzeczowy ton, jakbyś czytał specyfikację przetargu. Puenta na „tylko budynek”.',
        background: 'solid-dark',
        camera: 'slow-zoom',
        emotion: 'chad',
        armPose: 'crossed',
        speakerSlot: 'closeup-center',
        speakerScale: 0.98,
        prop: {
          id: 'zbroja',
          x: 0.16,
          y: 0.665,
          scale: 1.45,
          rotation: 0,
          stickerOutline: true,
          anchor: 'free',
        },
        bannerText: 'ZBROJA + LAMPY LED',
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 17: LEBRON 2× WIĘKSZY OD ODLOTKA ----------
      makeShot({
        id: 'krakow-17-skala',
        text: 'LeBron w habicie jest dwa razy większy ode mnie. Nikt nie pyta, skąd wziął habit. Ja nie pytam.',
        voiceNote:
          'Z lekkim przestrachem, ale na koniec zupełnie spokojnie. Pauza po każdym zdaniu.',
        background: 'solid-purple',
        camera: 'zoom-out',
        emotion: 'confused',
        armPose: 'shrug',
        speakerSlot: 'peek-left',
        speakerScale: 0.42,
        extras: [
          actor(KRAKOW_LEBRON_HABIT, 'center', {
            emotion: 'chad',
            armPose: 'crossed',
            x: 0.58,
            y: 0.835,
            scale: 0.92,
          }),
        ],
        bannerText: 'SKALA 1:1? PRAWIE',
        pauseAfterSec: 0.32,
      }),

      // ---------- SCENA 18: LEBRON PATRONEM NA MURZE KLASZTORU ----------
      makeShot({
        id: 'krakow-18-patron',
        speakerId: KRAKOW_LEBRON_HABIT,
        text: 'Ten klasztor jest teraz mój. I będzie tu jaśniej niż w Los Angeles.',
        voiceNote:
          'Spokojnie i władczo, jak gospodarz witający gości. Na „jaśniej” — zerknij w górę na lampy LED.',
        background: 'room-montecassino',
        camera: 'slow-zoom',
        emotion: 'chad',
        armPose: 'point',
        speakerSlot: 'center',
        speakerScale: 0.86,
        voiceEffects: darkBoss(),
        extras: [
          actor(KRAKOW_GAP, 'peek-left', { emotion: 'shock', armPose: 'both-up', scale: 0.6, x: 0.18, y: 0.79 }),
          actor(KRAKOW_GAP_DRUGI, 'peek-right', { emotion: 'smile', armPose: 'hold', scale: 0.58, x: 0.82, y: 0.79 }),
        ],
        bannerText: 'MONTE CASSINO • KRAKÓW',
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 19: NARRATOR — A ANDRZEJ? ----------
      makeShot({
        id: 'krakow-19-andrzej-smutny',
        text: 'A Andrzej? Andrzej dalej stoi na przystanku i myśli o tej bułce z serem.',
        voiceNote: 'Ciepło, ze współczuciem. To jedyne miejsce w odcinku, gdzie można zwolnić.',
        background: 'solid-cyan',
        camera: 'static',
        emotion: 'awkward',
        armPose: 'shrug',
        speakerSlot: 'closeup-center',
        speakerScale: 0.96,
        bannerText: 'A ANDRZEJ?',
        pauseAfterSec: 0.4,
      }),

      // ---------- SCENA 20: ANDRZEJ W AUTOBUSIE, O MAŁO SIĘ NIE WYWRACA ----------
      makeShot({
        id: 'krakow-20-autobus',
        text: 'Autobus hamuje, Andrzej leci do przodu, łapie rurę i wraca do życia. Dwa przystanki do Rynku.',
        voiceNote:
          'Dynamicznie, jak relacja z wypadku, który skończył się dobrze. Efekt hamowania podkreśl oddechem.',
        background: 'room-bus-morning',
        camera: 'micro-shake',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'center', {
            emotion: 'panic',
            armPose: 'both-up',
            scale: 0.98,
            rotation: -7,
            motion: 'shake',
          }),
        ],
        pauseAfterSec: 0.22,
      }),

      // ---------- SCENA 21: ANDRZEJ WRACA, LEBRON GO WITA ----------
      makeShot({
        id: 'krakow-21-powrot',
        text: 'Na Rynku stoi już cały klasztor, tłum gapiów robi zdjęcia, a LeBron w habicie wita Andrzeja jak starego znajomego.',
        voiceNote:
          'Spokojnie, z narastającym ciepłem. Podkreśl kontrast: on stracił 2,50 zł, a tu stoi Monte Cassino.',
        background: 'room-montecassino',
        camera: 'pan-left',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'confused',
            armPose: 'rest',
            scale: 0.74,
            keys: [
              { t: 0, x: 0.14, y: 0.8 },
              { t: 1, x: 0.28, y: 0.8 },
            ],
            enterAt: 0.04,
          }),
          actor(KRAKOW_LEBRON_HABIT, 'center', { emotion: 'smile', armPose: 'wave', scale: 0.96, x: 0.52, y: 0.79 }),
          actor(KRAKOW_GAP_DRUGI, 'peek-right', { emotion: 'smile', armPose: 'hold', scale: 0.58, x: 0.84, y: 0.79 }),
        ],
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 22: MIANUJE GO ZASTĘPCĄ, RZUCA 5 ZŁ MYTA ----------
      makeShot({
        id: 'krakow-22-zastepca',
        speakerId: KRAKOW_LEBRON_HABIT,
        text: 'Andrzej. Od dziś jesteś moim zastępcą. Masz na start pięć złotych myta.',
        voiceNote:
          'Uroczystość z lekkim przymrużeniem oka. „Pięć złotych myta” — jakby to była najwyższa odznaka w kraju.',
        background: 'room-montecassino',
        camera: 'punch-zoom',
        emotion: 'chad',
        armPose: 'point',
        speakerSlot: 'center',
        speakerScale: 0.82,
        speakerFlipX: true,
        voiceEffects: darkBoss(),
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'shock',
            armPose: 'hold',
            scale: 0.78,
            x: 0.18,
            y: 0.8,
            flipX: true,
          }),
        ],
        bannerText: 'MYTO • 5 ZŁ',
        pauseAfterSec: 0.34,
      }),

      // ---------- SCENA 23: ŻÓŁTA KLAMRA — ANDRZEJ W KOŃCU JE BUŁKĘ ----------
      makeShot({
        id: 'krakow-23-outro',
        text: 'I tak Andrzej Cieślik, zastępca patrona klasztoru, kupił sobie w końcu bułkę z serem. Trzymajcie się, Załoga!',
        voiceNote:
          'Ciepłe domknięcie klamry. „Bułkę z serem” powiedz z satysfakcją, pożegnanie — energicznie, jak w intrze.',
        background: 'solid-yellow',
        camera: 'zoom-out',
        emotion: 'smile',
        armPose: 'wave',
        speakerSlot: 'closeup-center',
        speakerScale: 1.02,
        extras: [
          actor(KRAKOW_ANDRZEJ_ZASTEPCA, 'right', {
            emotion: 'chad',
            armPose: 'thumbs-up',
            x: 0.79,
            y: 0.8,
            scale: 0.78,
            flipX: true,
          }),
        ],
        prop: {
          id: 'bulka-z-serem',
          x: 0.31,
          y: 0.58,
          scale: 0.8,
          rotation: -12,
          stickerOutline: true,
          anchor: 'free',
        },
        bannerText: 'BUŁKA Z SEREM • WRESZCIE',
        pauseAfterSec: 0.6,
      }),
    ],
  };
}
