// ---------------------------------------------------------------------------
// Qwencraft — entities: units, buildings, mines, corpses, projectiles, and
// the procedural low-poly model kit (no external assets required).
// ---------------------------------------------------------------------------
import * as THREE from "three";
import { UNITS, BUILDINGS, ABILITIES } from "./config.js";
import { clamp, lerp, dist, angleTo, lerpAngle } from "./util.js";
import { tryUnitModel3D, tryBuildingModel3D } from "./models3d.js";

let NEXT_ID = 1;
const UP = new THREE.Vector3(0, 1, 0);

// --- material cache ----------------------------------------------------------
const _mats = new Map();
export function mat(color, opts = {}) {
  const key = color + "|" + (opts.emissive ? "e" : "") + (opts.opacity ?? 1) + (opts.flat ? "f" : "");
  if (_mats.has(key)) return _mats.get(key);
  const m = opts.emissive || opts.opacity !== undefined || opts.flat
    ? new THREE.MeshLambertMaterial({ color, ...opts })
    : new THREE.MeshLambertMaterial({ color });
  _mats.set(key, m);
  return m;
}
function glow(color) { return new THREE.MeshBasicMaterial({ color }); }

function box(w, h, d, color, x = 0, y = 0, z = 0, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material || mat(color));
  m.position.set(x, y, z);
  return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 7) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z);
  return m;
}
function cone(r, h, color, x = 0, y = 0, z = 0, seg = 6) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(color));
  m.position.set(x, y, z);
  return m;
}
function sph(r, color, x = 0, y = 0, z = 0, seg = 8) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), mat(color));
  m.position.set(x, y, z);
  return m;
}

// --- shared textures ----------------------------------------------------------
let _shadowTex = null;
function shadowTexture() {
  if (_shadowTex) return _shadowTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, "rgba(0,0,0,0.42)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _shadowTex = new THREE.CanvasTexture(cv);
  return _shadowTex;
}

let _ringGeo = null;
function ringMesh(radius, color = 0x53ff53) {
  if (!_ringGeo) _ringGeo = new THREE.RingGeometry(0.82, 1, 24);
  const m = new THREE.Mesh(_ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.setScalar(radius);
  m.position.y = 0.07;
  m.visible = false;
  return m;
}

// ---------------------------------------------------------------------------
// Model kit — returns {group, parts} where parts hold animatable pivots.
// ---------------------------------------------------------------------------
function weaponMesh(kind, color = 0x4a4a52) {
  const g = new THREE.Group();
  if (kind === "axe") {
    g.add(cyl(0.05, 0.06, 1.1, 0x5a4632, 0, 0.55, 0, 5));
    const blade = box(0.5, 0.42, 0.07, color, 0.18, 1.0, 0);
    g.add(blade);
    g.add(box(0.12, 0.5, 0.06, color, -0.05, 1.0, 0));
  } else if (kind === "cleaver") {
    g.add(cyl(0.06, 0.07, 1.2, 0x4a3a2a, 0, 0.6, 0, 5));
    g.add(box(0.62, 0.8, 0.08, 0x6a6a72, 0.2, 1.25, 0));
    g.add(box(0.2, 0.3, 0.09, 0x801818, 0.2, 1.7, 0));
  } else if (kind === "sword") {
    g.add(box(0.09, 1.15, 0.16, color, 0, 0.75, 0));
    g.add(box(0.34, 0.08, 0.12, 0x6a5a3a, 0, 0.22, 0));
    g.add(cyl(0.05, 0.05, 0.22, 0x3a2c20, 0, 0.06, 0, 5));
  } else if (kind === "greatsword") {
    g.add(box(0.16, 1.7, 0.3, color, 0, 1.05, 0));
    g.add(box(0.5, 0.12, 0.16, 0x556, 0, 0.28, 0));
    g.add(cyl(0.06, 0.06, 0.3, 0x2a2a30, 0, 0.08, 0, 5));
  } else if (kind === "club") {
    g.add(cyl(0.16, 0.09, 1.5, 0x5a4632, 0, 0.75, 0, 6));
    g.add(sph(0.3, 0x6a6258, 0, 1.55, 0, 6));
  } else if (kind === "bow") {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 5, 10, Math.PI * 1.2), mat(color));
    arc.rotation.z = Math.PI * 0.9;
    arc.position.y = 0.6;
    g.add(arc);
    g.add(cyl(0.012, 0.012, 1.0, 0xccccbb, 0.18, 0.6, 0, 4));
  } else if (kind === "pick") {
    g.add(cyl(0.05, 0.05, 0.9, 0x5a4632, 0, 0.45, 0, 5));
    const head = box(0.7, 0.12, 0.12, 0x77777f, 0, 0.9, 0);
    g.add(head);
  } else if (kind === "shovel") {
    g.add(cyl(0.05, 0.05, 0.95, 0x8a8a82, 0, 0.5, 0, 5));
    g.add(box(0.3, 0.34, 0.06, 0x9aa0a4, 0, 1.05, 0));
  } else if (kind === "spear") {
    g.add(cyl(0.04, 0.04, 1.6, 0x5a4632, 0, 0.8, 0, 5));
    g.add(cone(0.09, 0.3, 0x8a8a92, 0, 1.7, 0, 5));
  }
  return g;
}

// Generic humanoid with animatable pivots.
function humanoid(cfg) {
  const {
    skin = 0x7a8a68, cloth = 0x4a3c30, armor = null, scale = 1, hunch = 0,
    weapon = null, shield = false, headType = "box", ears = false, eyes = null,
    slim = 0, cape = null,
  } = cfg;
  const g = new THREE.Group();
  const parts = {};
  const limbW = slim ? 0.15 : 0.24;

  const torso = box(0.95 + (slim ? -0.2 : 0), 1.0, 0.55, cloth, 0, 1.25, 0);
  g.add(torso);
  parts.torso = torso;
  if (armor) {
    const plate = box(1.0 + (slim ? -0.2 : 0), 0.55, 0.62, armor, 0, 1.42, 0);
    g.add(plate);
    parts.plate = plate;
  }

  // head
  let head;
  if (headType === "skull") {
    head = new THREE.Group();
    head.add(box(0.42, 0.42, 0.44, skin, 0, 0, 0));
    head.add(box(0.1, 0.1, 0.06, 0x111114, -0.1, 0.04, 0.23));
    head.add(box(0.1, 0.1, 0.06, 0x111114, 0.1, 0.04, 0.23));
    head.add(box(0.3, 0.1, 0.3, skin, 0, -0.24, 0.04));
  } else if (headType === "helm") {
    head = new THREE.Group();
    head.add(box(0.46, 0.5, 0.48, armor || 0x888, 0, 0, 0));
    head.add(box(0.5, 0.14, 0.52, armor || 0x888, 0, 0.22, 0));
    const slit = box(0.36, 0.07, 0.06, eyes || 0x66c8ff, 0, 0.05, 0.24);
    head.add(slit);
    if (eyes) { const em = glow(eyes); slit.material = em; }
  } else {
    head = box(0.46, 0.46, 0.46, skin, 0, 0, 0);
    if (eyes) {
      const e1 = box(0.08, 0.06, 0.05, eyes, -0.1, 0.05, 0.24, glow(eyes));
      const e2 = box(0.08, 0.06, 0.05, eyes, 0.1, 0.05, 0.24, glow(eyes));
      head.add(e1, e2);
    }
  }
  head.position.set(0, 2.02, hunch ? 0.12 : 0);
  g.add(head);
  parts.head = head;

  if (ears) {
    const e1 = cone(0.09, 0.34, skin, -0.26, 2.1, 0, 4); e1.rotation.z = 0.5;
    const e2 = cone(0.09, 0.34, skin, 0.26, 2.1, 0, 4); e2.rotation.z = -0.5;
    g.add(e1, e2);
  }

  // arms (pivot at shoulder)
  const mkArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.62, 1.68, 0);
    const arm = box(limbW, 0.85, limbW, skin, 0, -0.42, 0);
    pivot.add(arm);
    if (side > 0 && weapon) {
      const w = weaponMesh(weapon, cfg.weaponColor);
      w.position.set(0, -0.82, 0.05);
      pivot.add(w);
      parts.weapon = w;
    }
    if (side < 0 && shield) {
      const sh = box(0.14, 0.75, 0.6, armor || 0x6a5a4a, -0.16, -0.5, 0);
      pivot.add(sh);
    }
    g.add(pivot);
    return pivot;
  };
  parts.rArm = mkArm(1);
  parts.lArm = mkArm(-1);

  // legs (pivot at hip)
  const mkLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.26, 0.78, 0);
    pivot.add(box(limbW + 0.03, 0.8, limbW + 0.03, cloth, 0, -0.4, 0));
    g.add(pivot);
    return pivot;
  };
  parts.rLeg = mkLeg(1);
  parts.lLeg = mkLeg(-1);

  if (cape) {
    const c = box(0.9, 1.3, 0.08, cape, 0, 1.35, -0.34);
    g.add(c);
    parts.cape = c;
  }

  g.scale.setScalar(scale);
  if (hunch) { torso.rotation.x = hunch; head.rotation.x = -hunch * 0.6; }
  return { group: g, parts };
}

function wargModel(withRider = true) {
  const g = new THREE.Group();
  const parts = {};
  const body = box(0.75, 0.7, 1.7, 0x4a4238, 0, 0.85, 0);
  g.add(body);
  const head = box(0.44, 0.42, 0.62, 0x4a4238, 0, 1.05, 0.95);
  g.add(head);
  head.add(box(0.2, 0.18, 0.3, 0x3a342c, 0, -0.08, 0.4));
  head.add(box(0.07, 0.05, 0.05, 0xd8b23a, -0.14, 0.08, 0.28, glow(0xd8b23a)));
  head.add(box(0.07, 0.05, 0.05, 0xd8b23a, 0.14, 0.08, 0.28, glow(0xd8b23a)));
  const ear1 = cone(0.08, 0.2, 0x3a342c, -0.15, 0.28, -0.1, 4);
  const ear2 = cone(0.08, 0.2, 0x3a342c, 0.15, 0.28, -0.1, 4);
  head.add(ear1, ear2);
  parts.head = head;
  // legs
  const legs = [];
  for (const [sx, sz] of [[-0.26, 0.6], [0.26, 0.6], [-0.26, -0.6], [0.26, -0.6]]) {
    const p = new THREE.Group();
    p.position.set(sx, 0.62, sz);
    p.add(cyl(0.09, 0.07, 0.62, 0x40382e, 0, -0.31, 0, 5));
    g.add(p);
    legs.push(p);
  }
  parts.legs = legs;
  const tail = cyl(0.05, 0.02, 0.6, 0x40382e, 0, 1.0, -0.95, 4);
  tail.rotation.x = 0.9;
  g.add(tail);
  // spines
  for (let i = 0; i < 4; i++) {
    const s = cone(0.07, 0.22, 0x2c2822, 0, 1.28, 0.5 - i * 0.35, 4);
    g.add(s);
  }
  if (withRider) {
    const r = humanoid({ skin: 0x7a8a68, cloth: 0x4a3c30, scale: 0.62, hunch: 0.2, weapon: "axe", ears: true });
    r.group.position.set(0, 1.05, -0.15);
    r.group.rotation.y = Math.PI;
    g.add(r.group);
    parts.rider = r.parts;
  }
  return { group: g, parts };
}

function ghostModel(cfg) {
  const { robe = 0x9fc4d8, scale = 1, glowColor = 0x7fd4ff } = cfg;
  const g = new THREE.Group();
  const parts = {};
  const bodyMat = new THREE.MeshLambertMaterial({ color: robe, transparent: true, opacity: 0.72 });
  const robeM = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.7, 7), bodyMat);
  robeM.position.y = 1.0;
  g.add(robeM);
  const hood = sph(0.34, robe, 0, 1.85, 0, 7);
  hood.material = bodyMat;
  g.add(hood);
  const face = box(0.2, 0.16, 0.1, glowColor, 0, 1.85, 0.28);
  g.add(face);
  parts.face = face;
  // tattered arms
  const a1 = box(0.12, 0.6, 0.12, robe, -0.42, 1.35, 0.1, new THREE.MeshLambertMaterial({ color: robe, transparent: true, opacity: 0.6 }));
  const a2 = a1.clone(); a2.position.x = 0.42;
  g.add(a1, a2);
  parts.a1 = a1; parts.a2 = a2;
  g.scale.setScalar(scale);
  return { group: g, parts };
}

function colossusModel() {
  const g = new THREE.Group();
  const parts = {};
  const bone = 0xb9bdb2, dark = 0x8a8e86;
  // legs
  const mkLeg = (sx) => {
    const p = new THREE.Group();
    p.position.set(sx * 0.42, 1.15, 0);
    p.add(cyl(0.16, 0.2, 1.15, dark, 0, -0.55, 0, 5));
    p.add(cyl(0.14, 0.16, 1.0, bone, 0, -1.6, 0, 5));
    g.add(p);
    return p;
  };
  parts.rLeg = mkLeg(1);
  parts.lLeg = mkLeg(-1);
  // rib cage torso
  const torso = new THREE.Group();
  torso.position.y = 1.9;
  torso.add(box(0.9, 0.35, 0.5, dark, 0, -0.5, 0));
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.55 - i * 0.03, 0.07, 5, 10, Math.PI), mat(bone));
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = Math.PI;
    rib.position.y = 0.42 - i * 0.28;
    torso.add(rib);
  }
  torso.add(box(0.2, 1.2, 0.2, bone, 0, 0.1, -0.2));
  g.add(torso);
  parts.torso = torso;
  // arms
  const mkArm = (sx) => {
    const p = new THREE.Group();
    p.position.set(sx * 0.72, 2.35, 0);
    p.add(cyl(0.12, 0.14, 0.9, bone, 0, -0.45, 0, 5));
    p.add(cyl(0.1, 0.12, 0.85, dark, 0, -1.25, 0, 5));
    p.add(box(0.16, 0.3, 0.2, bone, 0, -1.8, 0));
    g.add(p);
    return p;
  };
  parts.rArm = mkArm(1);
  parts.lArm = mkArm(-1);
  // skull
  const head = new THREE.Group();
  head.position.y = 2.95;
  head.add(box(0.5, 0.48, 0.52, bone, 0, 0, 0));
  head.add(box(0.12, 0.12, 0.06, 0x66c8ff, -0.12, 0.03, 0.27, glow(0x66c8ff)));
  head.add(box(0.12, 0.12, 0.06, 0x66c8ff, 0.12, 0.03, 0.27, glow(0x66c8ff)));
  head.add(box(0.34, 0.12, 0.36, dark, 0, -0.28, 0.06));
  g.add(head);
  parts.head = head;
  g.scale.setScalar(1.35);
  return { group: g, parts };
}

function beastModel() {
  // "Vale Maw" creep — too many jaws
  const g = new THREE.Group();
  const parts = {};
  const hide = 0x4c443c;
  const body = box(0.85, 0.8, 1.9, hide, 0, 0.95, 0);
  g.add(body);
  const head = new THREE.Group();
  head.position.set(0, 1.15, 1.05);
  head.add(box(0.5, 0.45, 0.6, hide, 0, 0, 0));
  for (let i = -1; i <= 1; i++) {
    const jaw = cone(0.13, 0.5, 0x38322c, i * 0.16, -0.12, 0.42, 5);
    jaw.rotation.x = Math.PI / 2;
    head.add(jaw);
  }
  head.add(box(0.08, 0.06, 0.05, 0xd84a3a, -0.16, 0.12, 0.3, glow(0xd84a3a)));
  head.add(box(0.08, 0.06, 0.05, 0xd84a3a, 0.16, 0.12, 0.3, glow(0xd84a3a)));
  g.add(head);
  parts.head = head;
  const legs = [];
  for (const [sx, sz] of [[-0.32, 0.65], [0.32, 0.65], [-0.32, -0.65], [0.32, -0.65]]) {
    const p = new THREE.Group();
    p.position.set(sx, 0.7, sz);
    p.add(cyl(0.11, 0.08, 0.7, 0x40382e, 0, -0.35, 0, 5));
    g.add(p);
    legs.push(p);
  }
  parts.legs = legs;
  for (let i = 0; i < 5; i++) {
    g.add(cone(0.09, 0.3, 0x2c2822, 0, 1.45, 0.6 - i * 0.36, 4));
  }
  return { group: g, parts };
}

export function buildUnitModel(defId) {
  // optional GLB replacement (assets/models3d/) — falls through to procedural
  const glb = tryUnitModel3D(defId);
  if (glb) return glb;
  switch (defId) {
    // ---- Ashclan ----
    case "grub": return humanoid({ skin: 0x8a9a72, cloth: 0x54443a, scale: 0.72, hunch: 0.3, weapon: "pick", ears: true, slim: 1 });
    case "cutthroat": return humanoid({ skin: 0x77875f, cloth: 0x46382c, armor: 0x3c3c44, scale: 1, hunch: 0.12, weapon: "axe", ears: true, eyes: 0xd8b23a });
    case "cutbow": return humanoid({ skin: 0x84946c, cloth: 0x4c4234, scale: 0.82, hunch: 0.1, weapon: "bow", ears: true, slim: 1 });
    case "warg": return wargModel(true);
    case "brute": return humanoid({ skin: 0x6f7d64, cloth: 0x4a4038, armor: 0x55555e, scale: 1.55, hunch: 0.22, weapon: "club", slim: 0 });
    case "vorlag": {
      const r = humanoid({ skin: 0x77875f, cloth: 0x46382c, armor: 0x4a4a54, scale: 1.22, hunch: 0.1, weapon: "cleaver", ears: true, eyes: 0xe04a2a, cape: 0x7a2018 });
      // jaw plate + shoulder spikes
      const jaw = box(0.4, 0.16, 0.2, 0x9a9aa2, 0, 1.86, 0.2);
      r.group.add(jaw);
      const s1 = cone(0.09, 0.3, 0x8a8a92, -0.62, 1.95, 0, 4); s1.rotation.z = 0.6;
      const s2 = cone(0.09, 0.3, 0x8a8a92, 0.62, 1.95, 0, 4); s2.rotation.z = -0.6;
      r.group.add(s1, s2);
      return r;
    }
    // ---- Grey Pale ----
    case "dredger": return humanoid({ skin: 0xb4b8ae, cloth: 0x5a5e58, scale: 0.74, hunch: 0.24, weapon: "shovel", headType: "skull", slim: 1 });
    case "husk": return humanoid({ skin: 0xb4b8ae, cloth: 0x62665e, scale: 0.96, weapon: "sword", headType: "skull", slim: 1, weaponColor: 0x6a6a70 });
    case "gravebow": return humanoid({ skin: 0xb4b8ae, cloth: 0x5a6058, scale: 0.9, weapon: "bow", headType: "skull", slim: 1, weaponColor: 0x9aa0a4 });
    case "revenant": return humanoid({ skin: 0x777d72, cloth: 0x5c5148, armor: 0x6e6257, scale: 1.25, weapon: "greatsword", shield: true, headType: "helm", eyes: 0x86d8ff, slim: 0 });
    case "wailcaller": return ghostModel({ robe: 0x9fc4d8, scale: 1, glowColor: 0x8fd8ff });
    case "colossus": return colossusModel();
    case "morvun": {
      const r = humanoid({ skin: 0x9aa0a4, cloth: 0x565c62, armor: 0x8a9099, scale: 1.18, weapon: "greatsword", shield: false, headType: "helm", eyes: 0x66c8ff, cape: 0x4a5058 });
      // spectral flame pauldrons
      const f1 = cone(0.12, 0.4, 0x66c8ff, -0.66, 2.05, 0, 5, ); f1.material = glow(0x66c8ff);
      const f2 = cone(0.12, 0.4, 0x66c8ff, 0.66, 2.05, 0, 5); f2.material = glow(0x66c8ff);
      r.group.add(f1, f2);
      return r;
    }
    // ---- neutral ----
    case "valemaw": return beastModel();
    default: return humanoid({ skin: 0x888888, cloth: 0x666666 });
  }
}

// --- building models ----------------------------------------------------------
export function buildBuildingModel(defId) {
  // optional GLB replacement (assets/models3d/) — falls through to procedural
  const glb = tryBuildingModel3D(defId);
  if (glb) return glb;
  const g = new THREE.Group();
  const parts = {};
  switch (defId) {
    case "hall": { // Ashclan Great Hall
      g.add(box(7.2, 0.5, 6.2, 0x4a4038, 0, 0.25, 0));
      g.add(box(6.4, 3.2, 5.4, 0x5c4a36, 0, 2.0, 0));
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 4.4, 2.6, 4), mat(0x3c342c));
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.8;
      g.add(roof);
      for (const [sx, sz] of [[-3.2, -2.6], [3.2, -2.6], [-3.2, 2.6], [3.2, 2.6]]) {
        g.add(cyl(0.16, 0.2, 4.4, 0x4a3c2c, sx, 2.2, sz, 5));
        g.add(cone(0.2, 0.7, 0x77777f, sx, 4.7, sz, 5));
      }
      // banner
      g.add(box(1.4, 2.2, 0.08, 0x8a2318, 0, 2.6, 2.76));
      g.add(box(0.5, 0.5, 0.1, 0xd8b23a, 0, 3.0, 2.8));
      // skull totem
      const t = sph(0.42, 0xb9bdb2, 0, 1.0, 3.4, 6);
      g.add(t);
      g.add(box(0.12, 0.1, 0.08, 0x111, -0.14, 1.1, 3.75, glow(0xff8833)));
      g.add(box(0.12, 0.1, 0.08, 0x111, 0.14, 1.1, 3.75, glow(0xff8833)));
      // door
      g.add(box(1.6, 2.2, 0.2, 0x2e2620, 0, 1.5, 2.72));
      // torches
      for (const sx of [-1.4, 1.4]) {
        g.add(cyl(0.06, 0.06, 1.2, 0x3a2c20, sx, 2.4, 2.9, 4));
        const fl = sph(0.16, 0xff8833, sx, 3.1, 2.9, 5);
        fl.material = glow(0xff9944);
        g.add(fl);
      }
      break;
    }
    case "barrow": { // Pale Barrow Mound
      const mound = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x66705f));
      mound.scale.y = 0.62;
      g.add(mound);
      g.add(box(1.7, 2.0, 0.3, 0x181c20, 0, 1.0, 3.9));
      // stone arch
      g.add(box(0.5, 2.4, 0.5, 0x8a8e88, -1.2, 1.2, 4.0));
      g.add(box(0.5, 2.4, 0.5, 0x8a8e88, 1.2, 1.2, 4.0));
      g.add(box(3.0, 0.5, 0.6, 0x9aa09a, 0, 2.5, 4.0));
      // rune stones
      for (const [sx, sz] of [[-3.4, 1.8], [3.4, 1.8], [-2.2, -3.0], [2.2, -3.0]]) {
        const st = box(0.4, 1.5, 0.3, 0x777d78, sx, 0.75, sz);
        st.rotation.y = sx;
        g.add(st);
        const run = box(0.16, 0.5, 0.34, 0x66c8ff, sx, 0.9, sz, glow(0x5db8e8));
        run.rotation.y = sx;
        g.add(run);
      }
      break;
    }
    case "lodge": {
      g.add(cyl(0.5, 0.7, 0.4, 0x4a4038, 0, 0.2, 0, 6));
      g.add(cyl(0.22, 0.3, 3.4, 0x5c4a36, 0, 1.9, 0, 6));
      g.add(sph(0.4, 0xb9bdb2, 0, 3.8, 0, 6));
      g.add(box(0.1, 0.08, 0.06, 0xff8833, -0.13, 3.9, 0.36, glow(0xff8833)));
      g.add(box(0.1, 0.08, 0.06, 0xff8833, 0.13, 3.9, 0.36, glow(0xff8833)));
      const tent = cone(1.5, 1.8, 0x54483a, 1.6, 0.9, -1.2, 5);
      g.add(tent);
      g.add(cyl(0.05, 0.05, 1.6, 0x3a2c20, -1.3, 0.8, 0.8, 4));
      g.add(box(0.7, 0.4, 0.06, 0x8a2318, -1.0, 1.4, 0.8));
      break;
    }
    case "obelisk": {
      g.add(box(1.8, 0.4, 1.8, 0x777d78, 0, 0.2, 0));
      const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 4.4, 4), mat(0x8a9089));
      ob.position.y = 2.5;
      ob.rotation.y = Math.PI / 4;
      g.add(ob);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), glow(0x66c8ff));
      tip.position.y = 4.9;
      g.add(tip);
      parts.tip = tip;
      break;
    }
    case "pit": {
      g.add(cyl(2.6, 2.9, 0.5, 0x3c3028, 0, 0.25, 0, 9));
      g.add(cyl(2.1, 2.1, 0.3, 0x2e241c, 0, 0.55, 0, 9));
      // platform + tent
      g.add(box(2.6, 0.4, 2.0, 0x5c4a36, -1.4, 0.6, -1.6));
      const tent = cone(1.4, 1.7, 0x54483a, 1.5, 1.1, -1.5, 5);
      g.add(tent);
      // weapon rack
      g.add(cyl(0.07, 0.07, 1.8, 0x4a3c2c, 0, 0.9, 2.2, 4));
      g.add(box(1.8, 0.1, 0.1, 0x4a3c2c, 0, 1.6, 2.2));
      for (const sx of [-0.6, 0, 0.6]) {
        const ax = weaponMesh("axe");
        ax.scale.setScalar(0.5);
        ax.position.set(sx, 0.9, 2.2);
        g.add(ax);
      }
      break;
    }
    case "crypt": {
      g.add(box(5.4, 0.4, 4.4, 0x6e726c, 0, 0.2, 0));
      g.add(box(4.6, 2.4, 3.6, 0x7c807a, 0, 1.6, 0));
      const roof = box(5.2, 0.5, 4.2, 0x5c605a, 0, 3.0, 0);
      roof.rotation.z = 0.06;
      g.add(roof);
      g.add(box(1.4, 1.9, 0.2, 0x1c2024, 0, 1.3, 1.85));
      // bone piles
      for (let i = 0; i < 6; i++) {
        const b = box(0.5, 0.12, 0.12, 0xb9bdb2, -2.2 + (i % 3) * 0.4, 0.5 + ((i / 3) | 0) * 0.14, 2.4 - (i % 2) * 0.2);
        b.rotation.y = i;
        g.add(b);
      }
      // skull niche
      g.add(sph(0.3, 0xb9bdb2, 1.8, 1.6, 1.9, 6));
      break;
    }
    case "cage": {
      g.add(cyl(2.4, 2.6, 0.4, 0x4a4038, 0, 0.2, 0, 8));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        g.add(cyl(0.09, 0.09, 2.6, 0x5c4a36, Math.cos(a) * 2.1, 1.6, Math.sin(a) * 2.1, 5));
      }
      const top = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.1, 5, 12), mat(0x4a3c2c));
      top.rotation.x = Math.PI / 2;
      top.position.y = 2.9;
      g.add(top);
      // bones + a watching pair of eyes
      for (let i = 0; i < 4; i++) {
        const b = box(0.6, 0.12, 0.12, 0xb9bdb2, -0.8 + i * 0.5, 0.46, 0.3 - (i % 2) * 0.5);
        b.rotation.y = i * 1.3;
        g.add(b);
      }
      g.add(box(0.09, 0.07, 0.05, 0xd8b23a, 0.6, 1.1, 1.9, glow(0xd8b23a)));
      g.add(box(0.09, 0.07, 0.05, 0xd8b23a, 0.9, 1.1, 1.85, glow(0xd8b23a)));
      break;
    }
    case "foundry": {
      g.add(box(4.8, 0.4, 4.2, 0x55504a, 0, 0.2, 0));
      g.add(box(3.6, 2.6, 3.2, 0x62594f, 0, 1.7, 0));
      g.add(box(1.2, 3.6, 1.2, 0x4c443c, -1.2, 3.4, -0.8));
      // furnace glow
      const fg = box(1.2, 0.9, 0.2, 0xff7722, 0.6, 1.2, 1.65, glow(0xff8833));
      g.add(fg);
      parts.glow = fg;
      // anvil + rack
      g.add(box(0.7, 0.5, 0.4, 0x3c3c44, 2.0, 0.6, 1.4));
      g.add(cyl(0.06, 0.06, 1.6, 0x3a2c20, -2.2, 0.8, 1.6, 4));
      const aw = weaponMesh("axe"); aw.scale.setScalar(0.55); aw.position.set(-2.2, 0.7, 1.6);
      g.add(aw);
      break;
    }
    case "ossuary": {
      g.add(cyl(2.5, 2.8, 0.4, 0x6e726c, 0, 0.2, 0, 8));
      // stacked bone tower
      for (let i = 0; i < 5; i++) {
        const r = 1.9 - i * 0.3;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.18, 5, 10), mat(i % 2 ? 0xb9bdb2 : 0x9aa09a));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.7 + i * 0.62;
        g.add(ring);
      }
      g.add(sph(0.55, 0xb9bdb2, 0, 4.1, 0, 7));
      g.add(box(0.14, 0.12, 0.08, 0x66c8ff, -0.18, 4.2, 0.48, glow(0x66c8ff)));
      g.add(box(0.14, 0.12, 0.08, 0x66c8ff, 0.18, 4.2, 0.48, glow(0x66c8ff)));
      break;
    }
    case "tower": {
      for (const [sx, sz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
        g.add(cyl(0.14, 0.18, 4.6, 0x5c4a36, sx, 2.3, sz, 5));
      }
      g.add(box(3.0, 0.3, 3.0, 0x6a5844, 0, 4.4, 0));
      for (const [sx, sz, rx, rz] of [[-1.4, 0, 0, 0.5], [1.4, 0, 0, -0.5], [0, -1.4, -0.5, 0], [0, 1.4, 0.5, 0]]) {
        const p = box(0.12, 0.9, 0.12, 0x4a3c2c, sx, 5.0, sz);
        p.rotation.x = rx; p.rotation.z = rz;
        g.add(p);
      }
      const roof = cone(2.2, 1.4, 0x3c342c, 0, 6.0, 0, 4);
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
      break;
    }
    case "spire": {
      g.add(cyl(1.6, 2.0, 0.5, 0x6e726c, 0, 0.25, 0, 7));
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.1, 5.6, 6), mat(0xb0b4ac));
      sp.position.y = 3.2;
      g.add(sp);
      for (let i = 0; i < 5; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(1.0 - i * 0.14, 0.09, 5, 8), mat(0x9aa09a));
        rib.rotation.x = Math.PI / 2;
        rib.position.y = 1.2 + i * 1.0;
        g.add(rib);
      }
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), glow(0x66c8ff));
      cr.position.y = 6.4;
      g.add(cr);
      parts.tip = cr;
      break;
    }
  }
  return { group: g, parts };
}

export function buildMineModel(depleted) {
  const g = new THREE.Group();
  const rockC = depleted ? 0x4a4844 : 0x5c564e;
  for (const [x, y, z, s] of [[0, 0.8, 0, 1.6], [1.3, 0.5, 0.8, 1.1], [-1.2, 0.5, 0.6, 1.0], [0.4, 0.4, -1.3, 0.9]]) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(rockC));
    r.position.set(x, y, z);
    r.rotation.set(x, z, y);
    g.add(r);
  }
  // cave mouth
  g.add(box(1.4, 1.5, 0.3, 0x14100c, 0, 0.8, 1.45));
  if (!depleted) {
    const crystalMat = glow(0xe8c34a);
    for (const [x, y, z, s] of [[0.7, 1.5, 1.0, 0.3], [-0.6, 1.2, 1.1, 0.24], [0.1, 1.9, 0.7, 0.2], [1.1, 0.8, 1.2, 0.18]]) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(s), crystalMat);
      c.position.set(x, y, z);
      g.add(c);
    }
    // support beams
    g.add(cyl(0.08, 0.08, 1.8, 0x4a3c2c, -0.8, 0.9, 1.5, 4));
    g.add(cyl(0.08, 0.08, 1.8, 0x4a3c2c, 0.8, 0.9, 1.5, 4));
    g.add(box(1.9, 0.14, 0.14, 0x4a3c2c, 0, 1.8, 1.5));
  }
  return g;
}

// --- HP bar sprite -------------------------------------------------------------
function makeHpBar() {
  const cv = document.createElement("canvas");
  cv.width = 64; cv.height = 10;
  const tex = new THREE.CanvasTexture(cv);
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false, transparent: true }));
  spr.scale.set(0.085, 0.0133, 1);
  spr.renderOrder = 999;
  spr.userData = { cv, tex };
  return spr;
}
export function updateHpBar(spr, pct, color) {
  const { cv, tex } = spr.userData;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, 64, 10);
  ctx.fillStyle = "rgba(10,10,12,0.85)";
  ctx.fillRect(0, 0, 64, 10);
  ctx.fillStyle = color || (pct > 0.55 ? "#41c451" : pct > 0.25 ? "#d8b23a" : "#d84a3a");
  ctx.fillRect(1, 1, 62 * clamp(pct, 0, 1), 8);
  ctx.strokeStyle = "rgba(0,0,0,0.9)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 62, 8);
  tex.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Spatial hash
// ---------------------------------------------------------------------------
export class SpatialHash {
  constructor(cellSize = 4) {
    this.cs = cellSize;
    this.map = new Map();
  }
  _key(ci, cj) { return ci * 10000 + cj; }
  insert(e) {
    const ci = (e.x / this.cs) | 0, cj = (e.z / this.cs) | 0;
    const k = this._key(ci, cj);
    let arr = this.map.get(k);
    if (!arr) { arr = []; this.map.set(k, arr); }
    arr.push(e);
  }
  query(x, z, r, cb) {
    const cs = this.cs;
    const ci0 = ((x - r) / cs) | 0, ci1 = ((x + r) / cs) | 0;
    const cj0 = ((z - r) / cs) | 0, cj1 = ((z + r) / cs) | 0;
    for (let ci = ci0; ci <= ci1; ci++) {
      for (let cj = cj0; cj <= cj1; cj++) {
        const arr = this.map.get(this._key(ci, cj));
        if (arr) for (const e of arr) if (!e.dead && cb(e) === false) return;
      }
    }
  }
  nearest(x, z, r, filter) {
    let best = null, bd = r * r;
    this.query(x, z, r, (e) => {
      if (!filter(e)) return;
      const dx = e.x - x, dz = e.z - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = e; }
    });
    return best;
  }
}

// ---------------------------------------------------------------------------
// Unit
// ---------------------------------------------------------------------------
export class Unit {
  constructor(G, defId, owner, x, z, opts = {}) {
    this.G = G;
    this.id = NEXT_ID++;
    this.kind = "unit";
    this.dead = false;
    this.def = UNITS[defId] || opts.def;
    this.defId = defId;
    this.owner = owner;              // Player | null (neutral)
    this.race = this.def.race;
    this.x = x; this.z = z;
    this.y = G.world.heightAt(x, z);
    this.maxHp = this.def.hp + (opts.maxHpBonus || 0);
    this.hp = opts.hp ?? this.maxHp;
    this.maxMana = this.def.mana || 0;
    this.mana = opts.mana ?? this.maxMana;
    this.level = opts.level || 1;
    this.xp = opts.xp || 0;
    this.raised = !!opts.raised;
    this.order = { t: "idle" };
    this.path = null;
    this.pathIdx = 0;
    this.target = null;
    this.cooldown = 0;
    this.buffs = [];
    this.facing = opts.facing ?? (owner ? Math.PI : 0);
    this.animT = Math.random() * 10;
    this.state = "idle";
    this.dyingT = 0;
    this.carry = 0;
    this.carryKind = null; // "gold" | "lumber" while hauling
    this.mine = null;
    this.tree = null;      // tree targeted by a chop order
    this.lastHurt = -99;
    this.repathT = 0;
    this.acquireT = Math.random() * 0.3;
    this.homeX = x; this.homeZ = z;
    this.attackAnim = 0;
    this.spawnT = this.raised ? 0.6 : 0;
    this.isHero = this.def.tags.includes("hero");
    this.heroDead = false;

    // mesh
    this._attachMesh();

    // hp bar (lazy)
    this.hpBar = null;
    this._hpDirty = true;
  }

  _attachMesh() {
    const defId = this.defId;
    const built = buildUnitModel(defId);
    this.mesh = built.group;
    this.parts = built.parts;
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.y = this.facing;
    this.G.scene.add(this.mesh);

    // blob shadow
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    const bs = this.def.tags.includes("heavy") ? 1.5 : (this.def.scale || 1);
    sh.scale.setScalar(defId === "brute" || defId === "colossus" ? 1.6 : defId === "warg" ? 1.3 : 1);
    this.mesh.add(sh);
    sh.position.set(0, 0.05, 0);

    // selection ring
    this.ring = ringMesh(1.05);
    this.mesh.add(this.ring);
    this.ring.position.set(0, 0.07, 0);
  }

  // swap in a (possibly newly loaded) model — used when a GLB arrives late
  rebuildMesh() {
    if (this.mesh) this.G.scene.remove(this.mesh);
    this._attachMesh();
  }

  get radius() { return this.defId === "brute" || this.defId === "colossus" ? 1.5 : this.defId === "warg" ? 1.1 : 0.8; }

  effDmg() {
    let d = this.def.dmg + (this.isHero ? (this.level - 1) * 3 : 0);
    for (const b of this.buffs) if (b.dmgMul) d *= b.dmgMul;
    return d;
  }
  effSpeed() {
    let s = this.def.speed;
    for (const b of this.buffs) if (b.speedMul) s *= b.speedMul;
    return s;
  }
  effArmor() { return this.def.armor; }

  addBuff(b) {
    const ex = this.buffs.find((x) => x.id === b.id);
    if (ex) { ex.t = b.dur; }
    else this.buffs.push({ ...b, t: b.dur });
  }

  giveOrder(order) {
    if (this.dead || this.state === "dying") return;
    this.order = order;
    this.path = null;
    this.pathIdx = 0;
    if (order.t !== "attack") this.target = null;
    this.repathT = 0;
    if (order.t === "move" || order.t === "amove") {
      this._pathTo(order.x, order.z);
    }
  }
  _pathTo(x, z) {
    this.path = this.G.world.findPath(this.x, this.z, x, z);
    this.pathIdx = 0;
    this.destX = x; this.destZ = z;
  }

  // ---- targeting ------------------------------------------------------------
  scanForTarget(radius, opts = {}) {
    const G = this.G;
    let best = null, bd = radius * radius;
    G.grid.query(this.x, this.z, radius, (e) => {
      if (e.dead || e === this) return;
      if (e.kind !== "unit" && !(opts.buildings && e.kind === "building")) return;
      if (!this._isEnemy(e)) return;
      if (e.kind === "building" && !e.complete) return;
      const dx = e.x - this.x, dz = e.z - this.z;
      const d = dx * dx + dz * dz;
      if (d < bd) {
        // buildings count slightly less than units for auto-acquire
        if (e.kind === "building" && !opts.buildings) return;
        bd = d; best = e;
      }
    });
    return best;
  }
  _isEnemy(e) {
    if (this.owner === null) return e.owner !== null && e.kind === "unit"; // creeps hate everyone with an owner
    if (e.owner === null) return e.kind === "unit";
    return e.owner.id !== this.owner.id;
  }

  // ---- damage -----------------------------------------------------------------
  takeDamage(amount, src) {
    if (this.dead || this.state === "dying") return;
    const red = clamp(0.06 * this.effArmor(), 0, 0.6);
    const final = Math.max(1, amount * (1 - red));
    this.hp -= final;
    this.lastHurt = this.G.time;
    this._hpDirty = true;
    if (this.kind === "building" && this.owner && this.owner.human) G_alertAttack(this.G, this);
    if (this.hp <= 0) this.die(src);
  }
  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this._hpDirty = true;
  }

  die(src) {
    if (this.state === "dying" || this.dead) return;
    this.state = "dying";
    this.dyingT = 0;
    this.target = null;
    this.G.audio?.play(this.race === "ash" ? "death_ash" : this.race === "pale" ? "death_pale" : "death_neutral");
    if (src && src.owner && this.G.me && src.owner.id === this.G.me.id && this.G.stats) this.G.stats.myKills++;
    // XP to nearby enemy heroes
    if (src && src.owner && src.owner !== this.owner) {
      const xpGain = this.def.xp || Math.max(8, Math.round(this.maxHp / 8));
      for (const u of this.G.units) {
        if (u.isHero && !u.heroDead && u.owner === src.owner && dist(u.x, u.z, this.x, this.z) < 16) {
          u.gainXP(xpGain);
        }
      }
    }
  }

  gainXP(n) {
    this.xp += n;
    let need = this.xpNeed();
    while (this.xp >= need && this.level < 10) {
      this.xp -= need;
      this.level++;
      this.maxHp += 70;
      this.hp = Math.min(this.maxHp, this.hp + 70);
      this.maxMana += 20;
      this.mana = Math.min(this.maxMana, this.mana + 20);
      this.G.audio?.play("levelup");
      need = this.xpNeed();
    }
  }
  xpNeed() { return 100 + (this.level - 1) * 70; }

  // ---- main update -------------------------------------------------------------
  update(dt) {
    const G = this.G;
    if (this.dead) return;
    if (this.state === "dying") {
      this.dyingT += dt;
      const t = clamp(this.dyingT / 0.7, 0, 1);
      this.mesh.rotation.x = t * Math.PI / 2 * (this.id % 2 ? 1 : -1);
      this.mesh.position.y = this.y - t * 0.35;
      if (this.ring) this.ring.visible = false;
      if (t >= 1) this._finishDeath();
      return;
    }
    if (this.spawnT > 0) {
      this.spawnT -= dt;
      const k = clamp(1 - this.spawnT / 0.6, 0, 1);
      this.mesh.position.y = this.y - (1 - k) * 1.6;
      if (this.spawnT <= 0) this.mesh.position.y = this.y;
    }

    // timers
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.animT += dt;
    this.repathT -= dt;
    this.acquireT -= dt;
    for (let i = this.buffs.length - 1; i >= 0; i--) {
      this.buffs[i].t -= dt;
      if (this.buffs[i].t <= 0) this.buffs.splice(i, 1);
    }
    // regen
    if (this.def.regen) {
      let r = this.def.regen;
      if (!this.target && G.time - this.lastHurt > 4) r *= 2.2;
      this.hp = Math.min(this.maxHp, this.hp + r * dt);
    }
    if (this.maxMana) {
      this.mana = Math.min(this.maxMana, this.mana + (this.def.manaRegen || 0.6) * dt);
    }

    // hero death check
    if (this.isHero && this.hp <= 0) { /* handled by die() */ }

    // behavior
    if (this.def.tags.includes("creep")) this._updateCreep(dt);
    else this._updateBehavior(dt);

    // terrain following: y was only sampled at spawn, so units moved onto
    // elevated terrain sank into the hillside (or floated over valleys)
    this.y = G.world.heightAt(this.x, this.z);

    this._animate(dt);
    this._updateHpBar();
  }

  _finishDeath() {
    this.dead = true;
    this.G.scene.remove(this.mesh);
    // dispose ring sprite etc (mesh geometries are per-unit; acceptable)
    const owner = this.owner;
    if (owner && this.isHero) {
      owner.heroDead = true;
      owner.heroRespawnT = this.def.respawn;
    }
    if (owner) owner.recalcSupply();
    // corpse
    this.G.spawnCorpse(this);
    const idx = this.G.units.indexOf(this);
    if (idx >= 0) this.G.units.splice(idx, 1);
    if (this.G.selected.indexOf(this) >= 0) {
      this.G.selected.splice(this.G.selected.indexOf(this), 1);
      this.G.ui?.onSelectionChanged();
    }
  }

  // ---- behavior dispatch ---------------------------------------------------------
  _updateBehavior(dt) {
    const o = this.order;
    switch (o.t) {
      case "move": this._updateMoveTo(dt, o, false); break;
      case "amove": this._updateMoveTo(dt, o, true); break;
      case "attack": this._updateAttackOrder(dt); break;
      case "harvest": this._updateHarvest(dt); break;
      case "chop": this._updateChop(dt); break;
      case "build": this._updateBuildOrder(dt); break;
      case "returngold": this._updateReturnGold(dt); break;
      case "hold": this._updateHold(dt); break;
      case "idle": default: this._updateIdle(dt); break;
    }
  }

  _moveToward(tx, tz, dt, arriveR = 0.5) {
    const dx = tx - this.x, dz = tz - this.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < arriveR) return true;
    const sp = this.effSpeed() * dt;
    const step = Math.min(sp, d - arriveR * 0.5);
    this.x += (dx / d) * step;
    this.z += (dz / d) * step;
    this.facing = lerpAngle(this.facing, angleTo(this.x, this.z, tx, tz), clamp(dt * 10, 0, 1));
    this.state = "walk";
    return d < arriveR + step;
  }

  _followPath(dt, onArrive) {
    if (!this.path || this.pathIdx >= this.path.length) { if (onArrive) onArrive(); return true; }
    const [px, pz] = this.path[this.pathIdx];
    if (this._moveToward(px, pz, dt, 0.55)) {
      this.pathIdx++;
      if (this.pathIdx >= this.path.length) { if (onArrive) onArrive(); return true; }
    }
    return false;
  }

  _updateMoveTo(dt, o, attackMove) {
    // acquire enemies while moving (attack-move) or always near (idle-ish)
    if (attackMove) {
      if (this.acquireT <= 0) {
        this.acquireT = 0.25;
        const t = this.scanForTarget(this.def.vision, { buildings: true });
        if (t) { this.target = t; this.order = { t: "amove", x: o.x, z: o.z, resume: true }; }
      }
      if (this.target) {
        if (this.target.dead) { this.target = null; this.order = { t: "amove", x: o.x, z: o.z }; this._pathTo(o.x, o.z); }
        else this._engage(dt, o.x, o.z);
        return;
      }
    }
    const arrived = this._followPath(dt, () => {
      this.order = { t: "idle" };
      this.state = "idle";
    });
    if (!arrived && !this.path) { this.order = { t: "idle" }; }
  }

  _updateAttackOrder(dt) {
    const t = this.target;
    if (!t || t.dead || (t.kind === "building" && t.dead)) {
      this.order = { t: "idle" };
      return;
    }
    const reach = this.def.range + (t.kind === "building" ? t.def.r : 0.6) + this.radius;
    const d = dist(this.x, this.z, t.x, t.z);
    if (d <= reach) {
      this.state = "attack";
      this.facing = lerpAngle(this.facing, angleTo(this.x, this.z, t.x, t.z), clamp(dt * 12, 0, 1));
      this._tryAttack(t);
    } else {
      if (!this.path || this.repathT <= 0) {
        this.repathT = 1.0;
        this.path = this.G.world.findPath(this.x, this.z, t.x, t.z);
        this.pathIdx = 0;
      }
      this._followPath(dt);
    }
  }

  _engage(dt, leashX, leashZ) {
    const t = this.target;
    if (!t || t.dead) { this.target = null; return; }
    const reach = this.def.range + (t.kind === "building" ? t.def.r : 0.6) + this.radius;
    const d = dist(this.x, this.z, t.x, t.z);
    if (d <= reach) {
      this.path = null;
      this.state = "attack";
      this.facing = lerpAngle(this.facing, angleTo(this.x, this.z, t.x, t.z), clamp(dt * 12, 0, 1));
      this._tryAttack(t);
    } else {
      // leash for non-attackmove chases
      if (this.order.t === "idle" || this.order.t === "hold") {
        if (dist(t.x, t.z, this.homeX, this.homeZ) > 14) { this.target = null; this.order = { t: "idle" }; return; }
      }
      if (!this.path || this.repathT <= 0) {
        this.repathT = 0.8;
        this.path = this.G.world.findPath(this.x, this.z, t.x, t.z);
        this.pathIdx = 0;
      }
      this._followPath(dt);
    }
  }

  _updateIdle(dt) {
    if (this.target && !this.target.dead) {
      this._engage(dt, this.homeX, this.homeZ);
      return;
    }
    this.target = null;
    if (this.acquireT <= 0) {
      this.acquireT = 0.3;
      const t = this.scanForTarget(this.def.vision * 0.85);
      if (t) { this.target = t; this.homeX = this.x; this.homeZ = this.z; }
    }
    this.state = "idle";
  }

  _updateHold(dt) {
    if (this.target && !this.target.dead) {
      const reach = this.def.range + (this.target.kind === "building" ? this.target.def.r : 0.6) + this.radius;
      if (dist(this.x, this.z, this.target.x, this.target.z) <= reach) {
        this.facing = lerpAngle(this.facing, angleTo(this.x, this.z, this.target.x, this.target.z), clamp(dt * 12, 0, 1));
        this._tryAttack(this.target);
        return;
      }
      this.target = null;
    }
    if (this.acquireT <= 0) {
      this.acquireT = 0.3;
      const reach = this.def.range + 0.6;
      const t = this.scanForTarget(reach);
      if (t) this.target = t;
    }
    this.state = "idle";
  }

  _updateCreep(dt) {
    const o = this.order;
    const def = this.def;
    if (this.target && !this.target.dead) {
      const dHome = dist(this.target.x, this.target.z, this.homeX, this.homeZ);
      const d = dist(this.x, this.z, this.target.x, this.target.z);
      const reach = def.range + 0.6 + this.radius;
      if (dHome > def.leash + 6 || d > def.leash + 8) {
        this.target = null;
        this._pathTo(this.homeX, this.homeZ);
      } else if (d <= reach) {
        this.path = null;
        this.state = "attack";
        this.facing = lerpAngle(this.facing, angleTo(this.x, this.z, this.target.x, this.target.z), clamp(dt * 12, 0, 1));
        this._tryAttack(this.target);
        return;
      } else {
        if (!this.path || this.repathT <= 0) {
          this.repathT = 0.8;
          this.path = this.G.world.findPath(this.x, this.z, this.target.x, this.target.z);
          this.pathIdx = 0;
        }
        this._followPath(dt);
        return;
      }
    }
    if (this.path && this.pathIdx < this.path.length) {
      this._followPath(dt, () => { this.order = { t: "idle" }; this.state = "idle"; });
      return;
    }
    // idle: scan for a victim
    if (this.acquireT <= 0) {
      this.acquireT = 0.4;
      const t = this.scanForTarget(def.aggro || 8);
      if (t) {
        this.target = t;
        this.homeX = this.homeX; // keep camp home
      }
    }
    this.state = "idle";
  }

  // ---- worker ----------------------------------------------------------------
  _updateHarvest(dt) {
    const G = this.G;
    let mine = this.mine;
    if (!mine || mine.depleted || mine.dead) {
      mine = this._findMine();
      this.mine = mine;
      if (!mine) { this.order = { t: "idle" }; return; }
      this._pathTo(mine.x, mine.z + 2.4);
      this.order = { t: "harvest", phase: "toMine" };
      return;
    }
    const phase = this.order.phase || "toMine";
    if (phase === "toMine") {
      const d = dist(this.x, this.z, mine.x, mine.z);
      if (d < 3.4) {
        this.order.phase = "mining";
        this.mineT = 0;
        this.facing = angleTo(this.x, this.z, mine.x, mine.z);
      } else if (!this.path || this.repathT <= 0) {
        this.repathT = 1.2;
        this.path = G.world.findPath(this.x, this.z, mine.x, mine.z + 2.4);
        this.pathIdx = 0;
      } else {
        this._followPath(dt);
      }
    } else if (phase === "mining") {
      this.state = "mine";
      this.mineT += dt;
      if (this.mineT >= this.def.mineTime) {
        this.mineT = 0;
        this.carry += 2;
        if (this.carry >= this.def.carry || mine.depleted) {
          this.carryKind = "gold";
          this.order = { t: "returngold" };
          const drop = this._findDropoff();
          if (!drop) { this.order = { t: "idle" }; return; }
          this.dropTarget = drop;
          this._pathTo(drop.x, drop.z + drop.def.r + 1.2);
        }
      }
    }
  }

  // Stand-off point for chopping: the tree's own cell is blocked (it's decor),
  // so path to a free spot ~2.4 units out instead of the trunk itself.
  _treeApproach(tree) {
    const G = this.G;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.37;
      const S = G.world.size;
      const px = clamp(tree.x + Math.cos(ang) * 2.4, 2, S - 2);
      const pz = clamp(tree.z + Math.sin(ang) * 2.4, 2, S - 2);
      const [ci, cj] = G.world.cellOf(px, pz);
      if (!G.world.isBlocked(ci, cj)) return [px, pz];
    }
    return [tree.x, tree.z + 2.4];
  }

  // ---- lumber: chop a tree ----------------------------------------------------
  _updateChop(dt) {
    const G = this.G;
    let tree = this.tree;
    if (!tree || tree.dead || tree.amount <= 0) {
      tree = this._findTree();
      this.tree = tree;
      if (!tree) { this.order = { t: "idle" }; return; }
      const [ax, az] = this._treeApproach(tree);
      this._pathTo(ax, az);
      this.order = { t: "chop", phase: "toTree" };
      return;
    }
    const phase = this.order.phase || "toTree";
    if (phase === "toTree") {
      const d = dist(this.x, this.z, tree.x, tree.z);
      if (d < 3.4) {
        this.order.phase = "chopping";
        this.mineT = 0;
        this.facing = angleTo(this.x, this.z, tree.x, tree.z);
      } else if (!this.path || this.repathT <= 0) {
        this.repathT = 1.2;
        const [ax, az] = this._treeApproach(tree);
        this.path = G.world.findPath(this.x, this.z, ax, az);
        this.pathIdx = 0;
      } else {
        this._followPath(dt);
      }
    } else if (phase === "chopping") {
      this.state = "mine"; // reuse the swing animation
      this.mineT += dt;
      if (this.mineT >= this.def.mineTime * 1.15) {
        this.mineT = 0;
        this.carry += 2;
        tree.amount = Math.max(0, tree.amount - 2);
        // the tree visibly shrinks as it is chopped down
        G.world.setTreeFullness(tree.idx, 0.25 + 0.75 * (tree.amount / tree.maxAmount));
        if (tree.amount <= 0) {
          G.world.setTreeFullness(tree.idx, 0.001);
          G.audio?.playAt("melee", tree.x, tree.z); // woody crack
        }
        if (this.carry >= this.def.carry || tree.amount <= 0) {
          this.carryKind = "lumber";
          this.order = { t: "returngold" }; // same trip home, different cargo
          const drop = this._findDropoff();
          if (!drop) { this.order = { t: "idle" }; return; }
          this.dropTarget = drop;
          this._pathTo(drop.x, drop.z + drop.def.r + 1.2);
        }
      }
    }
  }
  _findTree() {
    let best = null, bd = 1e9;
    for (const t of this.G.trees) {
      if (t.dead || t.amount <= 0) continue;
      const d = dist(this.x, this.z, t.x, t.z);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }
  _findMine() {
    let best = null, bd = 1e9;
    for (const m of this.G.mines) {
      if (m.depleted || m.dead) continue;
      const d = dist(this.x, this.z, m.x, m.z);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  _findDropoff() {
    if (!this.owner) return null;
    let best = null, bd = 1e9;
    for (const b of this.G.buildings) {
      if (b.dead || b.owner !== this.owner || !b.complete || !b.def.main) continue;
      const d = dist(this.x, this.z, b.x, b.z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  _updateReturnGold(dt) {
    const G = this.G;
    let drop = this.dropTarget;
    if (!drop || drop.dead || !drop.complete) {
      drop = this._findDropoff();
      this.dropTarget = drop;
      if (!drop) {
        this.order = this.carry > 0 ? { t: "idle" }
          : this.carryKind === "lumber" ? { t: "chop", phase: "toTree" }
          : { t: "harvest", phase: "toMine" };
        return;
      }
      this._pathTo(drop.x, drop.z + drop.def.r + 1.2);
    }
    const d = dist(this.x, this.z, drop.x, drop.z);
    if (d < drop.def.r + 2.0) {
      // deposit — cargo decides which purse it lands in
      const kind = this.carryKind || "gold";
      if (kind === "lumber") {
        if (this.owner) this.owner.lumber += this.carry;
        G.audio?.playAt("build_place", this.x, this.z); // dull wood thud
      } else {
        const gain = this.carry * (this.owner ? this.owner.incomeMul : 1);
        if (this.owner) this.owner.gold += Math.round(gain);
        G.audio?.playAt("coin", this.x, this.z);
      }
      this.carry = 0;
      this.carryKind = null;
      if (kind === "lumber") {
        this.order = { t: "chop", phase: "toTree" };
        const tree = this._findTree();
        this.tree = tree;
        if (tree) { const [ax, az] = this._treeApproach(tree); this._pathTo(ax, az); }
      } else {
        this.order = { t: "harvest", phase: "toMine" };
        const mine = this._findMine();
        this.mine = mine;
        if (mine) this._pathTo(mine.x, mine.z + 2.4);
      }
    } else if (!this.path || this.repathT <= 0) {
      this.repathT = 1.2;
      this.path = G.world.findPath(this.x, this.z, drop.x, drop.z + drop.def.r + 1.2);
      this.pathIdx = 0;
      this._followPath(dt);
    } else {
      this._followPath(dt);
    }
  }

  _updateBuildOrder(dt) {
    const b = this.order.building;
    if (!b || b.dead) { this.order = { t: "idle" }; return; }
    const d = dist(this.x, this.z, b.x, b.z);
    if (d < b.def.r + 2.2) {
      this.state = "build";
      this.facing = angleTo(this.x, this.z, b.x, b.z);
      b.progress += dt / b.def.time;
      if (b.progress >= 1) {
        b.completeBuilding();
        // back to the economy: resume mining (self-heals to idle if no mine)
        this.order = { t: "harvest", phase: "toMine" };
        this.state = "idle";
      }
    } else if (!this.path || this.repathT <= 0) {
      this.repathT = 1.0;
      this.path = this.G.world.findPath(this.x, this.z, b.x, b.z + b.def.r + 1);
      this.pathIdx = 0;
      this._followPath(dt);
    } else {
      this._followPath(dt);
    }
  }

  // ---- combat ------------------------------------------------------------------
  _tryAttack(target) {
    if (this.cooldown > 0) return;
    this.cooldown = this.def.cd;
    this.attackAnim = 0.38;
    const dmg = this.effDmg();
    if (this.def.proj) {
      G_spawnProjectile(this.G, this, target, dmg, this.def.proj);
      this.G.audio?.playAt(this.race === "pale" ? "bow_pale" : "bow_ash", this.x, this.z);
    } else {
      applyDamage(this.G, this, target, dmg, this.def.splash || this.def.cleave);
      this.G.audio?.playAt("melee", this.x, this.z);
    }
  }

  // ---- animation ----------------------------------------------------------------
  _animate(dt) {
    const p = this.parts;
    if (!p) return;
    const t = this.animT;
    if (this.attackAnim > 0) this.attackAnim -= dt;

    const walking = this.state === "walk";
    const sw = walking ? Math.sin(t * 9) * 0.55 : 0;

    if (p.rLeg) { p.rLeg.rotation.x = sw; p.lLeg.rotation.x = -sw; }
    if (p.legs) {
      p.legs.forEach((l, i) => { l.rotation.x = walking ? Math.sin(t * 11 + i * Math.PI) * 0.5 : 0; });
    }
    if (p.rArm && p.lArm) {
      if (this.state === "attack" || this.attackAnim > 0) {
        const k = 1 - clamp(this.attackAnim / 0.38, 0, 1);
        p.rArm.rotation.x = -2.0 + k * 2.6;
        p.lArm.rotation.x = sw * 0.4;
      } else if (this.state === "mine" || this.state === "build") {
        p.rArm.rotation.x = -1.2 + Math.sin(t * 8) * 0.9;
        p.lArm.rotation.x = 0;
      } else {
        p.rArm.rotation.x = -sw * 0.7;
        p.lArm.rotation.x = sw * 0.7;
      }
    }
    if (p.torso && this.race !== "pale") {
      p.torso.position.y = 1.25 + (walking ? Math.abs(Math.sin(t * 9)) * 0.06 : Math.sin(t * 2) * 0.02);
    }
    if (this.defId === "wailcaller" || this.defId === "morvun") {
      // hover bob
      const base = this.defId === "wailcaller" ? 0.25 : 0;
      this.mesh.position.y = this.y + base + Math.sin(t * 2.2) * 0.08;
    } else if (this.mesh.userData.glbBob) {
      // GLB units have no rig — just a subtle life bob, stronger while walking
      const step = walking ? Math.abs(Math.sin(t * 9)) * 0.05 : 0;
      this.mesh.position.y = this.y + step + Math.sin(t * 2) * 0.02;
    } else if (this.spawnT <= 0 && this.state !== "dying") {
      this.mesh.position.y = this.y;
    }
    if (p.head && this.state === "idle") {
      p.head.rotation.y = Math.sin(t * 0.7) * 0.15;
    }
    this.mesh.rotation.y = this.facing;
    this.mesh.position.x = this.x;
    this.mesh.position.z = this.z;
  }

  _updateHpBar() {
    const show = (this.hp < this.maxHp - 0.5 || this.isHero || this.G.selected.includes(this)) && this.state !== "dying";
    if (show) {
      if (!this.hpBar) { this.hpBar = makeHpBar(); this.G.scene.add(this.hpBar); }
      const pct = this.hp / this.maxHp;
      if (this._hpDirty || !this.hpBar.userData.lastPct || Math.abs(this.hpBar.userData.lastPct - pct) > 0.01) {
        updateHpBar(this.hpBar, pct, this.isHero ? "#6ee06e" : undefined);
        this.hpBar.userData.lastPct = pct;
        this._hpDirty = false;
      }
      const h = this.defId === "brute" || this.defId === "colossus" ? 4.6 : this.defId === "warg" ? 3.2 : 2.9;
      this.hpBar.position.set(this.x, this.y + h, this.z);
      this.hpBar.visible = true;
    } else if (this.hpBar) {
      this.hpBar.visible = false;
    }
  }

  setRing(on, color) {
    if (!this.ring) return;
    this.ring.visible = on;
    if (on && color) this.ring.material.color.set(color);
    else if (on) this.ring.material.color.set(0x53ff53);
  }
}

// ---------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------
export class Building {
  constructor(G, defId, owner, x, z, opts = {}) {
    this.G = G;
    this.id = NEXT_ID++;
    this.kind = "building";
    this.dead = false;
    this.def = BUILDINGS[defId];
    this.defId = defId;
    this.owner = owner;
    this.race = this.def.race;
    this.x = x; this.z = z;
    this.y = G.world.heightAt(x, z);
    this.maxHp = this.def.hp;
    this.progress = opts.instant ? 1 : 0;
    this.complete = !!opts.instant;
    this.hp = this.maxHp * (this.complete ? 1 : 0.3);
    this.queue = [];
    this.rally = null;
    this.cooldown = 0;
    this.alerted = false;
    this.lastAttackAlert = -99;

    this.mesh = null;
    this.scaffold = null;
    this.ring = ringMesh(this.def.r + 0.4);
    this.ring.position.set(x, this.y + 0.08, z);
    G.scene.add(this.ring);

    if (this.complete) this._buildFullMesh();
    else this._buildScaffold();

    // blob shadow
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(this.def.r * 2.6, this.def.r * 2.6), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, this.y + 0.04, z);
    this.shadow = sh;
    G.scene.add(sh);

    this.hpBar = null;
    this._hpDirty = true;

    if (this.complete) {
      G.world.blockArea(x, z, this.def.r);
      owner.recalcSupply();
    }
  }

  _buildScaffold() {
    const g = new THREE.Group();
    const r = this.def.r;
    g.add(box(r * 2, 0.3, r * 2, 0x6a5c48, 0, 0.15, 0));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      g.add(cyl(0.12, 0.12, 2.6, 0x7a6a52, sx * r * 0.8, 1.3, sz * r * 0.8, 4));
    }
    g.add(box(r * 1.7, 0.14, 0.14, 0x7a6a52, 0, 2.4, -r * 0.8));
    g.add(box(r * 1.7, 0.14, 0.14, 0x7a6a52, 0, 2.4, r * 0.8));
    g.position.set(this.x, this.y, this.z);
    this.scaffold = g;
    this.G.scene.add(g);
  }

  _buildFullMesh() {
    const built = buildBuildingModel(this.defId);
    this.mesh = built.group;
    this.parts = built.parts;
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.y = this.owner ? (this.owner.id === 0 ? Math.PI * 0.15 : Math.PI * 1.15) : 0;
    this.G.scene.add(this.mesh);
  }

  // swap in a (possibly newly loaded) GLB model late
  rebuildMesh() {
    if (this.mesh) this.G.scene.remove(this.mesh);
    this._buildFullMesh();
  }

  completeBuilding() {
    if (this.complete) return;
    this.complete = true;
    this.progress = 1;
    this.hp = this.maxHp;
    this._hpDirty = true;
    if (this.scaffold) { this.G.scene.remove(this.scaffold); this.scaffold = null; }
    this._buildFullMesh();
    this.G.world.blockArea(this.x, this.z, this.def.r);
    // shove out any unit that was standing where the walls went up
    for (const u of this.G.units) {
      if (u.dead || u.state === "dying") continue;
      const dx = u.x - this.x, dz = u.z - this.z;
      if (Math.abs(dx) < this.def.r + 0.6 && Math.abs(dz) < this.def.r + 0.6) {
        const d = Math.hypot(dx, dz) || 1;
        const [nx, nz] = this.G.world.findOpenNear(
          this.x + (dx / d) * (this.def.r + 2.5), this.z + (dz / d) * (this.def.r + 2.5), 2);
        u.x = nx; u.z = nz; u.path = null;
      }
    }
    this.owner.recalcSupply();
    this.G.audio?.playAt("build_done", this.x, this.z);
    this.G.ui?.onWorldChanged();
  }

  canTrain(defId) {
    const u = UNITS[defId];
    if (!this.complete || this.queue.length >= 5) return { ok: false, why: "busy" };
    if (this.owner.gold < u.cost) return { ok: false, why: "gold" };
    if (this.owner.lumber < (u.lumber || 0)) return { ok: false, why: "lumber" };
    if (u.supply > 0 && this.owner.supplyUsed + u.supply > this.owner.supplyCap) return { ok: false, why: "supply" };
    if (u.tags.includes("hero")) {
      for (const unit of this.G.units) if (unit.isHero && unit.owner === this.owner && !unit.heroDead) return { ok: false, why: "hero" };
    }
    return { ok: true };
  }

  train(defId) {
    const chk = this.canTrain(defId);
    if (!chk.ok) {
      if (chk.why === "supply") this.G.ui?.flashSupply();
      if (chk.why === "gold") this.G.audio?.play("deny");
      if (chk.why === "lumber") {
        this.G.audio?.play("deny");
        this.G.ui?.alert("Not enough lumber — chop more trees.", "#d84a3a", 2.5);
      }
      return false;
    }
    const u = UNITS[defId];
    this.owner.gold -= u.cost;
    this.owner.lumber -= u.lumber || 0;
    this.queue.push({ defId, t: 0, time: u.time });
    this.G.audio?.playAt(this.race === "ash" ? "train_ash" : "train_pale", this.x, this.z);
    this.G.ui?.onSelectionChanged();
    return true;
  }

  cancelTrain(i) {
    const item = this.queue[i];
    if (!item) return;
    const u = UNITS[item.defId];
    this.owner.gold += u.cost;
    this.owner.lumber += u.lumber || 0;
    this.queue.splice(i, 1);
    this.G.ui?.onSelectionChanged();
  }

  _spawnFromQueue() {
    const item = this.queue.shift();
    const u = UNITS[item.defId];
    // spawn position: rally point or in front of building
    let sx, sz;
    if (this.rally) {
      [sx, sz] = this.G.world.findOpenNear(this.rally.x, this.rally.z, 3);
    } else {
      const ang = Math.atan2(this.G.world.size / 2 - this.z, this.G.world.size / 2 - this.x);
      sx = this.x + Math.cos(ang) * (this.def.r + 1.6);
      sz = this.z + Math.sin(ang) * (this.def.r + 1.6);
      [sx, sz] = this.G.world.findOpenNear(sx, sz, 2.5);
    }
    const unit = new Unit(this.G, item.defId, this.owner, sx, sz, {});
    this.G.units.push(unit);
    this.owner.recalcSupply();
    this.G.audio?.playAt(this.race === "ash" ? "ready_ash" : "ready_pale", this.x, this.z);
    if (this.rally) unit.giveOrder({ t: "amove", x: this.rally.x, z: this.rally.z });
    this.G.ui?.onSelectionChanged();
    return unit;
  }

  update(dt) {
    if (this.dead) return;
    const G = this.G;
    // production
    if (this.complete && this.queue.length) {
      this.queue[0].t += dt;
      if (this.queue[0].t >= this.queue[0].time) this._spawnFromQueue();
      G.ui?.onProductionTick?.();
    }
    // tower attack
    if (this.complete && this.def.attack) {
      this.cooldown = Math.max(0, this.cooldown - dt);
      if (this.cooldown <= 0) {
        const atk = this.def.attack;
        let best = null, bd = atk.range * atk.range;
        G.grid.query(this.x, this.z, atk.range, (e) => {
          if (e.dead || e.kind !== "unit" || !e.owner || e.owner.id === this.owner.id) return;
          const dx = e.x - this.x, dz = e.z - this.z;
          const d = dx * dx + dz * dz;
          if (d < bd) { bd = d; best = e; }
        });
        if (best) {
          this.cooldown = atk.cd;
          G_spawnProjectile(G, this, best, atk.dmg, "tower");
          G.audio?.playAt("tower_shot", this.x, this.z);
        }
      }
    }
    this._updateHpBar();
    if (this.parts?.tip) this.parts.tip.rotation.y += dt * 1.5;
  }

  takeDamage(amount, src) {
    if (this.dead) return;
    const red = clamp(0.06 * this.def.armor, 0, 0.6);
    this.hp -= Math.max(1, amount * (1 - red));
    this._hpDirty = true;
    if (this.owner && this.owner.human) G_alertAttack(this.G, this);
    if (this.hp <= 0) this.die(src);
  }

  die(src) {
    if (this.dead) return;
    this.dead = true;
    if (this.complete) {
      this.G.world.unblockArea(this.x, this.z, this.def.r);
      this.owner.recalcSupply();
    }
    // clear workers building it
    for (const u of this.G.units) {
      if (u.order && u.order.t === "build" && u.order.building === this) u.order = { t: "idle" };
    }
    if (this.mesh) this.G.scene.remove(this.mesh);
    if (this.scaffold) this.G.scene.remove(this.scaffold);
    this.G.scene.remove(this.ring);
    this.G.scene.remove(this.shadow);
    if (this.hpBar) this.G.scene.remove(this.hpBar);
    this.G.audio?.playAt("building_down", this.x, this.z);
    const idx = this.G.buildings.indexOf(this);
    if (idx >= 0) this.G.buildings.splice(idx, 1);
    const si = this.G.selected.indexOf(this);
    if (si >= 0) { this.G.selected.splice(si, 1); this.G.ui?.onSelectionChanged(); }
    this.G.ui?.onWorldChanged();
  }

  _updateHpBar() {
    const show = (this.hp < this.maxHp - 0.5 || this.G.selected.includes(this)) && !this.dead;
    if (show) {
      if (!this.hpBar) { this.hpBar = makeHpBar(); this.G.scene.add(this.hpBar); }
      const pct = this.complete ? this.hp / this.maxHp : this.progress;
      if (this._hpDirty || !this.hpBar.userData.lastPct || Math.abs(this.hpBar.userData.lastPct - pct) > 0.01) {
        updateHpBar(this.hpBar, pct, this.complete ? undefined : "#d8b23a");
        this.hpBar.userData.lastPct = pct;
        this._hpDirty = false;
      }
      this.hpBar.position.set(this.x, this.y + this.def.r * 1.4 + 2.2, this.z);
      this.hpBar.visible = true;
    } else if (this.hpBar) {
      this.hpBar.visible = false;
    }
  }

  setRing(on, color) {
    this.ring.visible = on;
    if (on) this.ring.material.color.set(color || 0x53ff53);
  }
}

// ---------------------------------------------------------------------------
// Mine (gold)
// ---------------------------------------------------------------------------
export class Mine {
  constructor(G, x, z, gold) {
    this.G = G;
    this.id = NEXT_ID++;
    this.kind = "mine";
    this.dead = false;
    this.x = x; this.z = z;
    this.y = G.world.heightAt(x, z);
    this.gold = gold;
    this.maxGold = gold;
    this.depleted = false;
    this.mesh = buildMineModel(false);
    this.mesh.position.set(this.x, this.y, this.z);
    G.scene.add(this.mesh);
    G.world.blockArea(x, z, 3.2);
  }
  harvest(amount) {
    this.gold = Math.max(0, this.gold - amount);
    if (this.gold <= 0 && !this.depleted) {
      this.depleted = true;
      this.G.scene.remove(this.mesh);
      this.mesh = buildMineModel(true);
      this.mesh.position.set(this.x, this.y, this.z);
      this.G.scene.add(this.mesh);
    }
  }
}

// ---------------------------------------------------------------------------
// Corpse
// ---------------------------------------------------------------------------
export class Corpse {
  constructor(G, unit) {
    this.G = G;
    this.id = NEXT_ID++;
    this.kind = "corpse";
    this.dead = false;
    this.x = unit.x; this.z = unit.z;
    this.y = G.world.heightAt(unit.x, unit.z);
    this.defId = unit.defId;
    this.race = unit.race;
    this.owner = unit.owner;
    this.t = 0;
    this.ttl = this.race === "pale" ? 99999 : 22; // Pale corpses persist (fuel for Raise Dead)
    const built = buildUnitModel(unit.defId);
    this.mesh = built.group;
    this.mesh.rotation.z = Math.PI / 2 * 0.94;
    this.mesh.rotation.y = Math.random() * 6.28;
    this.mesh.position.set(this.x, this.y - 0.25, this.z);
    this.mesh.scale.setScalar(0.96);
    G.scene.add(this.mesh);
    // raisable marker (faint blue ring) for Pale-side corpses on the field
    if (this.race !== "pale") {
      this.marker = ringMesh(1.0, 0x6aa8d8);
      this.marker.material.opacity = 0.25;
      this.marker.position.set(this.x, this.y + 0.06, this.z);
      G.scene.add(this.marker);
    }
  }
  update(dt) {
    if (this.dead) return;
    this.t += dt;
    if (this.t > this.ttl) {
      // sink & fade
      const k = clamp((this.t - this.ttl) / 3, 0, 1);
      this.mesh.position.y -= dt * 0.3;
      this.mesh.scale.multiplyScalar(1 - dt * 0.25);
      if (this.marker) this.marker.material.opacity = 0.25 * (1 - k);
      if (k >= 1) this.remove();
    }
  }
  remove() {
    this.dead = true;
    this.G.scene.remove(this.mesh);
    if (this.marker) this.G.scene.remove(this.marker);
    const idx = this.G.corpses.indexOf(this);
    if (idx >= 0) this.G.corpses.splice(idx, 1);
  }
}

// ---------------------------------------------------------------------------
// Projectiles
// ---------------------------------------------------------------------------
const _projGeo = {
  arrow: new THREE.CylinderGeometry(0.03, 0.03, 1.1, 4),
  bone: new THREE.CylinderGeometry(0.05, 0.05, 0.5, 4),
  wisp: new THREE.SphereGeometry(0.16, 6, 6),
  tower: new THREE.CylinderGeometry(0.05, 0.05, 1.3, 4),
};
const _projMat = {
  arrow: mat(0x8a7a5a),
  bone: mat(0xc9cdc2),
  wisp: glow(0x8fd8ff),
  tower: mat(0x9aa0a4),
};

export function G_spawnProjectile(G, src, target, dmg, kind) {
  const mesh = new THREE.Mesh(_projGeo[kind] || _projGeo.arrow, _projMat[kind] || _projMat.arrow);
  const sy = (src.y || G.world.heightAt(src.x, src.z)) + 1.6;
  mesh.position.set(src.x, sy, src.z);
  G.scene.add(mesh);
  G.projectiles.push({
    mesh, src, target, dmg, kind,
    x: src.x, y: sy, z: src.z,
    speed: kind === "wisp" ? 18 : 30,
    tx: target.x, tz: target.z,
  });
}

export function updateProjectiles(G, dt) {
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    const tx = p.target.dead ? p.tx : p.target.x;
    const tz = p.target.dead ? p.tz : p.target.z;
    const ty = (p.target.dead ? p.y + 1 : p.target.y + 1);
    const dx = tx - p.x, dy = ty - p.y, dz = tz - p.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const step = p.speed * dt;
    if (d < Math.max(step, 0.7)) {
      // hit
      if (!p.target.dead && p.target.kind !== "mine") {
        applyDamage(G, p.src, p.target, p.dmg, null);
      }
      G.scene.remove(p.mesh);
      G.projectiles.splice(i, 1);
      continue;
    }
    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
    p.z += (dz / d) * step;
    p.mesh.position.set(p.x, p.y, p.z);
    // orient
    p.mesh.lookAt(tx, ty, tz);
    if (p.kind === "arrow" || p.kind === "tower") p.mesh.rotateX(Math.PI / 2);
  }
}

// ---------------------------------------------------------------------------
// Damage application (shared)
// ---------------------------------------------------------------------------
export function applyDamage(G, src, target, amount, splash) {
  if (!target || target.dead) return;
  target.takeDamage(amount, src);
  if (splash && target.kind !== "building") {
    G.grid.query(target.x, target.z, splash.r, (e) => {
      if (e === target || e.dead || e.kind !== "unit") return;
      if (src && src.owner && e.owner && e.owner.id === src.owner.id) return;
      if (src === null && e.owner) return;
      const d = dist(e.x, e.z, target.x, target.z);
      if (d <= splash.r) e.takeDamage(amount * splash.f, src);
    });
  }
}

// ---------------------------------------------------------------------------
// Attack alerts (player building under attack)
// ---------------------------------------------------------------------------
function G_alertAttack(G, b) {
  if (G.time - b.lastAttackAlert > 25) {
    b.lastAttackAlert = G.time;
    G.ui?.alert("Your " + b.def.name + " is under attack!", "#e05545");
    G.audio?.play("alert");
  }
}