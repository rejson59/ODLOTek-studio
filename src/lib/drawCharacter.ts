import { drawMonteLeBronPortrait, drawMonteLeBronHair, isMonteLeBron } from './monteLeBronPortrait';
import { drawPatronHabit } from './patronHabit';
import type { ArmPose, CharacterConfig, Emotion } from '../types/studio';

export interface DrawCharacterOptions {
  x: number;
  y: number;          // anchor near bottom-center of character feet
  scale?: number;     // 1.0 = ~260px tall
  emotion?: Emotion;
  armPose?: ArmPose;
  mouthOpen?: number; // 0..1 lip-sync amplitude
  blink?: boolean;
  /** Locks the eyelids closed for a sleeping or resting cast beat. */
  eyesClosed?: boolean;
  /** Optional directed gaze, normalized in local face coordinates. Omitted preserves existing faces. */
  gaze?: { x: number; y: number };
  /** Quiet astonishment: small round O without tongue or eating/talking shape. */
  surprisedO?: boolean;
  flipX?: boolean;
  isSpeaking?: boolean;
  time?: number;      // seconds (for subtle talk bounce, breathing & boil)
  boilEnabled?: boolean;
  overrideStrokeColor?: string;
  hideArms?: boolean;
  hideFeet?: boolean;
  hideShadow?: boolean;
  phaseOffset?: number;      // offsets idle breathing between multiple characters
  entranceProgress?: number; // 0..1 snappy scene-cut pop-in (default 1 = settled)
  depthBlurPx?: number;      // optional subtle DOF blur for background extras
  dimAmount?: number;        // 0..0.35 subtle atmospheric separation for bg listeners
  /** Additional world-space body rotation in radians; keeps action beats (for example a controlled knockout fall) physically staged. */
  rotation?: number;
  /** Optional custom right-hand local target (in character local coords: origin at feet, top at -250*heightScale) for keyframed actions */
  handTargetOverride?: { lx: number; ly: number; bringFront?: boolean; elbow?: { lx: number; ly: number } };
  /** 0..1 cute puffed cheeks for chewing / stuffing huge sushi! */
  puffCheeks?: number;
  /** Small details used by the creator-directed bus story only. */
  brandedCardboardCrown?: boolean;
  bruisedEye?: boolean;
  /** Bespoke Monte costume; defaults off for every existing character. */
  patronHabit?: boolean;
}

/** Deterministic tiny jitter for 6 FPS hand-drawn boiling-line feel */
function j(seed: number, id: number, amp: number): number {
  if (amp <= 0) return 0;
  const s = Math.sin(seed * 12.9898 + id * 78.233) * 43758.5453;
  return ((s - Math.floor(s)) * 2 - 1) * amp;
}

/** Build main body silhouette path centered horizontally at x=0, bottom at y=0, top around y=-H */
function traceBodyPath(
  ctx: CanvasRenderingContext2D,
  char: CharacterConfig,
  W: number,
  H: number,
  boilSeed: number,
  b: number,
  hideFeet: boolean
) {
  const hw = W / 2;
  const footH = hideFeet ? 0 : 20;
  const notchW = hw * 0.32;

  ctx.beginPath();

  if (char.bodyShape === 'cat-mask') {
    // Iconic minimal silhouette with sharp-rounded ears (homage to clean YouTube mascot avatars)
    const earTop = -H - 32;
    const earDip = -H + 22;
    ctx.moveTo(-hw * 0.96 + j(boilSeed, 1, b), 0);
    ctx.quadraticCurveTo(-hw * 0.92, -H * 0.52, -hw * 0.64 + j(boilSeed, 2, b), earTop);
    ctx.quadraticCurveTo(-hw * 0.42, earTop - 8, -hw * 0.30, earDip);
    ctx.quadraticCurveTo(0, earDip - 14 + j(boilSeed, 3, b), hw * 0.30, earDip);
    ctx.quadraticCurveTo(hw * 0.42, earTop - 8, hw * 0.64 + j(boilSeed, 4, b), earTop);
    ctx.quadraticCurveTo(hw * 0.92, -H * 0.52, hw * 0.96 + j(boilSeed, 5, b), 0);
    if (hideFeet) {
      ctx.lineTo(hw * 0.96, 48);
      ctx.lineTo(-hw * 0.96, 48);
      ctx.closePath();
    } else {
      ctx.quadraticCurveTo(hw * 0.72, 10, notchW, -footH * 0.2);
      ctx.quadraticCurveTo(0, -footH * 1.15, -notchW, -footH * 0.2);
      ctx.quadraticCurveTo(-hw * 0.72, 10, -hw * 0.96, 0);
      ctx.closePath();
    }
    return;
  }

  if (char.bodyShape === 'bird-odlot') {
    // Original ultra-clean ODLOTek silhouette: smooth rounded dome with ONE bold sleek wing-like top tuft/fin
    const topY = -H;
    ctx.moveTo(-hw * 0.95 + j(boilSeed, 1, b), -footH * 0.25);
    ctx.bezierCurveTo(
      -hw * 1.02, -H * 0.48,
      -hw * 0.94, topY + 26,
      -hw * 0.16, topY + 2 + j(boilSeed, 2, b)
    );
    // Sleek minimal forward paper-plane crest / feather tuft
    ctx.quadraticCurveTo(-hw * 0.04, topY - 38, hw * 0.34 + j(boilSeed, 3, b), topY - 26);
    ctx.quadraticCurveTo(hw * 0.22, topY - 2, hw * 0.34, topY + 8);
    ctx.bezierCurveTo(
      hw * 0.96, topY + 28,
      hw * 1.02, -H * 0.48,
      hw * 0.95 + j(boilSeed, 4, b), -footH * 0.25
    );
  } else if (char.bodyShape === 'block') {
    // Confident slightly squared-off rounded rectangle hero
    const r = hw * 0.56;
    const topY = -H;
    ctx.moveTo(-hw + j(boilSeed, 1, b), -footH * 0.2);
    ctx.lineTo(-hw + j(boilSeed, 2, b), topY + r);
    ctx.quadraticCurveTo(-hw, topY, -hw + r, topY + j(boilSeed, 3, b));
    ctx.lineTo(hw - r, topY + j(boilSeed, 4, b));
    ctx.quadraticCurveTo(hw, topY, hw + j(boilSeed, 5, b), topY + r);
    ctx.lineTo(hw + j(boilSeed, 6, b), -footH * 0.2);
  } else if (char.bodyShape === 'egg') {
    // Smooth wide rounded white egg/bloop (classic deadpan comedic proportion!)
    const topY = -H;
    ctx.moveTo(-hw * 0.98 + j(boilSeed, 1, b), -footH * 0.2);
    ctx.bezierCurveTo(
      -hw * 1.08, -H * 0.45,
      -hw * 0.94, topY,
      0 + j(boilSeed, 2, b), topY + j(boilSeed, 3, b)
    );
    ctx.bezierCurveTo(
      hw * 0.94, topY,
      hw * 1.08, -H * 0.45,
      hw * 0.98 + j(boilSeed, 4, b), -footH * 0.2
    );
  } else if (char.bodyShape === 'tall') {
    // Taller sleek chill narrator capsule
    const topY = -H;
    const r = hw * 0.78;
    ctx.moveTo(-hw * 0.9 + j(boilSeed, 1, b), -footH * 0.2);
    ctx.quadraticCurveTo(-hw * 0.96, -H * 0.5, -hw * 0.88, topY + r);
    ctx.bezierCurveTo(-hw * 0.88, topY - 4, hw * 0.88, topY - 4, hw * 0.88, topY + r);
    ctx.quadraticCurveTo(hw * 0.96, -H * 0.5, hw * 0.9 + j(boilSeed, 2, b), -footH * 0.2);
  } else if (char.bodyShape === 'athletic') {
    // Lean V-taper gym-bro silhouette: proportional head + sharp broad upper chest + TRIM narrow waist (NO round belly!)
    const headHW = hw * 0.66;
    const shoulderY = -H * 0.57;
    const waistW = hw * 0.56;
    const chestW = hw * 0.92;
    const topY = -H;
    ctx.moveTo(-waistW, -footH * 0.16);
    ctx.bezierCurveTo(-waistW * 1.02, -H * 0.25, -chestW, shoulderY + 12, -chestW * 0.92, shoulderY + 2);
    ctx.quadraticCurveTo(-chestW * 0.84, shoulderY - 7, -headHW, shoulderY - 2);
    ctx.lineTo(-headHW, topY + headHW * 0.8);
    ctx.bezierCurveTo(-headHW, topY - 2, headHW, topY - 2, headHW, topY + headHW * 0.8);
    ctx.lineTo(headHW, shoulderY - 2);
    ctx.quadraticCurveTo(chestW * 0.84, shoulderY - 7, chestW * 0.92, shoulderY + 2);
    ctx.bezierCurveTo(chestW, shoulderY + 12, waistW * 1.02, -H * 0.25, waistW, -footH * 0.16);
  } else if (char.bodyShape === 'buff') {
    // Classic V-taper powerhouse (Seba / Dres): smaller calm head + broad traps + compact trim waist!
    const headHW = hw * 0.48;
    const shoulderY = -H * 0.62;
    const waistW = hw * 0.55;
    const chestW = hw * 1.04;
    const topY = -H;
    ctx.moveTo(-waistW, -footH * 0.15);
    ctx.bezierCurveTo(-waistW * 1.03, -H * 0.26, -chestW, shoulderY + 14, -chestW * 0.94, shoulderY + 2);
    ctx.quadraticCurveTo(-chestW * 0.82, shoulderY - 11, -headHW, shoulderY - 2);
    ctx.lineTo(-headHW, topY + headHW * 0.85);
    ctx.bezierCurveTo(-headHW, topY - 4, headHW, topY - 4, headHW, topY + headHW * 0.85);
    ctx.lineTo(headHW, shoulderY - 2);
    ctx.quadraticCurveTo(chestW * 0.82, shoulderY - 11, chestW * 0.94, shoulderY + 2);
    ctx.bezierCurveTo(chestW, shoulderY + 14, waistW * 1.03, -H * 0.26, waistW, -footH * 0.15);
  } else {
    // 'pill' — crisp C1-smooth iconic marshmallow/thumb capsule (default ODLOTek hero)
    const topY = -H;
    const r = Math.min(H * 0.42, hw * 0.88);
    ctx.moveTo(-hw * 0.94 + j(boilSeed, 1, b), -footH * 0.2);
    ctx.quadraticCurveTo(-hw * 0.97, -H * 0.5, -hw * 0.94, topY + r);
    ctx.bezierCurveTo(
      -hw * 0.94, topY + r * 0.14,
      -hw * 0.48, topY + j(boilSeed, 2, b),
      0, topY + j(boilSeed, 3, b)
    );
    ctx.bezierCurveTo(
      hw * 0.48, topY + j(boilSeed, 4, b),
      hw * 0.94, topY + r * 0.14,
      hw * 0.94, topY + r
    );
    ctx.quadraticCurveTo(hw * 0.97, -H * 0.5, hw * 0.94 + j(boilSeed, 5, b), -footH * 0.2);
  }

  // Bottom stubby feet curve (super clean iconic notch!)
  if (hideFeet) {
    const bw = char.bodyShape === 'buff' ? hw * 0.55 : char.bodyShape === 'athletic' ? hw * 0.56 : hw * 0.98;
    ctx.lineTo(bw, 52);
    ctx.lineTo(-bw, 52);
    ctx.closePath();
  } else {
    const bw = char.bodyShape === 'buff' ? hw * 0.55 : char.bodyShape === 'athletic' ? hw * 0.56 : hw * 0.94;
    ctx.quadraticCurveTo(bw * 0.88, 12, bw * 0.46, 10);
    ctx.quadraticCurveTo(bw * 0.28, 9, notchW * 0.75, -footH * 0.85);
    ctx.quadraticCurveTo(0, -footH * 1.15, -notchW * 0.75, -footH * 0.85);
    ctx.quadraticCurveTo(-bw * 0.28, 9, -bw * 0.46, 10);
    ctx.quadraticCurveTo(-bw * 0.88, 12, -bw, -footH * 0.2);
    ctx.closePath();
  }
}

/** Draw crisp minimal flat outfit clipped inside the body shape */
function drawOutfit(
  ctx: CanvasRenderingContext2D,
  char: CharacterConfig,
  W: number,
  H: number,
  strokeW: number,
  strokeColor: string
) {
  if (char.outfit === 'none') return;
  const isBuff = char.bodyShape === 'buff';
  const isAthletic = char.bodyShape === 'athletic';
  const collarY = isBuff ? -H * 0.61 : isAthletic ? -H * 0.54 : -H * 0.47;
  const hw = W * 0.75;

  ctx.fillStyle = char.outfitColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeW * 0.78;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (char.outfit === 'tank') {
    // Classic Polish Stary tank top
    ctx.fillRect(-hw, collarY + 12, hw * 2, H);
    ctx.beginPath();
    ctx.moveTo(-W * 0.34, collarY);
    ctx.lineTo(-W * 0.22, collarY + 28);
    ctx.quadraticCurveTo(0, collarY + 46, W * 0.22, collarY + 28);
    ctx.lineTo(W * 0.34, collarY);
    ctx.fillStyle = char.bodyColor;
    ctx.fill();
    ctx.stroke();
    return;
  }

  // Main shirt/hoodie/sweater/suit fill
  ctx.beginPath();
  ctx.moveTo(-hw, collarY + (isBuff ? 0 : 8));
  ctx.quadraticCurveTo(0, collarY + (char.outfit === 'hoodie' ? 22 : 14), hw, collarY + (isBuff ? 0 : 8));
  ctx.lineTo(hw, 40);
  ctx.lineTo(-hw, 40);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (char.outfit === 'hoodie') {
    // Minimal clean hoodie drawstrings + kangaroo pocket curve
    ctx.strokeStyle = char.outfitAccent;
    ctx.lineWidth = Math.max(4, strokeW * 0.38);
    ctx.beginPath();
    ctx.moveTo(-14, collarY + 18);
    ctx.quadraticCurveTo(-17, collarY + 44, -14, collarY + 56);
    ctx.moveTo(14, collarY + 18);
    ctx.quadraticCurveTo(17, collarY + 42, 15, collarY + 52);
    ctx.stroke();

    // Subtle pocket seam
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(3, strokeW * 0.32);
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(-W * 0.26, -34);
    ctx.lineTo(W * 0.26, -34);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (char.outfit === 'suit') {
    // White shirt V + sleek tie
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-26, collarY + 10);
    ctx.lineTo(0, collarY + 62);
    ctx.lineTo(26, collarY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeW * 0.45;
    ctx.stroke();

    // Tie
    ctx.fillStyle = char.outfitAccent;
    ctx.beginPath();
    ctx.moveTo(-9, collarY + 14);
    ctx.lineTo(9, collarY + 14);
    ctx.lineTo(12, collarY + 64);
    ctx.lineTo(0, collarY + 78);
    ctx.lineTo(-12, collarY + 64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (char.outfit === 'tracksuit') {
    // Classic zip line + iconic white shoulder stripes!
    ctx.strokeStyle = char.outfitAccent;
    ctx.lineWidth = Math.max(6, strokeW * 0.62);
    ctx.beginPath();
    ctx.moveTo(-W * 0.56, collarY + 12);
    ctx.quadraticCurveTo(-W * 0.48, -H * 0.3, -W * 0.42, 0);
    ctx.moveTo(W * 0.56, collarY + 12);
    ctx.quadraticCurveTo(W * 0.48, -H * 0.3, W * 0.42, 0);
    ctx.stroke();

    // Zip line center
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(3, strokeW * 0.35);
    ctx.beginPath();
    ctx.moveTo(0, collarY + 15);
    ctx.lineTo(0, -18);
    ctx.stroke();
  } else if (char.outfit === 'sweater') {
    // Clean turtleneck / collar band
    ctx.fillStyle = char.outfitColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeW * 0.55;
    ctx.beginPath();
    ctx.roundRect(-W * 0.34, collarY - 2, W * 0.68, 22, 10);
    ctx.fill();
    ctx.stroke();
  }

  // Clean subtle cartoon chest / pec definition for athletic & buff gym-bro builds (reads "jacked", never chubby!)
  if ((isAthletic || isBuff) && (char.outfit === 'tshirt' || char.outfit === 'tracksuit')) {
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = Math.max(3, strokeW * 0.28);
    ctx.lineCap = 'round';
    const pecY = collarY + (isBuff ? 46 : 42);
    const pecW = W * (isBuff ? 0.32 : 0.27);
    ctx.beginPath();
    ctx.moveTo(-pecW, pecY - 3);
    ctx.quadraticCurveTo(-pecW * 0.45, pecY + 10, -2, pecY + 2);
    ctx.moveTo(2, pecY + 2);
    ctx.quadraticCurveTo(pecW * 0.45, pecY + 10, pecW, pecY - 3);
    ctx.stroke();
    // Subtle vertical sternum + tapered abs hint
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = Math.max(2.2, strokeW * 0.2);
    ctx.beginPath();
    ctx.moveTo(0, collarY + 28);
    ctx.lineTo(0, pecY + 4);
    ctx.stroke();
    ctx.restore();
  }

  // Minimal chest badge (e.g., iconic tiny ODLOTek paper airplane!)
  if (char.badge !== 'none' && char.outfit !== 'suit') {
    const bx = W * 0.22;
    const by = collarY + 46;
    ctx.save();
    ctx.translate(bx, by);
    if (char.badge === 'plane') {
      ctx.fillStyle = char.outfitAccent;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-14, 4);
      ctx.lineTo(15, -9);
      ctx.lineTo(4, 10);
      ctx.lineTo(-3, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (char.badge === 'dot') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(10, 7);
      ctx.lineTo(-10, 7);
      ctx.closePath();
      ctx.fill();
    } else if (char.badge === 'bolt') {
      ctx.fillStyle = char.outfitAccent;
      ctx.beginPath();
      ctx.moveTo(2, -12);
      ctx.lineTo(-8, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-3, 12);
      ctx.lineTo(8, -1);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Draw clean minimal headgear / hair on top of the head */
function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  char: CharacterConfig,
  W: number,
  H: number,
  strokeW: number,
  strokeColor: string,
  flipX = false
) {
  if (char.headgear === 'none') return;
  const isBuff = char.bodyShape === 'buff';
  const isAthletic = char.bodyShape === 'athletic';
  const headW = isBuff ? W * 0.52 : isAthletic ? W * 0.68 : W;
  const hw = headW / 2;
  const topY = -H;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = char.headgearColor;

  switch (char.headgear) {
    case 'tuft': {
      // 3 minimal casual hair flicks (simple & clean)
      ctx.beginPath();
      ctx.moveTo(-16, topY + 6);
      ctx.quadraticCurveTo(-24, topY - 22, -6, topY - 12);
      ctx.moveTo(-2, topY + 2);
      ctx.quadraticCurveTo(2, topY - 28, 16, topY - 10);
      ctx.moveTo(14, topY + 6);
      ctx.quadraticCurveTo(28, topY - 18, 28, topY - 2);
      ctx.stroke();
      break;
    }
    case 'short-neat': {
      // Clean simple swoop hair cap
      ctx.beginPath();
      ctx.moveTo(-hw * 0.9, topY + 46);
      ctx.bezierCurveTo(-hw * 0.95, topY - 18, hw * 0.92, topY - 22, hw * 0.92, topY + 42);
      ctx.quadraticCurveTo(hw * 0.3, topY + 14, -hw * 0.15, topY + 30);
      ctx.quadraticCurveTo(-hw * 0.55, topY + 18, -hw * 0.9, topY + 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'messy': {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.95, topY + 48);
      ctx.lineTo(-hw * 0.8, topY + 4);
      ctx.lineTo(-hw * 0.5, topY - 16);
      ctx.lineTo(-hw * 0.25, topY + 2);
      ctx.lineTo(0, topY - 24);
      ctx.lineTo(hw * 0.28, topY + 2);
      ctx.lineTo(hw * 0.62, topY - 14);
      ctx.lineTo(hw * 0.94, topY + 46);
      ctx.quadraticCurveTo(0, topY + 20, -hw * 0.95, topY + 48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'beanie': {
      // Sleek minimalist streetwear beanie (flat fill + rolled cuff)
      ctx.beginPath();
      ctx.moveTo(-hw * 0.94, topY + 40);
      ctx.bezierCurveTo(-hw * 0.88, topY - 30, hw * 0.88, topY - 30, hw * 0.94, topY + 40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Rolled cuff
      ctx.beginPath();
      ctx.roundRect(-hw * 1.0, topY + 22, headW * 1.0, 26, 13);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'cap': {
      // Iconic BEczKA Szefuncio flat cap with crisp long visor + tiny white highlight!
      ctx.beginPath();
      ctx.moveTo(-hw * 0.96, topY + 42);
      ctx.bezierCurveTo(-hw * 0.94, topY - 26, hw * 0.94, topY - 26, hw * 0.96, topY + 42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny cartoon white shine pill on crown
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(5, strokeW * 0.45);
      ctx.beginPath();
      ctx.moveTo(-hw * 0.56, topY + 8);
      ctx.quadraticCurveTo(-hw * 0.36, topY - 4, -hw * 0.16, topY - 4);
      ctx.stroke();

      // Crisp straight visor extending outward
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 0.95;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.98, topY + 42);
      ctx.lineTo(hw * 1.48, topY + 38);
      ctx.stroke();

      // Optional short cap label (e.g. SZEF / 997) — always rendered un-mirrored!
      if (char.capLabel) {
        ctx.save();
        if (flipX) ctx.scale(-1, 1);
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(headW * 0.18)}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(char.capLabel.slice(0, 10), 0, topY + 22);
        ctx.restore();
      }
      break;
    }
    case 'bob': {
      // Clean comedy bob haircut with generous forehead & cheek clearance so eyebrows and glasses never clip hair!
      ctx.beginPath();
      ctx.moveTo(-hw * 1.15, topY + 112);
      ctx.bezierCurveTo(-hw * 1.26, topY + 10, -hw * 0.94, topY - 30, 0, topY - 28);
      ctx.bezierCurveTo(hw * 0.94, topY - 30, hw * 1.26, topY + 10, hw * 1.15, topY + 112);
      ctx.quadraticCurveTo(hw * 0.90, topY + 114, hw * 0.87, topY + 46);
      ctx.quadraticCurveTo(hw * 0.28, topY + 16, -hw * 0.12, topY + 34);
      ctx.quadraticCurveTo(-hw * 0.60, topY + 16, -hw * 0.87, topY + 46);
      ctx.quadraticCurveTo(-hw * 0.90, topY + 114, -hw * 1.15, topY + 112);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ponytail': {
      // Side ponytail + bangs
      ctx.beginPath();
      ctx.moveTo(-hw * 0.7, topY + 12);
      ctx.bezierCurveTo(-hw * 1.45, topY - 10, -hw * 1.48, topY + 95, -hw * 1.12, topY + 145);
      ctx.quadraticCurveTo(-hw * 0.85, topY + 100, -hw * 0.88, topY + 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Main crown
      ctx.beginPath();
      ctx.moveTo(-hw * 0.96, topY + 52);
      ctx.bezierCurveTo(-hw * 0.98, topY - 22, hw * 0.98, topY - 22, hw * 0.96, topY + 50);
      ctx.quadraticCurveTo(0, topY + 18, -hw * 0.96, topY + 52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'headphones': {
      // Clean podcast/creator headphones around the head!
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 1.2;
      ctx.beginPath();
      ctx.arc(0, topY + hw * 0.86, hw * 1.04, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();
      ctx.strokeStyle = char.headgearColor;
      ctx.lineWidth = strokeW * 0.52;
      ctx.beginPath();
      ctx.arc(0, topY + hw * 0.86, hw * 1.04, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();

      // Ear cups (separate paths so no browser connects subpaths across the head!)
      ctx.fillStyle = char.headgearColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 0.85;
      ctx.beginPath();
      ctx.roundRect(-hw * 1.18, topY + hw * 0.62, 28, 56, 14);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(hw * 1.18 - 28, topY + hw * 0.62, 28, 56, 14);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'hood': {
      // Outer hood rim around face
      ctx.lineWidth = strokeW * 1.05;
      ctx.fillStyle = 'transparent';
      ctx.strokeStyle = char.headgearColor;
      ctx.beginPath();
      ctx.arc(0, topY + hw * 0.95, hw * 1.02, Math.PI * 0.82, Math.PI * 2.18);
      ctx.stroke();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 0.85;
      ctx.beginPath();
      ctx.arc(0, topY + hw * 0.95, hw * 1.09, Math.PI * 0.82, Math.PI * 2.18);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/** Draw expressive ultra-minimalist face (5 marker strokes max!) */
function drawFace(
  ctx: CanvasRenderingContext2D,
  char: CharacterConfig,
  W: number,
  H: number,
  emotion: Emotion,
  mouthOpen: number,
  blink: boolean,
  strokeW: number,
  strokeColor: string,
  time: number,
  puffCheeks = 0,
  gaze?: { x: number; y: number },
  surprisedO = false
) {
  const isBuff = char.bodyShape === 'buff';
  const isAthletic = char.bodyShape === 'athletic';
  const isMask = char.bodyShape === 'cat-mask';
  const faceW = isBuff ? W * 0.48 : isAthletic ? W * 0.62 : W * 0.84;
  // Slightly shifted right so character feels naturally oriented 3/4 (like BEczKA!)
  const fx = isMask ? 0 : faceW * 0.05;
  const fy = isBuff ? -H * 0.80 : isAthletic ? -H * 0.74 : isMask ? -H * 0.48 : -H * 0.68;

  const baseSpread = char.eyeStyle === 'dots-wide' ? faceW * 0.34 : faceW * 0.25;
  const eyeX = baseSpread * char.eyeSpacing;
  const eyeR = (isBuff ? 5.2 : isAthletic ? 6.2 : 6.8) * char.eyeSize;

  ctx.save();
  ctx.translate(fx, fy + (gaze ? gaze.y * H * .025 : 0));
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ---- EYES ----
  const drawOneEye = (cx: number, side: -1 | 1) => {
    if (blink && emotion !== 'shock' && emotion !== 'panic' && emotion !== 'fake-smile' && emotion !== 'sick' && emotion !== 'laugh' && emotion !== 'drunk') {
      ctx.lineWidth = Math.max(4, strokeW * 0.44);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 1.4, 0);
      ctx.lineTo(cx + eyeR * 1.4, 0);
      ctx.stroke();
      return;
    }

    if (gaze && !blink) {
      const r = eyeR * 1.65;
      ctx.fillStyle = '#ffffff'; ctx.lineWidth = Math.max(3, strokeW * .32);
      ctx.beginPath(); ctx.arc(cx, -2, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = strokeColor;
      ctx.beginPath(); ctx.arc(cx + Math.max(-1, Math.min(1, gaze.x)) * eyeR * .8, -2 + Math.max(-1, Math.min(1, gaze.y)) * eyeR * .8, eyeR * .6, 0, Math.PI * 2); ctx.fill();
      return;
    }

    if (emotion === 'sick') {
      // Squeezed tight > < crooked eyes (too much soy sauce!!)
      ctx.lineWidth = Math.max(5, strokeW * 0.48);
      const dir = side === -1 ? 1 : -1;
      const jit = Math.sin(time * 20 + side) * 0.55;
      ctx.beginPath();
      ctx.moveTo(cx - dir * eyeR * 1.5, -eyeR * 1.15 + jit);
      ctx.lineTo(cx + dir * eyeR * 1.1, jit);
      ctx.lineTo(cx - dir * eyeR * 1.5, eyeR * 1.15 + jit);
      ctx.stroke();
      return;
    }

    if (emotion === 'fake-smile') {
      // Relatable awkward "Hide the Pain" polite forced smile — calm tired dot eyes (NOT horror staring!)
      const r = Math.max(4.6, eyeR * 0.96);
      const lidY = -r * 0.42;
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx, 0, r, -0.43, Math.PI + 0.43, false);
      ctx.closePath();
      ctx.fill();
      // Clean calm upper eyelid crease + gentle pushed-up lower cheek line from forcing a smile
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(2.6, strokeW * 0.24);
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.28, lidY);
      ctx.lineTo(cx + r * 1.28, lidY);
      ctx.stroke();
      ctx.lineWidth = Math.max(2.1, strokeW * 0.19);
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.12, r * 1.32);
      ctx.quadraticCurveTo(cx, r * 0.94, cx + r * 1.12, r * 1.32);
      ctx.stroke();
      return;
    }

    if (emotion === 'smile') {
      // Warm friendly genuine wide smile — bright cheerful normal dot eyes with happy soft cheek glow!
      const r = Math.max(5.2, eyeR * 1.08);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 130, 155, 0.26)';
      ctx.beginPath();
      ctx.ellipse(cx + side * 6, r + 11, Math.max(9, r * 1.5), Math.max(4.8, r * 0.72), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx, -1, r, 0, Math.PI * 2);
      ctx.fill();
      // Tiny lively happy eye catchlight speck
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - r * 0.28, -1 - r * 0.3, Math.max(1.5, r * 0.28), 0, Math.PI * 2);
      ctx.fill();
      // Gentle happy lifted lower-lid curve
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(2.2, strokeW * 0.19);
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.05, r * 1.12);
      ctx.quadraticCurveTo(cx, r * 0.72, cx + r * 1.05, r * 1.12);
      ctx.stroke();
      return;
    }

    if (emotion === 'troll') {
      // Scheming Grinch / trollface narrowed squinting glinting eyes!
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = Math.max(4, strokeW * 0.4);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 1.85, 2);
      ctx.quadraticCurveTo(cx, -eyeR * 1.25, cx + eyeR * 1.85, 2);
      ctx.quadraticCurveTo(cx, eyeR * 1.05, cx - eyeR * 1.85, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx + eyeR * 0.55, 1, Math.max(3, eyeR * 0.62), 0, Math.PI * 2);
      ctx.fill();
      // Sneaky lower eye crease
      ctx.lineWidth = Math.max(2.6, strokeW * 0.24);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 1.35, eyeR * 1.25);
      ctx.quadraticCurveTo(cx, eyeR * 1.75, cx + eyeR * 1.35, eyeR * 1.15);
      ctx.stroke();
      return;
    }

    if (emotion === 'laugh') {
      // Two separate inward chevrons above a rotated D; keep a visible gap.
      ctx.lineWidth = Math.max(4.5, strokeW * 0.43);
      const half = Math.min(eyeR * 1.25, eyeX * 0.48);
      const h = eyeR * 1.25;
      ctx.beginPath();
      ctx.moveTo(cx + side * half, -h);
      ctx.lineTo(cx - side * half, 0);
      ctx.lineTo(cx + side * half, h);
      ctx.stroke();
      return;
    }

    if (emotion === 'confused') {
      // The usual solid-dot eyes: uneven sizes and a sideways glance, not a new eye style.
      ctx.beginPath();
      ctx.arc(cx - eyeR * 0.24, side === -1 ? eyeR * 0.12 : -eyeR * 0.08,
        eyeR * (side === -1 ? 0.88 : 1.08), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (emotion === 'tired' || emotion === 'drunk') {
      // The same minimal half-lidded dots for both; expression comes from the mouth.
      const lidY = emotion === 'drunk' && side === 1 ? -eyeR * 0.35 : -eyeR * 0.25;
      ctx.lineWidth = Math.max(3, strokeW * 0.32);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 1.25, lidY);
      ctx.lineTo(cx + eyeR * 1.25, lidY + eyeR * 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, eyeR * 0.48, eyeR * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(2, strokeW * 0.18);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR, eyeR * 1.3);
      ctx.quadraticCurveTo(cx, eyeR * 1.7, cx + eyeR, eyeR * 1.3);
      ctx.stroke();
      return;
    }

    if (emotion === 'shock') {
      // Wide crisp white circle + tiny dead-center pinpoint pupil
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = Math.max(4, strokeW * 0.42);
      ctx.beginPath();
      ctx.arc(cx, -2, eyeR * 2.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx, -2, Math.max(2.6, eyeR * 0.52), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (emotion === 'panic') {
      const jit = Math.sin(time * 48 + side * 3) * 1.6;
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = Math.max(4, strokeW * 0.4);
      ctx.beginPath();
      ctx.arc(cx + jit, -2, eyeR * 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx - jit * 0.5, -2, Math.max(2.3, eyeR * 0.46), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (emotion === 'suspicious') {
      // Dry half-squint lines (¬ _ ¬)
      ctx.lineWidth = Math.max(4.5, strokeW * 0.45);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 1.7, -3);
      ctx.lineTo(cx + eyeR * 1.7, -3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + eyeR * 0.45, 2, eyeR * 0.72, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (emotion === 'awkward') {
      // Side glance dots
      ctx.beginPath();
      ctx.arc(cx + eyeR * 1.1, 1, eyeR * 0.92, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (char.eyeStyle === 'half-lid') {
      ctx.beginPath();
      ctx.arc(cx, 1, eyeR * 1.05, 0, Math.PI);
      ctx.fill();
      ctx.lineWidth = Math.max(4, strokeW * 0.42);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 1.5, 0);
      ctx.lineTo(cx + eyeR * 1.5, 0);
      ctx.stroke();
      return;
    }

    if (char.eyeStyle === 'oval') {
      ctx.beginPath();
      ctx.ellipse(cx, 0, eyeR * 0.9, eyeR * 1.35, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (char.eyeStyle === 'sharp') {
      ctx.lineWidth = Math.max(4.5, strokeW * 0.44);
      ctx.beginPath();
      ctx.arc(cx, 1, eyeR * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - eyeR * 1.4, -eyeR * 0.9);
      ctx.lineTo(cx + eyeR * 1.4, -eyeR * 0.9);
      ctx.stroke();
      return;
    }

    // Default iconic clean solid round dot eye!
    ctx.beginPath();
    ctx.arc(cx, 0, eyeR, 0, Math.PI * 2);
    ctx.fill();
  };

  drawOneEye(-eyeX, -1);
  drawOneEye(eyeX, 1);

  // ---- BROWS (clean dry comedy marker lines; gently lifted when wearing glasses so brows never collide with rims!) ----
  const activeGlasses = emotion === 'chad' ? 'shades' : char.glasses;
  const glassesBrowLift = activeGlasses === 'round' || activeGlasses === 'rect' ? 7 : 0;
  const browY = -eyeR * 2.5 - 4 - glassesBrowLift;
  const drawBrows = () => {
    ctx.strokeStyle = strokeColor;
    const bw = Math.max(5.5, strokeW * 0.56);
    if (emotion === 'confused') {
      // Asymmetric eyebrows: one pinched, the other distinctly raised.
      ctx.lineWidth = bw * 0.72;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 10, browY - 1);
      ctx.quadraticCurveTo(-eyeX, browY + 5, -eyeX + 10, browY - 2);
      ctx.moveTo(eyeX - 10, browY - 7);
      ctx.quadraticCurveTo(eyeX, browY - 19, eyeX + 11, browY - 10);
      ctx.stroke();
      return;
    }
    if (emotion === 'angry') {
      ctx.lineWidth = bw * 1.1;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 10, browY - 4);
      ctx.lineTo(-eyeX * 0.25, browY + 12);
      ctx.moveTo(eyeX + 10, browY - 4);
      ctx.lineTo(eyeX * 0.25, browY + 12);
      ctx.stroke();
      return;
    }
    if (emotion === 'sad') {
      ctx.lineWidth = bw * 0.8;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 10, browY + 8);
      ctx.lineTo(-eyeX * 0.38, browY - 5);
      ctx.moveTo(eyeX + 10, browY + 8);
      ctx.lineTo(eyeX * 0.38, browY - 5);
      ctx.stroke();
      return;
    }
    if (emotion === 'shock' || emotion === 'panic') {
      ctx.lineWidth = bw * 0.72;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 9, browY - 12);
      ctx.quadraticCurveTo(-eyeX, browY - 22, -eyeX + 9, browY - 12);
      ctx.moveTo(eyeX - 9, browY - 12);
      ctx.quadraticCurveTo(eyeX, browY - 22, eyeX + 9, browY - 12);
      ctx.stroke();
      return;
    }
    if (emotion === 'serious') {
      ctx.lineWidth = bw * 1.18;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 6, browY + 5);
      ctx.lineTo(eyeX + 6, browY + 5);
      ctx.stroke();
      // Tiny stress wrinkle line like Szefuncio
      ctx.lineWidth = Math.max(2.5, strokeW * 0.24);
      ctx.beginPath();
      ctx.moveTo(-eyeX * 0.45, browY - 8);
      ctx.lineTo(eyeX * 0.45, browY - 8);
      ctx.stroke();
      return;
    }
    if (emotion === 'ironic') {
      ctx.lineWidth = bw * 0.85;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 10, browY + 2);
      ctx.lineTo(-eyeX + 10, browY + 2);
      ctx.moveTo(eyeX - 10, browY - 6);
      ctx.quadraticCurveTo(eyeX, browY - 14, eyeX + 10, browY - 4);
      ctx.stroke();
      return;
    }
    if (emotion === 'sick') {
      ctx.lineWidth = bw * 0.85;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 11, browY + 6);
      ctx.quadraticCurveTo(-eyeX - 2, browY - 10, -eyeX + 11, browY + 5);
      ctx.moveTo(eyeX - 11, browY + 5);
      ctx.quadraticCurveTo(eyeX + 2, browY - 10, eyeX + 11, browY + 6);
      ctx.stroke();
      return;
    }
    if (emotion === 'fake-smile') {
      // Polite awkward "wszystko super :)" eyebrows — gently angled up toward center, NOT screaming!
      ctx.lineWidth = bw * 0.72;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 11, browY + 2);
      ctx.quadraticCurveTo(-eyeX - 1, browY - 1, -eyeX + 10, browY - 6);
      ctx.moveTo(eyeX + 11, browY + 2);
      ctx.quadraticCurveTo(eyeX + 1, browY - 1, eyeX - 10, browY - 6);
      ctx.stroke();
      return;
    }
    if (emotion === 'smile') {
      // Soft lifted cheerful brows
      ctx.lineWidth = bw * 0.74;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 10, browY - 1);
      ctx.quadraticCurveTo(-eyeX, browY - 9, -eyeX + 10, browY - 2);
      ctx.moveTo(eyeX - 10, browY - 2);
      ctx.quadraticCurveTo(eyeX, browY - 9, eyeX + 10, browY - 1);
      ctx.stroke();
      return;
    }
    if (emotion === 'troll') {
      // Iconic evil Grinch slanted arched brows!
      ctx.lineWidth = bw * 1.05;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 15, browY - 12);
      ctx.quadraticCurveTo(-eyeX - 2, browY - 8, -eyeX * 0.22, browY + 9);
      ctx.moveTo(eyeX + 15, browY - 12);
      ctx.quadraticCurveTo(eyeX + 2, browY - 8, eyeX * 0.22, browY + 9);
      ctx.stroke();
      return;
    }
    if (emotion === 'laugh') return;

    // Default character brow style for chill / deadpan / chad / awkward
    if (char.browStyle === 'none') return;
    if (char.browStyle === 'single-bar') {
      ctx.lineWidth = bw * 1.25;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 4, browY + 4);
      ctx.lineTo(eyeX + 4, browY + 4);
      ctx.stroke();
    } else if (char.browStyle === 'calm-flat') {
      ctx.lineWidth = bw * 0.82;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 9, browY + 2);
      ctx.lineTo(-eyeX + 10, browY + 2);
      ctx.moveTo(eyeX - 10, browY + 2);
      ctx.lineTo(eyeX + 9, browY + 2);
      ctx.stroke();
    } else if (char.browStyle === 'one-raised') {
      ctx.lineWidth = bw * 0.85;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 9, browY + 3);
      ctx.lineTo(-eyeX + 10, browY + 3);
      ctx.moveTo(eyeX - 9, browY - 5);
      ctx.quadraticCurveTo(eyeX, browY - 11, eyeX + 10, browY - 3);
      ctx.stroke();
    } else if (char.browStyle === 'sharp') {
      ctx.lineWidth = bw * 0.88;
      ctx.beginPath();
      ctx.moveTo(-eyeX - 10, browY - 1);
      ctx.lineTo(-eyeX + 9, browY + 5);
      ctx.moveTo(eyeX + 10, browY - 1);
      ctx.lineTo(eyeX - 9, browY + 5);
      ctx.stroke();
    }
  };
  drawBrows();

  // ---- CLEAN CARTOON NOSE (slanted ')' arc or sharp '>' — hidden on rotated 'XD' laugh face for pure meme clarity!) ----
  const noseStrokeW = Math.max(3.6, strokeW * 0.34);
  if (emotion === 'laugh') {
    // Skip nose so '>' '<' (X) sits right on top of big flat-top 'D' like rotated XD!
  } else if (char.noseStyle === 'curve') {
    // Signature sleek diagonal ')' nose between eyes & mouth (sits cleanly above mustache too!)
    const nyTop = char.facialHair === 'mustache' ? -7 : -4;
    const nyBot = char.facialHair === 'mustache' ? 8 : 13;
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = noseStrokeW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, nyTop);
    ctx.quadraticCurveTo(9, (nyTop + nyBot) * 0.52, -1.5, nyBot);
    ctx.stroke();
    ctx.restore();
  } else if (char.noseStyle === 'angled') {
    // Crisp bold slanted cartoon nose (great for Szef / Seba / Policjant!)
    const nyTop = char.facialHair === 'mustache' ? -8 : -5;
    const nyBot = char.facialHair === 'mustache' ? 8 : 13;
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = noseStrokeW * 1.06;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, nyTop);
    ctx.lineTo(10, nyBot - 3);
    ctx.lineTo(-1, nyBot + 1);
    ctx.stroke();
    ctx.restore();
  } else if (char.noseStyle === 'pill') {
    // Legacy BEczKA bar — drawn slightly higher when open mouth speaks, acts as sole mouth on deadpan!
    const nw = isBuff ? 20 : 26;
    const nh = isBuff ? 9 : 11;
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.roundRect(-nw / 2, -nh / 2 + 2, nw, nh, nh / 2);
    ctx.fill();
  } else if (char.noseStyle === 'dash') {
    // Tiny subtle slanted tick nose (no longer horizontal double-mouth!)
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(3.4, strokeW * 0.31);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1, -1);
    ctx.quadraticCurveTo(5, 4, 0, 9);
    ctx.stroke();
    ctx.restore();
  }

  // ---- FACIAL HAIR (Stubble / Mustache / Beard) ----
  const hasRealNose = char.noseStyle === 'curve' || char.noseStyle === 'angled';
  const mouthY = hasRealNose ? 25 : char.noseStyle === 'none' ? 16 : 22;
  if (char.facialHair === 'mustache') {
    const musY = hasRealNose ? mouthY - 5 : mouthY - 2;
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.moveTo(-27, musY + 1);
    ctx.quadraticCurveTo(-13, musY - 12, 0, musY - 6);
    ctx.quadraticCurveTo(13, musY - 12, 27, musY + 1);
    ctx.quadraticCurveTo(13, musY + 5, 0, musY + 1);
    ctx.quadraticCurveTo(-13, musY + 5, -27, musY + 1);
    ctx.closePath();
    ctx.fill();
  } else if (char.facialHair === 'stubble') {
    ctx.fillStyle = strokeColor;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 11, faceW * 0.27, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (char.facialHair === 'beard') {
    // Broda „chad”: jeden kształt oparty na ŻUCHWIE — prosty bok policzka,
    // ostry kąt żuchwy i szpic brody. Wcześniej był miękki półksiężyc plus
    // bokobrody sięgające soczewek okularów, więc broda zlewała się z oczami
    // i szkłami w jedną czarną masę (zgłoszenie właściciela), a dolna część
    // twarzy była po prostu czarna — bez linii żuchwy.
    //
    // Górna krawędź trzyma się PONIŻEJ soczewek (dolna krawędź szkła to +11,
    // przy `gh = 24`), a przy ustach wchodzi w wąs: dzięki temu między okiem
    // a brodą zawsze zostaje pas skóry.
    // Broda obejmuje CAŁĄ żuchwę (sięga prawie do krawędzi twarzy) — mniejsza
    // łata wisiała na środku twarzy jak naklejka i żadnej żuchwy z niej nie było.
    const topW = faceW * 0.3;
    const jawW = faceW * 0.46;
    const chinW = faceW * 0.2;
    // Górna krawędź brody leży pod nosem (nos kończy się na 14, soczewki
    // okularów na ~9) — dzięki temu między okiem a brodą zawsze widać skórę.
    const jawTopY = Math.max(16, mouthY - 9);
    // Kąt żuchwy wysoko, potem prosta do płaskiego podbródka — to daje
    // „ostrą” żuchwę. Broda schodzi nisko, bo te postacie nie mają szyi:
    // dolna krawędź brody jest jedyną linią żuchwy, jaką widać.
    const jawCornerY = mouthY + 18;
    const chinY = mouthY + 34;
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    // Wąs i boki: od linii wąsa broda ROZSZERZA się do kąta żuchwy, a potem
    // idzie prostą do płaskiego podbródka. Kąt + płaski podbródek = czytelna
    // ostra żuchwa; wcześniej był szpic, który czytał się jak koźla bródka.
    ctx.moveTo(-topW, jawTopY);
    ctx.lineTo(-jawW, jawCornerY);
    ctx.lineTo(-chinW, chinY);
    ctx.lineTo(chinW, chinY);
    ctx.lineTo(jawW, jawCornerY);
    ctx.lineTo(topW, jawTopY);
    // Górna krawędź wąsa — płasko pod nosem.
    ctx.quadraticCurveTo(topW * 0.5, jawTopY + 3, 0, jawTopY + 1);
    ctx.quadraticCurveTo(-topW * 0.5, jawTopY + 3, -topW, jawTopY);
    ctx.closePath();
    ctx.fill();
    // Cień szyi pod brodą: bez niego twarz i tors to jedna brązowa plama i
    // żuchwa nie ma się o co oprzeć. Delikatne przyciemnienie (alpha), żeby
    // nie zmieniać koloru skóry.
    ctx.save();
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(-chinW * 1.16, chinY - 6);
    ctx.lineTo(chinW * 1.16, chinY - 6);
    ctx.quadraticCurveTo(chinW * 1.5, chinY + 30, chinW * 0.9, chinY + 40);
    ctx.lineTo(-chinW * 0.9, chinY + 40);
    ctx.quadraticCurveTo(-chinW * 1.5, chinY + 30, -chinW * 1.16, chinY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---- GLASSES / SHADES (including auto-shades for 'chad'! Always separate beginPath per lens to avoid chord line artifacts!) ----
  if (activeGlasses !== 'none') {
    ctx.save();
    const gw = eyeX * 0.92;
    // Brodaty bohater ma niżej linię wąsa, więc szkła są płytsze — przy 24
    // dolna krawędź soczewki (11) wchodziła w wąs i broda zlewała się
    // z okularami w jedną czarną plamę.
    const gh = activeGlasses === 'shades' ? (char.facialHair === 'beard' ? 19 : 24) : 25;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(3.6, strokeW * (activeGlasses === 'shades' ? 0.38 : 0.31));

    if (activeGlasses === 'shades') {
      ctx.fillStyle = '#0d0f14';
      for (const sx of [-eyeX, eyeX]) {
        ctx.beginPath();
        ctx.roundRect(sx - gw * 0.62, -gh * 0.54, gw * 1.24, gh, 6);
        ctx.fill();
        ctx.stroke();
      }
      // Sleek white diagonal glint
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-eyeX - gw * 0.3, -gh * 0.28);
      ctx.lineTo(-eyeX - gw * 0.05, gh * 0.24);
      ctx.moveTo(eyeX - gw * 0.3, -gh * 0.28);
      ctx.lineTo(eyeX - gw * 0.05, gh * 0.24);
      ctx.stroke();
      // Bridge
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(4.5, strokeW * 0.42);
      ctx.beginPath();
      ctx.moveTo(-eyeX + gw * 0.58, -4);
      ctx.lineTo(eyeX - gw * 0.58, -4);
      ctx.stroke();
    } else if (activeGlasses === 'round') {
      const r = Math.min(gh * 0.64, eyeX * 0.52);
      for (const sx of [-eyeX, eyeX]) {
        // Soft tinted glass fill
        ctx.fillStyle = 'rgba(220, 242, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(sx, 0, r, 0, Math.PI * 2);
        ctx.fill();
        // Tiny crisp diagonal glass glint tucked cleanly in top-left corner (clear of eye dot!)
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.lineWidth = Math.max(2, strokeW * 0.17);
        ctx.beginPath();
        ctx.moveTo(sx - r * 0.54, -r * 0.16);
        ctx.lineTo(sx - r * 0.16, -r * 0.56);
        ctx.stroke();
        ctx.restore();
        // Clean individual circular frame stroke (NO chord line across right eye!)
        ctx.strokeStyle = strokeColor;
        ctx.beginPath();
        ctx.arc(sx, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Gentle arched nose bridge
      if (eyeX - r > 1) {
        ctx.beginPath();
        ctx.moveTo(-eyeX + r, -1);
        ctx.quadraticCurveTo(0, -6.5, eyeX - r, -1);
        ctx.stroke();
      }
    } else if (activeGlasses === 'rect') {
      const rw = Math.min(gw * 1.08, eyeX * 1.12);
      for (const sx of [-eyeX, eyeX]) {
        ctx.fillStyle = 'rgba(220, 242, 255, 0.24)';
        ctx.beginPath();
        ctx.roundRect(sx - rw * 0.5, -gh * 0.48, rw, gh * 0.96, 5);
        ctx.fill();
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = Math.max(2, strokeW * 0.16);
        ctx.beginPath();
        ctx.moveTo(sx - rw * 0.34, -gh * 0.26);
        ctx.lineTo(sx - rw * 0.14, gh * 0.12);
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = strokeColor;
        ctx.beginPath();
        ctx.roundRect(sx - rw * 0.5, -gh * 0.48, rw, gh * 0.96, 5);
        ctx.stroke();
      }
      if (eyeX - rw * 0.5 > 1) {
        ctx.beginPath();
        ctx.moveTo(-eyeX + rw * 0.5, -2);
        ctx.quadraticCurveTo(0, -5.5, eyeX - rw * 0.5, -2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---- MOUTH + AUTOMATIC 4-STAGE LIP-SYNC ----
  const my = char.facialHair === 'mustache' ? mouthY + 9 : mouthY;
  // Usta na brodzie rysujemy kolorem twarzy (nie bielą!): biała kreska na
  // czarnej brodzie czytała się jak wielki uśmiech — błąd zgłoszony przez właściciela.
  const mStroke = char.facialHair === 'beard' ? char.bodyColor : strokeColor;
  ctx.strokeStyle = mStroke;
  ctx.fillStyle = mStroke;
  ctx.lineWidth = Math.max(4.5, strokeW * 0.42);

  if (emotion === 'fake-smile') {
    // Forced, stiff, overly-wide polite smile ("Hide the Pain") — opens into a slim tense grin when speaking!
    const fw = 27 + mouthOpen * 4;
    ctx.strokeStyle = mStroke;
    if (mouthOpen > 0.18) {
      const fh = 5 + mouthOpen * 8.5;
      const traceForced = () => {
        ctx.beginPath();
        ctx.moveTo(-fw, my - 1);
        ctx.quadraticCurveTo(0, my + 7, fw, my - 1);
        ctx.quadraticCurveTo(0, my + 7 + fh, -fw, my - 1);
        ctx.closePath();
      };
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = Math.max(3.6, strokeW * 0.34);
      traceForced();
      ctx.fill();
      traceForced();
      ctx.stroke();
    } else {
      ctx.lineWidth = Math.max(4, strokeW * 0.38);
      ctx.beginPath();
      ctx.moveTo(-fw, my - 1);
      ctx.quadraticCurveTo(0, my + 12.5, fw, my - 1);
      ctx.stroke();
    }
    // Tight awkward corner dimple ticks showing the smile is forced
    ctx.lineWidth = Math.max(2.8, strokeW * 0.25);
    ctx.beginPath();
    ctx.moveTo(-fw - 3, my - 5.5);
    ctx.quadraticCurveTo(-fw - 1, my - 0.5, -fw - 2.5, my + 4.5);
    ctx.moveTo(fw + 3, my - 5.5);
    ctx.quadraticCurveTo(fw + 1, my - 0.5, fw + 2.5, my + 4.5);
    ctx.stroke();
  } else if (emotion === 'troll' && mouthOpen <= 0.35) {
    // Wicked ear-to-ear Grinch / trollface smirk!
    const wGrin = 36 + mouthOpen * 10;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(4, strokeW * 0.38);
    ctx.beginPath();
    ctx.moveTo(-wGrin, my - 4);
    ctx.quadraticCurveTo(0, my + 12, wGrin, my - 10);
    ctx.quadraticCurveTo(0, my + 24 + mouthOpen * 14, -wGrin, my - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cheek smirk ticks
    ctx.lineWidth = Math.max(3, strokeW * 0.26);
    ctx.beginPath();
    ctx.moveTo(-wGrin - 4, my - 9);
    ctx.lineTo(-wGrin + 2, my + 1);
    ctx.moveTo(wGrin + 4, my - 15);
    ctx.lineTo(wGrin - 2, my - 5);
    ctx.stroke();
  } else if (surprisedO) {
    ctx.fillStyle = '#18131a';
    ctx.strokeStyle = mStroke;
    ctx.lineWidth = Math.max(3.4, strokeW * .3);
    ctx.beginPath(); ctx.ellipse(0, my + 4, 9, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (mouthOpen > 0.14) {
    // Talking mouth synced to real voice amplitude!
    // IMPORTANT: ctx.save()/ctx.restore() does NOT restore the Canvas 2D current path —
    // always re-trace the mouth outline BEFORE ctx.stroke() so clipped inner tongue shapes never get stroked outside!
    const mw = 11 + mouthOpen * (emotion === 'angry' || emotion === 'shock' || emotion === 'panic' ? 19 : 12);
    const mh = 5 + mouthOpen * (emotion === 'angry' || emotion === 'shock' || emotion === 'laugh' ? 22 : 14);
    ctx.fillStyle = '#18131a';
    ctx.strokeStyle = mStroke;
    ctx.lineWidth = Math.max(4, strokeW * 0.36);

    const traceTalkingMouth = () => {
      ctx.beginPath();
      if (emotion === 'angry' || emotion === 'panic' || emotion === 'sick') {
        if (emotion === 'sick') {
          // Wavy strained grimacing mouth while screaming about salty soy sauce!
          ctx.moveTo(-mw * 1.12, my - mh * 0.15);
          ctx.quadraticCurveTo(-mw * 0.45, my - mh * 0.65, 0, my - mh * 0.25);
          ctx.quadraticCurveTo(mw * 0.45, my - mh * 0.65, mw * 1.12, my - mh * 0.15);
          ctx.quadraticCurveTo(mw * 0.9, my + mh * 0.9, 0, my + mh * 0.68);
          ctx.quadraticCurveTo(-mw * 0.9, my + mh * 0.9, -mw * 1.12, my - mh * 0.15);
          ctx.closePath();
        } else {
          ctx.roundRect(-mw, my - mh * 0.45, mw * 2, mh * 1.15, Math.min(mw, mh) * 0.42);
        }
      } else if (emotion === 'laugh') {
        // Big bold sideways 'D' completing rotated 'XD' while speaking!
        const dxW = Math.max(24, eyeX * 0.98 + mouthOpen * 6);
        const dxH = 21 + mouthOpen * 12;
        const dyTop = my - 7;
        ctx.moveTo(-dxW, dyTop);
        ctx.lineTo(dxW, dyTop);
        ctx.bezierCurveTo(dxW * 1.05, dyTop + dxH * 1.34, -dxW * 1.05, dyTop + dxH * 1.34, -dxW, dyTop);
        ctx.closePath();
      } else if (emotion === 'smile') {
        // Warm friendly wide open D-smile while speaking (softer, upturned corners, distinct from XD!)
        const sw = 21 + mouthOpen * 6;
        const sh = 10 + mouthOpen * 11;
        const sy = my - 4;
        ctx.moveTo(-sw, sy);
        ctx.quadraticCurveTo(0, sy + 5.5, sw, sy);
        ctx.bezierCurveTo(sw * 0.92, sy + sh * 1.38, -sw * 0.92, sy + sh * 1.38, -sw, sy);
        ctx.closePath();
      } else {
        ctx.ellipse(0, my + mh * 0.22, mw, mh * 0.72, 0, 0, Math.PI * 2);
      }
    };

    traceTalkingMouth();
    ctx.fill();
    if (emotion === 'laugh') {
      // Pure meme 'XD' grin: crisp white top teeth band + warm tongue curve clipped inside sideways 'D'
      const dxW = Math.max(24, eyeX * 0.98 + mouthOpen * 6);
      const dxH = 21 + mouthOpen * 12;
      const dyTop = my - 7;
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-dxW, dyTop, dxW * 2, Math.max(5.5, dxH * 0.27));
      ctx.fillStyle = '#e04f5f';
      ctx.beginPath();
      ctx.ellipse(0, dyTop + dxH * 0.94, dxW * 0.56, dxH * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (emotion === 'smile') {
      const sw = 21 + mouthOpen * 6;
      const sh = 10 + mouthOpen * 11;
      const sy = my - 4;
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-sw, sy, sw * 2, Math.max(4.5, sh * 0.34));
      if (sh > 13) {
        ctx.fillStyle = '#e05f70';
        ctx.beginPath();
        ctx.ellipse(0, sy + sh * 0.98, sw * 0.48, sh * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (mouthOpen > 0.52 && mh > 12) {
      // Subtle dark-red tongue flash cleanly clipped inside the mouth (never stroked outside!)
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#e04f5f';
      ctx.beginPath();
      ctx.ellipse(0, my + mh * 0.88, mw * 0.62, mh * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    traceTalkingMouth();
    ctx.stroke();
  } else {
    // Resting emotion mouth (razor clean!)
    ctx.beginPath();
    switch (emotion) {
      case 'deadpan':
        if (char.noseStyle === 'pill') {
          // Pure iconic minimalist • ▬ • — NO second mouth line below the bar!
          break;
        }
        ctx.moveTo(-14, my);
        ctx.lineTo(14, my);
        ctx.stroke();
        break;
      case 'tired':
        ctx.moveTo(-11, my + 3); ctx.quadraticCurveTo(0, my, 11, my + 3); ctx.stroke();
        break;
      case 'confused':
        ctx.moveTo(-14, my + 2);
        ctx.quadraticCurveTo(-8, my - 5, -1, my + 1);
        ctx.quadraticCurveTo(6, my + 7, 14, my);
        ctx.stroke();
        break;
      case 'drunk':
        ctx.moveTo(-13, my + 1);
        ctx.quadraticCurveTo(0, my + 8, 14, my + 3);
        ctx.stroke();
        break;
      case 'chill':
        ctx.moveTo(-12, my - 1);
        ctx.quadraticCurveTo(0, my + 9, 12, my - 1);
        ctx.stroke();
        break;
      case 'ironic':
      case 'chad':
        ctx.moveTo(-11, my + 2);
        ctx.quadraticCurveTo(4, my + 8, 16, my - 4);
        ctx.stroke();
        break;
      case 'serious':
      case 'suspicious':
        ctx.moveTo(-13, my + 2);
        ctx.lineTo(13, my + 1);
        ctx.stroke();
        break;
      case 'sad':
        ctx.moveTo(-12, my + 7);
        ctx.quadraticCurveTo(0, my - 4, 12, my + 7);
        ctx.stroke();
        break;
      case 'angry':
        ctx.moveTo(-15, my + 7);
        ctx.quadraticCurveTo(0, my - 7, 15, my + 7);
        ctx.stroke();
        break;
      case 'shock':
        ctx.fillStyle = '#18131a';
        ctx.ellipse(0, my + 6, 9, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'panic':
        ctx.moveTo(-15, my + 5);
        ctx.quadraticCurveTo(-7, my - 2, 0, my + 5);
        ctx.quadraticCurveTo(7, my + 12, 15, my + 5);
        ctx.stroke();
        break;
      case 'awkward':
        ctx.moveTo(-13, my + 3);
        ctx.quadraticCurveTo(-4, my + 6, 4, my);
        ctx.quadraticCurveTo(10, my - 2, 14, my + 3);
        ctx.stroke();
        break;
      case 'smile': {
        // Warm, natural, genuine wide open D-smile (:D) — clearly softer than mega-laugh XD!
        const sw = 23;
        const sh = 14.5;
        const sy = my - 4;
        const traceSmile = () => {
          ctx.beginPath();
          ctx.moveTo(-sw, sy);
          ctx.quadraticCurveTo(0, sy + 5.5, sw, sy);
          ctx.bezierCurveTo(sw * 0.9, sy + sh * 1.38, -sw * 0.9, sy + sh * 1.38, -sw, sy);
          ctx.closePath();
        };
        ctx.fillStyle = '#18131a';
        ctx.lineWidth = Math.max(4.2, strokeW * 0.38);
        traceSmile();
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-sw, sy, sw * 2, 5.8);
        ctx.fillStyle = '#e05f70';
        ctx.beginPath();
        ctx.ellipse(0, sy + sh * 0.98, sw * 0.46, sh * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        traceSmile();
        ctx.stroke();
        break;
      }
      case 'laugh': {
        // Resting sideways 'D' completing the iconic rotated 'XD' mega-laugh face!
        const dxW = Math.max(24, eyeX * 0.98);
        const dxH = 24;
        const dyTop = my - 7;
        const traceLaugh = () => {
          ctx.beginPath();
          ctx.moveTo(-dxW, dyTop);
          ctx.lineTo(dxW, dyTop);
          ctx.bezierCurveTo(dxW * 1.05, dyTop + dxH * 1.34, -dxW * 1.05, dyTop + dxH * 1.34, -dxW, dyTop);
          ctx.closePath();
        };
        ctx.fillStyle = '#18131a';
        ctx.lineWidth = Math.max(5, strokeW * 0.44);
        traceLaugh();
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-dxW, dyTop, dxW * 2, 6.4);
        ctx.fillStyle = '#e04f5f';
        ctx.beginPath();
        ctx.ellipse(0, dyTop + dxH * 0.94, dxW * 0.54, dxH * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        traceLaugh();
        ctx.stroke();
        break;
      }
      case 'sick':
        // Crooked nauseous gag wave mouth + puffed cheeks!
        ctx.moveTo(-24, my + 7);
        ctx.quadraticCurveTo(-15, my - 4, -7, my + 6);
        ctx.quadraticCurveTo(1, my + 15, 9, my + 3);
        ctx.quadraticCurveTo(17, my - 6, 25, my + 6);
        ctx.stroke();
        ctx.lineWidth = Math.max(3, strokeW * 0.26);
        ctx.beginPath();
        ctx.arc(-28, my + 6, 7, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(28, my + 6, 7, Math.PI * 0.6, Math.PI * 1.4);
        ctx.stroke();
        break;
    }
  }

  // ---- EMOTION ACCENT OVERLAYS (sweat drop, joy tears, anger vein, tear, sick tint) ----
  if (emotion === 'laugh') {
    // Tiny joyful flying laugh-tear specks at outer corners of 'XD' so mega-laugh unmistakably pops vs normal wide smile!
    const pulse = (Math.sin(time * 9.5) + 1) * 0.5;
    const outerX = Math.min(faceW * 0.41, eyeX + eyeR * 0.65);
    for (const side of [-1, 1] as const) {
      const tx = side * (outerX + 10 + pulse * 4);
      const ty = 2 - pulse * 2;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(side * -0.52);
      ctx.fillStyle = '#38d9ff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.quadraticCurveTo(5.2, 2.5, 0, 6.2);
      ctx.quadraticCurveTo(-5.2, 2.5, 0, -6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  if (emotion === 'fake-smile') {
    // ONE crisp, modest comic bead of sweat on the temple (awkward polite vibe, NOT horror meltdown!)
    const fall = (time * 9) % 10;
    const dx = eyeX + 26;
    const dy = browY - 4 + fall;
    // Kropelka musiała być jaśniejsza: na jasnozielonych/turkusowych tłach
    // wypełnienie #38d9ff zlewało się z tłem i zostawał „pływający” kontur.
    ctx.fillStyle = '#bfe9ff';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(dx, dy - 10);
    ctx.quadraticCurveTo(dx + 7.2, dy + 1.8, dx, dy + 6.8);
    ctx.quadraticCurveTo(dx - 7.2, dy + 1.8, dx, dy - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (emotion === 'sick') {
    // Dark-green nausea gloom bands + animated wavy dizzy fume lines near forehead!
    ctx.strokeStyle = '#2d6a1f';
    ctx.lineWidth = 3.6;
    const waveOff = Math.sin(time * 5.5) * 3;
    for (let i = -2; i <= 2; i++) {
      const lx = i * 16;
      const topShift = (i % 2 === 0 ? waveOff : -waveOff);
      ctx.beginPath();
      ctx.moveTo(lx, browY - 31 + topShift);
      ctx.quadraticCurveTo(lx + (i % 2 === 0 ? 4 : -4), browY - 22, lx, browY - 13);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(116, 198, 56, 0.58)';
    ctx.beginPath();
    ctx.ellipse(-eyeX * 1.15, my - 4, 12, 7, -0.2, 0, Math.PI * 2);
    ctx.ellipse(eyeX * 1.15, my - 4, 12, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (emotion === 'awkward' || emotion === 'panic') {
    const sx = eyeX + 26;
    const sy = browY + (emotion === 'panic' ? Math.sin(time * 8) * 3 : 0);
    ctx.fillStyle = '#bfe9ff';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 14);
    ctx.quadraticCurveTo(sx + 10, sy + 2, sx, sy + 9);
    ctx.quadraticCurveTo(sx - 10, sy + 2, sx, sy - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (emotion === 'angry') {
    // Classic anime/meme anger vein cross
    const vx = eyeX + 22;
    const vy = browY - 12;
    ctx.strokeStyle = '#ff2a2a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(vx - 10, vy - 2);
    ctx.quadraticCurveTo(vx - 2, vy - 2, vx - 2, vy - 10);
    ctx.moveTo(vx + 10, vy - 2);
    ctx.quadraticCurveTo(vx + 2, vy - 2, vx + 2, vy - 10);
    ctx.moveTo(vx - 10, vy + 6);
    ctx.quadraticCurveTo(vx - 2, vy + 6, vx - 2, vy + 14);
    ctx.moveTo(vx + 10, vy + 6);
    ctx.quadraticCurveTo(vx + 2, vy + 6, vx + 2, vy + 14);
    ctx.stroke();
  }

  if (emotion === 'sad') {
    ctx.fillStyle = '#47d7ff';
    ctx.beginPath();
    ctx.ellipse(-eyeX, eyeR + 10, 4.2, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (emotion === 'chad') {
    // Crisp 4-point sparkle near shades
    const px = eyeX + 28;
    const py = browY - 4;
    const pulse = 0.85 + 0.25 * Math.sin(time * 6);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffe600';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const r1 = 15;
      const r2 = 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      else ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * r2, Math.sin(a + Math.PI / 4) * r2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Cute puffed/stuffed cheeks for chewing dipped sushi or cramming giant roll!
  if (puffCheeks > 0.05) {
    const p = Math.min(1, puffCheeks);
    ctx.save();
    const chewPulse = 1 + Math.sin(time * 14) * 0.08 * p;
    for (const side of [-1, 1] as const) {
      const chX = side * (25 + p * 6);
      const chY = my + 3;
      const chR = (9 + p * 7.5) * chewPulse;
      ctx.fillStyle = `rgba(255, 138, 154, ${(0.28 * p).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(chX, chY, chR * 1.12, chR * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(2.8, strokeW * 0.25);
      ctx.beginPath();
      if (side === -1) {
        ctx.arc(chX - chR * 0.12, chY, chR * 0.82, Math.PI * 0.62, Math.PI * 1.38);
      } else {
        ctx.arc(chX + chR * 0.12, chY, chR * 0.82, -Math.PI * 0.38, Math.PI * 0.38);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/** Draw clean minimal chunky cartoon arms (extra-large pumped biceps & deltoids for athletic/buff builds!) */
function drawArms(
  ctx: CanvasRenderingContext2D,
  char: CharacterConfig,
  W: number,
  H: number,
  pose: ArmPose,
  strokeW: number,
  strokeColor: string,
  time: number,
  isSpeaking: boolean,
  mouthOpen = 0,
  handTargetOverride?: { lx: number; ly: number; bringFront?: boolean; elbow?: { lx: number; ly: number } },
  onlySide?: 'left' | 'right'
) {
  if (char.bodyShape === 'cat-mask') return;
  const hw = W / 2;
  const isBuff = char.bodyShape === 'buff';
  const isAthletic = char.bodyShape === 'athletic';
  const isJacked = isBuff || isAthletic;
  const breathArm = Math.sin(time * 2.6) * 2.2;
  const ay = (isBuff ? -H * 0.48 : isAthletic ? -H * 0.46 : -H * 0.36) + breathArm;
  // T-shirt on gym-bro shows bare white muscular forearms below short sleeves!
  const isShortSleeveMuscle = isJacked && (char.outfit === 'tshirt' || char.outfit === 'tank' || char.outfit === 'none');
  const armFill = char.outfit === 'none' || char.outfit === 'tank' ? char.bodyColor : char.outfitColor;
  const talkWiggle = isSpeaking ? Math.sin(time * 10.5) * (2.6 + mouthOpen * 4.5) : Math.sin(time * 2.2) * 1.2;
  const jab = isSpeaking ? mouthOpen * 6 : 0;

  ctx.save();
  ctx.fillStyle = armFill;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeW * 0.88;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const hasSleeves = char.outfit !== 'none' && char.outfit !== 'tank';
  const drawStub = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    cx: number,
    cy: number,
    handR = isBuff ? 17 : isAthletic ? 15 : 11
  ) => {
    const sleeveW = isBuff ? 38 : isAthletic ? 33 : 22;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isJacked) {
      // Clean unified muscular arm contour (NO stacked round "bowling ball" shoulder circles!):
      // Thick pumped upper arm/bicep + angled short-sleeve cuff clipped cleanly to the arm + chunky white fist!
      const sideSign = x1 >= x0 ? 1 : -1;
      const baseFill = isShortSleeveMuscle ? char.bodyColor : armFill;

      // Sample quadratic curve at t=0.32 for natural gentle bicep swell vector
      const ang0 = Math.atan2(cy - y0, cx - x0);
      const nx = -Math.sin(ang0) * (sideSign >= 0 ? -1 : 1);
      const ny = Math.cos(ang0) * (sideSign >= 0 ? -1 : 1);
      const swell = isBuff ? 6.5 : 5;
      const upX = x0 + (cx - x0) * 0.55 + nx * swell;
      const upY = y0 + (cy - y0) * 0.55 + ny * swell;

      // Sample end tangent at t=1 (from control point -> tip) so a subtle thumb aligns cleanly with the forearm!
      const endAng = Math.atan2(y1 - cy, x1 - cx);
      const endDx = Math.cos(endAng);
      const endDy = Math.sin(endAng);
      // Point thumb slightly inward toward torso centerline for natural resting/gesturing silhouette
      const p1x = -endDy;
      const p1y = endDx;
      const toCenter = p1x * -x1 + p1y * (y0 - y1) * 0.15 >= 0 ? 1 : -1;
      const thx = x1 - endDx * 3.5 + p1x * toCenter * (sleeveW * 0.38);
      const thy = y1 - endDy * 3.5 + p1y * toCenter * (sleeveW * 0.38);

      // 1. Unified outer black marker outline (main arm + subtle bicep mass + seamless hand/thumb — ZERO glued-on ball ring!)
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = sleeveW + strokeW * 1.48;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();

      ctx.lineWidth = sleeveW * 1.12 + strokeW * 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(upX, upY);
      ctx.stroke();

      if (isShortSleeveMuscle && handR > 0) {
        // Subtle seamless cartoon thumb bump merged smoothly into bare forearm outline!
        ctx.lineWidth = sleeveW * 0.44 + strokeW * 1.2;
        ctx.beginPath();
        ctx.moveTo(x1 - endDx * 5, y1 - endDy * 5);
        ctx.lineTo(thx, thy);
        ctx.stroke();
      }

      // 2. Unified inner fill (zero dark internal bubble rings or lollipop balls!)
      ctx.strokeStyle = baseFill;
      ctx.lineWidth = sleeveW;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();

      ctx.lineWidth = sleeveW * 1.12;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(upX, upY);
      ctx.stroke();

      if (isShortSleeveMuscle && handR > 0) {
        ctx.strokeStyle = baseFill;
        ctx.lineWidth = sleeveW * 0.44;
        ctx.beginPath();
        ctx.moveTo(x1 - endDx * 5, y1 - endDy * 5);
        ctx.lineTo(thx, thy);
        ctx.stroke();
      }

      // 3. Fitted short-sleeve cuff flowing naturally along upper arm (t-shirt on gym-bro!)
      if (isShortSleeveMuscle && hasSleeves) {
        const slLen = isBuff ? 31 : 27;
        const slW = sleeveW * 0.62;
        const dx = Math.cos(ang0);
        const dy = Math.sin(ang0);
        const px = -dy;
        const py = dx;
        const ex = x0 + dx * slLen;
        const ey = y0 + dy * slLen;

        ctx.fillStyle = char.outfitColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeW * 0.68;
        ctx.beginPath();
        ctx.moveTo(x0 - px * (slW * 1.04), y0 - py * (slW * 1.04));
        ctx.lineTo(ex - px * (slW * 1.08), ey - py * (slW * 1.08));
        ctx.quadraticCurveTo(ex + dx * 4, ey + dy * 4, ex + px * (slW * 1.08), ey + py * (slW * 1.08));
        ctx.lineTo(x0 + px * (slW * 1.04), y0 + py * (slW * 1.04));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Crisp subtle accent stripe right above sleeve hem
        ctx.strokeStyle = char.outfitAccent;
        ctx.lineWidth = Math.max(2.4, strokeW * 0.22);
        const hx = x0 + dx * (slLen - 6);
        const hy = y0 + dy * (slLen - 6);
        ctx.beginPath();
        ctx.moveTo(hx - px * (slW * 0.88), hy - py * (slW * 0.88));
        ctx.quadraticCurveTo(hx + dx * 3, hy + dy * 3, hx + px * (slW * 0.88), hy + py * (slW * 0.88));
        ctx.stroke();
      }

      // 4. White cuff hand ONLY on long-sleeved muscular outfits (e.g. Seba's red hoodie) — NEVER a detached round ball on bare white skin!
      if (!isShortSleeveMuscle && hasSleeves && handR > 0) {
        ctx.save();
        ctx.translate(x1, y1);
        ctx.rotate(endAng);
        ctx.fillStyle = char.bodyColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeW * 0.66;
        ctx.beginPath();
        ctx.roundRect(-handR * 0.72, -handR * 0.82, handR * 1.75, handR * 1.64, handR * 0.72);
        ctx.fill();
        ctx.stroke();
        // Tiny subtle thumb crease
        ctx.lineWidth = Math.max(2, strokeW * 0.2);
        ctx.beginPath();
        ctx.moveTo(0, toCenter * handR * 0.42);
        ctx.lineTo(handR * 0.48, toCenter * handR * 0.28);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // Classic clean double-stroked cartoon noodle arm for regular characters
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = sleeveW + strokeW * 1.72;
    ctx.stroke();
    ctx.strokeStyle = armFill;
    ctx.lineWidth = sleeveW;
    ctx.stroke();
    ctx.restore();

    if (hasSleeves && handR > 0) {
      ctx.fillStyle = char.bodyColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 0.85;
      ctx.beginPath();
      ctx.arc(x1, y1, handR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = armFill;
    }
  };

  // Keyframed custom right-hand animation target (e.g., dipping sushi into soy sauce or stuffing giant roll into mouth!)
  if (handTargetOverride) {
    const shX = isJacked ? hw * 0.78 : hw * 0.82;
    const shY = ay + 2;
    const tx = handTargetOverride.lx;
    const ty = handTargetOverride.ly;
    // Natural outward-and-down elbow bend so the arm arcs smoothly toward face or table!
    // Wołający może podać własny łokieć (np. chwyt wajchy po lewej stronie ciała).
    const elbowX = handTargetOverride.elbow?.lx ?? Math.max(shX, tx) + hw * 0.34;
    const elbowY = handTargetOverride.elbow?.ly ?? Math.max(shY, ty) + (ty < shY ? 18 : 6);
    if (onlySide !== 'right') {
      drawStub(-shX, ay + 8, -hw * (isJacked ? 1.18 : 1.08), ay + 36, -hw * (isJacked ? 1.26 : 1.08), ay + 12);
    }
    if (onlySide !== 'left') {
      drawStub(shX, shY, tx, ty, elbowX, elbowY);
    }
    ctx.restore();
    return;
  }

  if (pose === 'guard') {
    // Compact boxer stance: both fists stay high and close to the cheeks, leaving a clear silhouette at phone size.
    const guardBob = Math.sin(time * (isSpeaking ? 8.5 : 4.2)) * 2.2;
    const shoulderX = hw * (isJacked ? 0.74 : 0.80);
    const fistX = hw * (isJacked ? 0.62 : 0.68);
    const fistY = ay - (isJacked ? 58 : 52) + guardBob;
    drawStub(-shoulderX, ay + 2, -fistX, fistY + 6, -hw * 1.02, ay - 24, isJacked ? 14 : 11);
    drawStub(shoulderX, ay + 2, fistX, fistY, hw * 1.02, ay - 28, isJacked ? 14 : 11);
    ctx.restore();
    return;
  }

  if (pose === 'jab') {
    // One clean, committed straight: rear hand stays in guard while the lead fist reaches into the opponent's space.
    const punchPulse = 0.72 + Math.sin(time * (isSpeaking ? 11 : 7.2)) * 0.05;
    const shoulderX = hw * (isJacked ? 0.76 : 0.82);
    const guardX = hw * (isJacked ? 0.58 : 0.64);
    const guardY = ay - (isJacked ? 53 : 48);
    drawStub(-shoulderX, ay + 3, -guardX, guardY, -hw * 0.96, ay - 26, isJacked ? 14 : 11);
    drawStub(
      shoulderX,
      ay - 2,
      hw * (isJacked ? 1.92 : 1.82) * punchPulse,
      ay - 18,
      hw * 1.30,
      ay - 31,
      isJacked ? 14.5 : 11.5
    );
    ctx.restore();
    return;
  }

  if (pose === 'crossed') {
    // Compact, natural, unmistakable cartoon folded arms ("ręka na rękę"):
    // Tight elbows hug the ribs (never long wide sticks poking past the torso),
    // with clearly stacked forearms, depth shading and curved fingers gripping the opposite upper arm.
    const cy = ay + 15;

    /** Draw a smooth plump closed-finger cartoon hand wrapping softly over the opposite bicep (no spiky claw notches!). */
    const drawGrippingHand = (hx: number, hy: number, angle: number, sc: number, dir: -1 | 1) => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(angle);
      ctx.scale(dir * sc, sc);
      ctx.fillStyle = char.bodyColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = (strokeW * 0.52) / sc;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // Smooth rounded closed mitten hand silhouette (fits Paint/ODLOTek aesthetic cleanly!)
      ctx.beginPath();
      ctx.roundRect(-10, -9.8, 22, 19.6, [8, 9.5, 9.5, 8]);
      ctx.fill();
      ctx.stroke();

      // Two subtle soft inner finger crease lines (NO harsh deep claw cutouts!)
      ctx.lineWidth = Math.max(1.7, (strokeW * 0.19) / sc);
      ctx.beginPath();
      ctx.moveTo(10.2, -3.1);
      ctx.lineTo(2.4, -3.1);
      ctx.moveTo(10.2, 3.3);
      ctx.lineTo(2.8, 3.3);
      ctx.stroke();
      ctx.restore();
    };

    const drawSleeveCap = (sx: number, sy: number, ex: number, ey: number, halfW: number) => {
      const ang = Math.atan2(ey - sy, ex - sx);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const px = -dy;
      const py = dx;
      ctx.save();
      ctx.fillStyle = char.outfitColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 0.62;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - px * halfW, sy - py * halfW);
      ctx.lineTo(ex - px * (halfW * 1.05), ey - py * (halfW * 1.05));
      ctx.quadraticCurveTo(ex + dx * 3.8, ey + dy * 3.8, ex + px * (halfW * 1.05), ey + py * (halfW * 1.05));
      ctx.lineTo(sx + px * halfW, sy + py * halfW);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (isShortSleeveMuscle) {
        const hx = ex - dx * 5.2;
        const hy = ey - dy * 5.2;
        ctx.strokeStyle = char.outfitAccent;
        ctx.lineWidth = Math.max(2.2, strokeW * 0.2);
        ctx.beginPath();
        ctx.moveTo(hx - px * (halfW * 0.84), hy - py * (halfW * 0.84));
        ctx.quadraticCurveTo(hx + dx * 2.5, hy + dy * 2.5, hx + px * (halfW * 0.84), hy + py * (halfW * 0.84));
        ctx.stroke();
      }
      ctx.restore();
    };

    if (isJacked) {
      // Short, tight, snug folded muscular arms hugging the V-taper chest!
      // Elbows stay tight right against the ribs with clear vertical stacking between bottom & top forearms!
      const foreFill = isShortSleeveMuscle ? char.bodyColor : armFill;
      const backFill = isShortSleeveMuscle ? '#cfd9e8' : armFill;
      const shX = hw * (isBuff ? 0.80 : 0.70);
      const elbX = hw * (isBuff ? 0.90 : 0.80);
      const upW = isBuff ? 26.5 : 22.5;
      const fW = isBuff ? 22.5 : 19.5;
      const shY = cy - 18;
      const lElbY = cy + 20; // bottom folded elbow sits clearly lower -> full plump bottom forearm visible!
      const rElbY = cy + 6;  // top folded elbow sits higher -> unmistakable stacked "ręka na rękę"!

      // 1. Subtle soft cast shadow on the shirt behind the folded arms so arms pop in 3D
      ctx.save();
      ctx.strokeStyle = 'rgba(10, 14, 22, 0.25)';
      ctx.lineWidth = fW + strokeW * 0.95;
      ctx.beginPath();
      ctx.moveTo(-elbX + 5, lElbY + 7);
      ctx.quadraticCurveTo(0, lElbY + 10, elbX - 5, lElbY + 5);
      ctx.stroke();
      ctx.restore();

      // 2. BOTH SHORT MUSCULAR UPPER ARMS going snugly down along the sides to tight bent elbows
      for (const side of [-1, 1] as const) {
        const sx = side * shX;
        const ex = side * elbX;
        const ey = side === -1 ? lElbY : rElbY + 3;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = upW + strokeW * 1.28;
        ctx.beginPath();
        ctx.moveTo(sx, shY);
        ctx.quadraticCurveTo(ex + side * 3.5, (shY + ey) * 0.48, ex, ey);
        ctx.stroke();

        ctx.strokeStyle = side === -1 ? backFill : foreFill;
        ctx.lineWidth = upW;
        ctx.stroke();

        if (hasSleeves && isShortSleeveMuscle && side === -1) {
          const tSl = 0.56;
          drawSleeveCap(sx - side * 2, shY - 4, sx + (ex - sx) * tSl + side * 1, shY + (ey - shY) * tSl, upW * 0.62);
        }
      }

      // 3. BOTTOM (UNDER) ARM: continuous bend from LEFT elbow straight across lower chest, TUCKING UNDER right arm!
      const bEndX = hw * (isBuff ? 0.52 : 0.46);
      const bEndY = cy + 18;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = fW + strokeW * 1.28;
      ctx.beginPath();
      ctx.moveTo(-elbX + 1, lElbY);
      ctx.quadraticCurveTo(-hw * 0.08, cy + 23, bEndX, bEndY);
      ctx.stroke();

      ctx.strokeStyle = backFill;
      ctx.lineWidth = fW;
      ctx.stroke();

      // Seamless elbow fill joining left bicep into left lower forearm
      ctx.fillStyle = backFill;
      ctx.beginPath();
      ctx.arc(-elbX + 1, lElbY - 1, fW * 0.49, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner elbow fold tick on left arm (clean, short, never hooks outward!)
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(2.4, strokeW * 0.22);
      ctx.beginPath();
      ctx.moveTo(-elbX + upW * 0.46, lElbY - fW * 0.46);
      ctx.lineTo(-elbX + upW * 0.34, lElbY - fW * 0.05);
      ctx.stroke();

      // Subtle shade where lower forearm tucks under the right elbow
      ctx.save();
      ctx.strokeStyle = 'rgba(14, 18, 28, 0.18)';
      ctx.lineWidth = fW * 0.92;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(hw * 0.16, cy + 20);
      ctx.lineTo(bEndX + 2, bEndY);
      ctx.stroke();
      ctx.restore();

      // Subtle tucked left fingertips peeking cleanly below the right forearm/elbow!
      drawGrippingHand(bEndX + 6, bEndY + 2, 0.14, isBuff ? 0.86 : 0.78, 1);

      // 4. Re-stroke RIGHT outer bicep & elbow over the tucked left fingers so left hand genuinely tucks BEHIND right arm!
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = upW + strokeW * 1.28;
      ctx.beginPath();
      ctx.moveTo(shX + (elbX - shX) * 0.38, shY + (rElbY - shY) * 0.38);
      ctx.lineTo(elbX, rElbY + 3);
      ctx.stroke();
      ctx.strokeStyle = foreFill;
      ctx.lineWidth = upW;
      ctx.stroke();

      // Matching crisp RIGHT short-sleeve cap drawn ON TOP of re-stroked bicep so BOTH shoulders stay 100% symmetrical!
      if (hasSleeves && isShortSleeveMuscle) {
        const tSl = 0.62;
        drawSleeveCap(shX - 2, shY - 4, shX + (elbX - shX) * tSl + 1, shY + (rElbY - shY) * tSl, upW * 0.62);
      }

      // 5. TOP (OVER) ARM: rests squarely ON TOP OF the bottom forearm, sweeping gently up-left with shadow & gripping fingers!
      const fEndX = -hw * (isBuff ? 0.54 : 0.48);
      const fEndY = cy - 4;

      // Soft contact shadow directly on top of bottom forearm showing physical "arm on top of arm" overlap!
      ctx.save();
      ctx.strokeStyle = 'rgba(12, 16, 24, 0.28)';
      ctx.lineWidth = fW + strokeW * 0.42;
      ctx.beginPath();
      ctx.moveTo(elbX - 8, rElbY + 7);
      ctx.quadraticCurveTo(hw * 0.06, cy + 10, fEndX + 10, fEndY + 7);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = fW + strokeW * 1.3;
      ctx.beginPath();
      ctx.moveTo(elbX - 1, rElbY);
      ctx.quadraticCurveTo(hw * 0.06, cy + 3, fEndX, fEndY);
      ctx.stroke();

      ctx.strokeStyle = foreFill;
      ctx.lineWidth = fW;
      ctx.stroke();

      // Seamless elbow fill joining right bicep smoothly into top right forearm
      ctx.fillStyle = foreFill;
      ctx.beginPath();
      ctx.arc(elbX - 1, rElbY - 1, fW * 0.49, 0, Math.PI * 2);
      ctx.fill();

      // If non-bare jacket/hoodie (e.g. Seba red hoodie), give the under-forearm subtle shadow tint so both stacked sleeves pop cleanly!
      if (!isShortSleeveMuscle) {
        ctx.save();
        ctx.strokeStyle = 'rgba(10, 12, 18, 0.18)';
        ctx.lineWidth = fW * 0.86;
        ctx.beginPath();
        ctx.moveTo(-elbX + 4, lElbY + 1);
        ctx.quadraticCurveTo(-hw * 0.08, cy + 23, bEndX - 4, bEndY);
        ctx.stroke();
        ctx.restore();
      }

      // Crisp short inner elbow fold tick on right arm separating upper bicep from crossing forearm
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(2.4, strokeW * 0.22);
      ctx.beginPath();
      ctx.moveTo(elbX - upW * 0.46, rElbY - fW * 0.48);
      ctx.lineTo(elbX - upW * 0.34, rElbY - fW * 0.04);
      ctx.stroke();

      // 6. HERO DETAIL: Right hand with 3 clear curved cartoon fingers wrapping snugly around the front of the LEFT bicep!
      drawGrippingHand(fEndX - 9, fEndY - 1, -0.12, isBuff ? 1.22 : 1.12, -1);

      ctx.restore();
      return;
    }

    // Compact, super-readable stacked folded arms for regular characters (ODLOTek, Policjant, Szef, etc.)!
    const shX = hw * 0.70;
    const elbX = hw * 0.80;
    const fW = 17.5;
    const shY = cy - 14;
    const lElbY = cy + 19;
    const rElbY = cy + 5;

    // 1. Both short snug outer upper arms descending along sides
    for (const side of [-1, 1] as const) {
      const ey = side === -1 ? lElbY : rElbY;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = fW + strokeW * 1.3;
      ctx.beginPath();
      ctx.moveTo(side * shX, shY);
      ctx.lineTo(side * elbX, ey);
      ctx.stroke();
      ctx.strokeStyle = armFill;
      ctx.lineWidth = fW;
      ctx.stroke();
    }

    // 2. Bottom (under) forearm: LEFT elbow -> gently across lower chest, tucked under right elbow
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = fW + strokeW * 1.3;
    ctx.beginPath();
    ctx.moveTo(-elbX + 1, lElbY);
    ctx.quadraticCurveTo(-hw * 0.08, cy + 21, hw * 0.44, cy + 17);
    ctx.stroke();
    ctx.strokeStyle = armFill;
    ctx.lineWidth = fW;
    ctx.stroke();
    // Subtle depth shade on lower folded sleeve
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = fW * 0.9;
    ctx.stroke();
    ctx.restore();

    // Subtle tucked left hand beneath right elbow
    drawGrippingHand(hw * 0.50, cy + 18, 0.14, 0.72, 1);

    // Re-cover right outer arm cap so left hand tucks behind cleanly
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = fW + strokeW * 1.3;
    ctx.beginPath();
    ctx.moveTo(shX + (elbX - shX) * 0.45, shY + (rElbY - shY) * 0.45);
    ctx.lineTo(elbX, rElbY + 2);
    ctx.stroke();
    ctx.strokeStyle = armFill;
    ctx.lineWidth = fW;
    ctx.stroke();

    // 3. Top (over) forearm: RIGHT elbow -> rests ON TOP gently up-left + white scalloped gripping hand!
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = fW + strokeW * 1.32;
    ctx.beginPath();
    ctx.moveTo(elbX - 1, rElbY);
    ctx.quadraticCurveTo(hw * 0.06, cy + 3, -hw * 0.46, cy - 3);
    ctx.stroke();
    ctx.strokeStyle = armFill;
    ctx.lineWidth = fW;
    ctx.stroke();
    // Tiny top-edge sheen so even near-black hoodies clearly show the upper folded arm resting over the lower arm!
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = fW * 0.75;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = armFill;
    ctx.beginPath();
    ctx.arc(elbX - 1, rElbY - 1, fW * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Right hand with 3 cute rounded fingers gripping the left upper arm!
    drawGrippingHand(-hw * 0.54, cy - 3, -0.12, 0.94, -1);

    ctx.restore();
    return;
  }

  if (pose === 'flex' || (char.bodyShape === 'buff' && pose === 'rest')) {
    // Classic huge pumped muscular rounded biceps with sleek fitted short sleeves!
    const drawBic = (side: -1 | 1) => {
      const bicFill = isShortSleeveMuscle ? char.bodyColor : armFill;
      ctx.fillStyle = bicFill;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 0.85;
      ctx.beginPath();
      ctx.moveTo(side * hw * 0.78, ay - 16);
      ctx.bezierCurveTo(side * hw * 1.62, ay - 22, side * hw * 1.58, ay + 54, side * hw * 0.66, ay + 42);
      ctx.quadraticCurveTo(side * hw * 0.48, ay + 20, side * hw * 0.68, ay + 2);
      ctx.fill();
      ctx.stroke();
      // Fitted angled short-sleeve cuff wrapping shoulder cleanly (no floating circle!)
      if (isShortSleeveMuscle && hasSleeves) {
        const sx = side * hw * 0.74;
        const sy = ay - 12;
        const ex = side * hw * 1.12;
        const ey = ay + 6;
        const dx = (ex - sx) / Math.hypot(ex - sx, ey - sy);
        const dy = (ey - sy) / Math.hypot(ex - sx, ey - sy);
        const px = -dy;
        const py = dx;
        const slW = isBuff ? 21 : 18.5;
        ctx.fillStyle = char.outfitColor;
        ctx.lineWidth = strokeW * 0.68;
        ctx.beginPath();
        ctx.moveTo(sx - px * slW, sy - py * slW);
        ctx.lineTo(ex - px * (slW * 1.06), ey - py * (slW * 1.06));
        ctx.quadraticCurveTo(ex + dx * 4, ey + dy * 4, ex + px * (slW * 1.06), ey + py * (slW * 1.06));
        ctx.lineTo(sx + px * slW, sy + py * slW);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Clean clenched cartoon fist (rounded block + tucked thumb — NOT a plain round ball!)
      ctx.save();
      ctx.translate(side * hw * 0.64, ay + 4);
      ctx.scale(side, 1);
      const fw = isBuff ? 16 : 14;
      const fh = isBuff ? 13.5 : 12;
      ctx.fillStyle = char.bodyColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW * 0.64;
      ctx.beginPath();
      ctx.roundRect(-fw, -fh, fw * 2, fh * 2, [9, 10, 9, 8]);
      ctx.fill();
      ctx.stroke();
      // Subtle finger fold lines + curled thumb crossing bottom knuckles
      ctx.lineWidth = Math.max(1.9, strokeW * 0.2);
      ctx.beginPath();
      ctx.moveTo(-fw * 0.32, -fh * 0.72);
      ctx.lineTo(-fw * 0.32, fh * 0.08);
      ctx.moveTo(fw * 0.22, -fh * 0.76);
      ctx.lineTo(fw * 0.22, fh * 0.08);
      ctx.moveTo(-fw * 0.65, fh * 0.16);
      ctx.quadraticCurveTo(0, fh * 0.36, fw * 0.55, fh * 0.05);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = armFill;
    };
    drawBic(-1);
    drawBic(1);
    ctx.restore();
    return;
  }

  if (pose === 'rest') {
    // Clean subtle resting curves with lively rhythmic talk gesture when speaking!
    // Gym-bro athletic stance flares outward powerfully at the biceps so arms look BIG against the slim waist!
    const speakLiftR = isSpeaking ? -Math.abs(Math.sin(time * 7.2)) * (10 + mouthOpen * 14) : 0;
    const speakLiftL = isSpeaking ? -Math.abs(Math.cos(time * 6.4)) * (6 + mouthOpen * 8) : 0;
    const shOff = isAthletic ? 0.80 : 0.86;
    const outX = isAthletic ? 1.32 : 1.12;
    const curveX = isAthletic ? 1.46 : 1.15;
    const dropY = isAthletic ? 46 : 36;
    drawStub(-hw * shOff, ay + 4, -hw * (outX + (isSpeaking ? 0.08 : 0)), ay + dropY + speakLiftL, -hw * curveX, ay + 12 + speakLiftL * 0.4);
    drawStub(hw * shOff, ay + 4, hw * (outX + (isSpeaking ? 0.14 : 0)), ay + dropY + speakLiftR, hw * curveX, ay + 12 + speakLiftR * 0.4);
  } else if (pose === 'point') {
    drawStub(-hw * 0.86, ay + 8, -hw * 1.08, ay + 34 - talkWiggle * 0.3, -hw * 1.08, ay + 14);
    drawStub(hw * 0.84, ay, hw * 1.56 + jab * 0.9, ay - 14 + talkWiggle * 0.75, hw * 1.24, ay - 12);
  } else if (pose === 'wave') {
    const waveSwing = Math.sin(time * (isSpeaking ? 11.5 : 6.2)) * 16;
    drawStub(-hw * 0.86, ay + 8, -hw * 1.1, ay + 32, -hw * 1.08, ay + 12);
    drawStub(hw * 0.84, ay - 2, hw * 1.42 + waveSwing * 0.55, ay - 46 + Math.abs(waveSwing) * 0.35, hw * 1.28, ay - 12);
  } else if (pose === 'shrug') {
    const shLift = Math.sin(time * (isSpeaking ? 8.5 : 2.8)) * (isSpeaking ? 7 : 3) + jab * 0.5;
    drawStub(-hw * 0.85, ay, -hw * 1.40, ay - 24 - shLift, -hw * 1.20, ay + 8 - shLift * 0.3);
    drawStub(hw * 0.85, ay, hw * 1.40, ay - 24 - shLift * 0.85, hw * 1.20, ay + 8 - shLift * 0.3);
  } else if (pose === 'both-up') {
    const pump = Math.sin(time * (isSpeaking ? 10.5 : 5.5)) * (isSpeaking ? 5 : 2.5);
    drawStub(-hw * 0.82, ay - 6, -hw * 1.24 - pump * 0.2, ay - 64 + pump, -hw * 1.18, ay - 30, 11.5);
    drawStub(hw * 0.82, ay - 6, hw * 1.24 + pump * 0.2, ay - 64 - pump, hw * 1.18, ay - 30, 11.5);
  } else if (pose === 'thumbs-up') {
    drawStub(-hw * 0.86, ay + 8, -hw * 1.08, ay + 34, -hw * 1.08, ay + 14);
    drawStub(hw * 0.84, ay, hw * 1.34, ay - 40, hw * 1.3, ay + 8);
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(6, strokeW * 0.65);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hw * 1.34, ay - 40); ctx.lineTo(hw * 1.34, ay - 57); ctx.stroke();
    ctx.restore();
  } else if (pose === 'facepalm') {
    // 1. LEFT ARM (drawn behind torso when onlySide==='left', clearly visible slumped/tired resting arm — NEVER missing!)
    if (onlySide !== 'right') {
      const sighDrop = Math.sin(time * 2.1) * 1.8;
      if (isJacked) {
        // Snug muscular resting arm near hip/side so BOTH arms stay 100% visible even in peek-left shots (e.g. su19)!
        drawStub(
          -hw * 0.74,
          ay + 5,
          -hw * 0.98,
          ay + 48 + sighDrop,
          -hw * 1.12,
          ay + 20 + sighDrop * 0.4,
          isBuff ? 15 : 13.5
        );
      } else {
        drawStub(
          -hw * 0.80,
          ay + 8,
          -hw * 1.02,
          ay + 38 + sighDrop,
          -hw * 1.08,
          ay + 18 + sighDrop * 0.4
        );
      }
    }

    // 2. RIGHT FACEPALM ARM (drawn in front of torso & face when onlySide==='right'):
    //    Bent elbow tucked cleanly near right chest + real matching sleeve + expressive open 4-finger palm slapping forehead & eye!
    if (onlySide !== 'left') {
      const rub = Math.sin(time * 3.0) * 2.1;
      const sighY = Math.sin(time * 2.1) * 1.3;
      const faceW = isBuff ? W * 0.48 : isAthletic ? W * 0.62 : W * 0.84;
      const fx = faceW * 0.05;
      const fy = isBuff ? -H * 0.80 : isAthletic ? -H * 0.74 : -H * 0.68;

      // Palm rests RIGHT across the forehead & right eye/brow ridge (leaves far eye peek, nose & mouth hilariously readable!)
      const palmX = fx + faceW * 0.08 + rub;
      const palmY = fy - (isBuff ? 23 : isAthletic ? 25 : 27) + sighY;
      const wristX = palmX + (isJacked ? 8 : 7.5);
      const wristY = palmY + (isJacked ? 14 : 13);

      const shX = hw * (isBuff ? 0.78 : isAthletic ? 0.72 : 0.78);
      const shY = ay + 4;
      // Compact forward-tucked elbow (stays neatly inside character bounds so neighbor characters never hide it!)
      const elbX = hw * (isBuff ? 0.90 : isAthletic ? 0.85 : 0.88);
      const elbY = ay + 12 + sighY * 0.4;
      const armW = isBuff ? 24 : isAthletic ? 21 : 18.5;
      const upperFill = isShortSleeveMuscle ? char.bodyColor : armFill;

      // Subtle soft drop shadow cast by raised arm onto torso/cheek
      ctx.save();
      ctx.strokeStyle = 'rgba(12, 16, 24, 0.19)';
      ctx.lineWidth = armW + strokeW * 0.55;
      ctx.beginPath();
      ctx.moveTo(shX - 2, shY + 4);
      ctx.quadraticCurveTo(elbX - 2, elbY + 5, wristX - 2, wristY + 3);
      ctx.stroke();
      ctx.restore();

      // Continuous clean double-stroked bent arm (shoulder -> bent elbow -> curved smoothly up into wrist under palm!)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = armW + strokeW * 1.3;
      ctx.beginPath();
      ctx.moveTo(shX, shY);
      ctx.lineTo(elbX, elbY);
      ctx.quadraticCurveTo(elbX + hw * 0.03, (elbY + wristY) * 0.54, wristX, wristY);
      ctx.stroke();

      ctx.strokeStyle = upperFill;
      ctx.lineWidth = armW;
      ctx.stroke();

      // Fitted angled short-sleeve cuff for muscular t-shirt characters (drawn cleanly on shoulder over elbow root!)
      if (isShortSleeveMuscle && hasSleeves) {
        const slEx = shX + (elbX - shX) * 0.86;
        const slEy = shY + (elbY - shY) * 0.86;
        const ang = Math.atan2(slEy - shY, slEx - shX);
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const px = -dy;
        const py = dx;
        const halfW = armW * 0.65;
        ctx.fillStyle = char.outfitColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeW * 0.62;
        ctx.beginPath();
        ctx.moveTo(shX - px * halfW - dx * 5, shY - py * halfW - dy * 5);
        ctx.lineTo(slEx - px * (halfW * 1.06), slEy - py * (halfW * 1.06));
        ctx.quadraticCurveTo(slEx + dx * 4, slEy + dy * 4, slEx + px * (halfW * 1.06), slEy + py * (halfW * 1.06));
        ctx.lineTo(shX + px * halfW - dx * 5, shY + py * halfW - dy * 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Crisp accent hem stripe
        const hx = slEx - dx * 5;
        const hy = slEy - dy * 5;
        ctx.strokeStyle = char.outfitAccent;
        ctx.lineWidth = Math.max(2.2, strokeW * 0.2);
        ctx.beginPath();
        ctx.moveTo(hx - px * (halfW * 0.84), hy - py * (halfW * 0.84));
        ctx.quadraticCurveTo(hx + dx * 2.5, hy + dy * 2.5, hx + px * (halfW * 0.84), hy + py * (halfW * 0.84));
        ctx.stroke();
      }

      // Clean, cute, smooth rounded cartoon PALM/MITTEN pressing flat onto forehead & eye (fingers closed together — ZERO spiky claws!)
      const handSc = isBuff ? 1.06 : isAthletic ? 1.10 : 1.16;
      ctx.translate(palmX, palmY);
      ctx.rotate(-0.30);
      ctx.scale(handSc, handSc);

      // Soft contact shadow right behind palm against the face so it reads physically pressed onto the brow!
      ctx.fillStyle = 'rgba(14, 16, 22, 0.18)';
      ctx.beginPath();
      ctx.ellipse(-1.5, 2.5, 19.5, 21.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Smooth plump closed-finger cartoon palm + soft rounded side thumb (authentic Paint/storytime hand!)
      ctx.fillStyle = char.bodyColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = (strokeW * 0.56) / handSc;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      // Left wrist heel -> smooth plump outer side -> gentle rounded dome of closed fingers -> soft right side thumb -> right wrist heel
      ctx.moveTo(-10.5, 15.5);
      ctx.bezierCurveTo(-18.5, 9.0, -19.5, -5.5, -14.5, -14.8);
      ctx.bezierCurveTo(-9.5, -22.5, 6.5, -22.8, 12.8, -14.5);
      ctx.bezierCurveTo(16.2, -9.8, 16.4, -3.5, 15.5, 0.5);
      // Soft cute rounded thumb tucked gently against temple
      ctx.bezierCurveTo(22.2, -0.5, 23.8, 6.8, 17.5, 11.2);
      ctx.bezierCurveTo(14.5, 13.4, 11.8, 16.0, 7.8, 17.6);
      ctx.quadraticCurveTo(-1.0, 20.5, -10.5, 15.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // On bare-skin forearms (e.g. Ziomek), erase the wrist seam line inside the lower heel so forearm flows seamlessly into palm!
      if (isShortSleeveMuscle) {
        ctx.fillStyle = char.bodyColor;
        ctx.beginPath();
        ctx.ellipse(2.5, 15.8, 7.2, 4.6, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft, short, delicate rounded interior finger lines (smooth closed palm — never jagged claws!)
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1.7, (strokeW * 0.18) / handSc);
      ctx.beginPath();
      ctx.moveTo(-6.2, -16.8);
      ctx.quadraticCurveTo(-5.8, -11.2, -5.2, -7.2);
      ctx.moveTo(0.8, -17.6);
      ctx.quadraticCurveTo(1.0, -11.5, 1.0, -6.8);
      ctx.moveTo(7.4, -15.6);
      ctx.quadraticCurveTo(7.2, -10.6, 6.6, -7.0);
      // Gentle tiny curved thumb base fold
      ctx.moveTo(15.2, 1.4);
      ctx.quadraticCurveTo(11.6, 4.8, 10.6, 8.6);
      ctx.stroke();

      ctx.restore();
    }
  } else if (pose === 'hold') {
    drawStub(-hw * 0.86, ay + 8, -hw * 1.08, ay + 34, -hw * 1.08, ay + 12);
    drawStub(hw * 0.82, ay + 4, hw * 1.38 + jab * 0.3, ay - 10 + talkWiggle * 0.55, hw * 1.15, ay + 8);
  }

  ctx.restore();
}

/** Story-safe cardboard crown: no logo, wording, or alcohol-can imagery. */
function drawCardboardCrownAdornment(
  ctx: CanvasRenderingContext2D,
  char: CharacterConfig,
  W: number,
  H: number,
  strokeW: number,
  strokeColor: string,
  branded = false,
  mirrored = false
) {
  if (char.headAdornment !== 'cardboard-crown') return;
  const isBuff = char.bodyShape === 'buff';
  const isAthletic = char.bodyShape === 'athletic';
  const headW = isBuff ? W * 0.52 : isAthletic ? W * 0.68 : W;
  const hw = headW / 2;
  const topY = -H;
  ctx.save();
  ctx.fillStyle = '#c98b4a';
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(4, strokeW * 0.62);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.78, topY + 48);
  ctx.lineTo(-hw * 0.74, topY - 5);
  ctx.lineTo(-hw * 0.36, topY + 20);
  ctx.lineTo(-hw * 0.08, topY - 24);
  ctx.lineTo(hw * 0.22, topY + 17);
  ctx.lineTo(hw * 0.62, topY - 12);
  ctx.lineTo(hw * 0.78, topY + 48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(91, 55, 25, 0.58)';
  ctx.lineWidth = Math.max(2, strokeW * 0.2);
  [-0.48, -0.15, 0.18, 0.49].forEach((ratio) => {
    const x = hw * ratio;
    ctx.beginPath();
    ctx.moveTo(x, topY + 28);
    ctx.lineTo(x + hw * 0.12, topY + 43);
    ctx.stroke();
  });
  if (branded) {
    // Etykieta korony: kartonowy pasek + napis „TYSKIE” + puszka.
    //
    // Poprzednia wersja odwracała oś X **zawsze**, więc postać rysowana bez
    // lustra (np. zbliżenie w `sc-1796836953106`) dostawała napis „EKSIYT” —
    // dokładnie to zgłosił twórca („napis jest odwrócony”). Teraz lustro
    // zdejmujemy tylko wtedy, gdy cała postać jest odbita (`mirrored`).
    ctx.fillStyle = '#eee0bd'; ctx.fillRect(-hw * .48, topY + 18, hw * .96, 24);
    ctx.save();
    if (mirrored) ctx.scale(-1, 1);
    ctx.fillStyle = '#a32128'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px sans-serif';
    // Napis siedzi nad lewą częścią paska, a puszka na prawym końcu — wcześniej
    // stała na „T” i zjadała pierwszą literę („YSKIE”).
    const labelCx = hw * (mirrored ? .02 : .02);
    ctx.fillText('TYSKIE', labelCx, topY + 30, hw * .56);
    const canW = Math.max(9, hw * .14);
    const canX = hw * .34;
    ctx.fillStyle = '#e4e3dc'; ctx.strokeStyle = '#7c3031'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(canX, topY + 21, canW, 17, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b12528'; ctx.fillRect(canX, topY + 27, canW, 5);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * A small, friendly eight-legged tenant for the dedicated spider Short.
 * It deliberately bypasses the human body/outfit pipeline: the readable silhouette is a compact body, eight articulated legs and eyes.
 */
function drawSpiderCharacter(ctx: CanvasRenderingContext2D, char: CharacterConfig, opts: DrawCharacterOptions) {
  const {
    x,
    y,
    scale = 1,
    emotion = char.defaultEmotion,
    mouthOpen = 0,
    blink = false,
    eyesClosed = false,
    flipX = false,
    isSpeaking = false,
    time = 0,
    hideShadow = false,
    phaseOffset = 0,
    entranceProgress = 1,
    rotation = 0,
    dimAmount = 0,
  } = opts;
  const t = time + phaseOffset;
  const unit = scale * char.widthScale;
  const bodyR = 52 * unit;
  const bodyY = -bodyR * 1.08;
  const bob = (isSpeaking ? -Math.abs(Math.sin(t * 8.4)) * 4 : Math.sin(t * 2.25) * 1.6) * unit;
  const panic = emotion === 'panic' || emotion === 'shock';
  const wiggle = panic ? Math.sin(t * 20) * 4.5 * unit : Math.sin(t * 4.1) * 1.15 * unit;
  const pop = Math.max(0, Math.min(1, entranceProgress));
  const enterScale = 0.74 + (1 - Math.pow(1 - pop, 3)) * 0.26;
  const stroke = char.strokeColor;

  ctx.save();
  if (!hideShadow) {
    ctx.fillStyle = 'rgba(10, 12, 18, 0.20)';
    ctx.beginPath();
    ctx.ellipse(x, y + 5 * unit, bodyR * 1.46, bodyR * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(x + wiggle, y + bob);
  ctx.scale((flipX ? -1 : 1) * enterScale, enterScale);
  if (rotation) ctx.rotate(rotation);

  // Legs are intentionally only two-segment lines: a graphic icon, not a room/furniture detail.
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2.2, char.strokeWidth * 0.54 * unit);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  [-1, 1].forEach((side) => {
    for (let index = 0; index < 4; index++) {
      const spread = [0.72, 0.95, 1.06, 0.84][index];
      const attachY = bodyY + [-0.52, -0.18, 0.18, 0.52][index] * bodyR;
      const legPhase = Math.sin(t * (panic ? 11 : 4.8) + index * 1.22 + (side < 0 ? 0 : Math.PI)) * bodyR * 0.14;
      const kneeX = side * bodyR * (0.92 + index * 0.07);
      const kneeY = attachY + (index - 1.5) * bodyR * 0.16 + legPhase;
      const footX = side * bodyR * (1.38 + index * 0.09);
      const footY = bodyY + bodyR * (0.58 + index * 0.22) + legPhase * 0.35;
      ctx.beginPath();
      ctx.moveTo(side * bodyR * 0.62, attachY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY * spread);
      ctx.stroke();
    }
  });

  const bodyGradient = ctx.createLinearGradient(0, bodyY - bodyR, 0, bodyY + bodyR);
  bodyGradient.addColorStop(0, '#544178');
  bodyGradient.addColorStop(1, char.bodyColor);
  ctx.fillStyle = bodyGradient;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2.6, char.strokeWidth * 0.7 * unit);
  ctx.beginPath();
  ctx.ellipse(0, bodyY, bodyR * 1.08, bodyR * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // A tiny abdominal patch keeps the purple silhouette readable even at phone size.
  ctx.fillStyle = '#c4b5fd';
  ctx.beginPath();
  ctx.ellipse(0, bodyY + bodyR * 0.34, bodyR * 0.30, bodyR * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();

  const closedEyes = blink || eyesClosed || emotion === 'sick';
  const eyeY = bodyY - bodyR * 0.16;
  const eyeGap = bodyR * 0.37;
  if (closedEyes) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, bodyR * 0.09);
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * eyeGap - bodyR * 0.12, eyeY);
      ctx.lineTo(side * eyeGap + bodyR * 0.12, eyeY);
      ctx.stroke();
    });
  } else {
    [-1, 1].forEach((side) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(side * eyeGap, eyeY, bodyR * 0.22, bodyR * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.2, bodyR * 0.045);
      ctx.stroke();
      ctx.fillStyle = '#11131b';
      ctx.beginPath();
      ctx.arc(side * eyeGap + (emotion === 'suspicious' ? side * bodyR * 0.05 : 0), eyeY + bodyR * 0.025, bodyR * 0.085, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Two extra pin eyes sell "eight eyes" without making the face busy.
  ctx.fillStyle = '#ffffff';
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.arc(side * bodyR * 0.68, bodyY - bodyR * 0.08, bodyR * 0.065, 0, Math.PI * 2);
    ctx.fill();
  });

  // Pajączek is deliberately extra cute: two oversized, soft blush cheeks brighten the otherwise tiny silhouette.
  // They are part of the mascot itself, so narrator shots stay charming even while its mouth is still.
  const cheekY = bodyY + bodyR * 0.29;
  const cheekPulse = 1 + Math.sin(t * 3.4) * 0.035;
  [-1, 1].forEach((side) => {
    const cheekX = side * bodyR * 0.51;
    const blush = ctx.createRadialGradient(
      cheekX - side * bodyR * 0.08,
      cheekY - bodyR * 0.08,
      bodyR * 0.025,
      cheekX,
      cheekY,
      bodyR * 0.32 * cheekPulse
    );
    blush.addColorStop(0, 'rgba(255, 231, 246, 0.98)');
    blush.addColorStop(0.42, 'rgba(255, 142, 196, 0.92)');
    blush.addColorStop(1, 'rgba(255, 102, 177, 0.2)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(cheekX, cheekY, bodyR * 0.31 * cheekPulse, bodyR * 0.20 * cheekPulse, side * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = Math.max(1.1, bodyR * 0.028);
    ctx.beginPath();
    ctx.moveTo(cheekX - side * bodyR * 0.12, cheekY - bodyR * 0.045);
    ctx.lineTo(cheekX - side * bodyR * 0.02, cheekY - bodyR * 0.085);
    ctx.stroke();
  });

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.4, bodyR * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  const mouthY = bodyY + bodyR * 0.40;
  if (emotion === 'serious') {
    ctx.moveTo(-bodyR * 0.17, mouthY); ctx.lineTo(bodyR * 0.17, mouthY);
  } else if (emotion === 'chad') {
    ctx.moveTo(-bodyR * 0.16, mouthY - bodyR * 0.02); ctx.quadraticCurveTo(0, mouthY + bodyR * 0.18, bodyR * 0.22, mouthY - bodyR * 0.08);
  } else if (isSpeaking && mouthOpen > 0.12) {
    ctx.ellipse(0, mouthY, bodyR * 0.14, Math.max(bodyR * 0.08, bodyR * mouthOpen * 0.18), 0, 0, Math.PI * 2);
  } else {
    ctx.moveTo(-bodyR * 0.18, mouthY - bodyR * 0.04); ctx.quadraticCurveTo(0, mouthY + bodyR * 0.14, bodyR * 0.18, mouthY - bodyR * 0.04);
  }
  ctx.stroke();

  if (dimAmount > 0.01) {
    ctx.fillStyle = `rgba(20, 24, 34, ${Math.min(0.35, dimAmount).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, bodyY, bodyR * 1.10, bodyR * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Master character draw call */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  char: CharacterConfig,
  opts: DrawCharacterOptions
) {
  const patronHabit = opts.patronHabit ?? (char.id === 'krakow-lebron-habit');
  const {
    x,
    y,
    scale = 1,
    emotion = char.defaultEmotion,
    armPose = 'rest',
    mouthOpen = 0,
    blink = false,
    eyesClosed = false,
    flipX = false,
    isSpeaking = false,
    time = 0,
    boilEnabled = false,
    overrideStrokeColor,
    hideArms = false,
    hideFeet = false,
    hideShadow = false,
    phaseOffset = 0,
    entranceProgress = 1,
    depthBlurPx = 0,
    dimAmount = 0,
    rotation = 0,
    handTargetOverride,
    puffCheeks = 0,
  } = opts;

  if (char.bodyShape === 'spider') {
    drawSpiderCharacter(ctx, char, opts);
    return;
  }

  const baseW = 196 * char.widthScale;
  const baseH = 248 * char.heightScale;
  const strokeW = char.strokeWidth;
  const strokeColor = overrideStrokeColor ?? char.strokeColor;
  const tPh = time + phaseOffset;

  // 6 FPS subtle hand-drawn line boil
  const boilSeed = boilEnabled ? Math.floor(time * 6) : 0;
  const boilAmp = boilEnabled ? 1.55 : 0;

  // Subtle snappy scene-cut entrance squash/pop (gentle so characters feel alive, never dizzy!)
  const ep = Math.max(0, Math.min(1, entranceProgress));
  const easeOut = 1 - Math.pow(1 - ep, 3);
  const popOver = ep < 1 ? Math.sin(ep * Math.PI) * 0.045 : 0;
  const enterDropY = (1 - easeOut) * 14 * scale;

  // Natural idle breathing (even when listening!) + expressive comedic talk squash & stretch!
  const breathSpeed = emotion === 'panic' || emotion === 'angry' ? 5.2 : emotion === 'sad' || emotion === 'drunk' ? 1.7 : 2.6;
  const breath = Math.sin(tPh * breathSpeed);
  const idleStretchY = 1 + breath * 0.012;
  const idleSquashX = 1 - breath * 0.009;

  const talkBounceY = isSpeaking ? -(mouthOpen * 5.2 + Math.abs(Math.sin(tPh * 7.5)) * 1.2) : 0;
  const squashX = (isSpeaking ? 1 - mouthOpen * 0.024 : 1) * idleSquashX * (1 - popOver * 0.55);
  const stretchY = (isSpeaking ? 1 + mouthOpen * 0.032 : 1) * idleStretchY * (1 + popOver * 0.85);

  // Expressive but calm, eye-friendly body-language lean & subtle jitter per emotion!
  const panicJitterX =
    emotion === 'panic'
      ? Math.sin(time * 28) * 1.45
      : emotion === 'sick'
      ? Math.sin(time * 22) * 0.9 + Math.sin(time * 2.6) * 2.0
      : emotion === 'drunk'
      ? Math.sin(tPh * 1.35) * 3.6 + Math.sin(tPh * 0.67) * 1.4
      : 0;

  let bodyTilt = 0;
  if (emotion === 'laugh') {
    bodyTilt = Math.sin(tPh * (isSpeaking ? 11 : 6.5)) * (isSpeaking ? 0.036 : 0.02);
  } else if (emotion === 'smile') {
    bodyTilt = Math.sin(tPh * (isSpeaking ? 4.5 : 2.1)) * (isSpeaking ? 0.018 : 0.008);
  } else if (emotion === 'fake-smile') {
    bodyTilt = 0.015;
  } else if (emotion === 'angry') {
    bodyTilt = (isSpeaking ? 0.026 + mouthOpen * 0.018 : 0.02);
  } else if (emotion === 'troll' || emotion === 'ironic') {
    bodyTilt = 0.024 + Math.sin(tPh * 2.0) * 0.011;
  } else if (emotion === 'sick') {
    bodyTilt = Math.sin(tPh * 2.5) * 0.025;
  } else if (emotion === 'drunk') {
    // A deliberately readable but slow off-balance sway: the party-return beat must play at phone size,
    // while the face stays clean (no purple mark, green nausea, or smug expression).
    bodyTilt = Math.sin(tPh * 1.35) * 0.108 + 0.052;
  } else if (emotion === 'sad' || emotion === 'awkward') {
    bodyTilt = -0.02 + Math.sin(tPh * 1.5) * 0.009;
  } else if (emotion === 'shock' || emotion === 'panic') {
    bodyTilt = Math.sin(tPh * 10) * 0.009;
  } else if (isSpeaking) {
    bodyTilt = Math.sin(tPh * 4.2) * 0.014;
  } else {
    bodyTilt = Math.sin(tPh * 1.6) * 0.007;
  }

  const shockHopY = (emotion === 'shock' && time < 0.22) ? -Math.sin((time / 0.22) * Math.PI) * 9 * scale : 0;
  const effectiveBodyColor = emotion === 'sick' && !isMonteLeBron(char.id) ? '#95e066' : char.bodyColor;
  const baseRenderChar = emotion === 'sick' ? { ...char, bodyColor: effectiveBodyColor } : char;
  const renderChar = patronHabit ? { ...baseRenderChar, outfitColor: '#e9dfc5' } : baseRenderChar;

  ctx.save();
  if (depthBlurPx > 0.1 && 'filter' in ctx) {
    try {
      ctx.filter = `blur(${depthBlurPx.toFixed(2)}px)`;
    } catch {}
  }

  // Soft 2.5D radial ground contact shadow (anchored to floor even when character hops/talks!)
  if (!hideFeet && !hideShadow) {
    ctx.save();
    ctx.translate(x + panicJitterX * 0.5, y + 10 * scale);
    const liftFactor = Math.max(0.75, 1 + (talkBounceY * scale + shockHopY) / (180 * scale));
    const swR = baseW * 0.54 * scale * liftFactor;
    const shR = 15 * scale * liftFactor;
    const grad = ctx.createRadialGradient(0, 0, shR * 0.15, 0, 0, swR);
    grad.addColorStop(0, 'rgba(10, 12, 18, 0.28)');
    grad.addColorStop(0.65, 'rgba(10, 12, 18, 0.12)');
    grad.addColorStop(1, 'rgba(10, 12, 18, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, swR, shR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.translate(x + panicJitterX, y + talkBounceY * scale + shockHopY + enterDropY);
  ctx.scale((flipX ? -1 : 1) * scale * squashX, scale * stretchY);
  if (rotation || bodyTilt) ctx.rotate(rotation + bodyTilt);

  const hasFrontHandOverride = Boolean(handTargetOverride?.bringFront);
  const isFrontTorsoPose =
    !handTargetOverride &&
    (armPose === 'crossed' || armPose === 'flex' || armPose === 'jab' || armPose === 'guard' || (renderChar.bodyShape === 'buff' && armPose === 'rest'));
  const isFacepalmPose = !handTargetOverride && armPose === 'facepalm';

  // 0. Back/outward arms drawn behind body contour so shoulders join cleanly with zero black stub dots!
  if (!hideArms && !isFrontTorsoPose) {
    drawArms(
      ctx,
      renderChar,
      baseW,
      baseH,
      armPose,
      strokeW,
      strokeColor,
      tPh,
      isSpeaking,
      mouthOpen,
      handTargetOverride,
      hasFrontHandOverride || isFacepalmPose ? 'left' : undefined
    );
  }

  // 1. Body fill
  traceBodyPath(ctx, renderChar, baseW, baseH, boilSeed, boilAmp, hideFeet);
  ctx.fillStyle = effectiveBodyColor;
  ctx.fill();

  // 2. Clipped flat outfit inside body contour (clean uniform face/head fill, no grey side shading!)
  if (renderChar.outfit !== 'none') {
    ctx.save();
    traceBodyPath(ctx, renderChar, baseW, baseH, boilSeed, boilAmp, hideFeet);
    ctx.clip();
    if (patronHabit) drawPatronHabit(ctx, baseW, baseH, strokeColor, flipX, 'robe');
    else {
      drawOutfit(ctx, renderChar, baseW, baseH, strokeW, strokeColor);
      if (char.id === 'krakow-lebron') {
        ctx.save();ctx.translate(0,-baseH*.26);if(flipX)ctx.scale(-1,1);
        ctx.font=`900 ${baseW*.22}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.strokeStyle='#522b6b';ctx.lineWidth=baseW*.025;ctx.strokeText('23',0,0);ctx.fillStyle='#f9e5b4';ctx.fillText('23',0,0);ctx.restore();
      }
    }
    ctx.restore();
  }

  // Hair shares the actual capsule contour; the face is not a separate pasted-on head.
  if (isMonteLeBron(char.id)) {
    ctx.save();traceBodyPath(ctx, renderChar, baseW, baseH, boilSeed, boilAmp, hideFeet);ctx.clip();
    drawMonteLeBronHair(ctx, baseW, baseH);ctx.restore();
  }

  // 3. Fat crisp rounded outer marker outline!
  traceBodyPath(ctx, renderChar, baseW, baseH, boilSeed, boilAmp, hideFeet);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeW;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  // 4. Front-of-torso poses (crossed, flex)
  if (!hideArms && isFrontTorsoPose) {
    drawArms(ctx, renderChar, baseW, baseH, armPose, strokeW, strokeColor, tPh, isSpeaking, mouthOpen);
  }

  // 5. Headgear / Hair plus explicitly unbranded story adornments.
  if (patronHabit) drawPatronHabit(ctx, baseW, baseH, strokeColor, flipX, 'hood');
  else if (!isMonteLeBron(char.id)) drawHeadgear(ctx, char, baseW, baseH, strokeW, strokeColor, flipX);
  drawCardboardCrownAdornment(ctx, char, baseW, baseH, strokeW, strokeColor, opts.brandedCardboardCrown, Boolean(opts.flipX));

  if (opts.bruisedEye) {
    ctx.fillStyle = 'rgba(87, 44, 115, .43)';
    ctx.beginPath(); ctx.ellipse(-baseW * .19, -baseH * .67, baseW * .11, baseH * .045, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 6. Iconic clean face + slanted ')' nose + real-time lip-sync
  if (isMonteLeBron(char.id)) drawMonteLeBronPortrait(ctx, baseW, baseH, emotion, mouthOpen, blink || eyesClosed, opts.gaze);
  else drawFace(ctx, char, baseW, baseH, emotion, mouthOpen, blink || eyesClosed, strokeW, strokeColor, tPh, puffCheeks, opts.gaze, opts.surprisedO);

  // 7. Facepalm (right arm only — left resting arm already drawn cleanly behind torso in step 0!) or keyframed front eating/dipping arm!
  if (!hideArms && isFacepalmPose) {
    drawArms(ctx, renderChar, baseW, baseH, armPose, strokeW, strokeColor, tPh, isSpeaking, mouthOpen, undefined, 'right');
  } else if (!hideArms && hasFrontHandOverride && handTargetOverride) {
    drawArms(
      ctx,
      renderChar,
      baseW,
      baseH,
      armPose,
      strokeW,
      strokeColor,
      tPh,
      isSpeaking,
      mouthOpen,
      handTargetOverride,
      'right'
    );
  }

  // Optional gentle atmospheric dim overlay for distant background listeners
  if (dimAmount > 0.01) {
    ctx.save();
    traceBodyPath(ctx, renderChar, baseW, baseH, boilSeed, boilAmp, hideFeet);
    ctx.fillStyle = `rgba(20, 24, 34, ${Math.min(0.35, dimAmount).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
  if (depthBlurPx > 0.1 && 'filter' in ctx) {
    try {
      ctx.filter = 'none';
    } catch {}
  }
}

/** Exact animated world-space hand anchor matching drawCharacter + drawArms so handheld props lock seamlessly to the arm! */
export function getCharacterHandPosition(
  char: CharacterConfig,
  opts: Pick<
    DrawCharacterOptions,
    | 'x'
    | 'y'
    | 'scale'
    | 'emotion'
    | 'armPose'
    | 'mouthOpen'
    | 'flipX'
    | 'isSpeaking'
    | 'time'
    | 'overrideStrokeColor'
    | 'phaseOffset'
    | 'entranceProgress'
    | 'rotation'
    | 'handTargetOverride'
  >
): {
  x: number;
  y: number;
  handR: number;
  flipX: boolean;
  bodyColor: string;
  strokeColor: string;
  strokeW: number;
  tilt: number;
} {
  const {
    x,
    y,
    scale = 1,
    emotion = char.defaultEmotion,
    armPose = 'hold',
    mouthOpen = 0,
    flipX = false,
    isSpeaking = false,
    time = 0,
    overrideStrokeColor,
    phaseOffset = 0,
    entranceProgress = 1,
    rotation = 0,
  } = opts;

  const baseW = 196 * char.widthScale;
  const baseH = 248 * char.heightScale;
  const hw = baseW / 2;
  const tPh = time + phaseOffset;

  const ep = Math.max(0, Math.min(1, entranceProgress));
  const easeOut = 1 - Math.pow(1 - ep, 3);
  const popOver = ep < 1 ? Math.sin(ep * Math.PI) * 0.045 : 0;
  const enterDropY = (1 - easeOut) * 14 * scale;

  const breathSpeed = emotion === 'panic' || emotion === 'angry' ? 5.2 : emotion === 'sad' || emotion === 'drunk' ? 1.7 : 2.6;
  const breath = Math.sin(tPh * breathSpeed);
  const idleStretchY = 1 + breath * 0.012;
  const idleSquashX = 1 - breath * 0.009;

  const talkBounceY = isSpeaking ? -(mouthOpen * 5.2 + Math.abs(Math.sin(tPh * 7.5)) * 1.2) : 0;
  const squashX = (isSpeaking ? 1 - mouthOpen * 0.024 : 1) * idleSquashX * (1 - popOver * 0.55);
  const stretchY = (isSpeaking ? 1 + mouthOpen * 0.032 : 1) * idleStretchY * (1 + popOver * 0.85);

  const panicJitterX =
    emotion === 'panic'
      ? Math.sin(time * 28) * 1.45
      : emotion === 'sick'
      ? Math.sin(time * 22) * 0.9 + Math.sin(time * 2.6) * 2.0
      : 0;

  let bodyTilt = 0;
  if (emotion === 'laugh') {
    bodyTilt = Math.sin(tPh * (isSpeaking ? 11 : 6.5)) * (isSpeaking ? 0.036 : 0.02);
  } else if (emotion === 'smile') {
    bodyTilt = Math.sin(tPh * (isSpeaking ? 4.5 : 2.1)) * (isSpeaking ? 0.018 : 0.008);
  } else if (emotion === 'fake-smile') {
    bodyTilt = 0.015;
  } else if (emotion === 'angry') {
    bodyTilt = isSpeaking ? 0.026 + mouthOpen * 0.018 : 0.02;
  } else if (emotion === 'troll' || emotion === 'ironic') {
    bodyTilt = 0.024 + Math.sin(tPh * 2.0) * 0.011;
  } else if (emotion === 'sick') {
    bodyTilt = Math.sin(tPh * 2.5) * 0.025;
  } else if (emotion === 'drunk') {
    // A slow, off-balance sway communicates "after a party" without turning the face green or confident.
    bodyTilt = Math.sin(tPh * 1.35) * 0.075 + 0.035;
  } else if (emotion === 'sad' || emotion === 'awkward') {
    bodyTilt = -0.02 + Math.sin(tPh * 1.5) * 0.009;
  } else if (emotion === 'shock' || emotion === 'panic') {
    bodyTilt = Math.sin(tPh * 10) * 0.009;
  } else if (isSpeaking) {
    bodyTilt = Math.sin(tPh * 4.2) * 0.014;
  } else {
    bodyTilt = Math.sin(tPh * 1.6) * 0.007;
  }

  const shockHopY = emotion === 'shock' && time < 0.22 ? -Math.sin((time / 0.22) * Math.PI) * 9 * scale : 0;
  const breathArm = Math.sin(tPh * 2.6) * 2.2;
  const ay = (char.bodyShape === 'buff' ? -baseH * 0.48 : char.bodyShape === 'athletic' ? -baseH * 0.46 : -baseH * 0.36) + breathArm;
  const talkWiggle = isSpeaking ? Math.sin(tPh * 10.5) * (2.6 + mouthOpen * 4.5) : Math.sin(tPh * 2.2) * 1.2;
  const jab = isSpeaking ? mouthOpen * 6 : 0;

  // Match right/lead hand tip from drawArms for every pose (including keyframed handTargetOverride!)
  let lx = hw * 1.38 + jab * 0.3;
  let ly = ay - 10 + talkWiggle * 0.55;
  if (opts.handTargetOverride) {
    lx = opts.handTargetOverride.lx;
    ly = opts.handTargetOverride.ly;
  } else if (char.bodyShape === 'cat-mask') {
    lx = hw * 1.05;
    ly = -baseH * 0.32;
  } else if (armPose === 'point') {
    lx = hw * 1.56 + jab * 0.9;
    ly = ay - 14 + talkWiggle * 0.75;
  } else if (armPose === 'wave') {
    const waveSwing = Math.sin(tPh * (isSpeaking ? 11.5 : 6.2)) * 16;
    lx = hw * 1.42 + waveSwing * 0.55;
    ly = ay - 46 + Math.abs(waveSwing) * 0.35;
  } else if (armPose === 'shrug') {
    const shLift = Math.sin(tPh * (isSpeaking ? 8.5 : 2.8)) * (isSpeaking ? 7 : 3) + jab * 0.5;
    lx = hw * 1.40;
    ly = ay - 24 - shLift * 0.85;
  } else if (armPose === 'both-up') {
    const pump = Math.sin(tPh * (isSpeaking ? 10.5 : 5.5)) * (isSpeaking ? 5 : 2.5);
    lx = hw * 1.24 + pump * 0.2;
    ly = ay - 64 - pump;
  } else if (armPose === 'guard') {
    lx = hw * (char.bodyShape === 'buff' || char.bodyShape === 'athletic' ? 0.62 : 0.68);
    ly = ay - (char.bodyShape === 'buff' || char.bodyShape === 'athletic' ? 58 : 52);
  } else if (armPose === 'jab') {
    lx = hw * (char.bodyShape === 'buff' || char.bodyShape === 'athletic' ? 1.92 : 1.82);
    ly = ay - 18;
  } else if (armPose === 'flex' || (char.bodyShape === 'buff' && armPose === 'rest')) {
    lx = hw * 0.66;
    ly = ay + 6;
  } else if (armPose === 'crossed') {
    lx = hw * 0.46;
    ly = ay + 6;
  } else if (armPose === 'rest') {
    const speakLiftR = isSpeaking ? -Math.abs(Math.sin(tPh * 7.2)) * (10 + mouthOpen * 14) : 0;
    const isAth = char.bodyShape === 'athletic';
    lx = hw * ((isAth ? 1.32 : 1.12) + (isSpeaking ? 0.14 : 0));
    ly = ay + (isAth ? 46 : 36) + speakLiftR;
  }

  // Apply exact transform stack of drawCharacter: translate -> scale(flipX*scale*squashX, scale*stretchY) -> rotate(rotation + bodyTilt)
  const totalTilt = rotation + bodyTilt;
  const cos = Math.cos(totalTilt);
  const sin = Math.sin(totalTilt);
  const rx = lx * cos - ly * sin;
  const ry = lx * sin + ly * cos;
  const sx = (flipX ? -1 : 1) * scale * squashX;
  const sy = scale * stretchY;
  const wx = x + panicJitterX + rx * sx;
  const wy = y + talkBounceY * scale + shockHopY + enterDropY + ry * sy;

  return {
    x: wx,
    y: wy,
    handR: (char.bodyShape === 'buff' ? 17 : char.bodyShape === 'athletic' ? 15 : 11) * scale,
    flipX,
    bodyColor: emotion === 'sick' ? '#95e066' : char.bodyColor,
    strokeColor: overrideStrokeColor ?? char.strokeColor,
    strokeW: char.strokeWidth * 0.85 * scale,
    tilt: (flipX ? -1 : 1) * totalTilt,
  };
}

/** Exact mouth position in both character-local and world canvas coordinates (for dipping/eating/rice-spray animations!) */
export function getCharacterMouthLocal(char: CharacterConfig): { lx: number; ly: number; baseW: number; baseH: number } {
  const baseW = 148 * char.widthScale;
  const baseH = 250 * char.heightScale;
  const isBuff = char.bodyShape === 'buff';
  const isAthletic = char.bodyShape === 'athletic';
  const isMask = char.bodyShape === 'cat-mask';
  const faceW = isBuff ? baseW * 0.48 : isAthletic ? baseW * 0.62 : baseW * 0.84;
  const fx = isMask ? 0 : faceW * 0.05;
  const fy = isBuff ? -baseH * 0.8 : isAthletic ? -baseH * 0.74 : isMask ? -baseH * 0.48 : -baseH * 0.68;
  const hasRealNose = char.noseStyle === 'curve' || char.noseStyle === 'angled';
  const mouthY = (hasRealNose ? 25 : char.noseStyle === 'none' ? 16 : 22) + (char.facialHair === 'mustache' ? 9 : 0);
  return { lx: fx, ly: fy + mouthY + 4, baseW, baseH };
}

/** Mouth anchor through the same animated transform as the lead hand. No screen constants. */
export function getCharacterMouthPosition(char: CharacterConfig, opts: Parameters<typeof getCharacterHandPosition>[1] & { gaze?: {x:number;y:number} }) {
  const W = 196 * char.widthScale, H = 248 * char.heightScale;
  const faceW = W * (char.bodyShape === 'buff' ? .48 : char.bodyShape === 'athletic' ? .62 : .84);
  const fy = -H * (char.bodyShape === 'buff' ? .80 : char.bodyShape === 'athletic' ? .74 : .68);
  const mouthY = char.noseStyle === 'curve' || char.noseStyle === 'angled' ? 25 : char.noseStyle === 'none' ? 16 : 22;
  return getCharacterHandPosition(char, { ...opts, handTargetOverride: { lx: faceW * .05, ly: fy + mouthY + (char.facialHair === 'mustache' ? 9 : 0) + 4 + (opts.gaze ? opts.gaze.y * H * .025 : 0) } });
}
