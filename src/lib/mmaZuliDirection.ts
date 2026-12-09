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
    case 'mma-zuli-06-circle':
      return staged(onlookers(), { overlay: 'none' });
    case 'mma-zuli-07-driver':
      return staged([...onlookers(), fighter('left', 'angry', 'guard', .73), driver('right', 'angry', 'guard', .73)]);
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
    case 'mma-zuli-11-knockout':
      return staged([...onlookers(), hero('left', 'angry', 'jab'), driver('right', 'shock')]);
    case 'sc-1796836905161':
      return staged([...onlookers('shock'), hero('left', 'shock', 'rest'), driver('right', 'shock', 'rest')]);
    case 'mma-zuli-12-silence':
      return staged([...onlookers('shock'), hero('center', 'shock', 'rest', .95)], {overlay:'none'});
    case 'mma-zuli-13-crown':
      return staged([...onlookers('serious'), time < duration * .58 ? hero('center', 'shock', 'rest', 1) : cast('mma-spioch-korona', 'center', 'chad', 'both-up', 1)]);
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
