import type {
  ArmPose,
  BackgroundId,
  CameraMove,
  Emotion,
  Episode,
  OverlayEffect,
  Scene,
  SceneCastMember,
  StageSlot,
  VoiceEffectSettings,
} from '../types/studio';

export const NAJDROZSZA_WYPLATA_STORY_ID = '4b34ac3f-de20-4cb3-bacf-2840a25d85e6';
export const NAJDROZSZA_WYPLATA_EPISODE_ID = 'ep-najdrozsza-wyplata';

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

/**
 * Source-faithful production of the planned fictional inbox story "Najdroższa wypłata w życiu".
 * It borrows the sushi episode's visual grammar: returning locations, readable prop inserts,
 * deliberate left-right staging, narrator reaction cards, and a held pause before the mother's reveal.
 * Quoted lines stay assigned to the character who wrote/spoke them; no extra plot or dialogue is added.
 */
export function createNajdrozszaWyplataEpisode(): Episode {
  return {
    id: NAJDROZSZA_WYPLATA_EPISODE_ID,
    title: 'Najdroższa wypłata w życiu',
    description: 'Pasta • realizacja zgłoszenia z listy. Nocny bankomat, 37 połączeń i osiedlowe śledztwo — 23 ujęcia z czytelną osią akcji i puentą na komentarzu mamy.',
    aspectRatio: '16:9',
    subtitleStyle: 'classic',
    bgmId: 'detective',
    bgmVolume: 0.11,
    bgmDucking: true,
    boilEnabled: true,
    includeIntro: true,
    includeOutro: true,
    outroText: 'SUBSKRYBUJ ODLOTek!',
    demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes: [
      makeShot({
        id: 'wyplata-01-intro',
        text: 'Słuchajcie, Załoga.',
        voiceNote: 'Konspiracyjnie i śmiertelnie poważnie — żółta klamra ODLOTka, bez zdradzania puenty.',
        background: 'solid-yellow', camera: 'slow-zoom', emotion: 'suspicious', armPose: 'point',
        speakerSlot: 'closeup-center', speakerScale: 1.03,
        bannerText: 'HISTORIA Z LISTY • NAJDROŻSZA WYPŁATA', pauseAfterSec: 0.18,
      }),
      makeShot({
        id: 'wyplata-02-zapowiedz',
        text: 'Każdy ma w życiu akcję, o której chciałby zapomnieć.',
        voiceNote: 'Spokojnie, jakbyś zapowiadał dokument kryminalny. Nie graj jeszcze puenty.',
        background: 'solid-dark', camera: 'slow-zoom', emotion: 'serious', armPose: 'crossed',
        speakerSlot: 'center', speakerScale: 0.78, pauseAfterSec: 0.2,
      }),
      makeShot({
        id: 'wyplata-03-stawka',
        text: 'Ale nikt — absolutnie nikt — nie przebije tego, co odwalił mój znajomy po powrocie z imprezy.',
        voiceNote: 'Buduj napięcie na „absolutnie nikt”; przejście do nocnego osiedla.',
        background: 'room-night', camera: 'pan-right', emotion: 'suspicious', armPose: 'point',
        extras: [cast('ziomek', 'right', 'drunk', 'shrug', true, 0.9)],
        overlay: 'vignette', pauseAfterSec: 0.15,
      }),
      makeShot({
        id: 'wyplata-04-powrot',
        text: 'Wracał chłop z melanżu.',
        voiceNote: 'Krótki, czytelny establishing shot: bohater wraca sam przez nocne osiedle.',
        background: 'room-night', camera: 'slow-zoom', emotion: 'chill', armPose: 'rest',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.42,
        extras: [cast('ziomek', 'center', 'drunk', 'shrug', false, 0.94)],
        overlay: 'vignette', pauseAfterSec: 0.1,
      }),
      makeShot({
        id: 'wyplata-05-autopilot',
        text: 'Stan? Odcinka całkowita. Autopilot ustawiony na przetrwanie.',
        voiceNote: 'Sucha narracja. Bohater zatacza się, ale kadr zostaje prosty i czytelny.',
        background: 'room-night', camera: 'dutch-tilt', emotion: 'drunk', armPose: 'shrug',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.4,
        extras: [cast('ziomek', 'center', 'drunk', 'both-up', false, 1.0)],
        overlay: 'vignette', pauseAfterSec: 0.18,
      }),
      makeShot({
        id: 'wyplata-06-bankomat-reveal',
        text: 'Idzie sobie przez osiedle, nagle ciśnie go pęcherz, rozgląda się, widzi małą, oświetloną kabinę…',
        voiceNote: 'Powoli przesuwasz uwagę na podświetlony bankomat. Zostaw krótką pauzę na rozpoznanie obiektu.',
        background: 'room-night', camera: 'pan-right', emotion: 'suspicious', armPose: 'point',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.4,
        extras: [cast('ziomek', 'left', 'panic', 'both-up', false, 0.9)],
        prop: { id: 'bankomat', x: 0.78, y: 0.75, scale: 1.1, rotation: 0, stickerOutline: false, anchor: 'surface' },
        overlay: 'spotlight', pauseAfterSec: 0.32,
      }),
      makeShot({
        id: 'wyplata-07-darmowa-toaleta',
        text: 'i w jego pijanym mózgu zapala się lampka: „O, darmowa toaleta”.',
        voiceNote: 'Ożyw się na cytacie; pokaż tę samą kabinę, żeby żart wynikał z pomyłki bohatera.',
        background: 'room-night', camera: 'punch-zoom', emotion: 'drunk', armPose: 'point',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.38,
        extras: [cast('ziomek', 'left', 'chad', 'point', false, 0.94)],
        prop: { id: 'bankomat', x: 0.78, y: 0.75, scale: 1.1, rotation: 0, stickerOutline: false, anchor: 'surface' },
        overlay: 'spotlight', pauseAfterSec: 0.22,
      }),
      makeShot({
        id: 'wyplata-08-nie-pytajcie',
        text: 'Nie pytajcie.',
        voiceNote: 'Dwie krótkie, suche sylaby. Twarde cięcie na czarną planszę.',
        background: 'solid-dark', camera: 'punch-zoom', emotion: 'deadpan', armPose: 'facepalm',
        speakerSlot: 'closeup-center', speakerScale: 1.02, minDurationSec: 1.55, pauseAfterSec: 0.38,
      }),
      makeShot({
        id: 'wyplata-09-pomylka',
        text: 'Pomylił bankomat z kiblem.',
        voiceNote: 'Powiedz całkiem neutralnie; wróć na nocny kadr z bankomatem i nie pokazuj dosłownego aktu.',
        background: 'room-night', camera: 'static', emotion: 'deadpan', armPose: 'facepalm',
        extras: [cast('ziomek', 'left', 'awkward', 'facepalm', false, 0.82)],
        prop: { id: 'bankomat', x: 0.77, y: 0.75, scale: 1.08, rotation: 0, stickerOutline: false, anchor: 'surface' },
        muteBgm: true, pauseAfterSec: 0.58,
      }),
      makeShot({
        id: 'wyplata-10-poranek',
        text: 'Następnego dnia budzi się, głowa pęka, patrzy na telefon…',
        voiceNote: 'Przeskok z chłodnej nocy do miękkiego poranka. Spokojnie, jeszcze bez alarmu.',
        background: 'room-anon', camera: 'slow-zoom', emotion: 'sick', armPose: 'facepalm',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.4,
        extras: [cast('ziomek', 'center', 'sick', 'facepalm', false, 0.96)],
        prop: { id: 'telefon', x: 0.74, y: 0.68, scale: 0.72, rotation: 7, stickerOutline: false, anchor: 'surface' },
        pauseAfterSec: 0.16,
      }),
      makeShot({
        id: 'wyplata-11-trzydziesci-siedem',
        text: 'a tam trzydzieści siedem nieodebranych połączeń.',
        voiceNote: 'Akcentuj „trzydzieści siedem”. Niech telefon i duży napis będą czytelne od pierwszej klatki.',
        background: 'solid-purple', camera: 'punch-zoom', emotion: 'shock', armPose: 'both-up',
        speakerSlot: 'closeup-center', speakerScale: 1.02,
        prop: { id: 'telefon', x: 0.74, y: 0.49, scale: 0.9, rotation: -8, stickerOutline: true, anchor: 'free' },
        bannerText: '37 NIEODEBRANYCH', pauseAfterSec: 0.35,
      }),
      makeShot({
        id: 'wyplata-12-sms-od-ziomka',
        text: 'Zanim zdążył ogarnąć, czy wybuchła trzecia wojna światowa, przychodzi SMS od ziomka ze zdjęciem.',
        voiceNote: 'Przyspiesz w środku zdania, po czym zatrzymaj wzrok na telefonie.',
        background: 'room-anon', camera: 'micro-shake', emotion: 'panic', armPose: 'hold',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.36,
        extras: [cast('ziomek', 'center', 'panic', 'hold', false, 0.98)],
        prop: { id: 'telefon', x: 0.6, y: 0.61, scale: 0.68, rotation: -5, stickerOutline: false, anchor: 'hand' },
        pauseAfterSec: 0.12,
      }),
      makeShot({
        id: 'wyplata-13-post-na-grupie',
        text: 'Otwiera fotkę, a tam post z lokalnej grupy osiedlowej, nagłówek wielkimi literami:',
        voiceNote: 'Zbliżenie na ekran telefonu. Zrób pół sekundy ciszy przed nagłówkiem.',
        background: 'solid-blue', camera: 'slow-zoom', emotion: 'serious', armPose: 'point',
        speakerSlot: 'closeup-center', speakerScale: 0.94,
        prop: { id: 'telefon', x: 0.72, y: 0.5, scale: 1.08, rotation: -4, stickerOutline: false, anchor: 'free' },
        bannerText: 'SPOTTED: OSIEDLE', pauseAfterSec: 0.36,
      }),
      makeShot({
        id: 'wyplata-14-poszukiwany',
        text: '„POSZUKIWANY MĘŻCZYZNA, KTÓRY ZROBIŁ TO W BANKOMACIE”.',
        voiceNote: 'Czytaj jak alarmujący nagłówek z osiedlowej grupy; wyraźnie, bez dopisywania szczegółów.',
        background: 'solid-orange', camera: 'punch-zoom', emotion: 'shock', armPose: 'both-up',
        speakerSlot: 'closeup-center', speakerScale: 1.04,
        prop: { id: 'telefon', x: 0.74, y: 0.52, scale: 0.86, rotation: 4, stickerOutline: true, anchor: 'free' },
        bannerText: 'POSZUKIWANY', pauseAfterSec: 0.2,
      }),
      makeShot({
        id: 'wyplata-15-dwiescie-komentarzy',
        text: 'A pod spodem? Dwieście komentarzy. Całe osiedle zamieniło się w detektywów z Kryminalnych.',
        voiceNote: 'Lekko przyspiesz. Dwa komentarze dostaną osobne, krótkie ujęcia.',
        background: 'room-street', camera: 'pan-right', emotion: 'ironic', armPose: 'point',
        speakerSlot: 'peek-left', speakerScale: 0.38,
        extras: [cast('seba', 'left', 'suspicious', 'point', false, 0.84), cast('szef', 'right', 'serious', 'crossed', true, 0.82)],
        prop: { id: 'telefon', x: 0.52, y: 0.68, scale: 0.64, rotation: 0, stickerOutline: false, anchor: 'surface' },
        pauseAfterSec: 0.12,
      }),
      makeShot({
        id: 'wyplata-16-ekspert-silownia',
        speakerId: 'seba',
        text: '„To musiał być ktoś z pobliskiej siłowni, widać po barkach”.',
        voiceNote: 'Cwaniacka pewność siebie osiedlowego eksperta. Niech widz widzi, kto napisał komentarz.',
        background: 'solid-cyan', camera: 'slow-zoom', emotion: 'chad', armPose: 'flex',
        speakerSlot: 'closeup-center', speakerScale: 1.0,
        extras: [cast('ziomek', 'peek-right', 'awkward', 'rest', true, 0.74)],
        pauseAfterSec: 0.18,
      }),
      makeShot({
        id: 'wyplata-17-ekspert-chod',
        speakerId: 'szef',
        text: '„Znam go. Ma bardzo charakterystyczny chód”.',
        voiceNote: 'Drugi ekspert wchodzi natychmiast, z pełną powagą. Krótki kontrplan względem poprzedniego ujęcia.',
        background: 'solid-pink', camera: 'punch-zoom', emotion: 'serious', armPose: 'point',
        speakerSlot: 'closeup-center', speakerScale: 0.98,
        extras: [cast('seba', 'peek-left', 'suspicious', 'crossed', false, 0.72)],
        pauseAfterSec: 0.24,
      }),
      makeShot({
        id: 'wyplata-18-scrollowanie',
        text: 'Ale to jeszcze nic. Ziomek scrolluje dalej, serce bije mu już dwieście na minutę, aż w końcu trafia na sam dół…',
        voiceNote: 'Narastająca panika, ale przytrzymaj ostatnie zawieszenie przed odkryciem autora komentarza.',
        background: 'room-anon', camera: 'slow-zoom', emotion: 'panic', armPose: 'hold',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.34,
        extras: [cast('ziomek', 'center', 'panic', 'hold', false, 0.98)],
        prop: { id: 'telefon', x: 0.58, y: 0.61, scale: 0.72, rotation: 0, stickerOutline: false, anchor: 'hand' },
        overlay: 'vignette', pauseAfterSec: 0.42,
      }),
      makeShot({
        id: 'wyplata-19-komentarz-mamy-reveal',
        text: 'i widzi komentarz swojej własnej matki:',
        voiceNote: 'Półgłosem i wolniej. Najpierw pokaż telefon, dopiero potem reakcję bohatera.',
        background: 'solid-dark', camera: 'slow-zoom', emotion: 'shock', armPose: 'facepalm',
        speakerSlot: 'closeup-center', speakerScale: 0.98,
        prop: { id: 'telefon', x: 0.76, y: 0.47, scale: 0.82, rotation: -3, stickerOutline: false, anchor: 'free' },
        pauseAfterSec: 0.55,
      }),
      makeShot({
        id: 'wyplata-20-komentarz-mamy',
        speakerId: 'baba',
        text: '„Mam nadzieję, że policja znajdzie sprawcę”.',
        voiceNote: 'Łagodny, troskliwy głos mamy — ten kontrast niesie puentę, nie przesadzaj z komedią.',
        background: 'room-kitchen', camera: 'slow-zoom', emotion: 'chill', armPose: 'hold',
        speakerSlot: 'closeup-right', speakerFlipX: true, speakerScale: 0.96,
        prop: { id: 'telefon', x: 0.43, y: 0.68, scale: 0.58, rotation: 4, stickerOutline: false, anchor: 'surface' },
        pauseAfterSec: 0.22,
      }),
      makeShot({
        id: 'wyplata-21-serduszko',
        text: 'I jeszcze dała pod tym serduszko, Załoga. Serduszko.',
        voiceNote: 'Powtórz „Serduszko” ciszej i zostaw pauzę po nim. Wracamy do bohatera, nie do mamy.',
        background: 'room-anon', camera: 'punch-zoom', emotion: 'awkward', armPose: 'facepalm',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.34,
        extras: [cast('ziomek', 'center', 'awkward', 'facepalm', false, 0.98)],
        prop: { id: 'telefon', x: 0.62, y: 0.62, scale: 0.72, rotation: 0, stickerOutline: false, anchor: 'hand' },
        pauseAfterSec: 0.42,
      }),
      makeShot({
        id: 'wyplata-22-meksyk',
        text: 'W skrócie: chłopak właśnie uczy się hiszpańskiego i szuka biletu w jedną stronę do Meksyku.',
        voiceNote: 'Puenta spokojna, jakby sprawa była już przesądzona. Telefon w ręku, bez dokładania nowych rekwizytów.',
        background: 'solid-cyan', camera: 'zoom-out', emotion: 'chad', armPose: 'hold',
        speakerId: 'narrator', speakerSlot: 'peek-left', speakerScale: 0.34,
        extras: [cast('ziomek', 'center', 'serious', 'hold', false, 1.0)],
        prop: { id: 'telefon', x: 0.69, y: 0.48, scale: 0.84, rotation: -7, stickerOutline: true, anchor: 'free' },
        bannerText: 'MEKSYK • W JEDNĄ STRONĘ', pauseAfterSec: 0.3,
      }),
      makeShot({
        id: 'wyplata-23-outro',
        text: 'Trzymajcie się, Załoga!',
        voiceNote: 'Luźno i ciepło. Domknij żółtą klamrę z pierwszego ujęcia.',
        background: 'solid-yellow', camera: 'zoom-out', emotion: 'smile', armPose: 'wave',
        speakerSlot: 'closeup-center', speakerScale: 1.02, pauseAfterSec: 0.5,
      }),
    ],
  };
}
