import type { ArmPose, Emotion, Scene, SceneCastMember, StageSlot } from '../types/studio';

// Visual direction for the creator's split edit. The source scenes, narration,
// audio and notes remain untouched; only these explicit shots receive staging.
const cast = (characterId: string, slot: StageSlot, emotion: Emotion, armPose: ArmPose, scale = .8, flipX = false): SceneCastMember =>
  ({ characterId, slot, emotion, armPose, scale, flipX });
const hero = (slot: StageSlot, emotion: Emotion, arm: ArmPose, scale = .9) => cast('mma-spioch', slot, emotion, arm, scale);
const fighter = (slot: StageSlot, emotion: Emotion = 'angry', arm: ArmPose = 'guard', scale = .7) => cast('mma-typ-z-kregu', slot, emotion, arm, scale, true);
const driver = (slot: StageSlot, emotion: Emotion = 'angry', arm: ArmPose = 'guard', scale = .88) => cast('mma-kierowca-nocny', slot, emotion, arm, scale, true);
const onlookers = (emotion: Emotion = 'serious'): SceneCastMember[] => [fighter('peek-left', emotion, 'rest', .57), fighter('left', emotion, 'rest', .60), fighter('right', emotion, 'rest', .60), fighter('peek-right', emotion, 'rest', .57)];

/** Same final pose and first pose across the knockout cut, then a fall in the next shot. */
export function getMmaDriverKnockoutPose(id: string, time: number, duration: number) {
  const ease = (n: number) => { const p = Math.max(0, Math.min(1, n)); return p * p * (3 - 2 * p); };
  if (id === 'mma-zuli-11-knockout') {
    const recoil = ease((time / Math.max(.4, duration) - .68) / .27);
    return { x: .61 + .05 * recoil, yOffset: -.04 * recoil, rotation: .4 * recoil, recoil };
  }
  if (id === 'sc-1796836905161') {
    const fall = ease(time / .65);
    return { x: .66 + .03 * fall, yOffset: -.04 - .18 * fall, rotation: .4 + .95 * fall, recoil: 1 };
  }
  return null;
}

export function directMmaZuliScene(original: Scene, time: number, duration: number): Scene {
  const id = original.id;
  const staged = (extras: SceneCastMember[], overrides: Partial<Scene> = {}): Scene => ({
    ...original, speakerSlot: 'peek-left', speakerScale: .45, extras, ...overrides,
  });
  switch (id) {
    case 'sc-1796836485754':
      return staged([{...hero('closeup-center', 'tired', 'rest', 1.0), eyesClosed: time > duration * .35}], { camera: 'static' });
    case 'sc-1796836536746':
      return staged([hero('center', 'confused', 'hold', 1)], { background: 'room-bus-morning' });
    case 'sc-1796836591785':
      return { ...original, speakerId: 'mma-spioch', emotion: 'confused', armPose: 'rest', speakerSlot: 'center' };
    case 'mma-zuli-02-rule': {
      // Zasada „nie zasypiaj w nocnym”: pasażer z tyłu zamyka oczy w połowie
      // zdania, więc obraz idzie razem z tekstem, a nie osobno.
      const asleep = time > duration * .45;
      return staged([{ ...cast('mma-spioch', 'right', asleep ? 'tired' : 'deadpan', 'rest', .84, true), eyesClosed: asleep }]);
    }
    case 'mma-zuli-03-monarch': {
      // „…został monarchą” — dopiero na tym słowie król pokazuje gest.
      const reveal = time > duration * .55;
      return staged([cast('mma-spioch-korona', 'right', reveal ? 'chad' : 'deadpan', reveal ? 'both-up' : 'rest', .9, true)]);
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
      return staged(onlookers(), { overlay: 'none' });
    case 'mma-zuli-07-driver': {
      // Bójka startuje na „naparza się” — do tego momentu tylko stoją i patrzą.
      const fighting = time > duration * .34;
      return staged([
        ...onlookers(),
        fighter('left', 'angry', fighting ? 'jab' : 'guard', .73),
        driver('right', 'angry', fighting ? 'jab' : 'guard', .73),
      ]);
    }
    case 'sc-1796836747297':
      return staged([...onlookers(), fighter('left', 'angry', 'jab', .84), driver('right', 'angry', 'guard', .84)], {overlay:'fight-dust'});
    case 'mma-zuli-08-target':
      return staged([...onlookers(), hero('center', 'panic', 'facepalm', .92)]);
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
      const knocked = time > duration * .66;
      return staged([
        ...onlookers(knocked ? 'shock' : 'serious'),
        hero('left', 'angry', exchange ? 'jab' : 'guard'),
        driver('right', knocked ? 'shock' : 'angry', knocked ? 'rest' : 'guard'),
      ]);
    }
    case 'sc-1796836905161':
      return staged([...onlookers('shock'), hero('left', 'shock', 'rest'), driver('right', 'shock', 'rest')]);
    case 'mma-zuli-12-silence': {
      // Cisza: najpierw szok, potem „czy to się dzieje naprawdę?”.
      const disbelief = time > duration * .6;
      return staged([...onlookers(disbelief ? 'deadpan' : 'shock'), hero('center', disbelief ? 'awkward' : 'shock', 'rest', .95)], { overlay: 'none' });
    }
    case 'mma-zuli-13-crown':
      // „kłania się w pas” — ekipa kłania się razem z narracją (skala), więc
      // koronacja ma własny ruch zamiast stać jak tapeta.
      const bow = Math.max(0, Math.min(1, (time / Math.max(.4, duration) - .42) / .25));
      const court = onlookers('serious').map((member) => ({
        ...member,
        scale: member.scale * (1 - .12 * bow),
        emotion: (bow > .5 ? 'chad' : member.emotion) as Emotion,
      }));
      return staged([...court, time < duration * .58 ? hero('center', 'shock', 'rest', 1) : cast('mma-spioch-korona', 'center', 'chad', 'both-up', 1)]);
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
