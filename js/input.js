// ---------------------------------------------------------------------------
// Qwencraft — input: RTS camera, box/click selection, right-click commands,
// hotkeys, control groups, edge scrolling, build/ability mode mouse handling.
// ---------------------------------------------------------------------------
import * as THREE from "three";
import { clamp, dist } from "./util.js";

const RAY = new THREE.Raycaster();
const V2 = new THREE.Vector2();

export class InputController {
  constructor(G) {
    this.G = G;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, overWindow: false };
    this.drag = null;       // {sx, sy, moved}
    this.midDrag = null;
    this.lastGroupTap = { n: -1, t: 0 };
    this._bind();
  }

  _bind() {
    const G = this.G;
    const cv = G.renderer.domElement;

    cv.addEventListener("mousedown", (e) => this._onDown(e));
    window.addEventListener("mousemove", (e) => this._onMove(e));
    window.addEventListener("mouseup", (e) => this._onUp(e));
    // pointer left the window → edge scrolling must stop (no mousemove fires outside)
    document.addEventListener("mouseleave", () => { this.mouse.overWindow = false; });
    // wheel on window, not canvas: HUD panels (#hud > *) sit above the canvas
    // and would swallow wheel events, making zoom "do nothing" over them
    window.addEventListener("wheel", (e) => this._onWheel(e), { passive: false });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => this._onKeyDown(e));
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => { this.keys.clear(); this.mouse.overWindow = false; });
  }

  // ---------------------------------------------------------------- mouse down
  _onDown(e) {
    const G = this.G;
    if (G.state !== "playing" || G.paused) { this._downOnCanvas = false; return; }
    if (e.button === 0) {
      this._downOnCanvas = true;
      this.drag = { sx: e.clientX, sy: e.clientY, moved: false };
    } else if (e.button === 1) {
      this.midDrag = { x: e.clientX, y: e.clientY };
      e.preventDefault();
    } else if (e.button === 2) {
      // handled on up (click, not drag) — but only if it started on the canvas
      this._downOnCanvas = true;
    }
  }

  _onMove(e) {
    const G = this.G;
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.overWindow = true;   // mousemove only fires while the cursor is inside

    if (this.midDrag) {
      const dx = e.clientX - this.midDrag.x, dy = e.clientY - this.midDrag.y;
      this.midDrag = { x: e.clientX, y: e.clientY };
      G.camera.yaw -= dx * 0.005;
      G.camera.pitch = clamp(G.camera.pitch + dy * 0.003, 0.55, 1.35);
      return;
    }
    if (this.drag) {
      const dx = e.clientX - this.drag.sx, dy = e.clientY - this.drag.sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) this.drag.moved = true;
      if (this.drag.moved) {
        const b = G.ui.el.selbox;
        b.style.display = "block";
        b.style.left = Math.min(this.drag.sx, e.clientX) + "px";
        b.style.top = Math.min(this.drag.sy, e.clientY) + "px";
        b.style.width = Math.abs(dx) + "px";
        b.style.height = Math.abs(dy) + "px";
      }
    }
  }

  _onUp(e) {
    const G = this.G;
    if (G.state !== "playing") { this.drag = null; this.midDrag = null; this._downOnCanvas = false; return; }

    if (e.button === 1) { this.midDrag = null; return; }

    const canvasDown = this._downOnCanvas;
    this._downOnCanvas = false;

    if (e.button === 0) {
      const wasDrag = this.drag && this.drag.moved;
      const box = this.drag ? { sx: this.drag.sx, sy: this.drag.sy, ex: e.clientX, ey: e.clientY } : null;
      this.drag = null;
      G.ui.el.selbox.style.display = "none";
      if (G.paused) return;
      // a press that started on the HUD belongs to the DOM — never let it
      // fall through to canvas selection/commands (that used to wipe the
      // command card the instant you clicked one of its buttons)
      if (!canvasDown) return;

      // sync world coords from THIS event — never trust the previous frame's
      // raycast, or the first click after a camera move lands on stale ground
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      const w = this._rayWorld(e.clientX, e.clientY);
      if (w) { G.mouseWorld.x = w.x; G.mouseWorld.z = w.z; }

      // special mouse modes take priority
      if (G.ui.buildMode) { G.ui.updateGhost(G.mouseWorld.x, G.mouseWorld.z); G.ui.confirmBuild(); return; }
      if (G.ui.abilityMode) { G.ui.abilityClick(); return; }
      if (G.ui.amoveMode) {
        G.ui.amoveMode = false;
        document.body.classList.remove("amoving");
        for (const u of G.selected) {
          if (u.kind === "unit") u.giveOrder({ t: "amove", x: G.mouseWorld.x, z: G.mouseWorld.z });
        }
        G.audio.play("click");
        return;
      }

      if (wasDrag && box) this._boxSelect(box, e.shiftKey);
      else this._clickSelect(e.shiftKey);
    }

    if (e.button === 2) {
      if (G.paused) return;
      if (!canvasDown) return;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      const w = this._rayWorld(e.clientX, e.clientY);
      if (w) { G.mouseWorld.x = w.x; G.mouseWorld.z = w.z; }
      if (G.ui.buildMode) { G.ui.exitBuildMode(); return; }
      if (G.ui.abilityMode) { G.ui.exitAbilityMode(); G.ui.onSelectionChanged(); return; }
      if (G.ui.amoveMode) { G.ui.amoveMode = false; document.body.classList.remove("amoving"); return; }
      this._rightClick();
    }
  }

  // ---------------------------------------------------------------- selection
  _boxSelect(box, additive) {
    const G = this.G;
    const w = window.innerWidth, h = window.innerHeight;
    const v = new THREE.Vector3();
    // normalize: drags may run in any direction
    const x0 = Math.min(box.sx, box.ex), x1 = Math.max(box.sx, box.ex);
    const y0 = Math.min(box.sy, box.ey), y1 = Math.max(box.sy, box.ey);
    const inBox = (sx, sy) => sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1;
    const picked = [];
    for (const u of G.units) {
      if (u.dead || u.state === "dying" || u.owner !== G.me) continue;
      v.set(u.x, u.y + 1, u.z).project(G.cameraObj);
      if (inBox((v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h)) picked.push(u);
    }
    for (const b of G.buildings) {
      if (b.dead || b.owner !== G.me) continue;
      v.set(b.x, b.y + 1, b.z).project(G.cameraObj);
      if (inBox((v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h)) picked.push(b);
    }
    if (picked.length) {
      if (!additive) G.selected.length = 0;
      for (const p of picked) if (!G.selected.includes(p)) G.selected.push(p);
      G.audio.play("select");
      G.ui.onSelectionChanged();
    } else if (!additive) {
      G.selected.length = 0;
      G.ui.onSelectionChanged();
    }
  }

  _clickSelect(additive) {
    const G = this.G;
    const { x, z } = G.mouseWorld;
    // prefer own units, then own buildings
    let bestUnit = null, bu = 2.2 * 2.2;
    for (const u of G.units) {
      if (u.dead || u.owner !== G.me) continue;
      const dx = u.x - x, dz = u.z - z;
      const d = dx * dx + dz * dz;
      if (d < bu) { bu = d; bestUnit = u; }
    }
    if (bestUnit) {
      if (!additive) G.selected.length = 0;
      if (!G.selected.includes(bestUnit)) G.selected.push(bestUnit);
      G.audio.play("select");
      G.ui.onSelectionChanged();
      return;
    }
    let bestB = null;
    for (const b of G.buildings) {
      if (b.dead || b.owner !== G.me) continue;
      if (Math.abs(b.x - x) < b.def.r + 0.6 && Math.abs(b.z - z) < b.def.r + 0.6) { bestB = b; break; }
    }
    if (bestB) {
      G.selected.length = 0;
      G.selected.push(bestB);
      G.audio.play("select");
      G.ui.onSelectionChanged();
      return;
    }
    if (!additive) {
      G.selected.length = 0;
      G.ui.onSelectionChanged();
    }
  }

  // ---------------------------------------------------------------- commands
  _rightClick() {
    const G = this.G;
    const { x, z } = G.mouseWorld;
    const sel = G.selected;
    if (!sel.length) return;

    // single building selected → rally point
    if (sel.length === 1 && sel[0].kind === "building") {
      G.ui.setRally(sel[0], x, z);
      return;
    }

    const units = sel.filter((u) => u.kind === "unit" && !u.dead);
    if (!units.length) return;

    // what's under the cursor?
    const enemy = this._pickEnemy(x, z);
    if (enemy) {
      for (const u of units) {
        u.target = enemy;
        u.giveOrder({ t: "attack" });
      }
      G.audio.play("click");
      return;
    }
    const mine = this._pickMine(x, z);
    if (mine && !mine.depleted) {
      let any = false;
      for (const u of units) {
        if (u.def.tags.includes("worker")) {
          u.mine = mine;
          u.giveOrder({ t: "harvest", phase: "toMine" });
          any = true;
        }
      }
      if (any) { G.audio.play("click"); return; }
    }
    // lumber: right-click a tree to chop it
    const tree = this._pickTree(x, z);
    if (tree) {
      let any = false;
      for (const u of units) {
        if (u.def.tags.includes("worker")) {
          u.tree = tree;
          u.giveOrder({ t: "chop", phase: "toTree" });
          any = true;
        }
      }
      if (any) { G.audio.play("click"); return; }
    }
    const bld = this._pickBuilding(x, z);
    if (bld && !bld.complete) {
      let any = false;
      for (const u of units) {
        if (u.def.tags.includes("worker")) {
          u.giveOrder({ t: "build", building: bld });
          any = true;
        }
      }
      if (any) { G.audio.play("click"); return; }
    }

    // formation move
    const n = units.length;
    const cols = Math.ceil(Math.sqrt(n));
    const spacing = 2.0;
    units.forEach((u, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const ox = (col - (cols - 1) / 2) * spacing;
      const oz = (row - (Math.ceil(n / cols) - 1) / 2) * spacing;
      u.giveOrder({ t: "move", x: clamp(x + ox, 4, G.world.size - 4), z: clamp(z + oz, 4, G.world.size - 4) });
    });
    G.audio.play("click");
  }

  _pickEnemy(x, z) {
    const G = this.G;
    let best = null, bd = 2.4 * 2.4;
    for (const u of G.units) {
      if (u.dead || u.state === "dying" || !u.owner || u.owner.id === G.me.id) continue;
      const dx = u.x - x, dz = u.z - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = u; }
    }
    if (best) return best;
    for (const b of G.buildings) {
      if (b.dead || !b.owner || b.owner.id === G.me.id) continue;
      if (Math.abs(b.x - x) < b.def.r + 0.8 && Math.abs(b.z - z) < b.def.r + 0.8) return b;
    }
    return null;
  }
  _pickMine(x, z) {
    const G = this.G;
    for (const m of G.mines) {
      if (!m.dead && dist(x, z, m.x, m.z) < 4.5) return m;
    }
    return null;
  }
  _pickTree(x, z) {
    const G = this.G;
    let best = null, bd = 4.5;
    for (const t of G.trees) {
      if (t.dead || t.amount <= 0) continue;
      const d = dist(x, z, t.x, t.z);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }
  _pickBuilding(x, z) {
    const G = this.G;
    for (const b of G.buildings) {
      if (!b.dead && Math.abs(b.x - x) < b.def.r + 1 && Math.abs(b.z - z) < b.def.r + 1) return b;
    }
    return null;
  }

  // raycast screen coords against the terrain → ground point in world units
  _rayWorld(clientX, clientY) {
    const G = this.G;
    if (!G.world || !G.world.terrain) return null;
    V2.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    RAY.setFromCamera(V2, G.cameraObj);
    const hits = RAY.intersectObject(G.world.terrain);
    if (hits.length) return { x: clamp(hits[0].point.x, 0, G.world.size), z: clamp(hits[0].point.z, 0, G.world.size) };
    return null;
  }

  // ---------------------------------------------------------------- wheel / keys
  _onWheel(e) {
    const G = this.G;
    if (G.state !== "playing") return;
    e.preventDefault();
    // normalize deltaMode so mice (pixels), Firefox/line scrolling and
    // trackpads all zoom at a sane rate; wheel up (deltaY < 0) = zoom in
    let d = e.deltaY;
    if (e.deltaMode === 1) d *= 16;                  // lines → ~pixels
    else if (e.deltaMode === 2) d *= window.innerHeight; // pages
    G.camera.dist = clamp(G.camera.dist * (1 + d * 0.0014), 11, 150);
  }

  _onKeyDown(e) {
    const G = this.G;
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (G.state !== "playing") return;

    if (k === "escape") {
      if (G.paused) { G.togglePause(false); return; }
      if (G.ui.buildMode) { G.ui.exitBuildMode(); return; }
      if (G.ui.abilityMode) { G.ui.exitAbilityMode(); G.ui.onSelectionChanged(); return; }
      if (G.ui.amoveMode) { G.ui.amoveMode = false; document.body.classList.remove("amoving"); return; }
      const esc = G.ui.cardButtons.find((b) => b.hotkey === "escape" && b.onClick);
      if (esc) { esc.onClick(); return; }
      G.togglePause(true);
      return;
    }
    if (G.paused && k !== "p") return;

    if (k === "p") { G.togglePause(); return; }
    if (k === "a") {
      if (G.selected.some((u) => u.kind === "unit")) {
        G.ui.amoveMode = true;
        document.body.classList.add("amoving");
        G.ui.alert("Attack-move: click a destination.", "#cfd4d8", 2);
      }
      return;
    }
    if (k === "s") { G.stopSelected(); return; }
    if (k === "h") { G.holdSelected(); return; }
    if (k === "b") { G.ui.hotkeyBuild(); return; }
    if (k === "q" || k === "w" || k === "e" || k === "r" || k === "t" || k === "y") {
      const btn = G.ui.cardButtons.find((b) => b.hotkey === k && b.onClick);
      if (btn) {
        this.keys.delete(k); // consumed — must not also rotate the camera
        G.audio.play("click");
        btn.onClick();
      }
      return;
    }
    if (k >= "1" && k <= "5") {
      const n = parseInt(k);
      if (e.ctrlKey || e.metaKey) {
        G.groups[n] = G.selected.slice();
        G.ui.alert("Group " + n + " set.", "#cfd4d8", 1.5);
        G.audio.play("click");
      } else {
        const members = (G.groups[n] || []).filter((u) => !u.dead);
        if (members.length) {
          G.selected.length = 0;
          for (const m of members) G.selected.push(m);
          G.ui.onSelectionChanged();
          G.audio.play("select");
          // double tap → center camera
          const now = performance.now();
          if (this.lastGroupTap.n === n && now - this.lastGroupTap.t < 350) {
            let cx = 0, cz = 0;
            for (const m of members) { cx += m.x; cz += m.z; }
            G.camera.tx = cx / members.length;
            G.camera.tz = cz / members.length;
          }
          this.lastGroupTap = { n, t: now };
        }
      }
      return;
    }
  }

  // ---------------------------------------------------------------- per-frame
  updateCamera(dt) {
    const G = this.G;
    const cam = G.camera;
    if (G.state !== "playing") return;

    // key panning (arrow keys; edge scrolling also works)
    // screen-space input: sx +1 = right, sy +1 = "up" on screen
    const panSpeed = 46 * (cam.dist / 60) * dt;
    let sx = 0, sy = 0;
    if (this.keys.has("arrowleft")) sx -= 1;
    if (this.keys.has("arrowright")) sx += 1;
    if (this.keys.has("arrowup")) sy += 1;
    if (this.keys.has("arrowdown")) sy -= 1;
    // rotate (only if the key wasn't consumed by a command-card hotkey)
    if (this.keys.has("q")) cam.yaw += 1.8 * dt;
    if (this.keys.has("e")) cam.yaw -= 1.8 * dt;

    // edge scrolling (WC3-style): all 4 edges + corners. Tracked on window so
    // it also works with the cursor over HUD panels at the very window edge;
    // stops when the pointer leaves the window; suppressed while drag-selecting.
    const dragging = this.drag && this.drag.moved;
    if (this.mouse.overWindow && !dragging) {
      const m = 18;
      const W = window.innerWidth, H = window.innerHeight;
      if (this.mouse.x < m) sx -= 1;
      if (this.mouse.x > W - m) sx += 1;
      if (this.mouse.y < m) sy += 1;
      if (this.mouse.y > H - m) sy -= 1;
    }

    if (sx || sy) {
      const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
      // camera-relative: screen right = (cos, -sin), screen up/forward = (-sin, -cos)
      // (the camera sits at target + (sin, cos)*horiz and looks back at the target)
      const dx = (sx * cos - sy * sin) * panSpeed;
      const dz = (-sx * sin - sy * cos) * panSpeed;
      cam.tx = clamp(cam.tx + dx, 6, G.world.size - 6);
      cam.tz = clamp(cam.tz + dz, 6, G.world.size - 6);
    }

    // place camera
    const half = G.world.size / 2;
    const ty = G.world.heightAt(cam.tx, cam.tz);
    const horiz = Math.cos(cam.pitch) * cam.dist;
    G.cameraObj.position.set(
      cam.tx + Math.sin(cam.yaw) * horiz,
      ty + Math.sin(cam.pitch) * cam.dist + 2,
      cam.tz + Math.cos(cam.yaw) * horiz
    );
    G.cameraObj.lookAt(cam.tx, ty, cam.tz);

    // approximate ground coverage for the minimap viewport rect
    const fovRad = G.cameraObj.fov * Math.PI / 180;
    const vh = 2 * cam.dist * Math.tan(fovRad / 2) / Math.max(0.4, Math.sin(cam.pitch));
    cam.viewH = vh;
    cam.viewW = vh * G.cameraObj.aspect;

    // mouse → world raycast (for commands, ghosts)
    if (G.world && G.world.terrain) {
      V2.set((this.mouse.x / window.innerWidth) * 2 - 1, -(this.mouse.y / window.innerHeight) * 2 + 1);
      RAY.setFromCamera(V2, G.cameraObj);
      const hits = RAY.intersectObject(G.world.terrain);
      if (hits.length) {
        G.mouseWorld.x = clamp(hits[0].point.x, 0, G.world.size);
        G.mouseWorld.z = clamp(hits[0].point.z, 0, G.world.size);
      }
      if (G.ui.buildMode) G.ui.updateGhost(G.mouseWorld.x, G.mouseWorld.z);
    }
    G.audio.setListener(cam.tx, cam.tz);
  }
}