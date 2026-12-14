// ---------------------------------------------------------------------------
// Qwencraft — UI: HUD, selection panel, command card, build placement ghosts,
// ability targeting, tooltips, alerts, menus and game-over screens.
// ---------------------------------------------------------------------------
import * as THREE from "three";
import { UNITS, BUILDINGS, ABILITIES, RACES, DIFFS, CARD_HOTKEYS, PLAYER_COLORS } from "./config.js";
import { drawIcon, iconURL } from "./icons.js";
import { buildBuildingModel } from "./entities.js";
import { clamp, dist } from "./util.js";

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(G) {
    this.G = G;
    this.buildMode = null;     // {defId, ghost, valid, x, z}
    this.abilityMode = null;   // {id, casters:[units]}
    this.amoveMode = false;
    this.cardButtons = [];
    this.alerts = [];
    this.rallyFlag = null;
    this._uiT = 0;
    this._supplyFlashT = 0;
    this.selectedRace = "ash";
    this.selectedDiff = 1;

    this.el = {
      hud: $("hud"), gold: $("gold-amt"), wood: $("wood-amt"), supply: $("supply-amt"),
      resSupply: $("res-supply"), alertBox: $("alert-box"),
      selPanel: $("sel-panel"), selName: $("sel-name"), selSub: $("sel-sub"),
      selHp: $("sel-hp-fill"), selHpText: $("sel-hp-text"),
      selMana: $("sel-mana-fill"), selManaRow: $("sel-mana-row"),
      selQueue: $("sel-queue"), selHint: $("sel-hint"),
      portrait: $("sel-portrait"),
      card: $("cmdd-card"), tooltip: $("tooltip"), selbox: $("selbox"),
      screenMenu: $("screen-menu"), screenRace: $("screen-race"),
      screenOver: $("screen-over"), screenPause: $("screen-pause"),
      overTitle: $("over-title"), overText: $("over-text"),
      minimap: $("minimap"),
    };

    this._bindStatic();
    this._makeRallyFlag();
  }

  // --------------------------------------------------------------------------
  _bindStatic() {
    const G = this.G;
    $("btn-new").onclick = () => { G.audio.play("click"); this.showScreen("race"); };
    $("btn-help").onclick = () => {
      const p = $("help-panel");
      p.classList.toggle("hidden");
      G.audio.play("click");
    };
    $("btn-race-back").onclick = () => { G.audio.play("click"); this.showScreen("menu"); };
    $("btn-attack").onclick = () => {
      G.audio.play("click");
      G.requestStart(this.selectedRace, this.selectedDiff);
    };
    for (const card of document.querySelectorAll(".race-card")) {
      card.onclick = () => {
        document.querySelectorAll(".race-card").forEach((c) => c.classList.remove("picked"));
        card.classList.add("picked");
        this.selectedRace = card.dataset.race;
        G.audio.play("select");
      };
    }
    for (const b of document.querySelectorAll(".diff-btn")) {
      b.onclick = () => {
        document.querySelectorAll(".diff-btn").forEach((x) => x.classList.remove("picked"));
        b.classList.add("picked");
        this.selectedDiff = parseInt(b.dataset.diff);
        G.audio.play("select");
      };
    }
    $("btn-rematch").onclick = () => { G.audio.play("click"); G.rematch(); };
    $("btn-menu2").onclick = () => { G.audio.play("click"); G.toMainMenu(); };
    $("btn-resume").onclick = () => { G.audio.play("click"); G.togglePause(false); };
    $("btn-restart").onclick = () => { G.audio.play("click"); G.rematch(); };
    $("btn-mainmenu").onclick = () => { G.audio.play("click"); G.toMainMenu(); };
    $("btn-music").onclick = () => {
      const on = G.audio.toggleMusic();
      $("btn-music").classList.toggle("off", !on);
      G.audio.play("click");
    };
    $("btn-pause").onclick = () => { G.audio.play("click"); G.togglePause(); };

    // minimap click → jump camera
    this.el.minimap.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      const [x, z] = G.minimap.toWorld(e.clientX, e.clientY);
      G.camera.tx = x; G.camera.tz = z;
      G.audio.play("click");
      e.preventDefault();
    });

    // global mousemove for tooltip positioning
    window.addEventListener("mousemove", (e) => {
      this._mx = e.clientX; this._my = e.clientY;
      if (!this.el.tooltip.classList.contains("hidden")) this._positionTooltip();
    });
  }

  showScreen(name) {
    for (const s of ["menu", "race", "over", "pause"]) {
      this.el["screen" + s[0].toUpperCase() + s.slice(1)].classList.add("hidden");
    }
    if (name === "game") {
      this.el.hud.classList.remove("hidden");
      return;
    }
    this.el.hud.classList.add("hidden");
    const map = { menu: "screenMenu", race: "screenRace", over: "screenOver", pause: "screenPause" };
    this.el[map[name]]?.classList.remove("hidden");
  }

  // --------------------------------------------------------------------------
  // Selection & command card
  // --------------------------------------------------------------------------
  onSelectionChanged() {
    const G = this.G;
    this.exitBuildMode(true);
    this.exitAbilityMode();
    this._updateRallyFlag();
    const sel = G.selected;
    const card = this.el.card;
    card.innerHTML = "";
    this.cardButtons = [];

    if (!sel.length) {
      this.el.selPanel.classList.add("dim");
      this.el.selName.textContent = "—";
      this.el.selSub.textContent = "";
      this.el.selHint.textContent = "Left-drag to select. Right-click to command.";
      this._setPortrait(null);
      this._setBars(null);
      this.el.selQueue.innerHTML = "";
      return;
    }
    this.el.selPanel.classList.remove("dim");

    // buildings: only the first
    const first = sel[0];
    if (first.kind === "building") {
      this._buildingCard(first);
      return;
    }

    // units
    const units = sel.filter((u) => u.kind === "unit");
    if (!units.length) { this.onSelectionChanged(); return; }
    const u0 = units[0];
    const sameType = units.every((u) => u.defId === u0.defId);
    this.el.selName.textContent = u0.isHero
      ? u0.def.name + "  ·  Level " + u0.level
      : (sameType ? u0.def.name : "Squad");
    this.el.selSub.textContent = sameType
      ? (units.length > 1 ? units.length + " × " : "") + (u0.def.kindLabel || "")
      : units.length + " units selected";
    this.el.selHint.textContent = "";
    this._setPortrait(u0);
    this._setBars(u0);

    // queue row (units don't have one)
    this.el.selQueue.innerHTML = "";

    // buttons: stop / hold / construct (workers) / abilities
    this._addCardButton({ icon: "stop", hotkey: "s", title: "Stop", tip: "Cancel the current order.", onClick: () => G.stopSelected() });
    this._addCardButton({ icon: "hold", hotkey: "h", title: "Hold Position", tip: "Attack enemies in range but never leave this spot.", onClick: () => G.holdSelected() });

    // only workers construct — the menu lists this race's structures
    const workers = units.filter((u) => u.def.tags.includes("worker"));
    if (workers.length) {
      this._addCardButton({
        icon: "build", hotkey: "b", title: "Construct",
        tip: "Open the construction menu. The selected workers will build what you place.",
        onClick: () => this._buildMenuCard(),
      });
    }

    const abilityIds = [];
    for (const u of units) {
      for (const a of u.def.abilities || []) if (!abilityIds.includes(a)) abilityIds.push(a);
    }
    for (const aid of abilityIds) this._abilityButton(aid, units);
  }

  _abilityButton(aid, units) {
    const ab = ABILITIES[aid];
    this._addCardButton({
      icon: ab.icon, hotkey: null, title: ab.name,
      tip: ab.desc + (ab.mana ? "  [" + ab.mana + " mana]" : "") + (ab.cd ? "  Cooldown " + ab.cd + "s." : ""),
      onClick: () => this._startAbility(aid, units),
    });
  }

  _startAbility(aid, units) {
    const G = this.G;
    const ab = ABILITIES[aid];
    const casters = units.filter((u) => (u.def.abilities || []).includes(aid) && !u.dead);
    if (!casters.length) return;
    if (ab.target === "self") {
      let ok = false;
      for (const c of casters) if (G.castAbility(aid, c, c)) ok = true;
      if (!ok) G.audio.play("deny");
      return;
    }
    this.abilityMode = { id: aid, casters };
    document.body.classList.add("targeting");
    this.alert(ab.target === "corpse" ? "Choose a corpse to raise (" + ab.name + ")." : "Choose a target (" + ab.name + ").", "#cfd4d8", 2.5);
    G.audio.play("select");
  }

  exitAbilityMode() {
    this.abilityMode = null;
    document.body.classList.remove("targeting");
  }

  // click while in ability mode — returns true if handled
  abilityClick() {
    const G = this.G, am = this.abilityMode;
    if (!am) return false;
    const ab = ABILITIES[am.id];
    // find target under cursor
    let target = null;
    if (ab.target === "corpse") {
      target = G.corpseNear(G.mouseWorld.x, G.mouseWorld.z, 2.2);
    } else {
      const u = G.unitNear(G.mouseWorld.x, G.mouseWorld.z, 2.0);
      if (u) {
        if (ab.target === "enemy" && (!u.owner || u.owner.id === G.me.id)) { G.audio.play("deny"); return true; }
        target = u;
      }
    }
    if (!target) { G.audio.play("deny"); return true; }
    // range check + cast from each caster in range with mana
    let any = false;
    for (const c of am.casters) {
      if (dist(c.x, c.z, target.x, target.z) <= (ab.range || 999)) {
        if (G.castAbility(am.id, c, target)) any = true;
      }
    }
    if (!any) G.audio.play("deny");
    this.exitAbilityMode();
    this.onSelectionChanged();
    return true;
  }

  _buildingCard(b) {
    const G = this.G;
    this.el.selName.textContent = b.def.name + (b.complete ? "" : "  (under construction)");
    this.el.selSub.textContent = b.complete ? "Structure · " + (b.owner ? "" : "") + (b.def.supply ? "+" + b.def.supply + " supply" : "") : "Progress " + Math.round(b.progress * 100) + "%";
    if (!b.complete) {
      const builders = G.units.some((u) => !u.dead && u.order && u.order.t === "build" && u.order.building === b);
      this.el.selHint.textContent = builders
        ? "Workers are building this. Right-click ground to set a rally point."
        : "Nobody is building this — select workers and right-click the scaffold.";
    } else {
      this.el.selHint.textContent = "";
    }
    this._setPortrait(null, b.def.icon);
    this._setBars(b);
    this._renderQueue(b);

    if (!b.complete) return;

    // hero summon button for mains
    if (b.def.main && b.def.hero) {
      const hid = b.def.hero;
      const hu = UNITS[hid];
      this._addCardButton({
        icon: hu.icon, hotkey: CARD_HOTKEYS[0], title: "Summon " + hu.name,
        tip: hu.name + " — " + hu.desc + "  [" + hu.cost + " gold · " + (hu.lumber || 0) + " lumber]",
        poor: G.me.gold < hu.cost || G.me.lumber < (hu.lumber || 0),
        onClick: () => b.train(hid),
      });
    }
    // train buttons
    let hk = b.def.main ? 1 : 0;
    for (const uid of b.def.trains || []) {
      const u = UNITS[uid];
      this._addCardButton({
        icon: u.icon, hotkey: CARD_HOTKEYS[hk++], title: u.name,
        tip: u.desc + "\n[" + u.cost + " gold" + (u.lumber ? " · " + u.lumber + " lumber" : "") + " · " + u.time + "s" + (u.supply ? " · " + u.supply + " supply" : "") + "]",
        poor: G.me.gold < u.cost || G.me.lumber < (u.lumber || 0),
        onClick: () => { if (b.train(uid)) this.onSelectionChanged(); },
      });
    }
    // note: buildings do NOT construct — workers do (see the worker card)
    this._addCardButton({ icon: "stop", hotkey: "s", title: "Cancel", tip: "Deselect.", onClick: () => { G.selected.length = 0; this.onSelectionChanged(); } });
  }

  // Construction menu — lives on WORKERS only (WC3 rule: workers build).
  _buildMenuCard() {
    const G = this.G;
    const card = this.el.card;
    card.innerHTML = "";
    this.cardButtons = [];
    this.el.selName.textContent = "Construct";
    this.el.selSub.textContent = "Choose a structure, then click the terrain. Your selected workers will raise it.";
    const list = (RACES[G.me.race] && RACES[G.me.race].builds) || [];
    let hk = 0;
    for (const bid of list) {
      const def = BUILDINGS[bid];
      if (!def) { console.error("[qwencraft] build list references unknown building:", bid); continue; }
      const poor = G.me.gold < def.cost || G.me.lumber < (def.lumber || 0);
      this._addCardButton({
        icon: def.icon, hotkey: CARD_HOTKEYS[hk++], title: def.name,
        tip: def.desc + "\n[" + def.cost + " gold · " + (def.lumber || 0) + " lumber · " + def.time + "s" + (def.supply ? " · +" + def.supply + " supply" : "") + "]" + (poor ? "\nNot enough resources!" : ""),
        poor,
        onClick: () => this.enterBuildMode(bid),
      });
    }
    this._addCardButton({
      icon: "back", hotkey: "escape", title: "Back", tip: "Back to the selection.",
      onClick: () => this.onSelectionChanged(),
    });
  }

  // "B" hotkey: open the construction menu for the selected workers
  hotkeyBuild() {
    const workers = this.G.selected.filter((u) => u.kind === "unit" && u.def.tags.includes("worker") && !u.dead);
    if (workers.length) {
      this.G.audio.play("click");
      this._buildMenuCard();
    }
  }

  enterBuildMode(defId) {
    const G = this.G;
    if (this.buildMode) this.exitBuildMode();
    const def = BUILDINGS[defId];
    if (!def) { console.error("[qwencraft] enterBuildMode: unknown building", defId); return; }
    if (G.me.gold < def.cost || G.me.lumber < (def.lumber || 0)) {
      G.audio.play("deny");
      const need = [];
      if (G.me.gold < def.cost) need.push(def.cost - Math.floor(G.me.gold) + " gold");
      if (G.me.lumber < (def.lumber || 0)) need.push(Math.ceil((def.lumber || 0) - G.me.lumber) + " lumber");
      this.alert("Not enough resources — " + def.name + " needs " + need.join(" and ") + " more.", "#d84a3a", 2.5);
      return;
    }
    const built = buildBuildingModel(defId);
    const ghost = built.group;
    ghost.traverse((o) => {
      if (o.isMesh) {
        o.material = new THREE.MeshBasicMaterial({ color: 0x44dd66, transparent: true, opacity: 0.4, depthWrite: false });
      }
    });
    ghost.visible = false;
    G.scene.add(ghost);
    this.buildMode = { defId, def, ghost, valid: false, x: 0, z: 0 };
    document.body.classList.add("building");
    this.el.selName.textContent = "Placing: " + def.name;
    this.el.selSub.textContent = "Left-click to place · Right-click / Esc to cancel.";
    this.G.audio.play("select");
  }

  exitBuildMode(silent) {
    if (!this.buildMode) return;
    this.G.scene.remove(this.buildMode.ghost);
    this.buildMode = null;
    document.body.classList.remove("building");
    if (!silent) this.onSelectionChanged();
  }

  updateGhost(x, z) {
    const bm = this.buildMode;
    if (!bm) return;
    bm.x = x; bm.z = z;
    bm.ghost.visible = true;
    bm.ghost.position.set(x, this.G.world.heightAt(x, z), z);
    bm.valid = this.canPlaceAt(x, z, bm.def);
    const col = bm.valid ? 0x44dd66 : 0xdd4444;
    bm.ghost.traverse((o) => { if (o.isMesh) o.material.color.set(col); });
  }

  canPlaceAt(x, z, def) {
    const G = this.G, W = G.world;
    if (x < 8 || z < 8 || x > W.size - 8 || z > W.size - 8) return false;
    if (!G.fogMe.isExplored(x, z)) return false;
    const r = def.r + 0.4;
    const [ci0, cj0] = W.cellOf(x - r, z - r);
    const [ci1, cj1] = W.cellOf(x + r, z + r);
    for (let j = cj0; j <= cj1; j++)
      for (let i = ci0; i <= ci1; i++)
        if (W.isBlocked(i, j)) return false;
    for (const m of G.mines) if (dist(x, z, m.x, m.z) < def.r + 4.5) return false;
    // no overlapping any existing building — including ones still under
    // construction, which don't block terrain cells yet
    for (const ob of G.buildings) {
      if (ob.dead) continue;
      if (dist(x, z, ob.x, ob.z) < def.r + ob.def.r + 0.6) return false;
    }
    return true;
  }

  confirmBuild() {
    const G = this.G, bm = this.buildMode;
    if (!bm) return false;
    if (!bm.valid) { G.audio.play("deny"); return true; }
    if (G.me.gold < bm.def.cost || G.me.lumber < (bm.def.lumber || 0)) {
      G.audio.play("deny");
      this.alert("Not enough resources for " + bm.def.name + ".", "#d84a3a", 2.5);
      return true;
    }
    // construction is a WORKER action (WC3 rule): workers must be selected
    const workers = G.selected.filter((u) => u.kind === "unit" && u.def.tags.includes("worker") && !u.dead);
    if (!workers.length) {
      G.audio.play("deny");
      this.alert("Building is a worker's job — select workers first, then place the structure.", "#e8d8a8", 4);
      return true; // placement refused, stay in build mode
    }
    const b = new G.BuildingClass(G, bm.defId, G.me, bm.x, bm.z);
    G.buildings.push(b);
    G.me.gold -= bm.def.cost;
    G.me.lumber -= bm.def.lumber || 0;
    for (const w of workers) w.giveOrder({ t: "build", building: b });
    G.audio.playAt("build_place", bm.x, bm.z);
    this.exitBuildMode();
    return true;
  }

  _renderQueue(b) {
    const q = this.el.selQueue;
    q.innerHTML = "";
    if (!b.queue || !b.queue.length) return;
    b.queue.forEach((item, i) => {
      const d = document.createElement("div");
      d.className = "queue-item" + (i === 0 ? " active" : "");
      const img = document.createElement("img");
      img.src = iconURL(UNITS[item.defId].icon, 40);
      d.appendChild(img);
      if (i === 0) {
        const bar = document.createElement("div");
        bar.className = "queue-bar";
        const fill = document.createElement("div");
        fill.className = "queue-fill";
        fill.style.width = Math.round(clamp(item.t / item.time, 0, 1) * 100) + "%";
        bar.appendChild(fill);
        d.appendChild(bar);
      }
      d.title = "Click to cancel (refund)";
      d.onclick = () => { b.cancelTrain(i); this.onSelectionChanged(); };
      q.appendChild(d);
    });
  }

  _setPortrait(u, iconFallback) {
    const el = this.el.portrait;
    el.innerHTML = "";
    if (u && u.def.portrait) {
      const img = document.createElement("img");
      img.src = u.def.portrait;
      img.onerror = () => {
        img.remove();
        const cv = document.createElement("canvas");
        cv.width = cv.height = 56;
        drawIcon(cv.getContext("2d"), u.def.icon, 56);
        el.appendChild(cv);
      };
      el.appendChild(img);
    } else {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 56;
      drawIcon(cv.getContext("2d"), iconFallback || (u ? u.def.icon : "hold"), 56);
      el.appendChild(cv);
    }
  }

  _setBars(e) {
    if (!e) {
      this.el.selHp.style.width = "0%";
      this.el.selHpText.textContent = "";
      this.el.selManaRow.style.visibility = "hidden";
      return;
    }
    const hpPct = e.complete !== undefined && !e.complete ? e.progress : e.hp / e.maxHp;
    this.el.selHp.style.width = Math.round(clamp(hpPct, 0, 1) * 100) + "%";
    this.el.selHp.style.background = hpPct > 0.55 ? "#41c451" : hpPct > 0.25 ? "#d8b23a" : "#d84a3a";
    this.el.selHpText.textContent = e.kind === "building" && !e.complete
      ? "Building…"
      : Math.ceil(e.hp) + " / " + e.maxHp;
    const hasMana = e.maxMana > 0;
    this.el.selManaRow.style.visibility = hasMana ? "visible" : "hidden";
    if (hasMana) this.el.selMana.style.width = Math.round(clamp(e.mana / e.maxMana, 0, 1) * 100) + "%";
  }

  _addCardButton({ icon, hotkey, title, tip, onClick, disabled, poor }) {
    const d = document.createElement("div");
    d.className = "cmd-btn" + (disabled ? " disabled" : "") + (poor ? " poor" : "");
    const img = document.createElement("img");
    img.src = iconURL(icon, 44);
    img.draggable = false;
    d.appendChild(img);
    if (hotkey) {
      const hk = document.createElement("span");
      hk.className = "cmd-hotkey";
      hk.textContent = hotkey.length > 1 ? hotkey[0].toUpperCase() : hotkey.toUpperCase();
      d.appendChild(hk);
    }
    if (!disabled) {
      d.onclick = () => { this.G.audio.play("click"); onClick(); };
      d.onmouseenter = () => this._showTooltip(title, tip);
      d.onmouseleave = () => this._hideTooltip();
    }
    this.el.card.appendChild(d);
    this.cardButtons.push({ hotkey, el: d, onClick: disabled ? null : onClick });
    return d;
  }

  _showTooltip(title, tip) {
    const t = this.el.tooltip;
    t.innerHTML = "";
    const h = document.createElement("div");
    h.className = "tt-title";
    h.textContent = title;
    t.appendChild(h);
    if (tip) {
      for (const line of tip.split("\n")) {
        const p = document.createElement("div");
        p.className = "tt-body";
        p.textContent = line;
        t.appendChild(p);
      }
    }
    t.classList.remove("hidden");
    this._positionTooltip();
  }
  _hideTooltip() { this.el.tooltip.classList.add("hidden"); }
  _positionTooltip() {
    const t = this.el.tooltip;
    const w = t.offsetWidth, h = t.offsetHeight;
    let x = this._mx + 18, y = this._my - h - 8;
    if (x + w > window.innerWidth - 8) x = this._mx - w - 12;
    if (y < 8) y = this._my + 20;
    t.style.left = x + "px";
    t.style.top = y + "px";
  }

  // --------------------------------------------------------------------------
  // Rally flag
  // --------------------------------------------------------------------------
  _makeRallyFlag() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 4), new THREE.MeshLambertMaterial({ color: 0x6a5236 }));
    pole.position.y = 1.1;
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshBasicMaterial({ color: 0x53ff53, side: THREE.DoubleSide }));
    flag.position.set(0.47, 1.9, 0);
    g.add(flag);
    g.visible = false;
    this.G.scene.add(g);
    this.rallyFlag = g;
  }
  _updateRallyFlag() {
    const G = this.G;
    const sel = G.selected;
    if (sel.length === 1 && sel[0].kind === "building" && sel[0].rally) {
      this.rallyFlag.visible = true;
      this.rallyFlag.position.set(sel[0].rally.x, G.world.heightAt(sel[0].rally.x, sel[0].rally.z), sel[0].rally.z);
    } else {
      this.rallyFlag.visible = false;
    }
  }

  setRally(b, x, z) {
    b.rally = { x, z };
    this._updateRallyFlag();
    this.G.audio.play("click");
  }

  // --------------------------------------------------------------------------
  // Alerts / supply / misc
  // --------------------------------------------------------------------------
  alert(text, color = "#e8d8a8", dur = 5) {
    const d = document.createElement("div");
    d.className = "alert-item";
    d.style.color = color;
    d.textContent = text;
    this.el.alertBox.appendChild(d);
    setTimeout(() => { d.classList.add("fade"); }, (dur - 0.6) * 1000);
    setTimeout(() => d.remove(), dur * 1000);
  }

  flashSupply() {
    this._supplyFlashT = 1.2;
    this.el.resSupply.classList.add("flash");
    this.G.audio.play("deny");
  }

  onWorldChanged() { /* buildings changed; selection panel refresh if needed */
    if (this.G.selected.length) this.onSelectionChanged();
  }
  onProductionTick() { /* throttled refresh handled in update() */ }

  // --------------------------------------------------------------------------
  // Per-frame update (throttled)
  // --------------------------------------------------------------------------
  update(dt) {
    const G = this.G;
    this._uiT -= dt;
    if (this._supplyFlashT > 0) {
      this._supplyFlashT -= dt;
      if (this._supplyFlashT <= 0) this.el.resSupply.classList.remove("flash");
    }
    if (this._uiT > 0) return;
    this._uiT = 0.1;

    // resources
    this.el.gold.textContent = Math.floor(G.me.gold);
    this.el.wood.textContent = Math.floor(G.me.lumber);
    this.el.supply.textContent = G.me.supplyUsed + " / " + G.me.supplyCap;

    // selection bars / queue refresh
    if (G.selected.length) {
      const s = G.selected[0];
      this._setBars(s);
      if (s.kind === "building") {
        this._renderQueue(s);
        if (!s.complete) this.el.selSub.textContent = "Progress " + Math.round(s.progress * 100) + "%";
      } else if (s.isHero) {
        this.el.selName.textContent = s.def.name + "  ·  Level " + s.level;
      }
    }

    // minimap
    if (G.minimap) G.minimap.draw(G.fogMe);
  }

  // --------------------------------------------------------------------------
  // Game over
  // --------------------------------------------------------------------------
  showGameOver(win) {
    const G = this.G;
    this.el.overTitle.textContent = win ? "VICTORY" : "DEFEAT";
    this.el.overTitle.style.color = win ? "#e8c34a" : "#d84a3a";
    const raceName = RACES[G.enemy.race].name;
    this.el.overText.textContent = win
      ? "The " + raceName + " is broken. The valley remembers — and moves on."
      : "Your warband is scattered to the winds. The " + raceName + " marches on.";
    const mins = Math.floor(G.time / 60), secs = Math.floor(G.time % 60);
    $("over-stats").textContent = "Battle length: " + mins + ":" + (secs < 10 ? "0" : "") + secs +
      "   ·   Enemies slain: " + G.stats.myKills;
    this.showScreen("over");
    G.audio.play(win ? "victory" : "defeat");
  }
}