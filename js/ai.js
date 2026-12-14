// ---------------------------------------------------------------------------
// Qwencraft — enemy AI.
//
// Behaviour reflects each race's nature:
//  ASHCLAN  — attacks early and often in small, fast waves; keeps pressure on;
//             bloodrage-happy hero.
//  GREY PALE — turtles, macros hard, raises the dead, then advances with big,
//             slow, patient waves. Defends its own aggressively.
//
// The AI plays "honestly": it only attacks at places it has scouted (its own
// fog-of-war), with difficulty-scaled income as its only edge.
// ---------------------------------------------------------------------------
import { UNITS, BUILDINGS, DIFFS } from "./config.js";
import { dist } from "./util.js";

export class AIController {
  constructor(G, player, diffIdx) {
    this.G = G;
    this.p = player;
    this.diff = DIFFS[diffIdx];
    this.thinkT = 2;
    this.waveSize = this.diff.waveBase;
    this.nextWaveT = player.race === "ash" ? 75 : 115;
    this.placedBuildings = {};   // defId -> count
    this.heroTried = false;
    this.secondTowerT = 420;
  }

  update(dt) {
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.think();
      this.thinkT = this.diff.think * (0.8 + Math.random() * 0.4);
    }
  }

  // ---- helpers ---------------------------------------------------------------
  myUnits(filter) {
    return this.G.units.filter((u) => u.owner === this.p && !u.dead && u.state !== "dying" && (!filter || filter(u)));
  }
  myBuildings(defId) {
    return this.G.buildings.filter((b) => b.owner === this.p && !b.dead && b.defId === defId && b.complete);
  }
  anyBuilding(defId) {
    return this.G.buildings.some((b) => b.owner === this.p && !b.dead && b.defId === defId);
  }
  hall() { return this.myBuildings("hall")[0] || this.myBuildings("barrow")[0] || null; }
  workers() { return this.myUnits((u) => u.def.tags.includes("worker")); }

  mainBuildingId() { return this.p.race === "ash" ? "hall" : "barrow"; }
  supplyBuildingId() { return this.p.race === "ash" ? "lodge" : "obelisk"; }
  prodBuildingIds() { return this.p.race === "ash" ? ["pit", "cage", "foundry"] : ["crypt", "ossuary"]; }
  towerBuildingId() { return this.p.race === "ash" ? "tower" : "spire"; }

  // find a placement anchor for a building def
  findAnchor(def) {
    const anchors = this.G.world.baseAnchors[this.p.id];
    for (const [x, z] of anchors) {
      if (this._fits(x, z, def.r)) return [x, z];
    }
    // fallback: spiral search around base
    const [bx, bz] = this.G.world.bases[this.p.id];
    for (let r = 8; r < 26; r += 2) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const x = bx + Math.cos(ang) * r, z = bz + Math.sin(ang) * r;
        if (this._fits(x, z, def.r)) return [x, z];
      }
    }
    return null;
  }

  _fits(x, z, r) {
    const W = this.G.world;
    const fog = this.G.fogFoe;
    if (x < 8 || z < 8 || x > W.size - 8 || z > W.size - 8) return false;
    if (!fog.isExplored(x, z)) return false;
    const [ci0, cj0] = W.cellOf(x - r - 0.4, z - r - 0.4);
    const [ci1, cj1] = W.cellOf(x + r + 0.4, z + r + 0.4);
    for (let j = cj0; j <= cj1; j++)
      for (let i = ci0; i <= ci1; i++)
        if (W.isBlocked(i, j)) return false;
    // don't build on top of mines
    for (const m of this.G.mines) if (dist(x, z, m.x, m.z) < r + 4.5) return false;
    return true;
  }

  placeBuilding(defId) {
    const def = BUILDINGS[defId];
    if (this.p.gold < def.cost || this.p.lumber < (def.lumber || 0)) return false;
    const spot = this.findAnchor(def);
    if (!spot) return false;
    const b = new this.G.BuildingClass(this.G, defId, this.p, spot[0], spot[1]);
    this.G.buildings.push(b);
    this.p.gold -= def.cost;
    this.p.lumber -= def.lumber || 0;
    this.placedBuildings[defId] = (this.placedBuildings[defId] || 0) + 1;
    // send an idle worker
    const w = this.workers().sort((a, c) => dist(a.x, a.z, spot[0], spot[1]) - dist(c.x, c.z, spot[0], spot[1]))[0];
    if (w) w.giveOrder({ t: "build", building: b });
    return true;
  }

  nearestTree(from) {
    let best = null, bd = 1e9;
    for (const t of this.G.trees) {
      if (t.dead || t.amount <= 0) continue;
      const d = dist(from.x, from.z, t.x, t.z);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  // Keep a slice of the workforce on lumber: idle workers (freshly trained,
  // or freed after a build) get sent to the nearest tree first.
  _lumberEconomy() {
    const ws = this.workers();
    if (!ws.length) return;
    const isChopper = (u) => u.order.t === "chop" || (u.order.t === "returngold" && u.carryKind === "lumber");
    let choppers = 0;
    for (const u of ws) if (isChopper(u)) choppers++;
    const target = Math.min(5, Math.ceil(ws.length * 0.34));
    if (choppers >= target) return;
    const candidates = ws
      .filter((u) => !isChopper(u) && u.order.t !== "build" && !u.isHero)
      .sort((a, c) => (a.carry || 0) - (c.carry || 0));
    for (const u of candidates) {
      if (choppers >= target) break;
      const tree = this.nearestTree(u);
      if (!tree) continue;
      u.tree = tree;
      u.giveOrder({ t: "chop", phase: "toTree" });
      choppers++;
    }
  }

  enemyBase() {
    const foe = this.G.players[1 - this.p.id];
    const bs = this.G.buildings.filter((b) => b.owner === foe && !b.dead);
    if (bs.length) {
      // nearest explored enemy building to our base
      const [bx, bz] = this.G.world.bases[this.p.id];
      bs.sort((a, c) => dist(a.x, a.z, bx, bz) - dist(c.x, c.z, bx, bz));
      const fog = this.G.fogFoe;
      for (const b of bs) if (fog.isExplored(b.x, b.z)) return [b.x, b.z];
    }
    return this.G.world.bases[1 - this.p.id];
  }

  // ---- main think --------------------------------------------------------------
  think() {
    const G = this.G, p = this.p;
    const hall = this.hall();
    if (!hall && !this.G.buildings.some((b) => b.owner === p && !b.dead)) return; // eliminated

    // ---------- economy ----------
    this._lumberEconomy();
    const wk = this.workers().length;
    const wkBuilding = hall && hall.queue.length === 0 ? UNITS[p.race === "ash" ? "grub" : "dredger"] : null;
    const targetWorkers = [12, 16, 20][DIFFS.indexOf(this.diff)];
    if (wkBuilding && wk < targetWorkers && p.gold >= wkBuilding.cost + 20) {
      hall.train(p.race === "ash" ? "grub" : "dredger");
    }

    // ---------- supply ----------
    const supId = this.supplyBuildingId();
    if (p.supplyCap - p.supplyUsed <= 2 && !this.anyBuilding(supId)) {
      this.placeBuilding(supId);
    }

    // ---------- build order ----------
    const reserve = this.heroTried ? 60 : 500; // keep gold for the hero early
    const prodIds = this.prodBuildingIds();
    for (const pid of prodIds) {
      if (!this.anyBuilding(pid) && p.gold > BUILDINGS[pid].cost + reserve) {
        // order matters: build in listed sequence
        const earlierMissing = prodIds.slice(0, prodIds.indexOf(pid)).some((q) => !this.anyBuilding(q) && !this.G.buildings.some((b) => b.owner === p && b.defId === q && !b.dead && !b.complete));
        if (!earlierMissing) { this.placeBuilding(pid); break; }
      }
    }
    // tower: after production is up, and a second one later
    const towId = this.towerBuildingId();
    const nTowers = this.placedBuildings[towId] || 0;
    if (prodIds.every((pid) => this.anyBuilding(pid))) {
      if (nTowers === 0 && p.gold > BUILDINGS[towId].cost + 120) this.placeBuilding(towId);
      else if (nTowers === 1 && G.time > this.secondTowerT && p.gold > BUILDINGS[towId].cost + 100) this.placeBuilding(towId);
    }

    // ---------- hero ----------
    const heroId = p.race === "ash" ? "vorlag" : "morvun";
    if (hall && !this.heroTried && !this.myUnits((u) => u.isHero && !u.heroDead).length &&
        G.time > this.diff.heroDelay && p.gold > UNITS[heroId].cost + 120 && hall.queue.length === 0) {
      if (hall.train(heroId)) this.heroTried = true;
    }

    // ---------- army production ----------
    const comp = this._composition();
    for (const b of G.buildings) {
      if (b.dead || b.owner !== p || !b.complete || !b.def.trains || !b.def.trains.length) continue;
      if (b.queue.length >= 2) continue;
      if (b.def.trains.includes(heroId)) continue;
      // pick cheapest trainable from composition preference
      for (const uid of b.def.trains) {
        const u = UNITS[uid];
        if (!comp.includes(uid)) continue;
        if (p.gold >= u.cost + 40 && p.lumber >= (u.lumber || 0)) { b.train(uid); break; }
      }
    }

    // ---------- rally ----------
    const sp = this.G.world.spawnPoints[p.id];
    for (const b of G.buildings) {
      if (b.dead || b.owner !== p || !b.complete) continue;
      if (!b.rally) b.rally = { x: sp[0], z: sp[1] };
    }

    // ---------- defense ----------
    this._defense();

    // ---------- attack waves ----------
    this._waves();

    // ---------- hero micro ----------
    this._heroMicro();
  }

  _composition() {
    if (this.p.race === "ash") {
      const c = ["cutthroat"];
      if (this.anyBuilding("cage")) c.push("warg");
      if (this.anyBuilding("foundry")) c.push("brute");
      return c;
    }
    const c = ["husk"];
    if (this.anyBuilding("crypt")) c.push("gravebow");
    if (this.anyBuilding("ossuary")) { c.push("revenant"); c.push("wailcaller"); c.push("colossus"); }
    return c;
  }

  _combatArmy() {
    return this.myUnits((u) => !u.def.tags.includes("worker"));
  }

  _defense() {
    const G = this.G;
    const army = this._combatArmy();
    if (!army.length) return;
    // threats near our buildings
    const threats = G.units.filter((u) => !u.dead && u.owner && u.owner.id !== this.p.id && u.kind === "unit");
    for (const b of G.buildings) {
      if (b.dead || b.owner !== this.p) continue;
      const near = threats.filter((t) => dist(t.x, t.z, b.x, b.z) < 16);
      if (!near.length) continue;
      near.sort((a, c) => dist(a.x, a.z, b.x, b.z) - dist(c.x, c.z, b.x, b.z));
      // pull up to 5 nearest army units
      const sorted = army.slice().sort((a, c) => dist(a.x, a.z, b.x, b.z) - dist(c.x, c.z, b.x, b.z));
      let sent = 0;
      for (const u of sorted) {
        if (sent >= 5) break;
        if (u.order.t === "amove" && u.order.wave) continue; // keep waves intact
        u.target = near[0];
        u.giveOrder({ t: "attack" });
        sent++;
      }
    }
  }

  _waves() {
    const G = this.G;
    const army = this._combatArmy().filter((u) => !u.heroDead);
    if (!army.length) return;
    const ready = G.time >= this.nextWaveT && army.length >= this.waveSize;
    if (!ready) return;
    const target = this.enemyBase();
    const ash = this.p.race === "ash";
    // Ashclan keeps a couple of defenders if pressed; Pale commits everything.
    const keep = ash && this.p.supplyUsed > 10 ? 2 : 0;
    let committed = 0;
    const sorted = army.slice().sort((a, c) => (a.isHero ? -1 : 0) - (c.isHero ? -1 : 0));
    for (const u of sorted) {
      if (keep > 0 && committed >= army.length - keep) break;
      if (u.isHero) { /* hero joins */ }
      u.giveOrder({ t: "amove", x: target[0], z: target[1], wave: true });
      committed++;
    }
    this.waveSize += this.diff.waveStep;
    this.nextWaveT = G.time + (ash ? 45 : 70);
  }

  _heroMicro() {
    const G = this.G;
    const hero = this.myUnits((u) => u.isHero && !u.heroDead)[0];
    if (!hero) return;
    const enemies = G.units.filter((u) => !u.dead && u.owner && u.owner.id !== this.p.id && dist(u.x, u.z, hero.x, hero.z) < 20);

    if (this.p.race === "ash") {
      // Blood Rage when engaged
      if (hero.mana >= 25 && enemies.some((e) => dist(e.x, e.z, hero.x, hero.z) < 7)) {
        G.castAbility("bloodrage", hero, hero);
      }
    } else {
      // Death Coil: finish a hurt enemy, or heal a hurt Pale ally
      if (hero.mana >= 30) {
        let killTarget = null, killScore = 1e9;
        for (const e of enemies) {
          const d = dist(e.x, e.z, hero.x, hero.z);
          if (d < 22 && e.hp < 100 && d < killScore) { killScore = d; killTarget = e; }
        }
        if (killTarget) { G.castAbility("deathcoil", hero, killTarget); return; }
        let healTarget = null;
        for (const a of this.myUnits((u) => u.hp < u.maxHp * 0.5 && dist(u.x, u.z, hero.x, hero.z) < 18)) healTarget = a;
        if (healTarget) { G.castAbility("deathcoil", hero, healTarget); return; }
      }
      // Raise Dead
      if (G.time - (hero._lastRaise || 0) > 13) {
        for (const c of G.corpses) {
          if (c.dead) continue;
          if (dist(c.x, c.z, hero.x, hero.z) < 13) {
            if (G.castAbility("raisd", hero, c)) hero._lastRaise = G.time;
            break;
          }
        }
      }
    }

    // retreat badly hurt hero
    if (hero.hp < hero.maxHp * 0.25 && !hero._fleeing) {
      hero._fleeing = true;
      const sp = this.G.world.spawnPoints[this.p.id];
      hero.giveOrder({ t: "move", x: sp[0], z: sp[1] });
    } else if (hero._fleeing && hero.hp > hero.maxHp * 0.75) {
      hero._fleeing = false;
    }
  }
}