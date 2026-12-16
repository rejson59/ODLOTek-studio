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
import { WODA_KUPUJACY, WODA_ODLOTEK_CZAPKA } from './wodaNaTelefonieCast';

/**
 * ODCINEK „WODA NA TELEFONIE” („Wylałem wodę na telefon… i sprzedała mnie na Vinted”)
 * — realizacja scenariusza właściciela 1:1 (story_id: 1a130280-b23d-4150-be6e-0de64575c480).
 *
 * Zasady produkcji:
 *  • Tekst ujęć = dosłowny cytat ze scenariusza (27 scen + ostatni gag Kupującego + nieme cięcie do czerni = 32 ujęcia).
 *  • Głos nagrywa właściciel później (`demoVoiceMode: 'silent'`, czyste wskazówki reżyserskie w `voiceNote`).
 *  • Ciągłość wizualna: w scenach 1–18 ODLOTek nosi czapkę `ODLOT`; w scenie 19 czapka wyskakuje mu z głowy
 *    po komunikacie „SPRZEDANE”; od sceny 20 do końca występuje bez czapki; od sceny 21 mieszkanie jest puste;
 *    od sceny 27a nosi na bluzie metkę „15 ZŁ”.
 *  • Format odcinka zgodny ze scenariuszem: 16:9.
 */
export const WODA_NA_TELEFONIE_STORY_ID = '1a130280-b23d-4150-be6e-0de64575c480';
export const WODA_NA_TELEFONIE_EPISODE_ID = 'ep-woda-na-telefonie';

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

const buyerVoice = (): VoiceEffectSettings => ({
  ...cleanVoice(),
  presetId: 'buddy',
});

/** Czas ujęcia z liczby słów — spójny z pozostałymi odcinkami w studiu. */
const shotDuration = (text: string, min = 2.4, max = 13) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return min;
  return Math.max(min, Math.min(max, Number((words / 2.65 + 0.92).toFixed(2))));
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
};

const actor = (characterId: string, slot: StageSlot, options: ActorOptions = {}): SceneCastMember => ({
  characterId,
  slot,
  emotion: options.emotion ?? 'chill',
  armPose: options.armPose ?? 'rest',
  flipX: options.flipX ?? false,
  scale: options.scale ?? 0.96,
  ...(options.x !== undefined ? { x: options.x } : {}),
  ...(options.y !== undefined ? { y: options.y } : {}),
  ...(options.rotation !== undefined ? { rotation: options.rotation } : {}),
  ...(options.motion ? { motion: options.motion } : {}),
  ...(options.z !== undefined ? { z: options.z } : {}),
  ...(options.keys ? { keys: options.keys } : {}),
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
  speakerPosition?: { x: number; y: number };
  speakerFlipX?: boolean;
  speakerScale?: number;
  extras?: SceneCastMember[];
  overlay?: OverlayEffect;
  pauseAfterSec?: number;
  voiceEffects?: VoiceEffectSettings;
  muteBgm?: boolean;
  minDurationSec?: number;
  transitionOut?: 'none' | 'fade';
};

const makeShot = (shot: AuthoredShot): Scene => ({
  id: shot.id,
  speakerId: shot.speakerId ?? 'narrator',
  text: shot.text,
  emotion: shot.emotion ?? 'chill',
  armPose: shot.armPose ?? 'rest',
  speakerSlot: shot.speakerSlot ?? 'peek-left',
  ...(shot.speakerPosition ? { speakerPosition: shot.speakerPosition } : {}),
  speakerFlipX: shot.speakerFlipX ?? false,
  speakerScale: shot.speakerScale ?? 0.5,
  extras: shot.extras ?? [],
  background: shot.background,
  camera: shot.camera,
  overlay: shot.overlay ?? 'none',
  durationSec: shotDuration(shot.text, shot.minDurationSec),
  pauseAfterSec: shot.pauseAfterSec ?? 0.18,
  voiceEffects: shot.voiceEffects ?? cleanVoice(),
  voiceNote: shot.voiceNote,
  ...(shot.muteBgm ? { muteBgm: true } : {}),
  ...(shot.transitionOut ? { transitionOut: shot.transitionOut } : {}),
});

/** Wszystkie 32 ID ujęć w dokładnej kolejności scenariusza. */
export const WODA_NA_TELEFONIE_SCENE_IDS = [
  'woda-01-zalanie',
  'woda-02-zycie',
  'woda-03-groza',
  'woda-04-kasyno',
  'woda-05-gracz',
  'woda-06-automat',
  'woda-07-wygrana',
  'woda-08-szacunek',
  'woda-09-bank',
  'woda-10a-podzial',
  'woda-10b-cisza',
  'woda-11-fortnite',
  'woda-12-skrzynka',
  'woda-13-niesprawiedliwosc',
  'woda-14-tiktok',
  'woda-15-sesja',
  'woda-16-miliony',
  'woda-17-porownanie',
  'woda-18-vinted',
  'woda-19-czapka',
  'woda-20-krzeslo',
  'woda-21-wyprzedaz',
  'woda-22-mieszkanie',
  'woda-23-ogloszenie',
  'woda-24-obraza',
  'woda-25-wiadomosc',
  'woda-26a-negocjacje',
  'woda-26b-zeszla',
  'woda-27a-final-kariera',
  'woda-27b-final-wartosc',
  'woda-28-kupujacy',
  'woda-29-ciecie',
] as const;

export function createWodaNaTelefonieEpisode(): Episode {
  return {
    id: WODA_NA_TELEFONIE_EPISODE_ID,
    title: 'Woda na telefonie',
    description:
      'Wylałem wodę na telefon… i sprzedała mnie na Vinted. Pełna realizacja scenariusza (27 scen + finałowy gag): kasyno KROPELKA i 20 000 zł, konto bankowe, legendarny token w Fortnite, 5 milionów wyświetleń na TikToku oraz wyprzedaż mieszkania i samego ODLOTka na Vinted.',
    aspectRatio: '16:9',
    subtitleStyle: 'classic',
    bgmId: 'lofi',
    bgmVolume: 0.1,
    bgmDucking: true,
    boilEnabled: true,
    includeIntro: true,
    includeOutro: true,
    outroText: 'SUBSKRYBUJ ODLOTek!',
    demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes: [
      // ---------- SCENA 1 — Niewinne zalanie ----------
      makeShot({
        id: 'woda-01-zalanie',
        text: 'Pewnego dnia wylałem wodę na telefon.',
        voiceNote:
          'Spokojne, niewinne otwarcie historii. Szklanka przechyla się w zwolnionym tempie — daj wybrzmieć końcówce zdania.',
        background: 'room-woda-desk',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'chill',
            armPose: 'rest',
            scale: 0.96,
            x: 0.34,
            y: 0.86,
            keys: [
              { t: 0, x: 0.34, y: 0.86, rotation: 0 },
              { t: 0.28, x: 0.37, y: 0.86, rotation: 9 },
              { t: 0.52, x: 0.38, y: 0.86, rotation: 11 },
              { t: 1, x: 0.37, y: 0.86, rotation: 7 },
            ],
          }),
        ],
        minDurationSec: 3.4,
        pauseAfterSec: 0.25,
      }),

      // ---------- SCENA 2 — Telefon żyje własnym życiem ----------
      makeShot({
        id: 'woda-02-zycie',
        text: 'Ale zamiast się wyłączyć, telefon zaczął sam coś klikać.',
        voiceNote:
          'Z lekkim zdziwieniem — głowa ODLOTka podąża za Kroplą w lewo i w prawo, potem podejrzliwe spojrzenie.',
        background: 'room-woda-phone',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'confused',
            armPose: 'rest',
            scale: 1.04,
            x: 0.23,
            y: 0.88,
            keys: [
              { t: 0, x: 0.23, y: 0.88, rotation: 0 },
              { t: 0.28, x: 0.21, y: 0.88, rotation: -11 },
              { t: 0.58, x: 0.26, y: 0.88, rotation: 11 },
              { t: 0.82, x: 0.24, y: 0.88, rotation: 4 },
              { t: 1, x: 0.24, y: 0.88, rotation: 3 },
            ],
          }),
        ],
        minDurationSec: 3.8,
        pauseAfterSec: 0.2,
      }),

      // ---------- SCENA 3 — Chwila grozy ----------
      makeShot({
        id: 'woda-03-groza',
        text: 'Najpierw się przestraszyłem, że zaraz pokaże się moja historia przeglądania.',
        voiceNote:
          'Coraz szybsze, lekko spanikowane tempo! Na „historia przeglądania” rzuć nerwowo.',
        background: 'room-woda-phone',
        camera: 'micro-shake',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'panic',
            armPose: 'both-up',
            scale: 1.06,
            x: 0.22,
            y: 0.88,
            keys: [
              { t: 0, x: 0.21, y: 0.88, rotation: 2 },
              { t: 0.45, x: 0.27, y: 0.88, rotation: 8 },
              { t: 1, x: 0.30, y: 0.88, rotation: 12 },
            ],
          }),
        ],
        overlay: 'vignette',
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 4 — Kasyno ----------
      makeShot({
        id: 'woda-04-kasyno',
        text: 'Ale nie. Woda weszła na jakieś kasyno.',
        voiceNote:
          '„Ale nie” powiedz z wielką ulgą (westchnienie!), krótka pauza i zdziwione „Woda weszła na jakieś kasyno”.',
        background: 'room-woda-phone',
        camera: 'punch-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'chill',
            armPose: 'rest',
            scale: 1.04,
            x: 0.23,
            y: 0.88,
            keys: [
              { t: 0, x: 0.24, y: 0.88, rotation: -3 },
              { t: 0.44, x: 0.23, y: 0.88, rotation: -5 },
              { t: 0.65, x: 0.25, y: 0.88, rotation: 6 },
              { t: 1, x: 0.24, y: 0.88, rotation: 4 },
            ],
          }),
        ],
        minDurationSec: 3.2,
        pauseAfterSec: 0.22,
      }),

      // ---------- SCENA 5 — Nowy gracz ----------
      makeShot({
        id: 'woda-05-gracz',
        text: 'Założyła sobie konto szybciej, niż ja potrafię wpisać hasło do własnego Wi-Fi.',
        voiceNote:
          'Żwawo, z autoironią na końcówce o Wi-Fi. Na ekranie formularz klika się ekspresowo pod nickiem KROPELKA.',
        background: 'room-woda-phone',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'shock',
            armPose: 'rest',
            scale: 1.04,
            x: 0.23,
            y: 0.88,
            keys: [
              { t: 0, x: 0.23, y: 0.88, rotation: -5 },
              { t: 0.28, x: 0.24, y: 0.88, rotation: 6 },
              { t: 0.56, x: 0.23, y: 0.88, rotation: -4 },
              { t: 0.82, x: 0.23, y: 0.88, rotation: 0 },
              { t: 1, x: 0.23, y: 0.88, rotation: 0 },
            ],
          }),
        ],
        pauseAfterSec: 0.22,
      }),

      // ---------- SCENA 6 — Automat ----------
      makeShot({
        id: 'woda-06-automat',
        text: 'Kliknęła w automat, a ja już widziałem, jak przegrywa wszystkie moje pieniądze.',
        voiceNote:
          'Narastające napięcie: bębny kręcą się i zwalniają, po czole spływa kropla potu.',
        background: 'room-woda-phone',
        camera: 'micro-shake',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'panic',
            armPose: 'rest',
            scale: 1.06,
            x: 0.24,
            y: 0.88,
            keys: [
              { t: 0, x: 0.23, y: 0.88, rotation: 4 },
              { t: 0.5, x: 0.25, y: 0.88, rotation: 8 },
              { t: 1, x: 0.26, y: 0.88, rotation: 9 },
            ],
          }),
        ],
        pauseAfterSec: 0.28,
      }),

      // ---------- SCENA 7 — Wygrana ----------
      makeShot({
        id: 'woda-07-wygrana',
        text: 'Tyle że ta woda w kilka sekund wygrała dwadzieścia tysięcy złotych.',
        voiceNote:
          'Z niedowierzaniem — akcent na „dwadzieścia tysięcy złotych” równo z wybuchem konfetti na ekranie.',
        background: 'room-woda-phone',
        camera: 'punch-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'shock',
            armPose: 'rest',
            scale: 1.05,
            x: 0.23,
            y: 0.88,
            motion: 'float',
          }),
        ],
        minDurationSec: 4.1,
        pauseAfterSec: 0.35,
      }),

      // ---------- SCENA 8 — Szacunek do specjalisty ----------
      makeShot({
        id: 'woda-08-szacunek',
        text: 'W tym momencie uznałem, że nie będę jej przeszkadzał. Ewidentnie wiedziała, co robi.',
        voiceNote:
          'Z pełnym, komediowym respektem — ODLOTek poprawia bluzę i kłania się Kropli, a ta go ignoruje.',
        background: 'room-woda-desk',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'smile',
            armPose: 'crossed',
            scale: 0.96,
            x: 0.34,
            y: 0.86,
            keys: [
              { t: 0, x: 0.34, y: 0.86, rotation: 0 },
              { t: 0.32, x: 0.34, y: 0.85, rotation: -3 },
              { t: 0.56, x: 0.36, y: 0.86, rotation: 17 },
              { t: 0.84, x: 0.34, y: 0.86, rotation: 0 },
              { t: 1, x: 0.34, y: 0.86, rotation: 0 },
            ],
          }),
        ],
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 9 — Sprawy bankowe ----------
      makeShot({
        id: 'woda-09-bank',
        text: 'Potem założyła konto bankowe i przelała tam całą wygraną.',
        voiceNote:
          'Rzeczowo, jakbyś opisywał sprawną księgową. ODLOTek próbuje robić notatki i się poddaje.',
        background: 'room-woda-phone',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'serious',
            armPose: 'hold',
            scale: 1.02,
            x: 0.21,
            y: 0.88,
            keys: [
              { t: 0, x: 0.21, y: 0.88, rotation: 3 },
              { t: 0.35, x: 0.22, y: 0.88, rotation: 6 },
              { t: 0.68, x: 0.21, y: 0.88, rotation: 2 },
              { t: 1, x: 0.21, y: 0.88, rotation: -3 },
            ],
          }),
        ],
        minDurationSec: 3.9,
        pauseAfterSec: 0.2,
      }),

      // ---------- SCENA 10a — Próba podziału (cz. 1) ----------
      makeShot({
        id: 'woda-10a-podzial',
        text: 'Próbowałem jej wyjaśnić, że to mój telefon, więc może podzielimy się po połowie.',
        voiceNote:
          'Ugodowo, z lekką prośbą w głosie — „mój telefon… po połowie”. Zostaw krótką pauzę przed puentą.',
        background: 'room-woda-phone',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'fake-smile',
            armPose: 'point',
            scale: 1.04,
            x: 0.24,
            y: 0.88,
            motion: 'bob',
          }),
        ],
        pauseAfterSec: 0.36,
      }),

      // ---------- SCENA 10b — Próba podziału (cz. 2: odrzucenie) ----------
      makeShot({
        id: 'woda-10b-cisza',
        text: 'Nie chciała ze mną rozmawiać.',
        voiceNote:
          'Krótko i zupełnie sucho — Kropla odjeżdża na drugi koniec ekranu, ODLOTek opuszcza ręce.',
        background: 'room-woda-phone',
        camera: 'zoom-out',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'deadpan',
            armPose: 'rest',
            scale: 1.04,
            x: 0.24,
            y: 0.88,
            motion: 'float',
          }),
        ],
        minDurationSec: 2.6,
        pauseAfterSec: 0.38,
      }),

      // ---------- SCENA 11 — Fortnite ----------
      makeShot({
        id: 'woda-11-fortnite',
        text: 'Myślałem, że teraz zacznie wydawać te pieniądze. Ale ona weszła na moje konto w Fortnite.',
        voiceNote:
          'Pierwsze zdanie spokojnie, drugie z nagłą podejrzliwością — ODLOTek podjeżdża krzesłem bliżej.',
        background: 'room-woda-desk',
        camera: 'pan-right',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'suspicious',
            armPose: 'rest',
            scale: 0.96,
            x: 0.29,
            y: 0.86,
            keys: [
              { t: 0, x: 0.29, y: 0.86, rotation: 0 },
              { t: 0.2, x: 0.29, y: 0.86, rotation: 2 },
              { t: 0.65, x: 0.36, y: 0.86, rotation: 6 },
              { t: 1, x: 0.36, y: 0.86, rotation: 5 },
            ],
          }),
        ],
        pauseAfterSec: 0.2,
      }),

      // ---------- SCENA 12 — Legendarna skrzynka ----------
      makeShot({
        id: 'woda-12-skrzynka',
        text: 'Wylądowała, otworzyła pierwszą skrzynkę i po pięciu sekundach znalazła ten legendarny, ultra rzadki token.',
        voiceNote:
          'Wyraźna frustracja i szok na „po pięciu sekundach” oraz „legendarny, ultra rzadki token” — ekran zalewa złoty blask!',
        background: 'room-woda-phone',
        camera: 'punch-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'shock',
            armPose: 'rest',
            scale: 1.06,
            x: 0.24,
            y: 0.88,
            keys: [
              { t: 0, x: 0.22, y: 0.88, rotation: 3 },
              { t: 0.42, x: 0.255, y: 0.88, rotation: 7 },
              { t: 0.68, x: 0.295, y: 0.88, rotation: 10 },
              { t: 1, x: 0.295, y: 0.88, rotation: 10 },
            ],
          }),
        ],
        minDurationSec: 4.8,
        pauseAfterSec: 0.28,
      }),

      // ---------- SCENA 13 — Niesprawiedliwość ----------
      makeShot({
        id: 'woda-13-niesprawiedliwosc',
        text: 'Ja go szukałem tyle czasu, że na widok skrzynki otwierają mi się już ręce automatycznie.',
        voiceNote:
          'Z głębokim żalem gracza. W tle rośnie stos pustych skrzynek, a na koniec jedna spada ODLOTkowi na głowę.',
        background: 'room-woda-desk',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'deadpan',
            armPose: 'rest',
            scale: 0.96,
            x: 0.34,
            y: 0.86,
            keys: [
              { t: 0, x: 0.34, y: 0.86, rotation: 0 },
              { t: 0.82, x: 0.34, y: 0.86, rotation: 0 },
              { t: 0.89, x: 0.34, y: 0.88, rotation: -4 },
              { t: 1, x: 0.34, y: 0.87, rotation: -2 },
            ],
          }),
        ],
        minDurationSec: 4.4,
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 14 — Nowa kariera ----------
      makeShot({
        id: 'woda-14-tiktok',
        text: 'Ale widocznie granie jej się znudziło, bo chwilę później założyła sobie TikToka.',
        voiceNote:
          'Z niedowierzaniem, lekko przyspieszając — ODLOTek wychyla się zza telefonu i patrzy, jak zakłada konto.',
        background: 'room-woda-phone',
        camera: 'slow-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'suspicious',
            armPose: 'rest',
            scale: 1.02,
            x: 0.31,
            y: 0.87,
            keys: [
              { t: 0, x: 0.34, y: 0.87, rotation: -3 },
              { t: 0.45, x: 0.27, y: 0.87, rotation: -10 },
              { t: 1, x: 0.28, y: 0.87, rotation: -8 },
            ],
          }),
        ],
        pauseAfterSec: 0.2,
      }),

      // ---------- SCENA 15 — Sesja zdjęciowa ----------
      makeShot({
        id: 'woda-15-sesja',
        text: 'Zrobiła sobie zdjęcie. Nawet nie wiem, jakim cudem, ale wyszła na nim lepiej ode mnie.',
        voiceNote:
          'Rozbawiona rezygnacja. Błysk migawki wypada w połowie zdania — po nim zostaje podgląd z jednym okiem ODLOTka.',
        background: 'room-woda-phone',
        camera: 'slow-zoom',
        extras: [],
        minDurationSec: 4.5,
        pauseAfterSec: 0.28,
      }),

      // ---------- SCENA 16 — Pięć milionów wyświetleń ----------
      makeShot({
        id: 'woda-16-miliony',
        text: 'Po piętnastu minutach miała pięć milionów wyświetleń.',
        voiceNote:
          'Głos prawie bez tchu na „pięć milionów wyświetleń” — serduszko odbija się od czoła ODLOTka.',
        background: 'room-woda-phone',
        camera: 'punch-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'shock',
            armPose: 'rest',
            scale: 1.05,
            x: 0.23,
            y: 0.88,
            keys: [
              { t: 0, x: 0.23, y: 0.88, rotation: 3 },
              { t: 0.54, x: 0.23, y: 0.88, rotation: 4 },
              { t: 0.60, x: 0.21, y: 0.88, rotation: -5 },
              { t: 0.78, x: 0.23, y: 0.88, rotation: 2 },
              { t: 1, x: 0.23, y: 0.88, rotation: 2 },
            ],
          }),
        ],
        minDurationSec: 3.7,
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 17 — Porównanie wyników (tryb narratora!) ----------
      makeShot({
        id: 'woda-17-porownanie',
        speakerId: WODA_ODLOTEK_CZAPKA,
        text: 'Ja pod swoim ostatnim filmem miałem dwanaście. Z czego cztery razy sam sprawdzałem, czy się dobrze wrzucił.',
        voiceNote:
          'Tryb narratora prosto do widza! „Dwanaście” ze smutnym dystansem, a końcówkę o czterech razach powiedz ciszej, jak dopisek drobnym drukiem.',
        background: 'solid-yellow',
        camera: 'slow-zoom',
        emotion: 'deadpan',
        armPose: 'shrug',
        speakerSlot: 'closeup-left',
        speakerPosition: { x: 0.27, y: 1.08 },
        speakerScale: 0.94,
        minDurationSec: 5.2,
        pauseAfterSec: 0.36,
      }),

      // ---------- SCENA 18 — Vinted ----------
      makeShot({
        id: 'woda-18-vinted',
        text: 'I wtedy weszła na Vinted.',
        voiceNote:
          'Złowrogo i krótko — jakbyś zapowiadał katastrofę. Zostaw chwilkę ciszy po „Vinted”.',
        background: 'room-woda-desk',
        camera: 'punch-zoom',
        extras: [
          actor(WODA_ODLOTEK_CZAPKA, 'left', {
            emotion: 'suspicious',
            armPose: 'rest',
            scale: 0.96,
            x: 0.34,
            y: 0.86,
            motion: 'float',
          }),
        ],
        overlay: 'vignette',
        minDurationSec: 2.5,
        pauseAfterSec: 0.34,
      }),

      // ---------- SCENA 19 — Pierwsza sprzedaż (CZAPKA ODLATUJE!) ----------
      makeShot({
        id: 'woda-19-czapka',
        text: 'Najpierw sprzedała moją czapkę.',
        voiceNote:
          'Krótkie, zdumione zdanie — w połowie ujęcia „SPRZEDANE” i czapka wyskakuje z głowy ODLOTka!',
        background: 'room-woda-desk',
        camera: 'micro-shake',
        extras: [
          // Bazowy `odlotek` bez czapki — samą czapkę animuje `wodaNaTelefonie.ts` od jego głowy aż poza kadr!
          actor('odlotek', 'left', {
            emotion: 'shock',
            armPose: 'rest',
            scale: 0.96,
            x: 0.34,
            y: 0.86,
            keys: [
              { t: 0, x: 0.34, y: 0.86, rotation: 0 },
              { t: 0.39, x: 0.34, y: 0.86, rotation: 0 },
              { t: 0.52, x: 0.35, y: 0.85, rotation: 9 },
              { t: 1, x: 0.35, y: 0.86, rotation: 7 },
            ],
          }),
        ],
        minDurationSec: 3.1,
        pauseAfterSec: 0.22,
      }),

      // ---------- SCENA 20 — Krzesło (ODLOTek zostaje w powietrzu i spada na podłogę!) ----------
      makeShot({
        id: 'woda-20-krzeslo',
        text: 'Potem krzesło.',
        voiceNote:
          'Dwa krótkie, komediowe słowa — daj wybrzmieć momentowi zawieszenia w powietrzu i upadku na podłogę.',
        background: 'room-woda-desk',
        camera: 'shake',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'panic',
            armPose: 'rest',
            scale: 0.96,
            x: 0.34,
            y: 0.86,
            keys: [
              { t: 0, x: 0.34, y: 0.86, rotation: 0 },
              { t: 0.38, x: 0.34, y: 0.86, rotation: 0 },
              // Klasyczne kreskówkowe zawieszenie w powietrzu!
              { t: 0.58, x: 0.34, y: 0.85, rotation: -6 },
              // Spadek na podłogę + mały podskok
              { t: 0.76, x: 0.34, y: 0.95, rotation: 4 },
              { t: 0.86, x: 0.34, y: 0.92, rotation: -2 },
              { t: 1, x: 0.34, y: 0.94, rotation: 0 },
            ],
          }),
        ],
        minDurationSec: 2.9,
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 21 — Wyprzedaż (lampa, dywan, biurko wyskakują poza kadr!) ----------
      makeShot({
        id: 'woda-21-wyprzedaz',
        text: 'Zanim zdążyłem się pozbierać, zaczęła sprzedawać wszystko, co miałem.',
        voiceNote:
          'Rosnące przerażenie i szybkie tempo — w tle kolejno odlatują lampa, dywan i całe biurko!',
        background: 'room-woda-desk',
        camera: 'micro-shake',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'panic',
            armPose: 'shrug',
            scale: 0.88,
            x: 0.32,
            y: 0.85,
            keys: [
              { t: 0, x: 0.32, y: 0.85, rotation: 0 },
              { t: 0.25, x: 0.31, y: 0.85, rotation: -9 },
              { t: 0.5, x: 0.33, y: 0.85, rotation: 9 },
              { t: 0.75, x: 0.32, y: 0.85, rotation: -7 },
              { t: 1, x: 0.32, y: 0.85, rotation: 3 },
            ],
          }),
        ],
        overlay: 'speed-lines',
        minDurationSec: 4.3,
        pauseAfterSec: 0.24,
      }),

      // ---------- SCENA 22 — Mieszkanie za 25 zł ----------
      makeShot({
        id: 'woda-22-mieszkanie',
        text: 'Moje mieszkanie poszło za dwadzieścia pięć złotych.',
        voiceNote:
          'Powoli, z szokiem na „dwadzieścia pięć złotych” — pieczątka SPRZEDANE wpada na ekran.',
        background: 'room-woda-empty',
        camera: 'punch-zoom',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'shock',
            armPose: 'rest',
            scale: 1.04,
            x: 0.24,
            y: 0.88,
            keys: [
              { t: 0, x: 0.22, y: 0.88, rotation: 4 },
              { t: 0.45, x: 0.29, y: 0.88, rotation: 11 },
              { t: 0.62, x: 0.24, y: 0.88, rotation: -5 },
              { t: 1, x: 0.24, y: 0.88, rotation: -3 },
            ],
          }),
        ],
        minDurationSec: 3.6,
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 23 — Kolejne ogłoszenie (ODLOTEK — 20 ZŁ) ----------
      makeShot({
        id: 'woda-23-ogloszenie',
        text: 'A potem wystawiła mnie. Za dwadzieścia.',
        voiceNote:
          'Pauza po „mnie”. „Za dwadzieścia” powiedz cicho i z niedowierzaniem.',
        background: 'room-woda-empty',
        camera: 'slow-zoom',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'shock',
            armPose: 'facepalm',
            scale: 1.04,
            x: 0.24,
            y: 0.88,
            keys: [
              { t: 0, x: 0.24, y: 0.88, rotation: -3 },
              { t: 0.45, x: 0.25, y: 0.88, rotation: 5 },
              { t: 0.72, x: 0.23, y: 0.88, rotation: -4 },
              { t: 1, x: 0.24, y: 0.88, rotation: 2 },
            ],
          }),
        ],
        minDurationSec: 3.4,
        pauseAfterSec: 0.32,
      }),

      // ---------- SCENA 24 — Poważna obraza (25 zł vs 20 zł) ----------
      makeShot({
        id: 'woda-24-obraza',
        text: 'Rozumiem, że mieszkanie było umeblowane… ale bez przesady.',
        voiceNote:
          'Obrażony, urażony ton! Krótkie zawieszenie przed „ale bez przesady” — ODLOTek zakłada ręce na piersi.',
        background: 'room-woda-empty',
        camera: 'dutch-tilt',
        extras: [
          actor('odlotek', 'center', {
            emotion: 'angry',
            armPose: 'crossed',
            scale: 0.94,
            x: 0.50,
            y: 0.84,
            keys: [
              { t: 0, x: 0.50, y: 0.84, rotation: -7 },
              { t: 0.35, x: 0.50, y: 0.84, rotation: 7 },
              { t: 0.65, x: 0.50, y: 0.84, rotation: 0 },
              { t: 1, x: 0.50, y: 0.84, rotation: 0 },
            ],
          }),
        ],
        minDurationSec: 3.8,
        pauseAfterSec: 0.28,
      }),

      // ---------- SCENA 25 — Wiadomość od kupującego („Aktualne?” -> „Tak”) ----------
      makeShot({
        id: 'woda-25-wiadomosc',
        text: 'Napisał jakiś gość, czy aktualne. Miałem nadzieję, że chociaż teraz woda stanie po mojej stronie.',
        voiceNote:
          'Z kruchą nadzieją w głosie — ODLOTek błagalnie kręci głową, a Kropla bezlitośnie klika „Tak”.',
        background: 'room-woda-empty',
        camera: 'slow-zoom',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'sad',
            armPose: 'shrug',
            scale: 1.04,
            x: 0.24,
            y: 0.88,
            keys: [
              { t: 0, x: 0.24, y: 0.88, rotation: 0 },
              { t: 0.2, x: 0.23, y: 0.88, rotation: -9 },
              { t: 0.38, x: 0.25, y: 0.88, rotation: 9 },
              { t: 0.56, x: 0.23, y: 0.88, rotation: -8 },
              { t: 0.72, x: 0.24, y: 0.88, rotation: 0 },
              { t: 1, x: 0.24, y: 0.88, rotation: 0 },
            ],
          }),
        ],
        minDurationSec: 4.8,
        pauseAfterSec: 0.28,
      }),

      // ---------- SCENA 26a — Negocjacje cenowe (cz. 1: „A za 15 pójdzie?”) ----------
      makeShot({
        id: 'woda-26a-negocjacje',
        text: 'Gość zapytał, czy zejdzie do piętnastu.',
        voiceNote:
          'Z oburzeniem — ODLOTek macha, że ma zostać dwadzieścia! Zostaw sekundę napięcia przed puentą.',
        background: 'room-woda-empty',
        camera: 'micro-shake',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'angry',
            armPose: 'both-up',
            scale: 1.04,
            x: 0.24,
            y: 0.88,
            keys: [
              { t: 0, x: 0.24, y: 0.88, rotation: -8 },
              { t: 0.25, x: 0.25, y: 0.88, rotation: 9 },
              { t: 0.5, x: 0.23, y: 0.88, rotation: -9 },
              { t: 0.75, x: 0.25, y: 0.88, rotation: 8 },
              { t: 1, x: 0.24, y: 0.88, rotation: -4 },
            ],
          }),
        ],
        minDurationSec: 2.9,
        pauseAfterSec: 0.32,
      }),

      // ---------- SCENA 26b — Negocjacje cenowe (cz. 2: „Zeszła.”) ----------
      makeShot({
        id: 'woda-26b-zeszla',
        text: 'Zeszła.',
        voiceNote:
          'Jedno absolutnie suche, martwe słowo. Muzyka na moment gaśnie — Kropla klika „Może być”, ODLOTek patrzy w kamerę.',
        background: 'room-woda-empty',
        camera: 'punch-zoom',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'deadpan',
            armPose: 'rest',
            scale: 1.04,
            x: 0.24,
            y: 0.88,
            motion: 'float',
          }),
        ],
        muteBgm: true,
        minDurationSec: 2.3,
        pauseAfterSec: 0.45,
      }),

      // ---------- SCENA 27a — Finał (cz. 1: podsumowanie kariery Kropli + dzwonek) ----------
      makeShot({
        id: 'woda-27a-final-kariera',
        text: 'W jeden dzień ta woda wygrała w kasynie, zrobiła karierę w internecie i sprzedała całe moje mieszkanie.',
        voiceNote:
          'Wyliczanka z rosnącym niedowierzaniem — ODLOTek stoi z walizką i metką „15 ZŁ” w pustym pokoju.',
        background: 'room-woda-empty',
        camera: 'slow-zoom',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'sad',
            armPose: 'rest',
            scale: 0.92,
            x: 0.38,
            y: 0.84,
            keys: [
              { t: 0, x: 0.38, y: 0.84, rotation: 0 },
              { t: 0.35, x: 0.38, y: 0.84, rotation: 5 },
              { t: 0.72, x: 0.38, y: 0.84, rotation: -3 },
              { t: 1, x: 0.38, y: 0.84, rotation: 0 },
            ],
          }),
        ],
        minDurationSec: 5.2,
        pauseAfterSec: 0.22,
      }),

      // ---------- SCENA 27b — Finał (cz. 2: wartość ODLOTka + drugi dzwonek) ----------
      makeShot({
        id: 'woda-27b-final-wartosc',
        text: 'A ja właśnie się dowiedziałem, że dla obcego typa nie jestem wart nawet dwudziestu złotych.',
        voiceNote:
          'Smutna, autoironiczna puenta. Kropla na podłodze dalej dostaje serduszka, a dzwonek rozlega się ponownie.',
        background: 'room-woda-empty',
        camera: 'zoom-out',
        extras: [
          actor('odlotek', 'left', {
            emotion: 'sad',
            armPose: 'rest',
            scale: 0.92,
            x: 0.38,
            y: 0.84,
            keys: [
              { t: 0, x: 0.38, y: 0.84, rotation: 4 },
              { t: 0.45, x: 0.38, y: 0.84, rotation: -4 },
              { t: 0.82, x: 0.38, y: 0.84, rotation: 6 },
              { t: 1, x: 0.38, y: 0.84, rotation: 5 },
            ],
          }),
        ],
        minDurationSec: 4.8,
        pauseAfterSec: 0.36,
      }),

      // ---------- SCENA 28 — Ostatni gag: Kupujący w drzwiach ----------
      makeShot({
        id: 'woda-28-kupujacy',
        speakerId: WODA_KUPUJACY,
        text: 'Dzień dobry. A to jeszcze podlega zwrotowi?',
        voiceNote:
          'Głos Kupującego: uprzejmy, rzeczowy, zupełnie bez śmiechu — jak klient przy odbiorze paczki z Vinted.',
        background: 'room-woda-door',
        camera: 'slow-zoom',
        emotion: 'suspicious',
        armPose: 'hold',
        speakerSlot: 'right',
        speakerPosition: { x: 0.72, y: 0.84 },
        speakerFlipX: true,
        speakerScale: 0.94,
        voiceEffects: buyerVoice(),
        extras: [
          actor('odlotek', 'left', {
            emotion: 'sad',
            armPose: 'rest',
            scale: 0.92,
            x: 0.28,
            y: 0.84,
            motion: 'float',
          }),
        ],
        minDurationSec: 3.4,
        pauseAfterSec: 0.3,
      }),

      // ---------- SCENA 29 — Zbliżenie na obrażoną minę ODLOTka + cięcie do czerni ----------
      makeShot({
        id: 'woda-29-ciecie',
        text: '',
        voiceNote:
          'Nieme ujęcie finałowe — nie nagrywaj dialogu. Zbliżenie na obrażoną minę ODLOTka z metką „15 ZŁ” i twarde cięcie do czerni.',
        background: 'room-woda-door',
        camera: 'slow-zoom',
        extras: [
          actor('odlotek', 'closeup-center', {
            emotion: 'suspicious',
            armPose: 'crossed',
            scale: 1.04,
            x: 0.50,
            y: 1.08,
            motion: 'float',
          }),
        ],
        muteBgm: true,
        minDurationSec: 2.1,
        pauseAfterSec: 0.15,
      }),
    ],
  };
}
