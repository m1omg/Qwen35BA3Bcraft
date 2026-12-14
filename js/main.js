// ---------------------------------------------------------------------------
// Qwencraft — main: bootstrap, game state, loop, players, abilities, fog
// visibility, victory conditions.
// ---------------------------------------------------------------------------
import * as THREE from "three";
import { WORLD, UNITS, BUILDINGS, ABILITIES, RACES, DIFFS, PLAYER_COLORS, TREE_LUMBER, validateConfig } from "./config.js";
import { World } from "./world.js";
import { Unit, Building, Mine, Corpse, SpatialHash, updateProjectiles, applyDamage } from "./entities.js";
import { FogLayer } from "./fog.js";
import { Minimap } from "./minimap.js";
import { UI } from "./ui.js";
import { InputController } from "./input.js";
import { AudioSys } from "./audio.js";
import { AIController } from "./ai.js";
import { preloadModels3D } from "./models3d.js";
import { clamp, dist } from "./util.js";

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------
class Player {
  constructor(G, id, race, human, incomeMul) {
    this.G = G;
    this.id = id;
    this.race = race;
    this.human = human;
    this.gold = 500;
    this.lumber = 150;
    this.incomeMul = incomeMul;
    this.supplyCap = 0;
    this.supplyUsed = 0;
    this.ai = null;
    this.heroDead = false;
    this.heroRespawnT = 0;
  }
  recalcSupply() {
    const G = this.G;
    let cap = 0, used = 0;
    for (const b of G.buildings) {
      if (b.owner === this && !b.dead && b.complete) cap += b.def.supply || 0;
    }
    for (const u of G.units) {
      if (u.owner === this && !u.dead && u.state !== "dying" && !u.raised) used += u.def.supply || 0;
    }
    this.supplyCap = cap;
    this.supplyUsed = used;
  }
}

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const G = {
  state: "boot",
  time: 0,
  paused: false,
  scene: null, cameraObj: null, renderer: null,
  world: null,
  players: [], me: null, enemy: null,
  units: [], buildings: [], mines: [], corpses: [], projectiles: [],
  trees: [],
  grid: null,
  selected: [],
  groups: {},
  camera: { tx: 96, tz: 96, yaw: 0, dist: 55, pitch: 0.95, viewW: 60, viewH: 40 },
  mouseWorld: { x: 96, z: 96 },
  fogMe: null, fogFoe: null,
  minimap: null,
  ui: null, input: null, audio: new AudioSys(),
  stats: { myKills: 0 },
  BuildingClass: Building,
  UnitClass: Unit,
};
window.G = G; // debugging

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
function boot() {
  const canvas = document.getElementById("game-canvas");
  G.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  G.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  G.renderer.setSize(window.innerWidth, window.innerHeight);

  G.scene = new THREE.Scene();
  G.scene.background = new THREE.Color(0x0c0e15);
  G.scene.fog = new THREE.FogExp2(0x0c0e15, 0.0026);

  G.cameraObj = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 800);

  // lights — cold dusk with a warm key (r160 physical lights: intensities scaled)
  const hemi = new THREE.HemisphereLight(0x9fb2d4, 0x4a4034, 2.1);
  G.scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6c0, 2.6);
  sun.position.set(90, 140, 40);
  G.scene.add(sun);

  // sky group follows the camera so the moon never clips
  const sky = new THREE.Group();
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(9, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xdde8f4, fog: false })
  );
  moon.position.set(-130, 120, -190);
  sky.add(moon);
  const glowCv = document.createElement("canvas");
  glowCv.width = glowCv.height = 128;
  const gctx = glowCv.getContext("2d");
  const grad = gctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, "rgba(190,215,240,0.5)");
  grad.addColorStop(1, "rgba(190,215,240,0)");
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glowCv), transparent: true, depthWrite: false, fog: false,
  }));
  glow.scale.setScalar(90);
  glow.position.copy(moon.position);
  sky.add(glow);
  G.scene.add(sky);
  G.sky = sky;

  G.ui = new UI(G);
  // optional GLB models — procedural fallback if missing; swap meshes of
  // entities that spawned before a download finished
  preloadModels3D((defId) => {
    for (const b of G.buildings) if (!b.dead && b.complete && b.defId === defId) b.rebuildMesh();
    for (const u of G.units) if (!u.dead && u.state !== "dying" && u.defId === defId) u.rebuildMesh();
  });
  G.input = new InputController(G);

  // config integrity — a mismatched id (e.g. a stale cached file) must never
  // fail silently as an empty build menu again
  const cfgProblems = validateConfig();
  G.cfgProblems = cfgProblems;
  if (cfgProblems.length) {
    console.error("[Qwencraft] CONFIG PROBLEMS:\n" + cfgProblems.join("\n"));
    setTimeout(() => G.ui.alert("Config error: " + cfgProblems[0], "#d84a3a", 9), 400);
  }

  window.addEventListener("resize", () => {
    G.cameraObj.aspect = window.innerWidth / window.innerHeight;
    G.cameraObj.updateProjectionMatrix();
    G.renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // first user gesture → start menu music
  const gesture = () => {
    G.audio.init();
    if (G.state === "menu" || G.state === "boot") G.audio.startMusic("menu");
    window.removeEventListener("pointerdown", gesture);
    window.removeEventListener("keydown", gesture);
  };
  window.addEventListener("pointerdown", gesture);
  window.addEventListener("keydown", gesture);

  // ability / command helpers used by UI, input and AI
  defineHelpers();

  // auto-start from URL params (rematch flow)
  const params = new URLSearchParams(location.search);
  const race = params.get("race");
  if (race && RACES[race]) {
    const diff = clamp(parseInt(params.get("diff") || "1"), 0, 2);
    G.state = "menu";
    G.ui.showScreen("game"); // brief flash avoided: start immediately
    startGame(race, diff);
  } else {
    G.state = "menu";
    G.ui.showScreen("menu");
  }

  // main loop
  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    let dt = (now - last) / 1000;
    last = now;
    dt = clamp(dt, 0, 0.05);

    if (G.world) {
      G.input.updateCamera(dt);
      G.sky.position.set(G.camera.tx, 0, G.camera.tz);
      if (G.state === "playing" && !G.paused) {
        update(dt);
      }
      G.ui.update(dt);
    }
    G.renderer.render(G.scene, G.cameraObj);
  };
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Helpers shared with UI / AI
// ---------------------------------------------------------------------------
function defineHelpers() {
  G.unitNear = (x, z, r) => G.grid ? G.grid.nearest(x, z, r, (e) => e.kind === "unit" && !e.dead && e.state !== "dying") : null;
  G.corpseNear = (x, z, r) => G.grid ? G.grid.nearest(x, z, r, (e) => e.kind === "corpse" && !e.dead) : null;

  G.stopSelected = () => {
    for (const u of G.selected) {
      if (u.kind === "unit") { u.giveOrder({ t: "idle" }); u.target = null; }
    }
  };
  G.holdSelected = () => {
    for (const u of G.selected) {
      if (u.kind === "unit") u.giveOrder({ t: "hold" });
    }
  };

  G.spawnCorpse = (unit) => {
    const c = new Corpse(G, unit);
    G.corpses.push(c);
    // cap: keep the field readable
    if (G.corpses.length > 140) {
      const old = G.corpses.find((x) => !x.dead);
      if (old) old.remove();
    }
  };

  // debug/Playwright helper: place any unit anywhere, bypassing queues & supply
  G.debugSpawn = (defId, x, z, owner = G.me) => {
    const u = new Unit(G, defId, owner, x, z, {});
    G.units.push(u);
    return u;
  };

  G.castAbility = (id, caster, target) => {
    const ab = ABILITIES[id];
    if (!ab || !caster || caster.dead || caster.state === "dying") return false;
    caster.abilityCd = caster.abilityCd || {};
    if ((caster.abilityCd[id] || 0) > G.time) return false;
    if (caster.mana < (ab.mana || 0)) return false;
    if (ab.target !== "self" && target) {
      const r = ab.range || 999;
      if (dist(caster.x, caster.z, target.x, target.z) > r) return false;
    }

    switch (id) {
      case "bloodrage": {
        caster.addBuff({ id, dmgMul: ab.fx.dmgMul, speedMul: ab.fx.speedMul, dur: ab.dur });
        G.audio.playAt("bloodrage", caster.x, caster.z);
        break;
      }
      case "deathcoil": {
        if (!target || target.dead || target.kind !== "unit") return false;
        const ally = target.owner && caster.owner && target.owner.id === caster.owner.id && target.owner.race === "pale";
        if (ally) {
          target.heal(90);
        } else {
          applyDamage(G, caster, target, 95, null);
          if (!target.dead) target.addBuff({ id: "coil_slow", speedMul: 0.75, dur: 3 });
        }
        G.audio.playAt("deathcoil", caster.x, caster.z);
        break;
      }
      case "raisd": {
        if (!target || target.kind !== "corpse" || target.dead) return false;
        const cx = target.x, cz = target.z;
        target.remove();
        const [sx, sz] = G.world.findOpenNear(cx, cz, 1.6);
        const bonus = Math.round(UNITS.husk.hp * 0.2);
        const husk = new Unit(G, "husk", caster.owner, sx, sz, { raised: true, maxHpBonus: bonus });
        G.units.push(husk);
        caster.owner.recalcSupply();
        G.audio.playAt("raise", cx, cz);
        break;
      }
      case "curse": {
        if (!target || target.dead || target.kind !== "unit") return false;
        if (target.owner && caster.owner && target.owner.id === caster.owner.id) return false;
        target.addBuff({ id, dmgMul: ab.fx.dmgMul, speedMul: ab.fx.speedMul, dur: ab.dur });
        G.audio.playAt("curse", caster.x, caster.z);
        break;
      }
      default: return false;
    }
    caster.mana -= (ab.mana || 0);
    caster.abilityCd[id] = G.time + (ab.cd || 0);
    return true;
  };
}

// ---------------------------------------------------------------------------
// Game start
// ---------------------------------------------------------------------------
function startGame(playerRace, diffIdx) {
  const enemyRace = playerRace === "ash" ? "pale" : "ash";
  G.time = 0;
  G.paused = false;
  G.stats = { myKills: 0 };
  G.selected.length = 0;
  G.groups = {};
  G.units.length = 0;
  G.buildings.length = 0;
  G.mines.length = 0;
  G.trees.length = 0;
  G.corpses.length = 0;
  G.projectiles.length = 0;

  const seed = (Math.random() * 1e9) | 0;
  G.world = new World(G.scene, seed);

  const diff = DIFFS[diffIdx];
  G.players = [
    new Player(G, 0, playerRace, true, 1),
    new Player(G, 1, enemyRace, false, diff.incomeMul),
  ];
  G.me = G.players[0];
  G.enemy = G.players[1];
  G.enemy.ai = new AIController(G, G.enemy, diffIdx);

  // gold mines
  for (const [x, z, gold] of G.world.mineSpots) {
    G.mines.push(new Mine(G, x, z, gold));
  }

  // harvestable trees — the lumber economy. Each entry references its decor
  // instance so chopping can shrink (and finally hide) the mesh.
  G.trees = G.world.treeSpots.map(([x, z], i) => ({
    x, z, idx: i, amount: TREE_LUMBER, maxAmount: TREE_LUMBER, dead: false,
  }));

  // creep camps
  for (const [cx, cz] of G.world.creepSpawns) {
    for (let i = 0; i < 3; i++) {
      const [px, pz] = G.world.findOpenNear(cx + (i - 1) * 3, cz + (i % 2) * 3, 3);
      const u = new Unit(G, "valemaw", null, px, pz, {});
      u.homeX = px; u.homeZ = pz;
      G.units.push(u);
    }
  }

  // starting bases
  for (let p = 0; p < 2; p++) {
    const player = G.players[p];
    const [bx, bz] = G.world.bases[p];
    const mainId = player.race === "ash" ? "hall" : "barrow";
    const hall = new Building(G, mainId, player, bx, bz, { instant: true });
    G.buildings.push(hall);
    const workerId = player.race === "ash" ? "grub" : "dredger";
    for (let i = 0; i < 6; i++) {
      const [wx, wz] = G.world.findOpenNear(bx + 5 - i * 1.5, bz - 6 + (i % 2) * 2, 4);
      const w = new Unit(G, workerId, player, wx, wz, {});
      G.units.push(w);
    }
    player.recalcSupply();
    // start each worker at the nearest mine
    for (const u of G.units) {
      if (u.owner === player && u.def.tags.includes("worker")) {
        let best = null, bd = 1e9;
        for (const m of G.mines) {
          const d = dist(u.x, u.z, m.x, m.z);
          if (d < bd) { bd = d; best = m; }
        }
        if (best) { u.mine = best; u.giveOrder({ t: "harvest", phase: "toMine" }); }
      }
    }
  }

  // fog
  if (G.fogMe) { G.scene.remove(G.fogMe.mesh); G.scene.remove(G.fogFoe.mesh); }
  G.fogMe = new FogLayer(G, G.me);
  G.fogFoe = new FogLayer(G, G.enemy);
  // the AI's fog is data-only — its overlay must never render over the player's view
  G.fogFoe.mesh.visible = false;
  // both sides know their own starting ground
  for (const p of G.players) {
    const [bx, bz] = G.world.bases[p.id];
    (p.id === 0 ? G.fogMe : G.fogFoe).preExplore(bx, bz, 34);
  }
  G.fogMe.recompute();
  G.fogFoe.recompute();
  G.fogMe.render();
  G.world.updateDecorFog(G.fogMe); // hide unexplored decor from frame one

  // minimap
  G.minimap = new Minimap(G, document.getElementById("minimap"));

  // camera: behind our base, looking at the map center
  const [bx, bz] = G.world.bases[0];
  const dx = WORLD.size / 2 - bx, dz = WORLD.size / 2 - bz;
  const dl = Math.hypot(dx, dz);
  G.camera.tx = bx + dx / dl * 8;
  G.camera.tz = bz + dz / dl * 8;
  G.camera.yaw = Math.atan2(-dx / dl, -dz / dl);
  G.camera.dist = 55;
  G.camera.pitch = 0.95;

  G.state = "playing";
  G.ui.showScreen("game");
  G.ui.onSelectionChanged();
  G.ui.alert("Defend your " + (playerRace === "ash" ? "Great Hall" : "Barrow Mound") + ". Gold is life.", "#e8d8a8", 7);
  G.audio.init();
  G.audio.startMusic("battle");
}

G.requestStart = (race, diff) => startGame(race, diff);
G.rematch = () => {
  const q = new URLSearchParams({ race: G.me.race, diff: String(DIFFS.findIndex((d) => d.incomeMul === G.enemy.incomeMul)) });
  location.href = "index.html?" + q.toString();
};
G.toMainMenu = () => { location.href = "index.html"; };

G.togglePause = (on) => {
  if (G.state !== "playing") return;
  G.paused = on === undefined ? !G.paused : on;
  G.ui.showScreen(G.paused ? "pause" : "game");
};

// ---------------------------------------------------------------------------
// Main update
// ---------------------------------------------------------------------------
let fogT = 0, visT = 0, winT = 0;

function update(dt) {
  G.time += dt;

  // spatial hash
  G.grid = new SpatialHash(4);
  for (const u of G.units) if (!u.dead) G.grid.insert(u);
  for (const b of G.buildings) if (!b.dead) G.grid.insert(b);
  for (const m of G.mines) if (!m.dead) G.grid.insert(m);
  for (const c of G.corpses) if (!c.dead) G.grid.insert(c);

  // AI
  if (G.enemy.ai) G.enemy.ai.update(dt);

  // units
  for (const u of G.units) u.update(dt);
  _separation(dt);

  // buildings
  for (const b of G.buildings) b.update(dt);

  // projectiles & corpses
  updateProjectiles(G, dt);
  for (const c of [...G.corpses]) c.update(dt);

  // hero respawn
  for (const p of G.players) {
    if (p.heroDead) {
      p.heroRespawnT -= dt;
      if (p.heroRespawnT <= 0) {
        const main = G.buildings.find((b) => b.owner === p && !b.dead && b.complete && b.def.main);
        if (main) {
          const heroId = p.race === "ash" ? "vorlag" : "morvun";
          const ang = Math.atan2(WORLD.size / 2 - main.z, WORLD.size / 2 - main.x);
          const [hx, hz] = G.world.findOpenNear(main.x + Math.cos(ang) * (main.def.r + 2), main.z + Math.sin(ang) * (main.def.r + 2), 2);
          const hero = new Unit(G, heroId, p, hx, hz, {});
          G.units.push(hero);
          p.heroDead = false;
          if (p.human) G.ui.alert("Your hero has returned.", "#cfd4d8", 4);
        }
      }
    }
  }

  // fog & visibility
  fogT -= dt; visT -= dt; winT -= dt;
  if (fogT <= 0) {
    fogT = 0.25;
    G.fogMe.recompute();
    G.fogFoe.recompute();
    G.fogMe.render();
    _updateVisibility();
  }

  // victory check
  if (winT <= 0) {
    winT = 1.5;
    const enemyAlive = G.buildings.some((b) => b.owner === G.enemy && !b.dead) || G.units.some((u) => u.owner === G.enemy && !u.dead && u.state !== "dying");
    const meAlive = G.buildings.some((b) => b.owner === G.me && !b.dead) || G.units.some((u) => u.owner === G.me && !u.dead && u.state !== "dying");
    if (G.time > 20) {
      if (!enemyAlive) { G.state = "over"; G.ui.showGameOver(true); }
      else if (!meAlive) { G.state = "over"; G.ui.showGameOver(false); }
    }
  }
}

// soft body separation so units don't stack
function _separation(dt) {
  const units = G.units;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.dead || u.state === "dying" || u.spawnT > 0) continue;
    if (u.order.t === "attack" && u.path) { /* still separated */ }
    let ox = 0, oz = 0;
    G.grid.query(u.x, u.z, 2.4, (e) => {
      if (e === u || e.kind !== "unit" || e.dead || e.state === "dying") return;
      const dx = u.x - e.x, dz = u.z - e.z;
      const d2 = dx * dx + dz * dz;
      const minD = u.radius + e.radius + 0.25;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (minD - d) * 0.4;
        ox += (dx / d) * push;
        oz += (dz / d) * push;
      }
    });
    if (ox || oz) {
      const nx = clamp(u.x + ox, 4, G.world.size - 4);
      const nz = clamp(u.z + oz, 4, G.world.size - 4);
      const [ci, cj] = G.world.cellOf(nx, nz);
      if (!G.world.isBlocked(ci, cj)) {
        u.x = nx; u.z = nz;
      } else {
        // try axes separately
        const [ci2, cj2] = G.world.cellOf(u.x + ox, u.z);
        if (!G.world.isBlocked(ci2, cj2)) u.x += ox;
        const [ci3, cj3] = G.world.cellOf(u.x, u.z + oz);
        if (!G.world.isBlocked(ci3, cj3)) u.z += oz;
      }
    }
  }
}

// hide enemies in the fog; remember enemy buildings once scouted
function _updateVisibility() {
  const fog = G.fogMe;
  G.world.updateDecorFog(fog); // trees & rocks stay hidden until explored
  for (const u of G.units) {
    if (u.dead) continue;
    if (u.owner === G.me) { u.mesh.visible = true; continue; }
    let vis;
    if (u.owner === null) vis = fog.isVisible(u.x, u.z);          // creeps: only when seen
    else vis = fog.isVisible(u.x, u.z);                            // enemy units: only when seen
    u.mesh.visible = vis;
    if (u.hpBar && !vis) u.hpBar.visible = false;
  }
  for (const b of G.buildings) {
    if (b.dead) continue;
    if (b.owner === G.me) continue;
    const vis = fog.isExplored(b.x, b.z);
    if (b.mesh) b.mesh.visible = vis;
    if (b.scaffold) b.scaffold.visible = vis;
    if (b.shadow) b.shadow.visible = vis;
    if (b.hpBar && !vis) b.hpBar.visible = false;
  }
  for (const c of G.corpses) {
    if (c.dead) continue;
    const vis = fog.isExplored(c.x, c.z);
    c.mesh.visible = vis;
    if (c.marker) c.marker.visible = vis;
  }
}
boot();
