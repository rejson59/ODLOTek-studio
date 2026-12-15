import type { ArmPose, BackgroundId, Emotion, Scene, StageSlot } from '../types/studio';

/**
 * ODCINEK „WODA NA TELEFONIE” („Wylałem wodę na telefon… i sprzedała mnie na Vinted”)
 * — cała scenografia, ekrany telefonu, Kropla i animacje rekwizytów rysowane proceduralnie.
 *
 * Architektura identyczna jak `monteCassino.ts`:
 *   • `drawBackground`   → `drawWodaBackground(...)`
 *   • `renderSceneFrame` → `drawWodaSetBack(...)` (za postaciami) i `drawWodaSetFront(...)` (przed postaciami)
 *   • `getWodaActionEmotion` / `getWodaActionPose` — żywe reakcje twarzy i rąk w trakcie ujęcia.
 *
 * Styl ODLOTka: płaskie czytelne kolory, gruby tusz `#0e1014`, zero przypadkowych
 * dekoracyjnych diamencików czy kuleczek; każdy ruch wynika bezpośrednio ze scenariusza.
 */

const INK = '#0e1014';
const TAU = Math.PI * 2;
const FONT_UI = '"Space Grotesk", "DejaVu Sans", system-ui, sans-serif';
const FONT_HAND = '"Shantell Sans", "Comic Sans MS", "DejaVu Sans", cursive, sans-serif';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp01 = (t: number, from: number, to: number) => clamp01((t - from) / Math.max(1e-4, to - from));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeBackOut = (t: number) => {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, lw: number, stroke = INK) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** Skala pikselowa postaci z `resolveSlotTransform` (16:9), żeby czapka/pot/etykieta siadały co do piksela. */
function charPxScale(h: number, slot: StageSlot, exScale: number): number {
  const base = (h / 720) * 1.38;
  const mult =
    slot === 'closeup-center'
      ? 1.46
      : slot === 'closeup-left' || slot === 'closeup-right'
        ? 1.44
        : slot === 'center'
          ? 1.04
          : slot === 'peek-left' || slot === 'peek-right'
            ? 0.86
            : 0.98;
  return base * mult * exScale;
}

export function isWodaScene(scene: Scene): boolean {
  return scene.id.startsWith('woda-');
}

// ============================================================================
// 1. LIVE REAKCJE TWARZY I RĄK W TRAKCIE UJĘCIA
// ============================================================================

export function getWodaActionEmotion(
  sceneId: string,
  characterId: string,
  sceneTime: number,
  duration: number,
  fallback: Emotion
): Emotion {
  if (!sceneId.startsWith('woda-')) return fallback;
  const isOdlotek = characterId === 'odlotek' || characterId === 'woda-odlotek-czapka';
  if (!isOdlotek) return fallback;
  const t = clamp01(sceneTime / Math.max(0.5, duration));

  switch (sceneId) {
    case 'woda-01-zalanie':
      return t < 0.34 ? 'chill' : t < 0.54 ? 'panic' : 'shock';
    case 'woda-02-zycie':
      return t < 0.68 ? 'confused' : 'suspicious';
    case 'woda-03-groza':
      return t < 0.25 ? 'shock' : 'panic';
    case 'woda-04-kasyno':
      return t < 0.48 ? 'chill' : 'suspicious';
    case 'woda-05-gracz':
      return t < 0.72 ? 'shock' : 'ironic';
    case 'woda-06-automat':
      return 'panic';
    case 'woda-07-wygrana':
      return t < 0.4 ? 'panic' : 'shock';
    case 'woda-08-szacunek':
      return t < 0.28 ? 'confused' : 'smile';
    case 'woda-09-bank':
      return t < 0.68 ? 'serious' : 'tired';
    case 'woda-10a-podzial':
      return 'fake-smile';
    case 'woda-10b-cisza':
      return t < 0.38 ? 'awkward' : 'deadpan';
    case 'woda-12-skrzynka':
      return t < 0.4 ? 'suspicious' : 'shock';
    case 'woda-13-niesprawiedliwosc':
      return t < 0.76 ? 'deadpan' : 'sad';
    case 'woda-16-miliony':
      return t < 0.45 ? 'shock' : 'deadpan';
    case 'woda-19-czapka':
      return t < 0.4 ? 'suspicious' : 'shock';
    case 'woda-20-krzeslo':
      return t < 0.36 ? 'confused' : t < 0.72 ? 'panic' : 'sad';
    case 'woda-21-wyprzedaz':
      return t < 0.3 ? 'confused' : 'panic';
    case 'woda-22-mieszkanie':
      return t < 0.35 ? 'suspicious' : t < 0.58 ? 'shock' : 'panic';
    case 'woda-23-ogloszenie':
      return t < 0.35 ? 'panic' : 'shock';
    case 'woda-24-obraza':
      return t < 0.45 ? 'suspicious' : 'angry';
    case 'woda-25-wiadomosc':
      return t < 0.7 ? 'sad' : 'shock';
    case 'woda-26a-negocjacje':
      return 'angry';
    case 'woda-26b-zeszla':
      return t < 0.34 ? 'shock' : 'deadpan';
    default:
      return fallback;
  }
}

export function getWodaActionPose(
  sceneId: string,
  characterId: string,
  sceneTime: number,
  duration: number,
  fallback: ArmPose
): ArmPose {
  if (!sceneId.startsWith('woda-')) return fallback;
  const isOdlotek = characterId === 'odlotek' || characterId === 'woda-odlotek-czapka';
  if (!isOdlotek) return fallback;
  const t = clamp01(sceneTime / Math.max(0.5, duration));

  switch (sceneId) {
    case 'woda-01-zalanie':
      return t < 0.25 ? 'rest' : 'point';
    case 'woda-04-kasyno':
      return t < 0.48 ? 'rest' : 'shrug';
    case 'woda-05-gracz':
      return t < 0.72 ? 'rest' : 'shrug';
    case 'woda-08-szacunek':
      return t < 0.34 ? 'crossed' : t < 0.78 ? 'wave' : 'rest';
    case 'woda-09-bank':
      return t < 0.7 ? 'hold' : 'rest';
    case 'woda-10a-podzial':
      return t < 0.36 ? 'point' : 'shrug';
    case 'woda-10b-cisza':
      return t < 0.45 ? 'shrug' : 'rest';
    case 'woda-16-miliony':
      return t >= 0.58 && t <= 0.86 ? 'point' : 'rest';
    case 'woda-19-czapka':
      return t < 0.4 ? 'rest' : 'both-up';
    case 'woda-20-krzeslo':
      return t < 0.38 ? 'rest' : t < 0.76 ? 'both-up' : 'facepalm';
    case 'woda-21-wyprzedaz':
      return t < 0.35 ? 'shrug' : 'both-up';
    case 'woda-22-mieszkanie':
      return t < 0.58 ? 'rest' : 'facepalm';
    case 'woda-23-ogloszenie':
      return t < 0.3 ? 'facepalm' : t < 0.55 ? 'rest' : 'point';
    case 'woda-24-obraza':
      return t < 0.45 ? 'shrug' : 'crossed';
    case 'woda-25-wiadomosc':
      return t < 0.7 ? 'shrug' : 'rest';
    case 'woda-26a-negocjacje':
      return 'both-up';
    case 'woda-26b-zeszla':
      return t < 0.32 ? 'shrug' : 'rest';
    default:
      return fallback;
  }
}

// ============================================================================
// 2. TŁA ODCINKA (4 pomieszczenia)
// ============================================================================

export function drawWodaBackground(
  ctx: CanvasRenderingContext2D,
  bg: BackgroundId,
  w: number,
  h: number,
  time: number,
  zoom = 1
): boolean {
  if (
    bg !== 'room-woda-desk' &&
    bg !== 'room-woda-phone' &&
    bg !== 'room-woda-empty' &&
    bg !== 'room-woda-door'
  ) {
    return false;
  }
  const u = Math.min(w, h);
  const sw = Math.max(3.5, u * 0.0075);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (zoom !== 1) {
    ctx.translate(w / 2, h);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h);
  }

  if (bg === 'room-woda-desk') {
    drawRoomWallsAndFloor(ctx, w, h, u, sw, false);
  } else if (bg === 'room-woda-empty') {
    drawRoomWallsAndFloor(ctx, w, h, u, sw, true);
  } else if (bg === 'room-woda-phone') {
    drawPhoneCloseupBackdrop(ctx, w, h, u, sw, time);
  } else {
    drawDoorwayBackdrop(ctx, w, h, u, sw);
  }

  ctx.restore();
  return true;
}

/** Pokój ODLOTka: jasne ściany, listwa, drewniana podłoga i okno. W wersji pustej widać ślady po sprzedanych rzeczach! */
function drawRoomWallsAndFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number,
  empty: boolean
) {
  const floorY = h * 0.81;

  // Ściana
  const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
  wallGrad.addColorStop(0, '#d2e2f2');
  wallGrad.addColorStop(1, '#e6eef7');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, floorY);

  // Delikatny pas lamperii
  ctx.fillStyle = '#c5d7ea';
  ctx.fillRect(0, floorY - h * 0.24, w, h * 0.24);
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.14)';
  ctx.lineWidth = sw * 0.45;
  ctx.beginPath();
  ctx.moveTo(0, floorY - h * 0.24);
  ctx.lineTo(w, floorY - h * 0.24);
  ctx.stroke();

  // Okno po lewej (z niebem i zasłonką — w pustym mieszkaniu bez zasłonki, bo też poszła na Vinted!)
  const wx = w * 0.045;
  const wy = h * 0.09;
  const ww = w * 0.175;
  const wh = h * 0.34;
  rr(ctx, wx, wy, ww, wh, u * 0.012);
  fillStroke(ctx, '#9ad7ff', sw * 0.85);
  // Chmurka za oknem
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(wx + ww * 0.36, wy + wh * 0.38, ww * 0.14, 0, TAU);
  ctx.arc(wx + ww * 0.52, wy + wh * 0.34, ww * 0.17, 0, TAU);
  ctx.arc(wx + ww * 0.67, wy + wh * 0.4, ww * 0.12, 0, TAU);
  ctx.fill();
  // Szprosy
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.65;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.52);
  ctx.lineTo(wx + ww, wy + wh * 0.52);
  ctx.stroke();
  // Parapet
  rr(ctx, wx - u * 0.015, wy + wh - u * 0.005, ww + u * 0.03, u * 0.022, u * 0.008);
  fillStroke(ctx, '#f7f9fc', sw * 0.75);

  if (!empty) {
    // Prosta granatowa zasłona po lewej krawędzi okna
    rr(ctx, wx - u * 0.01, wy - u * 0.01, ww * 0.23, wh + u * 0.06, u * 0.01);
    fillStroke(ctx, '#355078', sw * 0.75);
  }

  // W pustym pokoju: ślad po plakacie na ścianie + puste gniazdko po lampie!
  if (empty) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.2)';
    ctx.setLineDash([u * 0.012, u * 0.01]);
    ctx.lineWidth = sw * 0.45;
    // W pustym pokoju: ślad po plakacie na ścianie + puste gniazdko po lampie!
    rr(ctx, w * 0.43, h * 0.11, w * 0.125, h * 0.25, u * 0.01);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    // Gniazdko elektryczne bez wtyczki
    rr(ctx, w * 0.14, floorY - h * 0.095, u * 0.044, u * 0.044, u * 0.008);
    fillStroke(ctx, '#f5f6f8', sw * 0.5);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(w * 0.14 + u * 0.015, floorY - h * 0.095 + u * 0.022, u * 0.004, 0, TAU);
    ctx.arc(w * 0.14 + u * 0.029, floorY - h * 0.095 + u * 0.022, u * 0.004, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Listwa przypodłogowa
  ctx.fillStyle = '#f2f4f8';
  ctx.fillRect(0, floorY - h * 0.028, w, h * 0.028);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.7;
  ctx.beginPath();
  ctx.moveTo(0, floorY - h * 0.028);
  ctx.lineTo(w, floorY - h * 0.028);
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  // Drewniana podłoga
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, '#c69868');
  floorGrad.addColorStop(1, '#a97b4c');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  // Linie desek
  ctx.strokeStyle = 'rgba(70, 44, 20, 0.25)';
  ctx.lineWidth = sw * 0.45;
  for (let i = 1; i <= 4; i++) {
    const py = floorY + ((h - floorY) * i) / 4.2;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const px = (w * (i + 0.35)) / 6.5;
    ctx.beginPath();
    ctx.moveTo(px, floorY);
    ctx.lineTo(px + (px - w * 0.5) * 0.22, h);
    ctx.stroke();
  }

  // W pustym pokoju: jaśniejszy prostokąt po dywanie
  if (empty) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 244, 224, 0.2)';
    ctx.strokeStyle = 'rgba(80, 50, 20, 0.22)';
    ctx.setLineDash([u * 0.012, u * 0.01]);
    ctx.lineWidth = sw * 0.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.27, floorY + h * 0.03);
    ctx.lineTo(w * 0.67, floorY + h * 0.03);
    ctx.lineTo(w * 0.72, h * 0.94);
    ctx.lineTo(w * 0.22, h * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/** Zbliżenie na biurko z mokrym telefonem: ciemniejsze tło pokoju u góry + blat biurka u dołu, żeby ODLOTek i ekran mocno odcinały się od tła. */
function drawPhoneCloseupBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number,
  time: number
) {
  const deskY = h * 0.73;

  // Wieczorne/przytulne tło pokoju za biurkiem (wysoki kontrast pod białego ODLOTka i świecący telefon)
  const bg = ctx.createLinearGradient(0, 0, 0, deskY);
  bg.addColorStop(0, '#1e283b');
  bg.addColorStop(1, '#2f3e59');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, deskY);

  // Delikatna poświata od ekranu telefonu po prawej
  const glowPulse = 0.16 + Math.sin(time * 3.1) * 0.03;
  const glow = ctx.createRadialGradient(w * 0.68, h * 0.44, u * 0.04, w * 0.68, h * 0.44, u * 0.62);
  glow.addColorStop(0, `rgba(60, 205, 255, ${glowPulse.toFixed(3)})`);
  glow.addColorStop(1, 'rgba(60, 205, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, deskY);

  // Półka w tle po lewej (nadaje głębi pokoju)
  rr(ctx, w * 0.03, h * 0.2, w * 0.26, u * 0.022, u * 0.006);
  fillStroke(ctx, '#4b5a76', sw * 0.65);

  // Blat biurka na dole kadru
  const deskGrad = ctx.createLinearGradient(0, deskY, 0, h);
  deskGrad.addColorStop(0, '#cfa270');
  deskGrad.addColorStop(0.22, '#be8d5a');
  deskGrad.addColorStop(1, '#9d6e3f');
  ctx.fillStyle = deskGrad;
  ctx.fillRect(0, deskY, w, h - deskY);

  // Krawędź blatu
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.9;
  ctx.beginPath();
  ctx.moveTo(0, deskY);
  ctx.lineTo(w, deskY);
  ctx.stroke();

  // Słoje drewna
  ctx.strokeStyle = 'rgba(72, 42, 16, 0.2)';
  ctx.lineWidth = sw * 0.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.04, deskY + h * 0.08);
  ctx.lineTo(w * 0.42, deskY + h * 0.08);
  ctx.moveTo(w * 0.56, deskY + h * 0.14);
  ctx.lineTo(w * 0.94, deskY + h * 0.14);
  ctx.stroke();
}

/** Otwarte drzwi mieszkania + polska klatka schodowa po prawej (finałowy gag z Kupującym!). */
function drawDoorwayBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number
) {
  const floorY = h * 0.82;
  const splitX = w * 0.48;

  // Lewa połowa: puste mieszkanie ODLOTka
  ctx.fillStyle = '#dde9f5';
  ctx.fillRect(0, 0, splitX, floorY);
  ctx.fillStyle = '#c4d6e8';
  ctx.fillRect(0, floorY - h * 0.24, splitX, h * 0.24);
  ctx.fillStyle = '#be8f60';
  ctx.fillRect(0, floorY, splitX, h - floorY);

  // Prawa połowa: klatka schodowa w bloku (ciepły tynk + zielonkawa lamperia + barierka)
  ctx.fillStyle = '#e8e0cf';
  ctx.fillRect(splitX, 0, w - splitX, floorY);
  ctx.fillStyle = '#7e9c84';
  ctx.fillRect(splitX, floorY - h * 0.34, w - splitX, h * 0.34);
  ctx.strokeStyle = 'rgba(14,16,20,0.25)';
  ctx.lineWidth = sw * 0.55;
  ctx.beginPath();
  ctx.moveTo(splitX, floorY - h * 0.34);
  ctx.lineTo(w, floorY - h * 0.34);
  ctx.stroke();

  // Posadzka lastryko na klatce
  ctx.fillStyle = '#a8a8a3';
  ctx.fillRect(splitX, floorY, w - splitX, h - floorY);

  // Barierka klatki schodowej w tle po prawej
  ctx.strokeStyle = '#3c4550';
  ctx.lineWidth = sw * 0.7;
  ctx.beginPath();
  ctx.moveTo(w * 0.78, floorY - h * 0.28);
  ctx.lineTo(w * 0.98, floorY - h * 0.14);
  for (let i = 0; i < 4; i++) {
    const rx = w * (0.8 + i * 0.055);
    const ry = floorY - h * (0.265 - i * 0.036);
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx, floorY);
  }
  ctx.stroke();

  // Tabliczka numeru mieszkania „14” na klatce
  rr(ctx, w * 0.54, h * 0.2, u * 0.088, u * 0.068, u * 0.01);
  fillStroke(ctx, '#ffffff', sw * 0.65);
  ctx.fillStyle = INK;
  ctx.font = `800 ${Math.round(u * 0.036)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('14', w * 0.54 + u * 0.044, h * 0.2 + u * 0.036);

  // Gruba futryna drzwiowa pośrodku
  const frameW = w * 0.045;
  rr(ctx, splitX - frameW * 0.5, h * 0.08, frameW, floorY - h * 0.08, u * 0.008);
  fillStroke(ctx, '#6e4a2e', sw * 0.85);
  // Górna belka futryny
  rr(ctx, splitX - frameW * 0.5, h * 0.06, w * 0.44, h * 0.055, u * 0.008);
  fillStroke(ctx, '#6e4a2e', sw * 0.85);

  // Skrzydło drzwi otwarte do środka (po lewej krawędzi kadru)
  ctx.beginPath();
  ctx.moveTo(splitX - frameW * 0.45, h * 0.1);
  ctx.lineTo(w * 0.39, h * 0.15);
  ctx.lineTo(w * 0.39, floorY - h * 0.02);
  ctx.lineTo(splitX - frameW * 0.45, floorY);
  ctx.closePath();
  fillStroke(ctx, '#8b5e38', sw * 0.85);

  // Linia podłogi
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.8;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();
}

// ============================================================================
// 3. ELEMENTY WSPÓLNE: KROPLA, SMARTFON, MEBLE, ETYKIETY, CZAPKA, WALIZKA
// ============================================================================

interface KroplaOpts {
  tapping?: boolean;
  confettiStuck?: boolean;
  glamour?: boolean;
  vx?: number;
  vy?: number;
  trail?: Array<{ x: number; y: number }>;
}

/** Główna bohaterka: gładka, błyszcząca, zupełnie obojętna kropla wody „KROPELKA”. */
function drawKropla(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  time: number,
  opts: KroplaOpts = {}
) {
  const sw = Math.max(2.6, r * 0.16);

  // Ślad mikrokropelek za poruszającą się Kroplą
  if (opts.trail) {
    opts.trail.forEach((pt, i) => {
      const tr = r * (0.24 - i * 0.055);
      if (tr <= 1.2) return;
      ctx.save();
      ctx.globalAlpha = 0.55 - i * 0.15;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, tr, 0, TAU);
      ctx.fillStyle = '#5ee1ff';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.5, sw * 0.55);
      ctx.stroke();
      ctx.restore();
    });
  }

  // Krąg kliknięcia przy dotykaniu przycisków
  if (opts.tapping) {
    const pulse = (time * 4.5) % 1;
    ctx.save();
    ctx.globalAlpha = (1 - pulse) * 0.78;
    ctx.strokeStyle = '#00c8ff';
    ctx.lineWidth = Math.max(2.5, r * 0.15);
    ctx.beginPath();
    ctx.arc(x, y, r * (1.1 + pulse * 0.95), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);

  // Cień na szkle ekranu
  ctx.fillStyle = 'rgba(14, 16, 20, 0.22)';
  ctx.beginPath();
  ctx.ellipse(r * 0.08, r * 0.74, r * 0.92, r * 0.34, 0, 0, TAU);
  ctx.fill();

  // Galaretowate kołysanie + lekkie spłaszczenie przy kliku
  const wob = Math.sin(time * 7.2) * 0.055;
  const tapSquash = opts.tapping ? 0.12 : 0;
  const stretch = Math.min(0.16, Math.hypot(opts.vx ?? 0, opts.vy ?? 0) * 0.04);
  ctx.scale(1 + wob + tapSquash + stretch, 1 - wob - tapSquash - stretch * 0.6);

  // Kształt kropli: pękata podstawa + delikatnie zaokrąglony czubek
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.15);
  ctx.bezierCurveTo(r * 0.68, -r * 0.42, r * 1.08, r * 0.18, r * 0.92, r * 0.66);
  ctx.bezierCurveTo(r * 0.72, r * 1.14, -r * 0.72, r * 1.14, -r * 0.92, r * 0.66);
  ctx.bezierCurveTo(-r * 1.08, r * 0.18, -r * 0.68, -r * 0.42, 0, -r * 1.15);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(-r * 0.6, -r, r * 0.6, r);
  bodyGrad.addColorStop(0, '#8ff0ff');
  bodyGrad.addColorStop(0.5, '#29c8ff');
  bodyGrad.addColorStop(1, '#0996df');
  fillStroke(ctx, bodyGrad as unknown as string, sw);

  // Wewnętrzne rozjaśnienie dolnego załamania światła
  ctx.fillStyle = 'rgba(210, 250, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(r * 0.1, r * 0.56, r * 0.52, r * 0.22, -0.1, 0, TAU);
  ctx.fill();

  // Wyraźny błyszczący refleks po lewej (w trybie glamour na selfie — jeszcze bardziej studyjny!)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.12, r * (opts.glamour ? 0.24 : 0.18), r * (opts.glamour ? 0.42 : 0.34), -0.35, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-r * 0.2, r * 0.34, r * 0.09, 0, TAU);
  ctx.fill();

  // Scena 7: przyklejony kawałek konfetti z boku Kropli!
  if (opts.confettiStuck) {
    ctx.save();
    ctx.translate(r * 0.74, r * 0.18);
    ctx.rotate(0.45);
    rr(ctx, -r * 0.32, -r * 0.16, r * 0.64, r * 0.32, r * 0.05);
    fillStroke(ctx, '#ff3d8b', Math.max(1.8, sw * 0.65));
    ctx.restore();
  }

  ctx.restore();
}

/** Duży, czytelny smartfon z czarną ramką, paskiem stanu i przyciętym ekranem. */
function drawPhoneFrame(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  u: number,
  opts: { tilt?: number; statusBg?: string; darkStatus?: boolean; wetDrops?: boolean },
  drawScreen: (sx: number, sy: number, sw: number, sh: number) => void
) {
  const sw = Math.max(3.5, u * 0.0075);
  const padX = pw * 0.048;
  const padTop = ph * 0.044;
  const padBot = ph * 0.046;
  const sx = px + padX;
  const sy = py + padTop;
  const scW = pw - padX * 2;
  const scH = ph - padTop - padBot;

  ctx.save();
  if (opts.tilt) {
    ctx.translate(px + pw / 2, py + ph / 2);
    ctx.rotate(opts.tilt);
    ctx.translate(-(px + pw / 2), -(py + ph / 2));
  }

  // Płaski komiksowy cień pod telefonem
  ctx.fillStyle = 'rgba(14, 16, 20, 0.28)';
  rr(ctx, px + u * 0.014, py + u * 0.016, pw, ph, u * 0.042);
  ctx.fill();

  // Obudowa smartfona
  rr(ctx, px, py, pw, ph, u * 0.04);
  fillStroke(ctx, '#1b1f29', sw * 1.05);

  // Przyciski boczne
  ctx.fillStyle = '#2d3344';
  rr(ctx, px + pw - u * 0.002, py + ph * 0.22, u * 0.01, ph * 0.11, u * 0.004);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.55;
  ctx.stroke();

  // Ekran (clip!)
  ctx.save();
  rr(ctx, sx, sy, scW, scH, u * 0.024);
  ctx.clip();

  // Zawartość ekranu
  drawScreen(sx, sy, scW, scH);

  // Pasek stanu (godzina + bateria)
  const barH = scH * 0.068;
  if (opts.statusBg) {
    ctx.fillStyle = opts.statusBg;
    ctx.fillRect(sx, sy, scW, barH);
  }
  const fg = opts.darkStatus ? '#ffffff' : INK;
  ctx.fillStyle = fg;
  ctx.font = `700 ${Math.round(scH * 0.036)}px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('14:20', sx + scW * 0.06, sy + barH * 0.55);

  // Bateria po prawej
  const bx = sx + scW * 0.84;
  const by = sy + barH * 0.34;
  const bw = scW * 0.095;
  const bh = barH * 0.36;
  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(1.6, sw * 0.35);
  rr(ctx, bx, by, bw, bh, 2);
  ctx.stroke();
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(bx + 2, by + 2, (bw - 4) * 0.72, bh - 4);

  // Górna wyspa kamery
  rr(ctx, sx + scW * 0.38, sy + barH * 0.2, scW * 0.24, barH * 0.55, barH * 0.28);
  ctx.fillStyle = '#0e1014';
  ctx.fill();

  ctx.restore();

  // Obrys ekranu
  rr(ctx, sx, sy, scW, scH, u * 0.024);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.65;
  ctx.stroke();

  // Drobne kropelki wody na krawędziach mokrego telefonu
  if (opts.wetDrops !== false) {
    const spots = [
      [0.08, 0.14, 0.011],
      [0.92, 0.22, 0.013],
      [0.12, 0.86, 0.01],
      [0.88, 0.88, 0.012],
    ];
    for (const [fx, fy, fr] of spots) {
      ctx.beginPath();
      ctx.arc(sx + scW * fx, sy + scH * fy, u * fr, 0, TAU);
      ctx.fillStyle = 'rgba(120, 232, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(14, 16, 20, 0.55)';
      ctx.lineWidth = Math.max(1.4, sw * 0.3);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Czerwona pieczątka „SPRZEDANE” z efektem uderzenia (pop-in!). */
function drawSoldStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  u: number,
  progress: number
) {
  if (progress <= 0) return;
  const p = clamp01(progress);
  const scale = lerp(2.1, 1.0, easeBackOut(p));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.19);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, p * 2.4);

  const bh = width * 0.3;
  rr(ctx, -width / 2, -bh / 2, width, bh, u * 0.014);
  fillStroke(ctx, '#ef233c', Math.max(3, u * 0.007), '#ffffff');
  rr(ctx, -width / 2 - 2, -bh / 2 - 2, width + 4, bh + 4, u * 0.016);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(3.2, u * 0.007);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(bh * 0.56)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPRZEDANE', 0, bh * 0.04, width * 0.88);
  ctx.restore();
}

/** Plakat na ścianie pokoju ODLOTka (w scenie 21 odlatuje!). */
function drawWallPoster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pw: number,
  ph: number,
  u: number,
  rot = 0
) {
  const sw = Math.max(3, u * 0.0065);
  ctx.save();
  ctx.translate(x + pw / 2, y + ph / 2);
  ctx.rotate(rot);
  rr(ctx, -pw / 2, -ph / 2, pw, ph, u * 0.01);
  fillStroke(ctx, '#ffe600', sw);
  // Papierowy samolocik na plakacie
  ctx.fillStyle = '#1b1f29';
  ctx.beginPath();
  ctx.moveTo(-pw * 0.28, ph * 0.08);
  ctx.lineTo(pw * 0.28, -ph * 0.16);
  ctx.lineTo(pw * 0.04, ph * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `800 ${Math.round(pw * 0.17)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.fillText('ODLOT', 0, -ph * 0.26, pw * 0.84);
  ctx.restore();
}

/** Pasiasty dywan na podłodze (w scenie 21 odlatuje!). */
function drawFloorRug(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rw: number,
  rh: number,
  u: number,
  rot = 0
) {
  const sw = Math.max(3, u * 0.0065);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(-rw * 0.44, -rh * 0.5);
  ctx.lineTo(rw * 0.44, -rh * 0.5);
  ctx.lineTo(rw * 0.52, rh * 0.5);
  ctx.lineTo(-rw * 0.52, rh * 0.5);
  ctx.closePath();
  fillStroke(ctx, '#2b6cb0', sw);
  // Żółty pas w środku
  ctx.beginPath();
  ctx.moveTo(-rw * 0.34, -rh * 0.18);
  ctx.lineTo(rw * 0.34, -rh * 0.18);
  ctx.lineTo(rw * 0.38, rh * 0.18);
  ctx.lineTo(-rw * 0.38, rh * 0.18);
  ctx.closePath();
  ctx.fillStyle = '#ffe600';
  ctx.fill();
  ctx.restore();
}

/** Krzesło biurowe za ODLOTkiem (przesuwa się w S11 i wyjeżdża spod niego w S20!). */
function drawDeskChair(
  ctx: CanvasRenderingContext2D,
  cx: number,
  floorY: number,
  u: number,
  rot = 0
) {
  const sw = Math.max(3.5, u * 0.0072);
  ctx.save();
  ctx.translate(cx, floorY);
  ctx.rotate(rot);

  // Oparcie
  rr(ctx, -u * 0.125, -u * 0.43, u * 0.25, u * 0.22, u * 0.036);
  fillStroke(ctx, '#2a3244', sw);
  // Żółty pasek gamingowy
  rr(ctx, -u * 0.085, -u * 0.39, u * 0.17, u * 0.035, u * 0.012);
  ctx.fillStyle = '#ffe600';
  ctx.fill();

  // Siedzisko
  rr(ctx, -u * 0.135, -u * 0.20, u * 0.27, u * 0.048, u * 0.018);
  fillStroke(ctx, '#1b1f29', sw);

  // Noga + kółka
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.15;
  ctx.beginPath();
  ctx.moveTo(0, -u * 0.15);
  ctx.lineTo(0, -u * 0.035);
  ctx.moveTo(-u * 0.11, -u * 0.025);
  ctx.lineTo(u * 0.11, -u * 0.025);
  ctx.stroke();

  for (const wx of [-u * 0.11, 0, u * 0.11]) {
    ctx.beginPath();
    ctx.arc(wx, -u * 0.01, u * 0.017, 0, TAU);
    fillStroke(ctx, '#374151', sw * 0.6);
  }
  ctx.restore();
}

/** Biurko przed ODLOTkiem (zasłania dolną część siedzącej postaci; w S21 odlatuje!). */
function drawDeskFront(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  floorY: number,
  u: number,
  rot = 0
) {
  const sw = Math.max(3.5, u * 0.0075);
  const topH = u * 0.042;
  const legH = Math.max(u * 0.12, floorY - (dy + topH));

  ctx.save();
  ctx.translate(dx + dw / 2, dy + topH / 2);
  ctx.rotate(rot);
  ctx.translate(-(dx + dw / 2), -(dy + topH / 2));

  // Nogi biurka
  const legW = u * 0.034;
  rr(ctx, dx + dw * 0.05, dy + topH - 2, legW, legH, u * 0.008);
  fillStroke(ctx, '#3a2d24', sw * 0.85);
  rr(ctx, dx + dw * 0.95 - legW, dy + topH - 2, legW, legH, u * 0.008);
  fillStroke(ctx, '#3a2d24', sw * 0.85);

  // Tylna listwa pod blatem (dodaje stabilności)
  rr(ctx, dx + dw * 0.05 + legW, dy + topH - 2, dw * 0.9 - legW * 2, u * 0.06, u * 0.006);
  fillStroke(ctx, '#7d5535', sw * 0.7);

  // Blat biurka
  rr(ctx, dx, dy, dw, topH, u * 0.014);
  fillStroke(ctx, '#c79563', sw);

  // Jasna krawędź blatu
  ctx.fillStyle = 'rgba(255, 240, 215, 0.35)';
  ctx.fillRect(dx + u * 0.014, dy + sw * 0.45, dw - u * 0.028, topH * 0.26);

  ctx.restore();
}

/** Lampka biurkowa (w S21 pierwsza odlatuje na Vinted!). */
function drawDeskLamp(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  u: number,
  rot = 0
) {
  const sw = Math.max(3.2, u * 0.007);
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(rot);

  // Podstawa
  rr(ctx, -u * 0.052, -u * 0.02, u * 0.104, u * 0.022, u * 0.01);
  fillStroke(ctx, '#2b3242', sw);

  // Ramię łamane
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -u * 0.02);
  ctx.lineTo(-u * 0.035, -u * 0.14);
  ctx.lineTo(u * 0.055, -u * 0.22);
  ctx.stroke();

  // Klosz
  ctx.beginPath();
  ctx.moveTo(u * 0.032, -u * 0.24);
  ctx.lineTo(u * 0.108, -u * 0.20);
  ctx.lineTo(u * 0.088, -u * 0.145);
  ctx.lineTo(u * 0.018, -u * 0.185);
  ctx.closePath();
  fillStroke(ctx, '#ffe600', sw * 0.9);

  ctx.restore();
}

/** Szklanka z wodą (przechyla się w zwolnionym tempie w S1!). */
function drawWaterGlass(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  u: number,
  tiltRad: number,
  fillLevel: number
) {
  const sw = Math.max(3, u * 0.0068);
  const gw = u * 0.064;
  const gh = u * 0.105;

  ctx.save();
  // Obrót wokół prawej dolnej krawędzi, żeby realistycznie przewracała się w prawo
  ctx.translate(cx + gw * 0.42, bottomY);
  ctx.rotate(tiltRad);
  ctx.translate(-gw * 0.42, 0);

  // Szkło (półprzezroczyste)
  ctx.beginPath();
  ctx.moveTo(-gw * 0.44, 0);
  ctx.lineTo(-gw * 0.52, -gh);
  ctx.lineTo(gw * 0.52, -gh);
  ctx.lineTo(gw * 0.44, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(235, 248, 255, 0.72)';
  ctx.fill();

  // Woda w środku
  if (fillLevel > 0.02) {
    const wh = gh * 0.78 * clamp01(fillLevel);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#38d3ff';
    ctx.fillRect(-gw, -wh, gw * 2, wh + 4);
    ctx.fillStyle = '#92f0ff';
    ctx.fillRect(-gw, -wh, gw * 2, u * 0.01);
    ctx.restore();
  }

  // Obrys szklanki + biały błysk
  ctx.beginPath();
  ctx.moveTo(-gw * 0.44, 0);
  ctx.lineTo(-gw * 0.52, -gh);
  ctx.lineTo(gw * 0.52, -gh);
  ctx.lineTo(gw * 0.44, 0);
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = sw * 0.55;
  ctx.beginPath();
  ctx.moveTo(-gw * 0.3, -gh * 0.82);
  ctx.lineTo(-gw * 0.25, -gh * 0.18);
  ctx.stroke();

  ctx.restore();
}

/** Czapka ODLOTka rysowana IDENTYCZNIE jak w `drawCharacter.ts` (`case 'cap'`) — do animacji odlotu w scenie 19! */
function drawOdlotekCap(
  ctx: CanvasRenderingContext2D,
  headCenterX: number,
  headTopY: number,
  charScale: number,
  rot = 0
) {
  const hw = 196 * 1.02 * 0.5;
  const strokeW = 14;
  ctx.save();
  ctx.translate(headCenterX, headTopY);
  ctx.rotate(rot);
  ctx.scale(charScale, charScale);

  // Korona czapki
  ctx.beginPath();
  ctx.moveTo(-hw * 0.96, 42);
  ctx.bezierCurveTo(-hw * 0.94, -26, hw * 0.94, -26, hw * 0.96, 42);
  ctx.closePath();
  ctx.fillStyle = '#1b1f29';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Biały błysk
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(5, strokeW * 0.45);
  ctx.beginPath();
  ctx.moveTo(-hw * 0.56, 8);
  ctx.quadraticCurveTo(-hw * 0.36, -4, -hw * 0.16, -4);
  ctx.stroke();

  // Daszek
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeW * 0.95;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.98, 42);
  ctx.lineTo(hw * 1.48, 38);
  ctx.stroke();

  // Napis ODLOT
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(hw * 2 * 0.18)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ODLOT', 0, 22);

  ctx.restore();
}

/** Wisząca papierowa metka z ceną (używana w S24 oraz na bluzie ODLOTka w S27a–S29!). */
function drawPriceTag(
  ctx: CanvasRenderingContext2D,
  pinX: number,
  pinY: number,
  tw: number,
  th: number,
  title: string,
  price: string,
  u: number,
  swayRad = 0,
  opts: { accent?: string; compact?: boolean } = {}
) {
  const sw = Math.max(2.6, u * 0.0062);
  ctx.save();
  ctx.translate(pinX, pinY);
  ctx.rotate(swayRad);

  // Sznureczek
  ctx.strokeStyle = '#d92638';
  ctx.lineWidth = Math.max(2, sw * 0.55);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, th * 0.22);
  ctx.stroke();

  // Kartonik metki
  const ty = th * 0.18;
  rr(ctx, -tw / 2, ty, tw, th, u * 0.014);
  fillStroke(ctx, '#fffbeb', sw);

  // Dziurka na sznurek
  ctx.beginPath();
  ctx.arc(0, ty + th * 0.15, Math.max(3, tw * 0.048), 0, TAU);
  fillStroke(ctx, '#d92638', sw * 0.45);

  if (opts.compact) {
    ctx.fillStyle = opts.accent ?? '#d92638';
    ctx.font = `900 ${Math.round(th * 0.44)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(price, 0, ty + th * 0.62, tw * 0.86);
  } else {
    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(th * 0.22)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 0, ty + th * 0.42, tw * 0.88);

    ctx.fillStyle = opts.accent ?? '#09b1ba';
    ctx.font = `900 ${Math.round(th * 0.34)}px ${FONT_UI}`;
    ctx.fillText(price, 0, ty + th * 0.74, tw * 0.88);
  }

  ctx.restore();
}

/** Mała walizka stojąca przy ODLOTku w finale (S27a, S27b, S28). */
function drawSuitcase(ctx: CanvasRenderingContext2D, cx: number, floorY: number, u: number) {
  const sw = Math.max(3.2, u * 0.007);
  const kw = u * 0.19;
  const kh = u * 0.145;

  ctx.save();
  ctx.translate(cx, floorY);

  // Rączka
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.1;
  ctx.beginPath();
  ctx.arc(0, -kh, kw * 0.2, Math.PI, 0);
  ctx.stroke();

  // Korpus walizki
  rr(ctx, -kw / 2, -kh, kw, kh, u * 0.018);
  fillStroke(ctx, '#8c532c', sw);

  // Paski + klamry
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(-kw * 0.31, -kh + sw * 0.4, kw * 0.09, kh - sw * 0.8);
  ctx.fillRect(kw * 0.22, -kh + sw * 0.4, kw * 0.09, kh - sw * 0.8);
  // Narożniki
  ctx.fillStyle = '#5c341a';
  rr(ctx, -kw / 2, -kh, kw * 0.14, kh * 0.24, u * 0.008);
  ctx.fill();
  rr(ctx, kw / 2 - kw * 0.14, -kh, kw * 0.14, kh * 0.24, u * 0.008);
  ctx.fill();

  ctx.restore();
}

/** Drzwi wejściowe po prawej stronie pustego mieszkania + fale dźwiękowe dzwonka „DING-DONG!”. */
function drawRightFrontDoor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  ringStrength: number,
  time: number
) {
  const sw = Math.max(3.5, u * 0.0075);
  const floorY = h * 0.81;
  const dx = w * 0.805;
  const dw = w * 0.14;
  const dy = h * 0.2;
  const dh = floorY - dy;

  // Futryna + skrzydło
  rr(ctx, dx - u * 0.014, dy - u * 0.014, dw + u * 0.028, dh + u * 0.014, u * 0.01);
  fillStroke(ctx, '#5c3c24', sw * 0.9);
  rr(ctx, dx, dy, dw, dh, u * 0.006);
  fillStroke(ctx, '#8c5d36', sw * 0.85);

  // Wizjer + klamka
  ctx.beginPath();
  ctx.arc(dx + dw * 0.5, dy + dh * 0.28, u * 0.01, 0, TAU);
  fillStroke(ctx, '#e2e8f0', sw * 0.5);
  rr(ctx, dx + dw * 0.14, dy + dh * 0.54, dw * 0.22, u * 0.016, u * 0.008);
  fillStroke(ctx, '#f2c200', sw * 0.55);

  // Puszka dzwonka obok drzwi
  const bellX = dx - u * 0.055;
  const bellY = dy + dh * 0.14;
  const shake = ringStrength > 0 ? Math.sin(time * 48) * u * 0.008 * ringStrength : 0;
  rr(ctx, bellX + shake, bellY, u * 0.036, u * 0.052, u * 0.008);
  fillStroke(ctx, '#fffef5', sw * 0.65);

  if (ringStrength > 0.05) {
    ctx.save();
    ctx.globalAlpha = clamp01(ringStrength);
    // Żółto-czarne fale dzwonka
    ctx.strokeStyle = '#ffe600';
    ctx.lineWidth = sw * 0.9;
    for (let i = 1; i <= 3; i++) {
      const rad = u * (0.04 + i * 0.032 + ((time * 2.2) % 0.02));
      ctx.beginPath();
      ctx.arc(bellX + u * 0.018, bellY + u * 0.026, rad, Math.PI * 0.65, Math.PI * 1.35);
      ctx.stroke();
    }
    // Dymek „DING-DONG!”
    const bx = dx - u * 0.24;
    const by = dy - u * 0.02;
    rr(ctx, bx, by, u * 0.22, u * 0.068, u * 0.016);
    fillStroke(ctx, '#ffe600', sw * 0.75);
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(u * 0.028)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DING-DONG!', bx + u * 0.11, by + u * 0.036, u * 0.19);
    ctx.restore();
  }
}

/** Prosty rysunek serduszka (do zalewu serduszek z TikToka w S16, S27a, S27b). */
function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill = '#ff2a5f', rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.38);
  ctx.bezierCurveTo(-size * 0.9, -size * 0.18, -size * 0.65, -size * 0.92, 0, -size * 0.36);
  ctx.bezierCurveTo(size * 0.65, -size * 0.92, size * 0.9, -size * 0.18, 0, size * 0.38);
  ctx.closePath();
  fillStroke(ctx, fill, Math.max(2, size * 0.14));
  ctx.restore();
}

/** Wektorowe ikony UI i automatu — działają identycznie na Linuxie, Windowsie, macOS i w przeglądarce (zero brakujących emoji!). */
function drawVectorIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'globe' | 'gallery' | 'chat' | 'music' | 'note' | 'gear' | 'search' | 'clock' | 'cherry' | 'bell' | 'diamond' | 'star',
  cx: number,
  cy: number,
  size: number,
  color = '#ffffff'
) {
  const r = size * 0.42;
  const lw = Math.max(1.8, size * 0.085);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;

  if (kind === 'globe') {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.48, r, 0, 0, TAU);
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
  } else if (kind === 'gallery') {
    rr(ctx, -r, -r * 0.82, r * 2, r * 1.64, r * 0.22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.4, -r * 0.3, r * 0.22, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.65);
    ctx.lineTo(-r * 0.15, -r * 0.05);
    ctx.lineTo(r * 0.28, r * 0.36);
    ctx.lineTo(r * 0.56, r * 0.06);
    ctx.lineTo(r * 0.86, r * 0.65);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'chat') {
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.08, r, r * 0.76, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, r * 0.42);
    ctx.lineTo(-r * 0.85, r * 0.96);
    ctx.lineTo(-r * 0.05, r * 0.62);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'music') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, r * 0.45);
    ctx.lineTo(-r * 0.25, -r * 0.72);
    ctx.lineTo(r * 0.68, -r * 0.9);
    ctx.lineTo(r * 0.68, r * 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-r * 0.48, r * 0.52, r * 0.34, r * 0.24, -0.3, 0, TAU);
    ctx.ellipse(r * 0.45, r * 0.32, r * 0.34, r * 0.24, -0.3, 0, TAU);
    ctx.fill();
  } else if (kind === 'note') {
    rr(ctx, -r * 0.76, -r * 0.9, r * 1.52, r * 1.8, r * 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.35); ctx.lineTo(r * 0.42, -r * 0.35);
    ctx.moveTo(-r * 0.42, r * 0.06); ctx.lineTo(r * 0.42, r * 0.06);
    ctx.moveTo(-r * 0.42, r * 0.46); ctx.lineTo(r * 0.16, r * 0.46);
    ctx.stroke();
  } else if (kind === 'gear') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56);
      ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
      ctx.stroke();
    }
  } else if (kind === 'search') {
    ctx.beginPath();
    ctx.arc(-r * 0.18, -r * 0.18, r * 0.62, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.28, r * 0.28);
    ctx.lineTo(r * 0.9, r * 0.9);
    ctx.stroke();
  } else if (kind === 'clock') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r * 0.5);
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.42, r * 0.18);
    ctx.stroke();
  } else if (kind === 'cherry') {
    // Dwie czerwone wisienki + zielona łodyżka
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = lw * 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.28);
    ctx.quadraticCurveTo(-r * 0.1, -r * 0.85, r * 0.18, -r * 0.92);
    ctx.moveTo(r * 0.46, r * 0.34);
    ctx.quadraticCurveTo(r * 0.42, -r * 0.52, r * 0.18, -r * 0.92);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, lw * 0.75);
    ctx.beginPath();
    ctx.arc(-r * 0.46, r * 0.44, r * 0.46, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.46, r * 0.5, r * 0.46, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-r * 0.6, r * 0.3, r * 0.12, 0, TAU);
    ctx.arc(r * 0.32, r * 0.36, r * 0.12, 0, TAU);
    ctx.fill();
  } else if (kind === 'bell') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, r * 0.56);
    ctx.bezierCurveTo(-r * 0.65, -r * 0.78, r * 0.65, -r * 0.78, r * 0.8, r * 0.56);
    ctx.closePath();
    fillStroke(ctx, '#f59e0b', Math.max(1.5, lw * 0.75));
    ctx.beginPath();
    ctx.arc(0, r * 0.72, r * 0.22, 0, TAU);
    fillStroke(ctx, '#d97706', Math.max(1.4, lw * 0.65));
  } else if (kind === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.95);
    ctx.lineTo(r * 0.85, -r * 0.18);
    ctx.lineTo(0, r * 0.95);
    ctx.lineTo(-r * 0.85, -r * 0.18);
    ctx.closePath();
    fillStroke(ctx, '#0ea5e9', Math.max(1.5, lw * 0.75));
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = Math.max(1.2, lw * 0.55);
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, -r * 0.18);
    ctx.lineTo(r * 0.68, -r * 0.18);
    ctx.stroke();
  } else if (kind === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 0.98 : r * 0.45;
      const sx = Math.cos(a) * rad;
      const sy = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    fillStroke(ctx, color, Math.max(1.5, lw * 0.75));
  }

  ctx.restore();
}

/** Miniaturowa ikona drewnianej skrzynki Fortnite (zamkniętej lub otwartej!). */
function drawChest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  cw: number,
  ch: number,
  openFrac: number,
  golden: boolean,
  u: number
) {
  const sw = Math.max(2.4, u * 0.0055);
  const bodyColor = golden ? '#f4b41a' : '#8b5a2b';
  const trimColor = golden ? '#fff3a1' : '#5e6b7a';

  ctx.save();
  ctx.translate(cx, bottomY);

  // Dół skrzyni
  rr(ctx, -cw / 2, -ch * 0.68, cw, ch * 0.68, cw * 0.08);
  fillStroke(ctx, bodyColor, sw);
  // Okucie
  ctx.fillStyle = trimColor;
  ctx.fillRect(-cw * 0.5 + sw * 0.3, -ch * 0.68 + sw * 0.3, cw - sw * 0.6, ch * 0.14);

  // Wieko (odchyla się w górę wraz z `openFrac`)
  ctx.save();
  ctx.translate(-cw * 0.48, -ch * 0.68);
  ctx.rotate(-clamp01(openFrac) * 1.15);
  rr(ctx, 0, -ch * 0.34, cw * 0.96, ch * 0.34, [cw * 0.12, cw * 0.12, 3, 3]);
  fillStroke(ctx, bodyColor, sw);
  ctx.restore();

  // Zamek
  rr(ctx, -cw * 0.1, -ch * 0.72, cw * 0.2, ch * 0.22, cw * 0.04);
  fillStroke(ctx, trimColor, sw * 0.65);

  ctx.restore();
}

/** Miniaturowy portret ODLOTka do ogłoszeń Vinted (S23, S28) i podglądu selfie (S15). */
function drawMiniOdlotekFace(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  opts: { withCap?: boolean; emotion?: 'neutral' | 'surprised' | 'sad' } = {}
) {
  const sw = Math.max(2.2, size * 0.065);
  const bw = size * 0.62;
  const bh = size * 0.78;
  ctx.save();
  ctx.translate(cx, cy);

  // Biała kapsuła ciała
  rr(ctx, -bw / 2, -bh * 0.46, bw, bh, [bw * 0.48, bw * 0.48, bw * 0.22, bw * 0.22]);
  fillStroke(ctx, '#ffffff', sw);

  // Ciemna bluza
  rr(ctx, -bw * 0.48, bh * 0.02, bw * 0.96, bh * 0.34, bw * 0.14);
  fillStroke(ctx, '#1b1f29', sw * 0.85);
  // Żółte sznurki
  ctx.strokeStyle = '#ffe600';
  ctx.lineWidth = sw * 0.55;
  ctx.beginPath();
  ctx.moveTo(-bw * 0.1, bh * 0.04);
  ctx.lineTo(-bw * 0.1, bh * 0.18);
  ctx.moveTo(bw * 0.1, bh * 0.04);
  ctx.lineTo(bw * 0.1, bh * 0.18);
  ctx.stroke();

  // Oczy
  ctx.fillStyle = INK;
  const eyeR = opts.emotion === 'surprised' ? size * 0.048 : size * 0.036;
  ctx.beginPath();
  ctx.arc(-bw * 0.22, -bh * 0.15, eyeR, 0, TAU);
  ctx.arc(bw * 0.22, -bh * 0.15, eyeR, 0, TAU);
  ctx.fill();

  // Nosek
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.65;
  ctx.beginPath();
  ctx.arc(0, -bh * 0.12, bw * 0.07, -0.8, 1.3);
  ctx.stroke();

  // Usta
  ctx.beginPath();
  if (opts.emotion === 'surprised') {
    ctx.arc(0, -bh * 0.01, size * 0.045, 0, TAU);
    ctx.fill();
  } else if (opts.emotion === 'sad') {
    ctx.arc(0, bh * 0.03, bw * 0.11, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    ctx.moveTo(-bw * 0.12, -bh * 0.02);
    ctx.lineTo(bw * 0.12, -bh * 0.02);
    ctx.stroke();
  }

  // Czapka opcjonalnie
  if (opts.withCap) {
    ctx.beginPath();
    ctx.moveTo(-bw * 0.52, -bh * 0.34);
    ctx.quadraticCurveTo(0, -bh * 0.68, bw * 0.52, -bh * 0.34);
    ctx.closePath();
    fillStroke(ctx, '#1b1f29', sw * 0.85);
    ctx.beginPath();
    ctx.moveTo(-bw * 0.52, -bh * 0.34);
    ctx.lineTo(bw * 0.72, -bh * 0.36);
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// 4. WARSTWA ZA POSTACIAMI (`drawWodaSetBack`)
// ============================================================================

export function drawWodaSetBack(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  w: number,
  h: number,
  sceneTime: number,
  duration: number
) {
  if (!isWodaScene(scene)) return;
  const u = Math.min(w, h);
  const t = clamp01(sceneTime / Math.max(0.5, duration));
  const floorY = h * 0.81;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Sceny w umeblowanym pokoju (S1, S8, S11, S13, S18, S19, S20, S21)
  if (scene.background === 'room-woda-desk') {
    // 1. Plakat na ścianie (czyste miejsce między oknem a panelem telefonu; w S21 odlatuje na 0.66..0.90)
    if (scene.id === 'woda-21-wyprzedaz') {
      const fly = easeInOut(lerp01(t, 0.66, 0.9));
      if (fly < 0.99) {
        drawWallPoster(ctx, w * 0.43 + fly * w * 0.25, h * 0.11 - fly * h * 0.55, w * 0.125, h * 0.25, u, fly * 0.9);
      }
    } else if (scene.id !== 'woda-13-niesprawiedliwosc') {
      drawWallPoster(ctx, w * 0.43, h * 0.11, w * 0.125, h * 0.25, u);
    }

    // 2. Dywan na podłodze (w S21 zawija się i ucieka w prawo na 0.40..0.62)
    if (scene.id !== 'woda-21-wyprzedaz') {
      drawFloorRug(ctx, w * 0.47, h * 0.88, w * 0.48, h * 0.12, u);
    } else {
      const fly = easeInOut(lerp01(t, 0.40, 0.64));
      if (fly < 0.99) {
        drawFloorRug(ctx, w * 0.47 + fly * w * 0.72, h * 0.88 - fly * h * 0.24, w * 0.48, h * 0.12, u, -fly * 0.5);
      }
    }

    // 3. Scena 13: komediowa wizualizacja poszukiwań — rosnący stos otwartych skrzynek w tle!
    if (scene.id === 'woda-13-niesprawiedliwosc') {
      drawScene13ChestMontageBack(ctx, w, h, u, t, sceneTime);
    }

    // 4. Krzesło biurowe za ODLOTkiem:
    //    - S11: podjeżdża bliżej biurka razem z ODLOTkiem
    //    - S20: wyjeżdża w lewo poza kadr dokładnie na „SPRZEDANE” (0.36..0.62)!
    //    - S21: krzesła już nie ma (sprzedane w S20!)
    if (scene.id === 'woda-11-fortnite') {
      const cx = lerp(w * 0.29, w * 0.36, easeInOut(lerp01(t, 0.18, 0.65)));
      drawDeskChair(ctx, cx, floorY + h * 0.03, u);
    } else if (scene.id === 'woda-20-krzeslo') {
      const zip = easeInOut(lerp01(t, 0.36, 0.62));
      if (zip < 0.99) {
        drawDeskChair(ctx, w * 0.34 - zip * w * 0.52, floorY + h * 0.03 - zip * h * 0.06, u, -zip * 0.38);
      }
    } else if (scene.id !== 'woda-21-wyprzedaz') {
      drawDeskChair(ctx, w * 0.34, floorY + h * 0.03, u);
    }
  }

  // Puste mieszkanie — szerokie ujęcia z drzwiami po prawej (S24, S27a, S27b)
  if (scene.id === 'woda-24-obraza') {
    drawRightFrontDoor(ctx, w, h, u, 0, sceneTime);
  } else if (scene.id === 'woda-27a-final-kariera') {
    const ring = t < 0.42 ? Math.sin(lerp01(t, 0.04, 0.42) * Math.PI) : 0;
    drawRightFrontDoor(ctx, w, h, u, ring, sceneTime);
    drawSuitcase(ctx, w * 0.20, floorY + h * 0.02, u);
  } else if (scene.id === 'woda-27b-final-wartosc') {
    const ring = t > 0.64 ? Math.sin(lerp01(t, 0.64, 0.98) * Math.PI) : 0;
    drawRightFrontDoor(ctx, w, h, u, ring, sceneTime);
    drawSuitcase(ctx, w * 0.20, floorY + h * 0.02, u);
  } else if (scene.id === 'woda-28-kupujacy') {
    drawSuitcase(ctx, w * 0.13, floorY + h * 0.02, u);
  }

  ctx.restore();
}

/** S13: W tle stos pustych skrzynek Fortnite i bezwartościowe graty wypadające przy otwieraniu. */
function drawScene13ChestMontageBack(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const sw = Math.max(2.5, u * 0.0055);
  // Lekko półprzezroczysta chmurka retrospekcji w tle
  ctx.save();
  ctx.fillStyle = 'rgba(255, 252, 232, 0.72)';
  rr(ctx, w * 0.04, h * 0.05, w * 0.56, h * 0.64, u * 0.035);
  ctx.fill();
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.25)';
  ctx.setLineDash([u * 0.015, u * 0.012]);
  ctx.lineWidth = sw * 0.8;
  ctx.stroke();
  ctx.setLineDash([]);

  // Etykieta retrospekcji (wyśrodkowana, z dala od krawędzi kadru)
  ctx.fillStyle = '#475569';
  ctx.font = `800 ${Math.round(u * 0.025)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.fillText('POPRZEDNIE 400 GODZIN:', w * 0.32, h * 0.105);

  // Rosnący stos pustych otwartych skrzynek po lewej i za ODLOTkiem
  const stackPositions = [
    { x: 0.13, y: 0.66, appear: 0.02 },
    { x: 0.24, y: 0.66, appear: 0.1 },
    { x: 0.18, y: 0.54, appear: 0.2 },
    { x: 0.12, y: 0.42, appear: 0.32 },
    { x: 0.23, y: 0.42, appear: 0.44 },
    { x: 0.18, y: 0.30, appear: 0.56 },
  ];
  for (const st of stackPositions) {
    const p = easeBackOut(lerp01(t, st.appear, st.appear + 0.12));
    if (p <= 0.01) continue;
    ctx.save();
    ctx.translate(w * st.x, h * st.y);
    ctx.scale(p, p);
    drawChest(ctx, 0, 0, u * 0.125, u * 0.095, 0.9, false, u);
    ctx.restore();
  }

  // Wylatujące „śmieci” z otwieranych skrzynek (stary but, szary bandaż, cegła, puszka)
  const junk = [
    { label: 'BUT', x0: 0.18, y0: 0.48, dx: -0.07, dy: -0.22, start: 0.12, color: '#78716c' },
    { label: 'BANDAŻ', x0: 0.24, y0: 0.44, dx: 0.11, dy: -0.24, start: 0.28, color: '#cbd5e1' },
    { label: 'CEGŁA', x0: 0.16, y0: 0.34, dx: 0.15, dy: -0.18, start: 0.44, color: '#b45309' },
    { label: 'PUSZKA', x0: 0.22, y0: 0.32, dx: -0.1, dy: -0.16, start: 0.56, color: '#94a3b8' },
  ];
  for (const item of junk) {
    const jp = lerp01(t, item.start, item.start + 0.28);
    if (jp <= 0 || jp >= 1) continue;
    const jx = w * (item.x0 + item.dx * jp);
    const jy = h * (item.y0 + item.dy * Math.sin(jp * Math.PI));
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(jp * 3.5 + time);
    rr(ctx, -u * 0.045, -u * 0.022, u * 0.09, u * 0.044, u * 0.008);
    fillStroke(ctx, item.color, sw * 0.7);
    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(u * 0.017)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, 0, 0, u * 0.08);
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// 5. WARSTWA PRZED POSTACIAMI (`drawWodaSetFront`) — CAŁA AKCJA I EKRANY TELEFONU!
// ============================================================================

export function drawWodaSetFront(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  w: number,
  h: number,
  sceneTime: number,
  duration: number
) {
  if (!isWodaScene(scene)) return;
  const u = Math.min(w, h);
  const t = clamp01(sceneTime / Math.max(0.5, duration));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (scene.id) {
    case 'woda-01-zalanie':
      drawFrontS01Zalanie(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-02-zycie':
      drawFrontS02Zycie(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-03-groza':
      drawFrontS03Groza(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-04-kasyno':
      drawFrontS04Kasyno(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-05-gracz':
      drawFrontS05Gracz(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-06-automat':
      drawFrontS06Automat(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-07-wygrana':
      drawFrontS07Wygrana(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-08-szacunek':
      drawFrontS08Szacunek(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-09-bank':
      drawFrontS09Bank(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-10a-podzial':
      drawFrontS10Podzial(ctx, w, h, u, t, sceneTime, false);
      break;
    case 'woda-10b-cisza':
      drawFrontS10Podzial(ctx, w, h, u, t, sceneTime, true);
      break;
    case 'woda-11-fortnite':
      drawFrontS11Fortnite(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-12-skrzynka':
      drawFrontS12Skrzynka(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-13-niesprawiedliwosc':
      drawFrontS13Niesprawiedliwosc(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-14-tiktok':
      drawFrontS14TikTok(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-15-sesja':
      drawFrontS15Sesja(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-16-miliony':
      drawFrontS16Miliony(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-17-porownanie':
      drawFrontS17Porownanie(ctx, w, h, u, t);
      break;
    case 'woda-18-vinted':
      drawFrontS18Vinted(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-19-czapka':
      drawFrontS19Czapka(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-20-krzeslo':
      drawFrontS20Krzeslo(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-21-wyprzedaz':
      drawFrontS21Wyprzedaz(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-22-mieszkanie':
      drawFrontS22Mieszkanie(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-23-ogloszenie':
      drawFrontS23Ogloszenie(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-24-obraza':
      drawFrontS24Obraza(ctx, w, h, u, sceneTime);
      break;
    case 'woda-25-wiadomosc':
      drawFrontS25Wiadomosc(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-26a-negocjacje':
      drawFrontS26Negocjacje(ctx, w, h, u, t, sceneTime, false);
      break;
    case 'woda-26b-zeszla':
      drawFrontS26Negocjacje(ctx, w, h, u, t, sceneTime, true);
      break;
    case 'woda-27a-final-kariera':
      drawFrontS27Final(ctx, w, h, u, t, sceneTime, false);
      break;
    case 'woda-27b-final-wartosc':
      drawFrontS27Final(ctx, w, h, u, t, sceneTime, true);
      break;
    case 'woda-28-kupujacy':
      drawFrontS28Kupujacy(ctx, w, h, u, t, sceneTime);
      break;
    case 'woda-29-ciecie':
      drawFrontS29Ciecie(ctx, w, h, u, t, sceneTime);
      break;
  }

  ctx.restore();
}

// ---------- SCENA 1 — Niewinne zalanie ----------
function drawFrontS01Zalanie(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const sw = Math.max(3.2, u * 0.007);
  const deskY = h * 0.67;
  const floorY = h * 0.84;

  // Blat biurka i lampka
  drawDeskFront(ctx, w * 0.12, deskY, w * 0.76, floorY, u);
  drawDeskLamp(ctx, w * 0.19, deskY, u);

  // Telefon leżący płasko na biurku (lekko w perspektywie)
  const phX = w * 0.615;
  const phY = deskY - u * 0.022;
  const phW = w * 0.16;
  const phH = u * 0.024;
  rr(ctx, phX, phY, phW, phH, u * 0.009);
  fillStroke(ctx, '#1b1f29', sw * 0.85);
  rr(ctx, phX + u * 0.012, phY + u * 0.004, phW - u * 0.024, phH - u * 0.008, u * 0.005);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();

  // Zeszyt/przekąska po prawej stronie biurka (po co sięga ODLOTek!)
  rr(ctx, w * 0.79, deskY - u * 0.044, u * 0.095, u * 0.044, u * 0.01);
  fillStroke(ctx, '#ff6b4a', sw * 0.75);

  // Szklanka wody przewraca się w zwolnionym tempie (0.24..0.68)
  const tip = easeInOut(lerp01(t, 0.24, 0.68));
  const tiltRad = tip * 1.48;
  const fillLevel = 1 - easeOut(lerp01(t, 0.42, 0.86)) * 0.85;
  const glassX = w * 0.505;

  // Linie ruchu wokół przewracającej się szklanki (zwolnione tempo!)
  if (tip > 0.05 && tip < 0.96) {
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.45)';
    ctx.lineWidth = sw * 0.55;
    ctx.beginPath();
    ctx.arc(glassX + u * 0.03, deskY - u * 0.02, u * 0.125, -Math.PI * 0.72, -Math.PI * 0.42 + tip * 0.5);
    ctx.stroke();
  }

  drawWaterGlass(ctx, glassX, deskY, u, tiltRad, fillLevel);

  // Strumień i rozbryzg wody lecący prosto na ekran telefonu!
  const splash = lerp01(t, 0.44, 0.88);
  if (splash > 0) {
    const mouthX = glassX + u * 0.095;
    const mouthY = deskY - u * 0.055;
    const targetX = phX + phW * 0.45;
    const targetY = phY + u * 0.004;

    // Łuk wody
    const arcEnd = easeOut(Math.min(1, splash * 1.45));
    ctx.save();
    ctx.strokeStyle = '#29c8ff';
    ctx.lineWidth = u * (0.022 - splash * 0.008);
    ctx.beginPath();
    ctx.moveTo(mouthX, mouthY);
    const ex = lerp(mouthX, targetX, arcEnd);
    const ey = lerp(mouthY, targetY, arcEnd) - Math.sin(arcEnd * Math.PI) * u * 0.055;
    ctx.quadraticCurveTo((mouthX + ex) * 0.5, mouthY - u * 0.045, ex, ey);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 0.42;
    ctx.stroke();
    ctx.restore();

    // Kałuża i kropelki rozbryzgu na ekranie telefonu
    const puddle = easeOut(lerp01(t, 0.56, 0.94));
    if (puddle > 0) {
      ctx.beginPath();
      ctx.ellipse(targetX, phY + u * 0.004, phW * 0.44 * puddle, u * 0.016 * puddle, 0, 0, TAU);
      fillStroke(ctx, '#4fe1ff', sw * 0.55);

      // Odskakujące kropelki
      for (let i = 0; i < 6; i++) {
        const ang = -Math.PI * (0.15 + i * 0.14);
        const dist = u * (0.025 + puddle * 0.075 * (0.7 + hash(i) * 0.5));
        const dx = targetX + Math.cos(ang) * dist;
        const dy = phY + Math.sin(ang) * dist + puddle * puddle * u * 0.03;
        ctx.beginPath();
        ctx.arc(dx, dy, u * (0.009 - puddle * 0.003), 0, TAU);
        fillStroke(ctx, '#6eeaff', sw * 0.4);
      }

      // Wyraźna główna Kropla formuje się na ekranie na końcu ujęcia!
      if (puddle > 0.45) {
        drawKropla(ctx, targetX + phW * 0.06, phY - u * 0.012, u * 0.022 * puddle, time);
      }
    }
  }
}

// ---------- SCENA 2 — Telefon żyje własnym życiem ----------
function drawFrontS02Zycie(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: 'rgba(255,255,255,0.85)' }, (sx, sy, scW, scH) => {
    // Tapeta ekranu głównego
    const grad = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    grad.addColorStop(0, '#dbeafe');
    grad.addColorStop(1, '#bfdbfe');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, scW, scH);

    // Siatka ikonek aplikacji (czyste wektorowe ikony — zero tofu!)
    const icons: Array<{
      label: string;
      color: string;
      gx: number;
      gy: number;
      kind: 'globe' | 'gallery' | 'chat' | 'music' | 'note' | 'gear';
    }> = [
      { label: 'Przeglądarka', color: '#2563eb', gx: 0.25, gy: 0.26, kind: 'globe' },
      { label: 'Galeria', color: '#f59e0b', gx: 0.55, gy: 0.26, kind: 'gallery' },
      { label: 'Wiadomości', color: '#10b981', gx: 0.82, gy: 0.26, kind: 'chat' },
      { label: 'Muzyka', color: '#ec4899', gx: 0.25, gy: 0.52, kind: 'music' },
      { label: 'Notatki', color: '#eab308', gx: 0.55, gy: 0.52, kind: 'note' },
      { label: 'Ustawienia', color: '#64748b', gx: 0.82, gy: 0.52, kind: 'gear' },
    ];
    const ic = scW * 0.17;
    for (const icon of icons) {
      const ix = sx + scW * icon.gx - ic / 2;
      const iy = sy + scH * icon.gy - ic / 2;
      rr(ctx, ix, iy, ic, ic, ic * 0.24);
      fillStroke(ctx, icon.color, Math.max(2, u * 0.0045));
      drawVectorIcon(ctx, icon.kind, ix + ic / 2, iy + ic / 2, ic * 0.7, '#ffffff');

      ctx.fillStyle = INK;
      ctx.font = `700 ${Math.round(scH * 0.027)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon.label, ix + ic / 2, iy + ic + scH * 0.032, ic * 1.45);
    }

    // Pozycja Kropli: jedzie w lewo (0..0.32), w prawo (0.32..0.64), i klika przeglądarkę (0.64..0.82)
    let kx = 0.5;
    let ky = 0.62;
    let tapping = false;
    if (t < 0.32) {
      const p = easeInOut(t / 0.32);
      kx = lerp(0.55, 0.2, p);
      ky = lerp(0.68, 0.62, p);
    } else if (t < 0.64) {
      const p = easeInOut((t - 0.32) / 0.32);
      kx = lerp(0.2, 0.82, p);
      ky = lerp(0.62, 0.56, p);
    } else {
      const p = easeInOut(lerp01(t, 0.64, 0.78));
      kx = lerp(0.82, 0.25, p);
      ky = lerp(0.56, 0.26, p);
      tapping = t >= 0.75 && t <= 0.9;
    }

    // Otwierające się okno przeglądarki (0.78..1.0)
    const open = easeBackOut(lerp01(t, 0.78, 0.96));
    if (open > 0.02) {
      ctx.save();
      const bx = sx + scW * 0.25;
      const by = sy + scH * 0.26;
      ctx.translate(lerp(bx, sx + scW * 0.5, open), lerp(by, sy + scH * 0.53, open));
      ctx.scale(open, open);
      rr(ctx, -scW * 0.46, -scH * 0.41, scW * 0.92, scH * 0.82, u * 0.018);
      fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005));
      // Pasek adresu
      rr(ctx, -scW * 0.4, -scH * 0.34, scW * 0.8, scH * 0.1, u * 0.012);
      fillStroke(ctx, '#f1f5f9', Math.max(2, u * 0.004));
      drawVectorIcon(ctx, 'search', -scW * 0.32, -scH * 0.29, scH * 0.052, '#334155');
      ctx.fillStyle = '#334155';
      ctx.font = `700 ${Math.round(scH * 0.04)}px ${FONT_UI}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('Szukaj w sieci…', -scW * 0.24, -scH * 0.29, scW * 0.62);
      ctx.restore();
    }

    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.036, time, {
      tapping,
      trail: [
        { x: sx + scW * (kx - 0.04), y: sy + scH * (ky + 0.03) },
        { x: sx + scW * (kx - 0.08), y: sy + scH * (ky + 0.05) },
      ],
    });
  });
}

// ---------- SCENA 3 — Chwila grozy (pasek wyszukiwania + klawiatura sama stuka!) ----------
function drawFrontS03Groza(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#f8fafc' }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    // Pasek wyszukiwania
    const barY = sy + scH * 0.11;
    const barH = scH * 0.11;
    rr(ctx, sx + scW * 0.06, barY, scW * 0.88, barH, barH * 0.46);
    fillStroke(ctx, '#f1f5f9', Math.max(2.5, u * 0.005), '#2563eb');

    const typedFull = 'historia...';
    const typedCount = Math.min(typedFull.length, Math.floor(t * (typedFull.length + 2)));
    const typed = typedFull.slice(0, typedCount);
    const caret = Math.sin(time * 12) > 0 ? '|' : '';

    drawVectorIcon(ctx, 'search', sx + scW * 0.13, barY + barH * 0.5, scH * 0.056, '#2563eb');
    ctx.fillStyle = INK;
    ctx.font = `700 ${Math.round(scH * 0.046)}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${typed}${caret}`, sx + scW * 0.21, barY + barH * 0.52, scW * 0.70);

    // Sugestie „grozy” (zacierane / budzące panikę!)
    const suggestions = ['Ostatnio odwiedzane…', 'Historia przeglądania…', 'Otwórz karty prywatne…'];
    suggestions.forEach((sg, idx) => {
      const ry = barY + barH + scH * (0.045 + idx * 0.088);
      if (t > 0.15 + idx * 0.18) {
        rr(ctx, sx + scW * 0.07, ry, scW * 0.86, scH * 0.072, u * 0.01);
        ctx.fillStyle = idx === 1 ? '#fee2e2' : '#f8fafc';
        ctx.fill();
        drawVectorIcon(ctx, 'clock', sx + scW * 0.125, ry + scH * 0.036, scH * 0.04, idx === 1 ? '#b91c1c' : '#64748b');
        ctx.fillStyle = idx === 1 ? '#b91c1c' : '#475569';
        ctx.font = `700 ${Math.round(scH * 0.034)}px ${FONT_UI}`;
        ctx.fillText(sg, sx + scW * 0.19, ry + scH * 0.038, scW * 0.72);
      }
    });

    // Klawiatura ekranowa u dołu — klawisze same podskakują!
    const kbY = sy + scH * 0.57;
    const kbH = scH * 0.41;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(sx, kbY, scW, kbH);

    const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    const activeKeyIdx = Math.floor(time * 9.5) % 26;
    let keyCounter = 0;
    let activePos = { x: sx + scW * 0.5, y: kbY + kbH * 0.4 };

    rows.forEach((row, rIdx) => {
      const kw = (scW * 0.92) / 10;
      const kh = kbH * 0.25;
      const startX = sx + (scW - row.length * kw) / 2;
      const ry = kbY + kbH * (0.07 + rIdx * 0.29);
      for (let c = 0; c < row.length; c++) {
        const kx = startX + c * kw + 2;
        const isHit = keyCounter === activeKeyIdx;
        if (isHit) activePos = { x: kx + kw * 0.5, y: ry + kh * 0.5 };
        rr(ctx, kx, isHit ? ry - u * 0.01 : ry, kw - 4, kh - 4, u * 0.008);
        fillStroke(ctx, isHit ? '#38d3ff' : '#ffffff', Math.max(1.5, u * 0.003));
        ctx.fillStyle = INK;
        ctx.font = `800 ${Math.round(kh * 0.48)}px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(row[c], kx + (kw - 4) / 2, (isHit ? ry - u * 0.01 : ry) + (kh - 4) / 2);
        keyCounter++;
      }
    });

    // Kropla skacze po klawiaturze!
    drawKropla(ctx, activePos.x, activePos.y, u * 0.032, time, { tapping: true });
  });
}

// ---------- SCENA 4 — Kasyno ----------
function drawFrontS04Kasyno(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Chmurka westchnienia ulgi „uff…” u ODLOTka w pierwszej połowie sceny!
  if (t > 0.06 && t < 0.48) {
    const p = lerp01(t, 0.06, 0.48);
    ctx.save();
    ctx.globalAlpha = Math.sin(p * Math.PI);
    const cx = w * (0.31 + p * 0.055);
    const cy = h * (0.50 - p * 0.045);
    rr(ctx, cx, cy - u * 0.032, u * 0.115, u * 0.058, u * 0.025);
    fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005));
    ctx.fillStyle = '#475569';
    ctx.font = `800 ${Math.round(u * 0.028)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('uff…', cx + u * 0.058, cy - u * 0.002);
    ctx.restore();
  }

  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#2e1065', darkStatus: true }, (sx, sy, scW, scH) => {
    // Kolorowe tło kasyna
    const bg = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    bg.addColorStop(0, '#3b0764');
    bg.addColorStop(0.5, '#6b21a8');
    bg.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = bg;
    ctx.fillRect(sx, sy, scW, scH);

    // Szyld neonowy z migającymi żarówkami
    rr(ctx, sx + scW * 0.07, sy + scH * 0.11, scW * 0.86, scH * 0.2, u * 0.02);
    fillStroke(ctx, '#facc15', Math.max(3, u * 0.006), '#ff3d8b');
    ctx.fillStyle = '#1e1b4b';
    ctx.font = `900 ${Math.round(scH * 0.072)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KASYNO 777', sx + scW * 0.5, sy + scH * 0.21, scW * 0.78);

    // Żarówki po obwodzie szyldu
    for (let i = 0; i < 8; i++) {
      const lit = (Math.floor(time * 6) + i) % 2 === 0;
      ctx.beginPath();
      ctx.arc(sx + scW * (0.12 + i * 0.108), sy + scH * 0.125, u * 0.007, 0, TAU);
      ctx.fillStyle = lit ? '#ffffff' : '#f59e0b';
      ctx.fill();
    }

    // 3 kafelki kolorowych automatów
    const games = [
      { title: 'MEGA 7', bg: '#ef4444', kind: 'seven' as const },
      { title: 'OWOCKI', bg: '#22c55e', kind: 'cherry' as const },
      { title: 'JACKPOT', bg: '#3b82f6', kind: 'star' as const },
    ];
    games.forEach((g, idx) => {
      const gx = sx + scW * (0.07 + idx * 0.30);
      const gy = sy + scH * 0.37;
      const gw = scW * 0.26;
      const gh = scH * 0.28;
      rr(ctx, gx, gy, gw, gh, u * 0.016);
      fillStroke(ctx, g.bg, Math.max(2.5, u * 0.005));
      if (g.kind === 'seven') {
        ctx.fillStyle = '#ffe600';
        ctx.font = `900 ${Math.round(gh * 0.34)}px ${FONT_UI}`;
        ctx.fillText('777', gx + gw / 2, gy + gh * 0.42, gw * 0.85);
      } else if (g.kind === 'cherry') {
        drawVectorIcon(ctx, 'cherry', gx + gw / 2, gy + gh * 0.42, gh * 0.48);
      } else {
        drawVectorIcon(ctx, 'star', gx + gw / 2, gy + gh * 0.42, gh * 0.48, '#ffe600');
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(gh * 0.16)}px ${FONT_UI}`;
      ctx.fillText(g.title, gx + gw / 2, gy + gh * 0.78, gw * 0.88);
    });

    // Pulsujący przycisk ZAGRAJ
    const pulse = 1 + Math.sin(time * 7) * 0.04;
    ctx.save();
    ctx.translate(sx + scW * 0.5, sy + scH * 0.8);
    ctx.scale(pulse, pulse);
    rr(ctx, -scW * 0.36, -scH * 0.08, scW * 0.72, scH * 0.16, u * 0.02);
    fillStroke(ctx, '#22c55e', Math.max(3, u * 0.006));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.056)}px ${FONT_UI}`;
    ctx.fillText('ZAGRAJ TERAZ!', 0, 2, scW * 0.64);
    ctx.restore();

    const kx = lerp(0.32, 0.58, easeInOut(t));
    const ky = lerp(0.55, 0.78, easeInOut(t));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.036, time, { tapping: t > 0.7 });
  });
}

// ---------- SCENA 5 — Nowy gracz („KROPELKA”) ----------
function drawFrontS05Gracz(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#3b0764', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(sx, sy, scW, scH);

    // Nagłówek rejestracji
    ctx.fillStyle = '#581c87';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.13);
    ctx.fillStyle = '#ffe600';
    ctx.font = `900 ${Math.round(scH * 0.05)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('REJESTRACJA GRACZA', sx + scW * 0.5, sy + scH * 0.135, scW * 0.88);

    // Pole 1: Nazwa użytkownika -> KROPELKA
    const nameStr = 'KROPELKA';
    const nChars = Math.min(nameStr.length, Math.floor(lerp01(t, 0.04, 0.34) * (nameStr.length + 1)));
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.round(scH * 0.032)}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText('Nazwa użytkownika:', sx + scW * 0.08, sy + scH * 0.255);
    rr(ctx, sx + scW * 0.08, sy + scH * 0.285, scW * 0.84, scH * 0.11, u * 0.012);
    fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005), t < 0.38 ? '#00b4ff' : INK);
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(scH * 0.055)}px ${FONT_UI}`;
    ctx.fillText(nameStr.slice(0, nChars), sx + scW * 0.12, sy + scH * 0.343, scW * 0.76);

    // Pole 2: Hasło
    const passCount = Math.min(10, Math.floor(lerp01(t, 0.34, 0.56) * 11));
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.round(scH * 0.032)}px ${FONT_UI}`;
    ctx.fillText('Hasło:', sx + scW * 0.08, sy + scH * 0.445);
    rr(ctx, sx + scW * 0.08, sy + scH * 0.475, scW * 0.84, scH * 0.10, u * 0.012);
    fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005), t >= 0.34 && t < 0.58 ? '#00b4ff' : INK);
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scH * 0.052)}px ${FONT_UI}`;
    ctx.fillText('•'.repeat(passCount), sx + scW * 0.12, sy + scH * 0.53, scW * 0.76);

    // Checkbox regulaminu
    const checked = t >= 0.6;
    rr(ctx, sx + scW * 0.08, sy + scH * 0.62, scH * 0.068, scH * 0.068, u * 0.008);
    fillStroke(ctx, checked ? '#22c55e' : '#ffffff', Math.max(2.2, u * 0.0045));
    if (checked) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(scH * 0.05)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText('✓', sx + scW * 0.08 + scH * 0.034, sy + scH * 0.656);
    }
    ctx.fillStyle = '#334155';
    ctx.font = `700 ${Math.round(scH * 0.032)}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText('Akceptuję regulamin', sx + scW * 0.21, sy + scH * 0.656, scW * 0.72);

    // Przycisk ZAREJESTRUJ -> KONTO GOTOWE ✓
    const done = t >= 0.76;
    rr(ctx, sx + scW * 0.08, sy + scH * 0.76, scW * 0.84, scH * 0.14, u * 0.018);
    fillStroke(ctx, done ? '#16a34a' : '#7c3aed', Math.max(2.8, u * 0.0055));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.05)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText(done ? 'KONTO GOTOWE ✓' : 'ZAŁÓŻ KONTO', sx + scW * 0.5, sy + scH * 0.832, scW * 0.76);

    // Kropla błyskawicznie przeskakuje po polach!
    let kx = 0.75;
    let ky = 0.34;
    if (t < 0.34) {
      kx = lerp(0.18, 0.78, t / 0.34);
      ky = 0.34;
    } else if (t < 0.58) {
      kx = lerp(0.78, 0.65, (t - 0.34) / 0.24);
      ky = lerp(0.34, 0.52, (t - 0.34) / 0.24);
    } else if (t < 0.74) {
      kx = lerp(0.65, 0.14, (t - 0.58) / 0.16);
      ky = lerp(0.52, 0.65, (t - 0.58) / 0.16);
    } else {
      kx = lerp(0.14, 0.52, Math.min(1, (t - 0.74) / 0.14));
      ky = lerp(0.65, 0.83, Math.min(1, (t - 0.74) / 0.14));
    }
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.032, time, { tapping: true });
  });
}

/** Wspólny rysunek 3-bębnowego automatu na telefonie (S6 i S7). */
function drawPhoneSlotScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scW: number,
  scH: number,
  u: number,
  reelPositions: [number, number, number],
  spinPressed: boolean
) {
  const bg = ctx.createLinearGradient(sx, sy, sx, sy + scH);
  bg.addColorStop(0, '#2e1065');
  bg.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bg;
  ctx.fillRect(sx, sy, scW, scH);

  // Korpus automatu
  rr(ctx, sx + scW * 0.06, sy + scH * 0.11, scW * 0.88, scH * 0.58, u * 0.022);
  fillStroke(ctx, '#4c1d95', Math.max(3, u * 0.006), '#facc15');

  // Nagłówek JACKPOT
  ctx.fillStyle = '#ffe600';
  ctx.font = `900 ${Math.round(scH * 0.056)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★  JACKPOT 777  ★', sx + scW * 0.5, sy + scH * 0.175, scW * 0.78);

  // 3 bębny (wektorowe symbole: 7, wisienki, gwiazdka, dzwonek, diament)
  const symbols: Array<'seven' | 'cherry' | 'star' | 'bell' | 'diamond'> = [
    'seven',
    'cherry',
    'star',
    'bell',
    'diamond',
  ];
  const rw = scW * 0.24;
  const rh = scH * 0.39;
  const ry = sy + scH * 0.24;

  reelPositions.forEach((pos, idx) => {
    const rx = sx + scW * (0.11 + idx * 0.27);
    ctx.save();
    rr(ctx, rx, ry, rw, rh, u * 0.014);
    fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005));
    ctx.clip();

    const stepH = rh * 0.52;
    const baseIdx = Math.floor(pos);
    const frac = pos - baseIdx;

    for (let k = -1; k <= 2; k++) {
      const sym = symbols[((baseIdx + k) % symbols.length + symbols.length) % symbols.length];
      const cy = ry + rh * 0.5 + (k - frac) * stepH;
      if (sym === 'seven') {
        ctx.fillStyle = '#ef233c';
        ctx.font = `900 ${Math.round(rw * 0.74)}px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('7', rx + rw / 2, cy);
      } else {
        drawVectorIcon(ctx, sym, rx + rw / 2, cy, rw * 0.68, sym === 'star' ? '#facc15' : '#ffffff');
      }
    }

    // Linia środka wygranej
    ctx.strokeStyle = 'rgba(239, 35, 60, 0.35)';
    ctx.lineWidth = Math.max(2, u * 0.004);
    ctx.beginPath();
    ctx.moveTo(rx, ry + rh / 2);
    ctx.lineTo(rx + rw, ry + rh / 2);
    ctx.stroke();

    ctx.restore();
  });

  // Czerwony przycisk SPIN
  const btnY = sy + scH * (spinPressed ? 0.765 : 0.75);
  rr(ctx, sx + scW * 0.16, btnY, scW * 0.68, scH * 0.15, u * 0.022);
  fillStroke(ctx, spinPressed ? '#b91c1c' : '#ef233c', Math.max(3, u * 0.006));
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(scH * 0.064)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPIN', sx + scW * 0.5, btnY + scH * 0.078);
}

// ---------- SCENA 6 — Automat + kropla potu na czole ODLOTka! ----------
function drawFrontS06Automat(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Pojedyncza kropla potu spływająca po białym czole ODLOTka
  if (t > 0.18 && t < 0.94) {
    const sp = lerp01(t, 0.18, 0.94);
    const sweatX = w * 0.215;
    const sweatY = h * lerp(0.49, 0.57, easeInOut(sp));
    const sr = u * (0.015 * Math.sin(Math.min(1, sp * 1.15) * Math.PI * 0.85 + 0.15));
    ctx.save();
    ctx.translate(sweatX, sweatY);
    ctx.beginPath();
    ctx.moveTo(0, -sr * 1.3);
    ctx.bezierCurveTo(sr, 0, sr, sr * 1.1, 0, sr * 1.1);
    ctx.bezierCurveTo(-sr, sr * 1.1, -sr, 0, 0, -sr * 1.3);
    ctx.closePath();
    fillStroke(ctx, '#7ee8ff', Math.max(2, u * 0.004));
    ctx.restore();
  }

  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#2e1065', darkStatus: true }, (sx, sy, scW, scH) => {
    // Bębny najpierw przyspieszają po kliknięciu, potem zwalniają pod koniec ujęcia
    const spinT = lerp01(t, 0.15, 1.0);
    const spinCurve = 1 - Math.pow(1 - spinT, 2.2); // zwalnia pod koniec!
    const reels: [number, number, number] = [
      spinCurve * 14.3,
      spinCurve * 17.6 + 1.2,
      spinCurve * 20.8 + 2.4,
    ];
    const pressed = t >= 0.12 && t <= 0.26;
    drawPhoneSlotScreen(ctx, sx, sy, scW, scH, u, reels, pressed);

    const kx = lerp(0.28, 0.52, easeOut(lerp01(t, 0.02, 0.18)));
    const ky = lerp(0.55, 0.82, easeOut(lerp01(t, 0.02, 0.18)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.036, time, { tapping: pressed });
  });
}

// ---------- SCENA 7 — Wygrana 20 000 ZŁ + konfetti przyklejone do Kropli! ----------
function drawFrontS07Wygrana(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#2e1065', darkStatus: true }, (sx, sy, scW, scH) => {
    // Bębny zatrzymują się kolejno na „7” (indeks 0 = 0, 5, 10…)
    const r1 = lerp(4.2, 5.0, easeOut(lerp01(t, 0.0, 0.14)));
    const r2 = lerp(6.8, 10.0, easeOut(lerp01(t, 0.04, 0.24)));
    const r3 = lerp(8.5, 15.0, easeOut(lerp01(t, 0.08, 0.34)));
    drawPhoneSlotScreen(ctx, sx, sy, scW, scH, u, [r1, r2, r3], false);

    // Krótka pauza (0.34..0.43), a potem BŁYSK + KONFETTI + WIELKI NAPIS!
    const winP = lerp01(t, 0.43, 1.0);
    if (winP > 0) {
      // Rozbłysk ekranu
      const flash = Math.max(0, 1 - winP * 4.5);
      if (flash > 0.01) {
        ctx.fillStyle = `rgba(255, 245, 160, ${(flash * 0.85).toFixed(3)})`;
        ctx.fillRect(sx, sy, scW, scH);
      }

      // Papierowe prostokątne konfetti (zgodne ze scenariuszem!)
      const colors = ['#ffe600', '#ff3d8b', '#00d8ff', '#22c55e', '#ff6b2b'];
      for (let i = 0; i < 24; i++) {
        const cx = sx + scW * (0.06 + hash(i * 5.3) * 0.88);
        const cy = sy + scH * ((hash(i * 11.7) * 0.4 + winP * (0.65 + hash(i * 3.1) * 0.55)) % 1.05);
        const rot = time * (3 + hash(i) * 4) + i;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(-u * 0.014, -u * 0.007, u * 0.028, u * 0.014);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-u * 0.014, -u * 0.007, u * 0.028, u * 0.014);
        ctx.restore();
      }

      // Wielki napis WYGRANA: 20 000 ZŁ
      const pop = easeBackOut(lerp01(t, 0.45, 0.62));
      ctx.save();
      ctx.translate(sx + scW * 0.5, sy + scH * 0.46);
      ctx.scale(pop, pop);
      rr(ctx, -scW * 0.45, -scH * 0.18, scW * 0.9, scH * 0.36, u * 0.024);
      fillStroke(ctx, '#ffe600', Math.max(3.5, u * 0.0075));
      ctx.fillStyle = '#b91c1c';
      ctx.font = `900 ${Math.round(scH * 0.062)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WYGRANA:', 0, -scH * 0.068, scW * 0.8);
      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(scH * 0.115)}px ${FONT_UI}`;
      ctx.fillText('20 000 ZŁ', 0, scH * 0.068, scW * 0.84);
      ctx.restore();
    }

    // Kropla spokojnie przesuwa się przez ekran z przyklejonym kawałkiem konfetti!
    const kx = lerp(0.18, 0.84, easeInOut(lerp01(t, 0.48, 0.96)));
    drawKropla(ctx, sx + scW * kx, sy + scH * 0.8, u * 0.038, time, { confettiStuck: winP > 0.05 });
  });
}

// ---------- SCENA 8 — Szacunek do specjalisty (ukłon przy biurku, Kropla go ignoruje) ----------
function drawFrontS08Szacunek(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const deskY = h * 0.68;
  drawDeskFront(ctx, w * 0.10, deskY, w * 0.56, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.16, deskY, u);

  // Powiększony kadr telefonu po prawej, żeby widać było, jak Kropla obojętnie przejeżdża obok
  drawPhoneFrame(ctx, w * 0.58, h * 0.12, w * 0.33, h * 0.64, u, { statusBg: '#2e1065', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#3b0764';
    ctx.fillRect(sx, sy, scW, scH);
    rr(ctx, sx + scW * 0.08, sy + scH * 0.18, scW * 0.84, scH * 0.28, u * 0.018);
    fillStroke(ctx, '#ffe600', Math.max(2.5, u * 0.005));
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scH * 0.085)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('20 000 ZŁ', sx + scW * 0.5, sy + scH * 0.32, scW * 0.78);

    // Kropla przejeżdża obojętnie z lewej na prawą
    const kx = lerp(0.14, 0.88, easeInOut(t));
    drawKropla(ctx, sx + scW * kx, sy + scH * 0.68, u * 0.036, time, {
      confettiStuck: true,
      trail: [{ x: sx + scW * (kx - 0.07), y: sy + scH * 0.69 }],
    });
  });
}

// ---------- SCENA 9 — Sprawy bankowe + notatnik i długopis u ODLOTka ----------
function drawFrontS09Bank(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Kartka i długopis przy ręce ODLOTka (0..0.70 zapisuje gorączkowo, potem opuszcza!)
  const drop = easeInOut(lerp01(t, 0.68, 0.88));
  const nx = w * 0.365;
  const ny = h * (0.58 + drop * 0.14);
  ctx.save();
  ctx.translate(nx, ny);
  ctx.rotate(-0.12 + drop * 0.38);
  const nw = u * 0.135;
  const nh = u * 0.165;
  rr(ctx, -nw / 2, -nh / 2, nw, nh, u * 0.01);
  fillStroke(ctx, '#fffef5', Math.max(2.8, u * 0.006));
  // Spirala + bazgroły
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = Math.max(2, u * 0.004);
  const lines = Math.min(4, Math.floor(t * 7) + 1);
  for (let i = 0; i < lines; i++) {
    ctx.beginPath();
    ctx.moveTo(-nw * 0.34, -nh * 0.25 + i * nh * 0.16);
    ctx.lineTo(nw * (0.1 + hash(i) * 0.22), -nh * 0.25 + i * nh * 0.16);
    ctx.stroke();
  }
  // Długopis (skrobie szybko, potem staje)
  const scribbleX = drop < 0.1 ? Math.sin(time * 28) * u * 0.015 : 0;
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = Math.max(4, u * 0.01);
  ctx.beginPath();
  ctx.moveTo(nw * 0.15 + scribbleX, -nh * 0.08);
  ctx.lineTo(nw * 0.56 + scribbleX, -nh * 0.42);
  ctx.stroke();
  ctx.restore();

  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#065f46', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ecfdf5';
    ctx.fillRect(sx, sy, scW, scH);

    // Pasek banku
    ctx.fillStyle = '#047857';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.13);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.05)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BANK KROPLA', sx + scW * 0.5, sy + scH * 0.135, scW * 0.86);

    // 3 błyskawiczne ekrany bankowe!
    if (t < 0.34) {
      // Ekran 1: Otwieranie konta
      rr(ctx, sx + scW * 0.08, sy + scH * 0.27, scW * 0.84, scH * 0.48, u * 0.018);
      fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005));
      ctx.fillStyle = '#065f46';
      ctx.font = `900 ${Math.round(scH * 0.052)}px ${FONT_UI}`;
      ctx.fillText('NOWE KONTO', sx + scW * 0.5, sy + scH * 0.36, scW * 0.76);
      ctx.fillStyle = INK;
      ctx.font = `700 ${Math.round(scH * 0.04)}px ${FONT_UI}`;
      ctx.fillText('Właściciel: KROPELKA', sx + scW * 0.5, sy + scH * 0.49, scW * 0.76);
      rr(ctx, sx + scW * 0.18, sy + scH * 0.59, scW * 0.64, scH * 0.1, u * 0.014);
      fillStroke(ctx, '#10b981', Math.max(2.2, u * 0.0045));
      ctx.fillStyle = '#ffffff';
      ctx.fillText('OTWARTE ✓', sx + scW * 0.5, sy + scH * 0.642);
    } else if (t < 0.68) {
      // Ekran 2: Przelew przychodzący
      const barP = lerp01(t, 0.36, 0.64);
      rr(ctx, sx + scW * 0.08, sy + scH * 0.27, scW * 0.84, scH * 0.48, u * 0.018);
      fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005));
      ctx.fillStyle = '#047857';
      ctx.font = `800 ${Math.round(scH * 0.044)}px ${FONT_UI}`;
      ctx.fillText('PRZELEW WYGRANEJ', sx + scW * 0.5, sy + scH * 0.36, scW * 0.76);
      ctx.fillStyle = '#16a34a';
      ctx.font = `900 ${Math.round(scH * 0.082)}px ${FONT_UI}`;
      ctx.fillText('+20 000 ZŁ', sx + scW * 0.5, sy + scH * 0.49, scW * 0.78);
      // Pasek postępu
      rr(ctx, sx + scW * 0.14, sy + scH * 0.61, scW * 0.72, scH * 0.075, scH * 0.036);
      fillStroke(ctx, '#d1fae5', Math.max(2, u * 0.004));
      rr(ctx, sx + scW * 0.14, sy + scH * 0.61, scW * 0.72 * barP, scH * 0.075, scH * 0.036);
      ctx.fillStyle = '#10b981';
      ctx.fill();
    } else {
      // Ekran 3: Zaksięgowane saldo
      rr(ctx, sx + scW * 0.08, sy + scH * 0.27, scW * 0.84, scH * 0.50, u * 0.018);
      fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005));
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${Math.round(scH * 0.038)}px ${FONT_UI}`;
      ctx.fillText('DOSTĘPNE ŚRODKI', sx + scW * 0.5, sy + scH * 0.38);
      ctx.fillStyle = '#065f46';
      ctx.font = `900 ${Math.round(scH * 0.085)}px ${FONT_UI}`;
      ctx.fillText('20 000,00 ZŁ', sx + scW * 0.5, sy + scH * 0.51, scW * 0.78);
      ctx.fillStyle = '#10b981';
      ctx.font = `800 ${Math.round(scH * 0.04)}px ${FONT_UI}`;
      ctx.fillText('ZAKSIĘGOWANO ✓', sx + scW * 0.5, sy + scH * 0.65);
    }

    const kx = 0.25 + ((t * 2.2) % 0.58);
    const ky = 0.62 + Math.sin(time * 9) * 0.14;
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.034, time, { tapping: true });
  });
}

// ---------- SCENA 10a & 10b — Próba podziału 50/50 + Kropla odjeżdża ----------
function drawFrontS10Podzial(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number,
  walkAway: boolean
) {
  // W S10a: gest dzielenia po połowie „50% / 50%” nad dłońmi ODLOTka!
  if (!walkAway && t > 0.34) {
    const pop = easeBackOut(lerp01(t, 0.34, 0.52));
    ctx.save();
    ctx.translate(w * 0.25, h * 0.26);
    ctx.scale(pop, pop);
    rr(ctx, -u * 0.16, -u * 0.055, u * 0.32, u * 0.11, u * 0.022);
    fillStroke(ctx, '#ffe600', Math.max(3, u * 0.0065));
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(u * 0.044)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('50%  /  50%', 0, 1);
    ctx.restore();
  }

  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#065f46', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ecfdf5';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#047857';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.13);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.048)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SALDO KONTA', sx + scW * 0.5, sy + scH * 0.135);

    rr(ctx, sx + scW * 0.07, sy + scH * 0.25, scW * 0.86, scH * 0.26, u * 0.018);
    fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005));
    ctx.fillStyle = '#065f46';
    ctx.font = `900 ${Math.round(scH * 0.088)}px ${FONT_UI}`;
    ctx.fillText('20 000,00 ZŁ', sx + scW * 0.5, sy + scH * 0.38, scW * 0.78);

    // W S10a Kropla stoi i patrzy; w S10b zatrzymuje się na moment, po czym odjeżdża na drugi koniec ekranu!
    let kx = 0.44;
    let ky = 0.68;
    if (walkAway) {
      const slide = easeInOut(lerp01(t, 0.30, 0.76));
      kx = lerp(0.44, 0.86, slide);
      ky = lerp(0.68, 0.86, slide);
    }
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.038, time, {
      trail: walkAway && t > 0.32 ? [{ x: sx + scW * (kx - 0.07), y: sy + scH * (ky - 0.03) }] : undefined,
    });
  });
}

// ---------- SCENA 11 — Fortnite (Kropla zamyka bank i uruchamia Fortnite) ----------
function drawFrontS11Fortnite(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const deskY = h * 0.68;
  drawDeskFront(ctx, w * 0.10, deskY, w * 0.56, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.16, deskY, u);

  drawPhoneFrame(ctx, w * 0.58, h * 0.10, w * 0.34, h * 0.66, u, { statusBg: '#1d4ed8', darkStatus: true }, (sx, sy, scW, scH) => {
    const launch = easeOut(lerp01(t, 0.22, 0.52));

    // Tło Fortnite (niebo + wyspa)
    const sky = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    sky.addColorStop(0, '#1d4ed8');
    sky.addColorStop(0.62, '#38bdf8');
    sky.addColorStop(1, '#16a34a');
    ctx.fillStyle = sky;
    ctx.fillRect(sx, sy, scW, scH);

    // Zielone wzgórze
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(sx + scW * 0.5, sy + scH * 0.94, scW * 0.66, scH * 0.25, 0, Math.PI, 0);
    ctx.fill();

    // Tytuł gry
    ctx.fillStyle = '#ffe600';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, u * 0.006);
    ctx.font = `900 ${Math.round(scH * 0.11)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('FORTNITE', sx + scW * 0.5, sy + scH * 0.28, scW * 0.86);
    ctx.fillText('FORTNITE', sx + scW * 0.5, sy + scH * 0.28, scW * 0.86);

    // Przycisk GRAJ!
    rr(ctx, sx + scW * 0.18, sy + scH * 0.66, scW * 0.64, scH * 0.15, u * 0.018);
    fillStroke(ctx, '#ffe600', Math.max(2.8, u * 0.0055));
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scH * 0.064)}px ${FONT_UI}`;
    ctx.fillText('GRAJ!', sx + scW * 0.5, sy + scH * 0.738);

    // Zamykająca się karta banku (odsuwa się w górę 0..0.32)
    if (launch < 0.99) {
      ctx.save();
      ctx.translate(0, -launch * scH);
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(sx, sy + scH * 0.068, scW, scH);
      ctx.fillStyle = '#065f46';
      ctx.font = `900 ${Math.round(scH * 0.075)}px ${FONT_UI}`;
      ctx.fillText('20 000 ZŁ', sx + scW * 0.5, sy + scH * 0.45);
      ctx.restore();
    }

    const kx = lerp(0.5, 0.52, t);
    const ky = lerp(0.58, 0.74, easeInOut(lerp01(t, 0.45, 0.76)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.036, time, { tapping: t > 0.72 });
  });
}

// ---------- SCENA 12 — Legendarna skrzynka + złoty token z przesadnym blaskiem! ----------
function drawFrontS12Skrzynka(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.42;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#1e3a8a', darkStatus: true }, (sx, sy, scW, scH) => {
    // Krajobraz gry
    const sky = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.68, '#bae6fd');
    sky.addColorStop(1, '#22c55e');
    ctx.fillStyle = sky;
    ctx.fillRect(sx, sy, scW, scH);

    // Zielona ziemia
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(sx, sy + scH * 0.68, scW, scH * 0.34);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.5, u * 0.005);
    ctx.beginPath();
    ctx.moveTo(sx, sy + scH * 0.68);
    ctx.lineTo(sx + scW, sy + scH * 0.68);
    ctx.stroke();

    // Lądująca postać z lotnią (0..0.24)
    const land = easeOut(lerp01(t, 0.0, 0.24));
    const charX = sx + scW * 0.27;
    const charY = sy + scH * lerp(0.24, 0.76, land);
    if (land < 0.92) {
      // Lotnia
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(charX - u * 0.055, charY - u * 0.09);
      ctx.lineTo(charX + u * 0.055, charY - u * 0.09);
      ctx.moveTo(charX - u * 0.035, charY - u * 0.09);
      ctx.lineTo(charX, charY - u * 0.045);
      ctx.moveTo(charX + u * 0.035, charY - u * 0.09);
      ctx.lineTo(charX, charY - u * 0.045);
      ctx.stroke();
    }
    // Mini ludzik w grze
    rr(ctx, charX - u * 0.02, charY - u * 0.058, u * 0.04, u * 0.058, u * 0.016);
    fillStroke(ctx, '#3b82f6', Math.max(2, u * 0.004));

    // Złota skrzynka tuż obok — otwiera się na 0.32..0.44!
    const chestOpen = easeOut(lerp01(t, 0.30, 0.44));
    drawChest(ctx, sx + scW * 0.62, sy + scH * 0.78, scW * 0.28, scH * 0.19, chestOpen, true, u);

    // Kropla podjeżdża i otwiera skrzynkę!
    const kx = lerp(0.22, 0.62, easeInOut(lerp01(t, 0.16, 0.34)));
    const ky = lerp(0.84, 0.74, easeInOut(lerp01(t, 0.16, 0.34)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.032, time, { tapping: t >= 0.30 && t <= 0.44 });

    // PRZESADNIE MOCNY ZŁOTY BLASK + LEGENDARNY TOKEN (0.42..1.0)!
    const tokenP = easeBackOut(lerp01(t, 0.42, 0.66));
    if (tokenP > 0.02) {
      const cx = sx + scW * 0.5;
      const cy = sy + scH * 0.46;

      // Obracające się komiksowe złote promienie (bez luźnych kuleczek!)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.75);
      const rays = 14;
      for (let i = 0; i < rays; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const a0 = (i / rays) * TAU;
        const a1 = a0 + (TAU / rays) * 0.48;
        ctx.arc(0, 0, Math.max(scW, scH) * 0.95 * tokenP, a0, a1);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 230, 0, 0.85)' : 'rgba(255, 184, 0, 0.68)';
        ctx.fill();
      }
      ctx.restore();

      // Złoty token wypełniający ekran!
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(tokenP, tokenP);
      const tr = Math.min(scW, scH) * 0.33;
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, TAU);
      fillStroke(ctx, '#facc15', Math.max(4, u * 0.008));
      ctx.beginPath();
      ctx.arc(0, 0, tr * 0.78, 0, TAU);
      fillStroke(ctx, '#fef08a', Math.max(2.5, u * 0.005));

      ctx.fillStyle = '#b45309';
      ctx.font = `900 ${Math.round(tr * 0.9)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, -tr * 0.05);

      // Pasek „LEGENDARNY TOKEN”
      rr(ctx, -scW * 0.43, tr * 0.78, scW * 0.86, scH * 0.13, u * 0.016);
      fillStroke(ctx, '#ff9800', Math.max(3, u * 0.006));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(scH * 0.048)}px ${FONT_UI}`;
      ctx.fillText('LEGENDARNY TOKEN!', 0, tr * 0.78 + scH * 0.067, scW * 0.78);
      ctx.restore();
    }
  });
}

// ---------- SCENA 13 — Niesprawiedliwość (skrzynka przewraca się ODLOTkowi na głowę!) ----------
function drawFrontS13Niesprawiedliwosc(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const deskY = h * 0.68;
  drawDeskFront(ctx, w * 0.12, deskY, w * 0.74, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.18, deskY, u);

  // Telefon na biurku ze świecącym złotym tokenem
  drawPhoneFrame(ctx, w * 0.61, h * 0.16, w * 0.27, h * 0.52, u, { statusBg: '#b45309', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(sx, sy, scW, scH);
    const tr = Math.min(scW, scH) * 0.34;
    ctx.beginPath();
    ctx.arc(sx + scW * 0.5, sy + scH * 0.5, tr, 0, TAU);
    fillStroke(ctx, '#f59e0b', Math.max(3, u * 0.006));
    ctx.fillStyle = '#fffbeb';
    ctx.font = `900 ${Math.round(tr * 1.1)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', sx + scW * 0.5, sy + scH * 0.52);
    drawKropla(ctx, sx + scW * 0.74, sy + scH * 0.78, u * 0.026, time);
  });

  // Na koniec ujęcia (0.68..0.90) górna pusta skrzynka spada ODLOTkowi prosto na głowę!
  const fall = easeInOut(lerp01(t, 0.68, 0.88));
  if (fall > 0.01) {
    const cx = lerp(w * 0.22, w * 0.35, fall);
    const cy = lerp(h * 0.22, h * 0.44, fall * fall);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(lerp(-0.4, 2.75, fall));
    drawChest(ctx, 0, u * 0.045, u * 0.14, u * 0.105, 0.85, false, u);
    ctx.restore();

    // Komiksowe kreski uderzenia „BONK!”
    if (fall > 0.86) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(3, u * 0.006);
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * (0.85 - i * 0.17);
        ctx.beginPath();
        ctx.moveTo(w * 0.35 + Math.cos(a) * u * 0.09, h * 0.36 + Math.sin(a) * u * 0.09);
        ctx.lineTo(w * 0.35 + Math.cos(a) * u * 0.135, h * 0.36 + Math.sin(a) * u * 0.135);
        ctx.stroke();
      }
    }
  }
}

// ---------- SCENA 14 — Nowa kariera (TikTok, ODLOTek wychyla się ZZA telefonu!) ----------
function drawFrontS14TikTok(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Telefon stoi bardziej pośrodku (x = 0.38..0.79), więc ODLOTek rysowany wcześniej w warstwie postaci naprawdę WYCHYLA SIĘ ZZA JEGO LEWEJ KRAWĘDZI!
  const px = w * 0.39;
  const py = h * 0.06;
  const pw = w * 0.41;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09090b', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(sx, sy, scW, scH);

    // Logo TikTok (nutka z cyjanowo-różowym przesunięciem)
    ctx.font = `900 ${Math.round(scH * 0.12)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#00f2ea';
    ctx.fillText('♪ TikTok', sx + scW * 0.5 - 3, sy + scH * 0.21 - 2, scW * 0.8);
    ctx.fillStyle = '#ff0050';
    ctx.fillText('♪ TikTok', sx + scW * 0.5 + 3, sy + scH * 0.21 + 2, scW * 0.8);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('♪ TikTok', sx + scW * 0.5, sy + scH * 0.21, scW * 0.8);

    // Avatar profilu @kropelka
    const profPop = easeBackOut(lerp01(t, 0.24, 0.48));
    if (profPop > 0.02) {
      ctx.save();
      ctx.translate(sx + scW * 0.5, sy + scH * 0.44);
      ctx.scale(profPop, profPop);
      ctx.beginPath();
      ctx.arc(0, 0, scH * 0.11, 0, TAU);
      fillStroke(ctx, '#18181b', Math.max(2.5, u * 0.005), '#00f2ea');
      drawKropla(ctx, 0, 2, scH * 0.065, time);
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(scH * 0.052)}px ${FONT_UI}`;
      ctx.fillText('@kropelka', sx + scW * 0.5, sy + scH * 0.61);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `700 ${Math.round(scH * 0.036)}px ${FONT_UI}`;
      ctx.fillText('Nowe konto utworzone ✓', sx + scW * 0.5, sy + scH * 0.68, scW * 0.84);
    }

    // Przycisk nagrywania/aparatu „+”
    rr(ctx, sx + scW * 0.34, sy + scH * 0.77, scW * 0.32, scH * 0.11, u * 0.018);
    fillStroke(ctx, '#ffffff', Math.max(2.5, u * 0.005), '#ff0050');
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scH * 0.08)}px ${FONT_UI}`;
    ctx.fillText('+', sx + scW * 0.5, sy + scH * 0.83);

    const kx = lerp(0.24, 0.52, easeInOut(lerp01(t, 0.18, 0.78)));
    const ky = lerp(0.32, 0.82, easeInOut(lerp01(t, 0.18, 0.78)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.034, time, { tapping: t > 0.74 });
  });
}

// ---------- SCENA 15 — Sesja zdjęciowa (przednia kamera + zasłonięta twarz + 1 zdziwione oko!) ----------
function drawFrontS15Sesja(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Ogromny wycentrowany telefon w trybie przedniej kamery!
  const px = w * 0.26;
  const py = h * 0.05;
  const pw = w * 0.48;
  const ph = h * 0.76;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: 'rgba(9,9,11,0.75)', darkStatus: true }, (sx, sy, scW, scH) => {
    const snapped = t >= 0.54;

    // Tło wizjera aparatu (jasny pokój w odbiciu)
    const bg = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    bg.addColorStop(0, '#c7d9ec');
    bg.addColorStop(1, '#94b2d0');
    ctx.fillStyle = bg;
    ctx.fillRect(sx, sy, scW, scH);

    // Odbicie ODLOTka pochylonego nad telefonem — próbuje zajrzeć z boku (0..0.52),
    // ale Kropla podjeżdża tak, żeby zasłonić mu twarz i zostawić JEDNO zdziwione oko!
    const peekShift = snapped ? 1 : easeInOut(lerp01(t, 0.08, 0.48));
    const faceX = sx + scW * lerp(0.34, 0.43, peekShift);
    const faceY = sy + scH * 0.52;
    drawMiniOdlotekFace(ctx, faceX, faceY, scH * 0.62, { withCap: true, emotion: 'surprised' });

    // Kropla przesuwa się na środek pierwszego planu dokładnie przed twarz ODLOTka!
    const kroplaX = sx + scW * (snapped ? 0.53 : lerp(0.74, 0.53, easeInOut(lerp01(t, 0.14, 0.48))));
    const kroplaY = sy + scH * 0.52;
    drawKropla(ctx, kroplaX, kroplaY, scH * 0.24, time, { glamour: true });

    if (!snapped) {
      // Interfejs przedniej kamery
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(2, u * 0.004);
      const fx = kroplaX - scH * 0.26;
      const fy = kroplaY - scH * 0.26;
      const fs = scH * 0.52;
      // Narożniki autofokusu na Kropli!
      const c = fs * 0.16;
      ctx.beginPath();
      ctx.moveTo(fx, fy + c); ctx.lineTo(fx, fy); ctx.lineTo(fx + c, fy);
      ctx.moveTo(fx + fs - c, fy); ctx.lineTo(fx + fs, fy); ctx.lineTo(fx + fs, fy + c);
      ctx.moveTo(fx, fy + fs - c); ctx.lineTo(fx, fy + fs); ctx.lineTo(fx + c, fy + fs);
      ctx.moveTo(fx + fs - c, fy + fs); ctx.lineTo(fx + fs, fy + fs); ctx.lineTo(fx + fs, fy + fs - c);
      ctx.stroke();

      // Biały spust migawki na dole
      ctx.beginPath();
      ctx.arc(sx + scW * 0.5, sy + scH * 0.88, scH * 0.065, 0, TAU);
      fillStroke(ctx, '#ffffff', Math.max(3, u * 0.006), '#ff0050');
    } else {
      // Podgląd gotowego zdjęcia w białej ramce Polaroid/TikTok!
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = scW * 0.045;
      ctx.strokeRect(sx + scW * 0.022, sy + scH * 0.09, scW * 0.956, scH * 0.77);

      // Pasek „ZDJĘCIE GOTOWE • OPUBLIKUJ”
      ctx.fillStyle = '#09090b';
      ctx.fillRect(sx, sy + scH * 0.84, scW, scH * 0.17);
      rr(ctx, sx + scW * 0.22, sy + scH * 0.865, scW * 0.56, scH * 0.10, u * 0.016);
      fillStroke(ctx, '#ff0050', Math.max(2, u * 0.004));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(scH * 0.044)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OPUBLIKUJ NA TIKTOK', sx + scW * 0.5, sy + scH * 0.916, scW * 0.5);
    }

    // Błysk migawki (0.50..0.60)
    const flash = t >= 0.50 && t <= 0.62 ? Math.sin(lerp01(t, 0.50, 0.62) * Math.PI) : 0;
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(flash * 0.95).toFixed(3)})`;
      ctx.fillRect(sx, sy, scW, scH);
    }
  });
}

// ---------- SCENA 16 — Pięć milionów wyświetleń + serduszko odbijające się od czoła ODLOTka! ----------
function drawFrontS16Miliony(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.06;
  const pw = w * 0.40;
  const ph = h * 0.74;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09090b', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#11131a';
    ctx.fillRect(sx, sy, scW, scH);

    // Miniaturka kultowego selfie Kropli
    rr(ctx, sx + scW * 0.12, sy + scH * 0.11, scW * 0.76, scH * 0.40, u * 0.016);
    fillStroke(ctx, '#a6c4e0', Math.max(2.5, u * 0.005), '#ffffff');
    drawMiniOdlotekFace(ctx, sx + scW * 0.41, sy + scH * 0.34, scH * 0.27, { withCap: true, emotion: 'surprised' });
    drawKropla(ctx, sx + scW * 0.54, sy + scH * 0.34, scH * 0.12, time, { glamour: true });

    // Błyskawicznie rosnący licznik wyświetleń: 1 000 -> 100 000 -> 1 000 000 -> 5 000 000!
    let viewLabel = '1 000';
    let badgeColor = '#38bdf8';
    if (t >= 0.64) {
      viewLabel = '5 000 000';
      badgeColor = '#ff0050';
    } else if (t >= 0.42) {
      viewLabel = '1 000 000';
      badgeColor = '#f59e0b';
    } else if (t >= 0.2) {
      viewLabel = '100 000';
      badgeColor = '#22c55e';
    }

    const pulse = t >= 0.64 ? 1 + Math.sin(time * 12) * 0.045 : 1;
    ctx.save();
    ctx.translate(sx + scW * 0.5, sy + scH * 0.71);
    ctx.scale(pulse, pulse);
    rr(ctx, -scW * 0.43, -scH * 0.14, scW * 0.86, scH * 0.28, u * 0.02);
    fillStroke(ctx, badgeColor, Math.max(3, u * 0.006));
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(scH * 0.036)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WYŚWIETLENIA', 0, -scH * 0.068);
    ctx.font = `900 ${Math.round(scH * 0.095)}px ${FONT_UI}`;
    ctx.fillText(viewLabel, 0, scH * 0.042, scW * 0.78);
    ctx.restore();
  });

  // Fontanna serduszek wysypująca się z telefonu!
  for (let i = 0; i < 11; i++) {
    const phase = (t * 1.6 + hash(i * 7.3)) % 1;
    const hx = w * (0.52 + hash(i * 3.9) * 0.36) + Math.sin(time * 4 + i) * u * 0.02;
    const hy = h * (0.72 - phase * 0.68);
    drawHeart(ctx, hx, hy, u * (0.024 + hash(i) * 0.016), i % 3 === 0 ? '#ff4d7d' : '#ff1f5a', Math.sin(time * 3 + i) * 0.25);
  }

  // JEDNO serduszko leci z telefonu, ODBIJA SIĘ OD CZOŁA ODLOTka (0.36..0.60), a ten bez słowa odsuwa je palcem (0.60..0.92)!
  if (t >= 0.26 && t <= 0.94) {
    let bx: number;
    let by: number;
    let rot: number;
    if (t < 0.54) {
      const p = lerp01(t, 0.26, 0.54);
      bx = lerp(w * 0.56, w * 0.24, p);
      by = lerp(h * 0.44, h * 0.50, p) - Math.sin(p * Math.PI) * h * 0.14;
      rot = -p * 0.8;
    } else if (t < 0.64) {
      // Odbicie od czoła!
      const p = lerp01(t, 0.54, 0.64);
      bx = lerp(w * 0.24, w * 0.32, p);
      by = lerp(h * 0.50, h * 0.53, p) - Math.sin(p * Math.PI) * h * 0.03;
      rot = 0.3;
    } else {
      // ODLOTek odsuwa je palcem w bok
      const p = easeOut(lerp01(t, 0.64, 0.94));
      bx = lerp(w * 0.32, w * 0.06, p);
      by = lerp(h * 0.53, h * 0.68, p);
      rot = p * 2.4;
    }
    drawHeart(ctx, bx, by, u * 0.044, '#ff1f5a', rot);
  }
}

// ---------- SCENA 17 — Porównanie wyników (plansza „12 WYŚWIETLEŃ” + dopisek „w tym 4 moje”) ----------
function drawFrontS17Porownanie(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number
) {
  const sw = Math.max(3.5, u * 0.008);
  const pop = easeBackOut(lerp01(t, 0.04, 0.22));
  const cx = w * 0.74;
  const cy = h * 0.41;
  const cw = w * 0.38;
  const ch = h * 0.48;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);

  // Komiksowy cień
  ctx.fillStyle = 'rgba(14, 16, 20, 0.24)';
  rr(ctx, -cw / 2 + u * 0.015, -ch / 2 + u * 0.018, cw, ch, u * 0.03);
  ctx.fill();

  // Biała plansza z wynikiem
  rr(ctx, -cw / 2, -ch / 2, cw, ch, u * 0.03);
  fillStroke(ctx, '#ffffff', sw);

  // Ciemna belka u góry
  rr(ctx, -cw / 2, -ch / 2, cw, ch * 0.22, [u * 0.03, u * 0.03, 0, 0]);
  fillStroke(ctx, '#1b1f29', sw * 0.8);
  ctx.fillStyle = '#ffe600';
  ctx.font = `800 ${Math.round(ch * 0.095)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MÓJ OSTATNI FILM', 0, -ch * 0.39, cw * 0.88);

  // Wielkie „12” + „WYŚWIETLEŃ”
  ctx.fillStyle = INK;
  ctx.font = `900 ${Math.round(ch * 0.35)}px ${FONT_UI}`;
  ctx.fillText('12', 0, -ch * 0.03);
  ctx.font = `900 ${Math.round(ch * 0.12)}px ${FONT_UI}`;
  ctx.fillText('WYŚWIETLEŃ', 0, ch * 0.19, cw * 0.88);

  // Dopisek drobnym drukiem pojawiający się stopniowo (jak pisany flamastrem na 0.44..0.82!)
  const writeP = lerp01(t, 0.44, 0.82);
  if (writeP > 0.01) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-cw * 0.44, ch * 0.27, cw * 0.88 * writeP, ch * 0.2);
    ctx.clip();
    ctx.fillStyle = '#dc2626';
    ctx.font = `700 ${Math.round(ch * 0.092)}px ${FONT_HAND}`;
    ctx.fillText('w tym 4 moje', 0, ch * 0.37, cw * 0.84);
    ctx.restore();
  }

  ctx.restore();
}

// ---------- SCENA 18 — Vinted (Kropla przełącza aplikację i otwiera Vinted) ----------
function drawFrontS18Vinted(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const deskY = h * 0.68;
  drawDeskFront(ctx, w * 0.10, deskY, w * 0.56, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.16, deskY, u);

  drawPhoneFrame(ctx, w * 0.58, h * 0.10, w * 0.34, h * 0.66, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    const open = easeOut(lerp01(t, 0.18, 0.46));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    // Pasek Vinted
    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.15);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.075)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.145);

    // Przycisk „+ SPRZEDAJ”
    rr(ctx, sx + scW * 0.14, sy + scH * 0.34, scW * 0.72, scH * 0.16, u * 0.018);
    fillStroke(ctx, '#09b1ba', Math.max(2.8, u * 0.0055));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.056)}px ${FONT_UI}`;
    ctx.fillText('+ SPRZEDAJ', sx + scW * 0.5, sy + scH * 0.422);

    ctx.fillStyle = '#64748b';
    ctx.font = `700 ${Math.round(scH * 0.036)}px ${FONT_UI}`;
    ctx.fillText('Wystaw swoje rzeczy w 3 sek!', sx + scW * 0.5, sy + scH * 0.62, scW * 0.86);

    // Zamykający się TikTok (0..0.24)
    if (open < 0.99) {
      ctx.save();
      ctx.translate(0, -open * scH);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(sx, sy + scH * 0.068, scW, scH);
      ctx.fillStyle = '#ff0050';
      ctx.font = `900 ${Math.round(scH * 0.08)}px ${FONT_UI}`;
      ctx.fillText('5 000 000 ♥', sx + scW * 0.5, sy + scH * 0.45);
      ctx.restore();
    }

    const kx = lerp(0.24, 0.52, easeInOut(lerp01(t, 0.35, 0.76)));
    const ky = lerp(0.75, 0.42, easeInOut(lerp01(t, 0.35, 0.76)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.036, time, { tapping: t > 0.72 });
  });
}

// ---------- SCENA 19 — Pierwsza sprzedaż: CZAPKA WYSKAKUJE ODLOTkowi Z GŁOWY! ----------
function drawFrontS19Czapka(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const deskY = h * 0.68;
  drawDeskFront(ctx, w * 0.10, deskY, w * 0.54, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.16, deskY, u);

  // Telefon z ogłoszeniem Vinted: zdjęcie czapki ODLOTka + pieczątka SPRZEDANE (0.38)!
  drawPhoneFrame(ctx, w * 0.58, h * 0.10, w * 0.34, h * 0.66, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.11);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.055)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.125);

    // Karta ze zdjęciem czapki
    rr(ctx, sx + scW * 0.08, sy + scH * 0.21, scW * 0.84, scH * 0.45, u * 0.016);
    fillStroke(ctx, '#f1f5f9', Math.max(2.2, u * 0.0045));
    drawOdlotekCap(ctx, sx + scW * 0.47, sy + scH * 0.41, (scW / 320) * 0.72);

    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(scH * 0.044)}px ${FONT_UI}`;
    ctx.fillText('Czapka ODLOTka', sx + scW * 0.5, sy + scH * 0.74, scW * 0.84);
    ctx.fillStyle = '#09b1ba';
    ctx.font = `900 ${Math.round(scH * 0.062)}px ${FONT_UI}`;
    ctx.fillText('10 ZŁ', sx + scW * 0.5, sy + scH * 0.84);

    drawKropla(ctx, sx + scW * 0.82, sy + scH * 0.82, u * 0.03, time);

    // Pieczątka SPRZEDANE!
    drawSoldStamp(ctx, sx + scW * 0.5, sy + scH * 0.44, scW * 0.82, u, lerp01(t, 0.36, 0.48));
  });

  // CZAPKA NA GŁOWIE ODLOTka -> WYSKAKUJE I WYLATUJE POZA KADR (t = 0.38..0.80)!
  // ODLOTek stoi jako `odlotek` (bez czapki) na x=0.34, y=0.86, slot='left', scale=0.96
  const cScale = charPxScale(h, 'left', 0.96);
  const headX = w * 0.34;
  const headTopY = h * 0.86 - 248 * cScale;

  const fly = easeInOut(lerp01(t, 0.38, 0.80));
  if (fly < 0.99) {
    const capX = headX + fly * w * 0.44;
    const capY = headTopY - Math.sin(Math.min(1, fly * 1.15) * Math.PI * 0.72) * h * 0.56 - fly * h * 0.24;
    const capRot = fly * 2.9;

    // Linie pędu za wylatującą czapką
    if (fly > 0.03 && fly < 0.88) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(3, u * 0.006);
      ctx.beginPath();
      ctx.moveTo(headX + u * 0.01, headTopY - u * 0.01);
      ctx.quadraticCurveTo(headX + fly * w * 0.16, headTopY - h * 0.26, capX - u * 0.06, capY + u * 0.04);
      ctx.stroke();
      ctx.lineWidth = Math.max(2, u * 0.004);
      ctx.beginPath();
      ctx.moveTo(headX - u * 0.03, headTopY - u * 0.04);
      ctx.quadraticCurveTo(headX + fly * w * 0.12, headTopY - h * 0.3, capX - u * 0.09, capY + u * 0.01);
      ctx.stroke();
    }

    drawOdlotekCap(ctx, capX, capY, cScale, capRot);
  }
}

// ---------- SCENA 20 — Krzesło (wyjeżdża, ODLOTek wisi chwilę w powietrzu i spada na podłogę!) ----------
function drawFrontS20Krzeslo(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const deskY = h * 0.68;
  drawDeskFront(ctx, w * 0.10, deskY, w * 0.54, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.16, deskY, u);

  // Obłoczki kurzu przy upadku ODLOTka na podłogę (t = 0.74..0.96)
  if (t > 0.72) {
    const p = lerp01(t, 0.72, 0.96);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    const puffR = u * (0.02 + p * 0.045);
    ctx.beginPath();
    ctx.arc(w * 0.26 - p * u * 0.06, h * 0.82, puffR, 0, TAU);
    ctx.arc(w * 0.42 + p * u * 0.06, h * 0.82, puffR, 0, TAU);
    fillStroke(ctx, '#f8fafc', Math.max(2, u * 0.0045));
    ctx.restore();
  }

  // Ogłoszenie krzesła + SPRZEDANE!
  drawPhoneFrame(ctx, w * 0.58, h * 0.10, w * 0.34, h * 0.66, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.11);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.055)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.125);

    rr(ctx, sx + scW * 0.08, sy + scH * 0.21, scW * 0.84, scH * 0.45, u * 0.016);
    fillStroke(ctx, '#f1f5f9', Math.max(2.2, u * 0.0045));
    drawDeskChair(ctx, sx + scW * 0.5, sy + scH * 0.61, scH * 0.82);

    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(scH * 0.044)}px ${FONT_UI}`;
    ctx.fillText('Fotel do biurka', sx + scW * 0.5, sy + scH * 0.74, scW * 0.84);
    ctx.fillStyle = '#09b1ba';
    ctx.font = `900 ${Math.round(scH * 0.062)}px ${FONT_UI}`;
    ctx.fillText('15 ZŁ', sx + scW * 0.5, sy + scH * 0.84);

    drawKropla(ctx, sx + scW * 0.82, sy + scH * 0.82, u * 0.03, time);

    drawSoldStamp(ctx, sx + scW * 0.5, sy + scH * 0.44, scW * 0.82, u, lerp01(t, 0.30, 0.42));
  });
}

// ---------- SCENA 21 — Wyprzedaż (lampa, dywan, biurko wyskakują poza kadr przy każdym powiadomieniu!) ----------
function drawFrontS21Wyprzedaz(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const sw = Math.max(3, u * 0.0065);
  const deskY = h * 0.64;

  // 1) Lampka wyskakuje w lewo-górę (t = 0.16..0.38)
  const lampFly = easeInOut(lerp01(t, 0.16, 0.38));
  if (lampFly < 0.99) {
    drawDeskLamp(ctx, w * 0.18 - lampFly * w * 0.34, deskY - lampFly * h * 0.55, u, -lampFly * 1.4);
  }

  // 2) Całe biurko wylatuje w górę (t = 0.62..0.86)
  const deskFly = easeInOut(lerp01(t, 0.62, 0.86));
  if (deskFly < 0.99) {
    drawDeskFront(
      ctx,
      w * 0.50 + deskFly * w * 0.22,
      deskY - deskFly * h * 0.78,
      w * 0.40,
      h * 0.82 - deskFly * h * 0.78,
      u,
      deskFly * 0.45
    );
  }

  // Telefon zostaje na ziemi z Kroplą na ekranie i co chwilę strzela powiadomieniami „SPRZEDANE!”
  const phX = w * 0.56;
  const phY = h * 0.76;
  const phW = w * 0.16;
  const phH = u * 0.044;
  rr(ctx, phX, phY, phW, phH, u * 0.012);
  fillStroke(ctx, '#1b1f29', sw * 0.85);
  rr(ctx, phX + u * 0.012, phY + u * 0.008, phW - u * 0.024, phH - u * 0.016, u * 0.006);
  ctx.fillStyle = '#09b1ba';
  ctx.fill();
  drawKropla(ctx, phX + phW * 0.52, phY - u * 0.008, u * 0.024, time, { tapping: true });

  // Dymki powiadomień wyskakujące z telefonu dokładnie w rytmie znikających rzeczy!
  const pings = [
    { start: 0.14, text: 'PING! Lampa — SPRZEDANE!' },
    { start: 0.38, text: 'PING! Dywan — SPRZEDANE!' },
    { start: 0.60, text: 'PING! Biurko — SPRZEDANE!' },
  ];
  for (const ping of pings) {
    const p = lerp01(t, ping.start, ping.start + 0.28);
    if (p <= 0 || p >= 1) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 1.75);
    const bx = phX - u * 0.08;
    const by = phY - u * (0.14 + p * 0.24);
    rr(ctx, bx, by, u * 0.42, u * 0.072, u * 0.016);
    fillStroke(ctx, '#ffffff', sw * 0.85, '#ef233c');
    ctx.fillStyle = '#ef233c';
    ctx.font = `900 ${Math.round(u * 0.027)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ping.text, bx + u * 0.21, by + u * 0.038, u * 0.38);
    ctx.restore();
  }
}

// ---------- SCENA 22 — Mieszkanie za 25 zł ----------
function drawFrontS22Mieszkanie(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.07;
  const pw = w * 0.41;
  const ph = h * 0.73;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.11);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.055)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted • Nowe ogłoszenie', sx + scW * 0.5, sy + scH * 0.125, scW * 0.88);

    // Miniatura pustego mieszkania
    rr(ctx, sx + scW * 0.08, sy + scH * 0.21, scW * 0.84, scH * 0.38, u * 0.016);
    fillStroke(ctx, '#dce9f5', Math.max(2.2, u * 0.0045));
    // Podłoga i okno w miniaturze
    ctx.fillStyle = '#c49666';
    ctx.fillRect(sx + scW * 0.085, sy + scH * 0.48, scW * 0.83, scH * 0.105);
    rr(ctx, sx + scW * 0.15, sy + scH * 0.25, scW * 0.22, scH * 0.17, u * 0.008);
    fillStroke(ctx, '#9ad7ff', Math.max(1.8, u * 0.004));

    // Tekst ogłoszenia: MIESZKANIE — 25 ZŁ
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scH * 0.055)}px ${FONT_UI}`;
    ctx.fillText('MIESZKANIE — 25 ZŁ', sx + scW * 0.5, sy + scH * 0.675, scW * 0.86);

    // Przycisk DODAJ -> OPUBLIKOWANO
    const posted = t >= 0.34;
    rr(ctx, sx + scW * 0.14, sy + scH * 0.76, scW * 0.72, scH * 0.13, u * 0.016);
    fillStroke(ctx, posted ? '#16a34a' : '#09b1ba', Math.max(2.5, u * 0.005));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.048)}px ${FONT_UI}`;
    ctx.fillText(posted ? 'OPUBLIKOWANO ✓' : 'DODAJ OGŁOSZENIE', sx + scW * 0.5, sy + scH * 0.827, scW * 0.66);

    const kx = lerp(0.32, 0.54, easeInOut(lerp01(t, 0.05, 0.34)));
    const ky = lerp(0.66, 0.82, easeInOut(lerp01(t, 0.05, 0.34)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.034, time, { tapping: t >= 0.26 && t <= 0.40 });

    // SPRZEDANE! (t = 0.56)
    drawSoldStamp(ctx, sx + scW * 0.5, sy + scH * 0.42, scW * 0.84, u, lerp01(t, 0.56, 0.68));
  });
}

// ---------- SCENA 23 — Kolejne ogłoszenie: ODLOTEK — 20 ZŁ ----------
function drawFrontS23Ogloszenie(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.07;
  const pw = w * 0.41;
  const ph = h * 0.73;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.11);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scH * 0.055)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted • Ogłoszenie', sx + scW * 0.5, sy + scH * 0.125, scW * 0.88);

    // Zdjęcie ODLOTka pojawia się (0.24..0.44)
    const reveal = easeBackOut(lerp01(t, 0.24, 0.44));
    rr(ctx, sx + scW * 0.10, sy + scH * 0.21, scW * 0.80, scH * 0.44, u * 0.018);
    fillStroke(ctx, '#ffe600', Math.max(2.5, u * 0.005));
    if (reveal > 0.05) {
      ctx.save();
      ctx.translate(sx + scW * 0.5, sy + scH * 0.44);
      ctx.scale(reveal, reveal);
      drawMiniOdlotekFace(ctx, 0, 0, scH * 0.37, { withCap: false, emotion: 'neutral' });
      ctx.restore();
    }

    // Cena: ODLOTEK — 20 ZŁ
    const pricePop = easeBackOut(lerp01(t, 0.42, 0.6));
    if (pricePop > 0.02) {
      ctx.save();
      ctx.translate(sx + scW * 0.5, sy + scH * 0.78);
      ctx.scale(pricePop, pricePop);
      rr(ctx, -scW * 0.42, -scH * 0.095, scW * 0.84, scH * 0.19, u * 0.016);
      fillStroke(ctx, '#1b1f29', Math.max(2.8, u * 0.0055));
      ctx.fillStyle = '#ffe600';
      ctx.font = `900 ${Math.round(scH * 0.064)}px ${FONT_UI}`;
      ctx.fillText('ODLOTEK — 20 ZŁ', 0, 2, scW * 0.78);
      ctx.restore();
    }

    const kx = lerp(0.24, 0.82, easeInOut(t));
    drawKropla(ctx, sx + scW * kx, sy + scH * 0.62, u * 0.032, time);
  });
}

// ---------- SCENA 24 — Poważna obraza (dwie etykiety: MIESZKANIE — 25 ZŁ i ODLOTEK — 20 ZŁ) ----------
function drawFrontS24Obraza(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  time: number
) {
  const sway1 = Math.sin(time * 2.4) * 0.055;
  const sway2 = Math.sin(time * 2.7 + 1.1) * 0.06;

  drawPriceTag(ctx, w * 0.21, h * 0.14, w * 0.25, h * 0.27, 'MIESZKANIE', '25 ZŁ', u, sway1, {
    accent: '#09b1ba',
  });
  drawPriceTag(ctx, w * 0.79, h * 0.14, w * 0.25, h * 0.27, 'ODLOTEK', '20 ZŁ', u, sway2, {
    accent: '#ef233c',
  });
}

/** Wspólna baza ekranu czatu Vinted (S25, S26a, S26b). */
function drawVintedChatBase(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scW: number,
  scH: number,
  u: number,
  messages: Array<{ from: 'buyer' | 'kropla'; text: string; pop: number }>,
  quickReply: { label: string; active: boolean } | null
) {
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(sx, sy, scW, scH);

  // Nagłówek czatu (wektorowa ikona czatu zamiast emoji)
  ctx.fillStyle = '#09b1ba';
  ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.115);
  drawVectorIcon(ctx, 'chat', sx + scW * 0.105, sy + scH * 0.126, scH * 0.056, '#ffffff');
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(scH * 0.045)}px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Kupujący • ODLOTEK', sx + scW * 0.175, sy + scH * 0.128, scW * 0.78);

  // Wiadomości (ciasny, czytelny rozkład — mieści 4 dymki bez kolizji z dolnym przyciskiem!)
  let cursorY = sy + scH * 0.21;
  for (const m of messages) {
    if (m.pop <= 0.02) continue;
    const bw = scW * (m.text.length > 12 ? 0.74 : 0.48);
    const bh = scH * 0.102;
    const bx = m.from === 'buyer' ? sx + scW * 0.06 : sx + scW * 0.94 - bw;
    ctx.save();
    ctx.translate(bx + bw / 2, cursorY + bh / 2);
    ctx.scale(m.pop, m.pop);
    rr(ctx, -bw / 2, -bh / 2, bw, bh, u * 0.018);
    fillStroke(ctx, m.from === 'buyer' ? '#e2e8f0' : '#09b1ba', Math.max(2.2, u * 0.0045));
    ctx.fillStyle = m.from === 'buyer' ? INK : '#ffffff';
    ctx.font = `800 ${Math.round(scH * 0.046)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.text, 0, 1, bw * 0.88);
    ctx.restore();
    cursorY += bh + scH * 0.024;
  }

  // Przycisk szybkiej odpowiedzi lub pigułka statusu u dołu ekranu (zero nachodzenia!)
  if (quickReply) {
    const ry = sy + scH * 0.815;
    const rh = scH * 0.12;
    rr(ctx, sx + scW * 0.14, ry, scW * 0.72, rh, rh * 0.45);
    fillStroke(ctx, quickReply.active ? '#ef233c' : '#ffffff', Math.max(2.6, u * 0.005), quickReply.active ? INK : '#09b1ba');
    ctx.fillStyle = quickReply.active ? '#ffffff' : '#09b1ba';
    ctx.font = `900 ${Math.round(scH * 0.046)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(quickReply.label, sx + scW * 0.5, ry + rh * 0.52, scW * 0.66);
  }
}

// ---------- SCENA 25 — Wiadomość „Aktualne?” -> Kropla klika „Tak” ----------
function drawFrontS25Wiadomosc(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const px = w * 0.48;
  const py = h * 0.07;
  const pw = w * 0.41;
  const ph = h * 0.73;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    const msg1 = easeBackOut(lerp01(t, 0.06, 0.22));
    const clicked = t >= 0.68;
    const msg2 = easeBackOut(lerp01(t, 0.70, 0.86));

    drawVintedChatBase(
      ctx,
      sx,
      sy,
      scW,
      scH,
      u,
      [
        { from: 'buyer', text: 'Aktualne?', pop: msg1 },
        { from: 'kropla', text: 'Tak  ✓✓', pop: msg2 },
      ],
      { label: 'Odpowiedz: „Tak”', active: clicked }
    );

    // Kropla bezlitośnie jedzie w dół i klika „Tak” (0.50..0.70)
    const slide = easeInOut(lerp01(t, 0.48, 0.68));
    const kx = lerp(0.24, 0.52, slide);
    const ky = lerp(0.56, 0.86, slide);
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, u * 0.036, time, { tapping: t >= 0.65 && t <= 0.78 });
  });
}

// ---------- SCENA 26a & 26b — „A za 15 pójdzie?” -> „Może być” ----------
function drawFrontS26Negocjacje(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number,
  accepted: boolean
) {
  // W S26a ODLOTek oburzony pokazuje „20!”
  if (!accepted && t > 0.22) {
    const pop = easeBackOut(lerp01(t, 0.22, 0.4));
    ctx.save();
    ctx.translate(w * 0.24, h * 0.24);
    ctx.scale(pop, pop);
    rr(ctx, -u * 0.14, -u * 0.058, u * 0.28, u * 0.116, u * 0.022);
    fillStroke(ctx, '#ef233c', Math.max(3, u * 0.0065));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(u * 0.048)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NIE! 20 ZŁ!', 0, 1, u * 0.24);
    ctx.restore();
  }

  const px = w * 0.48;
  const py = h * 0.07;
  const pw = w * 0.41;
  const ph = h * 0.73;

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    const msg3 = accepted ? 1 : easeBackOut(lerp01(t, 0.10, 0.28));
    const msg4 = accepted ? easeBackOut(lerp01(t, 0.28, 0.46)) : 0;

    drawVintedChatBase(
      ctx,
      sx,
      sy,
      scW,
      scH,
      u,
      [
        { from: 'buyer', text: 'Aktualne?', pop: 1 },
        { from: 'kropla', text: 'Tak  ✓✓', pop: 1 },
        { from: 'buyer', text: 'A za 15 pójdzie?', pop: msg3 },
        { from: 'kropla', text: 'Może być  ✓✓', pop: msg4 },
      ],
      accepted
        ? { label: t >= 0.34 ? 'SPRZEDANO ZA 15 ZŁ ✓' : 'Może być', active: t >= 0.24 }
        : { label: 'Może być', active: false }
    );

    if (accepted) {
      const slide = easeInOut(lerp01(t, 0.04, 0.26));
      drawKropla(ctx, sx + scW * lerp(0.24, 0.52, slide), sy + scH * lerp(0.68, 0.86, slide), u * 0.036, time, {
        tapping: t >= 0.22 && t <= 0.36,
      });
    } else {
      drawKropla(ctx, sx + scW * 0.24, sy + scH * 0.70, u * 0.036, time);
    }
  });
}

// ---------- SCENA 27a & 27b — Finał: metka „15 ZŁ” na bluzie + telefon na podłodze z serduszkami ----------
function drawFrontS27Final(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number,
  secondBeat: boolean
) {
  const sw = Math.max(3, u * 0.0065);

  // Metka „15 ZŁ” wisząca na koszulce/bluzie ODLOTka (x=0.38, y=0.84, slot='left', scale=0.92)
  const cScale = charPxScale(h, 'left', 0.92);
  const tagX = w * 0.38;
  const tagY = h * 0.84 - 92 * cScale;
  drawPriceTag(ctx, tagX, tagY, u * 0.115, u * 0.092, '', '15 ZŁ', u, Math.sin(time * 2.5) * 0.08, {
    compact: true,
    accent: '#ef233c',
  });

  // Telefon leżący na podłodze z Kroplą i kolejnymi serduszkami pod jej zdjęciem!
  const phX = w * 0.55;
  const phY = h * 0.765;
  const phW = w * 0.15;
  const phH = u * 0.042;
  rr(ctx, phX, phY, phW, phH, u * 0.012);
  fillStroke(ctx, '#1b1f29', sw * 0.85);
  rr(ctx, phX + u * 0.01, phY + u * 0.008, phW - u * 0.02, phH - u * 0.016, u * 0.006);
  ctx.fillStyle = '#09090b';
  ctx.fill();
  drawKropla(ctx, phX + phW * 0.52, phY - u * 0.008, u * 0.022, time);

  // Serduszka unoszące się nad telefonem (w drugiej części jeszcze gęściej!)
  const count = secondBeat ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const p = (t * 1.3 + i / count) % 1;
    const hx = phX + phW * (0.25 + hash(i * 4.7) * 0.55) + Math.sin(time * 4 + i) * u * 0.018;
    const hy = phY - u * (0.04 + p * 0.28);
    ctx.save();
    ctx.globalAlpha = 1 - p * 0.85;
    drawHeart(ctx, hx, hy, u * 0.024, '#ff1f5a', Math.sin(time * 3 + i) * 0.2);
    ctx.restore();
  }
}

// ---------- SCENA 28 — Ostatni gag: Kupujący pokazuje telefon z ogłoszeniem! ----------
function drawFrontS28Kupujacy(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Metka „15 ZŁ” na bluzie ODLOTka (x=0.28, y=0.84, slot='left', scale=0.92)
  const cScale = charPxScale(h, 'left', 0.92);
  drawPriceTag(ctx, w * 0.28, h * 0.84 - 92 * cScale, u * 0.115, u * 0.092, '', '15 ZŁ', u, Math.sin(time * 2.4) * 0.07, {
    compact: true,
    accent: '#ef233c',
  });

  // Zbliżenie na telefon, który pokazuje Kupujący (pomiędzy postaciami u góry)
  const pop = easeBackOut(lerp01(t, 0.14, 0.34));
  if (pop > 0.02) {
    ctx.save();
    ctx.translate(w * 0.50, h * 0.27);
    ctx.scale(pop, pop);
    drawPhoneFrame(ctx, -w * 0.095, -h * 0.18, w * 0.19, h * 0.36, u * 0.80, { statusBg: '#09b1ba', darkStatus: true, wetDrops: false }, (sx, sy, scW, scH) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, scW, scH);
      ctx.fillStyle = '#09b1ba';
      ctx.fillRect(sx, sy + scH * 0.068, scW, scH * 0.14);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(scH * 0.07)}px ${FONT_HAND}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.14);

      rr(ctx, sx + scW * 0.12, sy + scH * 0.25, scW * 0.76, scH * 0.42, u * 0.01);
      fillStroke(ctx, '#ffe600', Math.max(1.8, u * 0.004));
      drawMiniOdlotekFace(ctx, sx + scW * 0.5, sy + scH * 0.47, scH * 0.34, { withCap: false, emotion: 'neutral' });

      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(scH * 0.08)}px ${FONT_UI}`;
      ctx.fillText('ODLOTEK', sx + scW * 0.5, sy + scH * 0.76, scW * 0.86);
      ctx.fillStyle = '#ef233c';
      ctx.font = `900 ${Math.round(scH * 0.095)}px ${FONT_UI}`;
      ctx.fillText('15 ZŁ ✓', sx + scW * 0.5, sy + scH * 0.88, scW * 0.86);
    });
    ctx.restore();
  }
}

// ---------- SCENA 29 — Zbliżenie na obrażoną minę ODLOTka + CIĘCIE DO CZERNI! ----------
function drawFrontS29Ciecie(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Metka „15 ZŁ” na zbliżeniu ODLOTka (closeup-center, x=0.5, y=1.08, scale=1.04)
  const cScale = charPxScale(h, 'closeup-center', 1.04);
  drawPriceTag(ctx, w * 0.50, h * 1.08 - 96 * cScale, u * 0.17, u * 0.13, '', '15 ZŁ', u, Math.sin(time * 2.2) * 0.04, {
    compact: true,
    accent: '#ef233c',
  });

  // Scenariusz: „Cięcie do czerni.” — twarde cięcie na końcówce ujęcia (t >= 0.78)
  if (t >= 0.78) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
  }
}
