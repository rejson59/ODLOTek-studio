import type { Emotion } from '../types/studio';

/** Scoped to Monte's two LeBron rigs. Reference: owner-supplied IMf0lUpS_5mCw.png.
 * Vector features remain independent: lids/pupils, brows, nose and speaking lips.
 * Mouth center preserves the original rig anchor for the thrown coin and choking beats.
 */
export const isMonteLeBron = (id: string) => id === 'krakow-lebron' || id === 'krakow-lebron-habit';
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
  const worried=['sad','awkward','sick','panic','shock'].includes(emotion);
  const alarm=['shock','panic','sick'].includes(emotion);
  const stern=['angry','serious','suspicious'].includes(emotion);
  // Thick asymmetric brows and almond eyes; no chad sunglasses or sparkle sticker.
  for(const side of [-1,1]){
    const x=side*.17, raise=alarm?-.035:0;
    ctx.strokeStyle='#211b19';ctx.lineWidth=.038;
    ctx.beginPath();ctx.moveTo(x-.09,-.39+raise+(side<0?.015:0));ctx.quadraticCurveTo(x,-.435+raise+(worried?-.025:0),x+.085,-.40+raise+(stern?side*.04:0));ctx.stroke();
    ctx.lineWidth=.013;
    if(blink){ctx.beginPath();ctx.moveTo(x-.085,-.315);ctx.quadraticCurveTo(x,-.28,x+.085,-.315);ctx.stroke();}
    else {
      const e=alarm?.055:.031;
      path('#fbf5e9',()=>{ctx.moveTo(x-.085,-.31);ctx.quadraticCurveTo(x,-.31-e*1.4,x+.08,-.32);ctx.quadraticCurveTo(x,-.31+e,x-.085,-.31);});
      const gx=Math.max(-1,Math.min(1,gaze?.x??-.12))*.024,gy=Math.max(-1,Math.min(1,gaze?.y??0))*.015;
      ctx.fillStyle='#201c1a';ctx.beginPath();ctx.ellipse(x+gx,-.318+gy,.026,alarm?.04:.031,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff9ee';ctx.beginPath();ctx.arc(x+gx-.009,-.33+gy,.008,0,Math.PI*2);ctx.fill();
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
  if(o>.07 || alarm){
    const h=Math.max(alarm?.05:.012,o*.10),w=alarm?.07:.135;
    path('#231519',()=>{ctx.ellipse(0,.012,w,h,0,0,Math.PI*2);});
    if(!alarm && o>.2){ctx.save();ctx.beginPath();ctx.ellipse(0,.012,w,h,0,0,Math.PI*2);ctx.clip();ctx.fillStyle='#f6e8cf';ctx.fillRect(-w,-h*.7,w*2,h*.35);ctx.fillStyle='#a75c55';ctx.beginPath();ctx.ellipse(0,h*.8,w*.55,h*.3,0,0,Math.PI*2);ctx.fill();ctx.restore();}
  }else{
    path('#a37456',()=>{ctx.moveTo(-.16,0);ctx.quadraticCurveTo(-.05,-.025,0,-.006);ctx.quadraticCurveTo(.08,-.02,.16,-.012);ctx.quadraticCurveTo(.015,.075,-.16,0);});
    ctx.strokeStyle='#36251e';ctx.beginPath();ctx.moveTo(-.16,0);ctx.quadraticCurveTo(0,.018,.16,-.012+(worried?.035:0));ctx.stroke();
  }
  ctx.strokeStyle='#b18159';ctx.lineWidth=.007;ctx.beginPath();ctx.moveTo(-.07,.085);ctx.quadraticCurveTo(0,.11,.08,.08);ctx.stroke();
  ctx.restore();
}
