import type { Episode } from '../types/studio';

/** Source id in the private stories inbox. This is not a generic AI story template. */
export const MMA_NA_AUTOBUS_STORY_ID = '494fcf4c-4638-4c44-a9ac-6948f67350b9';

export function hasProducedStoryEpisode(storyId: string): boolean {
  return storyId === MMA_NA_AUTOBUS_STORY_ID;
}

/**
 * Exact production treatment for the creator-submitted "MMA na autobusie" script.
 * The seven spoken `text` fields and the source scene / delivery notes remain verbatim.
 */
export function createMmaNaAutobusEpisode(): Episode {
  return {
  "id": "ep-mma-autobus",
  "title": "MMA na autobusie",
  "description": "MMA na autobusie",
  "aspectRatio": "16:9",
  "subtitleStyle": "classic",
  "bgmId": "detective",
  "bgmVolume": 0.12,
  "bgmDucking": true,
  "boilEnabled": true,
  "includeIntro": true,
  "includeOutro": true,
  "outroText": "Wyślij swoją historię: odlotek.vercel.app",
  "demoVoiceMode": "silent",
  "updatedAt": Date.now(),
  "scenes": [
    {
      "id": "mma1",
      "speakerId": "odlotek",
      "text": "Słuchajcie, Załoga. Pamiętacie tę zasadę, żeby nigdy, ale to przenigdy nie zasypiać w nocnym autobusie? Mój ziomek o niej zapomniał i przez przypadek został monarchą.",
      "emotion": "shock",
      "armPose": "shrug",
      "speakerSlot": "left",
      "speakerFlipX": false,
      "speakerScale": 0.93,
      "extras": [
        {
          "characterId": "ziomek",
          "slot": "right",
          "emotion": "chad",
          "armPose": "rest",
          "flipX": true,
          "scale": 0.92
        }
      ],
      "background": "solid-cyan",
      "camera": "slow-zoom",
      "overlay": "none",
      "prop": {
        "id": "kartonowa-korona",
        "x": 0.77,
        "y": 0.31,
        "scale": 0.67,
        "rotation": 8,
        "stickerOutline": true,
        "anchor": "free"
      },
      "sfx": [
        {
          "id": "mma-sfx-1",
          "sfxId": "drama",
          "at": "start",
          "volume": 0.28
        }
      ],
      "durationSec": 19,
      "pauseAfterSec": 0.5,
      "voiceEffects": {
        "presetId": "clean",
        "pitchSemitones": 0,
        "speed": 1,
        "gain": 1.05,
        "noiseGate": true,
        "compressor": true,
        "normalize": true,
        "echoAmount": 0,
        "reverbAmount": 0,
        "filterMode": "none",
        "subLayer": false,
        "studioEnhance": true,
        "deEsser": true
      },
      "voiceNote": "(Mówisz konspiracyjnym, lekko zszokowanym tonem)",
      "collabNote": "[SCENA 1: Intro – postać ODLOTka i w tle postać ziomka z podbitym okiem i przekrzywioną koroną z kartonu po piwie tyskim na głowie]"
    },
    {
      "id": "mma2",
      "speakerId": "odlotek",
      "text": "Wracał sobie chłop z grubej imprezy. Zmęczenie weszło za mocno, oczy się zamknęły i odpłynął. Budzi się – patrzy na zegarek, dochodzi szósta rano. W głowie helikopter, w ustach pustynia, a w autobusie… dziwnie głośno jak na poranny kurs.",
      "emotion": "sick",
      "armPose": "hold",
      "speakerSlot": "closeup-left",
      "speakerFlipX": false,
      "speakerScale": 0.92,
      "extras": [
        {
          "characterId": "ziomek",
          "slot": "closeup-right",
          "emotion": "sick",
          "armPose": "rest",
          "flipX": true,
          "scale": 0.92
        }
      ],
      "background": "room-bus-night",
      "camera": "slow-zoom",
      "overlay": "vignette",
      "prop": {
        "id": "zegarek",
        "x": 0.48,
        "y": 0.56,
        "scale": 0.86,
        "rotation": -8,
        "stickerOutline": false,
        "anchor": "hand"
      },
      "sfx": [
        {
          "id": "mma-sfx-2",
          "sfxId": "whoosh",
          "at": "start",
          "volume": 0.24
        }
      ],
      "durationSec": 22,
      "pauseAfterSec": 0.45,
      "voiceEffects": {
        "presetId": "clean",
        "pitchSemitones": 0,
        "speed": 1,
        "gain": 1.05,
        "noiseGate": true,
        "compressor": true,
        "normalize": true,
        "echoAmount": 0,
        "reverbAmount": 0,
        "filterMode": "none",
        "subLayer": false,
        "studioEnhance": true,
        "deEsser": true
      },
      "voiceNote": "(Spokojnie, narracyjnie)",
      "collabNote": "[SCENA 2: Wnętrze pustego nocnego autobusu, postać śpi z głową przyklejoną do szyby]"
    },
    {
      "id": "mma3",
      "speakerId": "odlotek",
      "text": "Rozgląda się, a na końcu pojazdu stoi ekipa lokalnych meneli, ustawiona w idealny okrąg – normalnie nielegalny Fight Club na kółkach. A w samym środku tego kręgu… kierowca autobusu naparza się na gołe pięści z jednym z nich! Zero hamulców, pełen oktagon między kasownikami.",
      "emotion": "angry",
      "armPose": "both-up",
      "speakerSlot": "peek-left",
      "speakerFlipX": false,
      "speakerScale": 0.7,
      "extras": [
        {
          "characterId": "seba",
          "slot": "center",
          "emotion": "angry",
          "armPose": "flex",
          "flipX": false,
          "scale": 0.91
        },
        {
          "characterId": "szef",
          "slot": "right",
          "emotion": "angry",
          "armPose": "both-up",
          "flipX": true,
          "scale": 0.91
        }
      ],
      "background": "room-bus-night",
      "camera": "punch-zoom",
      "overlay": "speed-lines",
      "sfx": [
        {
          "id": "mma-sfx-3a",
          "sfxId": "drama",
          "at": "start",
          "volume": 0.34
        },
        {
          "id": "mma-sfx-3b",
          "sfxId": "slap",
          "at": "mid",
          "volume": 0.4
        }
      ],
      "durationSec": 21,
      "pauseAfterSec": 0.38,
      "voiceEffects": {
        "presetId": "clean",
        "pitchSemitones": 0,
        "speed": 1,
        "gain": 1.05,
        "noiseGate": true,
        "compressor": true,
        "normalize": true,
        "echoAmount": 0,
        "reverbAmount": 0,
        "filterMode": "none",
        "subLayer": false,
        "studioEnhance": true,
        "deEsser": true
      },
      "voiceNote": "(Przyspieszasz, ton pełen niedowierzania)",
      "collabNote": "[SCENA 3: Zbliżenie na tył autobusu – grupka żuli stoi w idealnym kółku, w środku dym i kurz jak w kreskówce]"
    },
    {
      "id": "mma4",
      "speakerId": "odlotek",
      "text": "Ziomek tylko podniósł głowę, przetarł oczy, a oni od razu go namierzyli. Zanim zdążył powiedzieć „przepraszam, ja tylko do pętli”, złapali go za fraki i wrzucili w sam środek tego ringu!",
      "emotion": "panic",
      "armPose": "both-up",
      "speakerSlot": "peek-left",
      "speakerFlipX": false,
      "speakerScale": 0.7,
      "extras": [
        {
          "characterId": "ziomek",
          "slot": "center",
          "emotion": "panic",
          "armPose": "both-up",
          "flipX": false,
          "scale": 0.99
        },
        {
          "characterId": "seba",
          "slot": "right",
          "emotion": "serious",
          "armPose": "point",
          "flipX": true,
          "scale": 0.92
        }
      ],
      "background": "room-bus-night",
      "camera": "micro-shake",
      "overlay": "red-alert",
      "sfx": [
        {
          "id": "mma-sfx-4",
          "sfxId": "whoosh",
          "at": "mid",
          "volume": 0.42
        }
      ],
      "durationSec": 17,
      "pauseAfterSec": 0.32,
      "voiceEffects": {
        "presetId": "clean",
        "pitchSemitones": 0,
        "speed": 1,
        "gain": 1.05,
        "noiseGate": true,
        "compressor": true,
        "normalize": true,
        "echoAmount": 0,
        "reverbAmount": 0,
        "filterMode": "none",
        "subLayer": false,
        "studioEnhance": true,
        "deEsser": true
      },
      "voiceNote": "(Dramatycznie, z lekką paniką)",
      "collabNote": "[SCENA 4: Menele odwracają głowy w stronę bohatera, wskazują na niego palcami, zaciągają go za bluzę do środka]"
    },
    {
      "id": "mma5",
      "speakerId": "odlotek",
      "text": "Nie było odwrotu – albo bijesz, albo cię skasują razem z biletem. No to ziomek odpala tryb przetrwania, wchodzi w wymianę z kierowcą… lewy, prawy, unik przed kasownikiem i BUM! Czysty nokaut! Kierowca leży na podłodze jak bilet ulgowy po kontroli.",
      "emotion": "chad",
      "armPose": "flex",
      "speakerSlot": "peek-left",
      "speakerFlipX": false,
      "speakerScale": 0.68,
      "extras": [
        {
          "characterId": "ziomek",
          "slot": "center",
          "emotion": "chad",
          "armPose": "flex",
          "flipX": false,
          "scale": 1.02
        },
        {
          "characterId": "szef",
          "slot": "right",
          "emotion": "angry",
          "armPose": "both-up",
          "flipX": true,
          "scale": 0.94
        }
      ],
      "background": "room-bus-night",
      "camera": "shake",
      "overlay": "speed-lines",
      "sfx": [
        {
          "id": "mma-sfx-5a",
          "sfxId": "slap",
          "at": "mid",
          "volume": 0.52
        },
        {
          "id": "mma-sfx-5b",
          "sfxId": "boom",
          "at": "end",
          "volume": 0.58
        }
      ],
      "durationSec": 21,
      "pauseAfterSec": 0.55,
      "voiceEffects": {
        "presetId": "clean",
        "pitchSemitones": 0,
        "speed": 1,
        "gain": 1.05,
        "noiseGate": true,
        "compressor": true,
        "normalize": true,
        "echoAmount": 0,
        "reverbAmount": 0,
        "filterMode": "none",
        "subLayer": false,
        "studioEnhance": true,
        "deEsser": true
      },
      "voiceNote": "(Dynamicznie, jak komentator sportowy)",
      "collabNote": "[SCENA 5: Postać w gardzie bokserskiej naprzeciwko wkurzonego kierowcy w czapce z daszkiem]"
    },
    {
      "id": "mma6",
      "speakerId": "odlotek",
      "text": "W autobusie zapadła absolutna cisza. Nagle cała ekipa żuli podchodzi, kłania się w pas i z pełną powagą zakłada mu na głowę koronę… zrobioną z rozdartego kartonu po Tyskim. Ogłosili go swoim nowym królem.",
      "emotion": "chad",
      "armPose": "both-up",
      "speakerSlot": "peek-left",
      "speakerFlipX": false,
      "speakerScale": 0.68,
      "extras": [
        {
          "characterId": "ziomek",
          "slot": "center",
          "emotion": "chad",
          "armPose": "both-up",
          "flipX": false,
          "scale": 1.02
        },
        {
          "characterId": "seba",
          "slot": "right",
          "emotion": "serious",
          "armPose": "shrug",
          "flipX": true,
          "scale": 0.87
        }
      ],
      "background": "room-bus-night",
      "camera": "zoom-out",
      "overlay": "spotlight",
      "prop": {
        "id": "kartonowa-korona",
        "x": 0.5,
        "y": 0.25,
        "scale": 0.72,
        "rotation": 0,
        "stickerOutline": true,
        "anchor": "free"
      },
      "sfx": [
        {
          "id": "mma-sfx-6",
          "sfxId": "tada",
          "at": "end",
          "volume": 0.38
        }
      ],
      "durationSec": 19,
      "pauseAfterSec": 0.52,
      "voiceEffects": {
        "presetId": "clean",
        "pitchSemitones": 0,
        "speed": 1,
        "gain": 1.05,
        "noiseGate": true,
        "compressor": true,
        "normalize": true,
        "echoAmount": 0,
        "reverbAmount": 0,
        "filterMode": "none",
        "subLayer": false,
        "studioEnhance": true,
        "deEsser": true
      },
      "voiceNote": "(Podniosły, patetyczny głos – jak na koronacji króla)",
      "collabNote": "[SCENA 6: Cisza w autobusie, menele klękają, jeden z nich uroczyście nakłada mu na głowę karton po czteropaku Tyskiego]"
    },
    {
      "id": "mma7",
      "speakerId": "odlotek",
      "text": "A jak wiadomo, każdy szanujący się władca musi zadbać o swój lud. Więc po południu całą świtą pomaszerowali prosto do Turka na mega rollo z ostrym. I tak właśnie zdobywa się szacunek na dzielni! Pozdrawiam Jajasamuraja2137 i dzięki za pomysł!",
      "emotion": "smile",
      "armPose": "hold",
      "speakerSlot": "peek-left",
      "speakerFlipX": false,
      "speakerScale": 0.67,
      "extras": [
        {
          "characterId": "ziomek",
          "slot": "center",
          "emotion": "chad",
          "armPose": "hold",
          "flipX": false,
          "scale": 0.96
        },
        {
          "characterId": "seba",
          "slot": "right",
          "emotion": "smile",
          "armPose": "hold",
          "flipX": true,
          "scale": 0.8
        }
      ],
      "background": "room-sushi-street",
      "camera": "zoom-out",
      "overlay": "none",
      "prop": {
        "id": "kebab",
        "x": 0.55,
        "y": 0.67,
        "scale": 0.86,
        "rotation": -3,
        "stickerOutline": false,
        "anchor": "free"
      },
      "sfx": [
        {
          "id": "mma-sfx-7",
          "sfxId": "ping",
          "at": "end",
          "volume": 0.28
        }
      ],
      "durationSec": 20,
      "pauseAfterSec": 0.6,
      "voiceEffects": {
        "presetId": "clean",
        "pitchSemitones": 0,
        "speed": 1,
        "gain": 1.05,
        "noiseGate": true,
        "compressor": true,
        "normalize": true,
        "echoAmount": 0,
        "reverbAmount": 0,
        "filterMode": "none",
        "subLayer": false,
        "studioEnhance": true,
        "deEsser": true
      },
      "voiceNote": "(Normalny, luźny ton na puentę)",
      "collabNote": "[SCENA 7: Postać w kartonowej koronie siedzi w budce z kebabem otoczona świtą meneli, każdy trzyma gigantyczne rollo]"
    }
  ]
};
}

/** Returns the authored production only for its exact private inbox story id. */
export function getProducedStoryEpisode(storyId: string): Episode | null {
  return storyId === MMA_NA_AUTOBUS_STORY_ID ? createMmaNaAutobusEpisode() : null;
}
