export type AspectRatio = '16:9' | '9:16';

export type BodyShape =
  | 'pill'       // klasyczny czysty biały ludzik (zaokrąglona kapsuła)
  | 'egg'        // gładki lekko rozszerzany owal (komediowa proporcja)
  | 'block'      // kanciasto-zaokrąglony pewny siebie ziomek
  | 'tall'       // wyższy, smuklejszy chłodny bohater
  | 'athletic'   // ogarnięty, lekko umięśniony (szersze barki)
  | 'buff'       // napakowany szeroki Seba / Dres
  | 'cat-mask'   // minimalna maskotka z uszkami
  | 'bird-odlot' // minimalna maskotka z małym czubkiem ODLOTek
  | 'spider';    // prosta, przyjazna ośmionoga maskotka

export type EyeStyle = 'dots' | 'dots-wide' | 'half-lid' | 'sharp' | 'oval';
export type NoseStyle = 'curve' | 'angled' | 'none' | 'pill' | 'dash';
export type BrowStyle = 'none' | 'single-bar' | 'calm-flat' | 'one-raised' | 'sharp';
export type OutfitStyle = 'none' | 'hoodie' | 'sweater' | 'suit' | 'tracksuit' | 'tshirt' | 'tank';
export type BadgeStyle = 'none' | 'plane' | 'bolt' | 'dot' | 'stripes';
export type HeadgearStyle =
  | 'none'
  | 'short-neat'
  | 'messy'
  | 'tuft'
  | 'beanie'
  | 'cap'
  | 'hood'
  | 'bob'
  | 'ponytail'
  | 'headphones';
export type GlassesStyle = 'none' | 'round' | 'rect' | 'shades';
export type FacialHairStyle = 'none' | 'stubble' | 'mustache' | 'beard';

export type Emotion =
  | 'chill'
  | 'smile'
  | 'deadpan'
  | 'ironic'
  | 'serious'
  | 'shock'
  | 'angry'
  | 'laugh'
  | 'sad'
  | 'suspicious'
  | 'panic'
  | 'chad'
  | 'awkward'
  | 'sick'
  | 'fake-smile'
  | 'troll'
  | 'drunk'
  | 'tired'
  | 'confused';

export type ArmPose =
  | 'rest'
  | 'point'
  | 'wave'
  | 'shrug'
  | 'both-up'
  | 'facepalm'
  | 'thumbs-up'
  | 'crossed'
  | 'flex'
  | 'hold'
  /** Story-action pose: a readable straight lead hand, used by physical fight choreography. */
  | 'jab'
  /** Story-action pose: compact raised fists near the face, used to establish a defensive stance. */
  | 'guard';

export type VoicePresetId =
  | 'original'
  | 'clean'
  | 'studio_pro'
  | 'boss'
  | 'buddy'
  | 'high'
  | 'seba'
  | 'phone'
  | 'megaphone'
  | 'demon'
  | 'thought'
  | 'chipmunk'
  | 'fast_chaos';

export type VoiceFilterMode = 'none' | 'phone' | 'megaphone' | 'radio' | 'muffled';

export interface VoiceEffectSettings {
  presetId: VoicePresetId;
  pitchSemitones: number; // -12 to +12 (time-preserving!)
  speed: number;          // 0.7 to 1.5
  gain: number;           // 0.3 to 2.5
  noiseGate: boolean;
  compressor: boolean;
  normalize: boolean;
  echoAmount: number;     // 0 to 0.8
  reverbAmount: number;   // 0 to 0.8
  filterMode: VoiceFilterMode;
  subLayer: boolean;      // demonic octave-down blend
  /** Podcast/YouTube broadcast mastering EQ (warmth + de-mud + vocal air, default true for clean voices) */
  studioEnhance?: boolean;
  /** Gentle dynamic 6.8 kHz de-esser taming sharp Polish s/sz/c sibilants */
  deEsser?: boolean;
}

export interface CharacterConfig {
  id: string;
  name: string;
  role: string;
  tagColor: string;
  bodyShape: BodyShape;
  widthScale: number;     // 0.75 to 1.35
  heightScale: number;    // 0.8 to 1.25
  strokeWidth: number;    // 8 to 20 (at base scale)
  bodyColor: string;
  strokeColor: string;
  eyeStyle: EyeStyle;
  eyeSpacing: number;     // 0.65 to 1.35
  eyeSize: number;        // 0.65 to 1.4
  noseStyle: NoseStyle;
  browStyle: BrowStyle;
  defaultEmotion: Emotion;
  outfit: OutfitStyle;
  outfitColor: string;
  outfitAccent: string;
  badge: BadgeStyle;
  headgear: HeadgearStyle;
  headgearColor: string;
  capLabel?: string;
  /** Optional story-specific visual detail; purely graphical. */
  headAdornment?: 'cardboard-crown';
  glasses: GlassesStyle;
  facialHair: FacialHairStyle;
  defaultVoicePreset: VoicePresetId;
  demoPitchHz: number;    // pitch for babble preview
}

export type BackgroundId =
  | 'solid-white'
  | 'solid-blue'
  | 'solid-yellow'
  | 'solid-pink'
  | 'solid-purple'
  | 'solid-cyan'
  | 'solid-green'
  | 'solid-dark'
  | 'solid-orange'
  | 'room-anon'
  | 'room-kitchen'
  | 'room-zabka'
  | 'room-zabka-rollers'
  | 'room-street'
  | 'room-office'
  | 'room-night'
  | 'room-night-bench'
  | 'room-bus-night'
  | 'room-bus-morning'
  | 'room-mma-gym'
  | 'room-doorstep'
  | 'room-spider-door'
  | 'room-odlot'
  | 'room-studio'
  | 'room-sushi-street'
  | 'room-sushi-bar'
  | 'room-sushi-table'
  | 'room-rice-chaos'
  // --- Odcinek „Kraków / kasyno / LeBron” (Rev 30) ---
  | 'room-kasyno-street'
  | 'room-kasyno'
  | 'room-rynek'
  | 'room-rynek-gruz'
  | 'room-hejnal-tower'
  | 'room-montecassino'
  | 'custom';

export type CameraMove =
  | 'static'
  | 'slow-zoom'
  | 'zoom-out'
  | 'punch-zoom'
  | 'shake'
  | 'micro-shake'
  | 'pan-left'
  | 'pan-right'
  | 'dutch-tilt'
  | 'flash-invert';

export type OverlayEffect =
  | 'none'
  | 'speed-lines'
  | 'vignette'
  | 'flashback'
  | 'red-alert'
  | 'spotlight'
  | 'fight-dust';

export type SubtitleStyle = 'classic' | 'shorts-pop' | 'bubble' | 'none';

export type BuiltinPropId =
  | 'none'
  | 'czajnik'
  | 'mikrofon'
  | 'kawa'
  | 'telefon'
  | 'paragon'
  | 'hotdog'
  | 'pizza'
  | 'laptop'
  | 'energetyk'
  | 'samolocik'
  | 'hajs'
  | 'bankomat'
  | 'kot'
  | 'policja'
  | 'kebab'
  | 'bilet-ulgowy'
  | 'kartonowa-korona'
  | 'sushi-menu'
  | 'zegarek'
  | 'sushi-plate'
  | 'mini-sushi'
  | 'soy-sauce'
  | 'giant-sushi'
  | 'lopata'
  // --- Rekwizyty-wklejki odcinka krakowskiego (Rev 30) ---
  | 'bulka-z-serem'
  | 'monety-2-50'
  | 'puszka-harnas'
  | 'odrzutowiec'
  | 'pergamin-plan'
  | 'zbroja'
  | 'lampy-led'
  | 'moneta-5zl'
  | 'papiery-trening'
  | 'trabka';

export type BgmId = 'none' | 'custom' | 'elevator' | 'lofi' | 'detective' | 'chaos' | 'drama';

export type StageSlot = 'left' | 'center' | 'right' | 'closeup-left' | 'closeup-right' | 'closeup-center' | 'peek-left' | 'peek-right';

/** Gotowe ruchy elementu w scenie — odpowiednik „animacji” z CapCuta,
 *  ale dobieranych jednym klikiem, bez kluczy. Wartości czyta renderer. */
export type CastMotionPreset =
  | 'none'
  | 'pop'
  | 'slide-left'
  | 'slide-right'
  | 'float'
  | 'bob'
  | 'shake'
  | 'pulse'
  | 'spin-in'
  /** Chód: całe ciało kołysze się na boki (postać idzie, kończyny bez zmian). */
  | 'waddle';

/** Punkt trasy postaci w czasie sceny (t = 0..1 długości sceny). */
export interface CastKeyframe {
  /** Udział w długości sceny: 0 = start, 1 = koniec. */
  t: number;
  /** Pozycja stóp (0..1 kadru). */
  x: number;
  y: number;
  /** Obrót w stopniach (nadpisuje obrót z panelu, gdy ustawiony). */
  rotation?: number;
}

export interface SceneCastMember {
  characterId: string;
  slot: StageSlot;
  emotion: Emotion;
  armPose: ArmPose;
  flipX: boolean;
  scale: number; // 0.6 to 1.8
  /** Visual-only staging options for non-speaking cast. */
  eyesClosed?: boolean;
  seated?: boolean;
  /** Swobodna pozycja stóp na kadrze (0..1). Gdy brak — używany jest slot. */
  x?: number;
  y?: number;
  /** Obrót w stopniach (np. -15..15). */
  rotation?: number;
  /** Gotowy ruch: pop, wjazd z boku, kołysanie, drżenie… */
  motion?: CastMotionPreset;
  /** Warstwa: większa liczba = bliżej widza (rysowana później). */
  z?: number;
  /** Własna trasa: klucze pozycji w czasie sceny. Nadpisuje x/y z panelu. */
  keys?: CastKeyframe[];
  /** Wejście na scenę: udział w długości sceny (0..1). Gdy brak — postać jest od startu. */
  enterAt?: number;
  /** Zejście ze sceny (0..1). Gdy brak — postać zostaje do końca. */
  exitAt?: number;
}

export type PropAnchor = 'surface' | 'hand' | 'badge' | 'free';

export type PropAction = 'none' | 'dip-and-eat' | 'stuff-mouth' | 'hover-mouth' | 'money-rain';

export interface SceneProp {
  id: BuiltinPropId | 'custom';
  customImageId?: string;
  customLabel?: string;
  x: number;      // 0..1 relative canvas X
  y: number;      // 0..1 relative canvas Y
  scale: number;  // 0.4..2.0
  rotation: number; // degrees
  stickerOutline: boolean;
  anchor?: PropAnchor; // 'surface' = table/desk/floor, 'hand' = locked to speaker hand, 'badge' = comic inset, 'free' = manual
  action?: PropAction; // optional keyframed hand-to-mouth / dipping animation!
}

export interface SceneMotion {
  enter: 'none' | 'left' | 'right' | 'pop';
  exit: 'none' | 'left' | 'right' | 'pop';
}

export interface Scene {
  id: string;
  speakerId: string;         // characterId or 'narrator'
  text: string;
  /** Przesunięcie napisu względem domyślnego miejsca (udział szerokości/wysokości kadru). */
  textX?: number;
  textY?: number;
  /** Skala napisu (1 = domyślna). */
  textScale?: number;
  /** Wejście napisu: wskok, wjazd z dołu, płynne pojawienie. */
  textMotion?: 'none' | 'pop' | 'rise' | 'fade';
  /** Przejście na początku sceny: z czerni albo z poprzedniej sceny (cross-dissolve). */
  transitionIn?: 'none' | 'fade' | 'dissolve';
  /** Przejście na końcu sceny (przenikanie do czerni). */
  transitionOut?: 'none' | 'fade';
  /** Okno obecności rekwizytu i napisu (udział w długości sceny 0..1). */
  propEnterAt?: number;
  propExitAt?: number;
  textEnterAt?: number;
  textExitAt?: number;
  emotion: Emotion;
  armPose: ArmPose;
  speakerSlot: StageSlot;
  speakerFlipX: boolean;
  speakerScale: number;
  /** Optional free placement of the main speaker, normalized to the canvas. */
  speakerPosition?: { x: number; y: number };
  /** Mówiący rysowany POD obsadą (ktoś z obsady zasłania go z przodu). */
  speakerBehindExtras?: boolean;
  /** Własna trasa mówiącego (te same klucze co u obsady). */
  speakerKeys?: CastKeyframe[];
  /** Okno obecności mówiącego w scenie (0..1 długości sceny). */
  speakerEnterAt?: number;
  speakerExitAt?: number;
  /** Optional entrance and exit for the main speaker. */
  motion?: SceneMotion;
  extras: SceneCastMember[]; // 0..2 listeners on stage
  background: BackgroundId;
  customBgColor?: string;
  customBgImageId?: string;
  /**
   * Kamera bliżej scenografii (`1` = bez zmian). Skaluje TYLKO tło wokół
   * dolnej krawędzi kadru, więc postać stojąca na ziemi zostaje na swoim
   * miejscu, a budynek „podjeżdża” do widza — zbliżenie bez robienia
   * z bohatera wielkoluda na tle kamienicy.
   */
  bgZoom?: number;
  camera: CameraMove;
  overlay: OverlayEffect;
  prop?: SceneProp;
  durationSec: number;       // used if no mic recording, or overridden by recording
  pauseAfterSec: number;     // comedic beat pause after line (0..2.5s)
  audioId?: string;          // IndexedDB key for recorded/uploaded audio
  audioDurationSec?: number;
  audioTrimStart?: number;   // seconds
  audioTrimEnd?: number;     // seconds (0 = full end)
  audioWaveform?: number[];  // ~48 normalized bars for quick display
  /** Automatyczny lip-sync (#14): krzywa otwarcia ust 30 fps, liczona z nagrania lub tekstu. */
  audioLipEnvelope?: number[];
  voiceEffects: VoiceEffectSettings;
  bannerText?: string;       // optional title card / timestamp e.g. "22:58 • ŻABKA"
  voiceNote?: string;        // director acting cue shown in Studio teleprompter (not burned into video)
  collabNote?: string;       // creator collaboration note synced to Supabase (for agent/review)
  muteBgm?: boolean;         // sudden dramatic silence — drops BGM to 0 during this scene!
  /** Tłumaczenie kwestii na drugą ścieżkę językową (np. angielski). */
  textAlt?: string;
  /**
   * Kłódka sceny: zamraża całą scenę (tekst, głos, obsadę, tło, kamerę, czasy).
   * Render się nie zmienia — blokada działa tylko na edycję w studiu.
   */
  locked?: boolean;
}

export interface Episode {
  /** Explicit source relationship for derived clips; old episodes remain roots. */
  parentEpisodeId?: string;
  derivativeKind?: 'short' | 'trailer';
  /** Manually marked as published; preserved in cloud sync and backups. */
  published?: boolean;
  id: string;
  title: string;
  description: string;
  aspectRatio: AspectRatio;
  subtitleStyle: SubtitleStyle;
  bgmId: BgmId;
  bgmVolume: number;      // 0..0.6
  bgmDucking: boolean;
  boilEnabled: boolean;   // subtle 6fps hand-drawn outline wobble
  includeIntro: boolean;
  includeOutro: boolean;
  outroText: string;
  demoVoiceMode: 'babble' | 'silent' | 'tts';
  updatedAt: number;
  /**
   * Notatki produkcyjne (luźna kartka pod ręką, nie część scenariusza).
   * Osobne pole, bo `scenes[].collabNote` dotyczy konkretnej sceny, a tu
   * chodzi o cały odcinek: „nagraj to w piątek”, „kolega prosił o zmianę
   * nicku”. Tekst dowolny, nie wpływa na render.
   */
  notes?: string;
  /** Kod języka drugiej ścieżki napisów (`en`, `de`, `uk`, `cs`). */
  altLanguageCode?: string;
  scenes: Scene[];
}

export interface ThumbnailVerticalLayout {
  titleAlign: 'left' | 'center' | 'right';
  titleSize: number;
  mainX: number;
  mainY: number;
  mainScale: number;
  secondX: number;
  secondY: number;
  secondScale: number;
  propX: number;
  propY: number;
  propScale: number;
}

export interface ThumbnailConfig {
  aspectRatio?: '16:9' | '9:16';
  showSafeZones?: boolean;
  /** Independent framing for vertical 9:16 (Shorts / TikTok / Reels) so horizontal 16:9 stays untouched */
  vLayout?: ThumbnailVerticalLayout;
  bgType: 'solid' | 'rays' | 'split' | 'dark' | 'burst';
  bgColor: string;
  bgColor2: string;
  titleLine1: string;
  titleLine2: string;
  titleLine3: string;
  titleColor: string;
  titleStroke: string;
  titleAlign: 'left' | 'center' | 'right';
  titleSize: number;
  titleTilt: number;
  mainCharId: string;
  mainEmotion: Emotion;
  mainArmPose: ArmPose;
  mainX: number;
  mainY: number;
  mainScale: number;
  mainFlipX: boolean;
  secondCharId: string; // '' = none
  secondEmotion: Emotion;
  secondX: number;
  secondY: number;
  secondScale: number;
  secondFlipX: boolean;
  propId: BuiltinPropId | 'custom';
  customPropImageId?: string;
  propX: number;
  propY: number;
  propScale: number;
  propRotation: number;
  sticker: 'none' | 'arrow' | 'circle-arrow' | 'excl' | 'question' | 'szok' | '100';
  showLogo: boolean;
  /** Optional high-CTR eyebrow pill ribbon above the title (e.g. "NIGDY WIĘCEJ!") */
  badgeText?: string;
  /** Rich CTR effects: spotlight glow, halftone dots, comic rim halo, 3D extruded letters (default true) */
  ctrGlow?: boolean;
}

export interface BrandingConfig {
  channelName: string;
  tagline: string;
  avatarCharId: string;
  avatarEmotion: Emotion;
  avatarBgColor: string;
  avatarMode: 'closeup' | 'full' | 'colored-outline';
  avatarOutlineColor: string;
  bannerSubtitle: string;
  bannerShowChar: boolean;
  bannerCharSide: 'left' | 'right' | 'both';
  bannerShowSafeZones: boolean;
  youtubeHandle?: string;
  tiktokHandle?: string;
  instagramHandle?: string;
}

export type StudioTabId = 'studio' | 'characters' | 'thumbnail' | 'branding' | 'episodes' | 'stories';
