import type { Episode, Scene, SceneCastMember, VoiceEffectSettings } from '../types/studio';

export const KRAKOW_MONTE_CASSINO_EPISODE_ID = 'ep-krakow-monte-cassino';

const voiceEffects: VoiceEffectSettings = {
  presetId: 'clean', pitchSemitones: 0, speed: 1, gain: 1.05,
  noiseGate: true, compressor: true, normalize: true, echoAmount: 0,
  reverbAmount: 0, filterMode: 'none', subLayer: false,
  studioEnhance: true, deEsser: true,
};

const cast = (characterId: string, slot: SceneCastMember['slot'], emotion: SceneCastMember['emotion'], scale = 0.9): SceneCastMember => ({
  characterId, slot, emotion, armPose: 'rest', flipX: false, scale,
});

type Shot = {
  text: string;
  beat: string;
  speakerId?: string;
  extras?: SceneCastMember[];
  duration?: number;
  pause?: number;
  camera?: Scene['camera'];
  background?: Scene['background'];
  emotion?: Scene['emotion'];
  armPose?: Scene['armPose'];
  voiceNote?: string;
  transitionIn?: Scene['transitionIn'];
  transitionOut?: Scene['transitionOut'];
};

const shots: Shot[] = [
  { text: 'Wszystko zaczęło się w piątkowy wieczór', beat: 'narrator-yellow', duration: 3.6, pause: 0.2, emotion: 'ironic', armPose: 'wave', camera: 'slow-zoom', transitionIn: 'fade', voiceNote: 'Narrator do widzów. Krótki, filmowy wstęp na jednolitym tle.' },
  { text: 'kiedy Andrzej Cieślik wbił do lokalnego kasyna z miną jakby szedł rozbić bank w Las Vegas.', beat: 'casino-arrival', speakerId: 'odlotek', extras: [cast('krakow-andrzej', 'right', 'chad', 1.05)], duration: 5.8, pause: 0.14, camera: 'pan-right', voiceNote: 'Szeroki plan kasyna, Andrzej ma skromne ubranie i przesadnie pewny krok.' },
  { text: 'W kieszeni miał całe dwa złote i pięćdziesiąt groszy,', beat: 'coin-pocket', speakerId: 'odlotek', duration: 3.7, pause: 0.2, camera: 'slow-zoom', voiceNote: 'Zbliżenie na dłoń i dwie czytelne monety: 2 zł oraz 50 gr.' },
  { text: 'czyli budżet na grubą inwestycję albo pół bułki z serem.', beat: 'narrator-bun', speakerId: 'odlotek', duration: 4.2, pause: 0.26, emotion: 'ironic', armPose: 'shrug', camera: 'slow-zoom', voiceNote: 'Na słowach „pół bułki z serem” wklejka bułki wskakuje obok narratora.' },
  { text: 'Andrzej podszedł do jednorękiego bandyty,', beat: 'slot-approach', extras: [cast('krakow-andrzej', 'left', 'serious')], duration: 3.5, pause: 0.12, camera: 'pan-right', voiceNote: 'Wnętrze kasyna; pełnowymiarowa maszyna z trzema widocznymi bębnami.' },
  { text: 'wrzucił te swoje ostatnie zaskórniaki i pociągnął za wajchę z taką siłą, że aż maszyna podskoczyła.', beat: 'slot-pull', extras: [cast('krakow-andrzej', 'left', 'panic', 1.02)], duration: 5.7, pause: 0.14, camera: 'shake', voiceNote: 'Monety wpadają do szczeliny, wajcha obraca się, maszyna podskakuje, a Andrzej traci równowagę.' },
  { text: 'Kurna, niestety – zamiast trzech siódemek wyskoczyły same cytryny i napis „Spróbuj ponownie, frajerze”. Andrzej stał tam jak wryty, gapiąc się na ten pusty ekran.', beat: 'slot-lose', extras: [cast('krakow-andrzej', 'peek-left', 'shock', 0.86)], duration: 7.8, pause: 0.25, camera: 'slow-zoom', voiceNote: 'Najpierw bębny kręcą się płynnie i zatrzymują po kolei na cytrynach, potem komunikat gaśnie, ekran pustoszeje i kamera łapie nieruchomą, poważną minę Andrzeja.' },
  { text: 'Przegrać dwa pięćdziesiąt to niby żaden przypał, ale dla Andrzeja to była sprawa honoru.', beat: 'narrator-coins', speakerId: 'odlotek', duration: 4.8, pause: 0.2, emotion: 'ironic', armPose: 'shrug', camera: 'slow-zoom', voiceNote: 'Narrator wzrusza ramionami; przy słowach o pieniądzach pokazują się monety.' },
  { text: 'Wyszedł z lokalu wkurzony na maksa, kopnął w pustą puszkę po harnasiu i stwierdził, że ten świat jest ustawiony pod grubych graczy.', beat: 'can-kick', extras: [cast('krakow-andrzej', 'left', 'angry', 1)], duration: 6.6, pause: 0.2, camera: 'pan-left', voiceNote: 'Drzwi kasyna trzaskają. Andrzej kopie puszkę HARNAŚ, która podskakuje i turla się poza kadr.' },
  { text: 'I wtedy, dokładnie w tej samej sekundzie, na samym środku Rynku Głównego w Krakowie wylądował prywatny odrzutowiec,', beat: 'jet-landing', extras: [cast('krakow-hejnalista', 'peek-right', 'shock', 0.43), cast('krakow-gołąb', 'left', 'panic', 0.3)], duration: 5.5, pause: 0.12, camera: 'shake', voiceNote: 'Błyskawiczny przeskok na Rynek: wieża, Sukiennice, ludzie i gołębie; samolot ląduje z podmuchem, gołębie uskakują komicznie.' },
  { text: 'z którego wysiadł nie kto inny, tylko LeBron James.', beat: 'lebron-reveal', extras: [cast('krakow-lebron', 'center', 'chad', 1.45)], duration: 4, pause: 0.3, camera: 'slow-zoom', voiceNote: 'Kamera jedzie od schodów odrzutowca w górę i zatrzymuje się na twarzy LeBrona.' },
  { text: 'Król koszykówki miał akurat totalnie wywalone na treningi i uznał, że Sukiennice i Kościół Mariacki to jakaś straszna bida z nędzą, zero rozmachu, brakuje tu klimatu.', beat: 'lebron-judges', extras: [cast('krakow-lebron', 'left', 'ironic', 1.16), cast('krakow-gapiowie', 'right', 'confused', 0.64)], duration: 7.2, pause: 0.15, camera: 'pan-right', voiceNote: 'LeBron schodzi po schodach, rzuca kartki z treningiem, przechodzi po czerwonym dywanie i krzywi się na Rynek.' },
  { text: 'LeBron splunął w dłonie, zamówił dziesięć ekip z wyburzeniówki na już', beat: 'crews-arrive', extras: [cast('krakow-lebron', 'left', 'chad', 1.12), cast('krakow-budowlaniec', 'right', 'serious', 0.72)], duration: 4.8, pause: 0.14, camera: 'pan-left', voiceNote: 'LeBron rozciera dłonie; kilka wanów z impetem hamuje, a budowlańcy wyskakują i ruszają do pracy.' },
  { text: 'i zanim hejnalista zdążył zagrać do połowy, cały krakowski rynek zamienił się w wielką kupę gruzu.', beat: 'market-demolition', extras: [cast('krakow-hejnalista', 'right', 'shock', 0.52), cast('krakow-gapiowie', 'left', 'panic', 0.72)], duration: 5.6, pause: 0.18, camera: 'shake', voiceNote: 'Hejnalista zaczyna hejnał, urywa go i patrzy szeroko otwartymi oczami; szybka, komediowa przemiana zabudowy w gruz.' },
  { text: 'Ludzie w szoku, gołębie w panice, a LeBron na luziku wyciągnął plany architektoniczne i kazał stawiać w tym miejscu wierną replikę klasztoru na Monte Cassino – w skali jeden do jednego,', beat: 'monastery-build', extras: [cast('krakow-lebron', 'left', 'ironic', 1.04), cast('krakow-budowlaniec', 'right', 'serious', 0.62), cast('krakow-gapiowie', 'peek-right', 'panic', 0.44)], duration: 8.8, pause: 0.14, camera: 'slow-zoom', voiceNote: 'Na gruzach LeBron rozwija pergamin. Brygadzista rzuca okiem, po czym ekipa buduje klasztor w przyspieszonych, ale płynnych fazach.' },
  { text: 'z pełnym uzbrojeniem i włoskim słońcem z lamp ledowych.', beat: 'armor-led', speakerId: 'odlotek', duration: 4.2, pause: 0.22, emotion: 'ironic', armPose: 'shrug', camera: 'slow-zoom', voiceNote: 'Narrator; na „uzbrojeniem” pojawia się zbroja, a na „lamp ledowych” zapalają się lampy.' },
  { text: 'Budowa poszła w jedną noc, bez lipy i bez żadnych pozwoleń, bo kto niby podskoczy dwumetrowemu pakerowi z NBA?', beat: 'lebron-size', speakerId: 'odlotek', duration: 5.2, pause: 0.23, emotion: 'ironic', armPose: 'point', camera: 'slow-zoom', voiceNote: 'ODLOTek zostaje w kadrze, a obok niego wyrasta LeBron dwa razy wyższy.' },
  { text: 'Rano krakowiacy przecierali oczy ze zdumienia, bo zamiast kwiaciarek pod Adasiem stały potężne mury opactwa. LeBron założył na siebie habit z kapturem, wrzucił na szyję złoty łańcuch, ogłosił się oficjalnym patronem tego nowego Monte Cassino i zaczął pobierać myto za wejście w postaci rzutów osobistych.', beat: 'morning-monastery', extras: [cast('krakow-lebron', 'left', 'chad', 1.24), cast('krakow-gapiowie', 'right', 'shock', 0.72)], duration: 10.5, pause: 0.2, camera: 'pan-right', voiceNote: 'Poranne reakcje mieszkańców; LeBron w habicie i łańcuchu pobiera „myto” jako rzuty wolne.' },
  { text: 'A co z Andrzejem Cieślikiem?', beat: 'narrator-andrew-question', speakerId: 'odlotek', duration: 2.7, pause: 0.3, emotion: 'ironic', armPose: 'shrug', camera: 'slow-zoom', voiceNote: 'ODLOTek wzrusza ramionami, zostawiając krótką pauzę na pytanie.' },
  { text: 'Andrzej przyjechał akurat do Krakowa na stopa, żeby odreagować tę swoją życiową porażkę z kasyna.', beat: 'bus-brake', extras: [cast('krakow-andrzej', 'center', 'awkward', 0.92), cast('krakow-gapiowie', 'peek-left', 'chill', 0.34)], duration: 5.2, pause: 0.12, camera: 'shake', voiceNote: 'W autobusie lub pociągu gwałtowne hamowanie wyrzuca Andrzeja do przodu; ratuje się zabawnym machaniem rękami.' },
  { text: 'Zobaczył ten gigantyczny klasztor zamiast Sukiennic, podszedł pod bramę, spojrzał w górę na LeBrona i krzyknął: „Te, mordo, nie pożyczysz dwa pięćdziesiąt na odegranie się?”.', beat: 'andrew-asks', speakerId: 'krakow-andrzej', extras: [cast('krakow-lebron', 'peek-right', 'chad', 1.24)], duration: 7.2, pause: 0.24, camera: 'slow-zoom', voiceNote: 'Andrzej uśmiecha się przy bramie i woła do LeBrona wysoko na murze.' },
  { text: 'LeBron spojrzał na niego z góry, uśmiechnął się pod nosem, rzucił mu z murów złotą pięciozłotówkę i mianował go swoim głównym zastępcą od pilnowania porządku.', beat: 'lebron-promotes', speakerId: 'odlotek', extras: [cast('krakow-lebron', 'peek-right', 'chad', 1.1), cast('krakow-andrzej', 'left', 'smile', 0.72)], duration: 6.2, pause: 0.2, camera: 'pan-right', voiceNote: 'LeBron rzuca monetę 5 zł; moneta wiruje w locie, Andrzej łapie ją, a LeBron wskazuje go na zastępcę.' },
  { text: 'I tak Andrzej z największego przegrywa osiedla stał się prawą ręką patrona krakowskiego Monte Cassino.', beat: 'final-andrew', speakerId: 'odlotek', extras: [cast('krakow-andrzej', 'right', 'awkward', 0.82), cast('krakow-andrzej-zastepca', 'left', 'chad', 1.08)], duration: 5.2, pause: 0.32, emotion: 'ironic', armPose: 'shrug', camera: 'slow-zoom', voiceNote: 'Finałowa plansza: po prawej biedny Andrzej, po lewej pewny siebie zastępca w garniturze i okularach.' , transitionOut: 'fade' },
];

function makeScene(shot: Shot, index: number): Scene {
  return {
    id: `krakow-${String(index + 1).padStart(2, '0')}`,
    speakerId: shot.speakerId ?? 'odlotek',
    text: shot.text,
    emotion: shot.emotion ?? 'chill',
    armPose: shot.armPose ?? 'rest',
    speakerSlot: 'peek-left', speakerFlipX: false,
    speakerScale: shot.speakerId === 'odlotek' ? 0.72 : 0.92,
    extras: shot.extras ?? [],
    background: shot.background ?? (shot.beat.startsWith('narrator') || shot.beat === 'armor-led' || shot.beat === 'lebron-size' ? 'solid-yellow' : 'solid-dark'),
    camera: shot.camera ?? 'slow-zoom',
    overlay: 'none',
    durationSec: shot.duration ?? Math.max(2.4, Math.min(11, shot.text.split(/\s+/).length / 2.45 + 0.85)),
    pauseAfterSec: shot.pause ?? 0.16,
    transitionIn: shot.transitionIn ?? (index === 0 ? 'fade' : 'dissolve'),
    transitionOut: shot.transitionOut ?? 'none',
    textMotion: 'pop',
    voiceEffects: { ...voiceEffects },
    voiceNote: shot.voiceNote ?? `Ujęcie ${index + 1}: ${shot.beat}.`,
    bannerText: index === 0 ? 'ODLOTek • KRAKÓW MONTE CASSINO' : undefined,
  };
}

export function createKrakowMonteCassinoEpisode(): Episode {
  return {
    id: KRAKOW_MONTE_CASSINO_EPISODE_ID,
    title: 'Kasyno, LeBron i Monte Cassino na Rynku',
    description: 'Autorska paintowa historia w 23 scenach: Andrzej Cieślik, lądowanie na Rynku Głównym i ekspresowa budowa klasztoru.',
    aspectRatio: '16:9', subtitleStyle: 'shorts-pop',
    bgmId: 'chaos', bgmVolume: 0.1, bgmDucking: true, boilEnabled: true,
    includeIntro: false, includeOutro: false, outroText: '', demoVoiceMode: 'silent',
    updatedAt: Date.now(),
    scenes: shots.map(makeScene),
  };
}

export const KRAKOW_SCENE_BEATS = shots.map((shot, index) => ({
  scene: index + 1,
  id: `krakow-${String(index + 1).padStart(2, '0')}`,
  beat: shot.beat,
  text: shot.text,
}));
