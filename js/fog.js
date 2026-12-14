// ---------------------------------------------------------------------------
// Qwencraft — fog of war. One FogLayer per player: explored (remembered) +
// currently visible cells, rendered as a darkening overlay plane that follows
// the terrain.
// ---------------------------------------------------------------------------
import * as THREE from "three";

export class FogLayer {
  constructor(G, owner) {
    this.G = G;
    this.owner = owner;             // Player
    this.explored = new Uint8Array(G.world.grid * G.world.grid);
    this.visible = new Uint8Array(G.world.grid * G.world.grid);

    // overlay mesh: clone of terrain geometry, raised slightly
    const geo = G.world.terrain.geometry.clone();
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + 0.22);
    this.canvas = document.createElement("canvas");
    this.canvas.width = G.world.grid;   // 96 — 1 texel per cell
    this.canvas.height = G.world.grid;
    this.ctx = this.canvas.getContext("2d");
    this.img = this.ctx.createImageData(this.grid = G.world.grid, this.grid);
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    const material = new THREE.MeshBasicMaterial({
      map: this.tex, transparent: true, depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.position.copy(G.world.terrain.position);
    this.mesh.renderOrder = 5;
    G.scene.add(this.mesh);
  }

  // Recompute `visible` from the owner's living entities, mark explored.
  recompute() {
    const G = this.G, W = G.world;
    this.visible.fill(0);
    const paint = (x, z, r) => {
      const [ci, cj] = W.cellOf(x, z);
      const cr = Math.ceil(r / W.cell);
      for (let j = cj - cr; j <= cj + cr; j++) {
        for (let i = ci - cr; i <= ci + cr; i++) {
          if (i < 0 || j < 0 || i >= W.grid || j >= W.grid) continue;
          const dx = (i - ci) * W.cell, dz = (j - cj) * W.cell;
          if (dx * dx + dz * dz <= r * r) {
            const idx = j * W.grid + i;
            this.visible[idx] = 1;
            this.explored[idx] = 1;
          }
        }
      }
    };
    for (const u of G.units) {
      if (u.dead || u.owner !== this.owner) continue;
      paint(u.x, u.z, u.def.vision);
    }
    for (const b of G.buildings) {
      if (b.dead || b.owner !== this.owner || !b.complete) continue;
      paint(b.x, b.z, b.def.vision || 5);
    }
  }

  // Pre-reveal an area (starting base knowledge, like WC3's start reveal).
  preExplore(x, z, r) {
    const W = this.G.world;
    const [ci, cj] = W.cellOf(x, z);
    const cr = Math.ceil(r / W.cell);
    for (let j = cj - cr; j <= cj + cr; j++) {
      for (let i = ci - cr; i <= ci + cr; i++) {
        if (i < 0 || j < 0 || i >= W.grid || j >= W.grid) continue;
        const dx = (i - ci) * W.cell, dz = (j - cj) * W.cell;
        if (dx * dx + dz * dz <= r * r) {
          const idx = j * W.grid + i;
          this.explored[idx] = 1;
          this.visible[idx] = 1;
        }
      }
    }
  }

  isVisible(x, z) {
    const W = this.G.world;
    const [ci, cj] = W.cellOf(x, z);
    return this.visible[cj * W.grid + ci] === 1;
  }
  isExplored(x, z) {
    const W = this.G.world;
    const [ci, cj] = W.cellOf(x, z);
    return this.explored[cj * W.grid + ci] === 1;
  }

  // Redraw the canvas texture. `dim` = alpha for explored-but-unseen (0..1).
  render(dim = 0.52) {
    const d = this.img.data;
    const n = this.grid;
    for (let i = 0; i < n * n; i++) {
      const o = i * 4;
      if (!this.explored[i]) { d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = 255; }
      else if (!this.visible[i]) { d[o] = 4; d[o + 1] = 6; d[o + 2] = 10; d[o + 3] = Math.round(255 * dim); }
      else { d[o + 3] = 0; }
    }
    this.ctx.putImageData(this.img, 0, 0);
    this.tex.needsUpdate = true;
  }
}