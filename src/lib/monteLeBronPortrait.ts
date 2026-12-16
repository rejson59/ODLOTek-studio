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
  ctx.scale(u, u * .78);
  ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#231c1a';ctx.lineWidth=.015;
  const path = (fill: string, draw: () => void, stroke = true) => {ctx.beginPath();draw();ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke)ctx.stroke();};
  // Sculpted skull, temples and angular jaw, rather than the old pill-face decal.
  path('#744c31',()=>{ctx.moveTo(-.36,-.40);ctx.bezierCurveTo(-.43,-.72,-.25,-.88,-.02,-.88);ctx.bezierCurveTo(.25,-.91,.40,-.70,.37,-.40);ctx.lineTo(.34,.03);ctx.quadraticCurveTo(.26,.20,0,.23);ctx.quadraticCurveTo(-.27,.19,-.35,.02);});
  path('#68412d',()=>{ctx.moveTo(-.34,-.52);ctx.quadraticCurveTo(-.42,-.60,-.42,-.37);ctx.quadraticCurveTo(-.42,-.24,-.32,-.25);},false);
  path('#855a3a',()=>{ctx.moveTo(-.26,-.66);ctx.quadraticCurveTo(-.08,-.81,.19,-.70);ctx.quadraticCurveTo(.29,-.54,.22,-.35);ctx.quadraticCurveTo(.12,-.22,.04,-.14);ctx.lineTo(-.20,-.20);ctx.quadraticCurveTo(-.35,-.39,-.26,-.66);},false);
  path('#61402e',()=>{ctx.moveTo(.25,-.70);ctx.quadraticCurveTo(.40,-.50,.31,-.14);ctx.lineTo(.20,.01);ctx.lineTo(.13,-.17);ctx.quadraticCurveTo(.34,-.36,.25,-.70);},false);
  // Close-cropped hair and receding temples, visible inside the hood as in the reference.
  path('#211d1c',()=>{ctx.moveTo(-.36,-.42);ctx.quadraticCurveTo(-.42,-.78,-.16,-.87);ctx.quadraticCurveTo(.16,-.99,.34,-.72);ctx.lineTo(.37,-.42);ctx.lineTo(.29,-.58);ctx.lineTo(.26,-.73);ctx.quadraticCurveTo(.06,-.80,-.12,-.75);ctx.lineTo(-.26,-.69);ctx.lineTo(-.29,-.47);});
  ctx.lineWidth=.009;ctx.strokeStyle='#55382c';
  for(const y of [-.64,-.59]){ctx.beginPath();ctx.moveTo(-.15,y);ctx.quadraticCurveTo(-.02,y-.025,.13,y-.035);ctx.stroke();}
  const expression=leBronExpression(emotion);
  const alarm=['shock','panic','sick'].includes(emotion);
  // Thick asymmetric brows and almond eyes; no chad sunglasses or sparkle sticker.
  for(const side of [-1,1]){
    const x=side*.17, raise=expression.brow;
    const tilt=-expression.tilt * side;
    const asymmetry=['ironic','confused','drunk'].includes(emotion) ? side*(emotion==='confused'?.045:.018) : 0;
    ctx.strokeStyle='#211b19';ctx.lineWidth=.038;
    ctx.beginPath();ctx.moveTo(x-.09,-.39+raise-tilt+asymmetry);ctx.quadraticCurveTo(x,-.435+raise+asymmetry,x+.085,-.40+raise+tilt+asymmetry);ctx.stroke();
    ctx.lineWidth=.013;
    if(blink || expression.squint){ctx.beginPath();ctx.moveTo(x-.085,-.315);ctx.quadraticCurveTo(x,emotion==='laugh'?-.35:-.28,x+.085,-.315);ctx.stroke();}
    else {
      const e=.031*expression.lid*(emotion==='confused' && side===1?1.35:1);
      const eyePath=()=>{ctx.moveTo(x-.085,-.31);ctx.quadraticCurveTo(x,-.31-e*1.4,x+.08,-.32);ctx.quadraticCurveTo(x,-.31+e,x-.085,-.31);};
      path('#fbf5e9',eyePath);
      ctx.save();ctx.beginPath();eyePath();ctx.closePath();ctx.clip();
      const gx=Math.max(-1,Math.min(1,gaze?.x??expression.gaze))*.024,gy=Math.max(-1,Math.min(1,gaze?.y??0))*.015;
      ctx.fillStyle='#201c1a';ctx.beginPath();ctx.ellipse(x+gx,-.318+gy,.026,alarm?.04:.031,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff9ee';ctx.beginPath();ctx.arc(x+gx-.009,-.33+gy,.008,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    ctx.strokeStyle='#583827';ctx.lineWidth=.009;ctx.beginPath();ctx.moveTo(x-.07,-.25);ctx.quadraticCurveTo(x,-.22,x+.065,-.255);ctx.stroke();
    // Cheekbone and nasolabial creases.
    ctx.beginPath();ctx.moveTo(side*.24,-.21);ctx.quadraticCurveTo(side*.31,-.16,side*.24,-.035);ctx.stroke();
  }
  ctx.strokeStyle='#38271f';ctx.lineWidth=.014;
  ctx.beginPath();ctx.moveTo(.025,-.34);ctx.quadraticCurveTo(.008,-.23,.075,-.17);ctx.quadraticCurveTo(.11,-.115,.035,-.11);ctx.quadraticCurveTo(-.025,-.08,-.055,-.125);ctx.quadraticCurveTo(-.12,-.105,-.105,-.16);ctx.stroke();
  ctx.lineWidth=.008;ctx.strokeStyle='#b17b50';ctx.beginPath();ctx.moveTo(-.015,-.28);ctx.lineTo(-.03,-.17);ctx.stroke();
  // Full shaped beard wraps the jaw without replacing the mouth with a black wedge.
  ctx.strokeStyle='#221e1b';ctx.lineWidth=.014;
  path('#24201e',()=>{ctx.moveTo(-.34,-.24);ctx.lineTo(-.29,-.09);ctx.quadraticCurveTo(-.24,-.005,-.17,.04);ctx.quadraticCurveTo(0,.14,.18,.04);ctx.quadraticCurveTo(.30,-.05,.33,-.24);ctx.lineTo(.34,.015);ctx.quadraticCurveTo(.29,.22,.04,.29);ctx.quadraticCurveTo(-.21,.27,-.33,.06);});
  // Trimmed mustache with separate left and right lobes.
  path('#29211d',()=>{ctx.moveTo(-.18,-.035);ctx.quadraticCurveTo(-.06,-.115,0,-.06);ctx.quadraticCurveTo(.07,-.12,.18,-.04);ctx.quadraticCurveTo(.06,-.05,0,-.025);ctx.quadraticCurveTo(-.08,-.055,-.18,-.035);});
  const o=Math.max(0,Math.min(1,opening));
  ctx.strokeStyle='#2c211c';ctx.lineWidth=.012;
  if(o>.07 || expression.rest>.05){
    const h=Math.max(expression.rest*.1,o*.10),w=expression.width;
    path('#231519',()=>{ctx.ellipse(0,.012,w,h,0,0,Math.PI*2);});
    if(!alarm && (o>.2 || ['smile','laugh','fake-smile'].includes(emotion))){ctx.save();ctx.beginPath();ctx.ellipse(0,.012,w,h,0,0,Math.PI*2);ctx.clip();ctx.fillStyle='#f6e8cf';ctx.fillRect(-w,-h*.7,w*2,h*.35);ctx.fillStyle='#a75c55';ctx.beginPath();ctx.ellipse(0,h*.8,w*.55,h*.3,0,0,Math.PI*2);ctx.fill();ctx.restore();}
  }else{
    path('#a37456',()=>{ctx.moveTo(-.16,0);ctx.quadraticCurveTo(-.05,-.025,0,-.006);ctx.quadraticCurveTo(.08,-.02,.16,-.012);ctx.quadraticCurveTo(.015,expression.corner*1.5+.025,-.16,0);});
    ctx.strokeStyle='#36251e';ctx.beginPath();ctx.moveTo(-.16,0);ctx.quadraticCurveTo(0,expression.corner,.16,-.012);ctx.stroke();
  }
  ctx.strokeStyle='#b18159';ctx.lineWidth=.007;ctx.beginPath();ctx.moveTo(-.07,.085);ctx.quadraticCurveTo(0,.11,.08,.08);ctx.stroke();
  ctx.restore();
}
