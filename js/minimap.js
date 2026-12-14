// ---------------------------------------------------------------------------
// Qwencraft — minimap: pre-rendered terrain + fog + entity dots, click to
// jump the camera.
// ---------------------------------------------------------------------------
import { PLAYER_COLORS } from "./config.js";
import { clamp } from "./util.js";

export class Minimap {
  constructor(G, canvas) {
    this.G = G;
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.size = canvas.width;
    this.world = G.world;

    // pre-render terrain base
    this.base = document.createElement("canvas");
    this.base.width = this.base.height = this.world.grid;
    const bctx = this.base.getContext("2d");
    const img = bctx.createImageData(this.world.grid, this.world.grid);
    const d = img.data;
    for (let j = 0; j < this.world.grid; j++) {
      for (let i = 0; i < this.world.grid; i++) {
        const x = i * this.world.cell + 1, z = j * this.world.cell + 1;
        const h = this.world.heightAt(x, z);
        let r, g, b;
        if (h > 5.5) { r = 105; g = 102; b = 96; }          // rocky heights
        else if (h < -1.2) { r = 52; g = 58; b = 44; }      // lowlands
        else {
          const v = 62 + h * 9 + this.world.rngFast(i, j) * 14;
          r = v * 0.82; g = v; b = v * 0.66;
        }
        const o = (j * this.world.grid + i) * 4;
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);

    // trees as dark speckles
    bctx.fillStyle = "rgba(28,40,26,0.85)";
    for (const [x, z] of this.world.treeSpots) {
      const i = (x / this.world.size * this.size) | 0, j = (z / this.world.size * this.size) | 0;
      bctx.fillRect(i, j, 2, 2);
    }

    this.fogCanvas = document.createElement("canvas");
    this.fogCanvas.width = this.fogCanvas.height = this.world.grid;
    this.fogCtx = this.fogCanvas.getContext("2d");
    this.fogImg = this.fogCtx.createImageData(this.world.grid, this.world.grid);
  }

  draw(fog) {
    const G = this.G, ctx = this.ctx, S = this.size, W = this.world;
    const k = S / W.size; // world→minimap scale

    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(this.base, 0, 0, S, S);

    // mines
    for (const m of G.mines) {
      ctx.fillStyle = m.depleted ? "#6a6258" : "#e8c34a";
      ctx.fillRect(m.x * k - 3, m.z * k - 3, 6, 6);
    }

    // buildings (remembered if explored)
    for (const b of G.buildings) {
      if (b.dead) continue;
      const seen = b.owner === G.me ? true : fog.isExplored(b.x, b.z);
      if (!seen) continue;
      const col = b.owner ? PLAYER_COLORS[b.owner.id] : "#c8c8c8";
      ctx.fillStyle = b.complete ? col : "#8a7a52";
      const s = Math.max(4, b.def.r * k * 1.6);
      ctx.fillRect(b.x * k - s / 2, b.z * k - s / 2, s, s);
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x * k - s / 2, b.z * k - s / 2, s, s);
    }

    // units — only currently visible enemies
    for (const u of G.units) {
      if (u.dead || u.state === "dying") continue;
      const mine = u.owner === G.me;
      if (!mine) {
        if (u.owner === null) {
          if (!fog.isExplored(u.x, u.z)) continue;
          ctx.fillStyle = "#d8c86a";
        } else {
          if (!fog.isVisible(u.x, u.z)) continue;
          ctx.fillStyle = PLAYER_COLORS[u.owner.id];
        }
      } else {
        ctx.fillStyle = PLAYER_COLORS[G.me.id];
      }
      const s = u.isHero ? 5 : 3;
      ctx.fillRect(u.x * k - s / 2, u.z * k - s / 2, s, s);
    }

    // fog overlay
    const fd = this.fogImg.data;
    const n = W.grid;
    for (let i = 0; i < n * n; i++) {
      const o = i * 4;
      if (!fog.explored[i]) { fd[o] = 0; fd[o + 1] = 0; fd[o + 2] = 0; fd[o + 3] = 255; }
      else if (!fog.visible[i]) { fd[o] = 0; fd[o + 1] = 0; fd[o + 2] = 6; fd[o + 3] = 140; }
      else fd[o + 3] = 0;
    }
    this.fogCtx.putImageData(this.fogImg, 0, 0);
    ctx.drawImage(this.fogCanvas, 0, 0, S, S);

    // camera viewport rectangle
    const cam = G.camera;
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 1.5;
    const vw = cam.viewW * k, vh = cam.viewH * k;
    ctx.strokeRect(cam.tx * k - vw / 2, cam.tz * k - vh / 2, vw, vh);
  }

  // screen px (within canvas) → world
  toWorld(px, py) {
    const rect = this.cv.getBoundingClientRect();
    const x = (px - rect.left) / rect.width * this.world.size;
    const z = (py - rect.top) / rect.height * this.world.size;
    return [clamp(x, 0, this.world.size), clamp(z, 0, this.world.size)];
  }
}