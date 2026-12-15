import type { Scene } from '../types/studio';

export const PATRON_SCENE_ID = 'krakow-18-patron'; // Scene 19 in the studio (07a/07b occupy two slots).
export function patronProgress(time: number, duration: number) {
  return Math.max(0, Math.min(1, time / Math.max(.4, duration)));
}

/** Three visual clauses inside the existing recording; never writes the saved scene. */
export function directPatronScene(scene: Scene, time: number, duration: number): Scene {
  if (scene.id !== PATRON_SCENE_ID) return scene;
  const p = patronProgress(time, duration);
  return { ...scene, camera: 'static', extras: scene.extras.map(ex => {
    if (ex.characterId === 'krakow-lebron-habit') return {
      ...ex, characterId: p < .34 ? 'krakow-lebron' : ex.characterId,
      armPose: p < .34 ? 'rest' : p < .62 ? 'crossed' : 'point',
      emotion: p < .34 ? 'serious' : 'chad',
    };
    if (ex.characterId === 'krakow-gap') return { ...ex, x: .26, emotion: p < .3 ? 'shock' : 'confused', armPose: p < .3 ? 'facepalm' : 'rest' };
    if (ex.characterId === 'krakow-gap-drugi') return { ...ex, x: .74, emotion: p < .62 ? 'shock' : 'serious', armPose: p < .62 ? 'rest' : 'both-up' };
    return ex;
  }) };
}

export function patronHoop(w: number, h: number) {
  return { x: w * .65, y: h * .56, ground: h * .84, unit: Math.min(w, h) };
}

/** A physical portable hoop, not an overlay/particle system. No blur or additive compositing. */
export function drawPatronHoop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, duration: number) {
  if (patronProgress(time, duration) < .62) return;
  const { x, y, ground, unit: u } = patronHoop(w, h);
  ctx.save(); ctx.strokeStyle = '#14212b'; ctx.lineWidth = Math.max(2, u * .006);
  ctx.fillStyle = '#344653';
  ctx.beginPath(); ctx.roundRect(x + u * .025, ground - u * .018, u * .12, u * .025, u * .01); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + u * .08, ground); ctx.lineTo(x + u * .08, y - u * .10); ctx.stroke();
  ctx.fillStyle = '#ecf4f3'; ctx.beginPath(); ctx.roundRect(x - u * .045, y - u * .12, u * .17, u * .11, u * .008); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#bf5035'; ctx.lineWidth = Math.max(2, u * .004);
  ctx.strokeRect(x + u * .005, y - u * .07, u * .06, u * .05);
  ctx.beginPath(); ctx.ellipse(x, y, u * .055, u * .012, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ece9d7'; ctx.lineWidth = Math.max(1, u * .002);
  for (let i = 0; i < 5; i++) {
    const dx = (i - 2) * u * .022;
    ctx.beginPath(); ctx.moveTo(x + dx, y + u * .008); ctx.lineTo(x + dx * .6, y + u * .065); ctx.stroke();
  }
  ctx.restore();
}

/** One free throw, then a hold. The launch anchor is the actual rendered hand. */
export function drawPatronBall(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, duration: number, hand: { x: number; y: number }) {
  const p = patronProgress(time, duration);
  if (p < .62 || p > .97) return;
  const { x: hx, y: hy, unit: u } = patronHoop(w, h);
  const flight = Math.max(0, Math.min(1, (p - .80) / .12));
  const x = hand.x + (hx - hand.x) * flight;
  const y = hand.y + (hy - hand.y) * flight - Math.sin(flight * Math.PI) * u * .20 + Math.max(0, (p - .92) / .05) * u * .10;
  const r = u * .024;
  ctx.save(); ctx.translate(x, y); ctx.rotate(flight * 2.5);
  ctx.fillStyle = '#df8a37'; ctx.strokeStyle = '#39251d'; ctx.lineWidth = Math.max(1.2, u * .003);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, r * .45, r, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}
