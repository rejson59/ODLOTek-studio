import type { BackgroundId, BuiltinPropId, Scene } from '../types/studio';

/**
 * ODCINEK KRAKOWSKI (Rev 30) — cała scenografia rysowana proceduralnie.
 *
 * Dlaczego osobny plik: `drawScene.ts` ma już ponad 10 000 linii, więc nowe tła,
 * rekwizyty-wklejki i (przede wszystkim) WSZYSTKO, CO SIĘ RUSZA, trzymamy tutaj.
 * `drawScene.ts` tylko deleguje:
 *   • `drawBackground`  → `drawKrakowBackground(...)`
 *   • `drawProp`        → `drawKrakowPropArt(...)`
 *   • `renderSceneFrame`→ `drawKrakowSetBack(...)` / `drawKrakowSetFront(...)`
 *
 * Zasada właściciela: „beczkowy”, płaski styl MS Painta, gruby tusz, jedna
 * płaszczyzna koloru. Zero zdjęć i zero statycznych obrazków udających ruch —
 * bębny jednorękiego bandyty, wajcha, kopnięta puszka, lądujący odrzutowiec,
 * spadające papiery, nadjeżdżające busy, wyrastający klasztor, słońce LED
 * i rzut monetą są liczone z `time` w każdej klatce.
 */

const INK = '#0e1014';
const TAU = Math.PI * 2;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp01 = (t: number, from: number, to: number) => clamp01((t - from) / Math.max(1e-4, to - from));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
/** Deterministyczna „losowość” (te same dekoracje w każdej klatce). */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Zdjęciowe rekwizyty (decyzja właściciela: monety i bułka mają wyglądać
 * realistycznie, a nie jak rysunki). Obrazki leżą w `public/assets/krakow/`,
 * mają odcięte tło, a gdyby się nie wczytały, kod rysuje dotychczasową wersję
 * wektorową — eksport i audyty nigdy nie pokazują dziury w kadrze.
 */
const KRAKOW_PHOTOS: Partial<Record<BuiltinPropId, { src: string; kind: 'single' | 'coins' | 'five' }>> = {
  'bulka-z-serem': { src: '/assets/krakow/bulka-z-serem.png', kind: 'single' },
  'monety-2-50': { src: '/assets/krakow/moneta-2zl.png', kind: 'coins' },
  'moneta-5zl': { src: '/assets/krakow/moneta-5zl.png', kind: 'five' },
};

const krakowPhotoCache = new Map<string, HTMLImageElement>();

/** Wstrzykiwany resolver — używają go skrypty renderujące (audyty, podglądy) w Node. */
let krakowPhotoResolver: ((src: string) => HTMLImageElement | null) | null = null;

/** Skrypty w Node podają gotowe, zdekodowane obrazki (w przeglądarce ładują się same). */
export function setKrakowPhotoResolver(fn: ((src: string) => HTMLImageElement | null) | null) {
  krakowPhotoResolver = fn;
  krakowPhotoCache.clear();
}

/** Wspólny loader zdjęć rekwizytów (cache na ścieżkę). */
export function getKrakowPhoto(src: string): HTMLImageElement | null {
  const cached = krakowPhotoCache.get(src);
  if (cached) return cached;
  if (krakowPhotoResolver) {
    const resolved = krakowPhotoResolver(src);
    if (resolved) {
      krakowPhotoCache.set(src, resolved);
      return resolved;
    }
  }
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.src = src;
  krakowPhotoCache.set(src, img);
  return img;
}

/**
 * Start wczytywania zdjęć rekwizytów. W przeglądarce dzięki temu obrazki są
 * gotowe, zanim widz dojdzie do scen 3, 4 i 8 (krótka chwila na wektorowy
 * fallback nie jest widoczna w normalnym odtwarzaniu).
 */
export function preloadKrakowPhotos() {
  Object.values(KRAKOW_PHOTOS).forEach((entry) => {
    if (!entry) return;
    getKrakowPhoto(entry.src);
  });
  getKrakowPhoto('/assets/krakow/moneta-50gr.png');
}

function photoReady(img: HTMLImageElement | null): boolean {
  if (!img) return false;
  const w = img.naturalWidth || img.width || 0;
  return w > 0;
}

/** Rysuje zdjęcie wyśrodkowane w (cx, cy), skalując do `width` jednostek. */
function drawPhoto(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, width: number, rotation = 0) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const h = width * (ih / iw);
  ctx.save();
  ctx.translate(cx, cy);
  if (rotation) ctx.rotate(rotation);
  ctx.drawImage(img, -width / 2, -h / 2, width, h);
  ctx.restore();
}

/**
 * Maluje zdjęciowy rekwizyt (z gotowym tłem alfa) w punkcie środka.
 * Zwraca `false`, gdy obrazek nie jest jeszcze wczytany — wtedy wołający
 * rysuje zapasową wersję wektorową.
 */
export function paintKrakowPhoto(
  ctx: CanvasRenderingContext2D,
  src: string,
  cx: number,
  cy: number,
  width: number,
  rotation = 0
): boolean {
  const img = getKrakowPhoto(src);
  if (!photoReady(img)) return false;
  drawPhoto(ctx, img!, cx, cy, width, rotation);
  return true;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function strokeInk(ctx: CanvasRenderingContext2D, lw: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, lw: number) {
  ctx.fillStyle = fill;
  ctx.fill();
  strokeInk(ctx, lw);
}

// ============================================================================
// 1. TŁA
// ============================================================================

/**
 * Rysuje tło odcinka. Zwraca `true`, gdy tło należało do tego odcinka —
 * dzięki temu `drawBackground` w `drawScene.ts` nie musi znać tych sześciu case'ów.
 */
export function drawKrakowBackground(
  ctx: CanvasRenderingContext2D,
  bg: BackgroundId,
  w: number,
  h: number,
  time: number,
  zoom = 1
): boolean {
  if (!bg.startsWith('room-kasyno') && !bg.startsWith('room-rynek') && bg !== 'room-hejnal-tower' && bg !== 'room-montecassino') {
    return false;
  }
  const u = Math.min(w, h);
  const sw = Math.max(4, u * 0.0085);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Zbliżenie scenografii (scena 3): skalujemy TYLKO tło, wokół dolnej
  // krawędzi kadru — horyzont zostaje na miejscu, budynek rośnie, a postać
  // przestaje wyglądać jak wielkolud przy kamienicy.
  if (zoom !== 1) {
    ctx.translate(w / 2, h);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h);
  }

  if (bg === 'room-kasyno-street') {
    drawKasynoStreet(ctx, w, h, u, sw, time);
  } else if (bg === 'room-kasyno') {
    drawKasynoInterior(ctx, w, h, u, sw, time);
  } else if (bg === 'room-rynek') {
    drawRynek(ctx, w, h, u, sw, false);
  } else if (bg === 'room-rynek-gruz') {
    drawRynek(ctx, w, h, u, sw, true);
  } else if (bg === 'room-hejnal-tower') {
    drawHejnalTower(ctx, w, h, u, sw);
  } else {
    drawMontecassino(ctx, w, h, u, sw);
  }

  ctx.restore();
  return true;
}

/** Ulica przed kasynem: noc, wielki budynek, neon KASYNO. */
function drawKasynoStreet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number,
  time: number
) {
  const groundY = h * 0.845;
  // Niebo
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#0a1030');
  sky.addColorStop(0.72, '#1b2a5c');
  sky.addColorStop(1, '#2b3f75');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);
  // Gwiazdy + dalekie okna kamienic
  for (let i = 0; i < 26; i++) {
    const sx = hash(i * 3.1) * w;
    const sy = hash(i * 7.7) * groundY * 0.42;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(sx, sy, u * 0.004, u * 0.004);
  }
  // Kamienice w tle
  for (let i = 0; i < 6; i++) {
    const bw = w * (0.1 + hash(i) * 0.06);
    const bh = groundY * (0.28 + hash(i + 9) * 0.2);
    const bx = (i * w) / 6 + hash(i + 4) * w * 0.02;
    ctx.fillStyle = i % 2 ? '#131c3a' : '#18224a';
    ctx.fillRect(bx, groundY - bh, bw, bh);
    ctx.fillStyle = 'rgba(255, 214, 120, 0.5)';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        if (hash(i * 10 + r * 3 + c) > 0.55) {
          ctx.fillRect(bx + bw * 0.14 + c * bw * 0.26, groundY - bh + bh * 0.14 + r * bh * 0.19, bw * 0.13, bh * 0.08);
        }
      }
    }
  }

  // Główny budynek kasyna
  const bx = w * 0.16;
  const bw = w * 0.68;
  const by = h * 0.16;
  const bh = groundY - by;
  ctx.fillStyle = '#232a44';
  ctx.beginPath();
  ctx.moveTo(bx, by + bh * 0.1);
  ctx.lineTo(bx, groundY);
  ctx.lineTo(bx + bw, groundY);
  ctx.lineTo(bx + bw, by + bh * 0.1);
  ctx.quadraticCurveTo(bx + bw * 0.5, by - bh * 0.12, bx, by + bh * 0.1);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, sw * 1.4);

  // Gzyms + pilastry
  ctx.fillStyle = '#2f3757';
  ctx.fillRect(bx, by + bh * 0.18, bw, bh * 0.035);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw;
  ctx.strokeRect(bx, by + bh * 0.18, bw, bh * 0.035);
  for (let i = 0; i <= 4; i++) {
    const px = bx + (bw * i) / 4;
    ctx.strokeStyle = 'rgba(14,16,20,0.55)';
    ctx.lineWidth = sw * 0.8;
    ctx.beginPath();
    ctx.moveTo(px, by + bh * 0.2);
    ctx.lineTo(px, groundY);
    ctx.stroke();
  }

  // Okna w dwóch rzędach. Bez nich fasada była gładkim monolitem i człowiek
  // stojący pod drzwiami wyglądał jak mrówka przy ścianie bez podziału pięter.
  for (let row = 0; row < 2; row++) {
    const wy = by + bh * (0.235 + row * 0.17);
    const wh = bh * 0.095;
    for (let i = 0; i < 4; i++) {
      const cx0 = bx + bw * ((i + 0.5) / 4);
      const ww = bw * 0.115;
      const lit = (i + row) % 3 === 0;
      rr(ctx, cx0 - ww / 2, wy, ww, wh, [u * 0.008, u * 0.008, 0, 0]);
      fillStroke(ctx, lit ? '#4d5b86' : '#2b3352', sw * 0.9);
      if (lit) {
        ctx.fillStyle = 'rgba(255, 214, 130, 0.35)';
        rr(ctx, cx0 - ww * 0.34, wy + wh * 0.15, ww * 0.68, wh * 0.7, u * 0.006);
        ctx.fill();
      }
      // Parapet
      ctx.fillStyle = '#39406a';
      ctx.fillRect(cx0 - ww * 0.6, wy + wh, ww * 1.2, u * 0.013);
      ctx.strokeStyle = 'rgba(14,16,20,0.6)';
      ctx.lineWidth = sw * 0.7;
      ctx.strokeRect(cx0 - ww * 0.6, wy + wh, ww * 1.2, u * 0.013);
    }
  }

  // Neon „KASYNO”
  const flicker = Math.sin(time * 11) > 0.94 || Math.sin(time * 3.7) > 0.985 ? 0.45 : 1;
  const signY = by + bh * 0.075;
  ctx.save();
  ctx.globalAlpha = flicker;
  const signGlow = ctx.createRadialGradient(w * 0.5, signY, u * 0.02, w * 0.5, signY, bw * 0.34);
  signGlow.addColorStop(0, 'rgba(255, 92, 176, 0.42)');
  signGlow.addColorStop(1, 'rgba(255, 92, 176, 0)');
  ctx.fillStyle = signGlow;
  ctx.fillRect(w * 0.5 - bw * 0.34, signY - bh * 0.09, bw * 0.68, bh * 0.18);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = flicker;
  ctx.font = `900 ${Math.round(u * 0.135)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = sw * 2.6;
  ctx.strokeStyle = '#2a0a1a';
  ctx.strokeText('KASYNO', w * 0.5, signY);
  ctx.fillStyle = '#ff5cb0';
  ctx.fillText('KASYNO', w * 0.5, signY);
  ctx.lineWidth = sw;
  ctx.strokeStyle = '#ffe0f0';
  ctx.strokeText('KASYNO', w * 0.5, signY);
  ctx.restore();

  // Podświetlany daszek nad wejściem
  const canopyY = h * 0.6;
  ctx.fillStyle = '#ffcf3d';
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.28, canopyY);
  ctx.lineTo(bx + bw * 0.72, canopyY);
  ctx.lineTo(bx + bw * 0.66, canopyY + bh * 0.08);
  ctx.lineTo(bx + bw * 0.34, canopyY + bh * 0.08);
  ctx.closePath();
  fillStroke(ctx, '#ffcf3d', sw * 1.2);
  // Żarówki pod daszkiem
  for (let i = 0; i < 9; i++) {
    const lx = bx + bw * 0.31 + (bw * 0.38 * i) / 8;
    const on = Math.sin(time * 6 - i * 0.6) > -0.2;
    ctx.fillStyle = on ? '#fff6c9' : '#8a7434';
    ctx.beginPath();
    ctx.arc(lx, canopyY + bh * 0.065, u * 0.008, 0, TAU);
    ctx.fill();
  }
  // Drzwi
  const doorW = bw * 0.16;
  const doorH = bh * 0.3;
  ctx.fillStyle = '#101426';
  rr(ctx, w * 0.5 - doorW / 2, groundY - doorH, doorW, doorH, [doorW * 0.2, doorW * 0.2, 0, 0]);
  ctx.fill();
  strokeInk(ctx, sw * 1.2);
  ctx.fillStyle = 'rgba(255, 210, 130, 0.35)';
  ctx.fillRect(w * 0.5 - doorW * 0.4, groundY - doorH + doorH * 0.1, doorW * 0.8, doorH * 0.8);
  // Klamka
  ctx.fillStyle = '#ffcf3d';
  ctx.beginPath();
  ctx.arc(w * 0.5 + doorW * 0.28, groundY - doorH * 0.48, u * 0.008, 0, TAU);
  ctx.fill();

  // Chodnik + krawężnik
  ctx.fillStyle = '#3a4054';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.fillStyle = '#4a5168';
  ctx.fillRect(0, groundY, w, u * 0.02);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.2;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const px = (i * w) / 12;
    ctx.strokeStyle = 'rgba(14,16,20,0.4)';
    ctx.lineWidth = sw * 0.7;
    ctx.beginPath();
    ctx.moveTo(px, groundY);
    ctx.lineTo(px - w * 0.01, h);
    ctx.stroke();
  }

  // Latarnia
  const lampX = w * 0.09;
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.6;
  ctx.beginPath();
  ctx.moveTo(lampX, groundY);
  ctx.lineTo(lampX, h * 0.34);
  ctx.stroke();
  ctx.fillStyle = '#ffdf8a';
  ctx.beginPath();
  ctx.ellipse(lampX, h * 0.32, u * 0.026, u * 0.032, 0, 0, TAU);
  fillStroke(ctx, '#ffdf8a', sw);
  const glow = ctx.createRadialGradient(lampX, h * 0.32, u * 0.02, lampX, h * 0.32, u * 0.4);
  glow.addColorStop(0, 'rgba(255, 223, 138, 0.22)');
  glow.addColorStop(1, 'rgba(255, 223, 138, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lampX - u * 0.4, h * 0.32 - u * 0.4, u * 0.8, u * 0.8);
}

/** Wnętrze kasyna: dywan w romby, neon, rząd automatów w tle. */
function drawKasynoInterior(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number,
  time: number
) {
  const floorY = h * 0.78;
  const wall = ctx.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, '#141c34');
  wall.addColorStop(1, '#1e2a4a');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, floorY);

  // Boazeria + złoty pasek
  ctx.fillStyle = '#25304f';
  ctx.fillRect(0, floorY * 0.62, w, floorY * 0.16);
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = sw * 0.8;
  ctx.beginPath();
  ctx.moveTo(0, floorY * 0.62);
  ctx.lineTo(w, floorY * 0.62);
  ctx.stroke();

  // Podwieszany sufit + neon
  ctx.fillStyle = '#0b0f1e';
  ctx.fillRect(0, 0, w, h * 0.09);
  const neon = 0.55 + 0.45 * Math.sin(time * 4.2);
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.35 * neon;
  ctx.fillStyle = '#ff3d9a';
  ctx.fillRect(w * 0.12, h * 0.075, w * 0.76, u * 0.012);
  ctx.restore();

  // Lampiony + stożki światła
  for (let i = 0; i < 3; i++) {
    const lx = w * (0.2 + i * 0.3);
    ctx.fillStyle = '#0b0f1e';
    ctx.fillRect(lx - u * 0.004, h * 0.05, u * 0.008, h * 0.06);
    const cone = ctx.createLinearGradient(lx, h * 0.09, lx, floorY);
    cone.addColorStop(0, 'rgba(255, 219, 122, 0.22)');
    cone.addColorStop(1, 'rgba(255, 219, 122, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lx - u * 0.02, h * 0.11);
    ctx.lineTo(lx + u * 0.02, h * 0.11);
    ctx.lineTo(lx + u * 0.2, floorY);
    ctx.lineTo(lx - u * 0.2, floorY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffdf8a';
    ctx.beginPath();
    ctx.moveTo(lx - u * 0.035, h * 0.115);
    ctx.lineTo(lx + u * 0.035, h * 0.115);
    ctx.lineTo(lx, h * 0.075);
    ctx.closePath();
    fillStroke(ctx, '#ffdf8a', sw);
  }

  // Rząd automatów w tle (płaskie sylwetki, żeby sala nie była pusta)
  for (let i = 0; i < 5; i++) {
    const mx = w * (0.06 + i * 0.075);
    const mh = h * 0.19;
    ctx.fillStyle = i % 2 ? '#2a2140' : '#241d38';
    rr(ctx, mx, floorY - mh, w * 0.052, mh, u * 0.01);
    ctx.fill();
    strokeInk(ctx, sw * 0.7);
    ctx.fillStyle = 'rgba(255, 92, 176, 0.5)';
    ctx.fillRect(mx + w * 0.008, floorY - mh + mh * 0.12, w * 0.036, mh * 0.16);
  }

  // Dywana podłoga w romby
  ctx.fillStyle = '#3b1f4d';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(255, 220, 140, 0.14)';
  ctx.lineWidth = sw * 0.6;
  const step = u * 0.11;
  for (let x = -step; x < w + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, floorY);
    ctx.lineTo(x + step * 0.5, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, floorY);
    ctx.lineTo(x - step * 0.5, h);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.2;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  // Znak „KASYNO” na ścianie (lustro)
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.font = `900 ${Math.round(u * 0.075)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = sw * 1.8;
  ctx.strokeStyle = '#4a0f2c';
  ctx.strokeText('KASYNO', w * 0.5, floorY * 0.34);
  ctx.fillStyle = '#ff9ad0';
  ctx.fillText('KASYNO', w * 0.5, floorY * 0.34);
  ctx.restore();
}

/** Rynek Główny: Mariacki, Sukiennice, kramy. `ruined` = wersja po wyburzeniu. */
function drawRynek(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number,
  ruined: boolean
) {
  const groundY = h * 0.82;
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, ruined ? '#8f9aa8' : '#7fbdf0');
  sky.addColorStop(1, ruined ? '#c9b79b' : '#d5ecff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Chmury (płaskie)
  if (!ruined) {
    for (let i = 0; i < 3; i++) {
      const cx = w * (0.18 + i * 0.3);
      const cy = h * (0.14 + (i % 2) * 0.06);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, u * 0.09, u * 0.033, 0, 0, TAU);
      ctx.ellipse(cx + u * 0.06, cy + u * 0.008, u * 0.06, u * 0.026, 0, 0, TAU);
      ctx.fill();
    }
  } else {
    // Pył nad gruzami
    ctx.fillStyle = 'rgba(196, 172, 138, 0.55)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(w * (0.1 + i * 0.2), groundY * (0.55 + hash(i) * 0.2), u * 0.16, u * 0.06, 0, 0, TAU);
      ctx.fill();
    }
  }

  // Kamienice w tle (kolorowe fasady)
  const facadeColors = ['#e0a86a', '#c8d0d8', '#d8b7a0', '#b8c4c8', '#e3c9a3'];
  for (let i = 0; i < 6; i++) {
    const fw = w / 6;
    const fh = groundY * (0.32 + hash(i + 3) * 0.1);
    const fx = i * fw;
    ctx.fillStyle = ruined && i % 2 === 0 ? '#8a8378' : facadeColors[i % facadeColors.length];
    ctx.fillRect(fx, groundY - fh, fw + 1, fh);
    strokeInk(ctx, sw * 0.8);
    // Okna
    ctx.fillStyle = 'rgba(40, 52, 72, 0.55)';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        if (ruined && hash(i * 5 + r * 2 + c) > 0.5) continue;
        ctx.fillRect(fx + fw * 0.18 + c * fw * 0.34, groundY - fh + fh * 0.2 + r * fh * 0.24, fw * 0.22, fh * 0.13);
      }
    }
    if (ruined && i % 3 === 0) {
      // Wyrwa w elewacji
      ctx.fillStyle = '#6d6a63';
      ctx.beginPath();
      ctx.moveTo(fx + fw * 0.3, groundY - fh);
      ctx.lineTo(fx + fw * 0.5, groundY - fh * 0.55);
      ctx.lineTo(fx + fw * 0.8, groundY - fh);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (ruined) {
    // Kościół Mariacki — uszkodzone wieże
    drawMariacki(ctx, w, h, u, sw, true);
    // Gruz: pagórki i belki
    for (let i = 0; i < 7; i++) {
      const gx = w * (0.04 + hash(i * 2.3) * 0.9);
      const gw = u * (0.1 + hash(i * 5.1) * 0.12);
      const gh = u * (0.05 + hash(i * 7.7) * 0.09);
      ctx.fillStyle = i % 2 ? '#8d8578' : '#7d766b';
      ctx.beginPath();
      ctx.moveTo(gx - gw / 2, groundY);
      ctx.lineTo(gx - gw * 0.2, groundY - gh);
      ctx.lineTo(gx + gw * 0.25, groundY - gh * 0.7);
      ctx.lineTo(gx + gw / 2, groundY);
      ctx.closePath();
      fillStroke(ctx, i % 2 ? '#9b9384' : '#8a8275', sw * 0.8);
      // Cegły w gruzie
      ctx.fillStyle = '#b0705a';
      for (let b = 0; b < 3; b++) {
        ctx.fillRect(gx - gw * 0.2 + b * gw * 0.16, groundY - gh * 0.5 + b * u * 0.012, u * 0.022, u * 0.012);
      }
    }
    // Przechylony dźwig
    ctx.save();
    ctx.translate(w * 0.78, groundY);
    ctx.rotate(-0.22);
    ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h * 0.42);
    ctx.moveTo(-w * 0.2, -h * 0.4);
    ctx.lineTo(w * 0.14, -h * 0.4);
    ctx.stroke();
    ctx.strokeStyle = '#e0a92a';
    ctx.lineWidth = sw * 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h * 0.42);
    ctx.moveTo(-w * 0.2, -h * 0.4);
    ctx.lineTo(w * 0.14, -h * 0.4);
    ctx.stroke();
    ctx.restore();
  } else {
    drawMariacki(ctx, w, h, u, sw, false);
    drawSukiennice(ctx, w, h, u, sw);
  }

  // Bruk
  ctx.fillStyle = ruined ? '#9c9384' : '#c9bda8';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.2;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(80, 66, 48, 0.28)';
  ctx.lineWidth = sw * 0.5;
  const step = u * 0.075;
  for (let y = groundY + step * 0.5; y < h; y += step * 0.55) {
    for (let x = -step; x < w + step; x += step) {
      ctx.beginPath();
      ctx.arc(x + ((y / step) % 2 ? step / 2 : 0), y, step * 0.42, Math.PI, TAU);
      ctx.stroke();
    }
  }

  // Gołębie na bruku
  if (!ruined) {
    for (let i = 0; i < 13; i++) {
      const px = w * (0.05 + hash(i * 4.4) * 0.9);
      // Gołębie trzymają się dolnego pasa bruku. Wyżej (0,84–0,88h) leżą
      // rekwizyty kładzione płasko na ziemi — np. czerwony dywan w S12 —
      // a ptak przecięty ich krawędzią czyta się jak szary guz przyklejony
      // do dywanu (widać było tułów bez głowy i dzioba).
      const py = groundY + u * (0.075 + hash(i * 6.1) * 0.07);
      ctx.fillStyle = '#4f5660';
      ctx.beginPath();
      ctx.ellipse(px, py, u * 0.022, u * 0.014, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + u * 0.019, py - u * 0.013, u * 0.01, 0, TAU);
      ctx.fill();
      // Dzióbek
      ctx.fillStyle = '#e0a92a';
      ctx.beginPath();
      ctx.moveTo(px + u * 0.028, py - u * 0.014);
      ctx.lineTo(px + u * 0.038, py - u * 0.01);
      ctx.lineTo(px + u * 0.028, py - u * 0.006);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** Kościół Mariacki — dwie wieże (wyższa to ta z hejnalistą). */
function drawMariacki(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number,
  ruined: boolean
) {
  const groundY = h * 0.82;
  const baseX = w * 0.26;
  // Korpus
  ctx.fillStyle = '#b98a63';
  ctx.fillRect(baseX - u * 0.1, groundY - h * 0.2, u * 0.28, h * 0.2);
  strokeInk(ctx, sw * 0.9);
  // Wieża wyższa (hejnał)
  const tallH = ruined ? h * 0.3 : h * 0.38;
  ctx.fillStyle = ruined ? '#a08a70' : '#c99a70';
  ctx.fillRect(baseX - u * 0.08, groundY - tallH, u * 0.1, tallH);
  strokeInk(ctx, sw * 0.9);
  // Wieża niższa
  const shortH = h * 0.2;
  ctx.fillStyle = '#bfa07c';
  ctx.fillRect(baseX + u * 0.09, groundY - shortH, u * 0.1, shortH);
  strokeInk(ctx, sw * 0.9);

  if (ruined) {
    // Urwany hełm
    ctx.fillStyle = '#6f7a6a';
    ctx.beginPath();
    ctx.moveTo(baseX - u * 0.08, groundY - tallH);
    ctx.lineTo(baseX - u * 0.03, groundY - tallH - u * 0.03);
    ctx.lineTo(baseX + u * 0.02, groundY - tallH);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, sw * 0.8);
    // Pęknięcia
    ctx.strokeStyle = 'rgba(20,20,20,0.5)';
    ctx.lineWidth = sw * 0.7;
    ctx.beginPath();
    ctx.moveTo(baseX - u * 0.04, groundY - tallH * 0.8);
    ctx.lineTo(baseX - u * 0.01, groundY - tallH * 0.5);
    ctx.lineTo(baseX - u * 0.05, groundY - tallH * 0.25);
    ctx.stroke();
    return;
  }

  // Hełmy (miedziane, zielone)
  const spire = (cx: number, topY: number, bw: number, bh: number) => {
    const grad = ctx.createLinearGradient(cx, topY, cx, topY + bh);
    grad.addColorStop(0, '#7fc7a6');
    grad.addColorStop(1, '#3f8d6d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2, topY + bh);
    ctx.quadraticCurveTo(cx - bw * 0.32, topY + bh * 0.2, cx, topY);
    ctx.quadraticCurveTo(cx + bw * 0.32, topY + bh * 0.2, cx + bw / 2, topY + bh);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, sw * 1.1);
    // Iglica + kula
    ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, topY - u * 0.03);
    ctx.stroke();
    ctx.fillStyle = '#ffd23d';
    ctx.beginPath();
    ctx.arc(cx, topY - u * 0.035, u * 0.008, 0, TAU);
    ctx.fill();
  };
  // Niższa wieża: renesansowa attyka
  ctx.fillStyle = '#7fc7a6';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(baseX + u * 0.095 + i * u * 0.022, groundY - shortH - u * 0.03, u * 0.014, u * 0.03);
  }
  strokeInk(ctx, sw * 0.7);
  spire(baseX - u * 0.03, groundY - tallH - u * 0.055, u * 0.1, u * 0.055);
  // Okienka
  ctx.fillStyle = 'rgba(40,40,50,0.5)';
  for (let r = 0; r < 3; r++) {
    ctx.fillRect(baseX - u * 0.05, groundY - tallH + r * u * 0.06 + u * 0.03, u * 0.03, u * 0.03);
  }
}

/** Sukiennice: podcienia z arkadami. */
function drawSukiennice(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number
) {
  const groundY = h * 0.82;
  const sx = w * 0.44;
  const sw2 = w * 0.42;
  const sh = h * 0.2;
  const top = groundY - sh;

  // Korpus
  ctx.fillStyle = '#e7dcc6';
  ctx.fillRect(sx, top, sw2, sh);
  strokeInk(ctx, sw * 1.1);
  // Attyka: gładki pas z pięcioma pinaklami (czytelne, nie „piła")
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(sx, top - u * 0.03, sw2, u * 0.03);
  strokeInk(ctx, sw);
  for (let i = 0; i < 5; i++) {
    const px = sx + sw2 * (0.1 + i * 0.2);
    ctx.beginPath();
    ctx.moveTo(px - sw2 * 0.022, top - u * 0.03);
    ctx.lineTo(px, top - u * 0.075);
    ctx.lineTo(px + sw2 * 0.022, top - u * 0.03);
    ctx.closePath();
    fillStroke(ctx, '#efe6d2', sw * 0.9);
  }

  // Arkady
  for (let i = 0; i < 6; i++) {
    const ax = sx + sw2 * (0.06 + i * 0.155);
    const aw = sw2 * 0.1;
    const ah = sh * 0.52;
    ctx.fillStyle = '#3c3a33';
    ctx.beginPath();
    ctx.moveTo(ax, groundY);
    ctx.lineTo(ax, groundY - ah);
    ctx.quadraticCurveTo(ax + aw / 2, groundY - ah - aw * 0.5, ax + aw, groundY - ah);
    ctx.lineTo(ax + aw, groundY);
    ctx.closePath();
    fillStroke(ctx, '#3c3a33', sw * 0.8);
  }
  // Pas blendy
  ctx.fillStyle = '#c8b79a';
  ctx.fillRect(sx, top + sh * 0.52, sw2, sh * 0.08);
  strokeInk(ctx, sw * 0.6);
  // Okna piętra
  ctx.fillStyle = 'rgba(50,60,80,0.6)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(sx + sw2 * (0.08 + i * 0.155), top + sh * 0.16, sw2 * 0.07, sh * 0.2);
  }

  // Kramy z pierogami (dwa płotki przed Sukiennicami)
  for (let i = 0; i < 2; i++) {
    const bx = w * (0.06 + i * 0.06);
    const bw = w * 0.05;
    const bh = u * 0.075;
    ctx.fillStyle = '#c96a3a';
    ctx.fillRect(bx, groundY - bh, bw, bh);
    strokeInk(ctx, sw * 0.8);
    // Daszek
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.12, groundY - bh);
    ctx.lineTo(bx + bw * 0.12, groundY - bh);
    ctx.lineTo(bx + bw, groundY - bh - u * 0.028);
    ctx.lineTo(bx + bw * 0.88, groundY - bh - u * 0.028);
    ctx.closePath();
    fillStroke(ctx, i % 2 ? '#ff66a8' : '#ffe600', sw * 0.8);
  }
}

/** Wieża Mariacka — widok od środka: ceglana balustrada, dachy w dole. */
function drawHejnalTower(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number
) {
  // Niebo
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#5fa8e0');
  sky.addColorStop(0.72, '#b4ddf7');
  sky.addColorStop(1, '#dceefb');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Chmury
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(w * (0.2 + i * 0.3), h * (0.12 + i * 0.04), u * 0.11, u * 0.035, 0, 0, TAU);
    ctx.fill();
  }

  // Miasto w dole: kamienice z dachami (wcześniej same trójkąty czytające się
  // jak rząd zębów — zgłoszenie właściciela).
  const roofY = h * 0.62;
  const wallPalette = ['#dcc9a8', '#cdbb9c', '#e4d6bb', '#c6b393'];
  const roofPalette = ['#b4644a', '#8a5c44', '#a8774f', '#9c5a45'];
  for (let i = 0; i < 12; i++) {
    const rw = w * (0.075 + hash(i) * 0.05);
    const rx = (i * w) / 12 - w * 0.02;
    const bodyH = u * (0.07 + hash(i + 11) * 0.07);
    const rh = u * (0.026 + hash(i + 5) * 0.03);
    const baseY = roofY + u * 0.02;
    const wall = wallPalette[i % wallPalette.length];
    const roof = roofPalette[i % roofPalette.length];
    // Bryła kamienicy
    ctx.fillStyle = wall;
    ctx.fillRect(rx, baseY - bodyH, rw, bodyH);
    strokeInk(ctx, sw * 0.55);
    // Okna
    ctx.fillStyle = 'rgba(52, 62, 82, 0.42)';
    for (let f = 0; f < 2; f++) {
      ctx.fillRect(rx + rw * (0.18 + f * 0.46), baseY - bodyH * 0.7, rw * 0.2, bodyH * 0.26);
    }
    // Dach dwuspadowy na bryle
    ctx.beginPath();
    ctx.moveTo(rx - rw * 0.04, baseY - bodyH);
    ctx.lineTo(rx + rw * 0.5, baseY - bodyH - rh);
    ctx.lineTo(rx + rw * 1.04, baseY - bodyH);
    ctx.closePath();
    fillStroke(ctx, roof, sw * 0.7);
    // Komin
    ctx.fillStyle = '#8d7a63';
    ctx.fillRect(rx + rw * 0.62, baseY - bodyH - rh * 0.9, rw * 0.09, rh * 0.85);
    strokeInk(ctx, sw * 0.4);
  }
  ctx.fillStyle = '#cfc3ae';
  ctx.fillRect(0, roofY + u * 0.02, w, h - roofY);
  strokeInk(ctx, sw);
  // Kropki ludzi na dole
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = 'rgba(50,60,80,0.5)';
    ctx.beginPath();
    ctx.arc(w * (0.04 + hash(i * 3.3) * 0.92), roofY + u * (0.05 + hash(i * 5.5) * 0.14), u * 0.01, 0, TAU);
    ctx.fill();
  }

  // Ceglana balustrada wieży (pierwszy plan)
  const parapetY = h * 0.78;
  ctx.fillStyle = '#b4562f';
  ctx.fillRect(0, parapetY, w, h - parapetY);
  strokeInk(ctx, sw * 1.4);
  // Wzór cegieł
  ctx.strokeStyle = 'rgba(80, 34, 16, 0.45)';
  ctx.lineWidth = sw * 0.6;
  // Cegła ~0,25 m: przy u*0.045 (24 px) parapet czytał się jak mur z głazów,
  // a hejnalista stojący za nim wyglądał na olbrzyma. Teraz 13 warstw.
  const bw = u * 0.034;
  const bh = u * 0.016;
  for (let row = 0; row * bh < h - parapetY; row++) {
    const y = parapetY + row * bh;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    for (let x = (row % 2 ? bw * 0.5 : 0); x < w; x += bw) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + bh);
      ctx.stroke();
    }
  }
  // Gzyms
  ctx.fillStyle = '#d8c8a8';
  ctx.fillRect(0, parapetY - u * 0.022, w, u * 0.024);
  strokeInk(ctx, sw);
}

/** Klasztor Monte Cassino 1:1 na Rynku — mury, brama, wieże, słońce LED. */
function drawMontecassino(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  sw: number
) {
  const groundY = h * 0.84;
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#8ec6ea');
  sky.addColorStop(0.7, '#cfe7f7');
  sky.addColorStop(1, '#eee6cf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Słońce LED na dachu (statyczna tarcza — promienie animuje warstwa sceny)
  const sunX = w * 0.5;
  const sunY = h * 0.12;
  const sunR = u * 0.075;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 3);
  sunGlow.addColorStop(0, 'rgba(255, 232, 110, 0.55)');
  sunGlow.addColorStop(1, 'rgba(255, 232, 110, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(sunX - sunR * 3, sunY - sunR * 3, sunR * 6, sunR * 6);
  ctx.fillStyle = '#ffe14a';
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, TAU);
  fillStroke(ctx, '#ffe14a', sw * 1.2);
  // Maszt pod tarczą — słońce stoi na dachu, nie wisi w powietrzu
  const mastBaseY = h * 0.3 + u * 0.03;
  ctx.fillStyle = '#8d98a6';
  ctx.beginPath();
  ctx.roundRect(sunX - u * 0.012, sunY + sunR * 0.9, u * 0.024, mastBaseY - (sunY + sunR * 0.9), u * 0.008);
  fillStroke(ctx, '#8d98a6', sw * 0.9);
  // Podstawa masztu na gzymsie
  ctx.beginPath();
  ctx.roundRect(sunX - u * 0.05, mastBaseY - u * 0.018, u * 0.1, u * 0.018, u * 0.006);
  fillStroke(ctx, '#6d7885', sw * 0.8);
  // Kratownica paneli LED
  ctx.strokeStyle = 'rgba(14,16,20,0.35)';
  ctx.lineWidth = sw * 0.5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(sunX + (sunR * i) / 2.4, sunY - Math.sqrt(Math.max(0, sunR * sunR - ((sunR * i) / 2.4) ** 2)));
    ctx.lineTo(sunX + (sunR * i) / 2.4, sunY + Math.sqrt(Math.max(0, sunR * sunR - ((sunR * i) / 2.4) ** 2)));
    ctx.stroke();
  }

  // Główne mury klasztoru
  const wallTop = h * 0.3;
  const wallH = groundY - wallTop;
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(w * 0.1, wallTop, w * 0.8, wallH);
  strokeInk(ctx, sw * 1.5);
  // Cokół
  ctx.fillStyle = '#d6c9ae';
  ctx.fillRect(w * 0.1, groundY - wallH * 0.16, w * 0.8, wallH * 0.16);
  strokeInk(ctx, sw);
  // Gzyms
  ctx.fillStyle = '#f7f0e0';
  ctx.fillRect(w * 0.08, wallTop - u * 0.012, w * 0.84, u * 0.024);
  strokeInk(ctx, sw);

  // Dwie wieże
  const tower = (tx: number, tw: number, th: number) => {
    ctx.fillStyle = '#f4ecda';
    ctx.fillRect(tx - tw / 2, wallTop - th, tw, th + wallH * 0.2);
    strokeInk(ctx, sw * 1.2);
    // Hełm
    ctx.fillStyle = '#b4644a';
    ctx.beginPath();
    ctx.moveTo(tx - tw * 0.62, wallTop - th);
    ctx.lineTo(tx + tw * 0.62, wallTop - th);
    ctx.lineTo(tx, wallTop - th - tw * 0.75);
    ctx.closePath();
    fillStroke(ctx, '#b4644a', sw * 1.1);
    // Krzyż
    ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 0.9;
    ctx.beginPath();
    ctx.moveTo(tx, wallTop - th - tw * 0.75);
    ctx.lineTo(tx, wallTop - th - tw * 1.15);
    ctx.moveTo(tx - tw * 0.16, wallTop - th - tw * 1.0);
    ctx.lineTo(tx + tw * 0.16, wallTop - th - tw * 1.0);
    ctx.stroke();
    // Okna arkadowe
    for (let r = 0; r < 3; r++) {
      ctx.fillStyle = 'rgba(60, 48, 32, 0.5)';
      ctx.beginPath();
      ctx.moveTo(tx - tw * 0.16, wallTop - th + th * 0.28 + r * th * 0.2);
      ctx.lineTo(tx - tw * 0.16, wallTop - th + th * 0.16 + r * th * 0.2);
      ctx.quadraticCurveTo(tx, wallTop - th + th * 0.06 + r * th * 0.2, tx + tw * 0.16, wallTop - th + th * 0.16 + r * th * 0.2);
      ctx.lineTo(tx + tw * 0.16, wallTop - th + th * 0.28 + r * th * 0.2);
      ctx.closePath();
      ctx.fill();
    }
  };
  tower(w * 0.16, u * 0.1, h * 0.14);
  tower(w * 0.84, u * 0.1, h * 0.14);

  // Wielka brama z arkadą
  const gateW = w * 0.16;
  const gateH = wallH * 0.55;
  ctx.fillStyle = '#3c3126';
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - gateW / 2, groundY);
  ctx.lineTo(w * 0.5 - gateW / 2, groundY - gateH);
  ctx.quadraticCurveTo(w * 0.5, groundY - gateH - gateW * 0.55, w * 0.5 + gateW / 2, groundY - gateH);
  ctx.lineTo(w * 0.5 + gateW / 2, groundY);
  ctx.closePath();
  fillStroke(ctx, '#3c3126', sw * 1.3);
  // Skrzydła wrót: deski, okucia i ćwieki — wcześniej brama była płaskim
  // brązowym łukiem i nie czytała się jako wrota klasztoru.
  const doorTop = groundY - gateH * 0.86;
  const doorW = gateW * 0.72;
  const doorX = w * 0.5 - doorW / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(doorX, groundY);
  ctx.lineTo(doorX, doorTop);
  ctx.quadraticCurveTo(w * 0.5, doorTop - doorW * 0.34, doorX + doorW, doorTop);
  ctx.lineTo(doorX + doorW, groundY);
  ctx.closePath();
  ctx.clip();
  // Deski
  const planks = 6;
  for (let i = 0; i < planks; i++) {
    const px = doorX + (doorW * i) / planks;
    ctx.fillStyle = i % 2 ? '#43362a' : '#3b2f24';
    ctx.fillRect(px, doorTop - doorW * 0.4, doorW / planks + 0.5, groundY - doorTop + doorW * 0.4);
    ctx.strokeStyle = 'rgba(20, 14, 8, 0.55)';
    ctx.lineWidth = sw * 0.6;
    ctx.beginPath();
    ctx.moveTo(px, doorTop - doorW * 0.4);
    ctx.lineTo(px, groundY);
    ctx.stroke();
  }
  // Okucia: dwie poziome sztaby + ćwieki
  ctx.strokeStyle = '#6b6f78';
  ctx.lineWidth = u * 0.014;
  for (const fy of [0.3, 0.66]) {
    const yy = doorTop + (groundY - doorTop) * fy;
    ctx.beginPath();
    ctx.moveTo(doorX, yy);
    ctx.lineTo(doorX + doorW, yy);
    ctx.stroke();
    ctx.fillStyle = '#8d949f';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(doorX + doorW * (0.1 + i * 0.2), yy, u * 0.006, 0, TAU);
      ctx.fill();
    }
  }
  // Szczelina między skrzydłami + cień w głębi u góry
  ctx.fillStyle = 'rgba(10, 8, 6, 0.5)';
  ctx.fillRect(w * 0.5 - u * 0.004, doorTop - doorW * 0.3, u * 0.008, groundY - doorTop + doorW * 0.3);
  const innerShade = ctx.createLinearGradient(0, doorTop - doorW * 0.3, 0, groundY);
  innerShade.addColorStop(0, 'rgba(10, 8, 6, 0.55)');
  innerShade.addColorStop(0.55, 'rgba(10, 8, 6, 0.12)');
  innerShade.addColorStop(1, 'rgba(10, 8, 6, 0)');
  ctx.fillStyle = innerShade;
  ctx.fillRect(doorX, doorTop - doorW * 0.4, doorW, groundY - doorTop + doorW * 0.4);
  // Ciepłe światło w szparze (ktoś w środku pali świece)
  ctx.fillStyle = 'rgba(255, 214, 120, 0.5)';
  ctx.fillRect(w * 0.5 - u * 0.002, doorTop, u * 0.004, groundY - doorTop);
  ctx.restore();
  // Kamienny portal wokół wrót
  ctx.strokeStyle = '#cfc3a9';
  ctx.lineWidth = u * 0.016;
  ctx.beginPath();
  ctx.moveTo(doorX - u * 0.012, groundY);
  ctx.lineTo(doorX - u * 0.012, doorTop);
  ctx.quadraticCurveTo(w * 0.5, doorTop - doorW * 0.42, doorX + doorW + u * 0.012, doorTop);
  ctx.lineTo(doorX + doorW + u * 0.012, groundY);
  ctx.stroke();

  // Uchwyt (kołatka) na lewym skrzydle bramy — Andrzej łapie go w scenie 21.
  const handleX = w * 0.5 - gateW * 0.3;
  const handleY = groundY - gateH * 0.32;
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 1.1;
  ctx.beginPath();
  ctx.arc(handleX, handleY, u * 0.026, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = sw * 0.6;
  ctx.beginPath();
  ctx.arc(handleX, handleY, u * 0.026, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#8a6a1a';
  ctx.beginPath();
  ctx.arc(handleX, handleY - u * 0.028, u * 0.011, 0, TAU);
  ctx.fill();

  // Rząd okien na murze
  for (let i = 0; i < 7; i++) {
    const wx = w * (0.24 + i * 0.087);
    ctx.fillStyle = 'rgba(60, 48, 32, 0.45)';
    ctx.beginPath();
    ctx.moveTo(wx - u * 0.016, wallTop + wallH * 0.24);
    ctx.lineTo(wx - u * 0.016, wallTop + wallH * 0.14);
    ctx.quadraticCurveTo(wx, wallTop + wallH * 0.08, wx + u * 0.016, wallTop + wallH * 0.14);
    ctx.lineTo(wx + u * 0.016, wallTop + wallH * 0.24);
    ctx.closePath();
    ctx.fill();
  }

  // Spoiny kamienne — goła, gładka elewacja czytała się jak karton.
  ctx.strokeStyle = 'rgba(120, 104, 78, 0.18)';
  ctx.lineWidth = sw * 0.7;
  for (let r = 1; r <= 4; r++) {
    const ly = wallTop + (wallH * r) / 5;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, ly);
    ctx.lineTo(w * 0.9, ly);
    ctx.stroke();
  }

  // Drugi rząd okien — niżej i po bokach bramy. Górny rząd chował się za
  // balkonem, więc elewacja była prawie pusta.
  for (let i = 0; i < 8; i++) {
    const wx = w * (0.17 + i * 0.09);
    if (Math.abs(wx - w * 0.5) < w * 0.12) continue;
    const top = wallTop + wallH * 0.46;
    const wh = wallH * 0.13;
    ctx.fillStyle = 'rgba(60, 48, 32, 0.5)';
    ctx.beginPath();
    ctx.moveTo(wx - u * 0.02, top + wh);
    ctx.lineTo(wx - u * 0.02, top + u * 0.02);
    ctx.quadraticCurveTo(wx, top - u * 0.014, wx + u * 0.02, top + u * 0.02);
    ctx.lineTo(wx + u * 0.02, top + wh);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 104, 78, 0.5)';
    ctx.lineWidth = sw * 0.6;
    ctx.stroke();
    // Parapet pod oknem
    ctx.fillStyle = '#e2d7bf';
    ctx.fillRect(wx - u * 0.026, top + wh, u * 0.052, u * 0.012);
  }

  // Bruk placu + kramy z pamiątkami
  ctx.fillStyle = '#cdbfa5';
  ctx.fillRect(0, groundY, w, h - groundY);
  strokeInk(ctx, sw * 1.2);
  ctx.strokeStyle = 'rgba(90, 74, 52, 0.25)';
  ctx.lineWidth = sw * 0.5;
  const step = u * 0.07;
  for (let y = groundY + step * 0.5; y < h; y += step * 0.55) {
    for (let x = -step; x < w + step; x += step) {
      ctx.beginPath();
      ctx.arc(x + ((y / step) % 2 ? step / 2 : 0), y, step * 0.4, Math.PI, TAU);
      ctx.stroke();
    }
  }

  // Lampiony / chorągiewki na murach (na sznurku, żeby czytały się jak girlanda)
  ctx.strokeStyle = INK;
  ctx.lineWidth = sw * 0.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, wallTop + u * 0.028);
  ctx.quadraticCurveTo(w * 0.5, wallTop + u * 0.05, w * 0.84, wallTop + u * 0.028);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const fx = w * (0.2 + i * 0.15);
    const fy = wallTop + u * 0.03;
    ctx.fillStyle = i % 2 ? '#ffe600' : '#ff3d1f';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + u * 0.05, fy);
    ctx.lineTo(fx + u * 0.025, fy + u * 0.035);
    ctx.closePath();
    fillStroke(ctx, i % 2 ? '#ffe600' : '#ff3d1f', sw * 0.7);
  }
}

// ============================================================================
// 2. REKWIZYTY-WKLEJKI (wymienne słoty na własne grafiki właściciela)
// ============================================================================

/**
 * Rysuje rekwizyt w lokalnej przestrzeni `drawProp` (120 jednostek, środek = 0,0).
 * `outline` pochodzi z `drawProp` i sam dokłada białą obwódkę-sticker, gdy trzeba.
 */
export function drawKrakowPropArt(
  ctx: CanvasRenderingContext2D,
  id: BuiltinPropId,
  time: number,
  outline: (lw?: number) => void
): boolean {
  const photo = KRAKOW_PHOTOS[id];
  if (photo) {
    const img = getKrakowPhoto(photo.src);
    if (photoReady(img)) {
      if (photo.kind === 'single') {
        drawPhoto(ctx, img!, 0, 0, 112, -0.08);
      } else if (photo.kind === 'five') {
        drawPhoto(ctx, img!, 0, 0, 84, -0.16);
      } else {
        const silver = getKrakowPhoto('/assets/krakow/moneta-50gr.png');
        if (photoReady(silver)) drawPhoto(ctx, silver!, 20, -8, 52, 0.14);
        drawPhoto(ctx, img!, -8, 10, 80, -0.12);
      }
      return true;
    }
  }

  switch (id) {
    case 'bulka-z-serem': {
      // Bułka (jasna skórka) — półksiężyc
      ctx.beginPath();
      ctx.moveTo(-56, 16);
      ctx.quadraticCurveTo(-60, -34, 0, -40);
      ctx.quadraticCurveTo(60, -34, 56, 16);
      ctx.quadraticCurveTo(0, 34, -56, 16);
      ctx.closePath();
      ctx.fillStyle = '#e7a95a';
      ctx.fill();
      outline(9);
      ctx.fillStyle = '#f6c987';
      ctx.beginPath();
      ctx.moveTo(-42, 6);
      ctx.quadraticCurveTo(-40, -26, 0, -30);
      ctx.quadraticCurveTo(40, -26, 42, 6);
      ctx.closePath();
      ctx.fill();
      // Ser
      ctx.beginPath();
      ctx.moveTo(-44, 8);
      ctx.lineTo(-34, -14);
      ctx.lineTo(34, -14);
      ctx.lineTo(44, 8);
      ctx.closePath();
      ctx.fillStyle = '#ffd23d';
      fillStroke(ctx, '#ffd23d', 8);
      // Dziury w serze
      ctx.fillStyle = '#e0a91a';
      [
        [-18, -3, 5],
        [6, 1, 4],
        [24, -5, 3.4],
      ].forEach(([hx, hy, hr]) => {
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, TAU);
        ctx.fill();
      });
      // Okruszki
      ctx.fillStyle = '#d99b47';
      [
        [-52, 26, 4],
        [50, 24, 3.4],
        [16, 30, 2.8],
      ].forEach(([hx, hy, hr]) => {
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, TAU);
        ctx.fill();
      });
      break;
    }

    case 'monety-2-50': {
      // 50 gr (srebrna, z tyłu)
      ctx.beginPath();
      ctx.arc(32, -8, 27, 0, TAU);
      ctx.fillStyle = '#cdd4dd';
      fillStroke(ctx, '#cdd4dd', 8);
      ctx.beginPath();
      ctx.arc(32, -8, 20, 0, TAU);
      ctx.strokeStyle = '#8d98a6';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#4c5663';
      ctx.font = '900 18px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('50', 32, -12);
      ctx.font = '900 12px "Space Grotesk", sans-serif';
      ctx.fillText('GR', 32, 5);
      // 2 zł (złota, z przodu)
      ctx.beginPath();
      ctx.arc(-18, 10, 34, 0, TAU);
      ctx.fillStyle = '#e8c33c';
      fillStroke(ctx, '#e8c33c', 9);
      ctx.beginPath();
      ctx.arc(-18, 10, 25, 0, TAU);
      ctx.strokeStyle = '#b8922a';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.fillStyle = '#6b5210';
      ctx.font = '900 26px "Space Grotesk", sans-serif';
      ctx.fillText('2', -18, 5);
      ctx.font = '900 15px "Space Grotesk", sans-serif';
      ctx.fillText('ZŁ', -18, 25);
      // Błysk (lekko pulsuje, żeby moneta nie była martwa)
      const glint = 0.55 + 0.45 * Math.sin(time * 3.2);
      ctx.save();
      ctx.globalAlpha = 0.75 * glint;
      ctx.fillStyle = '#fffdf0';
      ctx.beginPath();
      ctx.ellipse(-32, -4, 9, 4.5, -0.7, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'moneta-5zl': {
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, TAU);
      ctx.fillStyle = '#e8c33c';
      fillStroke(ctx, '#e8c33c', 9);
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, TAU);
      ctx.strokeStyle = '#b8922a';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#6b5210';
      ctx.font = '900 34px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('5', 0, 2);
      ctx.font = '900 13px "Space Grotesk", sans-serif';
      ctx.fillText('ZŁ', 0, 26);
      const glint = 0.5 + 0.5 * Math.sin(time * 4);
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.4 * glint;
      ctx.fillStyle = '#fffdf0';
      ctx.beginPath();
      ctx.ellipse(-16, -18, 11, 5, -0.8, 0, TAU);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'puszka-harnas': {
      // Puszka (lekko wgnieciona)
      ctx.beginPath();
      ctx.moveTo(-22, -44);
      ctx.lineTo(22, -44);
      ctx.quadraticCurveTo(25, 0, 20, 44);
      ctx.lineTo(-20, 44);
      ctx.quadraticCurveTo(-26, 0, -22, -44);
      ctx.closePath();
      ctx.fillStyle = '#d9dee6';
      fillStroke(ctx, '#d9dee6', 9);
      // Wgłębienie (puszka po wypiciu)
      ctx.fillStyle = '#aeb6c2';
      ctx.beginPath();
      ctx.ellipse(6, 6, 8, 13, 0.2, 0, TAU);
      ctx.fill();
      // Czerwony pas z napisem
      ctx.fillStyle = '#c8102e';
      ctx.fillRect(-23, -20, 46, 26);
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 4;
      ctx.strokeRect(-23, -20, 46, 26);
      ctx.fillStyle = '#fffdf0';
      ctx.font = '900 12px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HARNAŚ', 0, -7);
      // Górna krawędź + języczek
      ctx.beginPath();
      ctx.ellipse(0, -44, 22, 7, 0, 0, TAU);
      ctx.fillStyle = '#b9c1cc';
      fillStroke(ctx, '#b9c1cc', 7);
      ctx.beginPath();
      ctx.ellipse(-3, -45, 8, 3, -0.25, 0, TAU);
      ctx.fillStyle = '#8f98a4';
      ctx.fill();
      // Odblask
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(-16, -40, 5, 78);
      break;
    }

    case 'odrzutowiec': {
      // Prywatny odrzutowiec (widok z boku, nos w prawo)
      // Skrzydło (za kadłubem)
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(28, 30);
      ctx.lineTo(46, 30);
      ctx.lineTo(20, 2);
      ctx.closePath();
      ctx.fillStyle = '#c3ccd8';
      fillStroke(ctx, '#c3ccd8', 7);
      // Statecznik pionowy
      ctx.beginPath();
      ctx.moveTo(-62, -8);
      ctx.lineTo(-52, -46);
      ctx.lineTo(-34, -44);
      ctx.lineTo(-30, -8);
      ctx.closePath();
      ctx.fillStyle = '#f2f6fb';
      fillStroke(ctx, '#f2f6fb', 8);
      // Kadłub
      ctx.beginPath();
      ctx.moveTo(-66, -6);
      ctx.quadraticCurveTo(-70, -26, -40, -26);
      ctx.lineTo(38, -22);
      ctx.quadraticCurveTo(70, -14, 76, -2);
      ctx.quadraticCurveTo(70, 10, 38, 13);
      ctx.lineTo(-40, 12);
      ctx.quadraticCurveTo(-68, 8, -66, -6);
      ctx.closePath();
      ctx.fillStyle = '#f7fbff';
      fillStroke(ctx, '#f7fbff', 9);
      // Niebieski pas
      ctx.fillStyle = '#1f6feb';
      ctx.beginPath();
      ctx.moveTo(-58, 2);
      ctx.lineTo(66, -2);
      ctx.lineTo(64, 5);
      ctx.lineTo(-58, 8);
      ctx.closePath();
      ctx.fill();
      // Okna
      ctx.fillStyle = '#20304a';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(8 + i * 11, -12, 3.4, 2.8, 0, 0, TAU);
        ctx.fill();
      }
      // Owiewka kokpitu
      ctx.fillStyle = '#20304a';
      ctx.beginPath();
      ctx.moveTo(48, -17);
      ctx.quadraticCurveTo(62, -14, 68, -5);
      ctx.lineTo(58, -4);
      ctx.closePath();
      ctx.fill();
      // Silnik pod skrzydłem
      ctx.beginPath();
      ctx.roundRect(2, 14, 26, 12, 6);
      ctx.fillStyle = '#d5dde7';
      fillStroke(ctx, '#d5dde7', 6);
      // Podwozie
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(30, 13);
      ctx.lineTo(30, 24);
      ctx.moveTo(-30, 12);
      ctx.lineTo(-30, 24);
      ctx.stroke();
      ctx.fillStyle = '#2b2f38';
      ctx.beginPath();
      ctx.arc(30, 26, 5, 0, TAU);
      ctx.arc(-30, 26, 5, 0, TAU);
      ctx.fill();
      // Światło pozycyjne (mruga)
      ctx.fillStyle = Math.sin(time * 6) > 0 ? '#ff3d1f' : '#6b1a0d';
      ctx.beginPath();
      ctx.arc(74, -2, 3.4, 0, TAU);
      ctx.fill();
      break;
    }

    case 'pergamin-plan': {
      // Zwój z planami
      ctx.beginPath();
      ctx.roundRect(-44, -34, 88, 68, 6);
      ctx.fillStyle = '#f2e3c0';
      fillStroke(ctx, '#f2e3c0', 8);
      // Zwoje po bokach
      [-44, 44].forEach((rx) => {
        ctx.beginPath();
        ctx.roundRect(rx - 7, -40, 14, 80, 7);
        ctx.fillStyle = '#e0caa0';
        fillStroke(ctx, '#e0caa0', 7);
      });
      // Niebieskie linie planu
      ctx.strokeStyle = '#2f6fb5';
      ctx.lineWidth = 2.6;
      for (let r = 0; r < 4; r++) {
        ctx.beginPath();
        ctx.moveTo(-26, -20 + r * 13);
        ctx.lineTo(24, -20 + r * 13);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-26, -22);
      ctx.lineTo(-26, 22);
      ctx.moveTo(24, -22);
      ctx.lineTo(24, 22);
      ctx.stroke();
      // Pieczęć
      ctx.beginPath();
      ctx.arc(18, 14, 9, 0, TAU);
      ctx.fillStyle = '#c8102e';
      fillStroke(ctx, '#c8102e', 5);
      break;
    }

    case 'papiery-trening': {
      // Trzy kartki z planem treningowym (X / O)
      const sheets: Array<[number, number, number]> = [
        [-16, 6, -0.22],
        [4, -2, 0.06],
        [18, 10, 0.2],
      ];
      sheets.forEach(([sx, sy, rot], idx) => {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.roundRect(-24, -30, 48, 62, 3);
        ctx.fillStyle = idx === 2 ? '#fdfbf2' : '#f4f2e8';
        fillStroke(ctx, idx === 2 ? '#fdfbf2' : '#f4f2e8', 6);
        ctx.strokeStyle = '#1f6feb';
        ctx.lineWidth = 2.2;
        for (let r = 0; r < 3; r++) {
          ctx.beginPath();
          ctx.moveTo(-17, -18 + r * 14);
          ctx.lineTo(17, -18 + r * 14);
          ctx.stroke();
        }
        // X i O jak w playbooku
        ctx.strokeStyle = '#c8102e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-14, 14);
        ctx.lineTo(-6, 22);
        ctx.moveTo(-6, 14);
        ctx.lineTo(-14, 22);
        ctx.stroke();
        ctx.strokeStyle = '#1f6feb';
        ctx.beginPath();
        ctx.arc(6, 18, 5, 0, TAU);
        ctx.stroke();
        ctx.restore();
      });
      // Spinacz
      ctx.strokeStyle = '#8d98a6';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(-26, -30);
      ctx.lineTo(-26, -14);
      ctx.stroke();
      break;
    }

    case 'zbroja': {
      // Rycerska zbroja na stojaku
      // Stojak
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, 70);
      ctx.lineTo(0, -20);
      ctx.moveTo(-26, 70);
      ctx.lineTo(26, 70);
      ctx.stroke();
      // Napierśnik
      ctx.beginPath();
      ctx.moveTo(-32, -18);
      ctx.quadraticCurveTo(0, -30, 32, -18);
      ctx.lineTo(26, 30);
      ctx.quadraticCurveTo(0, 44, -26, 30);
      ctx.closePath();
      ctx.fillStyle = '#c8d2de';
      fillStroke(ctx, '#c8d2de', 9);
      // Krzyż na piersi
      ctx.fillStyle = '#c8102e';
      ctx.fillRect(-5, -14, 10, 40);
      ctx.fillRect(-18, -4, 36, 10);
      // Naramienniki. Kontur 8 przy elipsie 12×16 zjadał cały kształt i na
      // ramionach zostawały czarne „opony” z jasnym otworem — dlatego pads
      // są większe, a kreska cieńsza niż na napierśniku.
      [-40, 40].forEach((px) => {
        ctx.beginPath();
        ctx.ellipse(px, -16, 16, 20, px < 0 ? 0.26 : -0.26, 0, TAU);
        ctx.fillStyle = '#b6c2d0';
        fillStroke(ctx, '#b6c2d0', 5);
        // Nit na szczycie — naramiennik ma czytać się jako blacha.
        ctx.beginPath();
        ctx.arc(px, -26, 2.6, 0, TAU);
        ctx.fillStyle = '#7d8794';
        ctx.fill();
      });
      // Rękawice
      [-40, 40].forEach((px) => {
        ctx.beginPath();
        ctx.roundRect(px - 11, 6, 22, 22, 8);
        ctx.fillStyle = '#c8d2de';
        fillStroke(ctx, '#c8d2de', 5);
      });
      // Szyjka (żeby hełm nie wisiał nad napierśnikiem) — pod hełmem, inaczej
      // jej jasny prostokąt zasłaniał przyłbicę i wracał „ceglany” efekt.
      ctx.beginPath();
      ctx.roundRect(-14, -30, 28, 18, 6);
      fillStroke(ctx, '#9aa6b4', 5);
      // Hełm z przyłbicą
      ctx.beginPath();
      ctx.moveTo(-24, -34);
      ctx.quadraticCurveTo(0, -62, 24, -34);
      ctx.lineTo(22, -22);
      ctx.quadraticCurveTo(0, -12, -22, -22);
      ctx.closePath();
      ctx.fillStyle = '#d7e0ea';
      fillStroke(ctx, '#d7e0ea', 7);
      // Przyłbica: ciemna maska na całą szerokość hełmu plus czerwony wizjer.
      // Wcześniej był tylko jasnoszary prostokąt w czarnej masie i czytał się
      // jak cegła przyklejona do twarzy.
      ctx.beginPath();
      ctx.roundRect(-17, -38, 34, 18, 6);
      ctx.fillStyle = '#1b1f29';
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-13, -32, 26, 4.5, 2.2);
      ctx.fillStyle = '#ff3d1f';
      ctx.fill();
      // Pióropusz
      ctx.fillStyle = '#c8102e';
      ctx.beginPath();
      // Pióropusz zaczepiony niżej (-46 zamiast -58): szczyt hełmu wypada na
      // ok. -48, więc kita wisiała nad kopułą i czytała się jak osobny liść.
      ctx.moveTo(-2, -46);
      ctx.quadraticCurveTo(26, -74, 16, -96);
      ctx.quadraticCurveTo(-8, -78, -10, -46);
      ctx.closePath();
      fillStroke(ctx, '#c8102e', 7);
      break;
    }

    case 'lampy-led': {
      // Belka z trzema lampami LED i wiązkami światła
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-52, -26);
      ctx.lineTo(52, -26);
      ctx.stroke();
      // Wiązki
      [-40, 0, 40].forEach((lx, i) => {
        const flicker = 0.7 + 0.3 * Math.sin(time * 5 + i * 1.3);
        const beam = ctx.createLinearGradient(lx, -26, lx, 46);
        beam.addColorStop(0, `rgba(255, 236, 140, ${0.55 * flicker})`);
        beam.addColorStop(1, 'rgba(255, 236, 140, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(lx - 12, -26);
        ctx.lineTo(lx + 12, -26);
        ctx.lineTo(lx + 30, 48);
        ctx.lineTo(lx - 30, 48);
        ctx.closePath();
        ctx.fill();
        // Obudowa lampy
        ctx.beginPath();
        ctx.roundRect(lx - 15, -44, 30, 20, 6);
        ctx.fillStyle = '#2b3140';
        fillStroke(ctx, '#2b3140', 7);
        // Soczewka
        ctx.beginPath();
        ctx.ellipse(lx, -26, 11, 5, 0, 0, TAU);
        ctx.fillStyle = flicker > 0.85 ? '#fffbe0' : '#ffe14a';
        fillStroke(ctx, flicker > 0.85 ? '#fffbe0' : '#ffe14a', 5);
      });
      break;
    }

    case 'trabka': {
      // Trąbka hejnalisty: czara po prawej, wentyle, ustnik po lewej.
      ctx.save();
      ctx.translate(-6, 0);
      // Rura
      ctx.beginPath();
      ctx.moveTo(-46, -3);
      ctx.lineTo(20, -8);
      ctx.lineTo(20, 4);
      ctx.lineTo(-46, 9);
      ctx.closePath();
      fillStroke(ctx, '#e8c33c', 8);
      // Czara
      ctx.beginPath();
      ctx.moveTo(20, -12);
      ctx.quadraticCurveTo(52, -26, 60, -20);
      ctx.quadraticCurveTo(56, 0, 60, 20);
      ctx.quadraticCurveTo(52, 26, 20, 12);
      ctx.closePath();
      fillStroke(ctx, '#f2d24f', 9);
      // Cień w czarze
      ctx.beginPath();
      ctx.ellipse(52, 0, 8, 15, 0, 0, TAU);
      ctx.fillStyle = '#c9a227';
      ctx.fill();
      // Wentyle
      [-14, -2, 10].forEach((vx, i) => {
        ctx.beginPath();
        ctx.roundRect(vx - 4, -22 - i * 3, 8, 16, 3);
        fillStroke(ctx, '#d9dee6', 6);
      });
      // Ustnik
      ctx.beginPath();
      ctx.roundRect(-64, -7, 20, 10, 4);
      fillStroke(ctx, '#c8d2de', 6);
      // Odblask
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-30, -4);
      ctx.lineTo(14, -7);
      ctx.stroke();
      ctx.restore();
      break;
    }

    default:
      return false;
  }
  return true;
}

/** Metryki nowych rekwizytów — wkładane do `PROP_METRICS` w `drawScene.ts`. */
export const KRAKOW_PROP_METRICS = {
  'bulka-z-serem': { bottomY: 34, shadowRx: 58, gripX: 0, gripY: 18, badgeR: 86 },
  'monety-2-50': { bottomY: 44, shadowRx: 56, gripX: 0, gripY: 18, badgeR: 82 },
  'moneta-5zl': { bottomY: 40, shadowRx: 46, gripX: 0, gripY: 16, badgeR: 78 },
  'puszka-harnas': { bottomY: 46, shadowRx: 28, gripX: 0, gripY: 0, badgeR: 76 },
  'odrzutowiec': { bottomY: 30, shadowRx: 92, gripX: 0, gripY: 0, badgeR: 104 },
  'pergamin-plan': { bottomY: 40, shadowRx: 52, gripX: -44, gripY: 0, badgeR: 84 },
  'papiery-trening': { bottomY: 34, shadowRx: 34, gripX: 0, gripY: 0, badgeR: 80 },
  'zbroja': { bottomY: 70, shadowRx: 54, gripX: 0, gripY: 0, badgeR: 92 },
  'lampy-led': { bottomY: 48, shadowRx: 62, gripX: 0, gripY: 0, badgeR: 88 },
  trabka: { bottomY: 22, shadowRx: 58, gripX: 6, gripY: 0, badgeR: 82 },
} as const;

// ============================================================================
// 3. ANIMACJA SCEN (warstwy: za obsadą i przed obsadą)
// ============================================================================

/** Czy to ujęcie odcinka krakowskiego (decyduje o uruchomieniu warstw sceny)? */
export function isKrakowScene(scene: Scene): boolean {
  return scene.id.startsWith('krakow-');
}

/** Warstwa ZA obsadą: budynki, automat, odrzutowiec, wyrastający klasztor, słońce LED. */
export function drawKrakowSetBack(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  w: number,
  h: number,
  time: number,
  dur: number
) {
  if (!isKrakowScene(scene)) return;
  const u = Math.min(w, h);
  const t = clamp01(time / Math.max(0.4, dur));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (scene.id) {
    // S3 — zbliżenie na kieszeń i dwie monety (2 zł + 50 gr).
    case 'krakow-03-kieszen':
      // Ręka i kieszeń muszą leżeć PRZED Andrzejem — inaczej dłoń znika za nim.
      break;
    // S5 — Andrzej podchodzi do jednorękiego bandyty.
    case 'krakow-05-podchodzi':
      drawSlotMachine(ctx, w, h, u, time, t, {
        ...krakowSlotLayout(w, h),
        mode: 'insert',
        dim: 1,
      });
      break;
    // S6 — szarpnięcie wajchą; automat podskakuje (hop siedzi w drawSlotMachine).
    case 'krakow-06-wajcha':
      drawSlotMachine(ctx, w, h, u, time, t, { ...krakowSlotLayout(w, h), mode: 'pull' });
      break;
    // S7a — wolne pchnięcie kamery: automat rośnie, kadr kończy na cytrynach.
    case 'krakow-07a-cytryny':
      // Automat stoi nieruchomo — najazd robi kamera (`krakow-07a-cytryny`
      // w drawScene). Wcześniej skalował się sam automat i Andrzej z niego
      // „uciekał” (zgłoszenie właściciela).
      drawSlotMachine(ctx, w, h, u, time, t, { ...krakowSlotLayout(w, h), mode: 'land' });
      break;
    // S7b — Andrzej gapi się w PUSTY ekran (bez komunikatu).
    case 'krakow-07b-wryty':
      drawSlotMachine(ctx, w, h, u, time, t, {
        // To samo miejsce co w 6 i 7a — bohater nie „teleportuje się” między ujęciami.
        ...krakowSlotLayout(w, h),
        mode: 'lost',
        dim: 0.92,
        screen: 'blank',
      });
      break;
    // S10 — prywatny odrzutowiec ląduje na Rynku.
    case 'krakow-10-ladowanie':
      drawPigeonsScatter(ctx, w, h, u, t, time);
      drawLandingJet(ctx, w, h, u, time, t);
      break;
    // S11 — najpierw schody, potem kamera podjeżdża do twarzy LeBrona.
    case 'krakow-11-lebron':
      drawJet(ctx, w, h, u, {
        cx: 0.38,
        baseY: 0.82,
        scale: lerp(1.45, 1.75, easeOut(t)),
        stairs: easeOut(lerp01(t, 0, 0.4)),
        doorOpen: 1,
        time,
        gear: true,
      });
      break;
    // S12 — LeBron schodzi po czerwonym dywanie i krzywi się na Rynek.
    case 'krakow-12-rynek-bida':
      drawJet(ctx, w, h, u, { cx: 0.24, baseY: 0.82, scale: 1.6, stairs: 1, doorOpen: 1, time, gear: true });
      drawRedCarpet(ctx, w, h, u, time, t);
      break;
    // S13 — busy ekip wyburzeniowych czekają pod odrzutowcem.
    case 'krakow-13-ekipy':
      drawJet(ctx, w, h, u, { cx: 0.18, baseY: 0.82, scale: 0.72, stairs: 1, doorOpen: 0.6, time, gear: true });
      // Dziesięć ekip zjeżdża w TLE, za LeBronem — nie przed kadrem.
      drawCrewFleet(ctx, w, h, u, time, t, { arriving: true });
      break;
    // S15 — wieża hejnalisty łamie się pod nim, a z gruzów wyrasta replika 1:1.
    case 'krakow-15-budowa':
      drawBelfryCollapse(ctx, w, h, u, t);
      drawMonasteryRise(ctx, w, h, u, easeInOut(lerp01(t, 0.3, 0.92)), time);
      break;
    // S16 — lampy LED zapalają się dopiero na „słońcem z lamp ledowych”.
    case 'krakow-16-zbroja':
      drawLedRig(ctx, w, h, u, time, easeOut(lerp01(t, 0.6, 0.86)));
      break;
    case 'krakow-18-patron':
      drawLedBeams(ctx, w, h, u, time);
      break;
    // S21–S22 — Andrzej wrzeszczy spod bramy, LeBron stoi na murze NAD nim.
    case 'krakow-21-brama':
    case 'krakow-22-pieciozlotowka':
      drawLedBeams(ctx, w, h, u, time);
      drawGateBalcony(ctx, w, h, u, time);
      break;
    // S23 — kadr pęka na pół: złota „po” i zimna „przed”.
    case 'krakow-23-final':
      drawSplitPanels(ctx, w, h, u, time);
      break;
    default:
      break;
  }

  ctx.restore();
}

/** Warstwa PRZED obsadą: monety, puszka, kurz, gołębie, papiery, nuty, moneta, błyski. */
export function drawKrakowSetFront(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  w: number,
  h: number,
  time: number,
  dur: number
) {
  if (!isKrakowScene(scene)) return;
  const u = Math.min(w, h);
  const t = clamp01(time / Math.max(0.4, dur));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (scene.id) {
    // Karty narratora: kurz w świetle studyjnym, żeby żadna klatka nie stała jak slajd.
    case 'krakow-01-piatek':
    case 'krakow-04-bulka':
    case 'krakow-16-zbroja':
    case 'krakow-17-paker':
      drawAmbientMotes(ctx, w, h, u, time, 0.5);
      break;
    // S8 — monety w kadrze muszą żyć: błyski + kurz (kadr stał 118 klatek).
    case 'krakow-08-honor':
      drawAmbientMotes(ctx, w, h, u, time, 0.5);
      drawSparkles(ctx, w, h, u, time);
      break;
    // S7b — „stoi jak wryty”: migoczący martwy ekran + kurz w świetle lamp.
    case 'krakow-07b-wryty':
      drawAmbientMotes(ctx, w, h, u, time, 0.45, 1.2);
      break;
    // S19 — krótka karta narratora: kurz musi być gęstszy, żeby kadr żył.
    case 'krakow-19-andrzej':
      drawAmbientMotes(ctx, w, h, u, time, 0.55, 1.7);
      break;
    // S3 — dłoń bohatera (rysowana RAZEM z jego ciałem w drawScene) nurkuje
    // w kieszeni i wyciąga dwie prawdziwe monety. Tutaj tylko błyski.
    case 'krakow-03-kieszen':
      drawSparkles(ctx, w, h, u, time);
      break;
    // S6 — ramię rysuje drawCharacter (handTargetOverride) i dochodzi do gałki;
    // tutaj dokładamy tylko pięść na gałce (ten sam punkt co ramię).
    // Scena 6: pięść na gałce rysuje drawCharacter (handTargetOverride).
    // Doklejona tutaj druga dłoń w innym odcieniu skóry była „trzecią ręką”.
    // S7a — błysk automatu i komunikat „Spróbuj ponownie, frajerze”.
    case 'krakow-07a-cytryny':
      drawWinFlash(ctx, w, h, u, time, t);
      break;
    // S7b — dym w kasynie, żeby zbliżenie na Andrzeja żyło.
    case 'krakow-07b-wryty':
      drawAmbientMotes(ctx, w, h, u, time, 0.4, 1.2);
      drawCasinoSmoke(ctx, w, h, u, time);
      break;
    // S9 — kopnięta puszka po HARNAŚIU leci przez kadr.
    case 'krakow-09-wyjscie':
      drawCanFlight(ctx, w, h, u, t, scene.bgZoom ?? 1);
      break;
    // S10 — gołębie i podmuch od lądującego odrzutowca.
    case 'krakow-10-ladowanie':
      // Gołębie rysujemy w warstwie scenografii, PRZED samolotem — w warstwie
      // przedniej siedziały na kadłubie jak naklejki.
      drawDustRing(ctx, w, h, u, t);
      break;
    // S11 — kurz i opary paliwa przy schodach.
    case 'krakow-11-lebron':
      drawAmbientMotes(ctx, w, h, u, time, 0.3, 1.35);
      break;
    // S12 — papiery z treningów lecą na bruk.
    case 'krakow-12-rynek-bida':
      drawFallingPapers(ctx, w, h, u, t, time);
      break;
    // S13 — plunięcie w dłonie, busy i kurz.
    case 'krakow-13-ekipy':
      // Plunięcie w dłonie niesie twarz i gest LeBrona — krople rysowane na
      // twarzy wychodziły jak blizny, więc scenę trzymają busy i kurz.
      drawDustRing(ctx, w, h, u, Math.min(1, t * 1.4));
      break;
    // S14 — hejnał urywa się w połowie, na Rynek lecą odłamki.
    case 'krakow-14-hejnal':
      drawHejnalNotes(ctx, w, h, u, time, t);
      drawTowerRuin(ctx, w, h, u, time, t);
      drawDebris(ctx, w, h, u, time, t);
      drawBuildDust(ctx, w, h, u, time, t);
      // Wcześniej stały tu busy ekip przyklejone do parapetu wieży — w kadrze
      // z hejnalistą czytało się to jak auta wielkości człowieka na murze.
      break;
    // S15 — kurz budowy.
    case 'krakow-15-budowa':
      drawBuildDust(ctx, w, h, u, time, t);
      break;
    case 'krakow-18-patron':
      drawGoldChain(ctx, w, h, u, time, w * 0.5, h * 0.585, u * 0.085);
      drawBirds(ctx, w, h, u, time, t);
      break;
    // S20 — Andrzej łapie rurę przy hamowaniu autobusu.
    case 'krakow-20-autobus':
      drawBusStrap(ctx, w, h, u, time);
      break;
    // S21 — kurz spod murów + złoty łańcuch patrona + dłoń na uchwycie bramy.
    case 'krakow-21-brama':
      drawAmbientMotes(ctx, w, h, u, time, 0.34, 1.15);
      drawGoldChain(ctx, w, h, u, time, w * 0.56, h * 0.31, u * 0.052);
      drawGateGrip(ctx, w, h, u, time);
      break;
    // S22 — złota pięciozłotówka leci z murów.
    case 'krakow-22-pieciozlotowka':
      drawGoldChain(ctx, w, h, u, time, w * 0.52, h * 0.31, u * 0.052);
      drawCoinToss(ctx, w, h, u, t);
      break;
    // S23 — finał: błyski + tabliczka „ZASTĘPCA”. Andrzej (po prawej) dalej
    // dusi się pięciozłotówką od LeBrona — gulka w gardle zostaje do końca.
    case 'krakow-23-final':
      drawSparkles(ctx, w, h, u, time);
      drawCoinChoke(ctx, u, w * 0.832, h * 0.616, u * 0.021, time + 1.7, 1, w * 0.84);
      drawDeputyPlaque(ctx, w, h, u, time);
      break;
    default:
      break;
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 3a. JEDNORĘKI BANDYTA (bębny, wajcha, ekran, cytryny)
// ---------------------------------------------------------------------------

type SlotMode = 'insert' | 'pull' | 'land' | 'lost';

function drawSlotMachine(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  time: number,
  t: number,
  opts: {
    cx: number;
    baseY: number;
    scale: number;
    mode: SlotMode;
    dim?: number;
    /** `blank` = ekran bez komunikatu (Andrzej gapi się w pusty ekran). */
    screen?: 'text' | 'blank';
  }
) {
  const cw = u * 0.34 * opts.scale;
  const ch = cw * 1.72;
  const cx = w * opts.cx;
  const baseY = h * opts.baseY;
  const topY = baseY - ch;

  ctx.save();
  ctx.globalAlpha = opts.dim ?? 1;
  // Cień pod automatem
  ctx.fillStyle = 'rgba(8, 6, 12, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + ch * 0.02, cw * 0.62, cw * 0.1, 0, 0, TAU);
  ctx.fill();

  // Podskok automatu: Andrzej szarpie wajchę tak mocno, że maszyna odrywa się
  // od podłogi (a cień zostaje na ziemi).
  if (opts.mode === 'pull') {
    const hop = Math.sin(clamp01((t - 0.32) / 0.2) * Math.PI) * ch * 0.06;
    if (hop > 0.4) ctx.translate(0, -hop);
  }

  // Korpus
  ctx.beginPath();
  ctx.roundRect(cx - cw / 2, topY, cw, ch, cw * 0.08);
  ctx.fillStyle = '#2a1b3d';
  ctx.fill();
  strokeInk(ctx, Math.max(5, cw * 0.022));

  // Panel górny (markiza)
  const marqH = ch * 0.17;
  ctx.beginPath();
  ctx.roundRect(cx - cw * 0.46, topY + ch * 0.03, cw * 0.92, marqH, cw * 0.05);
  ctx.fillStyle = '#ff3d9a';
  fillStroke(ctx, '#ff3d9a', Math.max(4, cw * 0.018));
  ctx.fillStyle = '#fffdf0';
  ctx.font = `900 ${Math.round(cw * 0.14)}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Na automacie nie powtarzamy neonu z tła (dwa razy „KASYNO” w jednym kadrze
  // czytało się jak błąd) — markiza to klasyczne „777”.
  ctx.fillText('7 7 7', cx, topY + ch * 0.03 + marqH * 0.52);

  // Żarówki wokół markizy (mrugają)
  const bulbs = 7;
  for (let i = 0; i < bulbs; i++) {
    const bx = cx - cw * 0.42 + (cw * 0.84 * i) / (bulbs - 1);
    const on = Math.sin(time * 8 - i * 0.8) > -0.1;
    ctx.beginPath();
    ctx.arc(bx, topY + ch * 0.035, cw * 0.016, 0, TAU);
    ctx.fillStyle = on ? '#ffe14a' : '#6b5a1a';
    ctx.fill();
  }

  // Okno bębnów
  const reelY = topY + ch * 0.24;
  const reelH = ch * 0.3;
  const reelW = cw * 0.86;
  const reelX = cx - reelW / 2;
  ctx.beginPath();
  ctx.roundRect(reelX, reelY, reelW, reelH, cw * 0.04);
  ctx.fillStyle = '#0d0a14';
  fillStroke(ctx, '#0d0a14', Math.max(4, cw * 0.016));

  const stops = [0.18, 0.34, 0.5];
  for (let i = 0; i < 3; i++) {
    const rw = (reelW * 0.92) / 3;
    const rx = reelX + reelW * 0.04 + i * rw;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rx + rw * 0.05, reelY + reelH * 0.04, rw * 0.9, reelH * 0.92, cw * 0.02);
    ctx.clip();
    ctx.fillStyle = '#f7f1e0';
    ctx.fillRect(rx, reelY, rw, reelH);

    let symbol: ReelSymbol = 'lemon';
    let spinSpeed = 0;
    let bounce = 0;
    if (opts.mode === 'land') {
      const stopped = t >= stops[i];
      if (!stopped) {
        spinSpeed = lerp(1.15, 0.35, clamp01(t / stops[i]));
      } else {
        bounce = Math.exp(-(t - stops[i]) * 18) * 0.12;
      }
      symbol = 'lemon';
    } else if (opts.mode === 'pull') {
      spinSpeed = 1.1;
      symbol = 'seven';
    } else if (opts.mode === 'lost') {
      symbol = 'lemon';
    } else {
      symbol = i === 1 ? 'cherry' : 'lemon';
    }

    const cy = reelY + reelH / 2;
    if (spinSpeed > 0.02) {
      // Rozmyty „szpul” symboli — ruch jest prawdziwy, liczony z czasu
      const offset = ((time * spinSpeed * 2.6) % 1) * reelH;
      const kinds: ReelSymbol[] = ['lemon', 'cherry', 'seven', 'bell'];
      for (let k = -3; k <= 3; k++) {
        const sy = cy + k * reelH * 0.62 + offset * 0.62;
        ctx.save();
        ctx.globalAlpha = 0.75 - Math.abs(k) * 0.16;
        drawReelSymbol(ctx, kinds[(k + 8) % kinds.length], rx + rw / 2, sy, reelH * 0.28);
        ctx.restore();
      }
      // Paski ruchu
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let b = 0; b < 4; b++) {
        const by = reelY + ((time * spinSpeed * 900 + b * reelH * 0.28) % reelH);
        ctx.fillRect(rx, by, rw, reelH * 0.03);
      }
    } else {
      const pop = 1 + bounce;
      ctx.save();
      ctx.translate(rx + rw / 2, cy);
      ctx.scale(pop, pop);
      drawReelSymbol(ctx, symbol, 0, 0, reelH * 0.3);
      ctx.restore();
      // Linia wygranej
      ctx.strokeStyle = 'rgba(255, 61, 154, 0.5)';
      ctx.lineWidth = Math.max(2, cw * 0.008);
      ctx.beginPath();
      ctx.moveTo(rx, cy);
      ctx.lineTo(rx + rw, cy);
      ctx.stroke();
    }
    ctx.restore();
    // Ramka bębna
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, cw * 0.012);
    ctx.strokeRect(rx + rw * 0.05, reelY + reelH * 0.04, rw * 0.9, reelH * 0.92);
  }

  // Ekran
  const sY = reelY + reelH + ch * 0.035;
  const sH = ch * 0.135;
  ctx.beginPath();
  ctx.roundRect(cx - cw * 0.43, sY, cw * 0.86, sH, cw * 0.02);
  ctx.fillStyle = '#101820';
  fillStroke(ctx, '#101820', Math.max(3, cw * 0.014));
  const blankScreen = opts.screen === 'blank';
  if (blankScreen) {
    // Pusty ekran: zero komunikatu, tylko martwe migotanie świecącej matrycy.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - cw * 0.43, sY, cw * 0.86, sH, cw * 0.02);
    ctx.clip();
    ctx.fillStyle = 'rgba(125, 255, 176, 0.12)';
    const scanY = sY + ((time * 0.35) % 1) * sH;
    ctx.fillRect(cx - cw * 0.43, scanY, cw * 0.86, sH * 0.12);
    ctx.fillStyle = 'rgba(125, 255, 176, 0.26)';
    for (let i = 0; i < 9; i++) {
      const len = cw * (0.04 + hash(i * 2.7) * 0.16);
      const px = cx - cw * 0.4 + ((time * (0.05 + hash(i) * 0.08) + hash(i * 5.1)) % 1) * cw * 0.7;
      ctx.fillRect(px, sY + sH * (0.16 + i * 0.09), len, Math.max(1, sH * 0.035));
    }
    ctx.restore();
  } else {
    const screenText =
      opts.mode === 'land'
        ? t > 0.55
          ? ['SPRÓBUJ PONOWNIE,', 'FRAJERZE']
          : ['WYGRANA:', '0,00 ZŁ']
        : opts.mode === 'lost'
          ? ['SPRÓBUJ PONOWNIE,', 'FRAJERZE']
          : opts.mode === 'pull'
            ? ['KRĘĆ!', '...']
            : ['WKŁAD:', '2,50 ZŁ'];
    ctx.fillStyle = opts.mode === 'land' && t > 0.55 ? '#ff5c5c' : '#7dffb0';
    // Komunikat musi się zmieścić w ekranie — inaczej wychodził poza obudowę.
    let fs = cw * 0.062;
    const maxTextW = cw * 0.78;
    for (let guard = 0; guard < 14; guard++) {
      ctx.font = `900 ${Math.max(6, Math.round(fs))}px "Space Grotesk", sans-serif`;
      const widest = Math.max(ctx.measureText(screenText[0]).width, ctx.measureText(screenText[1]).width);
      if (widest <= maxTextW) break;
      fs *= 0.92;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(screenText[0], cx, sY + sH * 0.32, maxTextW);
    ctx.fillText(screenText[1], cx, sY + sH * 0.74, maxTextW);
  }

  // Otwór na monetę
  const slotY = sY + sH + ch * 0.03;
  ctx.fillStyle = '#0b0812';
  rr(ctx, cx - cw * 0.06, slotY, cw * 0.12, ch * 0.012, cw * 0.006);
  ctx.fill();
  strokeInk(ctx, Math.max(2, cw * 0.008));

  // Tacka na monety
  const trayY = slotY + ch * 0.05;
  ctx.beginPath();
  ctx.roundRect(cx - cw * 0.35, trayY, cw * 0.7, ch * 0.1, cw * 0.03);
  ctx.fillStyle = '#1b1327';
  fillStroke(ctx, '#1b1327', Math.max(3, cw * 0.014));
  ctx.beginPath();
  ctx.moveTo(cx - cw * 0.3, trayY + ch * 0.02);
  ctx.lineTo(cx + cw * 0.3, trayY + ch * 0.02);
  ctx.lineTo(cx + cw * 0.24, trayY + ch * 0.06);
  ctx.lineTo(cx - cw * 0.24, trayY + ch * 0.06);
  ctx.closePath();
  ctx.fillStyle = '#2c2140';
  ctx.fill();

  // Wajcha
  const leverX = cx + cw * 0.5;
  let leverAngle = -0.28;
  if (opts.mode === 'pull') {
    const pullDown = easeOut(lerp01(t, 0.16, 0.4));
    const springBack = easeInOut(lerp01(t, 0.62, 0.92));
    leverAngle = lerp(-0.28, 1.15, pullDown) - lerp(0, 1.43, springBack);
  } else if (opts.mode === 'land') {
    leverAngle = 1.1 - 1.38 * easeInOut(lerp01(t, 0.02, 0.2));
  }
  // Ramię wajchy krótsze, a zawias niżej — gałka musi wypadać na wysokości
  // barku gracza, nie nad jego kapeluszem (inaczej ręka rysuje się przez twarz).
  const armLen = ch * 0.12;
  ctx.save();
  ctx.translate(leverX, baseY - ch * 0.24);
  ctx.rotate(leverAngle);
  ctx.strokeStyle = INK;
  ctx.lineWidth = cw * 0.075;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -armLen);
  ctx.stroke();
  ctx.strokeStyle = '#d9dee6';
  ctx.lineWidth = cw * 0.042;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -armLen);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -armLen - cw * 0.02, cw * 0.058, 0, TAU);
  ctx.fillStyle = '#ff2f2f';
  fillStroke(ctx, '#ff2f2f', cw * 0.02);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(-cw * 0.018, -armLen - cw * 0.035, cw * 0.016, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Zawias wajchy
  ctx.beginPath();
  ctx.arc(leverX, baseY - ch * 0.24, cw * 0.042, 0, TAU);
  ctx.fillStyle = '#8d98a6';
  fillStroke(ctx, '#8d98a6', cw * 0.016);
  ctx.restore();
}

type ReelSymbol = 'lemon' | 'cherry' | 'seven' | 'bell';

/** Symbol na bębnie — rysowany w lokalnym (0,0), `size` = połowa wysokości. */
function drawReelSymbol(ctx: CanvasRenderingContext2D, kind: ReelSymbol, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'lemon') {
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.9, size * 0.66, 0, 0, TAU);
    ctx.fillStyle = '#ffd23d';
    fillStroke(ctx, '#ffd23d', Math.max(3, size * 0.16));
    ctx.fillStyle = '#4fa32a';
    ctx.beginPath();
    ctx.ellipse(size * 0.55, -size * 0.52, size * 0.3, size * 0.16, -0.6, 0, TAU);
    ctx.fill();
  } else if (kind === 'cherry') {
    ctx.beginPath();
    ctx.arc(-size * 0.35, size * 0.25, size * 0.36, 0, TAU);
    ctx.arc(size * 0.35, size * 0.3, size * 0.34, 0, TAU);
    ctx.fillStyle = '#e0245e';
    fillStroke(ctx, '#e0245e', Math.max(3, size * 0.14));
    ctx.strokeStyle = '#3f8d3f';
    ctx.lineWidth = Math.max(2, size * 0.1);
    ctx.beginPath();
    ctx.moveTo(-size * 0.3, size * 0.1);
    ctx.quadraticCurveTo(0, -size * 0.7, size * 0.4, -size * 0.55);
    ctx.moveTo(size * 0.3, size * 0.14);
    ctx.quadraticCurveTo(size * 0.15, -size * 0.4, size * 0.4, -size * 0.55);
    ctx.stroke();
  } else if (kind === 'seven') {
    ctx.fillStyle = '#ff3d1f';
    ctx.font = `900 ${Math.round(size * 1.5)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size * 0.14);
    ctx.strokeStyle = INK;
    ctx.strokeText('7', 0, 0);
    ctx.fillText('7', 0, 0);
  } else {
    // Dzwonek
    ctx.beginPath();
    ctx.moveTo(-size * 0.55, size * 0.35);
    ctx.quadraticCurveTo(-size * 0.4, -size * 0.5, 0, -size * 0.55);
    ctx.quadraticCurveTo(size * 0.4, -size * 0.5, size * 0.55, size * 0.35);
    ctx.closePath();
    ctx.fillStyle = '#ffcf3d';
    fillStroke(ctx, '#ffcf3d', Math.max(3, size * 0.14));
    ctx.beginPath();
    ctx.arc(0, size * 0.48, size * 0.14, 0, TAU);
    ctx.fillStyle = '#c99a16';
    ctx.fill();
  }
  ctx.restore();
}

/** Moneta wpadająca do szczeliny automatu. */
function drawCoinInsert(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, t: number) {
  const startX = w * 0.42;
  const startY = h * 0.58;
  const endX = w * 0.71;
  const endY = h * 0.615;
  const p = easeInOut(lerp01(t, 0.05, 0.5));
  const x = lerp(startX, endX, p);
  const y = lerp(startY, endY, p) - Math.sin(p * Math.PI) * u * 0.05;
  const visible = t < 0.52;
  if (visible) {
    // Krótki, złoty ślad za monetą (nie „patyk" przez cały kadr!)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 220, 110, 0.55)';
    ctx.lineWidth = u * 0.006;
    ctx.setLineDash([u * 0.012, u * 0.014]);
    ctx.beginPath();
    ctx.moveTo(lerp(startX, endX, Math.max(0, p - 0.18)), lerp(startY, endY, Math.max(0, p - 0.18)) - Math.sin(Math.max(0, p - 0.18) * Math.PI) * u * 0.05);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.cos(p * Math.PI * 3), 1);
    ctx.beginPath();
    ctx.arc(0, 0, u * 0.028, 0, TAU);
    ctx.fillStyle = '#e8c33c';
    fillStroke(ctx, '#e8c33c', u * 0.006);
    ctx.restore();
  }
  // Błysk szczeliny po wrzuceniu
  const ping = lerp01(t, 0.5, 0.62);
  if (ping > 0 && ping < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - ping;
    ctx.strokeStyle = '#fff6c9';
    ctx.lineWidth = u * 0.01 * (1 - ping * 0.5);
    ctx.beginPath();
    ctx.arc(endX, endY, u * 0.02 + ping * u * 0.08, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

/** Błysk i iskry po zatrzymaniu bębnów na cytrynach. */
function drawWinFlash(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number) {
  const start = 0.54;
  // Krótki błysk (0,05 ujęcia ≈ 0,3 s), nie biała zasłona na pół sceny.
  const p = lerp01(t, start, start + 0.05);
  if (p > 0 && p < 1) {
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.26;
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  // Iskry wokół ekranu
  if (t > start) {
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * TAU + time * 0.9;
      // Iskry krążą wokół EKRANU automatu, nie po twarzy bohatera.
      const rad = u * (0.115 + 0.03 * Math.sin(time * 3 + i));
      const sx = w * 0.52 + Math.cos(ang) * rad;
      const sy = h * 0.55 + Math.sin(ang) * rad * 0.55;
      const blink = 0.5 + 0.5 * Math.sin(time * 7 + i * 1.7);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.45 * blink;
      ctx.fillStyle = '#ffe14a';
      ctx.beginPath();
      ctx.arc(sx, sy, u * 0.008 * (0.6 + blink), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// 3b. ODRZUTOWIEC: lądowanie, schody, parkowanie
// ---------------------------------------------------------------------------

function drawJet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  opts: {
    cx: number;
    baseY: number;
    scale: number;
    stairs: number;
    doorOpen: number;
    time: number;
    tilt?: number;
    yOffset?: number;
    alpha?: number;
    /** Podwozie: kadłub podnosi się na wysokość goleni, koła dotykają `baseY`. */
    gear?: boolean;
  }
) {
  // W 9:16 `u` = szerokość kadru, więc samolot w skali 1,7 rozciągał się na
  // 105% szerokości i czytał jak biała belka. Długość kadłuba trzymamy w
  // proporcji do szerokości, a środek wciągamy do kadru.
  const len = Math.min(u * 0.62 * opts.scale, w * 0.64);
  const halfSpan = len * 0.58;
  const cx = Math.max(halfSpan + w * 0.02, Math.min(w - halfSpan - w * 0.02, w * opts.cx));
  const by = h * opts.baseY + (opts.yOffset ?? 0);
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.translate(cx, by);
  ctx.rotate(opts.tilt ?? 0);
  const lw = Math.max(4, u * 0.007);

  // Cień
  ctx.fillStyle = 'rgba(8,6,12,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, u * 0.012, len * 0.5, u * 0.02, 0, 0, TAU);
  ctx.fill();

  // Podwozie: bez goleni samolot leżał brzuchem na bruku (albo wisiał nad nim).
  // Kadłub idzie w górę o wysokość goleni, koła zostają na ziemi (`baseY`).
  const gearLift = opts.gear ? len * 0.105 : 0;
  if (gearLift) {
    ctx.save();
    ctx.translate(0, -gearLift);
  }

  // Statecznik poziomy — bez niego ogon czytał się jak kiosk na plecach.
  ctx.beginPath();
  ctx.moveTo(-len * 0.47, -len * 0.03);
  ctx.lineTo(-len * 0.3, -len * 0.095);
  ctx.lineTo(-len * 0.24, -len * 0.062);
  ctx.lineTo(-len * 0.44, -len * 0.004);
  ctx.closePath();
  fillStroke(ctx, '#e6edf6', lw);

  // Statecznik
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, -len * 0.1);
  ctx.lineTo(-len * 0.34, -len * 0.26);
  ctx.lineTo(-len * 0.22, -len * 0.25);
  ctx.lineTo(-len * 0.2, -len * 0.08);
  ctx.closePath();
  ctx.fillStyle = '#f2f6fb';
  fillStroke(ctx, '#f2f6fb', lw);

  // Kadłub
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, -len * 0.02);
  ctx.quadraticCurveTo(-len * 0.5, -len * 0.16, -len * 0.3, -len * 0.16);
  ctx.lineTo(len * 0.24, -len * 0.14);
  ctx.quadraticCurveTo(len * 0.46, -len * 0.09, len * 0.5, -len * 0.01);
  ctx.quadraticCurveTo(len * 0.46, len * 0.07, len * 0.24, len * 0.09);
  ctx.lineTo(-len * 0.3, len * 0.08);
  ctx.quadraticCurveTo(-len * 0.48, len * 0.06, -len * 0.46, -len * 0.02);
  ctx.closePath();
  ctx.fillStyle = '#f7fbff';
  fillStroke(ctx, '#f7fbff', lw);

  // Pas
  ctx.fillStyle = '#5b2b8a';
  ctx.beginPath();
  ctx.moveTo(-len * 0.4, len * 0.005);
  ctx.lineTo(len * 0.44, -len * 0.012);
  ctx.lineTo(len * 0.43, len * 0.017);
  ctx.lineTo(-len * 0.4, len * 0.035);
  ctx.closePath();
  ctx.fill();

  // Skrzydło
  // Skrzydło skośne: wcześniej mały, prawie biały trójkącik pod brzuchem
  // czytał się jak pływak — odrzutowiec wyglądał na łódkę podwodną.
  // Po opuszczeniu podwozia płat nie może zejść poniżej linii kół (y = 0
  // w układzie sceny) — inaczej samolot „wchodzi” w bruk, a w S12 czerwony
  // dywan leżący na ziemi przecina wystający płat na pół i spod dywanu
  // wystaje szaroniebieski placek. `drop` to maksymalne zejście płata pod
  // brzuch kadłuba: na ziemi kończy się dokładnie na linii kół.
  const drop = gearLift ? 0.105 : 0.2;
  ctx.beginPath();
  ctx.moveTo(-len * 0.14, len * 0.015);
  ctx.lineTo(len * 0.03, len * drop);
  ctx.lineTo(len * 0.22, len * drop);
  ctx.lineTo(len * 0.06, len * 0.008);
  ctx.closePath();
  ctx.fillStyle = '#cfdae8';
  fillStroke(ctx, '#cfdae8', lw);
  // Ciemniejsza krawędź natarcia — skrzydło ma grubość, nie jest naklejką.
  ctx.strokeStyle = 'rgba(70, 96, 126, 0.55)';
  ctx.lineWidth = lw * 0.8;
  ctx.beginPath();
  ctx.moveTo(-len * 0.14, len * 0.015);
  ctx.lineTo(len * 0.03, len * drop);
  ctx.stroke();

  // Silnik tylko w powietrzu. Na ziemi kadłub siedzi 15 px nad brukiem, więc
  // gondola wciśnięta między koła czytała się jak bak pod brzuchem — tam płat
  // wystarcza za sylwetkę skrzydła.
  if (!gearLift) {
    ctx.beginPath();
    ctx.roundRect(-len * 0.07, len * 0.115, len * 0.19, len * 0.075, len * 0.037);
    ctx.fillStyle = '#c3ccd8';
    fillStroke(ctx, '#c3ccd8', lw * 0.9);
    // Wlot silnika
    ctx.beginPath();
    ctx.ellipse(-len * 0.062, len * 0.152, len * 0.014, len * 0.032, 0, 0, TAU);
    ctx.fillStyle = '#3b4657';
    ctx.fill();
  }

  // Okna
  ctx.fillStyle = '#1f2b40';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(-len * 0.12 + i * len * 0.09, -len * 0.075, len * 0.014, len * 0.012, 0, 0, TAU);
    ctx.fill();
  }

  // Kokpit
  ctx.fillStyle = '#1f2b40';
  ctx.beginPath();
  ctx.moveTo(len * 0.32, -len * 0.1);
  ctx.quadraticCurveTo(len * 0.42, -len * 0.075, len * 0.45, -len * 0.02);
  ctx.lineTo(len * 0.36, -len * 0.01);
  ctx.closePath();
  ctx.fill();

  // Drzwi + światło
  if (opts.doorOpen > 0) {
    const dy = -len * 0.07;
    ctx.fillStyle = `rgba(255, 214, 120, ${0.35 + 0.4 * opts.doorOpen})`;
    ctx.beginPath();
    ctx.roundRect(-len * 0.3, dy - len * 0.09, len * 0.09, len * 0.19, len * 0.02);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.9;
    ctx.stroke();
  }

  // Schody
  if (opts.stairs > 0) {
    const steps = 5;
    const stairH = len * 0.19 * opts.stairs;
    const stairW = len * 0.22 * opts.stairs;
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.fillStyle = '#dfe6ef';
    for (let i = 0; i < steps; i++) {
      const sx = -len * 0.3 - (stairW * i) / steps;
      const sy = len * 0.1 + (stairH * i) / steps;
      ctx.beginPath();
      ctx.rect(sx - stairW / steps, sy, stairW / steps, stairH / steps);
      ctx.fill();
      ctx.stroke();
    }
    // Poręcz
    ctx.beginPath();
    ctx.moveTo(-len * 0.3, len * 0.02);
    ctx.lineTo(-len * 0.3 - stairW, len * 0.1 + stairH);
    ctx.stroke();
  }

  // Światła pozycyjne
  const blink = Math.sin(opts.time * 5) > 0;
  ctx.fillStyle = blink ? '#ff3d1f' : '#6b1a0d';
  ctx.beginPath();
  ctx.arc(len * 0.47, -len * 0.02, lw * 0.9, 0, TAU);
  ctx.fill();
  ctx.fillStyle = blink ? '#12d34a' : '#0a5c22';
  ctx.beginPath();
  ctx.arc(-len * 0.28, -len * 0.245, lw * 0.9, 0, TAU);
  ctx.fill();
  if (gearLift) ctx.restore();

  if (gearLift) {
    const wr = len * 0.03;
    const belly = len * 0.09 - gearLift + lw;
    const strut = (gx: number, top: number) => {
      ctx.strokeStyle = '#9aa6b4';
      ctx.lineWidth = lw * 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, -wr * 1.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, -wr, wr, 0, TAU);
      fillStroke(ctx, '#20242c', lw);
      ctx.beginPath();
      ctx.arc(gx, -wr, wr * 0.42, 0, TAU);
      fillStyleWheel(ctx);
      ctx.fill();
    };
    const fillStyleWheel = (c: CanvasRenderingContext2D) => {
      c.fillStyle = '#b9c3cf';
    };
    strut(-len * 0.2, belly);
    strut(len * 0.06, belly);
    strut(len * 0.33, len * 0.03 - gearLift);
  }
  ctx.restore();
}

/** Lądujący odrzutowiec: zniża się z prawej, siada na płycie Rynku. */
function drawLandingJet(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number) {
  const land = easeOut(lerp01(t, 0.08, 0.72));
  const yOffset = lerp(-h * 0.42, 0, land);
  const tilt = lerp(-0.16, 0, land) + Math.sin(time * 2.2) * 0.004;
  // Smuga za silnikiem
  ctx.save();
  ctx.globalAlpha = 0.4 * (1 - land * 0.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = u * 0.012;
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.5 + yOffset);
  ctx.lineTo(w * 0.02, h * 0.52 + yOffset);
  ctx.stroke();
  ctx.restore();
  drawJet(ctx, w, h, u, {
    cx: 0.5,
    // Bruk Rynku jest na 0,82 — koła muszą na nim stanąć, nie 20 px nad nim.
    baseY: 0.82,
    // Skala wobec ludzi: kadłub biznesjeta jest ~1,5× wyższy od przechodnia.
    scale: 1.7,
    stairs: lerp01(t, 0.72, 0.95),
    doorOpen: lerp01(t, 0.7, 0.9),
    time,
    tilt,
    yOffset,
    gear: true,
  });
}

/** Mały odrzutowiec widziany z wieży (w dole na Rynku). */
function drawDistantJet(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  const bob = Math.sin(time * 1.4) * u * 0.004;
  ctx.save();
  ctx.translate(w * 0.62, h * 0.66 + bob);
  ctx.scale(0.24, 0.24);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 14;
  ctx.fillStyle = '#f7fbff';
  ctx.beginPath();
  ctx.moveTo(-70, -6);
  ctx.quadraticCurveTo(-72, -26, -40, -26);
  ctx.lineTo(38, -22);
  ctx.quadraticCurveTo(70, -14, 78, -2);
  ctx.quadraticCurveTo(70, 10, 38, 13);
  ctx.lineTo(-40, 12);
  ctx.quadraticCurveTo(-70, 8, -70, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5b2b8a';
  ctx.fillRect(-40, 0, 110, 7);
  ctx.restore();
  // Poświata na bruku
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.ellipse(w * 0.62, h * 0.685, u * 0.12, u * 0.02, 0, 0, TAU);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// 3c. BUDOWA: klasztor wyrastający z gruzów, dźwigi, kurz
// ---------------------------------------------------------------------------

function drawMonasteryRise(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  progress: number,
  time: number
) {
  const groundY = h * 0.84;
  const fullH = h * 0.5;
  const visibleH = fullH * progress;
  if (visibleH <= 1) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, groundY - visibleH, w, visibleH);
  ctx.clip();

  const wallTop = groundY - fullH;
  const sw = Math.max(4, u * 0.008);
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(w * 0.14, wallTop, w * 0.72, fullH);
  strokeInk(ctx, sw * 1.3);
  // Gzyms
  ctx.fillStyle = '#f7f0e0';
  ctx.fillRect(w * 0.12, wallTop - u * 0.012, w * 0.76, u * 0.024);
  strokeInk(ctx, sw);
  // Wieże
  [0.2, 0.8].forEach((tx) => {
    ctx.fillStyle = '#f4ecda';
    ctx.fillRect(w * tx - u * 0.05, wallTop - h * 0.14, u * 0.1, h * 0.16);
    strokeInk(ctx, sw * 1.1);
    ctx.beginPath();
    ctx.moveTo(w * tx - u * 0.062, wallTop - h * 0.14);
    ctx.lineTo(w * tx + u * 0.062, wallTop - h * 0.14);
    ctx.lineTo(w * tx, wallTop - h * 0.2);
    ctx.closePath();
    fillStroke(ctx, '#b4644a', sw);
  });
  // Brama
  const gateW = w * 0.15;
  const gateH = fullH * 0.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - gateW / 2, groundY);
  ctx.lineTo(w * 0.5 - gateW / 2, groundY - gateH);
  ctx.quadraticCurveTo(w * 0.5, groundY - gateH - gateW * 0.5, w * 0.5 + gateW / 2, groundY - gateH);
  ctx.lineTo(w * 0.5 + gateW / 2, groundY);
  ctx.closePath();
  fillStroke(ctx, '#3c3126', sw * 1.2);
  // Okna
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(60,48,32,0.45)';
    ctx.beginPath();
    ctx.roundRect(w * (0.26 + i * 0.085) - u * 0.012, wallTop + fullH * 0.22, u * 0.024, fullH * 0.14, u * 0.012);
    ctx.fill();
  }
  // Rusztowania na czas budowy (gasną, gdy klasztor gotowy)
  const scaffold = 1 - clamp01((progress - 0.82) / 0.18);
  if (scaffold > 0.01) {
    ctx.save();
    ctx.globalAlpha = scaffold;
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = sw * 0.8;
    for (let i = 0; i < 7; i++) {
      const px = w * (0.16 + i * 0.11);
      ctx.beginPath();
      ctx.moveTo(px, groundY);
      ctx.lineTo(px, wallTop - u * 0.02);
      ctx.stroke();
    }
    for (let r = 0; r < 4; r++) {
      const py = wallTop + (fullH * r) / 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.14, py);
      ctx.lineTo(w * 0.86, py);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // Żuraw wieżowy nad budową: kratownicowy maszt, wysięgnik, przeciwwaga i hak.
  if (progress < 0.98) {
    const swing = Math.sin(time * 0.8) * 0.14;
    const mastX = w * 0.88;
    const mastTop = groundY - h * 0.62;
    const mastW = u * 0.045;
    ctx.save();
    ctx.translate(mastX, groundY);
    // Maszt
    ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 0.9;
    ctx.strokeRect(-mastW / 2, -(groundY - mastTop), mastW, groundY - mastTop);
    ctx.strokeStyle = '#e8b52f';
    ctx.lineWidth = sw * 1.2;
    ctx.beginPath();
    ctx.moveTo(-mastW / 2, 0);
    ctx.lineTo(-mastW / 2, -(groundY - mastTop));
    ctx.moveTo(mastW / 2, 0);
    ctx.lineTo(mastW / 2, -(groundY - mastTop));
    ctx.stroke();
    // Kratownica w maszcie
    ctx.strokeStyle = '#b8891d';
    ctx.lineWidth = sw * 0.7;
    for (let y = 0; y > -(groundY - mastTop); y -= u * 0.05) {
      ctx.beginPath();
      ctx.moveTo(-mastW / 2, y);
      ctx.lineTo(mastW / 2, y - u * 0.05);
      ctx.moveTo(mastW / 2, y);
      ctx.lineTo(-mastW / 2, y - u * 0.05);
      ctx.stroke();
    }
    ctx.restore();

    // Wysięgnik (obraca się delikatnie)
    ctx.save();
    ctx.translate(mastX, mastTop);
    ctx.rotate(-0.42 + swing);
    const jib = w * 0.34;
    const counter = w * 0.1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 1.8;
    ctx.beginPath();
    ctx.moveTo(-counter, 0);
    ctx.lineTo(jib, 0);
    ctx.stroke();
    ctx.strokeStyle = '#e8b52f';
    ctx.lineWidth = sw * 1.0;
    ctx.beginPath();
    ctx.moveTo(-counter, 0);
    ctx.lineTo(jib, 0);
    ctx.stroke();
    // Kratownica wysięgnika
    ctx.strokeStyle = '#b8891d';
    ctx.lineWidth = sw * 0.6;
    for (let x = -counter; x < jib; x += u * 0.06) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + u * 0.03, -u * 0.035);
      ctx.lineTo(x + u * 0.06, 0);
      ctx.stroke();
    }
    // Przeciwwaga
    ctx.fillStyle = '#4a4f5a';
    ctx.fillRect(-counter - u * 0.02, -u * 0.02, u * 0.07, u * 0.045);
    strokeInk(ctx, sw * 0.7);
    // Lina i hak
    const hookX = jib * 0.5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 0.5;
    ctx.beginPath();
    ctx.moveTo(hookX, 0);
    ctx.lineTo(hookX, h * 0.2);
    ctx.stroke();
    ctx.fillStyle = '#e8b52f';
    ctx.beginPath();
    ctx.arc(hookX, h * 0.205, sw * 1.4, 0, TAU);
    fillStroke(ctx, '#e8b52f', sw * 0.6);
    ctx.restore();
  }
}

/** Słońce LED na narratorce (scena ze zbroją): belka z lampami i tęcza poświaty. */
function drawLedRig(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, ignite = 1) {
  const rigX = w * 0.75;
  const rigY = h * 0.2;
  // `ignite` = 0 → lampy jeszcze zgaszone (widz widzi tylko obudowy),
  // 1 → słońce z lamp LED świeci pełną mocą. Zapłon jest więc dokładnie
  // wtedy, gdy narrator mówi „słońcem z lamp ledowych”.
  const on = clamp01(ignite);
  const lit = on <= 0.02 ? 0 : easeOut(clamp01((on - 0.02) / 0.55));
  const glow = ctx.createRadialGradient(rigX, rigY + u * 0.08, u * 0.03, rigX, rigY + u * 0.08, u * 0.42);
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.6);
  glow.addColorStop(0, `rgba(255, 236, 140, ${(0.34 + 0.16 * pulse) * lit})`);
  glow.addColorStop(1, 'rgba(255, 236, 140, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(rigX - u * 0.45, rigY - u * 0.2, u * 0.9, u * 0.9);

  // Belka
  ctx.strokeStyle = INK;
  ctx.lineWidth = u * 0.016;
  ctx.beginPath();
  ctx.moveTo(rigX - u * 0.3, rigY);
  ctx.lineTo(rigX + u * 0.3, rigY);
  ctx.stroke();
  // Trzy lampy
  for (let i = 0; i < 3; i++) {
    const lx = rigX - u * 0.26 + i * u * 0.26;
    const flick = 0.7 + 0.3 * Math.sin(time * 6 + i);
    // Wiązka
    if (lit > 0.01) {
      const beam = ctx.createLinearGradient(lx, rigY, lx, h * 0.92);
      beam.addColorStop(0, `rgba(255, 240, 160, ${0.42 * flick * lit})`);
      beam.addColorStop(1, 'rgba(255, 240, 160, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(lx - u * 0.035, rigY);
      ctx.lineTo(lx + u * 0.035, rigY);
      ctx.lineTo(lx + u * 0.17, h * 0.92);
      ctx.lineTo(lx - u * 0.17, h * 0.92);
      ctx.closePath();
      ctx.fill();
    }
    // Obudowa
    ctx.beginPath();
    ctx.roundRect(lx - u * 0.055, rigY - u * 0.07, u * 0.11, u * 0.05, u * 0.014);
    ctx.fillStyle = '#2b3140';
    fillStroke(ctx, '#2b3140', u * 0.008);
    // Soczewka: zgaszona (szkło) → zapłon → pełne światło
    ctx.beginPath();
    ctx.ellipse(lx, rigY, u * 0.042, u * 0.018, 0, 0, TAU);
    const lens = lit < 0.25 ? '#5a6478' : lit > 0.85 && flick > 0.86 ? '#fffbe0' : '#ffe14a';
    fillStroke(ctx, lens, u * 0.006);
    // Błysk zapłonu
    if (lit > 0.1 && lit < 0.9) {
      ctx.save();
      ctx.globalAlpha = (1 - lit) * 0.8;
      ctx.strokeStyle = '#fffdf0';
      ctx.lineWidth = u * 0.008;
      ctx.beginPath();
      ctx.arc(lx, rigY, u * (0.05 + lit * 0.08), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
}

/** Promienie słońca LED nad klasztorem (za obsadą). */
function drawLedBeams(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  const sunX = w * 0.5;
  const sunY = h * 0.12;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * TAU + time * 0.16;
    const alpha = 0.07 + 0.05 * Math.sin(time * 1.8 + i);
    ctx.fillStyle = `rgba(255, 232, 120, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(sunX + Math.cos(ang) * u * 0.9, sunY + Math.sin(ang) * u * 0.9);
    ctx.lineTo(sunX + Math.cos(ang + 0.13) * u * 0.9, sunY + Math.sin(ang + 0.13) * u * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 3d. PRZED OBSADĄ: kopnięta puszka, kurz, gołębie, papiery, nuty, moneta
// ---------------------------------------------------------------------------

/** Puszka kopnięta przed kasynem: łuk, odbicia, turlanie. */
function drawHarnasCan(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, scale: number, time: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  // Korpus puszki
  ctx.beginPath();
  ctx.roundRect(-22, -44, 44, 88, 8);
  fillStroke(ctx, '#dfe4ec', 7);
  // Etykieta
  ctx.fillStyle = '#c8102e';
  ctx.beginPath();
  ctx.roundRect(-22, -22, 44, 30, 2);
  ctx.fill();
  ctx.fillStyle = '#f6f8fb';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HARNAŚ', 0, -8);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-16, -40, 5, 74);
  // Górna krawędź + metalowy „pull”
  ctx.fillStyle = '#b9c0cc';
  ctx.beginPath();
  ctx.roundRect(-20, -48, 40, 7, 3);
  ctx.fill();
  ctx.restore();
}

function drawCanFlight(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, t: number, zoom = 1) {
  const startX = w * 0.3;
  const groundY = h * 0.86;
  const kickAt = 0.12;
  // Puszka leży na bruku od pierwszej klatki, dopiero potem leci po kopnięciu.
  if (t < kickAt) {
    const wobble = Math.sin(t * 9) * 0.02;
    ctx.fillStyle = 'rgba(10, 10, 14, 0.25)';
    ctx.beginPath();
    ctx.ellipse(startX, groundY, u * 0.032, u * 0.008, 0, 0, TAU);
    ctx.fill();
    drawHarnasCan(ctx, startX, groundY - u * 0.045, wobble, 0.75, t);
    return;
  }
  const p = clamp01((t - kickAt) / 0.88);
  // `bgZoom` (1,4 w S9) skaluje całą warstwę scenografii wokół środka kadru,
  // więc lot 0,62 w jednostkach warstwy wypadał na 0,87 kadru — puszka
  // wyjeżdżała za prawą krawędź i na końcu ujęcia jej nie było. Dzielimy
  // dystans przez zoom, żeby na ekranie był taki sam.
  const dist = (w * 0.62 * easeOut(p)) / Math.max(1, zoom);
  const bounceCount = 3;
  const bounce = p >= 1 ? 0 : Math.abs(Math.sin(p * Math.PI * bounceCount)) * (1 - p) * u * 0.16;
  const x = startX + dist;
  const y = groundY - u * 0.03 - bounce;
  const spin = p * 18;
  // Cień na bruku
  ctx.fillStyle = 'rgba(10, 10, 14, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, groundY, u * 0.03 * (1 - p * 0.4), u * 0.008, 0, 0, TAU);
  ctx.fill();
  drawHarnasCan(ctx, x, y, p >= 1 ? Math.PI * 0.5 : spin, 0.75, t);
  // Iskry po kopnięciu
  if (p < 0.25) {
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.15 - i * 0.16;
      const rad = u * 0.06 + p * u * 0.24;
      ctx.fillStyle = `rgba(255, 214, 120, ${0.8 * (1 - p * 4)})`;
      ctx.beginPath();
      ctx.arc(startX + Math.cos(ang) * rad, groundY - u * 0.03 + Math.sin(ang) * rad, u * 0.006, 0, TAU);
      ctx.fill();
    }
  }
}

/** Kurz i pył (lądowanie / busy / budowa). */
function drawDustRing(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, p: number) {
  const grow = easeOut(Math.min(1, p * 1.6));
  const groundY = h * 0.86;
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const spread = (0.1 + hash(i) * 0.34) * grow * w;
    const cx = w * 0.5 + side * spread;
    const cy = groundY - u * (0.01 + hash(i + 3) * 0.05) * (1 - grow * 0.5);
    const rad = u * (0.03 + hash(i + 7) * 0.05) * (0.4 + grow);
    ctx.fillStyle = `rgba(214, 200, 176, ${0.35 * (1 - grow * 0.7)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad, rad * 0.62, 0, 0, TAU);
    ctx.fill();
  }
}

/** Gołębie zrywające się z Rynku. */
/**
 * Gołąb: sylwetka ptaka (korpus, głowa z dziobem i okiem, ogon, złożone
 * skrzydło) albo w locie (rozpostarte skrzydła). Wcześniejsza wersja była
 * dwiema kulkami i czytała się jak „małe domki” — zgłoszenie właściciela.
 */
function drawPigeon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  t: number,
  phase: number,
  flying: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 2 + phase) * (flying ? 0.1 : 0.03));
  const ink = '#2b2f38';
  const lw = s * 0.012;
  // Cień na ziemi
  if (!flying) {
    ctx.fillStyle = 'rgba(12,14,18,0.18)';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.028, s * 0.032, s * 0.008, 0, 0, TAU);
    ctx.fill();
  }
  // Ogon
  ctx.beginPath();
  ctx.moveTo(-s * 0.026, -s * 0.004);
  ctx.lineTo(-s * 0.062, s * 0.006);
  ctx.lineTo(-s * 0.024, s * 0.014);
  ctx.closePath();
  fillStroke(ctx, '#7f8794', lw);
  // Korpus
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.034, s * 0.021, -0.06, 0, TAU);
  fillStroke(ctx, '#9aa2b0', lw);
  // Skrzydło
  if (flying) {
    const flap = Math.sin(t * 16 + phase);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.004, -s * 0.006);
      ctx.quadraticCurveTo(
        -s * 0.012,
        -s * 0.03 - dir * 0.0 - flap * s * 0.026,
        -s * 0.044,
        -s * 0.012 - flap * s * 0.03
      );
      ctx.quadraticCurveTo(-s * 0.026, s * 0.004, -s * 0.004, -s * 0.006);
      ctx.closePath();
      fillStroke(ctx, dir > 0 ? '#7d8592' : '#8b93a1', lw);
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(-s * 0.004, -s * 0.002, s * 0.023, s * 0.013, -0.18, 0, TAU);
    fillStroke(ctx, '#828a97', lw * 0.8);
  }
  // Głowa + szyja
  const headBob = flying ? 0 : Math.sin(t * 3.4 + phase) * s * 0.004;
  ctx.beginPath();
  ctx.arc(s * 0.026, -s * 0.017 + headBob, s * 0.0125, 0, TAU);
  fillStroke(ctx, '#6f7683', lw * 0.9);
  // Zielony połysk na szyi (jak u prawdziwego gołębia)
  ctx.fillStyle = 'rgba(94,196,148,0.55)';
  ctx.beginPath();
  ctx.ellipse(s * 0.017, -s * 0.008 + headBob, s * 0.008, s * 0.005, 0.4, 0, TAU);
  ctx.fill();
  // Dziób
  ctx.beginPath();
  ctx.moveTo(s * 0.037, -s * 0.019 + headBob);
  ctx.lineTo(s * 0.05, -s * 0.0155 + headBob);
  ctx.lineTo(s * 0.037, -s * 0.0125 + headBob);
  ctx.closePath();
  fillStroke(ctx, '#e8a33d', lw * 0.7);
  // Oko
  ctx.fillStyle = '#f7f9fc';
  ctx.beginPath();
  ctx.arc(s * 0.03, -s * 0.021 + headBob, s * 0.0042, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#16181d';
  ctx.beginPath();
  ctx.arc(s * 0.0312, -s * 0.021 + headBob, s * 0.0022, 0, TAU);
  ctx.fill();
  // Nóżki
  if (!flying) {
    ctx.strokeStyle = '#d1592f';
    ctx.lineWidth = s * 0.006;
    for (const dx of [-0.006, 0.006]) {
      ctx.beginPath();
      ctx.moveTo(s * dx, s * 0.018);
      ctx.lineTo(s * dx, s * 0.03);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPigeonsScatter(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, t: number, time: number) {
  const start = 0.24;
  // Gołębie siedzą na lotnisku od początku ujęcia i zrywają się, gdy podchodzi
  // odrzutowiec — wcześniej pojawiały się dopiero przy starcie.
  const p = t < start ? 0 : clamp01((t - start) / 0.7);
  const size = u * 0.5;
  for (let i = 0; i < 11; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    const baseX = w * (0.1 + hash(i * 2.2) * 0.8);
    const baseY = h * (0.79 + hash(i * 5.5) * 0.07);
    const flying = p > 0.02 + (i % 4) * 0.06;
    const lift = flying ? clamp01((p - (0.02 + (i % 4) * 0.06)) / 0.8) : 0;
    const x = baseX + dir * lift * w * (0.08 + hash(i) * 0.14);
    const y = baseY - lift * h * (0.2 + hash(i + 4) * 0.26) + (flying ? Math.sin(time * 6 + i) * u * 0.012 : 0);
    const peck = flying ? 0 : Math.sin(time * 2.4 + i * 1.9) * 0.12;
    drawPigeon(ctx, x, y + peck * size * 0.2, size * (0.85 + hash(i + 7) * 0.3), time, i * 1.7, flying);
    // Piórka przy starcie
    if (lift > 0 && lift < 0.55) {
      ctx.fillStyle = `rgba(240, 242, 248, ${0.65 * (1 - lift / 0.55)})`;
      ctx.beginPath();
      ctx.ellipse(x - dir * u * 0.02, y + u * 0.03, u * 0.007, u * 0.0035, 0.4, 0, TAU);
      ctx.fill();
    }
  }
}

/** Kartki z planami treningowymi spadające na Rynek. */
function drawFallingPapers(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, t: number, time: number) {
  const start = 0.1;
  if (t < start) return;
  const originX = w * 0.62;
  const originY = h * 0.42;
  for (let i = 0; i < 7; i++) {
    const delay = hash(i) * 0.3;
    const p = clamp01((t - start - delay) / (0.85 - delay));
    if (p <= 0) continue;
    const drift = (hash(i + 2) - 0.5) * w * 0.3;
    const x = originX + drift * p + Math.sin(time * 2 + i) * u * 0.02;
    const y = originY + p * (h * 0.44) + Math.sin(time * 3 + i * 1.7) * u * 0.012;
    const rot = p * (2 + hash(i + 9) * 3) * (i % 2 ? 1 : -1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = 1 - Math.max(0, (p - 0.85) / 0.15);
    ctx.beginPath();
    ctx.rect(-u * 0.026, -u * 0.034, u * 0.052, u * 0.068);
    ctx.fillStyle = '#fdfbf2';
    fillStroke(ctx, '#fdfbf2', u * 0.004);
    ctx.strokeStyle = '#1f6feb';
    ctx.lineWidth = u * 0.003;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(-u * 0.018, -u * 0.02 + r * u * 0.014);
      ctx.lineTo(u * 0.018, -u * 0.02 + r * u * 0.014);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Dziesięć ekip wyburzeniowych w TLE (sceny 13–14). Właściciel: „mają przyjechać
 * w tle, a nie stać czterema busami przed kadrem”. Każda ekipa = bus, dwóch
 * ludzi w kamizelkach i kaskach, rozstawione w dwóch rzędach na Rynku.
 */
function drawCrewFleet(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number, opts: { arriving: boolean }) {
  const rows = [
    { y: 0.808, scale: 0.62, from: -1 },
    { y: 0.826, scale: 0.82, from: 1 },
  ];
  for (let i = 0; i < 10; i++) {
    const row = rows[i % 2];
    const idx = Math.floor(i / 2);
    const cols = 5;
    const baseX = w * (0.06 + (idx + (i % 2 === 0 ? 0 : 0.5)) * (0.88 / cols));
    const arrive = opts.arriving ? easeOut(clamp01((t - 0.04 - i * 0.045) / 0.4)) : 1;
    if (arrive <= 0.01) continue;
    const x = baseX + (1 - arrive) * row.from * w * 0.5;
    const y = h * row.y;
    // Skala w jednostkach rysunku busa (168 jednostek szerokości). Wcześniej
    // busy miały ~47 px i wyglądały jak zabawki obok 330-pikselowego LeBrona;
    // teraz ~150 px w 16:9 (i proporcjonalnie mniej w pionie).
    const s = (w / 960) * (row.scale > 0.7 ? 0.58 : 0.45);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Cień
    ctx.fillStyle = 'rgba(10,10,14,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 96, 12, 0, 0, TAU);
    ctx.fill();
    // Bus
    const body = ['#ff8c1a', '#1f6feb', '#e8e2d2', '#39b56a'][i % 4];
    ctx.beginPath();
    ctx.roundRect(-84, -74, 168, 74, 12);
    fillStroke(ctx, body, 5);
    // Szyby
    ctx.fillStyle = '#20304a';
    ctx.beginPath();
    ctx.roundRect(6, -62, 66, 30, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-74, -62, 62, 26, 5);
    ctx.fill();
    // Kogut
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.roundRect(-10, -84, 26, 10, 3);
    ctx.fill();
    // Koła
    for (const wx of [-52, 54]) {
      ctx.beginPath();
      ctx.arc(wx, -6, 17, 0, TAU);
      fillStroke(ctx, '#20242c', 5);
    }
    // Numer ekipy
    ctx.fillStyle = '#0e1014';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}/10`, -20, -26);
    ctx.restore();

    // Dwóch ludzi przy busie
    for (let k = 0; k < 2; k++) {
      const px = x + (k === 0 ? -u * 0.028 : u * 0.034) * row.scale * 1.6;
      const py = y + u * 0.004;
      const hh = u * 0.05 * row.scale;
      const bob = Math.sin(time * 3 + i + k) * hh * 0.03;
      // Kamizelka
      ctx.fillStyle = k ? '#ffd21f' : '#ff8c1a';
      ctx.beginPath();
      ctx.roundRect(px - hh * 0.19, py - hh * 0.72 + bob, hh * 0.38, hh * 0.42, hh * 0.1);
      fillStroke(ctx, k ? '#ffd21f' : '#ff8c1a', Math.max(1.5, hh * 0.06));
      // Głowa + kask
      ctx.beginPath();
      ctx.arc(px, py - hh * 0.82 + bob, hh * 0.13, 0, TAU);
      fillStroke(ctx, '#f2bb8f', Math.max(1.5, hh * 0.06));
      ctx.beginPath();
      ctx.arc(px, py - hh * 0.88 + bob, hh * 0.15, Math.PI, TAU);
      ctx.fillStyle = '#ffd21f';
      ctx.fill();
      // Nogi
      ctx.strokeStyle = '#2b2f38';
      ctx.lineWidth = Math.max(1.5, hh * 0.09);
      ctx.beginPath();
      ctx.moveTo(px - hh * 0.1, py - hh * 0.3 + bob);
      ctx.lineTo(px - hh * 0.12, py);
      ctx.moveTo(px + hh * 0.1, py - hh * 0.3 + bob);
      ctx.lineTo(px + hh * 0.12, py);
      ctx.stroke();
      // Młotek / łopata
      ctx.strokeStyle = '#7b6a52';
      ctx.lineWidth = Math.max(1.2, hh * 0.06);
      ctx.beginPath();
      ctx.moveTo(px + hh * 0.26, py - hh * 0.62 + bob);
      ctx.lineTo(px + hh * 0.3, py - hh * 0.1);
      ctx.stroke();
    }
  }
}
/** Nuty hejnału: lecą w górę, potem urywają się w połowie (bo odrzutowiec). */
function drawHejnalNotes(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number) {
  const cut = 0.52;
  const alive = t < cut;
  if (!alive) return;
  const p = clamp01(t / cut);
  for (let i = 0; i < 6; i++) {
    const phase = (p * 1.6 + i * 0.18) % 1;
    const x = w * 0.6 + Math.sin((phase + i) * 4) * u * 0.1;
    const y = h * 0.62 - phase * h * 0.3;
    ctx.save();
    ctx.globalAlpha = 0.85 * (1 - phase * 0.7);
    ctx.translate(x, y);
    ctx.rotate(Math.sin(time * 3 + i) * 0.3);
    ctx.fillStyle = '#1b2a4a';
    ctx.beginPath();
    ctx.ellipse(0, 0, u * 0.012, u * 0.009, -0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#1b2a4a';
    ctx.lineWidth = u * 0.004;
    ctx.beginPath();
    ctx.moveTo(u * 0.011, -u * 0.004);
    ctx.lineTo(u * 0.011, -u * 0.05);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(u * 0.011, -u * 0.05);
    ctx.quadraticCurveTo(u * 0.04, -u * 0.04, u * 0.02, -u * 0.02);
    ctx.stroke();
    ctx.restore();
  }
  // Nagłe urwanie: „pstryknięcie” trąbki
  const snap = lerp01(t, cut - 0.08, cut);
  if (snap > 0) {
    ctx.save();
    ctx.globalAlpha = 1 - snap;
    ctx.strokeStyle = '#ff3d1f';
    ctx.lineWidth = u * 0.008;
    for (let i = 0; i < 4; i++) {
      const ang = -Math.PI / 2 + (i - 1.5) * 0.35;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.36);
      ctx.lineTo(w * 0.5 + Math.cos(ang) * u * 0.14 * snap, h * 0.36 + Math.sin(ang) * u * 0.14 * snap);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Kurz i iskry z budowy. */
function drawBuildDust(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number) {
  const groundY = h * 0.86;
  for (let i = 0; i < 14; i++) {
    const phase = (time * (0.5 + hash(i) * 0.6) + hash(i * 3.3)) % 1;
    const x = w * (0.1 + hash(i * 7.7) * 0.8);
    const y = groundY - phase * h * 0.3;
    ctx.fillStyle = `rgba(196, 180, 152, ${0.3 * (1 - phase)})`;
    ctx.beginPath();
    ctx.arc(x, y, u * (0.008 + hash(i) * 0.014), 0, TAU);
    ctx.fill();
  }
  // Iskry spawania
  const sparkAt = 0.3 + Math.sin(time * 1.7) * 0.1;
  if (t > sparkAt) {
    const sp = clamp01((t - sparkAt) / 0.5);
    for (let i = 0; i < 8; i++) {
      const ang = -0.4 - i * 0.22;
      const rad = u * (0.02 + sp * 0.2) * (0.6 + hash(i));
      ctx.fillStyle = `rgba(255, 236, 140, ${0.9 * (1 - sp)})`;
      ctx.beginPath();
      ctx.arc(w * 0.66 + Math.cos(ang) * rad, h * 0.5 + Math.sin(ang) * rad, u * 0.006, 0, TAU);
      ctx.fill();
    }
  }
}

/** Ptaki nad klasztorem. */
function drawBirds(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number) {
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const x = w * 0.5 + dir * (hash(i) * 0.4 + t * 0.12) * w;
    const y = h * (0.16 + hash(i + 5) * 0.16) + Math.sin(time * 2 + i) * u * 0.01;
    const flap = Math.sin(time * 9 + i * 1.4) * 0.5 + 0.5;
    ctx.strokeStyle = '#39404d';
    ctx.lineWidth = u * 0.005;
    ctx.beginPath();
    ctx.moveTo(x - u * 0.02, y + flap * u * 0.01);
    ctx.quadraticCurveTo(x - u * 0.008, y - u * 0.008, x, y);
    ctx.quadraticCurveTo(x + u * 0.008, y - u * 0.008, x + u * 0.02, y + flap * u * 0.01);
    ctx.stroke();
  }
}

/** Rączka (pałąk) w autobusie — kołysze się z opóźnieniem względem hamowania. */
function drawBusStrap(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  // Pasek wisi dokładnie tam, gdzie Andrzej łapie go ręką przy hamowaniu
  // (wcześniej bujał się hen z boku i nie miał z nim kontaktu).
  const swing = Math.sin(time * 2.4) * 0.16 + Math.sin(time * 5.1) * 0.05;
  const topY = h * 0.12;
  const strapX = w * 0.6;
  ctx.save();
  ctx.translate(strapX, topY);
  ctx.rotate(swing);
  ctx.strokeStyle = INK;
  ctx.lineWidth = u * 0.008;
  ctx.beginPath();
  // Długość paska dobrana do wysokości dłoni Andrzeja w obu kadrach —
  // wcześniej uchwyt kończył się 50 px nad dłonią („łapanie” obok rury).
  const strapLen = h * (h > w ? 0.47 : 0.375);
  ctx.moveTo(0, 0);
  ctx.lineTo(0, strapLen);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-u * 0.05, strapLen, u * 0.1, u * 0.032, u * 0.015);
  ctx.fillStyle = '#ffd84a';
  fillStroke(ctx, '#ffd84a', u * 0.006);
  ctx.restore();
  // Pasek ruchu w drugą stronę
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = u * 0.004;
  ctx.beginPath();
  ctx.arc(strapX, topY, h * 0.24, 1.2 + swing, 1.6 + swing);
  ctx.stroke();
}

/** Błyski aparatów w tłumie gapiów. */
function drawCameraFlashes(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  for (let i = 0; i < 6; i++) {
    const cycle = (time * 1.6 + hash(i) * 3) % 2.2;
    if (cycle > 0.18) continue;
    const x = w * (0.08 + hash(i * 2.7) * 0.84);
    const y = h * (0.6 + hash(i * 4.1) * 0.22);
    const r = u * 0.05 * (0.5 + cycle * 2);
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
}

/** Rzut pięciozłotówką od LeBrona do Andrzeja — z obrotem i błyskiem. */
function drawCoinToss(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, t: number) {
  // Złota pięciozłotówka leci z balkonu (dłoń LeBrona) prosto w ROZDZIAWIONE
  // usta Andrzeja, wpada do środka — a od 0,78 t Andrzej dusi się nią do
  // końca ujęcia (gulka w gardle zostaje).
  const fromX = w * 0.5;
  const fromY = h * 0.46;
  // Usta Andrzeja. Wcześniej moneta kończyła bieg na brodzie (0,34/0,752),
  // czyli dokładnie na linii ust, i wyglądała jak przyklejona do twarzy tarcza.
  const mouthX = w * 0.336;
  const mouthY = h * 0.736;
  const touchAt = 0.64; // moneta dotyka ust
  const gulpAt = 0.78; // znika w gardle
  if (t < 0.16) return;
  const flight = easeInOut(lerp01(t, 0.16, touchAt));
  const spin = flight * Math.PI * 5;
  // W ustach moneta maleje i gaśnie (perspektywa), więc naprawdę „wpada”.
  const inside = clamp01((t - touchAt) / Math.max(0.001, gulpAt - touchAt));
  // Moneta maleje w locie (perspektywa), więc przy ustach jest mniejsza od
  // jamy ustnej i naprawdę do niej wpada.
  const coinSize = u * 0.07 * (1 - 0.45 * flight) * (1 - inside);
  const x = lerp(fromX, mouthX, flight);
  const y = lerp(fromY, mouthY, flight) - Math.sin(flight * Math.PI) * u * 0.1;
  if (coinSize > 0.002 * u) {
    const gold = getKrakowPhoto('/assets/krakow/moneta-5zl.png');
    ctx.save();
    ctx.translate(x, y);
    if (photoReady(gold)) {
      const flip = Math.cos(spin);
      // Moneta nie może zniknąć w połowie obrotu (0,14 czytało się jak rozmaz).
      ctx.scale(Math.max(0.3, Math.abs(flip)), 1);
      drawPhoto(ctx, gold!, 0, 0, coinSize, Math.sin(spin) * 0.3);
    } else {
      ctx.scale(Math.cos(spin) || 0.2, 1);
      ctx.beginPath();
      ctx.arc(0, 0, coinSize * 0.5, 0, TAU);
      fillStroke(ctx, '#e8c33c', u * 0.008);
    }
    ctx.restore();
  }
  // Ślad lotu — tylko w powietrzu, przy ustach gaśnie.
  if (flight < 0.98) {
    ctx.save();
    ctx.globalAlpha = 1 - flight * 0.6;
    ctx.strokeStyle = 'rgba(255, 223, 120, 0.5)';
    ctx.lineWidth = u * 0.005;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    for (let i = 1; i <= 8; i++) {
      const q = (flight * i) / 8;
      ctx.lineTo(lerp(fromX, mouthX, q), lerp(fromY, mouthY, q) - Math.sin(q * Math.PI) * u * 0.1);
    }
    ctx.stroke();
    ctx.restore();
  }
  // „Gulp”: drobny błysk w ustach w momencie połknięcia. Duże pierścienie
  // zasłaniały całe usta i gubiły się w ciemnej owalnej jamie ustnej.
  if (t >= touchAt && t < gulpAt + 0.06) {
    const g = clamp01((t - touchAt) / Math.max(0.001, gulpAt - touchAt));
    ctx.save();
    ctx.globalAlpha = 0.55 * (1 - g);
    ctx.strokeStyle = '#fff6c9';
    ctx.lineWidth = u * 0.0032;
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY, u * (0.012 + g * 0.02), u * (0.008 + g * 0.012), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  // Duszenie do końca ujęcia. Gulka najpierw zjeżdża z ust do krtani —
  // sam ruch czyta się jak „przełknął”, stojąca kulka wyglądała jak guzik
  // na kołnierzu koszuli.
  if (t >= gulpAt) {
    const k = clamp01((t - gulpAt) / 0.12);
    const slide = clamp01((t - gulpAt) / 0.09);
    drawCoinChoke(ctx, u, mouthX, mouthY, u * (0.002 + 0.016 * slide), t, 0.4 + 0.6 * k);
  }
}

/**
 * Skutek połknięcia pięciozłotówki: moneta widoczna jako gulka w krtani,
 * krople potu i kreski dławienia. Rysowane w warstwie PRZED obsadą, więc
 * leży NA postaci — tak samo jak moneta w locie.
 */
function drawCoinChoke(
  ctx: CanvasRenderingContext2D,
  u: number,
  mouthX: number,
  mouthY: number,
  throatDrop: number,
  time: number,
  intensity = 1,
  // Poziomy środek twarzy (skronie do potu) — twarze w kadrach są przesunięte
  // względem ust, a bez tego kropla potu wypadała za policzkiem.
  templeX = mouthX - u * 0.028
) {
  // Gulka siedzi w KRTANI: mniejsza i niżej niż usta, inaczej czyta się jak
  // moneta zatkana w wargach (zgłoszenie właściciela: „zatrzymuje się w ustach”).
  const r = u * 0.016 * intensity;
  const bumpY = mouthY + throatDrop;
  // Gulka: moneta utkwiła w gardle i prześwituje przez skórę.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(mouthX, bumpY, r, r * 0.92, 0, 0, TAU);
  fillStroke(ctx, '#f4e6ae', u * 0.0045);
  ctx.beginPath();
  ctx.ellipse(mouthX, bumpY, r * 0.62, r * 0.56, 0, 0, TAU);
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = u * 0.0036;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mouthX - r * 0.3, bumpY - r * 0.32, r * 0.15, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.restore();
  // Pot: krople spływają po SKRONIACH (przy oczach wyglądały jak niebieski
  // cień do powiek, a nie pot).
  for (let i = 0; i < 3; i++) {
    const ph = (time * 0.55 + i * 0.34) % 1;
    const dir = i % 2 === 0 ? -1 : 1;
    const sx = templeX + dir * u * (0.055 + (i === 2 ? 0.012 : 0));
    // Start przy linii włosów, nie na wysokości oczu (tam kropla czytała się
    // jak niebieski cień do powiek).
    const sy = mouthY - u * 0.075 + ph * u * 0.022;
    ctx.save();
    ctx.globalAlpha = 0.85 * (1 - ph);
    ctx.beginPath();
    ctx.ellipse(sx, sy, u * 0.005, u * 0.008, dir * 0.35, 0, TAU);
    fillStroke(ctx, '#8fd0f2', u * 0.0026);
    ctx.restore();
  }
  // Kreski dławienia po bokach ust.
  ctx.save();
  ctx.strokeStyle = 'rgba(14,16,20,0.5)';
  ctx.lineWidth = u * 0.0032;
  const pulse = 0.6 + 0.4 * Math.abs(Math.sin(time * 3.2));
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const a = dir * (0.55 + i * 0.3);
      const r0 = r * 1.5;
      const r1 = r0 + r * (0.5 + i * 0.22) * pulse;
      ctx.beginPath();
      ctx.moveTo(mouthX + Math.cos(a) * r0, mouthY + Math.sin(a) * r0 * 0.7);
      ctx.lineTo(mouthX + Math.cos(a) * r1, mouthY + Math.sin(a) * r1 * 0.7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Iskierki na finał (żółta klamra). */
function drawSparkles(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  for (let i = 0; i < 10; i++) {
    const blink = Math.sin(time * (2 + hash(i) * 2) + i * 1.7) * 0.5 + 0.5;
    const x = w * (0.05 + hash(i * 3.1) * 0.9);
    const y = h * (0.12 + hash(i * 6.2) * 0.6);
    const r = u * 0.012 * (0.4 + blink);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.5 * blink;
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.5, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.5, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}


/** Delikatny kurz w świetle studyjnym — gwarantuje ruch także na statycznych kartach narratora. */
function drawAmbientMotes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  time: number,
  alpha: number,
  speed = 1
) {
  // Wydajność: 18 osobnych filli na klatkę to 18 zmian stanu. Rysujemy je
  // w trzech wiązkach (po jasności) — identyczny obraz, ~6× mniej wywołań.
  const count = 18;
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    let any = false;
    for (let i = band; i < count; i += 3) {
      const cycle = (time * (0.06 + hash(i) * 0.07) * speed + hash(i * 3.7)) % 1;
      const x = w * hash(i * 5.1) + Math.sin(time * 0.7 + i) * u * 0.05;
      const y = h * (1.05 - cycle * 1.1);
      const r = u * (0.0035 + hash(i * 8.3) * 0.0055);
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
      any = true;
    }
    if (!any) continue;
    ctx.globalAlpha = alpha * (0.35 + band * 0.22);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Pasmo dymu unoszące się nad automatem w kasynie. */
function drawCasinoSmoke(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const ph = (time * 0.22 + i * 0.33) % 1;
    const x = w * (0.68 + i * 0.06) + Math.sin(time * 0.8 + i) * u * 0.05;
    const y = h * (0.8 - ph * 0.58);
    const r = u * (0.05 + ph * 0.11);
    const grad = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    grad.addColorStop(0, `rgba(220, 226, 240, ${0.13 * (1 - ph)})`);
    grad.addColorStop(1, 'rgba(220, 226, 240, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 6. NOWE UJĘCIA ZE SCENARIUSZA (Rev 31 — wersja 1:1)
//    Wszystko poniżej liczone jest z `time`/`t`, więc każda klatka jest inna.
// ---------------------------------------------------------------------------

/**
 * Scena 3 — zbliżenie na kieszeń: dłoń wyciąga dwa złote i pięćdziesiąt groszy.
 * Rysowane w warstwie ZA obsadą (narrator mówi na pierwszym planie), ale to
 * dłoń jest bohaterem ujęcia, więc dostaje cały kadr.
 */
/**
 * Scena 21–22: Andrzej naprawdę trzyma uchwyt bramy (nie „lata” z rękami
 * w górze). Dłoń rysowana jest dokładnie na mosiężnym kółku z tła.
 */
function drawGateGrip(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  const hx = w * 0.452;
  const hy = h * 0.745;
  const r = u * 0.026;
  // Mosiężne kółko
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, TAU);
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = Math.max(4, u * 0.012);
  ctx.stroke();
  ctx.strokeStyle = '#e5c04a';
  ctx.lineWidth = Math.max(2, u * 0.006);
  ctx.stroke();
  // Dłoń zaciśnięta na kółku + krótkie przedramię do sylwetki
  const fist = u * 0.03;
  ctx.strokeStyle = '#0e1014';
  ctx.lineWidth = u * 0.032;
  ctx.beginPath();
  ctx.moveTo(hx + fist * 0.6, hy + fist * 0.5);
  ctx.lineTo(hx + fist * 1.5, hy + fist * 1.9);
  ctx.stroke();
  ctx.strokeStyle = '#8f959f';
  ctx.lineWidth = u * 0.022;
  ctx.beginPath();
  ctx.moveTo(hx + fist * 0.6, hy + fist * 0.5);
  ctx.lineTo(hx + fist * 1.5, hy + fist * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx, hy, fist, 0, TAU);
  fillStroke(ctx, '#f2bb8f', Math.max(3, u * 0.007));
  ctx.strokeStyle = 'rgba(14,16,20,0.5)';
  ctx.lineWidth = Math.max(2, fist * 0.14);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(hx + i * fist * 0.4, hy, fist * 0.38, -0.4, 1.0);
    ctx.stroke();
  }
  // Lekkie drżenie zmęczonej ręki
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgba(255,255,255,${0.10 + 0.08 * Math.sin(time * 3)})`;
  ctx.beginPath();
  ctx.arc(hx - fist * 0.35, hy - fist * 0.45, fist * 0.3, 0, TAU);
  ctx.fill();
}

/**
 * Scena 15: wieża, na której stoi hejnalista, łamie się pod nim. Górna część
 * przechyla się i odpada, na bruk lecą cegły, a hejnalista (osobna postać)
 * spada z kadru — nowy gag zamówiony przez właściciela.
 */
function drawBelfryCollapse(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, t: number) {
  const bx = w * 0.9;
  const baseY = h * 0.82;
  const tw = w * 0.075;
  const th = h * 0.4;
  const splitAt = h * 0.3;
  const fall = clamp01((t - 0.26) / 0.5);
  const tilt = fall * 0.9;
  const drop = fall * fall * h * 0.34;

  // Dolna, nienaruszona część wieży
  ctx.beginPath();
  ctx.rect(bx - tw / 2, baseY - (th - splitAt), tw, th - splitAt);
  fillStroke(ctx, '#c9b79b', Math.max(3, u * 0.006));
  // Okno
  ctx.fillStyle = 'rgba(20,24,32,0.65)';
  ctx.beginPath();
  ctx.roundRect(bx - tw * 0.16, baseY - (th - splitAt) * 0.55, tw * 0.32, (th - splitAt) * 0.32, tw * 0.1);
  ctx.fill();
  // Urwany strop
  ctx.strokeStyle = '#8c7f6a';
  ctx.lineWidth = Math.max(3, u * 0.008);
  ctx.beginPath();
  ctx.moveTo(bx - tw / 2, baseY - (th - splitAt));
  for (let i = 1; i < 5; i++) {
    ctx.lineTo(bx - tw / 2 + (tw * i) / 4, baseY - (th - splitAt) + (i % 2 ? -u * 0.014 : u * 0.01));
  }
  ctx.stroke();

  // Górna część: pochyla się i spada
  ctx.save();
  ctx.translate(bx, baseY - (th - splitAt));
  ctx.rotate(tilt);
  ctx.translate(0, drop);
  ctx.beginPath();
  ctx.rect(-tw / 2, -splitAt, tw, splitAt);
  fillStroke(ctx, '#d8c8ac', Math.max(3, u * 0.006));
  // Galeryjka
  ctx.beginPath();
  ctx.rect(-tw * 0.72, -splitAt - u * 0.02, tw * 1.44, u * 0.024);
  fillStroke(ctx, '#b8a888', Math.max(3, u * 0.005));
  // Dzwon
  ctx.fillStyle = '#c9962f';
  ctx.beginPath();
  ctx.arc(0, -splitAt * 0.55, tw * 0.22, Math.PI, TAU);
  ctx.fill();
  ctx.restore();

  // Cegły i pył
  if (fall > 0.05) {
    for (let i = 0; i < 9; i++) {
      const seed = hash(i * 2.7);
      const p = clamp01(fall - seed * 0.35);
      const cx = bx - tw + hash(i * 5.3) * tw * 2;
      const cy = baseY - (th - splitAt) * 0.4 + p * p * h * 0.42;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p * 4 + seed * 3);
      ctx.beginPath();
      ctx.rect(-u * 0.012, -u * 0.009, u * 0.024, u * 0.018);
      fillStroke(ctx, i % 2 ? '#b0705a' : '#9b9384', Math.max(2, u * 0.004));
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.35 * (1 - fall * 0.4);
    ctx.fillStyle = '#cbbfa6';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(bx + (i - 1.5) * u * 0.06, baseY - u * 0.05 - fall * h * 0.05, u * 0.08, u * 0.03, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Układ jednorękiego bandyty dla scen 5/6/7a/7b.
 * W 9:16 kadr jest wąski — automat musi zejść w lewo i zmaleć, żeby obok
 * niego zmieścił się bohater (inaczej zasłania ekran z komunikatem).
 */
export function krakowSlotLayout(w: number, h: number) {
  // Skala tak dobrana, żeby automat (kabinet ~1,8 m) był tylko trochę wyższy
  // od stojącego obok bohatera — przy 0,94 maszyna była 1,35× jego wzrostu
  // i wyglądała jak szafa.
  // `cx` 0,52 → 0,49 (16:9): przy 0,80 skali wajcha odjechała w stronę
  // bohatera i po szarpnięciu chowała się za jego sylwetką — dłoń trzymała
  // gałkę, której widz nie widział. Teraz wajcha stoi w luce między nimi.
  return h > w
    ? { cx: 0.42, baseY: 0.86, scale: 0.7 }
    : { cx: 0.49, baseY: 0.83, scale: 0.8 };
}

/**
 * Scena 6: pozycja gałki wajchy w układzie scenografii (przed kamerą).
 * Liczona z TEJ SAMEJ geometrii co wajcha w `drawSlotMachine` (pivot, długość
 * ramienia, kąt), więc dłoń bohatera naprawdę siedzi na gałce przez całe
 * szarpnięcie — wcześniej wajcha jechała w prawo, a ręka rysowana osobno.
 */
export function krakowLeverKnob(
  w: number,
  h: number,
  u: number,
  t: number,
  opts: { cx: number; baseY: number; scale: number }
) {
  const cw = u * 0.34 * opts.scale;
  const ch = cw * 1.72;
  const baseY = h * opts.baseY;
  const leverX = w * opts.cx + cw * 0.5;
  const pivotY = baseY - ch * 0.24;
  const pullDown = easeOut(lerp01(t, 0.16, 0.4));
  const springBack = easeInOut(lerp01(t, 0.62, 0.92));
  const angle = lerp(-0.28, 1.15, pullDown) - lerp(0, 1.43, springBack);
  const r = ch * 0.12 + cw * 0.02;
  // Automat podskakuje po szarpnięciu — gałka (i ręka) musi podskoczyć razem z nim.
  const hop = Math.sin(clamp01((t - 0.32) / 0.2) * Math.PI) * ch * 0.06;
  return {
    x: leverX + Math.sin(angle) * r,
    y: pivotY - Math.cos(angle) * r - hop,
    radius: cw * 0.058,
    cw,
    ch,
    pivotX: leverX,
    pivotY,
    angle,
  };
}



/** Czerwony dywan wyjazdowy odrzutowca (scena 12) — leży na płycie Rynku. */
function drawRedCarpet(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number) {
  const grow = easeOut(lerp01(t, 0, 0.45));
  // Dywan leży PŁASKO na bruku: pas od drzwi samolotu w prawo, do stóp
  // LeBrona. Wcześniej był klinem „do kamery”, który chował się pod napisami
  // i wyglądał jak deska przyklejona do kadłuba.
  const left = w * 0.19;
  const right = lerp(w * 0.22, w * 0.76, grow);
  const topY = h * 0.788;
  const botY = h * 0.856;
  ctx.beginPath();
  ctx.moveTo(left, topY);
  ctx.lineTo(right, topY + h * 0.004);
  ctx.lineTo(right, botY + h * 0.004);
  ctx.lineTo(left, botY);
  ctx.closePath();
  ctx.fillStyle = '#a51f2e';
  fillStroke(ctx, '#a51f2e', u * 0.008);
  // Złote lamówki wzdłuż krawędzi
  ctx.strokeStyle = '#f2c200';
  ctx.lineWidth = u * 0.006;
  ctx.beginPath();
  ctx.moveTo(left, topY + u * 0.008);
  ctx.lineTo(right, topY + h * 0.004 + u * 0.008);
  ctx.moveTo(left, botY - u * 0.008);
  ctx.lineTo(right, botY + h * 0.004 - u * 0.008);
  ctx.stroke();
  // Poprzeczne prążki — czytają się jak bieżnik dywanu
  ctx.strokeStyle = 'rgba(242, 194, 0, 0.35)';
  ctx.lineWidth = u * 0.003;
  const steps = 7;
  const span = Math.max(0, right - left);
  for (let i = 1; i < steps; i++) {
    const px = left + (span * i) / steps;
    ctx.beginPath();
    ctx.moveTo(px, topY + h * 0.002);
    ctx.lineTo(px, botY);
    ctx.stroke();
  }
  // Blask przesuwający się po dywanie (dywan nie może stać w miejscu)
  const sheen = (time * 0.28) % 1;
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(left + span * sheen, topY);
  ctx.lineTo(left + span * sheen + w * 0.05, topY);
  ctx.lineTo(left + span * sheen + w * 0.07, botY);
  ctx.lineTo(left + span * sheen + w * 0.02, botY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Złoty łańcuch na szyi LeBrona-patrota (sceny 18, 21, 22). Rysowany w warstwie
 * przed obsadą, bo w scenariuszu patron „wrzuca go na szyję” już po habicie —
 * postać nie ma własnego akcesorium, więc łańcuch jest osobną animacją.
 */
function drawGoldChain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  time: number,
  cx: number,
  cy: number,
  rx: number
) {
  const links = 9;
  const sway = Math.sin(time * 1.6) * u * 0.004;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < links; i++) {
    const p = i / (links - 1);
    // Łuk łańcucha: opada na mostek i wraca do ramion
    const x = cx + (p - 0.5) * rx * 2 + sway * Math.sin(p * Math.PI);
    const y = cy + Math.sin(p * Math.PI) * rx * 0.42;
    ctx.beginPath();
    ctx.ellipse(x, y, u * 0.009, u * 0.013, 0, 0, TAU);
    ctx.strokeStyle = '#8a6a1a';
    ctx.lineWidth = u * 0.004;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, u * 0.0065, u * 0.0105, 0, 0, TAU);
    ctx.strokeStyle = '#f7d24a';
    ctx.lineWidth = u * 0.0035;
    ctx.stroke();
  }
  // Medalik z krzyżem na końcu łuku
  const px = cx + sway;
  const py = cy + rx * 0.42 + u * 0.02;
  const pr = u * 0.022;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TAU);
  ctx.fillStyle = '#f7d24a';
  fillStroke(ctx, '#f7d24a', u * 0.005);
  ctx.strokeStyle = '#8a6a1a';
  ctx.lineWidth = u * 0.005;
  ctx.beginPath();
  ctx.moveTo(px, py - pr * 0.62);
  ctx.lineTo(px, py + pr * 0.62);
  ctx.moveTo(px - pr * 0.4, py - pr * 0.16);
  ctx.lineTo(px + pr * 0.4, py - pr * 0.16);
  ctx.stroke();
  // Błysk metalu
  ctx.globalAlpha = 0.4 + 0.4 * Math.sin(time * 3.1);
  ctx.strokeStyle = '#fff6cf';
  ctx.lineWidth = u * 0.004;
  ctx.beginPath();
  ctx.arc(px, py, pr * 0.82, -1.1, -0.3);
  ctx.stroke();
  ctx.restore();
}

/** Spadające odłamki murów po urwaniu hejnału (scena 14). */
/**
 * Scena 14 — Rynek widziany z wieży zamienia się w gruzy.
 * Pod napisem „cały krakowski rynek zamienił się w wielką kupę gruzu” w tle
 * stały nietknięte kamienice, więc żart nie miał pokrycia w obrazie.
 * Teraz z płyty Rynku podnosi się morze odłamków i zasypuje kamienice —
 * zostają tylko dachy, dokładnie jak „kupa gruzu” z narracji.
 */
function drawTowerRuin(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  u: number,
  time: number,
  t: number
) {
  const p = clamp01((t - 0.22) / 0.55);
  if (p <= 0) return;
  const cityBottom = h * 0.78;
  // Kurz zaczyna się dopiero nad dachami i od pełnej przezroczystości.
  // Wcześniej prostokąt kurzu startował twardą krawędzią na 0,6 h, czyli
  // dokładnie na wysokości brody hejnalisty — twarz była przecięta jasnym
  // pasem, jakby przed kamerą stała szyba.
  const dustTop = h * 0.52;
  const dust = ctx.createLinearGradient(0, dustTop, 0, cityBottom);
  dust.addColorStop(0, 'rgba(176,160,138,0)');
  dust.addColorStop(0.45, `rgba(176,160,138,${0.3 * p})`);
  dust.addColorStop(1, `rgba(150,134,114,${0.46 * p})`);
  ctx.fillStyle = dust;
  ctx.fillRect(0, dustTop, w, cityBottom - dustTop);

  // Morze gruzu podnosi się z płyty Rynku i zakrywa dolną część kamienic.
  // W pionie podnosi się płycej — przy 0,155 h zasypywało hejnalistę po szyję.
  const isVert = h > w;
  const rubbleTop = cityBottom - p * h * (isVert ? 0.08 : 0.145);
  ctx.beginPath();
  ctx.moveTo(-2, cityBottom + 2);
  let k = 0;
  for (let x = -2; x <= w + 2; x += w / 26, k++) {
    // Niższe zęby: wysoki gruz sięgał hejnaliście do ust i wyglądał jak
    // deska przeciągnięta przez twarz.
    const jag = h * (0.008 + hash(k * 3.7) * 0.016);
    const y = rubbleTop + jag + Math.sin(time * 0.6 + k * 1.7) * u * 0.004;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w + 2, cityBottom + 2);
  ctx.closePath();
  fillStroke(ctx, '#a89d8b', u * 0.006);

  // Faktura: jasne kamienie, ciemne szczeliny i wysypane belki.
  for (let i = 0; i < 26; i++) {
    const sx = w * (0.01 + hash(i * 2.3) * 0.98);
    const sy = rubbleTop + hash(i * 7.7) * (cityBottom - rubbleTop);
    const sw2 = u * (0.02 + hash(i * 5.3) * 0.04);
    const sh2 = u * (0.012 + hash(i * 4.1) * 0.022);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((hash(i * 6.6) - 0.5) * 0.9);
    ctx.beginPath();
    ctx.rect(-sw2 / 2, -sh2 / 2, sw2, sh2);
    fillStroke(ctx, ['#cfc7b8', '#b9b2a4', '#8d8577', '#6f675c'][i % 4], u * 0.0035);
    ctx.restore();
  }

  // Kłęby kurzu nad gruzami. Miękki brzeg: płaska elipsa z twardą krawędzią
  // przecinała twarz hejnalisty poziomym pasem i wyglądała jak szyba przed
  // kamerą.
  for (let i = 0; i < 7; i++) {
    const cx = w * (0.08 + hash(i * 5.1) * 0.86);
    const cy = rubbleTop + h * (0.02 + hash(i * 2.7) * 0.05) - Math.sin(time * 0.8 + i) * u * 0.006;
    const r = u * (0.08 + hash(i * 9.2) * 0.08) * (0.55 + p * 0.65);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.46);
    const mist = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
    mist.addColorStop(0, `rgba(214,200,178,${0.42 * p})`);
    mist.addColorStop(0.72, `rgba(214,200,178,${0.2 * p})`);
    mist.addColorStop(1, 'rgba(214,200,178,0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawDebris(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number, t: number) {
  const start = 0.44;
  const p = clamp01((t - start) / 0.5);
  if (p <= 0) return;
  for (let i = 0; i < 16; i++) {
    const seed = hash(i * 3.17);
    const fall = (p * (0.7 + seed * 0.9) + seed) % 1;
    // Odłamki lecą w warstwie PRZED obsadą, więc nie mogą przelatywać przez
    // twarz hejnalisty — klocki trafiały dokładnie w źrenice i czytały się
    // jak taśma na okularach. Środkowy pas kadru (0,3–0,7 w) zostaje wolny.
    let fx = 0.04 + hash(i * 7.3) * 0.92;
    if (fx > 0.3 && fx < 0.7) fx = hash(i * 5.9) < 0.5 ? 0.03 + hash(i * 7.3) * 0.25 : 0.72 + hash(i * 7.3) * 0.25;
    const x = w * fx;
    const y = -u * 0.08 + fall * h * 1.02;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(fall * 6 + seed * 3 + time * 0.2);
    const bw = u * 0.04 * (0.6 + seed * 0.8);
    const bh = u * 0.028 * (0.6 + hash(i * 1.7) * 0.8);
    ctx.beginPath();
    ctx.rect(-bw / 2, -bh / 2, bw, bh);
    ctx.fillStyle = ['#b9b2a4', '#8d8577', '#d6cfc0'][i % 3];
    fillStroke(ctx, ['#b9b2a4', '#8d8577', '#d6cfc0'][i % 3], u * 0.005);
    ctx.restore();
  }
}

/**
 * Balkon nad bramą klasztoru (sceny 21–22). Bez niego LeBron „patrzył z góry”,
 * lewitując nad wejściem — a tak stoi na płycie z wspornikami i naprawdę jest
 * wyżej od Andrzeja, który wrzeszczy z dołu.
 */
function drawGateBalcony(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  const bx = w * 0.315;
  const bw = w * 0.37;
  const topY = h * 0.44;
  const th = h * 0.042; // grubsza płyta — cienka „deska” czytała się jak listwa

  // Wnęka drzwi, z których patron wyszedł na balkon. Bez niej płyta wisiała
  // na gołej, płaskiej ścianie i wyglądała jak przyklejona deska.
  const dx = w * 0.45;
  const dw = u * 0.14;
  const dTop = topY - h * 0.15;
  ctx.beginPath();
  ctx.moveTo(dx - dw / 2, topY + th * 0.4);
  ctx.lineTo(dx - dw / 2, dTop);
  ctx.quadraticCurveTo(dx, dTop - dw * 0.5, dx + dw / 2, dTop);
  ctx.lineTo(dx + dw / 2, topY + th * 0.4);
  ctx.closePath();
  ctx.fillStyle = '#453a2c';
  fillStroke(ctx, '#453a2c', u * 0.011);
  // Ciepłe światło w głębi wnęki
  const glow = ctx.createLinearGradient(0, dTop, 0, topY);
  glow.addColorStop(0, 'rgba(255, 226, 150, 0.6)');
  glow.addColorStop(1, 'rgba(255, 226, 150, 0.1)');
  ctx.beginPath();
  ctx.moveTo(dx - dw * 0.3, topY);
  ctx.lineTo(dx - dw * 0.3, dTop + dw * 0.2);
  ctx.quadraticCurveTo(dx, dTop - dw * 0.16, dx + dw * 0.3, dTop + dw * 0.2);
  ctx.lineTo(dx + dw * 0.3, topY);
  ctx.closePath();
  ctx.fillStyle = glow;
  ctx.fill();
  // Framuga
  ctx.strokeStyle = '#e6dcc6';
  ctx.lineWidth = u * 0.012;
  ctx.beginPath();
  ctx.moveTo(dx - dw * 0.56, topY);
  ctx.lineTo(dx - dw * 0.56, dTop + dw * 0.1);
  ctx.quadraticCurveTo(dx, dTop - dw * 0.48, dx + dw * 0.56, dTop + dw * 0.1);
  ctx.lineTo(dx + dw * 0.56, topY);
  ctx.stroke();

  // Cień pod balkonem (na elewacji)
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#0e1014';
  ctx.beginPath();
  ctx.rect(bx + u * 0.02, topY + th, bw - u * 0.04, h * 0.022);
  ctx.fill();
  ctx.restore();

  // Wsporniki — łukowe konsole zamiast trójkątów
  for (let i = 0; i < 3; i++) {
    const cx0 = bx + bw * (0.18 + i * 0.32);
    ctx.beginPath();
    ctx.moveTo(cx0 - u * 0.03, topY + th);
    ctx.quadraticCurveTo(cx0, topY + th + u * 0.075, cx0 + u * 0.03, topY + th);
    ctx.closePath();
    fillStroke(ctx, '#cfc3a9', u * 0.008);
  }

  // Płyta balkonu
  ctx.beginPath();
  ctx.roundRect(bx, topY, bw, th, u * 0.005);
  ctx.fillStyle = '#ded4bd';
  fillStroke(ctx, '#ded4bd', u * 0.011);
  // Gzyms
  ctx.beginPath();
  ctx.rect(bx - u * 0.006, topY - u * 0.014, bw + u * 0.012, u * 0.016);
  ctx.fillStyle = '#f4ecd8';
  fillStroke(ctx, '#f4ecd8', u * 0.008);
  // Szczeliny płyt
  ctx.strokeStyle = 'rgba(14,16,20,0.22)';
  ctx.lineWidth = u * 0.004;
  for (let i = 1; i < 5; i++) {
    const x = bx + (bw * i) / 5;
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x, topY + th);
    ctx.stroke();
  }

  // Balustrada na skrzydłach płyty (środek wolny — tam stoi patron)
  const railY = topY - u * 0.062;
  const wings: Array<[number, number]> = [
    [bx + u * 0.012, bx + bw * 0.26],
    [bx + bw * 0.74, bx + bw - u * 0.012],
  ];
  for (const [x0, x1] of wings) {
    // Tralki
    for (let i = 0; i < 4; i++) {
      const px = x0 + ((x1 - x0) * (i + 0.5)) / 4;
      ctx.beginPath();
      ctx.moveTo(px - u * 0.007, topY);
      ctx.lineTo(px - u * 0.007, railY + u * 0.008);
      ctx.quadraticCurveTo(px, railY - u * 0.004, px + u * 0.007, railY + u * 0.008);
      ctx.lineTo(px + u * 0.007, topY);
      ctx.closePath();
      fillStroke(ctx, '#e9e0ca', u * 0.006);
    }
    // Pochwyt
    ctx.beginPath();
    ctx.roundRect(x0 - u * 0.01, railY, x1 - x0 + u * 0.02, u * 0.016, u * 0.008);
    fillStroke(ctx, '#f4ecd8', u * 0.008);
  }

  // Delikatny cień przesuwa się po płycie (nic nie stoi jak deska)
  const sway = Math.sin(time * 0.6) * 0.5 + 0.5;
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#0e1014';
  ctx.beginPath();
  ctx.rect(bx + bw * (0.06 + sway * 0.7), topY, bw * 0.16, th);
  ctx.fill();
  ctx.restore();
}

/** Finałowy podział kadru: złota lewa połowa, zimna prawa (scena 23). */
function drawSplitPanels(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  // Dwa światy: ZIMNA mżawka po LEWEJ (biedny Andrzej) i ZŁOTO po PRAWEJ
  // (on w garniturze, z tabliczką „ZASTĘPCA”). Wcześniej było odwrotnie —
  // deszcz padał nad zastępcą (zgłoszenie właściciela).
  const splitX = w * 0.52;
  const cold = ctx.createLinearGradient(0, 0, splitX, 0);
  cold.addColorStop(0, '#1d293f');
  cold.addColorStop(1, '#3d4a63');
  ctx.fillStyle = cold;
  ctx.fillRect(0, 0, splitX, h);
  const warm = ctx.createLinearGradient(splitX, 0, w, 0);
  warm.addColorStop(0, '#ffb02e');
  warm.addColorStop(1, '#ffd94a');
  ctx.fillStyle = warm;
  ctx.fillRect(splitX, 0, w - splitX, h);
  // Promienie w złotej połowie
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  ctx.globalAlpha = 0.3;
  ctx.translate(w * 0.74, h * 0.5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + time * 0.12;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * u, Math.sin(a) * u);
    ctx.lineTo(Math.cos(a + 0.14) * u, Math.sin(a + 0.14) * u);
    ctx.closePath();
    ctx.fillStyle = '#fff4b8';
    ctx.fill();
  }
  ctx.restore();
  // Mżawka w zimnej połowie
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(180, 205, 235, 0.32)';
  ctx.lineWidth = u * 0.004;
  for (let i = 0; i < 26; i++) {
    const ph = (time * (0.5 + hash(i) * 0.4) + hash(i * 2.3)) % 1;
    const x = hash(i * 5.1) * splitX;
    const y = ph * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - u * 0.02, y + u * 0.06);
    ctx.stroke();
  }
  ctx.restore();
  // Świecąca szczelina między światami
  ctx.strokeStyle = '#fff6cf';
  ctx.lineWidth = u * 0.01;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  for (let i = 0; i <= 12; i++) {
    const y = (i / 12) * h;
    ctx.lineTo(splitX + Math.sin(i * 1.7 + time * 1.4) * u * 0.012, y);
  }
  ctx.stroke();
}

/** Tabliczka „ZASTĘPCA” przy awansowanym Andrzeju (scena 23). */
function drawDeputyPlaque(ctx: CanvasRenderingContext2D, w: number, h: number, u: number, time: number) {
  // Tabliczka wisi NAD awansowanym Andrzejem, a wodzidło naprawdę kończy się
  // na jego głowie — wcześniej przerywana kreska urywała się w powietrzu.
  const cx = w * 0.8;
  const cy = h * 0.3 + Math.sin(time * 2.1) * h * 0.008;
  const pw = Math.min(u * 0.42, w * 0.33);
  const ph = pw * 0.3;
  // Tabliczka wisi na pręcie z góry kadru — wodzidło do postaci kończyło się
  // w powietrzu i wyglądało jak urwany sznurek.
  ctx.strokeStyle = '#12141a';
  ctx.lineWidth = u * 0.008;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ph * 0.3);
  ctx.lineTo(cx, -u * 0.02);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - ph * 0.3, u * 0.014, 0, TAU);
  ctx.fillStyle = '#12141a';
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.07);
  ctx.beginPath();
  ctx.roundRect(-pw / 2, -ph / 2, pw, ph, u * 0.022);
  ctx.fillStyle = '#f2c200';
  fillStroke(ctx, '#f2c200', u * 0.012);
  ctx.beginPath();
  ctx.roundRect(-pw / 2 + u * 0.01, -ph / 2 + u * 0.01, pw - u * 0.02, ph - u * 0.02, u * 0.016);
  ctx.strokeStyle = '#8a6a00';
  ctx.lineWidth = u * 0.005;
  ctx.stroke();
  let fs = ph * 0.56;
  const maxW = pw * 0.82;
  for (let guard = 0; guard < 12; guard++) {
    ctx.font = `900 ${Math.max(6, Math.round(fs))}px "Space Grotesk", sans-serif`;
    if (ctx.measureText('ZASTĘPCA').width <= maxW) break;
    fs *= 0.92;
  }
  ctx.fillStyle = '#12141a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ZASTĘPCA', 0, ph * 0.03, maxW);
  ctx.restore();
}
