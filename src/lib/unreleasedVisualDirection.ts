import { directGateCoinScene, GATE_CALL, COIN_THROW, COIN_FINAL } from './gateCoinDirection';
import { directPatronScene } from './patronScene';
import type { Scene } from '../types/studio';

/** Korekty wyłącznie renderowanej kopii. Bez migracji biblioteki i naruszania audio. */
export function directUnreleasedVisuals(original: Scene, time = 0, duration = 1): Scene {
  if ([GATE_CALL, COIN_THROW, COIN_FINAL].includes(original.id)) return directGateCoinScene(original, time, duration);
  if (original.id === 'mma-zuli-11-knockout' && /leży na podłodze/i.test(original.text)) {
    const progress = time / Math.max(.4, duration);
    return { ...original, camera: progress >= .62 && progress < .69 ? 'shake' : 'static', overlay: progress >= .72 ? 'none' : original.overlay };
  }
  if (original.id.startsWith('wyplata-')) {
    let scene = original;
    // Telefon jest trzymany, nie orbituje przy twarzy narratora.
    if (scene.prop?.id === 'telefon' && scene.speakerId !== 'narrator' && scene.prop.anchor === 'free') {
      scene = { ...scene, armPose: 'hold', prop: { ...scene.prop, anchor: 'hand', stickerOutline: false, scale: Math.min(scene.prop.scale, 0.75) } };
    }
    if (scene.speakerId === 'narrator' && scene.prop?.id === 'telefon' && scene.prop.anchor !== 'surface') {
      scene = { ...scene, extras: scene.extras.map(ex => ex.characterId === 'ziomek' ? { ...ex, armPose: 'hold' } : ex) };
    }
    // Neutralne ręce zamiast powtarzanej pozy „obie w górę” przez całą scenę.
    if (['wyplata-03-stawka', 'wyplata-04-powrot', 'wyplata-05-autopilot', 'wyplata-06-bankomat-reveal'].includes(scene.id)) {
      scene = { ...scene, extras: scene.extras.map(ex => ex.characterId === 'ziomek' ? { ...ex, armPose: 'rest' } : ex) };
    }
    if (scene.id === 'wyplata-15-dwiescie-komentarzy' && scene.prop?.id === 'telefon') {
      scene = { ...scene, prop: { ...scene.prop, anchor: 'hand', scale: .5 }, extras: scene.extras.map(ex => ex.characterId === 'seba' ? { ...ex, armPose: 'hold' } : ex) };
    }
    if (scene.id === 'wyplata-02-zapowiedz') {
      scene = { ...scene, speakerSlot: 'closeup-center', speakerScale: 0.92 };
    }
    // Ruch kamery nie zastępuje gry postaci w zwykłej rozmowie.
    if (scene.camera === 'micro-shake') scene = { ...scene, camera: 'static' };
    return scene;
  }
  if (original.id === 'krakow-14-hejnal') return { ...original, camera: 'static' };
  if (original.id === 'krakow-18-patron') {
    return directPatronScene(original, time, duration);
  }
  if (original.id === 'krakow-04-bulka' && original.prop?.id === 'bulka-z-serem') {
    return { ...original, armPose: 'hold', prop: { ...original.prop, anchor: 'hand', scale: 0.78, stickerOutline: false } };
  }
  return original;
}

/** Body height as a fraction of the shorter frame edge, independent of a character's slot or rig height. */
export function unreleasedBodyHeight(sceneId: string, characterId: string): number | undefined {
  if (sceneId === 'krakow-11-lebron' && characterId === 'krakow-lebron') return .18;
  if (sceneId === 'krakow-12-rynek-bida' && characterId === 'krakow-lebron') return .14;
  if (sceneId === 'krakow-13-ekipy') {
    if (characterId === 'krakow-lebron') return .11;
    if (characterId.startsWith('krakow-budowlaniec')) return .09;
  }
  if (sceneId === 'krakow-15-budowa') {
    if (characterId === 'krakow-lebron') return .12;
    if (characterId.startsWith('krakow-budowlaniec')) return .095;
    if (characterId === 'krakow-hejnalista') return .085;
  }
  if (sceneId === 'krakow-18-patron') {
    if (characterId === 'krakow-lebron-habit' || characterId === 'krakow-lebron') return .14;
    if (characterId.startsWith('krakow-gap')) return .11;
  }
  if (sceneId === GATE_CALL || sceneId === COIN_THROW) {
    if (characterId === 'krakow-lebron-habit') return .14;
    if (characterId === 'krakow-andrzej') return .11;
  }
  if (sceneId === 'mma-zuli-06-circle') return characterId.startsWith('mma-typ-z-kregu') ? .28 : undefined;
  if (sceneId === 'mma-zuli-07-driver') {
    if (characterId === 'mma-kierowca-nocny') return .34;
    if (characterId.startsWith('mma-typ-z-kregu')) return .28;
  }
  return undefined;
}
