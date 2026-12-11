var INK = "#171717";
var PAPER = "#fffaf0";
var assetImages = /* @__PURE__ */ new Map();
var assetReady = /* @__PURE__ */ new Set();
function imageFor(slot) {
  if (typeof Image === "undefined") return null;
  if (!assetImages.has(slot)) {
    const image2 = new Image();
    image2.onload = () => assetReady.add(slot);
    image2.src = `/episode-assets/krakow/${slot}.svg`;
    assetImages.set(slot, image2);
  }
  const image = assetImages.get(slot);
  return assetReady.has(slot) && image.complete ? image : null;
}
function stroke(ctx, color = INK, width = 6) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}
function rect(ctx, x, y, w, h, fill, line2 = INK, radius = 0) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = line2;
  ctx.lineWidth = 6;
  ctx.beginPath();
  if (radius) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.stroke();
}
function text(ctx, value, x, y, size, color = INK, align = "center", weight = 800) {
  ctx.font = `${weight} ${size}px "Shantell Sans", "Comic Sans MS", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(2, size * 0.1);
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}
function sticker(ctx, slot, x, y, w, h, fallback) {
  const image = imageFor(slot);
  if (image) {
    ctx.save();
    ctx.drawImage(image, x, y, w, h);
    ctx.restore();
  } else fallback();
}
function oval(ctx, x, y, rx, ry, fill, line2 = INK, width = 6) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line2;
  ctx.lineWidth = width;
  ctx.stroke();
}
function line(ctx, x1, y1, x2, y2, color = INK, width = 7) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.stroke();
}
function world(ctx, w, h, draw) {
  ctx.save();
  ctx.scale(w / 1280, h / 720);
  draw();
  ctx.restore();
}
function sky(ctx, color = "#f4cb64", ground = "#d1b27e") {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 510, 1280, 210);
  line(ctx, 0, 510, 1280, 510, "#775e45", 7);
}
function narrator(ctx, x, y, scale = 1, gesture = "talk") {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  oval(ctx, 0, 0, 78, 86, PAPER, INK, 9);
  ctx.beginPath();
  ctx.moveTo(-32, -72);
  ctx.quadraticCurveTo(-14, -119, 3, -74);
  ctx.closePath();
  ctx.fillStyle = "#ffe600";
  ctx.fill();
  stroke(ctx, INK, 7);
  ctx.stroke();
  oval(ctx, -27, -8, 8, 11, INK, INK, 1);
  oval(ctx, 26, -8, 8, 11, INK, INK, 1);
  ctx.beginPath();
  ctx.moveTo(-9, 18);
  ctx.quadraticCurveTo(0, 26, 10, 18);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  rect(ctx, -67, 55, 134, 95, "#29313d", INK, 22);
  line(ctx, -56, 77, -108, gesture === "shrug" ? 44 : 20, INK, 18);
  line(ctx, 56, 77, 108, gesture === "wave" ? -5 : 28, INK, 18);
  line(ctx, -31, 148, -40, 198, INK, 14);
  line(ctx, 31, 148, 40, 198, INK, 14);
  text(ctx, "\u2708", 0, 98, 28, "#ffe600");
  ctx.restore();
}
function andrzej(ctx, x, y, scale = 1, mood = "poor", rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  oval(ctx, 0, -148, 55, 62, "#e5bd98", INK, 8);
  ctx.beginPath();
  ctx.moveTo(-53, -173);
  ctx.lineTo(-42, -207);
  ctx.lineTo(-18, -194);
  ctx.lineTo(1, -212);
  ctx.lineTo(20, -190);
  ctx.lineTo(49, -199);
  ctx.lineTo(51, -165);
  ctx.closePath();
  ctx.fillStyle = "#46342d";
  ctx.fill();
  stroke(ctx, INK, 6);
  ctx.stroke();
  oval(ctx, -19, -151, 5, 7, INK, INK, 1);
  oval(ctx, 19, -151, 5, 7, INK, INK, 1);
  line(ctx, -30, -168, -10, mood === "serious" ? -171 : -164, "#46342d", 6);
  line(ctx, 10, -164, 31, mood === "serious" ? -171 : -168, "#46342d", 6);
  if (mood === "serious") line(ctx, -13, -119, 13, -119, INK, 5);
  else if (mood === "smile" || mood === "suited") {
    ctx.beginPath();
    ctx.arc(0, -128, 15, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (mood === "angry") {
    line(ctx, -11, -123, 12, -123, INK, 7);
  } else {
    oval(ctx, 0, -127, 8, 10, "#2b1711", INK, 2);
  }
  for (const [sx, sy] of [[-27, -124], [-20, -116], [25, -122], [18, -115], [0, -113]]) oval(ctx, sx, sy, 2.3, 2.3, "#47332b", "#47332b", 1);
  const jacket = mood === "suited" ? "#26364c" : "#68727b";
  ctx.beginPath();
  ctx.moveTo(-52, -90);
  ctx.quadraticCurveTo(-73, -75, -78, 20);
  ctx.lineTo(78, 20);
  ctx.quadraticCurveTo(72, -74, 52, -90);
  ctx.closePath();
  ctx.fillStyle = jacket;
  ctx.fill();
  stroke(ctx, INK, 8);
  ctx.stroke();
  if (mood === "suited") {
    ctx.beginPath();
    ctx.moveTo(-18, -85);
    ctx.lineTo(0, -47);
    ctx.lineTo(18, -85);
    ctx.fillStyle = "#fff";
    ctx.fill();
    stroke(ctx, INK, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -47);
    ctx.lineTo(-10, 3);
    ctx.lineTo(0, 15);
    ctx.lineTo(10, 3);
    ctx.closePath();
    ctx.fillStyle = "#db3434";
    ctx.fill();
    stroke(ctx, INK, 3);
    ctx.stroke();
    rect(ctx, -45, -10, 92, 29, "#ffe600", INK, 5);
    text(ctx, "ZAST\u0118PCA", 1, 4, 17, INK);
    oval(ctx, 55, -173, 18, 12, "#141414", "#141414", 3);
    oval(ctx, -55, -173, 18, 12, "#141414", "#141414", 3);
    line(ctx, -37, -173, 37, -173, "#141414", 6);
  } else {
    line(ctx, -45, -68, 45, -68, "#9aa3aa", 3);
    for (let i = 0; i < 3; i += 1) oval(ctx, 0, -45 + i * 18, 3, 3, "#2c3034", "#2c3034", 1);
  }
  line(ctx, -43, 14, -52, 82, INK, 15);
  line(ctx, 43, 14, 52, 82, INK, 15);
  rect(ctx, -71, 78, 44, 15, "#343b43", INK, 5);
  rect(ctx, 27, 78, 44, 15, "#343b43", INK, 5);
  line(ctx, -68, -72, -102, -28, "#e5bd98", 15);
  line(ctx, 68, -72, 100, -30, "#e5bd98", 15);
  ctx.restore();
}
function lebron(ctx, x, y, scale = 1, robe = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  oval(ctx, 0, -210, 70, 78, "#8d5239", INK, 9);
  ctx.fillStyle = "#28201d";
  ctx.beginPath();
  ctx.ellipse(0, -264, 58, 16, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  oval(ctx, -24, -212, 7, 8, INK, INK, 1);
  oval(ctx, 24, -212, 7, 8, INK, INK, 1);
  line(ctx, -39, -235, -10, -242, "#2b211d", 7);
  line(ctx, 10, -242, 40, -235, "#2b211d", 7);
  ctx.beginPath();
  ctx.moveTo(-27, -178);
  ctx.quadraticCurveTo(0, -159, 30, -180);
  ctx.quadraticCurveTo(17, -149, 0, -152);
  ctx.quadraticCurveTo(-18, -151, -27, -178);
  ctx.fillStyle = "#35231e";
  ctx.fill();
  if (robe) {
    ctx.beginPath();
    ctx.moveTo(-74, -130);
    ctx.lineTo(75, -130);
    ctx.lineTo(116, 125);
    ctx.lineTo(-115, 125);
    ctx.closePath();
    ctx.fillStyle = "#e9dfc9";
    ctx.fill();
    stroke(ctx, INK, 10);
    ctx.stroke();
    line(ctx, 0, -126, 0, 123, "#b6a989", 6);
    ctx.beginPath();
    ctx.arc(0, -212, 84, Math.PI * 1.05, Math.PI * 1.95);
    ctx.strokeStyle = "#d0c4aa";
    ctx.lineWidth = 17;
    ctx.stroke();
    oval(ctx, 0, -14, 83, 15, "#d4a32d", "#754c12", 7);
    for (let i = 0; i < 7; i += 1) oval(ctx, -61 + i * 20, -11, 5, 5, "#ffe47a", "#9a701e", 2);
  } else {
    ctx.beginPath();
    ctx.moveTo(-70, -147);
    ctx.lineTo(70, -147);
    ctx.lineTo(101, 122);
    ctx.lineTo(-101, 122);
    ctx.closePath();
    ctx.fillStyle = "#7026a8";
    ctx.fill();
    stroke(ctx, INK, 10);
    ctx.stroke();
    line(ctx, 0, -132, 0, 116, "#d7a931", 12);
    text(ctx, "23", 0, -8, 66, "#ffc928");
    text(ctx, "LAKERS", 0, -91, 23, "#ffe9a0");
  }
  line(ctx, -65, -113, -125, -28, "#8d5239", 24);
  line(ctx, 65, -113, 125, -28, "#8d5239", 24);
  line(ctx, -125, -28, -143, 12, "#8d5239", 19);
  line(ctx, 125, -28, 143, 12, "#8d5239", 19);
  line(ctx, -48, 116, -54, 200, INK, 20);
  line(ctx, 48, 116, 54, 200, INK, 20);
  rect(ctx, -89, 196, 73, 22, "#f4f0e8", INK, 8);
  rect(ctx, 16, 196, 73, 22, "#f4f0e8", INK, 8);
  ctx.restore();
}
function worker(ctx, x, y, scale = 1, phase = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  oval(ctx, 0, -95, 35, 39, "#e1b991", INK, 6);
  rect(ctx, -32, -129, 64, 14, "#ffca37", INK, 5);
  ctx.beginPath();
  ctx.arc(0, -128, 34, Math.PI, Math.PI * 2);
  ctx.fillStyle = "#ffca37";
  ctx.fill();
  stroke(ctx, INK, 6);
  ctx.stroke();
  oval(ctx, -12, -96, 3, 4, INK, INK, 1);
  oval(ctx, 12, -96, 3, 4, INK, INK, 1);
  rect(ctx, -42, -55, 84, 95, "#f18a24", INK, 15);
  rect(ctx, -17, -50, 34, 88, "#ffe36e", "#d58a22", 5);
  const swing = Math.sin(phase * 5) * 19;
  line(ctx, -37, -32, -76, -4 + swing, "#e1b991", 14);
  line(ctx, 37, -32, 75, -46 - swing, "#e1b991", 14);
  line(ctx, -20, 40, -25, 93, INK, 13);
  line(ctx, 20, 40, 25, 93, INK, 13);
  ctx.restore();
}
function pigeon(ctx, x, y, scale = 1, time = 0, panicked = true) {
  const flap = Math.sin(time * 18 + x) * 20;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  oval(ctx, 0, 0, 24, 16, "#aeb9c5", INK, 4);
  oval(ctx, 18, -12, 12, 12, "#c4ced8", INK, 3);
  oval(ctx, 21, -14, 2.5, 3, INK, INK, 1);
  ctx.beginPath();
  ctx.moveTo(28, -9);
  ctx.lineTo(42, -4);
  ctx.lineTo(28, -1);
  ctx.fillStyle = "#e8a340";
  ctx.fill();
  stroke(ctx, INK, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.quadraticCurveTo(-19, -35 - flap, -7, -39 - flap);
  ctx.quadraticCurveTo(12, -31 - flap, 10, -5);
  ctx.fillStyle = "#8795a4";
  ctx.fill();
  stroke(ctx, INK, 3);
  ctx.stroke();
  line(ctx, -7, 13, -12, 24, "#b96b36", 3);
  line(ctx, 7, 13, 4, 24, "#b96b36", 3);
  if (panicked) text(ctx, "!", -23, -35, 23, "#db2d22");
  ctx.restore();
}
function market(ctx, time = 0, destroyed = false, monasteryOnly = false) {
  if (monasteryOnly) {
    sky(ctx, "#f6d989", "#bb9f77");
  } else {
    sky(ctx, "#7cc7ed", destroyed ? "#827c75" : "#c7b38d");
    rect(ctx, 790, 172, 267, 270, destroyed ? "#81776f" : "#e8d7b8", INK, 4);
    ctx.beginPath();
    ctx.moveTo(775, 178);
    ctx.lineTo(855, 68);
    ctx.lineTo(928, 178);
    ctx.closePath();
    ctx.fillStyle = destroyed ? "#716a62" : "#b64e3b";
    ctx.fill();
    stroke(ctx, INK, 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(922, 180);
    ctx.lineTo(987, 32);
    ctx.lineTo(1058, 180);
    ctx.closePath();
    ctx.fillStyle = destroyed ? "#716a62" : "#8d322c";
    ctx.fill();
    stroke(ctx, INK, 7);
    ctx.stroke();
    line(ctx, 988, 23, 988, 5, "#e2bc54", 5);
    for (let i = 0; i < 3; i += 1) {
      rect(ctx, 815 + i * 76, 273, 38, 104, "#5d7b84", INK, 18);
    }
    rect(ctx, 88, 300, 590, 168, destroyed ? "#8b8177" : "#d5b878", INK, 6);
    ctx.beginPath();
    ctx.moveTo(70, 300);
    ctx.lineTo(151, 220);
    ctx.lineTo(618, 220);
    ctx.lineTo(700, 300);
    ctx.closePath();
    ctx.fillStyle = destroyed ? "#766d65" : "#8c4231";
    ctx.fill();
    stroke(ctx, INK, 7);
    ctx.stroke();
    for (let i = 0; i < 8; i += 1) {
      rect(ctx, 111 + i * 68, 352, 35, 91, destroyed ? "#645d56" : "#b99765", INK, 13);
    }
  }
  if (destroyed) {
    for (let i = 0; i < 24; i += 1) {
      const x = (i * 83 + 37) % 1270;
      const y = 480 + i * 37 % 195;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(i % 7 * 0.18);
      rect(ctx, -24, -13, 48 + i % 3 * 12, 28, ["#77726c", "#9b9388", "#b3a899"][i % 3], "#4d4945", 3);
      ctx.restore();
    }
    for (let i = 0; i < 9; i += 1) oval(ctx, 120 + i * 126, 479 + i % 2 * 24, 18, 13, "#b7b0a7", "#625e59", 3);
    text(ctx, "RYNEK G\u0141\xD3WNY \u2014 REMONT GENERALNY", 640, 574, 34, "#453d36");
  } else if (!monasteryOnly) {
    rect(ctx, 95, 476, 300, 42, "#fff7da", INK, 8);
    text(ctx, "KWIACIARKI", 245, 497, 21, "#b94130");
    for (let i = 0; i < 3; i += 1) {
      rect(ctx, 64 + i * 115, 432, 90, 54, "#d84e41", INK, 5);
      ctx.beginPath();
      ctx.moveTo(50 + i * 115, 431);
      ctx.lineTo(108 + i * 115, 391);
      ctx.lineTo(166 + i * 115, 431);
      ctx.closePath();
      ctx.fillStyle = "#f2d875";
      ctx.fill();
      stroke(ctx, INK, 4);
      ctx.stroke();
    }
    pigeon(ctx, 678 + Math.sin(time * 3) * 18, 510, 0.8, time, false);
    pigeon(ctx, 723 + Math.sin(time * 2.7 + 1) * 22, 494, 0.62, time + 0.2, false);
    for (let i = 0; i < 4; i += 1) simplePerson(ctx, 435 + i * 86, 520, 0.34, i % 2 ? "#517f91" : "#9e564a", i * 0.8);
  }
  if (!destroyed && !monasteryOnly) {
    sticker(ctx, "sukiennice", 70, 220, 640, 250, () => {});
    sticker(ctx, "mariacki-church", 775, 24, 284, 420, () => {});
  }
}
function simplePerson(ctx, x, y, scale, color = "#4d7183", time = 0, shock = false) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 4) * 2);
  ctx.scale(scale, scale);
  oval(ctx, 0, -75, 29, 34, "#e7c3a2", INK, 5);
  oval(ctx, -11, -78, shock ? 5 : 3, shock ? 7 : 3, INK, INK, 1);
  oval(ctx, 11, -78, shock ? 5 : 3, shock ? 7 : 3, INK, INK, 1);
  line(ctx, -9, -56, 9, -56, INK, 3);
  rect(ctx, -34, -40, 68, 78, color, INK, 12);
  line(ctx, -24, -26, -54, shock ? -62 : 3, "#e7c3a2", 10);
  line(ctx, 24, -26, 54, shock ? -62 : 1, "#e7c3a2", 10);
  line(ctx, -15, 38, -18, 76, INK, 10);
  line(ctx, 15, 38, 18, 76, INK, 10);
  ctx.restore();
}
function casinoFront(ctx, night = false) {
  ctx.fillStyle = night ? "#283048" : "#a9d7eb";
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = night ? "#384050" : "#ceb991";
  ctx.fillRect(0, 560, 1280, 160);
  rect(ctx, 230, 118, 820, 473, "#c6b49b", INK, 6);
  rect(ctx, 302, 45, 677, 123, "#941e32", INK, 10);
  text(ctx, "KASYNO", 640, 108, 74, "#ffe15a");
  rect(ctx, 508, 264, 262, 328, "#4a3731", INK, 5);
  rect(ctx, 544, 297, 190, 295, "#2e2422", INK, 3);
  oval(ctx, 658, 429, 15, 15, "#d5ae63", INK, 4);
  for (let i = 0; i < 6; i += 1) {
    const x = 262 + i * 140;
    oval(ctx, x, 212, 9, 9, i % 2 ? "#e9494a" : "#ffdc5a", "#4b291c", 2);
  }
}
function coin(ctx, x, y, amount, r = 42, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const gold = amount === "50 gr" ? "#c8843a" : "#f2cc63";
  oval(ctx, 0, 0, r, r, gold, "#765523", 7);
  oval(ctx, 0, 0, r * 0.78, r * 0.78, amount === "2 z\u0142" ? "#e9e7d8" : "#f4db8b", "#a37c37", 3);
  text(ctx, amount, 0, 1, r * 0.48, "#362713");
  ctx.restore();
}
function bun(ctx, x, y, scale = 1) {
  sticker(ctx, "bun-cheese", x - 95 * scale, y - 57 * scale, 190 * scale, 115 * scale, () => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    oval(ctx, 0, 0, 94, 48, "#d78e3a", INK, 7);
    ctx.beginPath();
    ctx.moveTo(-58, 2);
    ctx.quadraticCurveTo(-32, -18, -9, 3);
    ctx.quadraticCurveTo(13, -19, 37, 2);
    ctx.lineTo(66, 19);
    ctx.lineTo(-65, 19);
    ctx.closePath();
    ctx.fillStyle = "#ffda42";
    ctx.fill();
    stroke(ctx, INK, 4);
    ctx.stroke();
    oval(ctx, 0, 14, 78, 33, "#eed17a", INK, 5);
    for (let i = 0; i < 6; i += 1) oval(ctx, -55 + i * 21, -19 + i % 2 * 7, 3, 2, "#fff0c7", "#fff0c7", 1);
    ctx.restore();
  });
}
function slotSymbol(ctx, symbol, x, y) {
  if (symbol === "\u{1F34B}") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35);
    oval(ctx, 0, 0, 23, 15, "#f3cd38", "#976b18", 4);
    ctx.beginPath();
    ctx.moveTo(15, -11);
    ctx.quadraticCurveTo(24, -22, 30, -13);
    ctx.quadraticCurveTo(22, -5, 15, -11);
    ctx.fillStyle = "#4f8c3a";
    ctx.fill();
    stroke(ctx, "#294b25", 2);
    ctx.stroke();
    line(ctx, -9, -7, 10, -7, "#ffe779", 3);
    ctx.restore();
  } else if (symbol === "\u{1F352}") {
    ctx.save();
    ctx.translate(x, y);
    oval(ctx, -9, 5, 13, 15, "#dc3342", "#7e1724", 3);
    oval(ctx, 12, 9, 13, 15, "#e3404b", "#7e1724", 3);
    line(ctx, -8, -8, 3, -30, "#486e34", 4);
    line(ctx, 12, -5, 3, -30, "#486e34", 4);
    ctx.restore();
  } else {
    text(ctx, symbol, x, y, 49, symbol === "7" ? "#d63c36" : "#dcad31");
  }
}
function slotMachine(ctx, x, y, time, mode) {
  const bump = mode === "pull" ? Math.sin(time * 20) * 12 * Math.max(0, 1 - time * 2) : Math.sin(time * 5) * 2;
  ctx.save();
  ctx.translate(x, y + bump);
  rect(ctx, -153, -280, 306, 335, "#c52c3a", INK, 29);
  rect(ctx, -120, -248, 240, 169, "#17191d", INK, 12);
  rect(ctx, -107, -235, 214, 138, "#f4e8c9", "#070707", 5);
  for (let i = 0; i < 3; i += 1) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-100 + i * 70, -229, 62, 126);
    ctx.clip();
    const offset = mode === "spin" ? (time * 420 + i * 83) % 390 : mode === "pull" ? (time * 300 + i * 71) % 390 : 0;
    const symbols = mode === "loss" ? ["\u{1F34B}", "\u{1F34B}", "\u{1F34B}"] : ["7", "\u{1F34B}", "\u2605", "\u{1F352}"];
    for (let j2 = 0; j2 < 4; j2 += 1) {
      const yy = -180 + j2 * 81 - (mode === "spin" ? offset % 80 : 0);
      slotSymbol(ctx, symbols[(j2 + (mode === "loss" ? 1 : 0)) % symbols.length], -69 + i * 70, yy);
    }
    ctx.restore();
  }
  if (mode === "loss") {
    rect(ctx, -132, -67, 264, 42, "#fff5d9", INK, 6);
    text(ctx, "Spr\xF3buj ponownie, frajerze", 0, -46, 17, "#9e202d");
  }
  rect(ctx, -100, 2, 200, 38, "#bd8e39", INK, 8);
  text(ctx, "JACKPOT", 0, 20, 23, "#fff2c8");
  rect(ctx, -132, 51, 264, 66, "#4b3431", INK, 10);
  oval(ctx, -94, 78, 13, 13, "#f2cc63", INK, 4);
  oval(ctx, -52, 78, 13, 13, "#f2cc63", INK, 4);
  ctx.save();
  ctx.translate(144, -184);
  ctx.rotate(mode === "pull" ? -Math.min(1.35, time * 5) : mode === "spin" ? -0.06 : 0);
  line(ctx, 0, 0, 0, -114, "#d8d8d8", 17);
  oval(ctx, 0, -122, 25, 25, "#df2737", INK, 6);
  ctx.restore();
  ctx.restore();
}
function jet(ctx, x, y, scale = 1, angle = 0) {
  sticker(ctx, "private-jet", x - 210 * scale, y - 92 * scale, 420 * scale, 184 * scale, () => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(-210, -4);
    ctx.lineTo(-88, -24);
    ctx.lineTo(-50, -89);
    ctx.lineTo(-4, -87);
    ctx.lineTo(16, -23);
    ctx.lineTo(166, -1);
    ctx.lineTo(206, 20);
    ctx.lineTo(14, 28);
    ctx.lineTo(-32, 79);
    ctx.lineTo(-70, 76);
    ctx.lineTo(-64, 30);
    ctx.lineTo(-200, 20);
    ctx.closePath();
    ctx.fillStyle = "#f4f2eb";
    ctx.fill();
    stroke(ctx, INK, 8);
    ctx.stroke();
    line(ctx, -20, 5, 120, 5, "#832e3a", 9);
    for (let i = 0; i < 5; i += 1) oval(ctx, -45 + i * 29, -14, 7, 5, "#7bc3dc", INK, 2);
    ctx.restore();
  });
}
function monastery(ctx, time, built) {
  const progress = built ? Math.min(1, Math.max(0, (time - 0.25) / 3.8)) : 1;
  const reveal = 0.2 + progress * 0.8;
  ctx.save();
  ctx.translate(640, 510);
  ctx.scale(reveal, reveal);
  ctx.translate(-640, -510);
  rect(ctx, 360, 255, 550, 270, "#d2c2a4", INK, 4);
  ctx.beginPath();
  ctx.moveTo(310, 256);
  ctx.lineTo(640, 110);
  ctx.lineTo(970, 256);
  ctx.closePath();
  ctx.fillStyle = "#a74632";
  ctx.fill();
  stroke(ctx, INK, 9);
  ctx.stroke();
  rect(ctx, 571, 359, 138, 166, "#67473a", INK, 6);
  oval(ctx, 640, 359, 68, 68, "#b88a54", INK, 6);
  ctx.beginPath();
  ctx.rect(572, 360, 136, 165);
  ctx.fillStyle = "#d2c2a4";
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 5; i += 1) {
    rect(ctx, 392 + i * 99, 306, 50, 92, "#65818a", INK, 22);
    rect(ctx, 393 + i * 99, 425, 48, 64, "#a88e68", INK, 13);
  }
  rect(ctx, 295, 518, 690, 44, "#89765b", INK, 4);
  for (const x of [448, 831]) {
    line(ctx, x, 273, x, 429, "#762b30", 9);
    ctx.beginPath();
    ctx.moveTo(x, 287);
    ctx.lineTo(x + 46, 305);
    ctx.lineTo(x, 328);
    ctx.closePath();
    ctx.fillStyle = "#b43b35";
    ctx.fill();
    stroke(ctx, INK, 3);
    ctx.stroke();
  }
  line(ctx, 640, 118, 640, 77, "#d2aa4c", 8);
  line(ctx, 624, 91, 656, 91, "#d2aa4c", 8);
  if (built && progress < 0.95) {
    for (let i = 0; i < 12; i += 1) {
      const bx = 335 + i * 61 % 607;
      const by = 513 - Math.min(progress, 0.9) * (70 + i % 4 * 20);
      rect(ctx, bx, by, 34, 24, "#c8b89b", "#625648", 2);
    }
  }
  ctx.restore();
  if (!built) sticker(ctx, "monte-cassino-abbey", 310, 45, 660, 480, () => {});
}
function wrappedLines(ctx, value, maxWidth) {
  const words = value.split(/\s+/);
  const rows = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(next).width > maxWidth) {
      rows.push(current);
      current = word;
    } else current = next;
  }
  if (current) rows.push(current);
  return rows;
}
function subtitle(ctx, value, w, h) {
  const scale = w / 1280;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.font = '800 23px "Shantell Sans", "Comic Sans MS", sans-serif';
  const rows = wrappedLines(ctx, value, 1132);
  const lineHeight = 29;
  const boxH = Math.min(225, rows.length * lineHeight + 28);
  const y = 690 - boxH;
  ctx.fillStyle = "rgba(15,18,23,0.9)";
  ctx.beginPath();
  ctx.roundRect(54, y, 1172, boxH, 16);
  ctx.fill();
  ctx.strokeStyle = "#ffe600";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  rows.forEach((row, i) => ctx.fillText(row, 640, y + 14 + lineHeight * (i + 0.5)));
  ctx.restore();
}
function narratorBeat(ctx, beat, time) {
  const phase = Math.max(0, Math.min(1, time / 2.6));
  const bounce = Math.sin(time * 3) * 5;
  if (beat === "narrator-yellow") {
    ctx.fillStyle = "#ffe600";
    ctx.fillRect(0, 0, 1280, 720);
    for (let i = 0; i < 12; i += 1) oval(ctx, 80 + i * 105, 88, 3, 3, "#e6c900", "#e6c900", 1);
    narrator(ctx, 640, 400 + bounce, 1.48, "wave");
    text(ctx, "PI\u0104TKOWY WIECZ\xD3R", 640, 90, 40);
  } else if (beat === "narrator-bun") {
    ctx.fillStyle = "#ffe600";
    ctx.fillRect(0, 0, 1280, 720);
    narrator(ctx, 410, 443 + bounce, 1.3, "shrug");
    if (phase > 0.32) {
      ctx.save();
      ctx.translate(phase > 0.62 ? (phase - 0.62) * 110 : 0, 0);
      bun(ctx, 900, 400, 1.23);
      ctx.restore();
      text(ctx, "P\xD3\u0141 BU\u0141KI Z SEREM", 895, 538, 30, "#7a3d12");
    }
  } else if (beat === "narrator-coins") {
    ctx.fillStyle = "#ffe600";
    ctx.fillRect(0, 0, 1280, 720);
    narrator(ctx, 432, 448 + bounce, 1.3, "shrug");
    const rise = Math.min(1, time * 1.1);
    coin(ctx, 855, 337 - rise * 35, "2 z\u0142", 66, Math.sin(time * 2) * 0.16);
    coin(ctx, 1015, 421 - rise * 25, "50 gr", 54, Math.cos(time * 2.5) * 0.12);
  } else if (beat === "armor-led") {
    ctx.fillStyle = "#ffe600";
    ctx.fillRect(0, 0, 1280, 720);
    narrator(ctx, 335, 438 + bounce, 1.12, "shrug");
    if (phase > 0.2) sticker(ctx, "armor", 640, 250, 195, 255, () => {
      rect(ctx, 685, 285, 100, 196, "#abb1b5", INK, 28);
      oval(ctx, 735, 265, 49, 52, "#c8cdd0", INK, 7);
      line(ctx, 694, 325, 650, 434, "#bfc4c7", 23);
      line(ctx, 778, 325, 819, 434, "#bfc4c7", 23);
      text(ctx, "ZBROJA", 735, 509, 25);
    });
    if (phase > 0.52) {
      const glow = 0.55 + 0.45 * Math.sin(time * 6);
      ctx.save();
      ctx.globalAlpha = glow;
      sticker(ctx, "led-lamp", 930, 240, 190, 230, () => {
        rect(ctx, 972, 282, 103, 122, "#fff7c9", "#4a4023", 12);
        for (let i = 0; i < 6; i += 1) oval(ctx, 990 + i % 3 * 28, 306 + Math.floor(i / 3) * 35, 5, 5, "#ffd947", "#a68019", 2);
        line(ctx, 1024, 404, 1024, 452, "#484848", 12);
        rect(ctx, 981, 450, 86, 19, "#444", "#222", 3);
      });
      ctx.restore();
      text(ctx, "W\u0141OSKIE S\u0141O\u0143CE\u2122", 1025, 520, 23, "#94650f");
    }
  } else if (beat === "lebron-size") {
    ctx.fillStyle = "#ffe600";
    ctx.fillRect(0, 0, 1280, 720);
    narrator(ctx, 355, 507 + bounce, 0.9, "point");
    const grow = Math.min(1, time * 0.6);
    lebron(ctx, 930, 500, 1.14 * grow);
    text(ctx, "2 METRY NBA", 940, 100, 43, "#512076");
  } else if (beat === "narrator-andrew-question") {
    ctx.fillStyle = "#ffe600";
    ctx.fillRect(0, 0, 1280, 720);
    narrator(ctx, 640, 420 + bounce, 1.38, "shrug");
    text(ctx, "A CO Z ANDRZEJEM?", 640, 96, 40);
  }
}
function drawBeat(ctx, beat, time) {
  switch (beat) {
    case "casino-arrival":
      casinoFront(ctx, true);
      andrzej(ctx, 919 - Math.min(time, 3) * 18, 653, 0.56, "poor", Math.sin(time * 3) * 0.02);
      text(ctx, "PI\u0104TEK \u2022 21:47", 1020, 665, 21, "#fff");
      break;
    case "coin-pocket":
      ctx.fillStyle = "#b8c3c6";
      ctx.fillRect(0, 0, 1280, 720);
      rect(ctx, 135, 98, 1010, 530, "#4f5a64", INK, 36);
      rect(ctx, 215, 180, 850, 360, "#28343d", INK, 24);
      text(ctx, "KIESZE\u0143 ANDRZEJA", 640, 145, 32, "#fff");
      line(ctx, 375, 365, 575, 294, "#e5bd98", 68);
      oval(ctx, 590, 287, 77, 58, "#e5bd98", INK, 7);
      const p = Math.max(0, Math.min(1, (time - 0.45) / 1.3));
      coin(ctx, 730 + p * 83, 330 - p * 80, "2 z\u0142", 61, time * 2);
      coin(ctx, 855 + p * 74, 406 - p * 94, "50 gr", 50, -time * 2);
      break;
    case "slot-approach":
      ctx.fillStyle = "#271c28";
      ctx.fillRect(0, 0, 1280, 720);
      for (let i = 0; i < 7; i += 1) {
        oval(ctx, 95 + i * 180, 78, 30, 30, i % 2 ? "#f2d854" : "#e83f54", INK, 5);
      }
      rect(ctx, 0, 560, 1280, 160, "#462c36", INK, 0);
      slotMachine(ctx, 850, 544, time, "idle");
      andrzej(ctx, 380 + Math.min(time, 2) * 78, 647, 0.82, "serious");
      break;
    case "slot-pull":
      ctx.fillStyle = "#241a25";
      ctx.fillRect(0, 0, 1280, 720);
      slotMachine(ctx, 810, 466, time, "pull");
      andrzej(ctx, 352 + Math.sin(time * 11) * 22, 645, 0.91, "angry", Math.sin(time * 12) * 0.12);
      if (time < 0.6) {
        coin(ctx, 570 + time * 180, 390 - time * 190, "2 z\u0142", 28, time * 7);
        coin(ctx, 612 + time * 180, 430 - time * 180, "50 gr", 23, -time * 7);
      }
      break;
    case "slot-lose":
      ctx.fillStyle = "#211a25";
      ctx.fillRect(0, 0, 1280, 720);
      if (time < 4.8) {
        slotMachine(ctx, 790, 540, time, time < 1.65 ? "spin" : "loss");
        if (time > 2.4) {
          andrzej(ctx, 350, 647, 0.76, "serious");
          for (let i = 0; i < 3; i += 1) slotSymbol(ctx, "\u{1F34B}", 724 + i * 66, 339);
        }
      } else {
        slotMachine(ctx, 925, 572, time, "idle");
        rect(ctx, 824, 267, 202, 104, "#111", "#050505", 9);
        andrzej(ctx, 365, 700, 1.18, "serious");
        text(ctx, "\u2026", 648, 245, 66, "#fff");
      }
      break;
    case "can-kick": {
      casinoFront(ctx, true);
      rect(ctx, 410, 225, 460, 335, "#462c31", INK, 0);
      rect(ctx, 476, 254, 118, 304, "#241a1b", INK, 0);
      andrzej(ctx, 288, 653, 0.9, "angry");
      const kick = Math.max(0, time - 1.4);
      ctx.save();
      ctx.translate(480 + kick * 240, 612 - Math.min(1, kick) * 112 + Math.abs(Math.sin(kick * 6)) * 30);
      ctx.rotate(kick * 7);
      sticker(ctx, "harnas-can", -42, -35, 84, 70, () => {
        rect(ctx, -36, -38, 72, 78, "#bb2833", INK, 12);
        text(ctx, "HARNA\u015A", 0, -3, 16, "#fff");
        oval(ctx, 0, -38, 28, 7, "#aaa", INK, 3);
      });
      ctx.restore();
      break;
    }
    case "jet-landing":
      market(ctx, time);
      jet(ctx, 680, 220 + Math.min(1, time / 3) * 255, 0.98 - Math.min(1, time / 3) * 0.2, -0.03);
      for (let i = 0; i < 4; i += 1) pigeon(ctx, 600 + i * 50 + Math.sin(time * 15 + i) * 30, 495 - Math.max(0, time - 1) * 95 - i * 13, 0.7, time + i, true);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.5 - time * 0.12);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.restore();
      break;
    case "lebron-reveal":
      market(ctx, time);
      jet(ctx, 630, 250, 0.92);
      rect(ctx, 560, 385, 142, 168, "#6c6b70", INK, 7);
      for (let i = 0; i < 5; i += 1) rect(ctx, 595, 400 + i * 29, 73, 15, "#c2b8a3", INK, 3);
      lebron(ctx, 632, 592, 0.8 + Math.min(0.25, time * 0.05));
      const revealEdge = 500 - Math.min(1, time / 3) * 400;
      ctx.fillStyle = "#7cc7ed";
      ctx.fillRect(0, 0, 1280, revealEdge);
      break;
    case "lebron-judges":
      market(ctx, time);
      rect(ctx, 82, 522, 1120, 28, "#be2536", INK, 5);
      lebron(ctx, 390, 625, 0.94);
      text(ctx, "PLAN TRENINGOWY", 260, 238, 19, "#fff");
      for (let i = 0; i < 5; i += 1) {
        ctx.save();
        ctx.translate(292 + i * 42 + Math.sin(time * 6 + i) * 18, 236 + i * 26);
        ctx.rotate(time + i * 0.48);
        rect(ctx, -22, -14, 47, 33, "#fff8dd", INK, 2);
        text(ctx, "TRENING", 2, 0, 8, "#524c44");
        ctx.restore();
      }
      text(ctx, "SERIO? TO MA BY\u0106 ROZMACH?", 870, 265, 26, "#8a2930");
      simplePerson(ctx, 1010, 538, 0.5, "#4f8092", time, true);
      break;
    case "crews-arrive":
      market(ctx, time);
      lebron(ctx, 355, 650, 0.9);
      const rub = Math.sin(time * 15) * 8;
      line(ctx, 414, 535, 467 + rub, 507, "#8d5239", 17);
      line(ctx, 425, 548, 478 + rub, 523, "#8d5239", 17);
      const spitT = Math.min(1, Math.max(0, (time - 0.15) / 0.55));
      oval(ctx, 446 + spitT * 30, 508 - Math.sin(spitT * Math.PI) * 24, 5, 4, "#e8f5ff", "#79a5bb", 2);
      const vanX = 1120 - Math.min(1, time / 1.5) * 700;
      for (let i = 0; i < 3; i += 1) {
        rect(ctx, vanX + i * 190, 450, 155, 76, "#e8ece8", INK, 14);
        rect(ctx, vanX + 20 + i * 190, 464, 63, 29, "#6aa4b6", INK, 4);
        oval(ctx, vanX + 35 + i * 190, 530, 19, 19, "#272727", INK, 4);
        oval(ctx, vanX + 127 + i * 190, 530, 19, 19, "#272727", INK, 4);
        text(ctx, "EKIPA", vanX + 105 + i * 190, 506, 15, "#c33");
      }
      for (let i = 0; i < 5; i += 1) worker(ctx, (vanX + 100 + i * 190) % 1240, 650, 0.48, time + i);
      break;
    case "market-demolition":
      market(ctx, time, time > 1.8);
      rect(ctx, 1082, 90, 108, 408, "#b8864e", INK, 4);
      text(ctx, "HEJNA\u0141", 1136, 117, 19, "#fff");
      simplePerson(ctx, 1134, 450, 0.72, "#bf4835", time, time > 1.1);
      line(ctx, 1100, 385, 1052, 357, "#b96a4c", 15);
      line(ctx, 1050, 357, 1015, 345, "#caa43b", 9);
      if (time < 1.4) {
        for (let i = 0; i < 6; i += 1) text(ctx, "\u266A", 1e3 - i * 34, 325 - i * 24, 26, "#fff");
      }
      break;
    case "monastery-build":
      market(ctx, time, true);
      monastery(ctx, time, true);
      lebron(ctx, 256, 645, 0.64);
      sticker(ctx, "blueprint", 352, 150, 202, 144, () => {
        rect(ctx, 365, 158, 174, 111, "#dceaff", "#285074", 5);
        line(ctx, 387, 242, 387, 186, "#285074", 4);
        line(ctx, 387, 186, 516, 186, "#285074", 4);
        line(ctx, 387, 242, 516, 242, "#285074", 4);
        text(ctx, "PLAN 1:1", 450, 218, 16, "#285074");
      });
      for (let i = 0; i < 8; i += 1) worker(ctx, 450 + i * 65, 659 - Math.abs(Math.sin(time * 5 + i)) * 50, 0.36, time + i);
      break;
    case "morning-monastery":
      ctx.fillStyle = "#f6d989";
      ctx.fillRect(0, 0, 1280, 720);
      monastery(ctx, time, false);
      for (let i = 0; i < 4; i += 1) simplePerson(ctx, 137 + i * 95, 633, 0.54, i % 2 ? "#4a7d98" : "#b64f46", time + i, true);
      lebron(ctx, 1040, 596, 0.75, true);
      text(ctx, "WEJ\u015ACIE: 1 RZUT OSOBISTY", 1006, 268, 22, "#6f231f");
      const ballX = 759 + time * 165 % 95;
      const ballY = 456 - Math.abs(Math.sin(time * 4)) * 105;
      oval(ctx, ballX, ballY, 20, 20, "#e87826", INK, 4);
      line(ctx, ballX - 20, ballY, ballX + 20, ballY, "#582f18", 2);
      break;
    case "bus-brake":
      ctx.fillStyle = "#acd4e6";
      ctx.fillRect(0, 0, 1280, 720);
      rect(ctx, 95, 77, 1090, 515, "#e7e1d1", INK, 28);
      for (let i = 0; i < 5; i += 1) {
        rect(ctx, 130 + i * 205, 121, 172, 190, "#82b5c7", INK, 10);
        line(ctx, 216 + i * 205, 127, 216 + i * 205, 304, "#e8e3d8", 7);
      }
      rect(ctx, 100, 490, 1080, 74, "#51616b", INK, 12);
      andrzej(ctx, 640 + Math.min(1, time / 0.55) * 235, 650, 0.85, "poor", Math.min(0.3, time * 0.16));
      line(ctx, 510, 260, 555, 210, "#d5382d", 13);
      line(ctx, 555, 210, 578, 248, "#d5382d", 13);
      for (let i = 0; i < 7; i += 1) line(ctx, 1080 + i * 24, 190, 1160 + i * 23, 190, "#fff", 5);
      break;
    case "andrew-asks":
      market(ctx, time, false, true);
      monastery(ctx, time, false);
      andrzej(ctx, 360, 650, 0.8, "smile");
      rect(ctx, 528, 424, 224, 98, "#684638", INK, 6);
      text(ctx, "BRAMA", 640, 470, 22, "#f8e9cc");
      lebron(ctx, 952, 230, 0.65, true);
      ctx.save();
      ctx.setLineDash([12, 10]);
      line(ctx, 405, 396, 850, 178, "#4b4440", 4);
      ctx.restore();
      break;
    case "lebron-promotes": {
      market(ctx, time, false, true);
      monastery(ctx, time, false);
      lebron(ctx, 930, 207, 0.66, true);
      andrzej(ctx, 347, 640, 0.75, "smile");
      const p2 = Math.min(1, Math.max(0, time / 2));
      const x = 834 - p2 * 455;
      const y = 240 + p2 * 354 - Math.sin(p2 * Math.PI) * 230;
      coin(ctx, x, y, "5 z\u0142", 38, p2 * 11);
      text(ctx, "NOWY ZAST\u0118PCA", 984, 123, 19, "#fff");
      break;
    }
    case "final-andrew":
      ctx.fillStyle = "#ffe600";
      ctx.fillRect(0, 0, 1280, 720);
      rect(ctx, 43, 63, 582, 535, "#cce0e6", INK, 12);
      rect(ctx, 655, 63, 582, 535, "#e9d6b7", INK, 12);
      text(ctx, "PO", 334, 108, 37);
      text(ctx, "PRZED", 946, 108, 37);
      andrzej(ctx, 337, 525, 0.95, "suited");
      andrzej(ctx, 948, 525, 0.93, "poor");
      rect(ctx, 131, 583, 416, 56, "#2a3547", INK, 5);
      text(ctx, "ZAST\u0118PCA PATRONA", 339, 611, 24, "#fff");
      break;
  }
}
function renderKrakowEpisodeFrame(ctx, scene, sceneTime, aspect, isPlaying) {
  if (!scene.id.startsWith("krakow-")) return false;
  const index = Number(scene.id.slice("krakow-".length)) - 1;
  const beatByScene = [
    "narrator-yellow",
    "casino-arrival",
    "coin-pocket",
    "narrator-bun",
    "slot-approach",
    "slot-pull",
    "slot-lose",
    "narrator-coins",
    "can-kick",
    "jet-landing",
    "lebron-reveal",
    "lebron-judges",
    "crews-arrive",
    "market-demolition",
    "monastery-build",
    "armor-led",
    "lebron-size",
    "morning-monastery",
    "narrator-andrew-question",
    "bus-brake",
    "andrew-asks",
    "lebron-promotes",
    "final-andrew"
  ];
  const beat = beatByScene[index];
  if (!beat) return false;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const t = Math.max(0, sceneTime);
  const camera = scene.camera;
  const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let zoom = 1 + (reducedMotion ? 0 : Math.min(0.09, t * 0.012));
  let shiftX = reducedMotion ? 0 : Math.sin(t * 0.42) * 2;
  let shiftY = 0;
  if (camera === "shake" || beat === "slot-pull" || beat === "market-demolition" || beat === "bus-brake") {
    const strength = Math.max(0, 1 - t * 0.38) * (reducedMotion ? 0.18 : 1);
    shiftX += Math.sin(t * 27) * 9 * strength;
    shiftY += Math.cos(t * 33) * 7 * strength;
  }
  if (camera === "pan-left") shiftX -= Math.min(33, t * 9);
  if (camera === "pan-right") shiftX += Math.min(33, t * 9);
  if (camera === "punch-zoom") zoom += 0.12 * (1 - Math.exp(-t * 8));
  if (camera === "zoom-out") zoom = 1.12 - Math.min(0.12, t * 0.04);
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2 + shiftX * w / 1280, h / 2 + shiftY * h / 720);
  ctx.scale(zoom, zoom);
  ctx.translate(-w / 2, -h / 2);
  world(ctx, w, h, () => {
    if (beat.startsWith("narrator-") || beat === "armor-led" || beat === "lebron-size") narratorBeat(ctx, beat, t);
    else drawBeat(ctx, beat, t);
  });
  ctx.restore();
  const total = Math.max(0.4, scene.durationSec + scene.pauseAfterSec);
  const enter = scene.transitionIn === "fade" ? Math.max(0, Math.min(1, t / 0.35)) : scene.transitionIn === "dissolve" ? Math.max(0, Math.min(1, t / 0.22)) : 1;
  const exit = scene.transitionOut === "fade" ? Math.max(0, Math.min(1, (total - t) / 0.4)) : 1;
  ctx.save();
  ctx.globalAlpha = Math.min(enter, exit);
  subtitle(ctx, scene.text, w, h);
  if (scene.bannerText) {
    ctx.save();
    ctx.scale(w / 1280, h / 720);
    rect(ctx, 36, 30, 387, 48, "#fffaf0", INK, 14);
    text(ctx, scene.bannerText, 229, 54, 17);
    ctx.restore();
  }
  ctx.restore();
  if (isPlaying && scene.transitionIn === "fade" && t < 0.35) {
    ctx.save();
    ctx.globalAlpha = 1 - t / 0.35;
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  return true;
}

export { renderKrakowEpisodeFrame };
