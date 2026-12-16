import type { Emotion } from '../types/studio';

/** Scoped to Monte's two LeBron rigs. Reference: owner-supplied IMf0lUpS_5mCw.png.
 * Vector features remain independent: lids/pupils, brows, nose and speaking lips.
 * Mouth center preserves the original rig anchor for the thrown coin and choking beats.
 */
export const isMonteLeBron = (id: string) => id === 'krakow-lebron' || id === 'krakow-lebron-habit';
/** Explicit expression controls: neutral is not a fallback for most editor emotions. */
const expressionTable: Record<Emotion, {brow:number; tilt:number; lid:number; corner:number; width:number; rest:number; gaze:number; squint:boolean}> = {
    chill: {brow:0,tilt:0,lid:1,corner:.012,width:.14,rest:0,gaze:0,squint:false},
    smile: {brow:-.01,tilt:0,lid:.85,corner:.05,width:.18,rest:.22,gaze:0,squint:false},
    deadpan: {brow:.012,tilt:0,lid:.65,corner:0,width:.13,rest:0,gaze:0,squint:false},
    ironic: {brow:-.025,tilt:.025,lid:.75,corner:.028,width:.14,rest:0,gaze:-.3,squint:false},
    serious: {brow:.01,tilt:.025,lid:.8,corner:-.012,width:.13,rest:0,gaze:0,squint:false},
    shock: {brow:-.065,tilt:0,lid:1.9,corner:0,width:.065,rest:.5,gaze:0,squint:false},
    angry: {brow:.035,tilt:.065,lid:.7,corner:-.035,width:.14,rest:0,gaze:0,squint:false},
    laugh: {brow:-.025,tilt:0,lid:.5,corner:.07,width:.19,rest:.75,gaze:0,squint:true},
    sad: {brow:-.02,tilt:-.045,lid:.8,corner:-.055,width:.13,rest:0,gaze:0,squint:false},
    suspicious: {brow:.005,tilt:.04,lid:.45,corner:-.01,width:.115,rest:0,gaze:.65,squint:false},
    panic: {brow:-.08,tilt:-.025,lid:2.1,corner:-.035,width:.105,rest:.7,gaze:0,squint:false},
    chad: {brow:0,tilt:.018,lid:.85,corner:.025,width:.15,rest:0,gaze:-.12,squint:false},
    awkward: {brow:-.035,tilt:-.015,lid:1.15,corner:-.025,width:.105,rest:0,gaze:.4,squint:false},
    sick: {brow:.025,tilt:-.045,lid:.4,corner:-.04,width:.09,rest:.3,gaze:0,squint:true},
    'fake-smile': {brow:-.04,tilt:-.02,lid:1.1,corner:.038,width:.17,rest:.14,gaze:0,squint:false},
    troll: {brow:-.005,tilt:.045,lid:.6,corner:.06,width:.18,rest:0,gaze:.35,squint:false},
    drunk: {brow:.02,tilt:-.025,lid:.5,corner:-.018,width:.14,rest:.16,gaze:-.5,squint:false},
    tired: {brow:.018,tilt:-.012,lid:.25,corner:-.028,width:.12,rest:0,gaze:0,squint:false},
    confused: {brow:-.035,tilt:0,lid:1.25,corner:-.02,width:.1,rest:.1,gaze:.2,squint:false},
  };
export function leBronExpression(emotion: Emotion) {
  return expressionTable[emotion] ?? expressionTable.chill;
}
export function drawMonteLeBronPortrait(ctx: CanvasRenderingContext2D, W: number, H: number, emotion: Emotion, opening: number, blink: boolean, gaze?: {x:number;y:number}) {
  ctx.save();
  const fx = W * .84 * .05;
  const my = -H * .68 + 25;
  ctx.translate(fx, my + (gaze?.y ?? 0) * H * .025);
  // Face coordinates are in head-width units; the mouth stays at local zero.
  const u = W;
  ctx.scale(u, u * .68);
  ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#171717';ctx.lineWidth=.035;
  const path = (fill: string, draw: () => void, stroke = true) => {ctx.beginPath();draw();ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke)ctx.stroke();};
  // One flat skin fill and a bold outline match the simple body, not a shaded portrait.
  path('#744c31',()=>{ctx.moveTo(-.36,-.40);ctx.bezierCurveTo(-.43,-.72,-.25,-.88,-.02,-.88);ctx.bezierCurveTo(.25,-.91,.40,-.70,.37,-.40);ctx.lineTo(.34,.03);ctx.quadraticCurveTo(.26,.20,0,.23);ctx.quadraticCurveTo(-.27,.19,-.35,.02);});
  // Close-cropped hair and receding temples, visible inside the hood as in the reference.
  path('#211d1c',()=>{ctx.moveTo(-.36,-.42);ctx.quadraticCurveTo(-.42,-.78,-.16,-.87);ctx.quadraticCurveTo(.16,-.99,.34,-.72);ctx.lineTo(.37,-.42);ctx.lineTo(.29,-.58);ctx.lineTo(.26,-.73);ctx.quadraticCurveTo(.06,-.80,-.12,-.75);ctx.lineTo(-.26,-.69);ctx.lineTo(-.29,-.47);});
  const expression=leBronExpression(emotion);
  const alarm=['shock','panic','sick'].includes(emotion);
  // Thick asymmetric brows and almond eyes; no chad sunglasses or sparkle sticker.
  for(const side of [-1,1]){
    const x=side*.17, raise=expression.brow;
    const tilt=-expression.tilt * side;
    const asymmetry=['ironic','confused','drunk'].includes(emotion) ? side*(emotion==='confused'?.045:.018) : 0;
    ctx.strokeStyle='#211b19';ctx.lineWidth=.038;
    ctx.beginPath();ctx.moveTo(x-.09,-.39+raise-tilt+asymmetry);ctx.quadraticCurveTo(x,-.435+raise+asymmetry,x+.085,-.40+raise+tilt+asymmetry);ctx.stroke();
    ctx.lineWidth=.024;
    if(blink || expression.squint){ctx.beginPath();ctx.moveTo(x-.085,-.315);ctx.quadraticCurveTo(x,emotion==='laugh'?-.35:-.28,x+.085,-.315);ctx.stroke();}
    else {
      const e=.045*expression.lid*(emotion==='confused' && side===1?1.35:1);
      const eyePath=()=>{ctx.moveTo(x-.085,-.31);ctx.quadraticCurveTo(x,-.31-e*1.4,x+.08,-.32);ctx.quadraticCurveTo(x,-.31+e,x-.085,-.31);};
      path('#fbf5e9',eyePath);
      ctx.save();ctx.beginPath();eyePath();ctx.closePath();ctx.clip();
      const gx=Math.max(-1,Math.min(1,gaze?.x??expression.gaze))*.024,gy=Math.max(-1,Math.min(1,gaze?.y??0))*.015;
      ctx.fillStyle='#201c1a';ctx.beginPath();ctx.ellipse(x+gx,-.318+gy,.026,alarm?.04:.031,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff9ee';ctx.beginPath();ctx.arc(x+gx-.009,-.33+gy,.008,0,Math.PI*2);ctx.fill();ctx.restore();
    }
  }
  // Short graphic nose, with no bridge highlight, cheek creases or portrait shading.
  ctx.strokeStyle='#241e1b';ctx.lineWidth=.025;
  ctx.beginPath();ctx.moveTo(.015,-.27);ctx.quadraticCurveTo(-.055,-.15,.04,-.14);ctx.stroke();
  // Compact beard and moustache: recognisable silhouette, less visual weight.
  ctx.strokeStyle='#171717';ctx.lineWidth=.025;
  path('#24201e',()=>{ctx.moveTo(-.33,-.17);ctx.lineTo(-.26,-.04);ctx.quadraticCurveTo(0,.13,.26,-.04);ctx.lineTo(.32,-.17);ctx.lineTo(.31,.015);ctx.quadraticCurveTo(.22,.20,.015,.22);ctx.quadraticCurveTo(-.22,.20,-.31,.035);});
  path('#24201e',()=>{ctx.moveTo(-.16,-.035);ctx.quadraticCurveTo(-.07,-.09,0,-.05);ctx.quadraticCurveTo(.08,-.09,.16,-.035);ctx.quadraticCurveTo(0,-.015,-.16,-.035);},false);
  const o=Math.max(0,Math.min(1,opening));
  ctx.strokeStyle='#2c211c';ctx.lineWidth=.012;
  if(o>.07 || expression.rest>.05){
    const h=Math.max(expression.rest*.1,o*.10),w=expression.width;
    path('#231519',()=>{ctx.ellipse(0,.012,w,h,0,0,Math.PI*2);});
    if(!alarm && (o>.2 || ['smile','laugh','fake-smile'].includes(emotion))){ctx.save();ctx.beginPath();ctx.ellipse(0,.012,w,h,0,0,Math.PI*2);ctx.clip();ctx.fillStyle='#f6e8cf';ctx.fillRect(-w,-h*.7,w*2,h*.35);ctx.fillStyle='#a75c55';ctx.beginPath();ctx.ellipse(0,h*.8,w*.55,h*.3,0,0,Math.PI*2);ctx.fill();ctx.restore();}
  }else{
    ctx.strokeStyle='#241e1b';ctx.lineWidth=.025;ctx.beginPath();ctx.moveTo(-.15,0);ctx.quadraticCurveTo(0,expression.corner,.15,-.012);ctx.stroke();
  }
  ctx.restore();
}
