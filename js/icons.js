// ---------------------------------------------------------------------------
// Qwencraft — procedurally drawn command-card icons (48x48 canvas painters).
// No external assets needed; drawn in a chunky "painted RTS icon" style.
// ---------------------------------------------------------------------------

const C = {
  light: "#cfd4d8", mid: "#8a9096", dark: "#2a2e33", black: "#14161a",
  ash: "#c9702e", ember: "#e8923a", pale: "#8fb8d8", bone: "#c9cdc2",
  gold: "#e8c34a", red: "#d84a3a", green: "#5ec46a", purple: "#9a6ad8",
  wood: "#6a5236", stone: "#7c807a", skin: "#77875f", paleSkin: "#b4b8ae",
};

function px(ctx, s, fn) {
  ctx.save();
  ctx.scale(s / 48, s / 48);
  fn(ctx);
  ctx.restore();
}

function rect(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
function circ(ctx, x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
function tri(ctx, x1, y1, x2, y2, x3, y3, c) {
  ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
}
function line(ctx, x1, y1, x2, y2, c, w = 2) {
  ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function drawSkull(ctx, x, y, s, c = C.bone) {
  circ(ctx, x, y, s * 0.5, c);
  rect(ctx, x - s * 0.3, y + s * 0.25, s * 0.6, s * 0.3, c);
  circ(ctx, x - s * 0.18, y - s * 0.05, s * 0.13, C.black);
  circ(ctx, x + s * 0.18, y - s * 0.05, s * 0.13, C.black);
  rect(ctx, x - s * 0.06, y + s * 0.28, s * 0.12, s * 0.18, C.black);
}

const painters = {
  // ---------------- units ----------------
  pick(ctx) {
    line(ctx, 24, 44, 24, 12, C.wood, 4);
    ctx.strokeStyle = C.mid; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(8, 14); ctx.quadraticCurveTo(24, 2, 40, 14); ctx.stroke();
    tri(ctx, 6, 12, 12, 8, 12, 16, C.mid);
    tri(ctx, 42, 12, 36, 8, 36, 16, C.mid);
  },
  shovel(ctx) {
    line(ctx, 24, 6, 24, 32, C.paleSkin, 4);
    rect(ctx, 17, 30, 14, 14, C.mid);
    tri(ctx, 17, 44, 31, 44, 24, 48, C.mid);
    line(ctx, 19, 4, 29, 4, C.paleSkin, 3);
  },
  axe(ctx) {
    line(ctx, 14, 42, 30, 10, C.wood, 4);
    ctx.fillStyle = C.mid;
    ctx.beginPath();
    ctx.moveTo(30, 10); ctx.quadraticCurveTo(44, 12, 40, 26); ctx.quadraticCurveTo(34, 20, 26, 20); ctx.closePath(); ctx.fill();
    rect(ctx, 26, 8, 6, 14, C.light);
    line(ctx, 32, 12, 38, 20, C.black, 1.5);
  },
  bow(ctx) {
    ctx.strokeStyle = C.wood; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(14, 24, 16, -Math.PI / 2.4, Math.PI / 2.4); ctx.stroke();
    line(ctx, 17, 10, 17, 38, C.light, 1.5);
    line(ctx, 10, 24, 40, 24, C.ember, 2.5);
    tri(ctx, 40, 24, 34, 20, 34, 28, C.mid);
  },
  wolf(ctx) {
    // wolf head
    ctx.fillStyle = "#5a5248";
    ctx.beginPath();
    ctx.moveTo(10, 18); ctx.lineTo(18, 8); ctx.lineTo(24, 14); ctx.lineTo(30, 8); ctx.lineTo(38, 18);
    ctx.lineTo(36, 34); ctx.lineTo(24, 44); ctx.lineTo(12, 34); ctx.closePath(); ctx.fill();
    circ(ctx, 18, 24, 3, C.gold); circ(ctx, 30, 24, 3, C.gold);
    tri(ctx, 20, 34, 28, 34, 24, 40, C.black);
    // tusks
    tri(ctx, 18, 36, 21, 36, 19, 43, C.bone);
    tri(ctx, 27, 36, 30, 36, 29, 43, C.bone);
  },
  brute(ctx) {
    // club + fist
    line(ctx, 12, 40, 30, 14, C.wood, 6);
    circ(ctx, 33, 12, 8, "#6a6258");
    circ(ctx, 30, 15, 2, C.black); circ(ctx, 36, 9, 2, C.black);
    circ(ctx, 14, 38, 6, C.skin);
  },
  vorlag(ctx) {
    // orc head with jaw plate + cleaver
    circ(ctx, 20, 20, 11, C.skin);
    rect(ctx, 12, 24, 16, 6, "#9a9aa2");
    circ(ctx, 16, 17, 2.4, C.red); circ(ctx, 24, 17, 2.4, C.red);
    tri(ctx, 14, 27, 17, 27, 15, 32, C.bone);
    tri(ctx, 23, 27, 26, 27, 25, 32, C.bone);
    line(ctx, 34, 42, 40, 12, C.wood, 3);
    rect(ctx, 33, 6, 10, 14, C.mid);
    rect(ctx, 33, 6, 10, 4, C.light);
  },
  husk(ctx) {
    drawSkull(ctx, 24, 18, 22);
    // ribs
    line(ctx, 16, 32, 32, 32, C.paleSkin, 3);
    line(ctx, 17, 37, 31, 37, C.paleSkin, 3);
    line(ctx, 19, 42, 29, 42, C.paleSkin, 3);
    line(ctx, 24, 30, 24, 44, C.paleSkin, 3);
  },
  revenant(ctx) {
    // helm + sword
    ctx.fillStyle = C.stone;
    ctx.beginPath(); ctx.arc(18, 18, 10, Math.PI, 0); ctx.fill();
    rect(ctx, 8, 18, 20, 8, C.stone);
    rect(ctx, 12, 20, 12, 3, C.pale);
    line(ctx, 34, 44, 40, 8, C.mid, 4);
    line(ctx, 30, 34, 42, 32, C.gold, 3);
    tri(ctx, 40, 8, 44, 14, 36, 14, C.mid);
  },
  wail(ctx) {
    // ghost
    ctx.fillStyle = "rgba(159,196,216,0.9)";
    ctx.beginPath();
    ctx.arc(24, 18, 10, Math.PI, 0);
    ctx.lineTo(34, 38); 
    for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(32 - i * 5, 44, 30 - i * 5, 38);
    ctx.lineTo(14, 38);
    ctx.closePath(); ctx.fill();
    circ(ctx, 20, 17, 2.2, C.pale); circ(ctx, 28, 17, 2.2, C.pale);
    ctx.fillStyle = C.black;
    ctx.beginPath(); ctx.ellipse(24, 24, 3, 4.5, 0, 0, 7); ctx.fill();
  },
  colossus(ctx) {
    drawSkull(ctx, 24, 12, 16);
    // rib cage body
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = C.bone; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(24, 26 + i * 6, 12 - i * 2, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    line(ctx, 24, 22, 24, 44, C.bone, 3);
    line(ctx, 8, 26, 14, 40, C.bone, 3);
    line(ctx, 40, 26, 34, 40, C.bone, 3);
  },
  morvun(ctx) {
    // baron helm with blue flame
    ctx.fillStyle = "#8a9099";
    ctx.beginPath(); ctx.arc(24, 20, 12, Math.PI, 0); ctx.fill();
    rect(ctx, 12, 20, 24, 10, "#8a9099");
    rect(ctx, 15, 22, 18, 4, C.black);
    rect(ctx, 17, 23, 5, 2, C.pale); rect(ctx, 26, 23, 5, 2, C.pale);
    // flame
    tri(ctx, 24, 2, 20, 12, 28, 12, C.pale);
    tri(ctx, 24, 6, 22, 12, 26, 12, "#cfe8ff");
    rect(ctx, 18, 32, 12, 12, "#565c62");
  },

  // ---------------- buildings ----------------
  hall_ash(ctx) {
    rect(ctx, 8, 22, 32, 20, C.wood);
    tri(ctx, 6, 22, 24, 6, 42, 22, "#3c342c");
    rect(ctx, 20, 30, 8, 12, C.black);
    rect(ctx, 10, 26, 4, 6, C.ember); rect(ctx, 34, 26, 4, 6, C.ember);
    line(ctx, 4, 42, 44, 42, C.dark, 3);
    tri(ctx, 24, 2, 21, 8, 27, 8, C.mid);
  },
  hall_pale(ctx) {
    ctx.fillStyle = "#66705f";
    ctx.beginPath(); ctx.arc(24, 40, 18, Math.PI, 0); ctx.fill();
    rect(ctx, 20, 30, 8, 10, C.black);
    rect(ctx, 16, 28, 3, 12, C.stone); rect(ctx, 29, 28, 3, 12, C.stone);
    rect(ctx, 15, 26, 18, 3, "#9aa09a");
    circ(ctx, 12, 34, 2, C.pale); circ(ctx, 36, 34, 2, C.pale);
  },
  lodge_ash(ctx) {
    line(ctx, 20, 44, 20, 10, C.wood, 5);
    drawSkull(ctx, 20, 10, 12);
    tri(ctx, 30, 44, 38, 26, 46, 44, "#54483a");
    line(ctx, 8, 44, 14, 30, C.wood, 3);
    rect(ctx, 11, 28, 8, 5, "#8a2318");
  },
  obelisk_pale(ctx) {
    rect(ctx, 14, 40, 20, 5, C.stone);
    ctx.fillStyle = "#8a9089";
    ctx.beginPath(); ctx.moveTo(19, 40); ctx.lineTo(22, 8); ctx.lineTo(26, 8); ctx.lineTo(29, 40); ctx.closePath(); ctx.fill();
    tri(ctx, 24, 0, 20, 8, 28, 8, C.pale);
    circ(ctx, 24, 6, 2, "#cfe8ff");
  },
  pit_ash(ctx) {
    ctx.fillStyle = "#3c3028";
    ctx.beginPath(); ctx.ellipse(24, 34, 18, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#2e241c";
    ctx.beginPath(); ctx.ellipse(24, 33, 13, 6, 0, 0, 7); ctx.fill();
    line(ctx, 10, 30, 10, 12, C.wood, 3);
    line(ctx, 38, 30, 38, 12, C.wood, 3);
    line(ctx, 10, 14, 38, 14, C.wood, 3);
    line(ctx, 18, 14, 18, 24, C.mid, 2);
    line(ctx, 30, 14, 30, 24, C.mid, 2);
  },
  crypt_pale(ctx) {
    rect(ctx, 8, 20, 32, 22, C.stone);
    rect(ctx, 6, 16, 36, 5, "#5c605a");
    rect(ctx, 20, 28, 8, 14, C.black);
    drawSkull(ctx, 14, 28, 8);
    drawSkull(ctx, 34, 28, 8);
    rect(ctx, 8, 42, 32, 3, "#5c605a");
  },
  cage_ash(ctx) {
    rect(ctx, 10, 40, 28, 4, C.wood);
    for (let i = 0; i < 5; i++) line(ctx, 12 + i * 6, 40, 12 + i * 6, 12, C.wood, 3);
    line(ctx, 10, 12, 38, 12, C.wood, 3);
    circ(ctx, 18, 34, 2, C.gold); circ(ctx, 22, 34, 2, C.gold);
    line(ctx, 26, 38, 34, 30, C.bone, 2);
  },
  foundry_ash(ctx) {
    rect(ctx, 10, 22, 24, 20, "#62594f");
    rect(ctx, 14, 6, 7, 18, "#4c443c");
    rect(ctx, 26, 30, 8, 10, C.ember);
    rect(ctx, 27, 32, 6, 6, "#ffd27a");
    line(ctx, 38, 42, 44, 34, C.mid, 3);
    circ(ctx, 43, 30, 4, C.mid);
    tri(ctx, 16, 4, 14, 8, 18, 8, "#888");
  },
  ossuary_pale(ctx) {
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = i % 2 ? C.bone : "#9aa09a";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(24, 38 - i * 8, 14 - i * 2.5, 4, 0, 0, 7); ctx.stroke();
    }
    drawSkull(ctx, 24, 8, 10);
  },
  tower_ash(ctx) {
    line(ctx, 14, 44, 16, 16, C.wood, 4);
    line(ctx, 34, 44, 32, 16, C.wood, 4);
    line(ctx, 15, 34, 33, 34, C.wood, 3);
    rect(ctx, 12, 12, 24, 6, "#6a5844");
    tri(ctx, 10, 12, 24, 2, 38, 12, "#3c342c");
    line(ctx, 24, 2, 24, 0, C.mid, 2);
  },
  spire_pale(ctx) {
    ctx.fillStyle = "#b0b4ac";
    ctx.beginPath(); ctx.moveTo(20, 42); ctx.lineTo(23, 10); ctx.lineTo(25, 10); ctx.lineTo(28, 42); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = "#9aa09a"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(24, 36 - i * 9, 7 - i * 1.6, 2.5, 0, 0, 7); ctx.stroke();
    }
    tri(ctx, 24, 2, 20, 10, 28, 10, C.pale);
    circ(ctx, 24, 7, 2.4, "#cfe8ff");
  },

  // ---------------- abilities ----------------
  bloodrage(ctx) {
    // red fist + flames
    circ(ctx, 22, 30, 10, "#b8452e");
    rect(ctx, 14, 24, 16, 10, "#b8452e");
    for (let i = 0; i < 3; i++) tri(ctx, 14 + i * 8, 8, 11 + i * 8, 20, 17 + i * 8, 20, C.red);
    tri(ctx, 24, 4, 20, 16, 28, 16, "#e87a4a");
    line(ctx, 12, 42, 34, 42, C.dark, 3);
  },
  deathcoil(ctx) {
    drawSkull(ctx, 24, 16, 16);
    ctx.strokeStyle = C.pale; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(24, 26);
    ctx.bezierCurveTo(10, 32, 38, 36, 24, 44);
    ctx.stroke();
    circ(ctx, 24, 44, 3, "#cfe8ff");
  },
  raisd(ctx) {
    // skeletal hand rising
    line(ctx, 24, 44, 24, 26, C.bone, 4);
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.55;
      line(ctx, 24, 28, 24 + Math.sin(a) * 10, 28 - Math.cos(a) * 12, C.bone, 3);
    }
    circ(ctx, 12, 12, 3, C.pale); circ(ctx, 36, 16, 2.4, C.pale);
    tri(ctx, 8, 40, 14, 40, 11, 34, "rgba(143,184,216,0.6)");
  },
  curse(ctx) {
    // purple eye
    ctx.fillStyle = C.purple;
    ctx.beginPath();
    ctx.moveTo(6, 24); ctx.quadraticCurveTo(24, 6, 42, 24); ctx.quadraticCurveTo(24, 42, 6, 24);
    ctx.closePath(); ctx.fill();
    circ(ctx, 24, 24, 8, "#2a1a3a");
    circ(ctx, 24, 24, 4, C.purple);
    circ(ctx, 26, 22, 1.6, "#e8d8ff");
  },

  // ---------------- UI ----------------
  stop(ctx) { rect(ctx, 12, 12, 24, 24, C.red); rect(ctx, 15, 15, 18, 18, "#7a2a20"); },
  hold(ctx) {
    circ(ctx, 24, 24, 14, "rgba(216,178,58,0.25)");
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(24, 24, 14, 0, 7); ctx.stroke();
    rect(ctx, 20, 18, 8, 12, C.gold);
  },
  attackmove(ctx) {
    line(ctx, 10, 38, 38, 10, C.red, 4);
    tri(ctx, 38, 10, 26, 12, 36, 22, C.red);
    line(ctx, 8, 12, 20, 24, C.mid, 3);
  },
  build(ctx) {
    line(ctx, 12, 40, 28, 24, C.wood, 5);
    rect(ctx, 26, 10, 14, 12, C.mid);
    rect(ctx, 30, 14, 6, 8, C.dark);
  },
  back(ctx) {
    tri(ctx, 10, 24, 26, 10, 26, 38, C.light);
    rect(ctx, 26, 18, 12, 12, C.light);
  },
  cancel(ctx) {
    line(ctx, 12, 12, 36, 36, C.red, 5);
    line(ctx, 36, 12, 12, 36, C.red, 5);
  },
  gold(ctx) {
    circ(ctx, 24, 24, 14, C.gold);
    circ(ctx, 24, 24, 10, "#c8a032");
    rect(ctx, 22, 17, 4, 14, C.gold);
    rect(ctx, 18, 21, 12, 3, C.gold);
    rect(ctx, 18, 27, 12, 3, C.gold);
  },
  wood(ctx) {
    // stacked logs, end-grain facing the camera
    const log = (cx, cy, r) => {
      circ(ctx, cx, cy, r, "#6a4a2e");
      circ(ctx, cx, cy, r * 0.62, "#a87c4e");
      circ(ctx, cx, cy, r * 0.3, "#6a4a2e");
    };
    log(15, 32, 8);
    log(33, 32, 8);
    log(24, 18, 8);
  },
  supply(ctx) {
    rect(ctx, 14, 20, 20, 20, C.wood);
    tri(ctx, 12, 20, 24, 8, 36, 20, "#8a2318");
    rect(ctx, 21, 28, 6, 12, C.black);
  },
  rally(ctx) {
    line(ctx, 18, 44, 18, 8, C.wood, 3);
    tri(ctx, 18, 8, 38, 14, 18, 22, C.green);
  },
};

export function drawIcon(ctx, name, size = 48) {
  const fn = painters[name] || painters.hold;
  px(ctx, size, (c) => fn(c, size));
}

// Cache rendered icons as data URLs for use in <img> elements
const _iconCache = new Map();
export function iconURL(name, size = 48) {
  const key = name + "@" + size;
  if (_iconCache.has(key)) return _iconCache.get(key);
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d");
  drawIcon(ctx, name, size);
  const url = cv.toDataURL();
  _iconCache.set(key, url);
  return url;
}