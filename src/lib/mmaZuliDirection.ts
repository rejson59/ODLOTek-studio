import type { ArmPose, Emotion, Scene, SceneCastMember, StageSlot } from '../types/studio';

// Visual direction for the creator's split edit. The source scenes, narration,
// audio and notes remain untouched; only these explicit shots receive staging.
const cast = (characterId: string, slot: StageSlot, emotion: Emotion, armPose: ArmPose, scale = .8, flipX = false): SceneCastMember =>
  ({ characterId, slot, emotion, armPose, scale, flipX });
const hero = (slot: StageSlot, emotion: Emotion, arm: ArmPose, scale = .9) => cast('mma-spioch', slot, emotion, arm, scale);
const fighter = (slot: StageSlot, emotion: Emotion = 'angry', arm: ArmPose = 'guard', scale = .7) => cast('mma-typ-z-kregu', slot, emotion, arm, scale, true);
const driver = (slot: StageSlot, emotion: Emotion = 'angry', arm: ArmPose = 'guard', scale = .88) => cast('mma-kierowca-nocny', slot, emotion, arm, scale, true);
const onlookers = (emotion: Emotion = 'serious'): SceneCastMember[] => [fighter('peek-left', emotion, 'rest', .57), fighter('left', emotion, 'rest', .60), fighter('right', emotion, 'rest', .60), fighter('peek-right', emotion, 'rest', .57)];
// Notatka twórcy: „zrób kilka RÓŻNYCH postaci meneli, a nie klonuj jednego”.
// Cztery warianty mają inne ubranie, czapkę, brodę i wzrost, więc krąg czyta
// się jak ekipa, a nie jak kopia tej samej postaci.
const MENEL_VARIANTS = ['mma-typ-z-kregu', 'mma-typ-z-kregu-b', 'mma-typ-z-kregu-c', 'mma-typ-z-kregu-d'] as const;
const menel = (variant: number, slot: StageSlot, emotion: Emotion = 'serious', armPose: ArmPose = 'rest', scale = .78, flipX = false): SceneCastMember =>
  cast(MENEL_VARIANTS[variant % MENEL_VARIANTS.length], slot, emotion, armPose, scale, flipX);

/** Same final pose and first pose across the knockout cut, then a fall in the next shot. */
export function getMmaDriverKnockoutPose(id: string, time: number, duration: number, completeFall = false) {
  const ease = (n: number) => { const p = Math.max(0, Math.min(1, n)); return p * p * (3 - 2 * p); };
  if (id === 'mma-zuli-11-knockout') {
    // Kierowca odchyla się w TĘ SAMĄ stronę, w którą potem leci na podłogę
    // (ujemny obrót), więc cięcie na kolejne ujęcie nie odwraca kierunku.
    if (completeFall) {
      // Pełne ujęcie zawiera również zdanie o leżeniu na podłodze. Nie czekaj
      // na nieistniejące cięcie z alternatywnej, rozbitej wersji montażu.
      const p = Math.max(0, Math.min(1, (time / Math.max(.4, duration) - .64) / .16));
      const fall = p * p; // przyspieszenie grawitacyjne, potem nieruchomy ciężar
      // Po obrocie szerokość torsu staje się wysokością: kompensacja punktu
      // kotwiczenia utrzymuje bok ciała NAD podłogą, nie poza dolną krawędzią.
      return { x: .61 - .12 * fall, yOffset: -.10 * fall, rotation: -1.5 * fall, recoil: Math.min(1, p * 4) };
    }
    const recoil = ease((time / Math.max(.4, duration) - .68) / .27);
    return { x: .61 - .02 * recoil, yOffset: -.02 * recoil, rotation: -.15 * recoil, recoil };
  }
  if (id === 'sc-1796836905161') {
    // Notatka twórcy: „kierowca ma się przewrócić na ziemię, a nie latać w
    // powietrzu”. Postać obraca się wokół stóp i jednocześnie osuwa się w DÓŁ
    // (dodatni yOffset), więc kończy na plecach przy podłodze busa.
    const fall = ease(time / .62);
    return { x: .59 + .02 * fall, yOffset: -.02 + .02 * fall, rotation: -.15 - 1.35 * fall, recoil: 1 };
  }
  return null;
}

export function directMmaZuliScene(original: Scene, time: number, duration: number): Scene {
  const id = original.id;
  const staged = (extras: SceneCastMember[], overrides: Partial<Scene> = {}): Scene => ({
    ...original, speakerSlot: 'peek-left', speakerScale: .45, extras, ...overrides,
  });
  switch (id) {
    case 'mma-zuli-01-intro':
      // Notatka: „Tutaj mam być w trybie narratora”. W tym studiu narrator to
      // ODLOTek w kadrze (tak wygląda sushi): mówi on, a ziomek tylko śpi
      // w tle i NIE dostaje lip syncu. Wcześniej schowałem awatara całkowicie
      // i twórca słusznie nie widział siebie w „trybie narratora”.
      return {
        ...original,
        speakerId: 'odlotek',
        speakerSlot: 'left',
        speakerScale: .78,
        emotion: 'ironic',
        armPose: 'rest',
        extras: [cast('mma-spioch', 'right', 'tired', 'rest', .52, true)],
      };
    case 'sc-1796836485754': {
      // „zbliżenie na ziomka i pokazanie że zasypia” — kamera trzyma twarz,
      // oczy zamykają się dopiero w drugiej połowie zdania.
      const asleep = time > duration * .42;
      return staged([{ ...hero('closeup-center', asleep ? 'deadpan' : 'tired', 'rest', .92), eyesClosed: asleep }], { camera: 'static' });
    }
    case 'sc-1796836536746':
      // „dodaj animację, że ziomek patrzy na zegarek” — ręka idzie w górę
      // ('hold'), a tarcza zegarka z godziną rysuje się w warstwie busa.
      return staged([hero('center', 'confused', 'hold', 1)], { background: 'room-bus-morning' });
    case 'sc-1796836591785':
      // „to ja mam mówić jako narrator, a ziomek ma mój lip sync” → mówi
      // ODLOTek (narrator w kadrze, jak w sushi), a ziomek tylko się rozgląda
      // i nie dostaje ruchu ust.
      return {
        ...original,
        speakerId: 'odlotek',
        emotion: 'chill',
        armPose: 'rest',
        speakerSlot: 'left',
        speakerScale: .76,
        extras: [hero('right', 'suspicious', 'rest', .74)],
      };
    case 'mma-zuli-02-rule': {
      // Notatka: „Tutaj też jeszcze mam być w trybie narratora”. Narrator mówi
      // z offu (bez awatara i bez lip syncu), a pasażer z tyłu zamyka oczy
      // w połowie zdania — obraz idzie razem z tekstem.
      const asleep = time > duration * .45;
      // To samo co scena 1: narrator = ODLOTek z lip syncem, pasażer w tle
      // zamyka oczy w połowie zdania.
      return {
        ...original,
        speakerId: 'odlotek',
        speakerSlot: 'left',
        speakerScale: .78,
        emotion: 'suspicious',
        armPose: 'point',
        extras: [{ ...cast('mma-spioch', 'right', asleep ? 'tired' : 'deadpan', 'rest', .52, true), eyesClosed: asleep }],
      };
    }
    case 'mma-zuli-03-monarch': {
      // „…został monarchą” — dopiero na tym słowie król pokazuje gest.
      // Notatka: „dodaj to światło ZA ziomkiem, a nie obok niego” — reflektor
      // nie jest już ekranowym overlayem na środku kadru (świecił w przejściu),
      // tylko stożkiem światła pod postacią (rysowany w drawScene).
      const reveal = time > duration * .55;
      return staged([cast('mma-spioch-korona', 'right', reveal ? 'chad' : 'deadpan', reveal ? 'both-up' : 'rest', .9, true)], { overlay: 'none' });
    }
    case 'mma-zuli-04-sleep': {
      // Zmęczenie wchodzi stopniowo: najpierw siada, potem odpływa.
      const out = time > duration * .55;
      return staged([{ ...cast('mma-spioch', 'right', out ? 'deadpan' : 'tired', out ? 'rest' : 'hold', .82, true), eyesClosed: out }]);
    }
    case 'mma-zuli-05-wakeup': {
      // Trzy zdania w jednym ujęciu: zdziwienie → dezorientacja → facepalm.
      if (time < duration * .3) return staged([hero('center', 'shock', 'rest', .94)]);
      if (time < duration * .62) return staged([hero('center', 'confused', 'facepalm', .94)]);
      return staged([hero('center', 'sick', 'facepalm', .94)]);
    }
    case 'mma-zuli-06-circle':
      // Notatki: „usuń te postacie w tle — latają i nie pasują” oraz „zrób
      // kilka RÓŻNYCH meneli, a nie klonuj jednego”. Cały krąg stoi teraz
      // w obsadzie sceny (5 różnych wariantów), a tło nie ma już dryfujących
      // sylwetek z warstwy busa.
      // Kolejność ma znaczenie: [0] i [4] stoją dalej, [1] i [3] bliżej kadru,
      // [2] domyka krąg w środku — rysowanie idzie w tej samej kolejności.
      return staged([
        menel(0, 'peek-left', 'serious', 'rest', .30, false),
        menel(1, 'left', 'deadpan', 'hold', .40, true),
        menel(2, 'center', 'ironic', 'rest', .28, false),
        menel(3, 'right', 'serious', 'rest', .40, true),
        menel(1, 'peek-right', 'tired', 'rest', .30, false),
      ], { overlay: 'none' });
    case 'mma-zuli-07-driver': {
      // Notatka: „spójrz na tę scenę i ją ogólnie napraw, i jeszcze NIE pokazuj
      // że się biją — tutaj ma pasować animacja, gdzie kamera wchodzi w tłum
      // żuli, a bitwa jest dopiero w następnej scenie”. Kamera robi najazd
      // (drawScene: push na środek kręgu), tłum stoi ciasno i tylko się mierzy
      // wzrokiem; żadnych ciosów.
      return staged([
        menel(0, 'peek-left', 'serious', 'rest', .30, false),
        menel(2, 'left', 'angry', 'rest', .40, false),
        // Kierowca stoi w środku tłumu — widać, że jest otoczony, ale nikt
        // jeszcze nie wyprowadza ciosu.
        driver('center', 'angry', 'guard', .30),
        menel(3, 'right', 'angry', 'hold', .40, true),
        menel(1, 'peek-right', 'deadpan', 'rest', .30, true),
      ], { overlay: 'none', camera: 'slow-zoom' });
    }
    case 'sc-1796836747297':
      // „Odwróć jednego z nich, bo oboje biją w lewą stronę” — menel stoi po
      // lewej i bije w PRAWO (bez lustra), kierowca odpowiada z prawej.
      return staged([
        ...onlookers(),
        cast('mma-typ-z-kregu', 'left', 'angry', 'jab', .84, false),
        driver('right', 'angry', 'guard', .84),
      ], {overlay:'fight-dust'});
    case 'mma-zuli-08-target': {
      // „najpierw przeciera oczy, a potem jest przestraszony” — dwie fazy
      // w jednym ujęciu, przejście dokładnie w środku zdania.
      const rub = time < duration * .55;
      return staged([
        ...onlookers(rub ? 'deadpan' : 'serious'),
        hero('center', rub ? 'tired' : 'panic', rub ? 'facepalm' : 'both-up', .94),
      ], { overlay: rub ? 'none' : 'red-alert' });
    }
    case 'mma-zuli-09-ring':
      return staged([...onlookers(), hero('center', 'panic', 'both-up', .95), fighter('right', 'serious', 'rest', .86)], {overlay:'none'});
    case 'sc-1796836822009':
      return staged([...onlookers(), hero('center', 'panic', 'both-up', .95), fighter('right', 'serious', 'jab', .86)]);
    case 'mma-zuli-10-survival':
      return staged([...onlookers(), hero('left', 'serious', 'guard'), driver('right')]);
    case 'mma-zuli-11-knockout': {
      // „lewy, prawy, unik… i BUM!”: wymiana rośnie w trakcie zdania,
      // a kierowca dostaje minę dopiero po nokaucie.
      const exchange = time > duration * .42;
      const knocked = time > duration * .8;
      return staged([
        ...onlookers(knocked ? 'shock' : 'serious'),
        hero('left', 'angry', exchange ? 'jab' : 'guard'),
        // „kierowca ma być lock in, najlepiej wkurzona mina”: zostaje w
        // 'angry' z gardą do samego BUM, mina zmienia się dopiero po ciosie.
        driver('right', knocked ? 'shock' : 'angry', knocked ? 'rest' : 'guard'),
      ]);
    }
    case 'sc-1796836905161':
      return staged([...onlookers('shock'), hero('left', 'shock', 'rest'), driver('right', 'shock', 'rest')]);
    case 'mma-zuli-12-silence':
      // „wszyscy menele patrzą wielkimi oczami na ziomka” — szok trzyma całe
      // ujęcie (wcześniej w drugiej połowie gasł do 'deadpan' i oczy malały).
      return staged([...onlookers('shock'), hero('center', 'shock', 'rest', .95)], { overlay: 'none' });
    case 'mma-zuli-13-crown':
      // „kłania się w pas” — ekipa kłania się razem z narracją (skala), więc
      // koronacja ma własny ruch zamiast stać jak tapeta.
      const bow = Math.max(0, Math.min(1, (time / Math.max(.4, duration) - .42) / .25));
      const court = onlookers('serious').map((member) => ({
        ...member,
        scale: member.scale,
        emotion: (bow > .5 ? 'chad' : member.emotion) as Emotion,
      }));
      // „jeden z nich podchodzi i nakłada mu koronę”: menel z prawej idzie
      // w stronę środka (ruch w drawScene), a korona pojawia się po 58%.
      return staged([
        ...court,
        time < duration * .58 ? hero('center', 'shock', 'rest', 1) : cast('mma-spioch-korona', 'center', 'chad', 'both-up', 1),
      ]);
    case 'mma-zuli-16-rollo':
      // Notatka: „dodaj więcej tych żuli, bo tu jest tylko jeden” — kebab
      // w rękach trzech różnych meneli, reszta ekipy w tle.
      return staged([
        menel(0, 'peek-left', 'laugh', 'hold', .33, false),
        menel(1, 'left', 'smile', 'hold', .40, false),
        menel(2, 'right', 'laugh', 'hold', .40, true),
        menel(3, 'peek-right', 'smile', 'rest', .33, true),
      ]);
    case 'sc-1796836953106':
      return staged([cast('mma-spioch-korona', 'closeup-center', 'chad', 'rest', 1.15)]);
    case 'mma-zuli-17-credit': {
      const index = original.text.toLocaleLowerCase('pl').indexOf('dzięki');
      const fraction = index < 0 ? .5 : index / Math.max(1, original.text.length);
      return {...original, speakerSlot:'closeup-center', speakerScale:1, extras:[], emotion: time >= duration * fraction ? 'laugh' : original.emotion};
    }
    default: return original;
  }
}
