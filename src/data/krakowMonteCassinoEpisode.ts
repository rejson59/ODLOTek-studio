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
 * ODCINEK „JAK POWSTAŁO MONTE CASINO” — realizacja scenariusza właściciela
 * JEDEN DO JEDNEGO (Rev 30).
 *
 * Zasada tego pliku: **tekst ujęcia = dosłowny cytat ze scenariusza**, w tej samej
 * kolejności i z tymi samymi znakami interpunkcji. Scena 7 jest rozbita na 7a i 7b
 * (tak jak w scenariuszu), więc odcinek ma 24 ujęcia, a nie 23.
 *
 * Didaskalia ze scenariusza przekładają się na konkretną realizację:
 *   S1  ODLOTek w trybie narratora do widzów (żółta klamra).
 *   S2  Wielki budynek KASYNO, przed drzwiami malutki Andrzej (mina „idę rozbić bank”).
 *   S3  Zbliżenie na rękę wyciągającą z kieszeni dwie monety (2 zł + 50 gr) — ręka
 *       i monety są rysowane proceduralnie (`drawPocketHand`), nie wklejane.
 *   S4  ODLOTek narrator; bułka pojawia się dokładnie na „pół bułki z serem”.
 *   S5  Andrzej podchodzi do jednorękiego bandyty (idzie po kluczach pozycji).
 *   S6  Wrzuca monety i pociąga wajchę tak mocno, że o mało się nie przewraca,
 *       a maszyna podskakuje.
 *   S7a Wolne zbliżenie na kręcące się bębny → cytryny + „Spróbuj ponownie, frajerze”.
 *   S7b Andrzej z miną „poważny”, gapi się na pusty ekran.
 *   S8  ODLOTek narrator; monety pojawiają się na ekranie, gdy o nich mówi.
 *   S9  Wychodzi, drzwi się zatrzaskują, kopie puszkę po HARNAŚIU.
 *   S10 Kamera skacze na Rynek: ląduje odrzutowiec i niemal taranuje gołębie.
 *   S11 Kamera najpierw na schody, potem podjeżdża do twarzy na „LeBron James”.
 *   S12 LeBron schodzi, rzuca papierami, wchodzi na czerwony dywan, krzywi się na Rynek.
 *   S13 Pluje w dłonie (mina „cwany”), w tle wjeżdżają busy i wyskakują budowlańcy.
 *   S14 Wieża hejnalisty: zaczyna grać, przerywa, wielkie oczy — Rynek w gruzach.
 *   S15 Gruzy, panika, pergamin z planami i budowa klasztoru Monte Cassino 1:1.
 *   S16 ODLOTek narrator: zbroja na „uzbrojenie”, lampy LED na „słońce z lamp ledowych”.
 *   S17 ODLOTek narrator: LeBron 2× wyższy pojawia się na „dwumetrowym pakerze z NBA”.
 *   S18 Krakowiacy z wielkimi oczami + ogromny klasztor; LeBron w habicie, złoty
 *       łańcuch, patron i myto w rzutach osobistych.
 *   S19 ODLOTek narrator wzrusza ramionami.
 *   S20 Andrzej w autobusie, o mało się nie wywraca przy hamowaniu.
 *   S21 Andrzej widzi klasztor, podchodzi pod bramę i krzyczy w górę.
 *   S22 LeBron patrzy z góry, uśmiecha się i rzuca mu złotą pięciozłotówkę.
 *   S23 ODLOTek narrator; po prawej biedny Andrzej, po lewej on z miną „pewniak”
 *       w garniturze z napisem „ZASTĘPCA”.
 */
export const KRAKOW_MONTE_CASSINO_STORY_ID = 'krakow-monte-casino-scenariusz';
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
  /** Kamera bliżej scenografii (`1` = bez zmian) — patrz `Scene.bgZoom`. */
  bgZoom?: number;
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
  /** Udział w długości ujęcia (0..1), od którego rekwizyt jest widoczny. */
  propEnterAt?: number;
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
  ...(shot.bgZoom !== undefined ? { bgZoom: shot.bgZoom } : {}),
  camera: shot.camera,
  overlay: shot.overlay ?? 'none',
  ...(shot.prop ? { prop: shot.prop } : {}),
  ...(shot.propEnterAt !== undefined ? { propEnterAt: shot.propEnterAt } : {}),
  durationSec: shotDuration(shot.text, shot.minDurationSec),
  pauseAfterSec: shot.pauseAfterSec ?? 0.16,
  voiceEffects: shot.voiceEffects ?? cleanVoice(),
  voiceNote: shot.voiceNote,
  ...(shot.bannerText ? { bannerText: shot.bannerText } : {}),
  ...(shot.muteBgm ? { muteBgm: true } : {}),
});

/** Wszystkie ID ujęć w kolejności scenariusza (7a i 7b są osobno!). */
export const KRAKOW_MONTE_CASSINO_SCENE_IDS = [
  'krakow-01-piatek',
  'krakow-02-szyld',
  'krakow-03-kieszen',
  'krakow-04-bulka',
  'krakow-05-podchodzi',
  'krakow-06-wajcha',
  'krakow-07a-cytryny',
  'krakow-07b-wryty',
  'krakow-08-honor',
  'krakow-09-wyjscie',
  'krakow-10-ladowanie',
  'krakow-11-lebron',
  'krakow-12-rynek-bida',
  'krakow-13-ekipy',
  'krakow-14-hejnal',
  'krakow-15-budowa',
  'krakow-16-zbroja',
  'krakow-17-paker',
  'krakow-18-patron',
  'krakow-19-andrzej',
  'krakow-20-autobus',
  'krakow-21-brama',
  'krakow-22-pieciozlotowka',
  'krakow-23-final',
] as const;

export function createKrakowMonteCassinoEpisode(): Episode {
  return {
    id: KRAKOW_MONTE_CASSINO_EPISODE_ID,
    title: 'Jak powstało Monte Casino',
    description:
      'Pasta ze scenariusza właściciela, ujęcie po ujęciu: piątkowy wieczór, kasyno, dwa złote i pięćdziesiąt groszy, prywatny odrzutowiec na Rynku Głównym, dziesięć ekip wyburzeniowych i wierna replika klasztoru Monte Cassino 1:1 ze zbroją i słońcem z lamp LED.',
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
      // ---------- SCENA 1 ----------
      makeShot({
        id: 'krakow-01-piatek',
        text: 'Wszystko zaczęło się w piątkowy wieczór',
        voiceNote:
          'Tryb narratora: ODLOTek prosto do widza, żółta klamra. Spokojnie, jakbyś zaczynał dokument — bez zdradzania puenty.',
        background: 'solid-yellow',
        camera: 'slow-zoom',
        emotion: 'ironic',
        // W zbliżeniu „point” kończył się czarną rurą z białą kropką (ręka
        // wychodziła poza margines rysunku dłoni). Skrzyżowane ramiona
        // czytają się w popiersiu i pasują do miny narratora.
        armPose: 'crossed',
        speakerSlot: 'closeup-center',
        speakerScale: 1.04,
        pauseAfterSec: 0.34,
      }),

      // ---------- SCENA 2 ----------
      makeShot({
        id: 'krakow-02-szyld',
        text: 'kiedy Andrzej Cieślik wbił do lokalnego kasyna z miną jakby szedł rozbić bank w Las Vegas.',
        voiceNote:
          'Z uśmiechem politowania: wielki budynek i mały człowiek. Na „Las Vegas” lekko przeciągnij — to ma zabrzmieć absurdalnie.',
        background: 'room-kasyno-street',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'center', {
            emotion: 'chad',
            armPose: 'crossed',
            // Stopy na chodniku (tło ma grunt na 0.845h), wzrost trochę poniżej
            // drzwi kasyna — wcześniej bohater lewitował i był większy od budynku.
            x: 0.4,
            y: 0.845,
            scale: 0.44,
          }),
        ],
        overlay: 'vignette',
        pauseAfterSec: 0.2,
      }),

      // ---------- SCENA 3 (zbliżenie na rękę i dwie monety) ----------
      makeShot({
        id: 'krakow-03-kieszen',
        text: 'W kieszeni miał całe dwa złote i pięćdziesiąt groszy,',
        voiceNote:
          'Cicho i rzeczowo, jak wyliczanka. Ręka z monetami wchodzi w kadr — pauza po „groszy”, żeby monety zabrzmiały w głowie widza.',
        // To samo kadrowanie kasyna co w scenie 2, ale KAMERA podjeżdża do
        // fasady (`bgZoom`), a nie postać rośnie. Wcześniej Andrzej w skali 1,0
        // na tle kamienicy wyglądał jak wielkolud wielkości budynku.
        background: 'room-kasyno-street',
        bgZoom: 1.5,
        // `punch-zoom` zatrzymywał się po 0,24 s i przez resztę ujęcia (ponad
        // 100 klatek) kadr stał jak slajd — audyt ruchu słusznie go zgłaszał.
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'center', {
            emotion: 'serious',
            armPose: 'rest',
            // Stopy na chodniku, który po zbliżeniu tła leży na 0,705 wysokości.
            x: 0.35,
            y: 0.767,
            scale: 0.62,
          }),
        ],
        pauseAfterSec: 0.28,
      }),

      // ---------- SCENA 4 ----------
      makeShot({
        id: 'krakow-04-bulka',
        text: 'czyli budżet na grubą inwestycję albo pół bułki z serem.',
        voiceNote:
          'Tryb narratora. Bułka wjeżdża dokładnie na „pół bułki z serem” — nie wcześniej. Ostatnie słowa powiedz z pełną powagą.',
        background: 'solid-dark',
        camera: 'punch-zoom',
        emotion: 'serious',
        // W zbliżeniu „point” wyglądał jak czarna rura z białą kropką (ręka
        // ucięta kadrem) — wzruszenie ramion czyta się w popiersiu.
        armPose: 'shrug',
        speakerSlot: 'closeup-center',
        speakerScale: 0.98,
        prop: {
          id: 'bulka-z-serem',
          x: 0.73,
          y: 0.43,
          scale: 1.25,
          rotation: -10,
          stickerOutline: true,
          anchor: 'free',
        },
        propEnterAt: 0.58,
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 5 ----------
      makeShot({
        id: 'krakow-05-podchodzi',
        text: 'Andrzej podszedł do jednorękiego bandyty,',
        voiceNote: 'Krótko, równo z krokami bohatera. Kamera prowadzi go w prawo, w stronę automatu.',
        background: 'room-kasyno',
        camera: 'pan-right',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'serious',
            armPose: 'rest',
            // Skala dobrana do automatu (0.94): bohater jest NIŻSZY od maszyny.
            scale: 0.9,
            x: 0.2,
            y: 0.83,
            motion: 'waddle',
            keys: [
              { t: 0, x: 0.14, y: 0.83 },
              { t: 0.55, x: 0.62, y: 0.83 },
              { t: 1, x: 0.76, y: 0.83 },
            ],
          }),
        ],
        pauseAfterSec: 0.16,
      }),

      // ---------- SCENA 6 (wrzuca monety i szarpie wajchę) ----------
      makeShot({
        id: 'krakow-06-wajcha',
        text: 'wrzucił te swoje ostatnie zaskórniaki i pociągnął za wajchę z taką siłą, że aż maszyna podskoczyła.',
        voiceNote:
          'Tempo narasta: „wrzucił” szybko, „pociągnął za wajchę” mocniej, a końcówkę o maszynie prawie krzyknij.',
        background: 'room-kasyno',
        // Nie trzęsiemy całym kadrem — automat sam podskakuje na szarpnięciu.
        camera: 'micro-shake',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            // Dopiero gra — jeszcze wierzy w wygraną, więc ironiczny uśmiech,
            // a nie wściekłość (zgłoszenie właściciela).
            emotion: 'ironic',
            armPose: 'hold',
            flipX: true,
            scale: 0.9,
            // Stoi tak, żeby GAŁKA wajchy była widoczna obok jego sylwetki.
            // Wcześniej gałka lądowała pod jego ciałem i ręka chwytała nic.
            // 0,78 → 0,71: po zmniejszeniu automatu gałka odjechała w lewo
            // i dłoń zatrzymywała się ~25 px przed nią (ramię nie sięgało).
            x: 0.70,
            y: 0.83,
            keys: [
              { t: 0, x: 0.70, y: 0.83, rotation: 0 },
              { t: 0.42, x: 0.695, y: 0.83, rotation: -8 },
              { t: 0.66, x: 0.698, y: 0.83, rotation: -2 },
              { t: 1, x: 0.70, y: 0.83, rotation: 0 },
            ],
          }),
        ],
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 7a (wolne zbliżenie na bębny) ----------
      makeShot({
        id: 'krakow-07a-cytryny',
        text: 'Kurna, niestety – zamiast trzech siódemek wyskoczyły same cytryny i napis „Spróbuj ponownie, frajerze”.',
        voiceNote:
          'Każde słowo równo z obrazem: „siódemek” z nadzieją, „cytryny” z rezygnacją, a napis z ekranu odczytaj jak lektora reklamy.',
        background: 'room-kasyno',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        // Bohater ZOSTAJE w kadrze — stoi dokładnie tam, gdzie w scenie 6,
        // zamiast znikać, gdy kamera najedzie na bębny.
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'sad',
            armPose: 'rest',
            flipX: true,
            scale: 0.9,
            x: 0.70,
            y: 0.83,
          }),
        ],
        pauseAfterSec: 0.4,
      }),

      // ---------- SCENA 7b (Andrzej „poważny”) ----------
      makeShot({
        id: 'krakow-07b-wryty',
        text: 'Andrzej stał tam jak wryty, gapiąc się na ten pusty ekran.',
        voiceNote:
          'Zupełnie bez emocji, jakbyś opisywał pomnik. Pauza po „jak wryty” — twarz Andrzeja ma mówić sama.',
        background: 'room-kasyno',
        // powolne odjechanie kamery — kadr nie może stać jak slajd
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            // Ta sama pozycja, co w 6 i 7a — bohater nie „teleportuje się” w bok.
            emotion: 'serious',
            armPose: 'rest',
            flipX: true,
            scale: 0.9,
            x: 0.70,
            y: 0.83,
            // „Stał jak wryty” — ale nie martwy: oddech i drżenie powieki.
            motion: 'float',
          }),
        ],
        pauseAfterSec: 0.5,
      }),

      // ---------- SCENA 8 ----------
      makeShot({
        id: 'krakow-08-honor',
        text: 'Przegrać dwa pięćdziesiąt to niby żaden przypał, ale dla Andrzeja to była sprawa honoru.',
        voiceNote:
          'Tryb narratora. Monety pojawiają się na ekranie, gdy mówisz „dwa pięćdziesiąt”. Na „sprawa honoru” — powaga godna sądu.',
        background: 'solid-cyan',
        // Kadr stał 118 klatek — delikatne przechylenie „z ręki” trzyma go żywym.
        camera: 'dutch-tilt',
        emotion: 'deadpan',
        armPose: 'shrug',
        speakerSlot: 'closeup-center',
        // 1,0 → 0,86: w pionie dłoń z monetami siedziała przy samej krawędzi,
        // więc stos monet wychodził za kadr. Mniejsza sylwetka cofa rękę do środka.
        speakerScale: 0.86,
        prop: {
          id: 'monety-2-50',
          // Monety wisiały w powietrzu metr od ręki. Teraz leżą w otwartej
          // dłoni bohatera (kotwica `hand`), więc nie „lewitują” w kadrze.
          x: 0.2,
          y: 0.46,
          // 1,25 → 1,0: w pionie monety wychodziły za prawą krawędź kadru
          // (dłoń siedzi przy samej ramie).
          scale: 1.0,
          rotation: 6,
          stickerOutline: true,
          // Kotwica `hand`: monety leżą w otwartej dłoni (przy `free` wisiały
          // metr od ręki, co łamało zasadę „rekwizyt trzymany albo odłożony”).
          anchor: 'hand',
        },
        propEnterAt: 0.06,
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 9 ----------
      makeShot({
        id: 'krakow-09-wyjscie',
        text: 'Wyszedł z lokalu wkurzony na maksa, kopnął w pustą puszkę po harnasiu i stwierdził, że ten świat jest ustawiony pod grubych graczy.',
        voiceNote:
          'Trzy uderzenia: drzwi, kopnięcie, puenta. Ostatnie zdanie rzuć jak wyrok — „ustawiony pod grubych graczy”.',
        background: 'room-kasyno-street',
        // Ta sama zasada co w scenie 3: kamera podjeżdża do fasady, a nie
        // bohater rośnie. W skali 0,78 bez zbliżenia był DWA razy wyższy od
        // drzwi kasyna, przy których stoi.
        bgZoom: 1.4,
        camera: 'pan-right',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'angry',
            armPose: 'point',
            // Stopy na chodniku, który po zbliżeniu tła leży na 0,73.
            scale: 0.66,
            x: 0.38,
            y: 0.785,
            keys: [
              { t: 0, x: 0.28, y: 0.785, rotation: 0 },
              { t: 0.42, x: 0.36, y: 0.785, rotation: 0 },
              { t: 0.56, x: 0.38, y: 0.777, rotation: -10 },
              { t: 0.72, x: 0.4, y: 0.785, rotation: -2 },
              { t: 1, x: 0.42, y: 0.785, rotation: 0 },
            ],
          }),
        ],
        overlay: 'speed-lines',
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 10 ----------
      makeShot({
        id: 'krakow-10-ladowanie',
        text: 'I wtedy, dokładnie w tej samej sekundzie, na samym środku Rynku Głównego w Krakowie wylądował prywatny odrzutowiec,',
        voiceNote:
          'Eskalacja: każde zdanie krócej, jak uderzenia. Na „wylądował” — huk i kurz, gołębie w panice.',
        background: 'room-rynek',
        camera: 'flash-invert',
        speakerId: 'narrator',
        overlay: 'speed-lines',
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 11 ----------
      makeShot({
        id: 'krakow-11-lebron',
        text: 'z którego wysiadł nie kto inny, tylko LeBron James.',
        voiceNote:
          'Kamera najpierw trzyma schody, dopiero na „LeBron James” podjeżdża do twarzy. Zwolnij na nazwisku — to objawienie.',
        background: 'room-rynek',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_LEBRON, 'center', {
            emotion: 'chad',
            armPose: 'rest',
            // Skala człowieka wobec samolotu (kadłub ~1,5× wyższy od niego).
            scale: 0.5,
            keys: [
              // Wychodzi po schodach (drzwi samolotu są po lewej stronie kadłuba),
              // więc stoi blisko nich, a nie na drugim końcu płyty.
              // Stoi na schodach pod drzwiami samolotu (drzwi są na x ~0,2).
              // 0,17–0,20 → 0,26–0,29: w pionie kamera (zoom 1,15) wypychała
              // LeBrona za lewą krawędź — widać było pół sylwetki.
              { t: 0, x: 0.26, y: 0.845 },
              { t: 0.32, x: 0.27, y: 0.848 },
              { t: 0.64, x: 0.28, y: 0.844 },
              { t: 1, x: 0.29, y: 0.845 },
            ],
            enterAt: 0.04,
          }),
        ],
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 12 ----------
      makeShot({
        id: 'krakow-12-rynek-bida',
        text: 'Król koszykówki miał akurat totalnie wywalone na treningi i uznał, że Sukiennice i Kościół Mariacki to jakaś straszna bida z nędzą, zero rozmachu, brakuje tu klimatu.',
        voiceNote:
          'Z wyższością: „bida z nędzą” przeciągnij, „zero rozmachu” rzuć jak wyrok, na końcu westchnienie znudzonego miliardera.',
        background: 'room-rynek',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_LEBRON, 'center', {
            emotion: 'ironic',
            armPose: 'point',
            scale: 0.56,
            x: 0.7,
            y: 0.83,
            keys: [
              { t: 0, x: 0.62, y: 0.83 },
              { t: 0.5, x: 0.67, y: 0.828 },
              { t: 1, x: 0.72, y: 0.83 },
            ],
          }),
        ],
        prop: {
          id: 'papiery-trening',
          x: 0.72,
          y: 0.44,
          scale: 0.7,
          rotation: -14,
          stickerOutline: true,
          anchor: 'free',
        },
        propEnterAt: 0.08,
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 13 ----------
      makeShot({
        id: 'krakow-13-ekipy',
        text: 'LeBron splunął w dłonie, zamówił dziesięć ekip z wyburzeniówki na już',
        voiceNote:
          'Dynamicznie: plunięcie, przetarcie dłoni, potem „dziesięć ekip” jak rozkaz przez megafon. Na „na już” — twardo.',
        background: 'room-rynek',
        camera: 'shake',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_LEBRON, 'center', {
            emotion: 'suspicious',
            armPose: 'flex',
            scale: 0.74,
            x: 0.42,
            y: 0.84,
            motion: 'none',
          }),
          // Dwaj ludzie ekipy — mniejszy i bliżej środka, żeby nie zjeżdżali
          // na krawędź kadru i nie nachodzili na siebie (zgłoszenie właściciela).
          actor(KRAKOW_BUDOWLANIEC, 'right', {
            emotion: 'smile',
            armPose: 'both-up',
            scale: 0.46,
            x: 0.72,
            y: 0.84,
            enterAt: 0.5,
            motion: 'pop',
          }),
          actor(KRAKOW_BUDOWLANIEC_SZEF, 'right', {
            emotion: 'serious',
            armPose: 'point',
            scale: 0.44,
            // 0,88 → 0,84: w pionie kadr ucinał go w połowie sylwetki.
            x: 0.84,
            y: 0.84,
            flipX: true,
            enterAt: 0.58,
            motion: 'pop',
          }),
        ],
        overlay: 'speed-lines',
        pauseAfterSec: 0.26,
      }),

      // ---------- SCENA 14 ----------
      makeShot({
        id: 'krakow-14-hejnal',
        text: 'i zanim hejnalista zdążył zagrać do połowy, cały krakowski rynek zamienił się w wielką kupę gruzu.',
        voiceNote:
          'Najpierw spokojnie jak co dzień, na „do połowy” urywasz, a końcówkę mówisz przez kurz i huk walących się murów.',
        background: 'room-hejnal-tower',
        camera: 'punch-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_HEJNALISTA, 'center', {
            emotion: 'shock',
            armPose: 'hold',
            // 1.0 + punch-zoom robiło z niego olbrzyma nad parapetem (48 warstw
            // cegieł wysokości). 0.82 mieści go w skali wieży.
            scale: 0.82,
            x: 0.5,
            y: 0.83,
          }),
        ],
        prop: {
          id: 'trabka',
          x: 0.6,
          y: 0.635,
          scale: 1.12,
          rotation: -6,
          stickerOutline: true,
          anchor: 'free',
        },
        pauseAfterSec: 0.34,
      }),

      // ---------- SCENA 15 ----------
      makeShot({
        id: 'krakow-15-budowa',
        text: 'Ludzie w szoku, gołębie w panice, a LeBron na luziku wyciągnął plany architektoniczne i kazał stawiać w tym miejscu wierną replikę klasztoru na Monte Cassino – w skali jeden do jednego,',
        voiceNote:
          'Tempo budowy: coraz szybciej, rytmicznie, jak relacja z placu budowy. „W skali jeden do jednego” — z naciskiem.',
        background: 'room-rynek-gruz',
        camera: 'pan-right',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_LEBRON, 'center', {
            emotion: 'ironic',
            armPose: 'hold',
            scale: 0.68,
            x: 0.5,
            y: 0.84,
          }),
          actor(KRAKOW_BUDOWLANIEC_SZEF, 'left', {
            emotion: 'serious',
            armPose: 'point',
            scale: 0.52,
            x: 0.24,
            y: 0.84,
            motion: 'bob',
          }),
          actor(KRAKOW_BUDOWLANIEC, 'left', {
            emotion: 'smile',
            armPose: 'flex',
            scale: 0.5,
            x: 0.1,
            y: 0.84,
            motion: 'waddle',
            keys: [
              { t: 0, x: 0.06, y: 0.84 },
              { t: 1, x: 0.16, y: 0.84 },
            ],
          }),
          // Gag: wieża łamie się pod hejnalistą i wywraca go z kadru.
          actor(KRAKOW_HEJNALISTA, 'right', {
            emotion: 'panic',
            armPose: 'both-up',
            scale: 0.3,
            // 0,90 → 0,84: w pionie kadr ucinał pół hejnalisty, zanim jeszcze
            // wieża zdążyła go zrzucić.
            x: 0.84,
            y: 0.4,
            keys: [
              { t: 0, x: 0.84, y: 0.4, rotation: 0 },
              { t: 0.26, x: 0.84, y: 0.4, rotation: 0 },
              { t: 0.44, x: 0.84, y: 0.46, rotation: 24 },
              { t: 0.72, x: 0.85, y: 0.78, rotation: 58 },
              { t: 1, x: 0.86, y: 1.12, rotation: 92 },
            ],
          }),
        ],
        prop: {
          id: 'pergamin-plan',
          // Plan ma wychodzić Z DŁONI LeBrona (dłoń na ~0,59 / 0,74), a nie
          // wisieć 55 px nad nią.
          x: 0.62,
          y: 0.66,
          scale: 1.05,
          rotation: -8,
          stickerOutline: true,
          anchor: 'free',
        },
        propEnterAt: 0.2,
        overlay: 'speed-lines',
        pauseAfterSec: 0.26,
      }),

      // ---------- SCENA 16 ----------
      makeShot({
        id: 'krakow-16-zbroja',
        text: 'z pełnym uzbrojeniem i włoskim słońcem z lamp ledowych.',
        voiceNote:
          'Tryb narratora. Zbroja wjeżdża na „uzbrojeniem”, lampy LED zapalają się na „słońcem z lamp ledowych” — nie wcześniej.',
        background: 'solid-dark',
        camera: 'slow-zoom',
        emotion: 'chad',
        armPose: 'crossed',
        // Nie closeup: przy closeupie w 9:16 zbroja nie miała gdzie stanąć
        // (wychodziła za krawędź i lądowała na twarzy bohatera).
        speakerSlot: 'left',
        speakerScale: 0.9,
        prop: {
          id: 'zbroja',
          // Stojak stał o 0,09 h NIŻEJ niż stopy ODLOTka (zbroja „zapadała się”
          // w podłogę) i była od niego o 1/3 niższa. Teraz podstawa na tej samej
          // linii (0,80 h) i wzrost niemal równy bohaterowi (1,8).
          x: 0.72,
          y: 0.567,
          scale: 1.8,
          rotation: 0,
          stickerOutline: true,
          anchor: 'free',
        },
        propEnterAt: 0.22,
        pauseAfterSec: 0.32,
      }),

      // ---------- SCENA 17 ----------
      makeShot({
        id: 'krakow-17-paker',
        text: 'Budowa poszła w jedną noc, bez lipy i bez żadnych pozwoleń, bo kto niby podskoczy dwumetrowemu pakerowi z NBA?',
        voiceNote:
          'Tryb narratora. LeBron pojawia się dokładnie na „dwumetrowemu pakerowi z NBA” i jest dwa razy wyższy od ODLOTka. Pytanie na końcu — z przekąsem.',
        background: 'solid-purple',
        camera: 'zoom-out',
        // W pionie postacie stoją w dolnej połowie, a góra kadru była pusta
        // (fiolet bez niczego). Kreski ruchu wypełniają ją energią i kadr
        // nie wygląda jak urwany.
        overlay: 'speed-lines',
        emotion: 'confused',
        armPose: 'shrug',
        speakerSlot: 'peek-left',
        speakerScale: 0.5,
        extras: [
          // LeBron jest w kadrze od pierwszej klatki (wcześniej wjeżdżał na 0.74
          // i większość ujęcia była pusta — zgłoszenie właściciela).
          actor(KRAKOW_LEBRON, 'center', {
            emotion: 'chad',
            armPose: 'crossed',
            x: 0.68,
            y: 0.86,
            scale: 1.1,
            motion: 'pulse',
          }),
          actor(KRAKOW_BUDOWLANIEC, 'left', {
            emotion: 'shock',
            armPose: 'both-up',
            x: 0.24,
            y: 0.84,
            scale: 0.46,
          }),
        ],
        pauseAfterSec: 0.36,
      }),

      // ---------- SCENA 18 ----------
      makeShot({
        id: 'krakow-18-patron',
        text: 'Rano krakowiacy przecierali oczy ze zdumienia, bo zamiast kwiaciarek pod Adasiem stały potężne mury opactwa. LeBron założył na siebie habit z kapturem, wrzucił na szyję złoty łańcuch, ogłosił się oficjalnym patronem tego nowego Monte Cassino i zaczął pobierać myto za wejście w postaci rzutów osobistych.',
        voiceNote:
          'Długie ujęcie — podziel je na trzy części: zdumienie miasta, habit i łańcuch, myto w rzutach osobistych. Ostatnie zdanie z rozbawieniem.',
        background: 'room-montecassino',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_LEBRON_HABIT, 'center', {
            emotion: 'chad',
            armPose: 'point',
            scale: 0.9,
            x: 0.5,
            y: 0.8,
          }),
          actor(KRAKOW_GAP, 'peek-left', {
            emotion: 'shock',
            armPose: 'both-up',
            scale: 0.58,
            x: 0.2,
            y: 0.79,
          }),
          actor(KRAKOW_GAP_DRUGI, 'peek-right', {
            emotion: 'shock',
            armPose: 'hold',
            scale: 0.58,
            x: 0.84,
            y: 0.79,
          }),
        ],
        pauseAfterSec: 0.32,
      }),

      // ---------- SCENA 19 ----------
      makeShot({
        id: 'krakow-19-andrzej',
        text: 'A co z Andrzejem Cieślikiem?',
        voiceNote: 'Tryb narratora. Wzruszenie ramion i pytanie zawieszone w powietrzu — pauza przed odpowiedzią.',
        background: 'solid-cyan',
        camera: 'punch-zoom',
        emotion: 'awkward',
        armPose: 'shrug',
        speakerSlot: 'closeup-center',
        speakerScale: 0.96,
        pauseAfterSec: 0.45,
      }),

      // ---------- SCENA 20 ----------
      makeShot({
        id: 'krakow-20-autobus',
        text: 'Andrzej przyjechał akurat do Krakowa na stopa, żeby odreagować tę swoją życiową porażkę z kasyna.',
        voiceNote:
          'Z rozbawieniem: autobus hamuje, człowiek leci do przodu i łapie rurę. Efekt hamowania podkreśl oddechem.',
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
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 21 ----------
      makeShot({
        id: 'krakow-21-brama',
        text: 'Zobaczył ten gigantyczny klasztor zamiast Sukiennic, podszedł pod bramę, spojrzał w górę na LeBrona i krzyknął: „Te, mordo, nie pożyczysz dwa pięćdziesiąt na odegranie się?”.',
        voiceNote:
          'Narracja spokojna, a cytat krzyczysz jak przez cały Rynek — „te, mordo” z pełną bezczelnością, „dwa pięćdziesiąt” z nadzieją.',
        background: 'room-montecassino',
        camera: 'slow-zoom',
        speakerId: 'narrator',
        extras: [
          // Zmęczony (nie przestraszony), łapie uchwyt bramy i wisi na nim —
          // wcześniej „latał” w powietrzu z podniesionymi rękami.
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'tired',
            armPose: 'hold',
            scale: 0.52,
            x: 0.37,
            y: 0.84,
            flipX: true,
            motion: 'bob',
            keys: [
              { t: 0, x: 0.37, y: 0.84, rotation: 0 },
              { t: 0.55, x: 0.37, y: 0.84, rotation: 0 },
              { t: 1, x: 0.37, y: 0.84, rotation: -2 },
            ],
          }),
          actor(KRAKOW_LEBRON_HABIT, 'center', {
            emotion: 'chad',
            armPose: 'rest',
            scale: 0.54,
            x: 0.56,
            y: 0.44,
          }),
        ],
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 22 ----------
      makeShot({
        id: 'krakow-22-pieciozlotowka',
        text: 'LeBron spojrzał na niego z góry, uśmiechnął się pod nosem, rzucił mu z murów złotą pięciozłotówkę i mianował go swoim głównym zastępcą od pilnowania porządku.',
        voiceNote:
          'Z uznaniem: „spojrzał z góry” dosłownie, „uśmiechnął się pod nosem” ciepło, a nominację ogłoś jak dekret.',
        background: 'room-montecassino',
        camera: 'punch-zoom',
        speakerId: 'narrator',
        extras: [
          actor(KRAKOW_LEBRON_HABIT, 'center', {
            emotion: 'smile',
            armPose: 'point',
            scale: 0.56,
            x: 0.55,
            y: 0.44,
            flipX: true,
          }),
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'shock',
            armPose: 'both-up',
            scale: 0.52,
            x: 0.34,
            y: 0.86,
            flipX: true,
          }),
        ],
        pauseAfterSec: 0.36,
      }),

      // ---------- SCENA 23 ----------
      makeShot({
        id: 'krakow-23-final',
        text: 'I tak Andrzej z największego przegrywa osiedla stał się prawą ręką patrona krakowskiego Monte Cassino.',
        voiceNote:
          'Tryb narratora, ciepłe domknięcie klamry. Po prawej biedny Andrzej, po lewej on w garniturze i okularach z napisem „ZASTĘPCA”.',
        background: 'solid-yellow',
        camera: 'zoom-out',
        emotion: 'smile',
        armPose: 'wave',
        speakerSlot: 'closeup-center',
        // 0,6 → 0,78: przy 0,6 narrator był tak nisko, że napisy ucinały go
        // na brodzie i w kadrze zostawała sama górna połowa głowy.
        speakerScale: 0.78,
        extras: [
          // Scenariusz: biedny Andrzej po LEWEJ, zastępca w garniturze po PRAWEJ
          // (wcześniej strony były zamienione — zgłoszenie właściciela).
          actor(KRAKOW_ANDRZEJ, 'left', {
            emotion: 'sad',
            armPose: 'rest',
            x: 0.16,
            y: 0.8,
            scale: 0.68,
            flipX: true,
          }),
          actor(KRAKOW_ANDRZEJ_ZASTEPCA, 'right', {
            emotion: 'chad',
            armPose: 'thumbs-up',
            x: 0.84,
            y: 0.8,
            scale: 0.68,
            flipX: true,
          }),
        ],
        pauseAfterSec: 0.6,
      }),
    ],
  };
}
