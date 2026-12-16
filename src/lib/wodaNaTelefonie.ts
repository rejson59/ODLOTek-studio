import type { ArmPose, BackgroundId, CharacterConfig, Emotion, Scene, StageSlot } from '../types/studio';
import { drawCharacter } from './drawCharacter';
import { WODA_CAST_BY_ID, WODA_ODLOTEK_CZAPKA } from '../data/wodaNaTelefonieCast';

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

/** Proporcje prawdziwego smartfona w pionie (szerokość / wysokość ≈ 9 : 17,5 — smukły, nie kwadratowy!). */
const PHONE_ASPECT = 0.515;

function phoneRect(cx: number, py: number, ph: number) {
  const pw = ph * PHONE_ASPECT;
  return { px: cx - pw / 2, py, pw, ph };
}

/** Proporcje tego samego smartfona obróconego o 90° w poziom (np. do gry w Fortnite!). */
function landscapePhoneRect(cx: number, cy: number, pw: number) {
  const ph = pw * PHONE_ASPECT;
  return { px: cx - pw / 2, py: cy - ph / 2, pw, ph };
}

/** Prawdziwy konfig ODLOTka (z czapką i bez czapki) do zdjęć na TikToku i ogłoszeń na Vinted. */
const ODLOTEK_PHOTO_WITH_CAP: CharacterConfig = WODA_CAST_BY_ID.get(WODA_ODLOTEK_CZAPKA)!;
const ODLOTEK_PHOTO_NO_CAP: CharacterConfig = {
  ...ODLOTEK_PHOTO_WITH_CAP,
  id: 'odlotek',
  headgear: 'none',
  capLabel: undefined,
};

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
      return t < 0.60 ? 'serious' : 'tired';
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
      return 'rest';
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

  // Stałe drzwi wejściowe mieszkania na prawej ścianie (te same od sceny 1 aż do otwarcia w S28!)
  drawRightFrontDoor(ctx, w, h, u, 0, 0);
}

/** Zbliżenie na biurko z mokrym telefonem: TEN SAM dzienny pokój ODLOTka co w szerokim kadrze, tylko kamera przysunięta bliżej blatu. */
function drawPhoneCloseupBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number,
  time: number
) {
  const floorY = h * 0.85;

  // Identyczna jasnoniebieska ściana dzienna jak w `room-woda-desk` i `room-woda-empty`
  const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
  wallGrad.addColorStop(0, '#d2e2f2');
  wallGrad.addColorStop(1, '#e6eef7');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, floorY);

  // Ten sam pas lamperii i cienka listewka na ścianie
  ctx.fillStyle = '#c5d7ea';
  ctx.fillRect(0, floorY - h * 0.30, w, h * 0.30);
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.14)';
  ctx.lineWidth = sw * 0.45;
  ctx.beginPath();
  ctx.moveTo(0, floorY - h * 0.30);
  ctx.lineTo(w, floorY - h * 0.30);
  ctx.stroke();

  // Biała listwa przypodłogowa + drewniany parkiet i fragment dywanu pod biurkiem
  ctx.fillStyle = '#f2f4f8';
  ctx.fillRect(0, floorY - h * 0.028, w, h * 0.028);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.65;
  ctx.beginPath();
  ctx.moveTo(0, floorY - h * 0.028);
  ctx.lineTo(w, floorY - h * 0.028);
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, '#c69868');
  floorGrad.addColorStop(1, '#a97b4c');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  drawFloorRug(ctx, w * 0.42, h * 0.92, w * 0.56, h * 0.13, u);

  // To samo okno po lewej (z chmurką, szprosami, parapetem i granatową zasłonką — lekko powiększone w zbliżeniu)
  const wx = -w * 0.015;
  const wy = h * 0.05;
  const ww = w * 0.195;
  const wh = h * 0.37;
  rr(ctx, wx, wy, ww, wh, u * 0.012);
  fillStroke(ctx, '#9ad7ff', sw * 0.85);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(wx + ww * 0.38, wy + wh * 0.38, ww * 0.14, 0, TAU);
  ctx.arc(wx + ww * 0.54, wy + wh * 0.34, ww * 0.17, 0, TAU);
  ctx.arc(wx + ww * 0.69, wy + wh * 0.4, ww * 0.12, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.65;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.52);
  ctx.lineTo(wx + ww, wy + wh * 0.52);
  ctx.stroke();
  rr(ctx, wx - u * 0.015, wy + wh - u * 0.005, ww + u * 0.03, u * 0.022, u * 0.008);
  fillStroke(ctx, '#f7f9fc', sw * 0.75);
  // Ta sama granatowa zasłona po lewej krawędzi okna
  rr(ctx, wx - u * 0.01, wy - u * 0.01, ww * 0.23, wh + u * 0.06, u * 0.01);
  fillStroke(ctx, '#355078', sw * 0.75);

  // Ten sam żółty plakat „ODLOT” na tylnej ścianie pokoju (wyśrodkowany między oknem a smartfonem;
  // w S14 i S15 chowa się czysto za telefonem bez wystającego żółtego paska przy ramce!)
  drawWallPoster(ctx, w * 0.395, h * 0.07, w * 0.132, h * 0.265, u);

  // Te same brązowe drzwi wejściowe mieszkania na prawej krawędzi pokoju (w zbliżeniu!)
  drawRightFrontDoor(ctx, w, h, u, 0, 0, true);

  // Subtelna jasna poświata od ekranu telefonu po prawej
  const glowPulse = 0.11 + Math.sin(time * 3.1) * 0.025;
  const glow = ctx.createRadialGradient(w * 0.67, h * 0.44, u * 0.04, w * 0.67, h * 0.44, u * 0.54);
  glow.addColorStop(0, `rgba(56, 189, 248, ${glowPulse.toFixed(3)})`);
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, floorY);
}

/** Otwarte drzwi mieszkania + polska klatka schodowa po prawej (finałowy gag z Kupującym!). */
function drawDoorwayBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number
) {
  const floorY = h * 0.81;
  const splitX = w * 0.48;

  // Lewa połowa: DOKŁADNIE to samo puste mieszkanie ODLOTka (ta sama ściana, lamperia, listwa i parkiet!)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
  wallGrad.addColorStop(0, '#d2e2f2');
  wallGrad.addColorStop(1, '#e6eef7');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, splitX, floorY);

  ctx.fillStyle = '#c5d7ea';
  ctx.fillRect(0, floorY - h * 0.24, splitX, h * 0.24);
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.14)';
  ctx.lineWidth = sw * 0.45;
  ctx.beginPath();
  ctx.moveTo(0, floorY - h * 0.24);
  ctx.lineTo(splitX, floorY - h * 0.24);
  ctx.stroke();

  // Ta sama biała listwa przypodłogowa po lewej stronie
  ctx.fillStyle = '#f2f4f8';
  ctx.fillRect(0, floorY - h * 0.028, splitX, h * 0.028);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.7;
  ctx.beginPath();
  ctx.moveTo(0, floorY - h * 0.028);
  ctx.lineTo(splitX, floorY - h * 0.028);
  ctx.stroke();

  // Ten sam drewniany parkiet po lewej
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, '#c69868');
  floorGrad.addColorStop(1, '#a97b4c');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, splitX, h - floorY);
  ctx.strokeStyle = 'rgba(70, 44, 20, 0.25)';
  ctx.lineWidth = sw * 0.45;
  for (let i = 1; i <= 4; i++) {
    const py = floorY + ((h - floorY) * i) / 4.2;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(splitX, py);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const px = (w * (i + 0.35)) / 6.5;
    ctx.beginPath();
    ctx.moveTo(px, floorY);
    ctx.lineTo(px + (px - w * 0.5) * 0.22, h);
    ctx.stroke();
  }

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

  // Gruba futryna drzwiowa pośrodku (ten sam kolor `#5c3c24` co zamknięte drzwi!)
  const frameW = w * 0.045;
  rr(ctx, splitX - frameW * 0.5, h * 0.08, frameW, floorY - h * 0.08, u * 0.008);
  fillStroke(ctx, '#5c3c24', sw * 0.85);
  // Górna belka futryny
  rr(ctx, splitX - frameW * 0.5, h * 0.06, w * 0.44, h * 0.055, u * 0.008);
  fillStroke(ctx, '#5c3c24', sw * 0.85);

  // Skrzydło drzwi otwarte do środka (ten sam kolor `#8c5d36` co zamknięte drzwi w pokoju!)
  ctx.beginPath();
  ctx.moveTo(splitX - frameW * 0.45, h * 0.1);
  ctx.lineTo(w * 0.39, h * 0.15);
  ctx.lineTo(w * 0.39, floorY - h * 0.02);
  ctx.lineTo(splitX - frameW * 0.45, floorY);
  ctx.closePath();
  fillStroke(ctx, '#8c5d36', sw * 0.85);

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

/** Prawdziwy, smukły smartfon w proporcjach pionowych (wąskie ramki, przyciski po obu stronach, Dynamic Island, pasek domowy). */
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
  const sw = Math.max(3.2, Math.min(u * 0.0072, pw * 0.025));
  const outerR = pw * 0.145;
  const padX = pw * 0.052;
  const padTop = ph * 0.024;
  const padBot = ph * 0.024;
  const sx = px + padX;
  const sy = py + padTop;
  const scW = pw - padX * 2;
  const scH = ph - padTop - padBot;
  const innerR = scW * 0.11;

  ctx.save();
  if (opts.tilt) {
    ctx.translate(px + pw / 2, py + ph / 2);
    ctx.rotate(opts.tilt);
    ctx.translate(-(px + pw / 2), -(py + ph / 2));
  }

  // Płaski komiksowy cień pod smartfonem
  ctx.fillStyle = 'rgba(14, 16, 20, 0.28)';
  rr(ctx, px + sw * 1.9, py + sw * 2.1, pw, ph, outerR);
  ctx.fill();

  // Przyciski boczne (lewa krawędź: wyciszenie + głośność +/-; prawa krawędź: przycisk zasilania)
  const btnW = Math.max(3, pw * 0.026);
  const btnR = btnW * 0.45;
  ctx.fillStyle = '#2d3446';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.8, sw * 0.55);
  // Wyciszenie (lewa góra)
  rr(ctx, px - btnW * 0.72, py + ph * 0.155, btnW, ph * 0.042, btnR);
  ctx.fill();
  ctx.stroke();
  // Głośność + i - (lewy bok)
  rr(ctx, px - btnW * 0.72, py + ph * 0.225, btnW, ph * 0.072, btnR);
  ctx.fill();
  ctx.stroke();
  rr(ctx, px - btnW * 0.72, py + ph * 0.312, btnW, ph * 0.072, btnR);
  ctx.fill();
  ctx.stroke();
  // Zasilanie (prawy bok)
  rr(ctx, px + pw - btnW * 0.28, py + ph * 0.245, btnW, ph * 0.115, btnR);
  ctx.fill();
  ctx.stroke();

  // Obudowa smartfona (ciemny grafit + metaliczny błysk ramki)
  rr(ctx, px, py, pw, ph, outerR);
  fillStroke(ctx, '#171a22', sw * 1.05);
  rr(ctx, px + sw * 0.52, py + sw * 0.52, pw - sw * 1.04, ph - sw * 1.04, Math.max(4, outerR - sw * 0.5));
  ctx.strokeStyle = '#384155';
  ctx.lineWidth = Math.max(1.4, sw * 0.34);
  ctx.stroke();

  // Ekran (clip!)
  ctx.save();
  rr(ctx, sx, sy, scW, scH, innerR);
  ctx.clip();

  // Zawartość ekranu
  drawScreen(sx, sy, scW, scH);

  // Pasek stanu (godzina + Dynamic Island z obiektywem + zasięg + bateria)
  const barH = scH * 0.058;
  if (opts.statusBg) {
    ctx.fillStyle = opts.statusBg;
    ctx.fillRect(sx, sy, scW, barH);
  }
  const fg = opts.darkStatus ? '#ffffff' : INK;
  ctx.fillStyle = fg;
  ctx.font = `700 ${Math.max(7, Math.round(scW * 0.065))}px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('14:20', sx + scW * 0.065, sy + barH * 0.56, scW * 0.24);

  // Górna wyspa aparatu (Dynamic Island) + drobny błysk soczewki
  const islW = scW * 0.31;
  const islH = barH * 0.52;
  const islX = sx + (scW - islW) / 2;
  const islY = sy + (barH - islH) * 0.52;
  rr(ctx, islX, islY, islW, islH, islH * 0.5);
  ctx.fillStyle = '#0e1014';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(islX + islW * 0.76, islY + islH * 0.5, islH * 0.24, 0, TAU);
  ctx.fillStyle = '#243b6b';
  ctx.fill();

  // Mini słupki zasięgu + bateria po prawej
  const sigX = sx + scW * 0.725;
  const sigBaseY = sy + barH * 0.72;
  for (let i = 0; i < 3; i++) {
    const sh = barH * (0.15 + i * 0.1);
    ctx.fillStyle = fg;
    ctx.fillRect(sigX + i * scW * 0.022, sigBaseY - sh, scW * 0.015, sh);
  }
  const bx = sx + scW * 0.815;
  const by = sy + barH * 0.35;
  const bw = scW * 0.11;
  const bh = barH * 0.34;
  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(1.3, sw * 0.3);
  rr(ctx, bx, by, bw, bh, 2);
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.fillRect(bx + bw + 1, by + bh * 0.26, Math.max(1.5, scW * 0.012), bh * 0.48);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(bx + 1.8, by + 1.8, Math.max(2, (bw - 3.6) * 0.74), Math.max(2, bh - 3.6));

  // Dolny pasek gestu „Home” jak w prawdziwym smartfonie
  const homeW = scW * 0.34;
  const homeH = Math.max(2.6, scH * 0.0082);
  rr(ctx, sx + (scW - homeW) / 2, sy + scH - scH * 0.024, homeW, homeH, homeH * 0.5);
  ctx.fillStyle = opts.darkStatus ? 'rgba(255,255,255,0.45)' : 'rgba(14,16,20,0.32)';
  ctx.fill();

  // Delikatny ukośny refleks szkła w lewym górnym narożniku (nie pogarsza czytelności)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + scW * 0.52, sy);
  ctx.lineTo(sx, sy + scH * 0.26);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // Obrys ekranu
  rr(ctx, sx, sy, scW, scH, innerR);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.6;
  ctx.stroke();

  // Drobne kropelki wody na krawędziach mokrego telefonu (poza linią nagłówków i przycisków)
  if (opts.wetDrops !== false) {
    const spots = [
      [0.045, 0.24, 0.024],
      [0.955, 0.20, 0.028],
      [0.055, 0.94, 0.022],
      [0.945, 0.94, 0.026],
    ];
    for (const [fx, fy, fr] of spots) {
      ctx.beginPath();
      ctx.arc(sx + scW * fx, sy + scH * fy, scW * fr, 0, TAU);
      ctx.fillStyle = 'rgba(120, 232, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(14, 16, 20, 0.55)';
      ctx.lineWidth = Math.max(1.2, sw * 0.28);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Ten sam prawdziwy smartfon obrócony o 90° w poziom (landscape — do grania w Fortnite!).
 * Dynamic Island ląduje pionowo na lewej krawędzi ekranu, przyciski głośności są na górnej
 * krawędzi obudowy, zasilanie u dołu, a pasek domowy na dole ekranu.
 */
function drawLandscapePhoneFrame(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pw: number,
  ph: number,
  u: number,
  opts: {
    tilt?: number;
    wet?: boolean;
    darkHomeBar?: boolean;
  },
  drawScreen: (sx: number, sy: number, scW: number, scH: number) => void
) {
  const sw = Math.max(2.8, u * 0.0064);
  const outerR = ph * 0.175;
  const bezel = ph * 0.056;
  const sx = px + bezel;
  const sy = py + bezel;
  const scW = pw - bezel * 2;
  const scH = ph - bezel * 2;
  const innerR = scH * 0.11;

  ctx.save();
  if (opts.tilt) {
    ctx.translate(px + pw / 2, py + ph / 2);
    ctx.rotate(opts.tilt);
    ctx.translate(-(px + pw / 2), -(py + ph / 2));
  }

  // Płaski komiksowy cień pod poziomym smartfonem
  ctx.fillStyle = 'rgba(14, 16, 20, 0.28)';
  rr(ctx, px + sw * 1.9, py + sw * 2.1, pw, ph, outerR);
  ctx.fill();

  // Przyciski boczne obrócone razem z telefonem (góra: głośność +/- i przełącznik; dół: zasilanie)
  const btnH = Math.max(3, ph * 0.026);
  const btnR = btnH * 0.45;
  ctx.fillStyle = '#2d3446';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.8, sw * 0.55);
  rr(ctx, px + pw * 0.155, py - btnH * 0.72, pw * 0.042, btnH, btnR);
  ctx.fill();
  ctx.stroke();
  rr(ctx, px + pw * 0.225, py - btnH * 0.72, pw * 0.072, btnH, btnR);
  ctx.fill();
  ctx.stroke();
  rr(ctx, px + pw * 0.312, py - btnH * 0.72, pw * 0.072, btnH, btnR);
  ctx.fill();
  ctx.stroke();
  rr(ctx, px + pw * 0.245, py + ph - btnH * 0.28, pw * 0.115, btnH, btnR);
  ctx.fill();
  ctx.stroke();

  // Obudowa smartfona (ciemny grafit + metaliczny błysk ramki)
  rr(ctx, px, py, pw, ph, outerR);
  fillStroke(ctx, '#171a22', sw * 1.05);
  rr(ctx, px + sw * 0.52, py + sw * 0.52, pw - sw * 1.04, ph - sw * 1.04, Math.max(4, outerR - sw * 0.5));
  ctx.strokeStyle = '#384155';
  ctx.lineWidth = Math.max(1.4, sw * 0.34);
  ctx.stroke();

  // Ekran (clip!)
  ctx.save();
  rr(ctx, sx, sy, scW, scH, innerR);
  ctx.clip();

  // Zawartość gry w poziomie
  drawScreen(sx, sy, scW, scH);

  // Pionowa Dynamic Island z obiektywem na lewej krawędzi ekranu
  const diW = scH * 0.068;
  const diH = scH * 0.285;
  const diX = sx + scH * 0.022;
  const diY = sy + (scH - diH) * 0.5;
  rr(ctx, diX, diY, diW, diH, diW * 0.5);
  ctx.fillStyle = '#090b10';
  ctx.fill();
  // Soczewka aparatu do selfie
  ctx.beginPath();
  ctx.arc(diX + diW * 0.5, diY + diH * 0.26, diW * 0.25, 0, TAU);
  ctx.fillStyle = '#1e2b4d';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(diX + diW * 0.44, diY + diH * 0.23, diW * 0.09, 0, TAU);
  ctx.fillStyle = 'rgba(120, 210, 255, 0.72)';
  ctx.fill();

  // Subtelny pasek domowy u dołu ekranu (jak w grach mobilnych w poziomie)
  rr(ctx, sx + scW * 0.37, sy + scH - Math.max(4, scH * 0.032), scW * 0.26, Math.max(2.6, scH * 0.015), 4);
  ctx.fillStyle = opts.darkHomeBar ? 'rgba(20, 24, 34, 0.36)' : 'rgba(255, 255, 255, 0.46)';
  ctx.fill();

  // Subtelny ukośny refleks szkła w lewym górnym rogu
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + scW * 0.24, sy);
  ctx.lineTo(sx, sy + scH * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  // Cienka ramka wokół ekranu
  rr(ctx, sx, sy, scW, scH, innerR);
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.45)';
  ctx.lineWidth = Math.max(1.5, sw * 0.36);
  ctx.stroke();

  if (opts.wet) {
    const spots = [
      [0.08, 0.08, 0.022],
      [0.94, 0.10, 0.025],
      [0.93, 0.91, 0.022],
    ];
    for (const [fx, fy, fr] of spots) {
      ctx.beginPath();
      ctx.arc(sx + scW * fx, sy + scH * fy, scH * fr, 0, TAU);
      ctx.fillStyle = 'rgba(120, 232, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(14, 16, 20, 0.55)';
      ctx.lineWidth = Math.max(1.2, sw * 0.28);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Smukły smartfon leżący płasko na biurku albo podłodze (z metaliczną krawędzią i wyspą aparatu). */
function drawFlatPhone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pw: number,
  ph: number,
  screenColor: string,
  u: number
) {
  const sw = Math.max(2.6, u * 0.0058);
  ctx.save();
  // Lekki cień na blacie/podłodze
  ctx.fillStyle = 'rgba(14, 16, 20, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x + pw * 0.5, y + ph + u * 0.003, pw * 0.52, u * 0.009, 0, 0, TAU);
  ctx.fill();

  // Cienka obudowa w lekkiej perspektywie (trapez)
  ctx.beginPath();
  ctx.moveTo(x + pw * 0.08, y);
  ctx.lineTo(x + pw * 0.92, y);
  ctx.lineTo(x + pw, y + ph);
  ctx.lineTo(x, y + ph);
  ctx.closePath();
  fillStroke(ctx, '#171a22', sw);

  // Metaliczna dolna krawędź obudowy
  ctx.fillStyle = '#384155';
  ctx.fillRect(x + sw * 0.4, y + ph * 0.68, pw - sw * 0.8, ph * 0.28);

  // Świecący ekran na górnej płaszczyźnie
  ctx.beginPath();
  ctx.moveTo(x + pw * 0.13, y + ph * 0.16);
  ctx.lineTo(x + pw * 0.87, y + ph * 0.16);
  ctx.lineTo(x + pw * 0.92, y + ph * 0.66);
  ctx.lineTo(x + pw * 0.08, y + ph * 0.66);
  ctx.closePath();
  ctx.fillStyle = screenColor;
  ctx.fill();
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
  time: number,
  closeup = false
) {
  const sw = Math.max(3.5, u * 0.0075);
  const floorY = closeup ? h * 0.85 : h * 0.81;
  const dx = closeup ? w * 0.885 : w * 0.835;
  const dw = closeup ? w * 0.14 : w * 0.13;
  const dy = closeup ? h * 0.15 : h * 0.2;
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

/**
 * Złote pergaminowe tło ekranu nagrody z Fortnite („PIRATE SHOP ACCESS UNLOCKED!”):
 * ciepły promienisty rozbłysk, powoli obracające się złote promienie i subtelny
 * przerywany szlak mapy skarbów w narożnikach.
 */
function drawTreasureMapSunburst(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scW: number,
  scH: number,
  cx: number,
  cy: number,
  time: number,
  intensity = 1
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, scW, scH);
  ctx.clip();

  const maxR = Math.hypot(scW, scH);
  const bg = ctx.createRadialGradient(cx, cy, maxR * 0.05, cx, cy, maxR * 0.85);
  bg.addColorStop(0, '#fff7c2');
  bg.addColorStop(0.28, '#facc15');
  bg.addColorStop(0.66, '#d97706');
  bg.addColorStop(1, '#78350f');
  ctx.fillStyle = bg;
  ctx.fillRect(sx, sy, scW, scH);

  // Obracające się złote promienie (czyste, bez luźnych kuleczek)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(time * 0.42);
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * TAU;
    const a1 = a0 + (TAU / rays) * 0.46;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, maxR * 1.05 * intensity, a0, a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 249, 200, 0.34)' : 'rgba(251, 191, 36, 0.22)';
    ctx.fill();
  }
  ctx.restore();

  // Subtelna przerywana ścieżka pirackiej mapy skarbów + znak X w rogach
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.30)';
  ctx.lineWidth = Math.max(1.6, scH * 0.011);
  ctx.setLineDash([scH * 0.036, scH * 0.026]);
  ctx.beginPath();
  ctx.moveTo(sx + scW * 0.06, sy + scH * 0.86);
  ctx.quadraticCurveTo(sx + scW * 0.16, sy + scH * 0.62, sx + scW * 0.30, sy + scH * 0.68);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx + scW * 0.68, sy + scH * 0.16);
  ctx.quadraticCurveTo(sx + scW * 0.84, sy + scH * 0.24, sx + scW * 0.92, sy + scH * 0.12);
  ctx.stroke();
  ctx.setLineDash([]);
  // Mały piracki krzyżyk „X” na mapie
  const mx = sx + scW * 0.91;
  const my = sy + scH * 0.13;
  const mr = scH * 0.034;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mx - mr, my - mr);
  ctx.lineTo(mx + mr, my + mr);
  ctx.moveTo(mx + mr, my - mr);
  ctx.lineTo(mx - mr, my + mr);
  ctx.stroke();
  ctx.restore();

  // Ciepła winieta krawędzi dla efektu kinowej karty nagrody
  const vig = ctx.createRadialGradient(cx, cy, maxR * 0.22, cx, cy, maxR * 0.86);
  vig.addColorStop(0, 'rgba(255, 255, 255, 0)');
  vig.addColorStop(1, 'rgba(69, 26, 3, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(sx, sy, scW, scH);

  ctx.restore();
}

/**
 * Autentyczny, ultra-rzadki medalion z Fortnite: **Pirate Shop Access Token** („Pirate Token”,
 * mini-sezon Treasure Hunters — oficjalna szansa 1 na 137 500 skrzynek!).
 * Wzorowany na oficjalnej ikonie w grze:
 *  - ciemno-brązowy krążek tła i asymetryczny 3-częściowy złoty pierścień kompasu,
 *  - 8-ramienna fazowana złota róża wiatrów 3D (4 długie kolce główne + 4 krótsze ukośne),
 *  - wypukła złota oprawa z fasetowanym, świecącym bursztynowo-złotym klejnotem low-poly,
 *  - biały, masywny emblemat „F” z Fortnite i błyski światła.
 */
function drawFortnitePirateToken(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  time: number
) {
  ctx.save();
  ctx.translate(cx, cy);

  const inkStroke = '#3b1d06';
  const outlineW = Math.max(1.4, r * 0.042);

  // 1. Złota poświata za medalionem
  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.48);
  halo.addColorStop(0, 'rgba(255, 247, 173, 0.92)');
  halo.addColorStop(0.55, 'rgba(250, 204, 21, 0.42)');
  halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.48, 0, TAU);
  ctx.fill();

  // 2. Ciemnobrązowy metaliczny krążek bazowy
  const backGrad = ctx.createLinearGradient(-r * 0.7, -r * 0.7, r * 0.7, r * 0.8);
  backGrad.addColorStop(0, '#854d14');
  backGrad.addColorStop(0.5, '#593009');
  backGrad.addColorStop(1, '#3b1d06');
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.91, 0, TAU);
  ctx.fillStyle = backGrad;
  ctx.fill();
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = outlineW;
  ctx.stroke();

  // Wewnętrzny ciemny rowek za pierścieniem
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.73, 0, TAU);
  ctx.strokeStyle = 'rgba(255, 215, 100, 0.25)';
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.stroke();

  // 3. Asymetryczny 3-segmentowy złoty pierścień kompasu (dokładnie jak w oficjalnej ikonie!)
  const ringSegments: Array<[number, number]> = [
    [-2.42, 1.56], // długi łuk góra-prawo-dół (~228°)
    [2.68, 3.64],  // boczny łuk po lewej
    [1.86, 2.38],  // krótki klin w lewym dolnym rogu
  ];
  const rInner = r * 0.71;
  const rOuter = r * 0.915;
  for (const [a0, a1] of ringSegments) {
    const segGrad = ctx.createLinearGradient(-r, -r, r, r);
    segGrad.addColorStop(0, '#fff4b8');
    segGrad.addColorStop(0.35, '#f6be32');
    segGrad.addColorStop(0.75, '#c97b14');
    segGrad.addColorStop(1, '#854509');
    ctx.beginPath();
    ctx.arc(0, 0, rOuter, a0, a1);
    ctx.arc(0, 0, rInner, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = segGrad;
    ctx.fill();
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = Math.max(1.1, r * 0.032);
    ctx.stroke();

    // Wąski metaliczny refleks na zewnętrznej krawędzi łuku
    ctx.beginPath();
    ctx.arc(0, 0, rOuter - r * 0.03, a0 + 0.08, a1 - 0.08);
    ctx.strokeStyle = 'rgba(255, 250, 210, 0.55)';
    ctx.lineWidth = Math.max(1, r * 0.022);
    ctx.stroke();
  }

  // 4. 8-ramienna fazowana 3D złota róża wiatrów:
  //    najpierw 4 krótsze kolce ukośne (NE/SE/SW/NW), potem 4 długie główne (N/E/S/W)
  const drawBeveledSpike = (angle: number, tipLen: number, baseHalfW: number) => {
    ctx.save();
    ctx.rotate(angle);
    const baseR = r * 0.52;

    // Jasna połówka fazy (oświetlona)
    const litGrad = ctx.createLinearGradient(0, -baseR, 0, -tipLen);
    litGrad.addColorStop(0, '#f5c23b');
    litGrad.addColorStop(0.55, '#fff4ba');
    litGrad.addColorStop(1, '#ffffff');
    ctx.beginPath();
    ctx.moveTo(0, -baseR);
    ctx.lineTo(-baseHalfW, -baseR);
    ctx.lineTo(0, -tipLen);
    ctx.closePath();
    ctx.fillStyle = litGrad;
    ctx.fill();

    // Ciemniejsza połówka fazy (cień 3D)
    const darkGrad = ctx.createLinearGradient(0, -baseR, 0, -tipLen);
    darkGrad.addColorStop(0, '#8a4708');
    darkGrad.addColorStop(0.55, '#cf7d15');
    darkGrad.addColorStop(1, '#f7c948');
    ctx.beginPath();
    ctx.moveTo(0, -baseR);
    ctx.lineTo(baseHalfW, -baseR);
    ctx.lineTo(0, -tipLen);
    ctx.closePath();
    ctx.fillStyle = darkGrad;
    ctx.fill();

    // Ostry obrys kolca + delikatna grań środkowa
    ctx.beginPath();
    ctx.moveTo(-baseHalfW, -baseR);
    ctx.lineTo(0, -tipLen);
    ctx.lineTo(baseHalfW, -baseR);
    ctx.closePath();
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = Math.max(1.1, r * 0.032);
    ctx.lineJoin = 'miter';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -baseR);
    ctx.lineTo(0, -tipLen * 0.94);
    ctx.strokeStyle = 'rgba(255, 252, 230, 0.55)';
    ctx.lineWidth = Math.max(0.8, r * 0.016);
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < 4; i++) {
    drawBeveledSpike(Math.PI * 0.25 + i * (Math.PI * 0.5), r * 0.95, r * 0.145);
  }
  for (let i = 0; i < 4; i++) {
    drawBeveledSpike(i * (Math.PI * 0.5), r * 1.15, r * 0.185);
  }

  // 5. Wypukły złoty pierścień oprawy wokół klejnotu
  const bezelGrad = ctx.createLinearGradient(-r * 0.6, -r * 0.6, r * 0.6, r * 0.6);
  bezelGrad.addColorStop(0, '#fff7cc');
  bezelGrad.addColorStop(0.32, '#f5c036');
  bezelGrad.addColorStop(0.7, '#b8680e');
  bezelGrad.addColorStop(1, '#6e3706');
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.60, 0, TAU);
  ctx.fillStyle = bezelGrad;
  ctx.fill();
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = outlineW;
  ctx.stroke();

  // 6. Świecący, fasetowany bursztynowo-złoty klejnot low-poly w środku
  const gemR = r * 0.505;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, gemR, 0, TAU);
  ctx.clip();

  const gemBase = ctx.createRadialGradient(-gemR * 0.28, -gemR * 0.30, gemR * 0.06, 0, 0, gemR * 1.08);
  gemBase.addColorStop(0, '#fffbe0');
  gemBase.addColorStop(0.38, '#ffd43b');
  gemBase.addColorStop(0.76, '#f59f00');
  gemBase.addColorStop(1, '#9c4c08');
  ctx.fillStyle = gemBase;
  ctx.fillRect(-gemR, -gemR, gemR * 2, gemR * 2);

  // Geometryczne fasetki low-poly klejnotu (jak w oficjalnym renderze 3D!)
  const facets: Array<{ pts: Array<[number, number]>; color: string }> = [
    { pts: [[-1, -1], [0.08, -1], [-0.22, -0.18], [-1, -0.15]], color: 'rgba(255, 252, 214, 0.52)' },
    { pts: [[0.08, -1], [1, -0.82], [0.55, -0.10], [-0.22, -0.18]], color: 'rgba(255, 224, 92, 0.36)' },
    { pts: [[-1, -0.15], [-0.22, -0.18], [-0.45, 0.56], [-1, 0.72]], color: 'rgba(245, 178, 28, 0.32)' },
    { pts: [[0.55, -0.10], [1, -0.82], [1, 0.58], [0.22, 0.48]], color: 'rgba(217, 119, 6, 0.34)' },
    { pts: [[-0.45, 0.56], [0.22, 0.48], [0.85, 1], [-0.85, 1]], color: 'rgba(146, 64, 14, 0.42)' },
    { pts: [[-0.22, -0.18], [0.55, -0.10], [0.22, 0.48], [-0.45, 0.56]], color: 'rgba(255, 241, 166, 0.30)' },
  ];
  for (const f of facets) {
    ctx.beginPath();
    f.pts.forEach(([fx, fy], idx) => {
      if (idx === 0) ctx.moveTo(fx * gemR, fy * gemR);
      else ctx.lineTo(fx * gemR, fy * gemR);
    });
    ctx.closePath();
    ctx.fillStyle = f.color;
    ctx.fill();
  }

  // Owalny, szklisty blik w lewym górnym rogu klejnotu
  ctx.save();
  ctx.translate(-gemR * 0.36, -gemR * 0.44);
  ctx.rotate(-0.62);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
  ctx.beginPath();
  ctx.ellipse(0, 0, gemR * 0.32, gemR * 0.14, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Płynny animowany pas połysku przebiegający po klejnocie
  const shimmerX = Math.sin(time * 2.1) * gemR * 1.45;
  ctx.save();
  ctx.translate(shimmerX, 0);
  ctx.rotate(-0.55);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(-gemR * 0.16, -gemR * 1.4, gemR * 0.32, gemR * 2.8);
  ctx.restore();

  ctx.restore();

  // Wewnętrzna krawędź oprawy klejnotu
  ctx.beginPath();
  ctx.arc(0, 0, gemR, 0, TAU);
  ctx.strokeStyle = 'rgba(72, 34, 6, 0.72)';
  ctx.lineWidth = Math.max(1.1, r * 0.028);
  ctx.stroke();

  // 7. Ikoniczne, masywne białe „F” w stylu Fortnite (lekko zwężane ku dołowi)
  const drawFortniteF = (ox: number, oy: number) => {
    const s = gemR;
    ctx.beginPath();
    ctx.moveTo(ox - s * 0.32, oy - s * 0.56);
    ctx.lineTo(ox + s * 0.38, oy - s * 0.56);
    ctx.lineTo(ox + s * 0.33, oy - s * 0.27);
    ctx.lineTo(ox - s * 0.03, oy - s * 0.27);
    ctx.lineTo(ox - s * 0.03, oy - s * 0.08);
    ctx.lineTo(ox + s * 0.28, oy - s * 0.08);
    ctx.lineTo(ox + s * 0.24, oy + s * 0.18);
    ctx.lineTo(ox - s * 0.03, oy + s * 0.18);
    ctx.lineTo(ox - s * 0.05, oy + s * 0.58);
    ctx.lineTo(ox - s * 0.30, oy + s * 0.56);
    ctx.closePath();
  };
  // Ciepły tłoczony cień pod literą „F”
  drawFortniteF(r * 0.022, r * 0.032);
  ctx.fillStyle = 'rgba(120, 53, 15, 0.55)';
  ctx.fill();
  // Białe „F” na wierzchu
  drawFortniteF(0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.45)';
  ctx.lineWidth = Math.max(0.8, r * 0.018);
  ctx.stroke();

  // 8. Dwie czyste 4-ramienne gwiazdki błysku na krawędzi medalionu
  const drawGlint = (gx: number, gy: number, gr: number, phase: number) => {
    const pulse = 0.65 + 0.35 * Math.sin(time * 4.2 + phase);
    const s = gr * pulse;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.14, -s * 0.14, s, 0);
    ctx.quadraticCurveTo(s * 0.14, s * 0.14, 0, s);
    ctx.quadraticCurveTo(-s * 0.14, s * 0.14, -s, 0);
    ctx.quadraticCurveTo(-s * 0.14, -s * 0.14, 0, -s);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  };
  drawGlint(r * 0.72, -r * 0.74, r * 0.23, 0);
  drawGlint(-r * 0.78, r * 0.52, r * 0.16, 2.2);

  ctx.restore();
}

/** Miniaturowy Battle Bus unoszący się nad wyspą w lobby Fortnite Mobile (S11). */
function drawMiniBattleBus(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  const sw = Math.max(1.2, s * 0.08);
  // Balon
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.85, s * 0.62, s * 0.56, 0, 0, TAU);
  fillStroke(ctx, '#2563eb', sw);
  // Żółty pas na balonie
  ctx.beginPath();
  ctx.arc(0, -s * 0.85, s * 0.56, -0.35, 0.35);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = Math.max(1.4, s * 0.14);
  ctx.stroke();
  // Linki do autobusu
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(-s * 0.32, -s * 0.34);
  ctx.lineTo(-s * 0.36, s * 0.04);
  ctx.moveTo(s * 0.32, -s * 0.34);
  ctx.lineTo(s * 0.36, s * 0.04);
  ctx.stroke();
  // Niebieski autobus
  rr(ctx, -s * 0.66, 0, s * 1.32, s * 0.44, s * 0.1);
  fillStroke(ctx, '#1d4ed8', sw);
  // Okienka
  ctx.fillStyle = '#bae6fd';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(-s * 0.52 + i * s * 0.27, s * 0.08, s * 0.18, s * 0.15);
  }
  ctx.restore();
}

/**
 * Prawdziwy ODLOTek na zdjęciu selfie z przedniej kamery (S15 i miniaturka TikToka w S16).
 * Rysowany bezpośrednio przez `drawCharacter` — identyczna sylwetka, czapka ODLOT, bluza,
 * oczy, nos i ręce co główna postać w odcinku; Kropla wchodzi w pierwszy plan, zostawiając
 * jedno zdziwione oko i czapkę ODLOTka.
 */
function drawRealOdlotekSelfie(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  time: number,
  opts: {
    peekShift: number;
    kroplaXFrac: number;
    kroplaYFrac: number;
    kroplaRadius: number;
    radius?: number;
  }
) {
  ctx.save();
  if (opts.radius && opts.radius > 0) {
    rr(ctx, rx, ry, rw, rh, opts.radius);
  } else {
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
  }
  ctx.clip();

  // Tło pokoju w przedniej kamerze (ta sama jasnoniebieska ściana i okno z pokoju ODLOTka!)
  const bg = ctx.createLinearGradient(rx, ry, rx, ry + rh);
  bg.addColorStop(0, '#d2e2f2');
  bg.addColorStop(0.68, '#e6eef7');
  bg.addColorStop(1, '#c5d7ea');
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, rw, rh);

  // To samo okno pokoju w tle kadru zdjęcia (z niebem, chmurką i szprosami)
  const wx = rx + rw * 0.06;
  const wy = ry + rh * 0.08;
  const ww = rw * 0.34;
  const wh = rh * 0.32;
  rr(ctx, wx, wy, ww, wh, rw * 0.03);
  ctx.fillStyle = '#9ad7ff';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(wx + ww * 0.42, wy + wh * 0.42, ww * 0.15, 0, TAU);
  ctx.arc(wx + ww * 0.60, wy + wh * 0.38, ww * 0.17, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.32)';
  ctx.lineWidth = Math.max(1.5, rw * 0.012);
  rr(ctx, wx, wy, ww, wh, rw * 0.03);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.52);
  ctx.lineTo(wx + ww, wy + wh * 0.52);
  ctx.stroke();

  // Prawdziwy ODLOTek w czapce ODLOT pochylony do kamery z lewej strony!
  // Pełna czapka ODLOT + jedno zdziwione oko + bluza ze sznurkami widoczne za lśniącą Kroplą.
  const charScale = Math.min(rw / 235, rh / 285);
  const charX = rx + rw * lerp(0.36, 0.43, clamp01(opts.peekShift));
  const charY = ry + rh * 0.96;
  drawCharacter(ctx, ODLOTEK_PHOTO_WITH_CAP, {
    x: charX,
    y: charY,
    scale: charScale,
    emotion: 'shock',
    armPose: 'rest',
    hideFeet: true,
    hideShadow: true,
    boilEnabled: false,
    time: 0,
    rotation: 0.05,
  });

  // Lśniąca Kropla w pierwszym planie — zasłania mu prawą część twarzy i zostawia jedno zdziwione oko!
  drawKropla(
    ctx,
    rx + rw * opts.kroplaXFrac,
    ry + rh * opts.kroplaYFrac,
    opts.kroplaRadius,
    time,
    { glamour: true }
  );

  ctx.restore();
}

/**
 * Prawdziwy ODLOTek na zdjęciu ogłoszenia Vinted (S23 i telefon Kupującego w S28).
 * Rysowany przez `drawCharacter` (bez czapki — bo czapka już poszła w S19!) na wyrazistym,
 * czytelnym tle fotograficznym z pełną bluzą, sznurkami, samolocikiem i prawdziwą miną.
 */
function drawRealOdlotekVintedPhoto(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  u: number,
  opts: {
    emotion?: Emotion;
    armPose?: ArmPose;
    radius?: number;
    showMeta?: boolean;
  } = {}
) {
  const rad = opts.radius ?? u * 0.016;
  ctx.save();
  rr(ctx, rx, ry, rw, rh, rad);
  ctx.clip();

  // Wyraziste studyjne tło zdjęcia (żółty ODLOTek z lekkim świetlnym gradientem i krawędzią pokoju)
  const bg = ctx.createRadialGradient(
    rx + rw * 0.5,
    ry + rh * 0.36,
    rw * 0.06,
    rx + rw * 0.5,
    ry + rh * 0.45,
    Math.max(rw, rh) * 0.78
  );
  bg.addColorStop(0, '#fff478');
  bg.addColorStop(1, '#ffd400');
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, rw, rh);

  // Delikatna listwa tła u dołu kadru (efekt prawdziwego zdjęcia zrobionego w mieszkaniu)
  ctx.fillStyle = 'rgba(14, 16, 20, 0.08)';
  ctx.fillRect(rx, ry + rh * 0.82, rw, rh * 0.18);

  // Prawdziwy ODLOTek (pełny portret od pasa w górę — widoczna głowa, mina, bluza, sznurki, samolocik, ręce!)
  const charScale = Math.min(rw / 258, rh / 238);
  drawCharacter(ctx, ODLOTEK_PHOTO_NO_CAP, {
    x: rx + rw * 0.5,
    y: ry + rh * 1.11,
    scale: charScale,
    emotion: opts.emotion ?? 'awkward',
    armPose: opts.armPose ?? 'rest',
    hideFeet: true,
    hideShadow: true,
    boilEnabled: false,
    time: 0,
  });

  // Drobne detale zdjęcia z Vinted (znacznik „1/1” w rogu i małe białe serduszko)
  if (opts.showMeta) {
    const pillW = rw * 0.22;
    const pillH = rh * 0.12;
    rr(ctx, rx + rw * 0.05, ry + rh * 0.06, pillW, pillH, pillH * 0.45);
    ctx.fillStyle = 'rgba(14, 16, 20, 0.65)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(9, Math.round(pillH * 0.58))}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1/1', rx + rw * 0.05 + pillW / 2, ry + rh * 0.06 + pillH * 0.52);

    // Pigułka polubienia w prawym dolnym rogu zdjęcia
    const hr = rh * 0.075;
    ctx.beginPath();
    ctx.arc(rx + rw - hr * 1.6, ry + rh - hr * 1.5, hr, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fill();
    drawHeart(ctx, rx + rw - hr * 1.6, ry + rh - hr * 1.46, hr * 0.52, '#ef233c');
  }

  ctx.restore();

  // Czysty obrys ramki zdjęcia
  rr(ctx, rx, ry, rw, rh, rad);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, u * 0.0042);
  ctx.stroke();
}

/** Okrągły avatar prawdziwego ODLOTka w nagłówku czatu Vinted (S25, S26a, S26b). */
function drawRealOdlotekAvatarCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  drawCharacter(ctx, ODLOTEK_PHOTO_NO_CAP, {
    x: cx,
    y: cy + r * 1.68,
    scale: (r * 2) / 172,
    emotion: 'awkward',
    armPose: 'rest',
    hideArms: true,
    hideFeet: true,
    hideShadow: true,
    boilEnabled: false,
    time: 0,
  });
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.6, r * 0.14);
  ctx.stroke();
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

  // Zbliżenia przy biurku przed wyprzedażą (S02–S07, S09–S10b, S12, S14–S16):
  // ten sam gamingowy fotel biurowy ODLOTka stoi dokładnie za nim!
  if (scene.background === 'room-woda-phone') {
    const chairX =
      scene.id === 'woda-09-bank'
        ? w * 0.21
        : scene.id === 'woda-14-tiktok'
          ? w * 0.285
          : scene.id === 'woda-15-sesja'
            ? w * 0.23
            : w * 0.235;
    drawDeskChair(ctx, chairX, h * 0.96, u * 1.14);
  }

  // Puste mieszkanie — dzwonek przy prawych drzwiach (same drzwi są już stałym elementem pokoju) i walizka!
  if (scene.id === 'woda-27a-final-kariera') {
    const ring = t < 0.42 ? Math.sin(lerp01(t, 0.04, 0.42) * Math.PI) : 0;
    if (ring > 0.01) drawRightFrontDoor(ctx, w, h, u, ring, sceneTime);
    drawSuitcase(ctx, w * 0.20, floorY + h * 0.02, u);
  } else if (scene.id === 'woda-27b-final-wartosc') {
    const ring = t > 0.64 ? Math.sin(lerp01(t, 0.64, 0.98) * Math.PI) : 0;
    if (ring > 0.01) drawRightFrontDoor(ctx, w, h, u, ring, sceneTime);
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

  // Zbliżenia przy biurku przed wyprzedażą (S02–S07, S09–S10b, S12, S14–S16):
  // ODLOTek naprawdę siedzi ZA swoim dębowym biurkiem, a po lewej stronie stoi jego żółta lampka!
  if (scene.background === 'room-woda-phone') {
    const closeDeskY = h * 0.785;
    drawDeskFront(ctx, w * 0.015, closeDeskY, w * 0.97, h * 0.99, u * 1.12);
    drawDeskLamp(ctx, w * 0.048, closeDeskY, u * 0.96);
  }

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
  const phY = deskY - u * 0.024;
  const phW = w * 0.16;
  const phH = u * 0.025;
  drawFlatPhone(ctx, phX, phY, phW, phH, '#38bdf8', u);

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
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: 'rgba(255,255,255,0.85)' }, (sx, sy, scW, scH) => {
    // Tapeta ekranu głównego
    const grad = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    grad.addColorStop(0, '#dbeafe');
    grad.addColorStop(1, '#93c5fd');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, scW, scH);

    // Zegar na ekranie głównym (wygląda jak prawdziwy pulpit smartfona!)
    ctx.fillStyle = '#1e3a8a';
    ctx.font = `900 ${Math.round(scW * 0.16)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('14:20', sx + scW * 0.5, sy + scH * 0.145);

    // Siatka ikonek aplikacji (czyste wektorowe ikony — zero tofu!)
    const icons: Array<{
      label: string;
      color: string;
      gx: number;
      gy: number;
      kind: 'globe' | 'gallery' | 'chat' | 'music' | 'note' | 'gear';
    }> = [
      { label: 'Sieć', color: '#2563eb', gx: 0.22, gy: 0.30, kind: 'globe' },
      { label: 'Galeria', color: '#f59e0b', gx: 0.50, gy: 0.30, kind: 'gallery' },
      { label: 'Czaty', color: '#10b981', gx: 0.78, gy: 0.30, kind: 'chat' },
      { label: 'Muzyka', color: '#ec4899', gx: 0.22, gy: 0.49, kind: 'music' },
      { label: 'Notatki', color: '#eab308', gx: 0.50, gy: 0.49, kind: 'note' },
      { label: 'Opcje', color: '#64748b', gx: 0.78, gy: 0.49, kind: 'gear' },
    ];
    const ic = scW * 0.21;
    for (const icon of icons) {
      const ix = sx + scW * icon.gx - ic / 2;
      const iy = sy + scH * icon.gy - ic / 2;
      rr(ctx, ix, iy, ic, ic, ic * 0.24);
      fillStroke(ctx, icon.color, Math.max(2, u * 0.0042));
      drawVectorIcon(ctx, icon.kind, ix + ic / 2, iy + ic / 2, ic * 0.68, '#ffffff');

      ctx.fillStyle = INK;
      ctx.font = `700 ${Math.round(scW * 0.056)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon.label, ix + ic / 2, iy + ic + scH * 0.028, ic * 1.35);
    }

    // Dolny pasek docka (4 pigułki jak w prawdziwym smartfonie)
    rr(ctx, sx + scW * 0.08, sy + scH * 0.80, scW * 0.84, scH * 0.11, scW * 0.08);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fill();
    const dockColors = ['#22c55e', '#2563eb', '#ec4899', '#f59e0b'];
    dockColors.forEach((dc, i) => {
      const ds = scW * 0.145;
      rr(ctx, sx + scW * (0.14 + i * 0.192), sy + scH * 0.855 - ds / 2, ds, ds, ds * 0.26);
      fillStroke(ctx, dc, Math.max(1.8, u * 0.0036));
    });

    // Pozycja Kropli: jedzie w lewo (0..0.32), w prawo (0.32..0.64), i klika przeglądarkę (0.64..0.82)
    let kx = 0.5;
    let ky = 0.65;
    let tapping = false;
    if (t < 0.32) {
      const p = easeInOut(t / 0.32);
      kx = lerp(0.56, 0.18, p);
      ky = lerp(0.68, 0.64, p);
    } else if (t < 0.64) {
      const p = easeInOut((t - 0.32) / 0.32);
      kx = lerp(0.18, 0.82, p);
      ky = lerp(0.64, 0.58, p);
    } else {
      const p = easeInOut(lerp01(t, 0.64, 0.78));
      kx = lerp(0.82, 0.22, p);
      ky = lerp(0.58, 0.30, p);
      tapping = t >= 0.75 && t <= 0.9;
    }

    // Otwierające się okno przeglądarki (0.78..1.0)
    const open = easeBackOut(lerp01(t, 0.78, 0.96));
    if (open > 0.02) {
      ctx.save();
      const bx = sx + scW * 0.22;
      const by = sy + scH * 0.30;
      ctx.translate(lerp(bx, sx + scW * 0.5, open), lerp(by, sy + scH * 0.52, open));
      ctx.scale(open, open);
      rr(ctx, -scW * 0.45, -scH * 0.41, scW * 0.90, scH * 0.82, u * 0.016);
      fillStroke(ctx, '#ffffff', Math.max(2.4, u * 0.0046));
      // Pasek adresu
      rr(ctx, -scW * 0.39, -scH * 0.34, scW * 0.78, scH * 0.09, u * 0.012);
      fillStroke(ctx, '#f1f5f9', Math.max(1.8, u * 0.0036));
      drawVectorIcon(ctx, 'search', -scW * 0.29, -scH * 0.295, scW * 0.095, '#334155');
      ctx.fillStyle = '#334155';
      ctx.font = `700 ${Math.round(scW * 0.072)}px ${FONT_UI}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('Szukaj w sieci…', -scW * 0.20, -scH * 0.295, scW * 0.56);
      ctx.restore();
    }

    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.095, time, {
      tapping,
      trail: [
        { x: sx + scW * (kx - 0.05), y: sy + scH * (ky + 0.025) },
        { x: sx + scW * (kx - 0.10), y: sy + scH * (ky + 0.04) },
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
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#f8fafc' }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    // Pasek wyszukiwania
    const barY = sy + scH * 0.095;
    const barH = scH * 0.088;
    rr(ctx, sx + scW * 0.06, barY, scW * 0.88, barH, barH * 0.46);
    fillStroke(ctx, '#f1f5f9', Math.max(2.2, u * 0.0045), '#2563eb');

    const typedFull = 'historia...';
    const typedCount = Math.min(typedFull.length, Math.floor(t * (typedFull.length + 2)));
    const typed = typedFull.slice(0, typedCount);
    const caret = Math.sin(time * 12) > 0 ? '|' : '';

    drawVectorIcon(ctx, 'search', sx + scW * 0.145, barY + barH * 0.5, scW * 0.09, '#2563eb');
    ctx.fillStyle = INK;
    ctx.font = `700 ${Math.round(scW * 0.085)}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${typed}${caret}`, sx + scW * 0.23, barY + barH * 0.52, scW * 0.68);

    // Sugestie „grozy” (zacierane / budzące panikę!)
    const suggestions = ['Ostatnio odwiedzane…', 'Historia przeglądania…', 'Otwórz karty prywatne…'];
    suggestions.forEach((sg, idx) => {
      const ry = barY + barH + scH * (0.036 + idx * 0.085);
      if (t > 0.15 + idx * 0.18) {
        rr(ctx, sx + scW * 0.06, ry, scW * 0.88, scH * 0.072, u * 0.01);
        ctx.fillStyle = idx === 1 ? '#fee2e2' : '#f8fafc';
        ctx.fill();
        drawVectorIcon(ctx, 'clock', sx + scW * 0.135, ry + scH * 0.036, scW * 0.072, idx === 1 ? '#b91c1c' : '#64748b');
        ctx.fillStyle = idx === 1 ? '#b91c1c' : '#475569';
        ctx.font = `700 ${Math.round(scW * 0.064)}px ${FONT_UI}`;
        ctx.fillText(sg, sx + scW * 0.21, ry + scH * 0.038, scW * 0.70);
      }
    });

    // Klawiatura ekranowa u dołu — klawisze same podskakują!
    const kbY = sy + scH * 0.60;
    const kbH = scH * 0.36;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(sx, kbY, scW, kbH);

    const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    const activeKeyIdx = Math.floor(time * 9.5) % 26;
    let keyCounter = 0;
    let activePos = { x: sx + scW * 0.5, y: kbY + kbH * 0.4 };

    rows.forEach((row, rIdx) => {
      const kw = (scW * 0.94) / 10;
      const kh = kbH * 0.225;
      const startX = sx + (scW - row.length * kw) / 2;
      const ry = kbY + kbH * (0.06 + rIdx * 0.255);
      for (let c = 0; c < row.length; c++) {
        const kx = startX + c * kw + 1.5;
        const isHit = keyCounter === activeKeyIdx;
        if (isHit) activePos = { x: kx + kw * 0.5, y: ry + kh * 0.5 };
        rr(ctx, kx, isHit ? ry - u * 0.008 : ry, kw - 3, kh - 3, scW * 0.018);
        fillStroke(ctx, isHit ? '#38d3ff' : '#ffffff', Math.max(1.2, u * 0.0024));
        ctx.fillStyle = INK;
        ctx.font = `800 ${Math.round(kw * 0.58)}px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(row[c], kx + (kw - 3) / 2, (isHit ? ry - u * 0.008 : ry) + (kh - 3) / 2);
        keyCounter++;
      }
    });

    // Spacja na dole klawiatury
    rr(ctx, sx + scW * 0.22, kbY + kbH * 0.83, scW * 0.56, kbH * 0.125, scW * 0.02);
    fillStroke(ctx, '#ffffff', Math.max(1.2, u * 0.0024));

    // Kropla skacze po klawiaturze!
    drawKropla(ctx, activePos.x, activePos.y, scW * 0.088, time, { tapping: true });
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

  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#2e1065', darkStatus: true }, (sx, sy, scW, scH) => {
    // Kolorowe tło kasyna
    const bg = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    bg.addColorStop(0, '#3b0764');
    bg.addColorStop(0.5, '#6b21a8');
    bg.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = bg;
    ctx.fillRect(sx, sy, scW, scH);

    // Szyld neonowy z migającymi żarówkami
    rr(ctx, sx + scW * 0.07, sy + scH * 0.10, scW * 0.86, scH * 0.18, u * 0.018);
    fillStroke(ctx, '#facc15', Math.max(2.8, u * 0.0055), '#ff3d8b');
    ctx.fillStyle = '#1e1b4b';
    ctx.font = `900 ${Math.round(scW * 0.135)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KASYNO 777', sx + scW * 0.5, sy + scH * 0.195, scW * 0.78);

    // Żarówki po obwodzie szyldu
    for (let i = 0; i < 7; i++) {
      const lit = (Math.floor(time * 6) + i) % 2 === 0;
      ctx.beginPath();
      ctx.arc(sx + scW * (0.14 + i * 0.12), sy + scH * 0.118, scW * 0.018, 0, TAU);
      ctx.fillStyle = lit ? '#ffffff' : '#f59e0b';
      ctx.fill();
    }

    // 3 pionowe kafelki kolorowych automatów
    const games = [
      { title: 'MEGA 7', bg: '#ef4444', kind: 'seven' as const },
      { title: 'OWOCKI', bg: '#22c55e', kind: 'cherry' as const },
      { title: 'JACKPOT', bg: '#3b82f6', kind: 'star' as const },
    ];
    games.forEach((g, idx) => {
      const gx = sx + scW * (0.065 + idx * 0.298);
      const gy = sy + scH * 0.35;
      const gw = scW * 0.27;
      const gh = scH * 0.27;
      rr(ctx, gx, gy, gw, gh, u * 0.014);
      fillStroke(ctx, g.bg, Math.max(2.2, u * 0.0045));
      if (g.kind === 'seven') {
        ctx.fillStyle = '#ffe600';
        ctx.font = `900 ${Math.round(gw * 0.46)}px ${FONT_UI}`;
        ctx.fillText('777', gx + gw / 2, gy + gh * 0.42, gw * 0.86);
      } else if (g.kind === 'cherry') {
        drawVectorIcon(ctx, 'cherry', gx + gw / 2, gy + gh * 0.42, gw * 0.72);
      } else {
        drawVectorIcon(ctx, 'star', gx + gw / 2, gy + gh * 0.42, gw * 0.72, '#ffe600');
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(gw * 0.22)}px ${FONT_UI}`;
      ctx.fillText(g.title, gx + gw / 2, gy + gh * 0.80, gw * 0.88);
    });

    // Pulsujący przycisk ZAGRAJ
    const pulse = 1 + Math.sin(time * 7) * 0.04;
    ctx.save();
    ctx.translate(sx + scW * 0.5, sy + scH * 0.78);
    ctx.scale(pulse, pulse);
    rr(ctx, -scW * 0.40, -scH * 0.068, scW * 0.80, scH * 0.136, u * 0.018);
    fillStroke(ctx, '#22c55e', Math.max(2.6, u * 0.0055));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.098)}px ${FONT_UI}`;
    ctx.fillText('ZAGRAJ TERAZ!', 0, 2, scW * 0.72);
    ctx.restore();

    const kx = lerp(0.32, 0.56, easeInOut(t));
    const ky = lerp(0.55, 0.77, easeInOut(t));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.095, time, { tapping: t > 0.7 });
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
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#3b0764', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(sx, sy, scW, scH);

    // Nagłówek rejestracji
    ctx.fillStyle = '#581c87';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.115);
    ctx.fillStyle = '#ffe600';
    ctx.font = `900 ${Math.round(scW * 0.082)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('REJESTRACJA GRACZA', sx + scW * 0.5, sy + scH * 0.118, scW * 0.88);

    // Pole 1: Nazwa użytkownika -> KROPELKA
    const nameStr = 'KROPELKA';
    const nChars = Math.min(nameStr.length, Math.floor(lerp01(t, 0.04, 0.34) * (nameStr.length + 1)));
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.round(scW * 0.062)}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText('Nazwa użytkownika:', sx + scW * 0.08, sy + scH * 0.235);
    rr(ctx, sx + scW * 0.08, sy + scH * 0.265, scW * 0.84, scH * 0.095, u * 0.012);
    fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0046), t < 0.38 ? '#00b4ff' : INK);
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(scW * 0.105)}px ${FONT_UI}`;
    ctx.fillText(nameStr.slice(0, nChars), sx + scW * 0.13, sy + scH * 0.315, scW * 0.74);

    // Pole 2: Hasło
    const passCount = Math.min(10, Math.floor(lerp01(t, 0.34, 0.56) * 11));
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.round(scW * 0.062)}px ${FONT_UI}`;
    ctx.fillText('Hasło:', sx + scW * 0.08, sy + scH * 0.425);
    rr(ctx, sx + scW * 0.08, sy + scH * 0.455, scW * 0.84, scH * 0.09, u * 0.012);
    fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0046), t >= 0.34 && t < 0.58 ? '#00b4ff' : INK);
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scW * 0.095)}px ${FONT_UI}`;
    ctx.fillText('•'.repeat(passCount), sx + scW * 0.13, sy + scH * 0.503, scW * 0.74);

    // Checkbox regulaminu
    const checked = t >= 0.6;
    const cb = scW * 0.115;
    rr(ctx, sx + scW * 0.08, sy + scH * 0.60, cb, cb, u * 0.008);
    fillStroke(ctx, checked ? '#22c55e' : '#ffffff', Math.max(2, u * 0.0042));
    if (checked) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(cb * 0.78)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillText('✓', sx + scW * 0.08 + cb / 2, sy + scH * 0.60 + cb * 0.54);
    }
    ctx.fillStyle = '#334155';
    ctx.font = `700 ${Math.round(scW * 0.062)}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText('Akceptuję regulamin', sx + scW * 0.23, sy + scH * 0.60 + cb * 0.52, scW * 0.70);

    // Przycisk ZAREJESTRUJ -> KONTO GOTOWE ✓
    const done = t >= 0.76;
    rr(ctx, sx + scW * 0.08, sy + scH * 0.75, scW * 0.84, scH * 0.125, u * 0.016);
    fillStroke(ctx, done ? '#16a34a' : '#7c3aed', Math.max(2.5, u * 0.005));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.088)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText(done ? 'KONTO GOTOWE ✓' : 'ZAŁÓŻ KONTO', sx + scW * 0.5, sy + scH * 0.814, scW * 0.76);

    // Kropla błyskawicznie przeskakuje po polach!
    let kx = 0.75;
    let ky = 0.31;
    if (t < 0.34) {
      kx = lerp(0.18, 0.78, t / 0.34);
      ky = 0.31;
    } else if (t < 0.58) {
      kx = lerp(0.78, 0.65, (t - 0.34) / 0.24);
      ky = lerp(0.31, 0.50, (t - 0.34) / 0.24);
    } else if (t < 0.74) {
      kx = lerp(0.65, 0.14, (t - 0.58) / 0.16);
      ky = lerp(0.50, 0.63, (t - 0.58) / 0.16);
    } else {
      kx = lerp(0.14, 0.52, Math.min(1, (t - 0.74) / 0.14));
      ky = lerp(0.63, 0.81, Math.min(1, (t - 0.74) / 0.14));
    }
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.088, time, { tapping: true });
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
  rr(ctx, sx + scW * 0.055, sy + scH * 0.095, scW * 0.89, scH * 0.58, u * 0.02);
  fillStroke(ctx, '#4c1d95', Math.max(2.6, u * 0.0055), '#facc15');

  // Nagłówek JACKPOT
  ctx.fillStyle = '#ffe600';
  ctx.font = `900 ${Math.round(scW * 0.095)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ JACKPOT 777 ★', sx + scW * 0.5, sy + scH * 0.16, scW * 0.80);

  // 3 bębny (wektorowe symbole: 7, wisienki, gwiazdka, dzwonek, diament)
  const symbols: Array<'seven' | 'cherry' | 'star' | 'bell' | 'diamond'> = [
    'seven',
    'cherry',
    'star',
    'bell',
    'diamond',
  ];
  const rw = scW * 0.255;
  const rh = scH * 0.39;
  const ry = sy + scH * 0.225;

  reelPositions.forEach((pos, idx) => {
    const rx = sx + scW * (0.095 + idx * 0.278);
    ctx.save();
    rr(ctx, rx, ry, rw, rh, u * 0.012);
    fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0045));
    ctx.clip();

    const stepH = rh * 0.44;
    const baseIdx = Math.floor(pos);
    const frac = pos - baseIdx;

    for (let k = -1; k <= 2; k++) {
      const sym = symbols[((baseIdx + k) % symbols.length + symbols.length) % symbols.length];
      const cy = ry + rh * 0.5 + (k - frac) * stepH;
      if (sym === 'seven') {
        ctx.fillStyle = '#ef233c';
        ctx.font = `900 ${Math.round(rw * 0.92)}px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('7', rx + rw / 2, cy);
      } else {
        drawVectorIcon(ctx, sym, rx + rw / 2, cy, rw * 0.78, sym === 'star' ? '#facc15' : '#ffffff');
      }
    }

    // Linia środka wygranej
    ctx.strokeStyle = 'rgba(239, 35, 60, 0.35)';
    ctx.lineWidth = Math.max(1.8, u * 0.0036);
    ctx.beginPath();
    ctx.moveTo(rx, ry + rh / 2);
    ctx.lineTo(rx + rw, ry + rh / 2);
    ctx.stroke();

    ctx.restore();
  });

  // Czerwony przycisk SPIN
  const btnY = sy + scH * (spinPressed ? 0.755 : 0.74);
  rr(ctx, sx + scW * 0.14, btnY, scW * 0.72, scH * 0.135, u * 0.02);
  fillStroke(ctx, spinPressed ? '#b91c1c' : '#ef233c', Math.max(2.8, u * 0.0055));
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(scW * 0.13)}px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPIN', sx + scW * 0.5, btnY + scH * 0.07);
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

  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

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
    const ky = lerp(0.55, 0.80, easeOut(lerp01(t, 0.02, 0.18)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.095, time, { tapping: pressed });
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
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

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
      for (let i = 0; i < 20; i++) {
        const cx = sx + scW * (0.06 + hash(i * 5.3) * 0.88);
        const cy = sy + scH * ((hash(i * 11.7) * 0.4 + winP * (0.65 + hash(i * 3.1) * 0.55)) % 1.05);
        const rot = time * (3 + hash(i) * 4) + i;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(-scW * 0.036, -scW * 0.018, scW * 0.072, scW * 0.036);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        ctx.strokeRect(-scW * 0.036, -scW * 0.018, scW * 0.072, scW * 0.036);
        ctx.restore();
      }

      // Wielki napis WYGRANA: 20 000 ZŁ
      const pop = easeBackOut(lerp01(t, 0.45, 0.62));
      ctx.save();
      ctx.translate(sx + scW * 0.5, sy + scH * 0.45);
      ctx.scale(pop, pop);
      rr(ctx, -scW * 0.45, -scH * 0.145, scW * 0.9, scH * 0.29, u * 0.02);
      fillStroke(ctx, '#ffe600', Math.max(3, u * 0.0065));
      ctx.fillStyle = '#b91c1c';
      ctx.font = `900 ${Math.round(scW * 0.115)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WYGRANA:', 0, -scH * 0.055, scW * 0.82);
      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(scW * 0.175)}px ${FONT_UI}`;
      ctx.fillText('20 000 ZŁ', 0, scH * 0.05, scW * 0.84);
      ctx.restore();
    }

    // Kropla spokojnie przesuwa się przez ekran z przyklejonym kawałkiem konfetti!
    const kx = lerp(0.18, 0.84, easeInOut(lerp01(t, 0.48, 0.96)));
    drawKropla(ctx, sx + scW * kx, sy + scH * 0.79, scW * 0.10, time, { confettiStuck: winP > 0.05 });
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
  drawDeskFront(ctx, w * 0.12, deskY, w * 0.74, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.18, deskY, u);

  // Powiększony kadr smartfona po prawej, żeby widać było, jak Kropla obojętnie przejeżdża obok
  const { px, py, pw, ph } = phoneRect(w * 0.74, h * 0.07, h * 0.72);
  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#2e1065', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#3b0764';
    ctx.fillRect(sx, sy, scW, scH);
    rr(ctx, sx + scW * 0.08, sy + scH * 0.18, scW * 0.84, scH * 0.26, u * 0.016);
    fillStroke(ctx, '#ffe600', Math.max(2.4, u * 0.0048));
    ctx.fillStyle = '#b91c1c';
    ctx.font = `900 ${Math.round(scW * 0.095)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WYGRANA', sx + scW * 0.5, sy + scH * 0.255, scW * 0.76);
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scW * 0.16)}px ${FONT_UI}`;
    ctx.fillText('20 000 ZŁ', sx + scW * 0.5, sy + scH * 0.355, scW * 0.78);

    // Kropla przejeżdża obojętnie z lewej na prawą
    const kx = lerp(0.14, 0.88, easeInOut(t));
    drawKropla(ctx, sx + scW * kx, sy + scH * 0.68, scW * 0.10, time, {
      confettiStuck: true,
      trail: [{ x: sx + scW * (kx - 0.08), y: sy + scH * 0.69 }],
    });
  });
}

// ---------- SCENA 9 — Sprawy bankowe: notatnik na biurku + ręka ODLOTka z długopisem ----------
interface WodaBankNotesState {
  cx: number;
  cy: number;
  nw: number;
  nh: number;
  rot: number;
  u: number;
  t: number;
  /** Czy dłoń ODLOTka trzyma jeszcze długopis (0..0.78: pisanie + odłożenie). */
  holding: boolean;
  /** Czy końcówka długopisu właśnie kreśli linię po kartce. */
  isWriting: boolean;
  /** Pozycja stalówki długopisu w świecie sceny. */
  nibX: number;
  nibY: number;
  /** Pozycja tylnego końca długopisu (dla odłożonego długopisu lub kierunku trzymania). */
  tailX: number;
  tailY: number;
  /** Punkt uchwytu dłoni ODLOTka w świecie sceny (zanim dłoń wróci na bok). */
  gripX: number;
  gripY: number;
  /** 0..1 postęp powrotu dłoni na bok po odłożeniu długopisu (0.78..0.92). */
  releaseP: number;
  /** Postęp (0..1) każdej z 4 odręcznych linijek notatek. */
  lineProgress: [number, number, number, number];
  /** Pomocnicza transformacja ze współrzędnych kartki do świata sceny. */
  pageToWorld: (px: number, py: number) => { x: number; y: number };
  /** Punkty wybranej linijki notatek w układzie lokalnym kartki. */
  sampleLineLocal: (lineIdx: number, s: number) => { x: number; y: number };
}

const WODA_BANK_LINE_WINDOWS: ReadonlyArray<[number, number]> = [
  [0.02, 0.15],
  [0.17, 0.30],
  [0.32, 0.45],
  [0.47, 0.60],
];

function computeWodaBankNotesState(w: number, h: number, sceneTime: number, dur: number): WodaBankNotesState {
  const u = Math.min(w, h);
  const t = clamp01(sceneTime / Math.max(0.5, dur));
  // Notatnik spiralny leżący na dębowym biurku między ODLOTkiem a telefonem (opiera się czysto na blacie h*0.785!)
  const cx = w * 0.442;
  const cy = h * 0.665;
  const nw = u * 0.215;
  const nh = u * 0.235;
  const rot = -0.075;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);

  const pageToWorld = (px: number, py: number) => ({
    x: cx + px * cosR - py * sinR,
    y: cy + px * sinR + py * cosR,
  });

  const lineLengths = [0.64, 0.68, 0.62, 0.54];
  const sampleLineLocal = (lineIdx: number, sRaw: number) => {
    const s = clamp01(sRaw);
    const x0 = -nw * 0.33;
    const x1 = x0 + nw * lineLengths[lineIdx];
    const baseY = -nh * 0.145 + lineIdx * nh * 0.142;
    const frantic = lineIdx === 3 ? 1.45 : 1.0;
    const wave =
      Math.sin(s * 24 + lineIdx * 2.3) * nh * 0.017 * frantic +
      Math.cos(s * 43 + lineIdx * 1.1) * nh * 0.008 * frantic;
    return { x: lerp(x0, x1, s), y: baseY + wave };
  };

  const lineProgress: [number, number, number, number] = [
    lerp01(t, WODA_BANK_LINE_WINDOWS[0][0], WODA_BANK_LINE_WINDOWS[0][1]),
    lerp01(t, WODA_BANK_LINE_WINDOWS[1][0], WODA_BANK_LINE_WINDOWS[1][1]),
    lerp01(t, WODA_BANK_LINE_WINDOWS[2][0], WODA_BANK_LINE_WINDOWS[2][1]),
    lerp01(t, WODA_BANK_LINE_WINDOWS[3][0], WODA_BANK_LINE_WINDOWS[3][1]),
  ];

  // Docelowa pozycja odłożonego długopisu u dołu kartki notatnika (czysto pod 4. linią i „?!”)
  const restNib = pageToWorld(nw * 0.30, nh * 0.42);
  const restTail = pageToWorld(-nw * 0.28, nh * 0.38);
  const penLen = u * 0.145;

  let nibX = restNib.x;
  let nibY = restNib.y;
  let tailX = restTail.x;
  let tailY = restTail.y;
  let gripX = lerp(restNib.x, restTail.x, 0.34);
  let gripY = lerp(restNib.y, restTail.y, 0.34);
  let isWriting = false;

  const setDownStart = 0.60;
  const setDownEnd = 0.70;
  const releaseEnd = 0.80;
  const holding = t < setDownEnd;
  const releaseP = lerp01(t, setDownEnd, releaseEnd);

  // Naturalny praworęczny kąt pisania (`/`): korpus długopisu odchyla się lekko w górę-prawo,
  // dzięki czemu zapisywane linijki na lewo od stalówki i nagłówek „NOTATKI:” pozostają czytelne!
  const writeDirX = 0.42;
  const writeDirY = -0.908;

  if (t < setDownStart) {
    // Wyznacz aktualną pozycję stalówki w trakcie pisania albo przeskoku do kolejnej linii
    let activeIdx = -1;
    for (let i = 0; i < WODA_BANK_LINE_WINDOWS.length; i++) {
      const [a, b] = WODA_BANK_LINE_WINDOWS[i];
      if (t >= a && t <= b) {
        activeIdx = i;
        break;
      }
    }

    let lift = 0;
    if (activeIdx >= 0) {
      const p = lineProgress[activeIdx];
      const pt = pageToWorld(sampleLineLocal(activeIdx, p).x, sampleLineLocal(activeIdx, p).y);
      nibX = pt.x;
      nibY = pt.y;
      isWriting = true;
    } else if (t < WODA_BANK_LINE_WINDOWS[0][0]) {
      const pt = pageToWorld(sampleLineLocal(0, 0).x, sampleLineLocal(0, 0).y);
      nibX = pt.x;
      nibY = pt.y;
      lift = u * 0.012;
    } else {
      // Przeskok stalówki między końcem linii i początkiem kolejnej (z naturalnym uniesieniem!)
      let fromPt = pageToWorld(sampleLineLocal(3, 1).x, sampleLineLocal(3, 1).y);
      let toPt = fromPt;
      let sweepP = 1;
      for (let i = 0; i < WODA_BANK_LINE_WINDOWS.length - 1; i++) {
        const endA = WODA_BANK_LINE_WINDOWS[i][1];
        const startB = WODA_BANK_LINE_WINDOWS[i + 1][0];
        if (t > endA && t < startB) {
          const endLoc = sampleLineLocal(i, 1);
          const startLoc = sampleLineLocal(i + 1, 0);
          fromPt = pageToWorld(endLoc.x, endLoc.y);
          toPt = pageToWorld(startLoc.x, startLoc.y);
          sweepP = easeInOut(lerp01(t, endA, startB));
          lift = Math.sin(sweepP * Math.PI) * u * 0.022;
          break;
        }
      }
      nibX = lerp(fromPt.x, toPt.x, sweepP);
      nibY = lerp(fromPt.y, toPt.y, sweepP) - lift;
    }

    // Drobne realistyczne drganie kąta długopisu przy pisaniu
    const wobble = isWriting ? Math.sin(sceneTime * 34) * 0.055 : 0;
    const dx = writeDirX * Math.cos(wobble) - writeDirY * Math.sin(wobble);
    const dy = writeDirX * Math.sin(wobble) + writeDirY * Math.cos(wobble);
    tailX = nibX + dx * penLen;
    tailY = nibY + dy * penLen;
    // Dłoń chwyta długopis na gumowym uchwycie tuż nad srebrnym stożkiem,
    // więc sam czubek i stalówka pisząca po papierze są zawsze w 100% widoczne!
    gripX = nibX + dx * (penLen * 0.34) - u * 0.008;
    gripY = nibY + dy * (penLen * 0.34);
  } else if (t < setDownEnd) {
    // ODLOTek rezygnuje i płynnie kładzie długopis na kartce notatnika!
    const p = easeInOut(lerp01(t, setDownStart, setDownEnd));
    const endLoc = sampleLineLocal(3, 1);
    const endPt = pageToWorld(endLoc.x, endLoc.y);
    const startTailX = endPt.x + writeDirX * penLen;
    const startTailY = endPt.y + writeDirY * penLen;
    const arcLift = Math.sin(p * Math.PI) * u * 0.016;

    nibX = lerp(endPt.x, restNib.x, p);
    nibY = lerp(endPt.y, restNib.y, p) - arcLift;
    tailX = lerp(startTailX, restTail.x, p);
    tailY = lerp(startTailY, restTail.y, p) - arcLift;
    gripX = lerp(nibX, tailX, 0.34);
    gripY = lerp(nibY, tailY, 0.34);
  }

  return {
    cx,
    cy,
    nw,
    nh,
    rot,
    u,
    t,
    holding,
    isWriting,
    nibX,
    nibY,
    tailX,
    tailY,
    gripX,
    gripY,
    releaseP,
    lineProgress,
    pageToWorld,
    sampleLineLocal,
  };
}

/**
 * Sterowanie prawdziwą prawą dłonią ODLOTka (`handTargetOverride`) w scenie 9:
 * ręka fizycznie trzyma długopis i kreśli notatki na biurku, a potem odkłada go i wraca na bok.
 */
export function getWodaBankHandOverride(
  sceneId: string,
  charId: string,
  w: number,
  h: number,
  dur: number,
  sceneTime: number,
  visual: { x: number; y: number; scale: number; rotation: number; flipX: boolean }
): { lx: number; ly: number; bringFront?: boolean; elbow?: { lx: number; ly: number } } | null {
  if (sceneId !== 'woda-09-bank' || charId !== WODA_ODLOTEK_CZAPKA) return null;
  const st = computeWodaBankNotesState(w, h, sceneTime, dur);
  if (st.releaseP >= 1) return null;

  // Świat -> współrzędne lokalne ODLOTka (identyczna kamera `applyCamera(1.0)` jak notatnik)
  const dx = st.gripX - visual.x;
  const dy = st.gripY - visual.y;
  const a = -visual.rotation;
  const rx = dx * Math.cos(a) - dy * Math.sin(a);
  const ry = dx * Math.sin(a) + dy * Math.cos(a);
  const sgn = visual.flipX ? -1 : 1;
  const rawLx = (rx / visual.scale) * sgn;
  const rawLy = ry / visual.scale;

  const baseW = 196 * ODLOTEK_PHOTO_WITH_CAP.widthScale;
  const baseH = 248 * ODLOTEK_PHOTO_WITH_CAP.heightScale;
  const hw = baseW / 2;
  const shLx = hw * 0.82;
  const shLy = -baseH * 0.36 + 2;

  // Pozycja spoczynkowa (`rest`) prawej dłoni — płynny powrót po odłożeniu długopisu
  const restLx = hw * 1.12;
  const restLy = -baseH * 0.36 + 34;
  const relEase = easeInOut(st.releaseP);
  const lx = lerp(rawLx, restLx, relEase);
  const ly = lerp(rawLy, restLy, relEase);

  // Naturalnie opuszczony w dół łokieć (przedramię idzie pod linią nagłówka „NOTATKI:”)
  const elbowLx = lerp((shLx + rawLx) * 0.5 + hw * 0.04, hw * 1.08, relEase);
  const elbowLy = lerp(Math.max(shLy, rawLy) + baseH * 0.16, -baseH * 0.36 + 14, relEase);

  return {
    lx,
    ly,
    bringFront: false,
    elbow: { lx: elbowLx, ly: elbowLy },
  };
}

/**
 * Rysuje spiralny notatnik leżący na biurku w scenie 9 (warstwa TUŻ PRZED ODLOTkiem,
 * w tej samej kamerze `applyCamera(1.0)`, więc ręka ODLOTka naturalnie nachodzi na kartkę).
 */
export function drawWodaBankNotebook(
  ctx: CanvasRenderingContext2D,
  sceneId: string,
  w: number,
  h: number,
  sceneTime: number,
  dur: number
) {
  if (sceneId !== 'woda-09-bank') return;
  const st = computeWodaBankNotesState(w, h, sceneTime, dur);
  const { cx, cy, nw, nh, rot, u } = st;
  const sw = Math.max(2.4, u * 0.0052);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // Miękki cień notatnika na drewnianym blacie biurka
  rr(ctx, -nw * 0.48 + u * 0.012, -nh * 0.46 + u * 0.018, nw * 1.02, nh * 0.99, u * 0.014);
  ctx.fillStyle = 'rgba(14, 16, 20, 0.22)';
  ctx.fill();

  // Twarda tekturowa okładka pod spodem (lekko wystająca u dołu i z prawej)
  rr(ctx, -nw * 0.47, -nh * 0.47, nw * 1.01, nh * 1.01, u * 0.013);
  fillStroke(ctx, '#92400e', sw);

  // Główna kremowa kartka notatnika
  rr(ctx, -nw / 2, -nh / 2, nw, nh, u * 0.011);
  fillStroke(ctx, '#fffef2', sw);

  // Jasnoniebieskie linie w zeszycie + pionowy czerwony margines
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.22)';
  ctx.lineWidth = Math.max(1.2, u * 0.0024);
  for (let i = 0; i < 5; i++) {
    const ly = -nh * 0.24 + i * nh * 0.142;
    ctx.beginPath();
    ctx.moveTo(-nw * 0.44, ly);
    ctx.lineTo(nw * 0.44, ly);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.30)';
  ctx.beginPath();
  ctx.moveTo(-nw * 0.37, -nh * 0.43);
  ctx.lineTo(-nw * 0.37, nh * 0.45);
  ctx.stroke();

  // Metalowa spirala na górnej krawędzi (6 kółek + dziurki w papierze)
  const ringCount = 6;
  for (let i = 0; i < ringCount; i++) {
    const rx = lerp(-nw * 0.36, nw * 0.36, i / (ringCount - 1));
    ctx.beginPath();
    ctx.arc(rx, -nh * 0.425, u * 0.0062, 0, TAU);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = Math.max(2, u * 0.0042);
    ctx.beginPath();
    ctx.arc(rx, -nh * 0.495, u * 0.012, Math.PI * 0.22, Math.PI * 1.78);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, u * 0.0022);
    ctx.beginPath();
    ctx.arc(rx, -nh * 0.495, u * 0.012, Math.PI * 0.25, Math.PI * 1.75);
    ctx.stroke();
  }

  // Nagłówek „NOTATKI”
  ctx.fillStyle = '#334155';
  ctx.font = `900 ${Math.round(nw * 0.13)}px ${FONT_HAND}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('NOTATKI:', -nw * 0.33, -nh * 0.30, nw * 0.72);

  // 4 odręczne linijki tuszu pojawiające się na żywo dokładnie pod stalówką długopisu!
  for (let i = 0; i < 4; i++) {
    const p = st.lineProgress[i];
    if (p <= 0.005) continue;
    // Mała kropka punktu na początku linii
    const startPt = st.sampleLineLocal(i, 0);
    ctx.beginPath();
    ctx.arc(startPt.x - nw * 0.04, startPt.y, Math.max(1.8, u * 0.0038), 0, TAU);
    ctx.fillStyle = '#1d4ed8';
    ctx.fill();

    // Płynny, falujący ślad ręcznego pisma długopisem
    const steps = Math.max(4, Math.round(p * 26));
    ctx.beginPath();
    for (let k = 0; k <= steps; k++) {
      const pt = st.sampleLineLocal(i, (p * k) / steps);
      if (k === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = Math.max(2.1, u * 0.0044);
    ctx.stroke();
  }

  // Na końcu 4. linii (gdy ODLOTek już nie nadąża za przelewem 20 000 zł) pojawia się „?!”
  if (st.lineProgress[3] > 0.82) {
    ctx.fillStyle = '#dc2626';
    ctx.font = `900 ${Math.round(nw * 0.155)}px ${FONT_HAND}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('?!', nw * 0.25, nh * 0.28);
  }

  ctx.restore();
}

/** Rysuje szczegółowy kreskówkowy długopis (korpus, gumowy uchwyt, klips, przycisk, stożek, stalówka). */
function drawCartoonPenShape(
  ctx: CanvasRenderingContext2D,
  nibX: number,
  nibY: number,
  tailX: number,
  tailY: number,
  u: number
) {
  const dx = tailX - nibX;
  const dy = tailY - nibY;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ang = Math.atan2(dy, dx);
  const bw = Math.max(6.5, u * 0.0175); // grubość korpusu długopisu
  const sw = Math.max(2, u * 0.0042);

  ctx.save();
  ctx.translate(nibX, nibY);
  ctx.rotate(ang);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Stalówka + niebieski tusz na samym czubku (0, 0)
  ctx.beginPath();
  ctx.arc(0, 0, bw * 0.22, 0, TAU);
  ctx.fillStyle = '#1d4ed8';
  ctx.fill();

  // 2. Srebrny stożek końcówki
  const coneLen = len * 0.20;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(coneLen, -bw * 0.48);
  ctx.lineTo(coneLen, bw * 0.48);
  ctx.closePath();
  fillStroke(ctx, '#e2e8f0', sw);

  // 3. Niebieski korpus długopisu
  const barrelLen = len * 0.72;
  rr(ctx, coneLen - 1, -bw * 0.5, barrelLen, bw, bw * 0.26);
  fillStroke(ctx, '#2563eb', sw);

  // 4. Ciemnoniebieski gumowy uchwyt w strefie trzymania palcami
  rr(ctx, coneLen + barrelLen * 0.05, -bw * 0.52, barrelLen * 0.34, bw * 1.04, bw * 0.2);
  fillStroke(ctx, '#1e3a8a', sw * 0.85);

  // 5. Jasny połysk wzdłuż górnej części korpusu
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = Math.max(1.4, bw * 0.17);
  ctx.beginPath();
  ctx.moveTo(coneLen + barrelLen * 0.46, -bw * 0.22);
  ctx.lineTo(coneLen + barrelLen * 0.90, -bw * 0.22);
  ctx.stroke();

  // 6. Biały przycisk (klikacz) z tyłu długopisu
  const clickX = coneLen + barrelLen - 2;
  rr(ctx, clickX, -bw * 0.34, len * 0.11, bw * 0.68, bw * 0.25);
  fillStroke(ctx, '#f8fafc', sw * 0.9);

  // 7. Srebrny klips z boku korpusu
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = Math.max(2.2, bw * 0.25);
  ctx.beginPath();
  ctx.moveTo(coneLen + barrelLen * 0.92, -bw * 0.68);
  ctx.lineTo(coneLen + barrelLen * 0.52, -bw * 0.68);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, sw * 0.55);
  ctx.stroke();

  ctx.restore();
}

/**
 * Rysuje długopis fizycznie trzymany w dłoni ODLOTka (z przednim uchwytem dłoni na korpusie!)
 * albo odłożony na notatniku po rezygnacji (`t >= 0.78`). Wołane tuż po `drawCharacter` w `drawScene.ts`.
 */
export function drawWodaBankPen(
  ctx: CanvasRenderingContext2D,
  sceneId: string,
  w: number,
  h: number,
  sceneTime: number,
  dur: number,
  hand: {
    x: number;
    y: number;
    handR: number;
    bodyColor: string;
    strokeColor: string;
    strokeW: number;
  }
) {
  if (sceneId !== 'woda-09-bank') return;
  const st = computeWodaBankNotesState(w, h, sceneTime, dur);
  const { u } = st;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (st.holding) {
    // Punkt, w którym długopis przechodzi przez środek dłoni ODLOTka (strefa gumowego uchwytu nad stożkiem)
    const penLen = u * 0.145;
    const dxState = st.tailX - st.nibX;
    const dyState = st.tailY - st.nibY;
    const dState = Math.hypot(dxState, dyState) || 1;
    const ux = dxState / dState;
    const uy = dyState / dState;

    const gripFrac = 0.34;
    let nibX = st.nibX;
    let nibY = st.nibY;
    if (!st.isWriting) {
      // Podczas przeskoku i odkładania trzymamy długopis dokładnie w punkcie dłoni
      nibX = hand.x - ux * (penLen * gripFrac) + u * 0.006;
      nibY = hand.y - uy * (penLen * gripFrac);
    }
    const tailX = nibX + ux * penLen;
    const tailY = nibY + uy * penLen;

    // Drobne kreski ruchu przy stalówce podczas szybkiego skrobania
    if (st.isWriting) {
      const flick = Math.sin(sceneTime * 38);
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.55)';
      ctx.lineWidth = Math.max(1.6, u * 0.0032);
      ctx.beginPath();
      ctx.moveTo(nibX + u * 0.011, nibY - u * 0.008 + flick * u * 0.004);
      ctx.lineTo(nibX + u * 0.022, nibY - u * 0.015 + flick * u * 0.004);
      ctx.moveTo(nibX + u * 0.013, nibY + u * 0.004 - flick * u * 0.003);
      ctx.lineTo(nibX + u * 0.024, nibY + u * 0.008 - flick * u * 0.003);
      ctx.stroke();
    }

    // Korpus długopisu przechodzący przez dłoń
    drawCartoonPenShape(ctx, nibX, nibY, tailX, tailY, u);

    // Przedni uchwyt rękawa/dłoni ODLOTka w jego dokładnym stylu (`#1b1f29` + obrys + biała kropka)
    // zaciskający się NA korpusie długopisu — zero efektu „doklejonej białej kulki”!
    const pinchX = lerp(nibX, tailX, gripFrac);
    const pinchY = lerp(nibY, tailY, gripFrac);
    const gripR = Math.max(7, hand.handR * 0.85);
    const gripAng = Math.atan2(uy, ux);
    ctx.save();
    ctx.translate(lerp(hand.x, pinchX, 0.55), lerp(hand.y, pinchY, 0.55));
    ctx.rotate(gripAng);
    ctx.beginPath();
    ctx.ellipse(0, 0, gripR * 0.86, gripR * 0.66, 0, 0, TAU);
    ctx.fillStyle = ODLOTEK_PHOTO_WITH_CAP.outfitColor;
    ctx.fill();
    ctx.strokeStyle = hand.strokeColor;
    ctx.lineWidth = Math.max(2.4, hand.strokeW * 0.45);
    ctx.stroke();
    // Charakterystyczna biała kropka dłoni ODLOTka
    ctx.beginPath();
    ctx.arc(0, 0, gripR * 0.28, 0, TAU);
    ctx.fillStyle = hand.bodyColor;
    ctx.fill();
    ctx.restore();
  } else {
    // Długopis spokojnie leży na notatniku (z miękkim cieniem na papierze)
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(6, u * 0.016);
    ctx.beginPath();
    ctx.moveTo(st.nibX + u * 0.004, st.nibY + u * 0.007);
    ctx.lineTo(st.tailX + u * 0.004, st.tailY + u * 0.007);
    ctx.stroke();
    ctx.restore();

    drawCartoonPenShape(ctx, st.nibX, st.nibY, st.tailX, st.tailY, u);
  }

  ctx.restore();
}

// ---------- SCENA 9 — Ekran banku w telefonie ----------
function drawFrontS09Bank(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Mała nerwowa kropelka potu przy skroni ODLOTka w kulminacji przelewu (zanim się podda)
  if (t >= 0.35 && t <= 0.72) {
    const sp = lerp01(t, 0.35, 0.72);
    const sx = w * 0.125;
    const sy = h * (0.51 + sp * 0.045);
    const sr = u * 0.014;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sx, sy - sr * 1.4);
    ctx.quadraticCurveTo(sx + sr, sy + sr * 0.2, sx, sy + sr);
    ctx.quadraticCurveTo(sx - sr, sy + sr * 0.2, sx, sy - sr * 1.4);
    ctx.closePath();
    fillStroke(ctx, '#38bdf8', Math.max(1.8, u * 0.0038));
    ctx.restore();
  }

  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#065f46', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ecfdf5';
    ctx.fillRect(sx, sy, scW, scH);

    // Pasek banku
    ctx.fillStyle = '#047857';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.115);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.095)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BANK KROPLA', sx + scW * 0.5, sy + scH * 0.118, scW * 0.86);

    // 3 błyskawiczne ekrany bankowe!
    if (t < 0.34) {
      // Ekran 1: Otwieranie konta
      rr(ctx, sx + scW * 0.07, sy + scH * 0.24, scW * 0.86, scH * 0.44, u * 0.016);
      fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0046));
      ctx.fillStyle = '#065f46';
      ctx.font = `900 ${Math.round(scW * 0.098)}px ${FONT_UI}`;
      ctx.fillText('NOWE KONTO', sx + scW * 0.5, sy + scH * 0.33, scW * 0.78);
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${Math.round(scW * 0.064)}px ${FONT_UI}`;
      ctx.fillText('Właściciel:', sx + scW * 0.5, sy + scH * 0.425, scW * 0.78);
      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(scW * 0.095)}px ${FONT_UI}`;
      ctx.fillText('KROPELKA', sx + scW * 0.5, sy + scH * 0.485, scW * 0.78);
      rr(ctx, sx + scW * 0.16, sy + scH * 0.555, scW * 0.68, scH * 0.088, u * 0.014);
      fillStroke(ctx, '#10b981', Math.max(2, u * 0.004));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(scW * 0.078)}px ${FONT_UI}`;
      ctx.fillText('OTWARTE ✓', sx + scW * 0.5, sy + scH * 0.60);
    } else if (t < 0.68) {
      // Ekran 2: Przelew przychodzący
      const barP = lerp01(t, 0.36, 0.64);
      rr(ctx, sx + scW * 0.07, sy + scH * 0.24, scW * 0.86, scH * 0.44, u * 0.016);
      fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0046));
      ctx.fillStyle = '#047857';
      ctx.font = `800 ${Math.round(scW * 0.076)}px ${FONT_UI}`;
      ctx.fillText('PRZELEW WYGRANEJ', sx + scW * 0.5, sy + scH * 0.33, scW * 0.78);
      ctx.fillStyle = '#16a34a';
      ctx.font = `900 ${Math.round(scW * 0.145)}px ${FONT_UI}`;
      ctx.fillText('+20 000 ZŁ', sx + scW * 0.5, sy + scH * 0.455, scW * 0.80);
      // Pasek postępu
      rr(ctx, sx + scW * 0.13, sy + scH * 0.565, scW * 0.74, scH * 0.06, scH * 0.03);
      fillStroke(ctx, '#d1fae5', Math.max(1.8, u * 0.0038));
      rr(ctx, sx + scW * 0.13, sy + scH * 0.565, scW * 0.74 * barP, scH * 0.06, scH * 0.03);
      ctx.fillStyle = '#10b981';
      ctx.fill();
    } else {
      // Ekran 3: Zaksięgowane saldo
      rr(ctx, sx + scW * 0.07, sy + scH * 0.24, scW * 0.86, scH * 0.46, u * 0.016);
      fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0046));
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${Math.round(scW * 0.068)}px ${FONT_UI}`;
      ctx.fillText('DOSTĘPNE ŚRODKI', sx + scW * 0.5, sy + scH * 0.34, scW * 0.78);
      ctx.fillStyle = '#065f46';
      ctx.font = `900 ${Math.round(scW * 0.135)}px ${FONT_UI}`;
      ctx.fillText('20 000,00 ZŁ', sx + scW * 0.5, sy + scH * 0.465, scW * 0.80);
      ctx.fillStyle = '#10b981';
      ctx.font = `800 ${Math.round(scW * 0.075)}px ${FONT_UI}`;
      ctx.fillText('ZAKSIĘGOWANO ✓', sx + scW * 0.5, sy + scH * 0.60, scW * 0.78);
    }

    const kx = 0.25 + ((t * 2.2) % 0.58);
    const ky = 0.62 + Math.sin(time * 9) * 0.12;
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.092, time, { tapping: true });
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

  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#065f46', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ecfdf5';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#047857';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.115);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.09)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SALDO KONTA', sx + scW * 0.5, sy + scH * 0.118);

    rr(ctx, sx + scW * 0.07, sy + scH * 0.23, scW * 0.86, scH * 0.24, u * 0.016);
    fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0046));
    ctx.fillStyle = '#475569';
    ctx.font = `700 ${Math.round(scW * 0.062)}px ${FONT_UI}`;
    ctx.fillText('KROPELKA', sx + scW * 0.5, sy + scH * 0.295);
    ctx.fillStyle = '#065f46';
    ctx.font = `900 ${Math.round(scW * 0.135)}px ${FONT_UI}`;
    ctx.fillText('20 000,00 ZŁ', sx + scW * 0.5, sy + scH * 0.385, scW * 0.80);

    // W S10a Kropla stoi i patrzy; w S10b zatrzymuje się na moment, po czym odjeżdża na drugi koniec ekranu!
    let kx = 0.44;
    let ky = 0.66;
    if (walkAway) {
      const slide = easeInOut(lerp01(t, 0.30, 0.76));
      kx = lerp(0.44, 0.84, slide);
      ky = lerp(0.66, 0.85, slide);
    }
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.10, time, {
      trail: walkAway && t > 0.32 ? [{ x: sx + scW * (kx - 0.08), y: sy + scH * (ky - 0.03) }] : undefined,
    });
  });
}

// ---------- SCENA 11 — Fortnite (Kropla zamyka bank, obraca telefon w poziom i odpala Fortnite!) ----------
function drawFrontS11Fortnite(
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

  // Ten sam smartfon: zaczyna pionowo w aplikacji bankowej, a przy uruchomieniu Fortnite
  // płynnie obraca się o 90° w poziom (landscape), dokładnie jak przy graniu na telefonie!
  const cx = w * 0.735;
  const cy = h * 0.415;
  const phoneLong = h * 0.69;
  const rotP = easeInOut(lerp01(t, 0.20, 0.44));

  if (rotP < 0.5) {
    // Faza 1: końcówka aplikacji bankowej w pionie -> początek obrotu w lewo (-90° CCW)
    const { px, py, pw, ph } = phoneRect(cx, cy - phoneLong / 2, phoneLong);
    const bankFade = easeOut(lerp01(t, 0.18, 0.32));
    drawPhoneFrame(
      ctx,
      px,
      py,
      pw,
      ph,
      u,
      { statusBg: '#065f46', darkStatus: true, tilt: -rotP * Math.PI * 0.5 },
      (sx, sy, scW, scH) => {
        // Niebieskie tło ładowania Fortnite pod kartą banku
        const fnBg = ctx.createLinearGradient(sx, sy, sx, sy + scH);
        fnBg.addColorStop(0, '#1d4ed8');
        fnBg.addColorStop(1, '#38bdf8');
        ctx.fillStyle = fnBg;
        ctx.fillRect(sx, sy, scW, scH);

        ctx.fillStyle = '#ffe600';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2.6, u * 0.005);
        ctx.font = `900 ${Math.round(scW * 0.17)}px ${FONT_UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText('FORTNITE', sx + scW * 0.5, sy + scH * 0.5, scW * 0.86);
        ctx.fillText('FORTNITE', sx + scW * 0.5, sy + scH * 0.5, scW * 0.86);

        // Odsuwająca się w górę karta banku (20 000 ZŁ)
        ctx.save();
        ctx.translate(0, -bankFade * scH * 0.92);
        ctx.fillStyle = '#ecfdf5';
        ctx.fillRect(sx, sy + scH * 0.058, scW, scH);
        ctx.fillStyle = '#065f46';
        ctx.font = `800 ${Math.round(scW * 0.08)}px ${FONT_UI}`;
        ctx.fillText('TWOJE KONTO', sx + scW * 0.5, sy + scH * 0.34, scW * 0.82);
        ctx.font = `900 ${Math.round(scW * 0.145)}px ${FONT_UI}`;
        ctx.fillText('20 000 ZŁ', sx + scW * 0.5, sy + scH * 0.46, scW * 0.84);
        ctx.restore();

        drawKropla(ctx, sx + scW * 0.52, sy + scH * 0.66, scW * 0.105, time, { tapping: t > 0.14 });
      }
    );
  } else {
    // Faza 2: smartfon już w poziomie (landscape) — pełne lobby Fortnite Mobile!
    const { px, py, pw, ph } = landscapePhoneRect(cx, cy, phoneLong);
    const settleTilt = (1 - rotP) * Math.PI * 0.5;
    drawLandscapePhoneFrame(ctx, px, py, pw, ph, u, { tilt: settleTilt }, (sx, sy, scW, scH) => {
      // Szeroki horyzont wyspy Battle Royale (Treasure Hunters)
      const sky = ctx.createLinearGradient(sx, sy, sx, sy + scH);
      sky.addColorStop(0, '#1d4ed8');
      sky.addColorStop(0.55, '#38bdf8');
      sky.addColorStop(0.76, '#7dd3fc');
      sky.addColorStop(1, '#0284c7');
      ctx.fillStyle = sky;
      ctx.fillRect(sx, sy, scW, scH);

      // Morze i zielone pirackie wzgórza wyspy na dole
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(sx, sy + scH * 0.68, scW, scH * 0.34);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.ellipse(sx + scW * 0.24, sy + scH * 0.92, scW * 0.36, scH * 0.34, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(sx + scW * 0.62, sy + scH * 0.98, scW * 0.54, scH * 0.38, 0, Math.PI, 0);
      ctx.fill();

      // Piaszczysty podest lobby dla postaci
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(sx + scW * 0.35, sy + scH * 0.84, scW * 0.16, scH * 0.08, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.5, u * 0.003);
      ctx.stroke();

      // Mini Battle Bus lecący nad wyspą (z czystym odstępem od logo FORTNITE)
      const busX = sx + scW * (0.145 + Math.sin(time * 0.8) * 0.022);
      drawMiniBattleBus(ctx, busX, sy + scH * 0.27, scH * 0.092);

      // Postać gracza gotowa w lobby (po lewej-środku)
      const pxChar = sx + scW * 0.34;
      const pyChar = sy + scH * 0.81;
      rr(ctx, pxChar - scH * 0.085, pyChar - scH * 0.24, scH * 0.17, scH * 0.24, scH * 0.06);
      fillStroke(ctx, '#3b82f6', Math.max(1.6, u * 0.0032));
      ctx.beginPath();
      ctx.arc(pxChar, pyChar - scH * 0.30, scH * 0.085, 0, TAU);
      fillStroke(ctx, '#f8fafc', Math.max(1.6, u * 0.0032));

      // Logo FORTNITE + pigułka sezonu TREASURE HUNTERS
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe600';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(3, u * 0.0056);
      ctx.font = `900 ${Math.round(scH * 0.22)}px ${FONT_UI}`;
      ctx.strokeText('FORTNITE', sx + scW * 0.59, sy + scH * 0.27, scW * 0.64);
      ctx.fillText('FORTNITE', sx + scW * 0.59, sy + scH * 0.27, scW * 0.64);

      rr(ctx, sx + scW * 0.41, sy + scH * 0.405, scW * 0.36, scH * 0.125, scH * 0.05);
      fillStroke(ctx, '#78350f', Math.max(1.6, u * 0.0032), '#facc15');
      ctx.fillStyle = '#fef08a';
      ctx.font = `800 ${Math.round(scH * 0.072)}px ${FONT_UI}`;
      ctx.fillText('TREASURE HUNTERS', sx + scW * 0.59, sy + scH * 0.468, scW * 0.33);

      // Prawa strona: tryb SOLO + żółty przycisk GRAJ! (jak w prawdziwym lobby Fortnite!)
      rr(ctx, sx + scW * 0.65, sy + scH * 0.565, scW * 0.28, scH * 0.11, scH * 0.035);
      fillStroke(ctx, '#1e3a8a', Math.max(1.6, u * 0.0032), '#60a5fa');
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(scH * 0.068)}px ${FONT_UI}`;
      ctx.fillText('BATTLE ROYALE • SOLO', sx + scW * 0.79, sy + scH * 0.62, scW * 0.25);

      const press = t > 0.72 ? 0.94 : 1;
      ctx.save();
      ctx.translate(sx + scW * 0.79, sy + scH * 0.79);
      ctx.scale(press, press);
      rr(ctx, -scW * 0.145, -scH * 0.105, scW * 0.29, scH * 0.21, scH * 0.045);
      fillStroke(ctx, '#ffe600', Math.max(2.4, u * 0.0048));
      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(scH * 0.125)}px ${FONT_UI}`;
      ctx.fillText('GRAJ!', -scW * 0.02, scH * 0.005);
      ctx.restore();

      // Fala kliknięcia, kiedy Kropla wciska GRAJ!
      if (t > 0.72) {
        const ringP = lerp01(t, 0.72, 0.94);
        ctx.save();
        ctx.globalAlpha = (1 - ringP) * 0.85;
        ctx.beginPath();
        ctx.arc(sx + scW * 0.87, sy + scH * 0.82, scH * (0.07 + ringP * 0.17), 0, TAU);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, u * 0.004);
        ctx.stroke();
        ctx.restore();
      }

      // Kropla podjeżdża po szerokim ekranie i klika róg przycisku „GRAJ!” (nie zasłaniając napisu)
      const moveP = easeInOut(lerp01(t, 0.48, 0.74));
      const kx = lerp(0.24, 0.875, moveP);
      const ky = lerp(0.58, 0.82, moveP);
      drawKropla(ctx, sx + scW * kx, sy + scH * ky, scH * 0.098, time, { tapping: t > 0.72 });
    });
  }
}

// ---------- SCENA 12 — Legendarna skrzynka + prawdziwy Pirate Shop Access Token (telefon w POZIOMIE!) ----------
function drawFrontS12Skrzynka(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Szeroki poziomy smartfon na prawej stronie kadru — mieści się w 100% nawet przy punch-zoomie!
  const { px, py, pw, ph } = landscapePhoneRect(w * 0.698, h * 0.47, w * 0.455);

  drawLandscapePhoneFrame(ctx, px, py, pw, ph, u, {}, (sx, sy, scW, scH) => {
    // 1. Rozgrywka Fortnite Mobile w poziomie (0.00..0.46)
    const sky = ctx.createLinearGradient(sx, sy, sx, sy + scH);
    sky.addColorStop(0, '#0ea5e9');
    sky.addColorStop(0.58, '#bae6fd');
    sky.addColorStop(1, '#22c55e');
    ctx.fillStyle = sky;
    ctx.fillRect(sx, sy, scW, scH);

    // Turkusowe morze i daleka zatoka piratów na horyzoncie
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(sx, sy + scH * 0.50, scW, scH * 0.14);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(sx + scW * 0.22, sy + scH * 0.62, scW * 0.28, scH * 0.18, 0, Math.PI, 0);
    ctx.ellipse(sx + scW * 0.80, sy + scH * 0.62, scW * 0.30, scH * 0.16, 0, Math.PI, 0);
    ctx.fill();

    // Zielony trawnik Crossbones Isle na pierwszym planie
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(sx, sy + scH * 0.60, scW, scH * 0.42);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, u * 0.0042);
    ctx.beginPath();
    ctx.moveTo(sx, sy + scH * 0.60);
    ctx.lineTo(sx + scW, sy + scH * 0.60);
    ctx.stroke();

    // Lądująca postać gracza na lotni (0..0.24)
    const land = easeOut(lerp01(t, 0.0, 0.24));
    const charX = sx + scW * lerp(0.24, 0.36, land);
    const charY = sy + scH * lerp(0.22, 0.78, land);
    if (land < 0.92) {
      // Lotnia Battle Royale
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(2, u * 0.004);
      ctx.beginPath();
      ctx.moveTo(charX - scH * 0.16, charY - scH * 0.26);
      ctx.lineTo(charX + scH * 0.16, charY - scH * 0.26);
      ctx.moveTo(charX - scH * 0.10, charY - scH * 0.26);
      ctx.lineTo(charX, charY - scH * 0.13);
      ctx.moveTo(charX + scH * 0.10, charY - scH * 0.26);
      ctx.lineTo(charX, charY - scH * 0.13);
      ctx.stroke();
      rr(ctx, charX - scH * 0.17, charY - scH * 0.30, scH * 0.34, scH * 0.055, scH * 0.02);
      fillStroke(ctx, '#facc15', Math.max(1.5, u * 0.003));
    }
    // Mini gracz w grze
    rr(ctx, charX - scH * 0.065, charY - scH * 0.17, scH * 0.13, scH * 0.17, scH * 0.05);
    fillStroke(ctx, '#3b82f6', Math.max(1.6, u * 0.0034));
    ctx.beginPath();
    ctx.arc(charX, charY - scH * 0.215, scH * 0.058, 0, TAU);
    fillStroke(ctx, '#f8fafc', Math.max(1.5, u * 0.003));

    // Złota piracka skrzynka po prawej — otwiera się na 0.30..0.44!
    const chestOpen = easeOut(lerp01(t, 0.30, 0.44));
    const chestX = sx + scW * 0.65;
    const chestY = sy + scH * 0.78;
    // Złota łuna wokół skrzynki tuż przed otwarciem
    const chestGlow = ctx.createRadialGradient(chestX, chestY - scH * 0.09, scH * 0.02, chestX, chestY - scH * 0.09, scH * 0.30);
    chestGlow.addColorStop(0, `rgba(254, 240, 138, ${0.45 + chestOpen * 0.45})`);
    chestGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = chestGlow;
    ctx.beginPath();
    ctx.arc(chestX, chestY - scH * 0.09, scH * 0.30, 0, TAU);
    ctx.fill();

    drawChest(ctx, chestX, chestY, scH * 0.34, scH * 0.25, chestOpen, true, u);

    // Mobilny HUD Fortnite w poziomie (minimapa w prawym górnym rogu + paski tarczy/HP w lewym dolnym)
    // Minimapa
    const mapS = scH * 0.24;
    const mapX = sx + scW - mapS - scH * 0.045;
    const mapY = sy + scH * 0.045;
    rr(ctx, mapX, mapY, mapS, mapS, scH * 0.028);
    fillStroke(ctx, '#0369a1', Math.max(1.5, u * 0.003), '#e2e8f0');
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(mapX + mapS * 0.52, mapY + mapS * 0.54, mapS * 0.34, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(mapX + mapS * 0.52, mapY + mapS * 0.54, mapS * 0.25, 0, TAU);
    ctx.stroke();

    // Licznik graczy (lewy górny róg obok Dynamic Island)
    rr(ctx, sx + scH * 0.12, sy + scH * 0.045, scW * 0.11, scH * 0.10, scH * 0.03);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(scH * 0.062)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('99', sx + scH * 0.12 + scW * 0.055, sy + scH * 0.095);

    // Paski Tarczy i HP (lewy dół)
    const hudX = sx + scH * 0.12;
    const hudW = scW * 0.24;
    rr(ctx, hudX, sy + scH * 0.77, hudW, scH * 0.068, 4);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    ctx.fill();
    rr(ctx, hudX + 2, sy + scH * 0.77 + 2, hudW - 4, scH * 0.068 - 4, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    rr(ctx, hudX, sy + scH * 0.855, hudW, scH * 0.072, 4);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    ctx.fill();
    rr(ctx, hudX + 2, sy + scH * 0.855 + 2, hudW - 4, scH * 0.072 - 4, 3);
    ctx.fillStyle = '#4ade80';
    ctx.fill();

    // Przezroczysty przycisk dotykowy otwierania skrzynki (prawy dół)
    ctx.beginPath();
    ctx.arc(sx + scW * 0.88, sy + scH * 0.78, scH * 0.105, 0, TAU);
    ctx.fillStyle = t >= 0.30 && t <= 0.44 ? 'rgba(250, 204, 21, 0.72)' : 'rgba(15, 23, 42, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = Math.max(1.4, u * 0.0028);
    ctx.stroke();

    // Kropla podjeżdża po ekranie i otwiera skrzynkę!
    const kx = lerp(0.24, 0.65, easeInOut(lerp01(t, 0.14, 0.33)));
    const ky = lerp(0.70, 0.66, easeInOut(lerp01(t, 0.14, 0.33)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scH * 0.105, time, { tapping: t >= 0.30 && t <= 0.44 });

    // 2. AUTENTYCZNY EKRAN NAGRODY „PIRATE SHOP ACCESS” + PRAWDZIWY TOKEN (0.42..1.00)!
    const reveal = easeOut(lerp01(t, 0.42, 0.50));
    const tokenPop = easeBackOut(lerp01(t, 0.42, 0.62));
    if (reveal > 0.01) {
      const tokenCx = sx + scW * 0.305;
      const tokenCy = sy + scH * 0.50;

      ctx.save();
      ctx.globalAlpha = reveal;
      drawTreasureMapSunburst(ctx, sx, sy, scW, scH, tokenCx, tokenCy, time, reveal);
      ctx.restore();

      // Duży, szczegółowy medalion Pirate Shop Access Token po lewej stronie ekranu!
      if (tokenPop > 0.02) {
        const bob = Math.sin(time * 2.6) * scH * 0.018;
        ctx.save();
        ctx.translate(tokenCx, tokenCy + bob);
        ctx.scale(tokenPop, tokenPop);
        drawFortnitePirateToken(ctx, 0, 0, scH * 0.35, time);
        ctx.restore();

        // Prawa kolumna ekranu: czytelna, pozioma karta odblokowania w stylu Fortnite!
        const textPop = easeOut(lerp01(t, 0.43, 0.51));
        ctx.save();
        ctx.globalAlpha = textPop;
        const colX = sx + scW * 0.715;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Górna złoto-brązowa wstęga „PIRATE SHOP ACCESS”
        rr(ctx, colX - scW * 0.22, sy + scH * 0.145, scW * 0.44, scH * 0.13, scH * 0.045);
        fillStroke(ctx, '#451a03', Math.max(1.8, u * 0.0036), '#facc15');
        ctx.fillStyle = '#fef08a';
        ctx.font = `900 ${Math.round(scH * 0.070)}px ${FONT_UI}`;
        ctx.fillText('PIRATE SHOP ACCESS', colX, sy + scH * 0.212, scW * 0.40);

        // Wielki, komiksowy nagłówek „LEGENDARNY TOKEN!”
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b1d06';
        ctx.lineWidth = Math.max(3.6, u * 0.0072);
        ctx.lineJoin = 'round';
        ctx.font = `900 ${Math.round(scH * 0.142)}px ${FONT_UI}`;
        ctx.strokeText('LEGENDARNY', colX, sy + scH * 0.415, scW * 0.46);
        ctx.fillText('LEGENDARNY', colX, sy + scH * 0.415, scW * 0.46);
        ctx.fillStyle = '#fef08a';
        ctx.font = `900 ${Math.round(scH * 0.162)}px ${FONT_UI}`;
        ctx.strokeText('TOKEN!', colX, sy + scH * 0.57, scW * 0.44);
        ctx.fillText('TOKEN!', colX, sy + scH * 0.57, scW * 0.44);

        // Prawdziwa oficjalna szansa z Fortnite: 1 / 137 500 (z czystym odstępem od Kropli po prawej!)
        const pillX = sx + scW * 0.675;
        rr(ctx, pillX - scW * 0.18, sy + scH * 0.715, scW * 0.36, scH * 0.14, scH * 0.05);
        fillStroke(ctx, '#78350f', Math.max(1.8, u * 0.0036), '#fde047');
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.round(scH * 0.068)}px ${FONT_UI}`;
        ctx.fillText('SZANSA: 1 / 137 500', pillX, sy + scH * 0.786, scW * 0.33);
        ctx.restore();
      }

      // Kropla siedzi zupełnie wyluzowana w prawym dolnym rogu obok pigułki z szansą
      drawKropla(ctx, sx + scW * 0.915, sy + scH * 0.80, scH * 0.088, time);
    }
  });
}

// ---------- SCENA 13 — Niesprawiedliwość (poziomy telefon z tokenem na biurku + skrzynka na głowę!) ----------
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

  // Ten sam smartfon oparty w POZIOMIE na prawej stronie biurka — dalej świeci prawdziwym Pirate Tokenem!
  const pw13 = w * 0.315;
  const ph13 = pw13 * PHONE_ASPECT;
  const { px, py, pw, ph } = landscapePhoneRect(w * 0.695, deskY - ph13 / 2 + u * 0.006, pw13);
  drawLandscapePhoneFrame(ctx, px, py, pw, ph, u, {}, (sx, sy, scW, scH) => {
    const tokenCx = sx + scW * 0.36;
    const tokenCy = sy + scH * 0.50;
    drawTreasureMapSunburst(ctx, sx, sy, scW, scH, tokenCx, tokenCy, time, 1);

    // Ten sam autentyczny Pirate Shop Access Token błyszczący bez najmniejszego wysiłku
    drawFortnitePirateToken(ctx, tokenCx, tokenCy, scH * 0.36, time);

    // Mała złota plakietka z oficjalną szansą + wyluzowana Kropla obok
    const bx = sx + scW * 0.74;
    rr(ctx, bx - scW * 0.19, sy + scH * 0.18, scW * 0.38, scH * 0.19, scH * 0.05);
    fillStroke(ctx, '#451a03', Math.max(1.5, u * 0.003), '#facc15');
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 ${Math.round(scH * 0.095)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1 / 137 500', bx, sy + scH * 0.278, scW * 0.34);

    drawKropla(ctx, sx + scW * 0.76, sy + scH * 0.69, scH * 0.14, time);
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
  // Pionowy smartfon zaczyna się na x = 0.37, więc ODLOTek naprawdę WYCHYLA SIĘ ZZA JEGO LEWEJ KRAWĘDZI!
  const ph14 = h * 0.78;
  const pw14 = ph14 * PHONE_ASPECT;
  const px = w * 0.37;
  const py = h * 0.04;

  drawPhoneFrame(ctx, px, py, pw14, ph14, u, { statusBg: '#09090b', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(sx, sy, scW, scH);

    // Logo TikTok (nutka z cyjanowo-różowym przesunięciem)
    ctx.font = `900 ${Math.round(scW * 0.175)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#00f2ea';
    ctx.fillText('♪ TikTok', sx + scW * 0.5 - 2.5, sy + scH * 0.21 - 2, scW * 0.84);
    ctx.fillStyle = '#ff0050';
    ctx.fillText('♪ TikTok', sx + scW * 0.5 + 2.5, sy + scH * 0.21 + 2, scW * 0.84);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('♪ TikTok', sx + scW * 0.5, sy + scH * 0.21, scW * 0.84);

    // Avatar profilu @kropelka
    const profPop = easeBackOut(lerp01(t, 0.24, 0.48));
    if (profPop > 0.02) {
      ctx.save();
      ctx.translate(sx + scW * 0.5, sy + scH * 0.43);
      ctx.scale(profPop, profPop);
      ctx.beginPath();
      ctx.arc(0, 0, scW * 0.22, 0, TAU);
      fillStroke(ctx, '#18181b', Math.max(2.2, u * 0.0046), '#00f2ea');
      drawKropla(ctx, 0, 2, scW * 0.125, time);
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(scW * 0.105)}px ${FONT_UI}`;
      ctx.fillText('@kropelka', sx + scW * 0.5, sy + scH * 0.60, scW * 0.86);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `700 ${Math.round(scW * 0.068)}px ${FONT_UI}`;
      ctx.fillText('Nowe konto utworzone ✓', sx + scW * 0.5, sy + scH * 0.665, scW * 0.86);
    }

    // Przycisk nagrywania/aparatu „+”
    rr(ctx, sx + scW * 0.30, sy + scH * 0.77, scW * 0.40, scH * 0.095, u * 0.016);
    fillStroke(ctx, '#ffffff', Math.max(2.2, u * 0.0046), '#ff0050');
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scW * 0.15)}px ${FONT_UI}`;
    ctx.fillText('+', sx + scW * 0.5, sy + scH * 0.82);

    const kx = lerp(0.24, 0.52, easeInOut(lerp01(t, 0.18, 0.78)));
    const ky = lerp(0.32, 0.82, easeInOut(lerp01(t, 0.18, 0.78)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.095, time, { tapping: t > 0.74 });
  });
}

// ---------- SCENA 15 — Sesja zdjęciowa (prawdziwy pionowy smartfon + prawdziwy ODLOTek!) ----------
function drawFrontS15Sesja(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  // Prawdziwy pionowy smartfon wycentrowany w trybie przedniej kamery!
  const { px, py, pw, ph } = phoneRect(w * 0.50, h * 0.03, h * 0.795);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: 'rgba(9,9,11,0.82)', darkStatus: true }, (sx, sy, scW, scH) => {
    const snapped = t >= 0.54;
    const peekShift = snapped ? 1 : easeInOut(lerp01(t, 0.08, 0.48));
    const photoX = snapped ? sx + scW * 0.045 : sx;
    const photoY = sy + scH * 0.058;
    const photoW = snapped ? scW * 0.91 : scW;
    const photoH = scH * 0.745;
    const kroplaXFrac = snapped ? 0.59 : lerp(0.82, 0.59, easeInOut(lerp01(t, 0.14, 0.48)));
    const kroplaYFrac = 0.57;
    const kroplaR = photoW * 0.27;

    // Ciemne tło aplikacji aparatu / podglądu
    ctx.fillStyle = '#09090b';
    ctx.fillRect(sx, sy, scW, scH);

    // Wizjer aparatu z PRAWDZIWYM ODLOTkiem (`drawCharacter`) i lśniącą Kroplą w pierwszym planie!
    drawRealOdlotekSelfie(ctx, photoX, photoY, photoW, photoH, time, {
      peekShift,
      kroplaXFrac,
      kroplaYFrac,
      kroplaRadius: kroplaR,
      radius: snapped ? u * 0.012 : 0,
    });

    if (!snapped) {
      // Interfejs przedniej kamery — ramka autofokusu wokół Kropli
      const kroplaX = photoX + photoW * kroplaXFrac;
      const kroplaY = photoY + photoH * kroplaYFrac;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = Math.max(2, u * 0.0038);
      const fs = kroplaR * 2.3;
      const fx = kroplaX - fs / 2;
      const fy = kroplaY - fs / 2;
      const c = fs * 0.18;
      ctx.beginPath();
      ctx.moveTo(fx, fy + c); ctx.lineTo(fx, fy); ctx.lineTo(fx + c, fy);
      ctx.moveTo(fx + fs - c, fy); ctx.lineTo(fx + fs, fy); ctx.lineTo(fx + fs, fy + c);
      ctx.moveTo(fx, fy + fs - c); ctx.lineTo(fx, fy + fs); ctx.lineTo(fx + c, fy + fs);
      ctx.moveTo(fx + fs - c, fy + fs); ctx.lineTo(fx + fs, fy + fs); ctx.lineTo(fx + fs, fy + fs - c);
      ctx.stroke();

      // Dolna belka kamery + spust migawki
      ctx.beginPath();
      ctx.arc(sx + scW * 0.5, sy + scH * 0.895, scW * 0.11, 0, TAU);
      fillStroke(ctx, '#ffffff', Math.max(3, u * 0.0055), '#ff0050');
    } else {
      // Podgląd gotowego zdjęcia w czystej białej ramce Polaroid/TikTok!
      rr(ctx, photoX, photoY, photoW, photoH, u * 0.012);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = scW * 0.04;
      ctx.stroke();

      // Pasek „OPUBLIKUJ NA TIKTOK”
      rr(ctx, sx + scW * 0.10, sy + scH * 0.84, scW * 0.80, scH * 0.098, u * 0.015);
      fillStroke(ctx, '#ff0050', Math.max(2, u * 0.004));
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(scW * 0.072)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OPUBLIKUJ NA TIKTOK', sx + scW * 0.5, sy + scH * 0.891, scW * 0.74);
    }

    // Błysk migawki (0.50..0.62)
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
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09090b', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#11131a';
    ctx.fillRect(sx, sy, scW, scH);

    // Miniaturka tego samego kultowego selfie z PRAWDZIWYM ODLOTkiem i Kroplą!
    const cardX = sx + scW * 0.08;
    const cardY = sy + scH * 0.085;
    const cardW = scW * 0.84;
    const cardH = scH * 0.49;
    drawRealOdlotekSelfie(ctx, cardX, cardY, cardW, cardH, time, {
      peekShift: 1,
      kroplaXFrac: 0.58,
      kroplaYFrac: 0.53,
      kroplaRadius: cardW * 0.28,
      radius: u * 0.015,
    });
    rr(ctx, cardX, cardY, cardW, cardH, u * 0.015);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2.2, u * 0.0046);
    ctx.stroke();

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
    ctx.translate(sx + scW * 0.5, sy + scH * 0.745);
    ctx.scale(pulse, pulse);
    rr(ctx, -scW * 0.43, -scH * 0.125, scW * 0.86, scH * 0.25, u * 0.018);
    fillStroke(ctx, badgeColor, Math.max(2.6, u * 0.0055));
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(scW * 0.068)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WYŚWIETLENIA', 0, -scH * 0.055);
    ctx.font = `900 ${Math.round(scW * 0.16)}px ${FONT_UI}`;
    ctx.fillText(viewLabel, 0, scH * 0.04, scW * 0.78);
    ctx.restore();
  });

  // Fontanna serduszek wysypująca się z telefonu!
  for (let i = 0; i < 11; i++) {
    const phase = (t * 1.6 + hash(i * 7.3)) % 1;
    const hx = w * (0.55 + hash(i * 3.9) * 0.24) + Math.sin(time * 4 + i) * u * 0.02;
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
      bx = lerp(w * 0.58, w * 0.24, p);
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
  drawDeskFront(ctx, w * 0.12, deskY, w * 0.74, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.18, deskY, u);

  const { px, py, pw, ph } = phoneRect(w * 0.74, h * 0.07, h * 0.72);
  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    const open = easeOut(lerp01(t, 0.18, 0.46));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    // Pasek Vinted
    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.13);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.145)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.125);

    // Przycisk „+ SPRZEDAJ”
    rr(ctx, sx + scW * 0.11, sy + scH * 0.34, scW * 0.78, scH * 0.135, u * 0.016);
    fillStroke(ctx, '#09b1ba', Math.max(2.4, u * 0.005));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.105)}px ${FONT_UI}`;
    ctx.fillText('+ SPRZEDAJ', sx + scW * 0.5, sy + scH * 0.41);

    ctx.fillStyle = '#64748b';
    ctx.font = `700 ${Math.round(scW * 0.068)}px ${FONT_UI}`;
    ctx.fillText('Wystaw rzeczy w 3 sek!', sx + scW * 0.5, sy + scH * 0.58, scW * 0.86);

    // Zamykający się TikTok (0..0.24)
    if (open < 0.99) {
      ctx.save();
      ctx.translate(0, -open * scH);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(sx, sy + scH * 0.058, scW, scH);
      ctx.fillStyle = '#ff0050';
      ctx.font = `900 ${Math.round(scW * 0.145)}px ${FONT_UI}`;
      ctx.fillText('5 000 000 ♥', sx + scW * 0.5, sy + scH * 0.45, scW * 0.84);
      ctx.restore();
    }

    const kx = lerp(0.24, 0.52, easeInOut(lerp01(t, 0.35, 0.76)));
    const ky = lerp(0.75, 0.41, easeInOut(lerp01(t, 0.35, 0.76)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.10, time, { tapping: t > 0.72 });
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
  drawDeskFront(ctx, w * 0.12, deskY, w * 0.74, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.18, deskY, u);

  // Smukły smartfon z ogłoszeniem Vinted: zdjęcie czapki ODLOTka + pieczątka SPRZEDANE (0.38)!
  const { px, py, pw, ph } = phoneRect(w * 0.74, h * 0.07, h * 0.72);
  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.105);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.115)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.112);

    // Karta ze zdjęciem czapki
    rr(ctx, sx + scW * 0.07, sy + scH * 0.195, scW * 0.86, scH * 0.44, u * 0.014);
    fillStroke(ctx, '#f1f5f9', Math.max(2, u * 0.0042));
    drawOdlotekCap(ctx, sx + scW * 0.45, sy + scH * 0.39, (scW / 245) * 0.66);

    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(scW * 0.088)}px ${FONT_UI}`;
    ctx.fillText('Czapka ODLOTka', sx + scW * 0.5, sy + scH * 0.725, scW * 0.86);
    ctx.fillStyle = '#09b1ba';
    ctx.font = `900 ${Math.round(scW * 0.135)}px ${FONT_UI}`;
    ctx.fillText('10 ZŁ', sx + scW * 0.5, sy + scH * 0.825);

    drawKropla(ctx, sx + scW * 0.82, sy + scH * 0.83, scW * 0.088, time);

    // Pieczątka SPRZEDANE!
    drawSoldStamp(ctx, sx + scW * 0.5, sy + scH * 0.42, scW * 0.84, u, lerp01(t, 0.36, 0.48));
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
  drawDeskFront(ctx, w * 0.12, deskY, w * 0.74, h * 0.84, u);
  drawDeskLamp(ctx, w * 0.18, deskY, u);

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
  const { px, py, pw, ph } = phoneRect(w * 0.74, h * 0.07, h * 0.72);
  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.105);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.115)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.112);

    rr(ctx, sx + scW * 0.07, sy + scH * 0.195, scW * 0.86, scH * 0.44, u * 0.014);
    fillStroke(ctx, '#f1f5f9', Math.max(2, u * 0.0042));
    drawDeskChair(ctx, sx + scW * 0.5, sy + scH * 0.59, scW * 1.48);

    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(scW * 0.088)}px ${FONT_UI}`;
    ctx.fillText('Fotel do biurka', sx + scW * 0.5, sy + scH * 0.725, scW * 0.86);
    ctx.fillStyle = '#09b1ba';
    ctx.font = `900 ${Math.round(scW * 0.135)}px ${FONT_UI}`;
    ctx.fillText('15 ZŁ', sx + scW * 0.5, sy + scH * 0.825);

    drawKropla(ctx, sx + scW * 0.82, sy + scH * 0.83, scW * 0.088, time);

    drawSoldStamp(ctx, sx + scW * 0.5, sy + scH * 0.42, scW * 0.84, u, lerp01(t, 0.30, 0.42));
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
  const deskY = h * 0.68;

  // 1) Całe pełnowymiarowe dębowe biurko (dokładnie to samo co w S01–S20!) wylatuje w górę na t = 0.62..0.86
  const deskFly = easeInOut(lerp01(t, 0.62, 0.86));
  if (deskFly < 0.99) {
    drawDeskFront(
      ctx,
      w * 0.12 + deskFly * w * 0.18,
      deskY - deskFly * h * 0.82,
      w * 0.74,
      h * 0.84 - deskFly * h * 0.82,
      u,
      deskFly * 0.42
    );
  }

  // 2) Żółta lampka stoi stabilnie NA biurku, po czym pierwsza wyskakuje w lewo-górę (t = 0.16..0.38)
  const lampFly = easeInOut(lerp01(t, 0.16, 0.38));
  if (lampFly < 0.99) {
    drawDeskLamp(ctx, w * 0.18 - lampFly * w * 0.34, deskY - lampFly * h * 0.55, u, -lampFly * 1.4);
  }

  // Smukły smartfon leży na blacie biurka, a gdy biurko odlatuje (t >= 0.62), miękko spada na parkiet
  // i dalej strzela powiadomieniami „SPRZEDANE!”
  const phX = w * 0.58;
  const phW = w * 0.155;
  const phH = u * 0.028;
  const phoneDrop = easeOut(lerp01(t, 0.64, 0.78));
  const phY = lerp(deskY - phH + u * 0.004, h * 0.785, phoneDrop);
  drawFlatPhone(ctx, phX, phY, phW, phH, '#09b1ba', u);
  drawKropla(ctx, phX + phW * 0.52, phY - u * 0.006, u * 0.024, time, { tapping: true });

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
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.105);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.082)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted • Ogłoszenie', sx + scW * 0.5, sy + scH * 0.112, scW * 0.88);

    // Miniatura pustego mieszkania (1:1 spójna z prawdziwym pustym pokojem ODLOTka!)
    const mx = sx + scW * 0.07;
    const my = sy + scH * 0.195;
    const mw = scW * 0.86;
    const mh = scH * 0.39;
    rr(ctx, mx, my, mw, mh, u * 0.014);
    fillStroke(ctx, '#d9e7f5', Math.max(2, u * 0.0042));
    // Lamperia + biała listwa + parkiet
    ctx.fillStyle = '#c5d7ea';
    ctx.fillRect(mx + 2, my + mh * 0.48, mw - 4, mh * 0.23);
    ctx.fillStyle = '#f2f4f8';
    ctx.fillRect(mx + 2, my + mh * 0.68, mw - 4, mh * 0.04);
    ctx.fillStyle = '#c69868';
    ctx.fillRect(mx + 2, my + mh * 0.72, mw - 4, mh * 0.26);
    // Okno po lewej, ślad po plakacie na środku i brązowe drzwi po prawej
    rr(ctx, mx + mw * 0.07, my + mh * 0.11, mw * 0.23, mh * 0.37, u * 0.006);
    fillStroke(ctx, '#9ad7ff', Math.max(1.6, u * 0.0034));
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.22)';
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(mx + mw * 0.43, my + mh * 0.13, mw * 0.16, mh * 0.29);
    ctx.setLineDash([]);
    rr(ctx, mx + mw * 0.80, my + mh * 0.20, mw * 0.14, mh * 0.52, u * 0.004);
    fillStroke(ctx, '#8c5d36', Math.max(1.5, u * 0.0032));

    // Tekst ogłoszenia: MIESZKANIE — 25 ZŁ
    ctx.fillStyle = INK;
    ctx.font = `900 ${Math.round(scW * 0.095)}px ${FONT_UI}`;
    ctx.fillText('MIESZKANIE', sx + scW * 0.5, sy + scH * 0.645, scW * 0.86);
    ctx.fillStyle = '#09b1ba';
    ctx.font = `900 ${Math.round(scW * 0.125)}px ${FONT_UI}`;
    ctx.fillText('25 ZŁ', sx + scW * 0.5, sy + scH * 0.715, scW * 0.86);

    // Przycisk DODAJ -> OPUBLIKOWANO
    const posted = t >= 0.34;
    rr(ctx, sx + scW * 0.10, sy + scH * 0.785, scW * 0.80, scH * 0.11, u * 0.015);
    fillStroke(ctx, posted ? '#16a34a' : '#09b1ba', Math.max(2.2, u * 0.0046));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.076)}px ${FONT_UI}`;
    ctx.fillText(posted ? 'OPUBLIKOWANO ✓' : 'DODAJ OGŁOSZENIE', sx + scW * 0.5, sy + scH * 0.842, scW * 0.74);

    const kx = lerp(0.32, 0.54, easeInOut(lerp01(t, 0.05, 0.34)));
    const ky = lerp(0.66, 0.84, easeInOut(lerp01(t, 0.05, 0.34)));
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.095, time, { tapping: t >= 0.26 && t <= 0.40 });

    // SPRZEDANE! (t = 0.56)
    drawSoldStamp(ctx, sx + scW * 0.5, sy + scH * 0.40, scW * 0.84, u, lerp01(t, 0.56, 0.68));
  });
}

// ---------- SCENA 23 — Kolejne ogłoszenie: ODLOTEK — 20 ZŁ (PRAWDZIWY ODLOTek!) ----------
function drawFrontS23Ogloszenie(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  t: number,
  time: number
) {
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

  drawPhoneFrame(ctx, px, py, pw, ph, u, { statusBg: '#09b1ba', darkStatus: true }, (sx, sy, scW, scH) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, scW, scH);

    ctx.fillStyle = '#09b1ba';
    ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.105);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(scW * 0.082)}px ${FONT_HAND}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vinted • Ogłoszenie', sx + scW * 0.5, sy + scH * 0.112, scW * 0.88);

    // Karta ze zdjęciem PRAWDZIWEGO ODLOTka pojawia się (0.24..0.44)
    const reveal = easeBackOut(lerp01(t, 0.24, 0.44));
    const cardX = sx + scW * 0.07;
    const cardY = sy + scH * 0.19;
    const cardW = scW * 0.86;
    const cardH = scH * 0.465;

    if (reveal > 0.05) {
      ctx.save();
      ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
      ctx.scale(reveal, reveal);
      drawRealOdlotekVintedPhoto(ctx, -cardW / 2, -cardH / 2, cardW, cardH, u, {
        emotion: 'awkward',
        armPose: 'rest',
        radius: u * 0.015,
        showMeta: true,
      });
      ctx.restore();
    } else {
      rr(ctx, cardX, cardY, cardW, cardH, u * 0.015);
      fillStroke(ctx, '#fff478', Math.max(2, u * 0.0042));
    }

    // Podpis stanu produktu
    ctx.fillStyle = '#64748b';
    ctx.font = `700 ${Math.round(scW * 0.062)}px ${FONT_UI}`;
    ctx.fillText('Stan: używany • odbiór dziś', sx + scW * 0.5, sy + scH * 0.70, scW * 0.86);

    // Cena: ODLOTEK — 20 ZŁ
    const pricePop = easeBackOut(lerp01(t, 0.42, 0.6));
    if (pricePop > 0.02) {
      ctx.save();
      ctx.translate(sx + scW * 0.5, sy + scH * 0.815);
      ctx.scale(pricePop, pricePop);
      rr(ctx, -scW * 0.44, -scH * 0.075, scW * 0.88, scH * 0.15, u * 0.015);
      fillStroke(ctx, '#1b1f29', Math.max(2.5, u * 0.005));
      ctx.fillStyle = '#ffe600';
      ctx.font = `900 ${Math.round(scW * 0.102)}px ${FONT_UI}`;
      ctx.fillText('ODLOTEK — 20 ZŁ', 0, 2, scW * 0.80);
      ctx.restore();
    }

    const kx = lerp(0.24, 0.82, easeInOut(t));
    drawKropla(ctx, sx + scW * kx, sy + scH * 0.63, scW * 0.09, time);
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

  // Nagłówek czatu z okrągłym avatarem PRAWDZIWEGO ODLOTka z ogłoszenia!
  ctx.fillStyle = '#09b1ba';
  ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.112);
  drawRealOdlotekAvatarCircle(ctx, sx + scW * 0.13, sy + scH * 0.114, scW * 0.075);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(scW * 0.076)}px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Kupujący • ODLOTEK', sx + scW * 0.235, sy + scH * 0.116, scW * 0.72);

  // Wiadomości (dopasowane do pionowego ekranu smartfona — zero kolizji i zero ścisku!)
  let cursorY = sy + scH * 0.205;
  for (const m of messages) {
    if (m.pop <= 0.02) continue;
    const bw = scW * (m.text.length > 12 ? 0.82 : 0.56);
    const bh = scH * 0.098;
    const bx = m.from === 'buyer' ? sx + scW * 0.06 : sx + scW * 0.94 - bw;
    ctx.save();
    ctx.translate(bx + bw / 2, cursorY + bh / 2);
    ctx.scale(m.pop, m.pop);
    rr(ctx, -bw / 2, -bh / 2, bw, bh, u * 0.016);
    fillStroke(ctx, m.from === 'buyer' ? '#e2e8f0' : '#09b1ba', Math.max(2, u * 0.0042));
    ctx.fillStyle = m.from === 'buyer' ? INK : '#ffffff';
    ctx.font = `800 ${Math.round(scW * 0.078)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.text, 0, 1, bw * 0.88);
    ctx.restore();
    cursorY += bh + scH * 0.026;
  }

  // Przycisk szybkiej odpowiedzi lub pigułka statusu u dołu ekranu (zero nachodzenia!)
  if (quickReply) {
    const ry = sy + scH * 0.815;
    const rh = scH * 0.105;
    rr(ctx, sx + scW * 0.08, ry, scW * 0.84, rh, rh * 0.45);
    fillStroke(ctx, quickReply.active ? '#ef233c' : '#ffffff', Math.max(2.4, u * 0.0048), quickReply.active ? INK : '#09b1ba');
    ctx.fillStyle = quickReply.active ? '#ffffff' : '#09b1ba';
    ctx.font = `900 ${Math.round(scW * 0.074)}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(quickReply.label, sx + scW * 0.5, ry + rh * 0.52, scW * 0.78);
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
  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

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
    drawKropla(ctx, sx + scW * kx, sy + scH * ky, scW * 0.095, time, { tapping: t >= 0.65 && t <= 0.78 });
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

  const { px, py, pw, ph } = phoneRect(w * 0.67, h * 0.04, h * 0.78);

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
      drawKropla(ctx, sx + scW * lerp(0.24, 0.52, slide), sy + scH * lerp(0.68, 0.86, slide), scW * 0.095, time, {
        tapping: t >= 0.22 && t <= 0.36,
      });
    } else {
      drawKropla(ctx, sx + scW * 0.24, sy + scH * 0.70, scW * 0.095, time);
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
  // Metka „15 ZŁ” wisząca na koszulce/bluzie ODLOTka (x=0.38, y=0.84, slot='left', scale=0.92)
  const cScale = charPxScale(h, 'left', 0.92);
  const tagX = w * 0.38;
  const tagY = h * 0.84 - 92 * cScale;
  drawPriceTag(ctx, tagX, tagY, u * 0.115, u * 0.092, '', '15 ZŁ', u, Math.sin(time * 2.5) * 0.08, {
    compact: true,
    accent: '#ef233c',
  });

  // Smukły smartfon leżący na podłodze z Kroplą i kolejnymi serduszkami pod jej zdjęciem!
  const phX = w * 0.55;
  const phY = h * 0.778;
  const phW = w * 0.15;
  const phH = u * 0.026;
  drawFlatPhone(ctx, phX, phY, phW, phH, '#09090b', u);
  drawKropla(ctx, phX + phW * 0.52, phY - u * 0.006, u * 0.022, time);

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

// ---------- SCENA 28 — Ostatni gag: Kupujący pokazuje prawdziwy smartfon z ogłoszeniem PRAWDZIWEGO ODLOTka! ----------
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

  // Zbliżenie na pionowy smartfon, który pokazuje Kupujący (pomiędzy postaciami u góry)
  const pop = easeBackOut(lerp01(t, 0.14, 0.34));
  if (pop > 0.02) {
    const ph28 = h * 0.44;
    const pw28 = ph28 * PHONE_ASPECT;
    ctx.save();
    ctx.translate(w * 0.50, h * 0.27);
    ctx.scale(pop, pop);
    drawPhoneFrame(ctx, -pw28 / 2, -ph28 / 2, pw28, ph28, u * 0.72, { statusBg: '#09b1ba', darkStatus: true, wetDrops: false }, (sx, sy, scW, scH) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, scW, scH);
      ctx.fillStyle = '#09b1ba';
      ctx.fillRect(sx, sy + scH * 0.058, scW, scH * 0.12);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(scW * 0.135)}px ${FONT_HAND}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Vinted', sx + scW * 0.5, sy + scH * 0.12);

      // Zdjęcie PRAWDZIWEGO ODLOTka z ogłoszenia Vinted!
      drawRealOdlotekVintedPhoto(
        ctx,
        sx + scW * 0.08,
        sy + scH * 0.21,
        scW * 0.84,
        scH * 0.47,
        u * 0.72,
        { emotion: 'awkward', armPose: 'rest', radius: u * 0.01 }
      );

      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(scW * 0.13)}px ${FONT_UI}`;
      ctx.fillText('ODLOTEK', sx + scW * 0.5, sy + scH * 0.765, scW * 0.86);
      ctx.fillStyle = '#ef233c';
      ctx.font = `900 ${Math.round(scW * 0.165)}px ${FONT_UI}`;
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
