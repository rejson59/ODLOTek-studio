import type { Scene } from '../types/studio';

/** Korekty wyłącznie renderowanej kopii. Bez migracji biblioteki i naruszania audio. */
export function directUnreleasedVisuals(original: Scene, time = 0, duration = 1): Scene {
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
    if (scene.id === 'wyplata-02-zapowiedz') {
      scene = { ...scene, speakerSlot: 'closeup-center', speakerScale: 0.92 };
    }
    // Ruch kamery nie zastępuje gry postaci w zwykłej rozmowie.
    if (scene.camera === 'micro-shake') scene = { ...scene, camera: 'static' };
    return scene;
  }
  if (original.id === 'krakow-04-bulka' && original.prop?.id === 'bulka-z-serem') {
    return { ...original, armPose: 'hold', prop: { ...original.prop, anchor: 'hand', scale: 0.78, stickerOutline: false } };
  }
  if (original.id === 'krakow-22-pieciozlotowka' && original.camera === 'punch-zoom') {
    return { ...original, camera: 'static' };
  }
  return original;
}
