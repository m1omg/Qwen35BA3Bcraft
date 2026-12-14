// ---------------------------------------------------------------------------
// Qwencraft — world: terrain generation, ground painting, path grid, decor,
// gold mines, creep camps and base placement anchors.
//
// Coordinate system: world spans [0..192] x [0..192]. The terrain mesh is a
// plane centered at (96, 96); local vertex coords are offset by +96 to get
// world coords.
// ---------------------------------------------------------------------------
import * as THREE from "three";
import { WORLD } from "./config.js";
import { clamp, lerp, makeRNG, makeNoise2D, fbm, dist, Heap } from "./util.js";

export class World {
  constructor(scene, seed) {
    this.scene = scene;
    this.size = WORLD.size;          // 192 x 192 world units
    this.cell = WORLD.cell;          // 2
    this.grid = WORLD.grid;          // 96 x 96 cells
    this.rng = makeRNG(seed);
    this.noise = makeNoise2D(this.rng);
    this.blocked = new Uint8Array(this.grid * this.grid); // 1 = not walkable
    this.n = this.grid + 1;
    this.heights = new Float32Array(this.n * this.n);
    this.decorCells = new Set();
    this.treeSpots = [];
    this.rockSpots = [];
    this.mineSpots = [];
    this.creepSpawns = [];
    this.baseAnchors = [[], []];
    this.spawnPoints = [null, null];
    this.openAreas = [];             // flattened circles (bases/mines/camps)

    this._genHeightmap();
    this._planFeatures();
    this._buildTerrainMesh();
    this._scatterDecor();
  }

  // --- height field ---------------------------------------------------------
  _genHeightmap() {
    const n = this.n;
    const nz = this.noise;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = i * this.cell, z = j * this.cell;
        let h = fbm(nz, x * 0.018, z * 0.018, 4) * 3.0;
        h += fbm(nz, x * 0.06 + 40, z * 0.06 - 20, 2) * 0.6;
        // border ridge — steep cliffs around the map edge
        const edge = Math.min(x, z, this.size - x, this.size - z);
        if (edge < 14) h += (14 - edge) * (14 - edge) * 0.05;
        this.heights[j * n + i] = h;
      }
    }
  }

  heightAt(x, z) {
    const n = this.n;
    const fx = clamp(x / this.cell, 0, this.grid - 0.001);
    const fz = clamp(z / this.cell, 0, this.grid - 0.001);
    const i = fx | 0, j = fz | 0;
    const tx = fx - i, tz = fz - j;
    const h00 = this.heights[j * n + i], h10 = this.heights[j * n + i + 1];
    const h01 = this.heights[(j + 1) * n + i], h11 = this.heights[(j + 1) * n + i + 1];
    return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), tz);
  }

  _flatten(cx, cz, r, target) {
    const n = this.n;
    const i0 = Math.max(0, ((cx - r) / this.cell) | 0), i1 = Math.min(this.grid, Math.ceil((cx + r) / this.cell));
    const j0 = Math.max(0, ((cz - r) / this.cell) | 0), j1 = Math.min(this.grid, Math.ceil((cz + r) / this.cell));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = i * this.cell, z = j * this.cell;
        const d = dist(x, z, cx, cz);
        if (d < r) {
          const t = clamp((r - d) / (r * 0.55), 0, 1);
          const idx = j * n + i;
          this.heights[idx] = lerp(this.heights[idx], target, t * t * (3 - 2 * t));
        }
      }
    }
  }

  // --- features planned before the mesh so it can be baked consistently -----
  _planFeatures() {
    const S = this.size;
    this.bases = [[30, S - 30], [S - 30, 30]];
    const c = S / 2;
    this.centerMine = [c + 2, c - 2];
    this.creepSpawns = [
      [c - 21, c + 15], [c + 19, c + 19], [c - 15, c - 21], [c + 23, c - 15],
    ];
    this.mineSpots = [
      [this.bases[0][0] + 13, this.bases[0][1] - 13, 26000],
      [this.bases[1][0] - 13, this.bases[1][1] + 13, 26000],
      [this.centerMine[0], this.centerMine[1], 42000],
    ];

    // flatten bases, center, mines, camps
    for (const [bx, bz] of this.bases) {
      const h = this.heightAt(bx, bz);
      this._flatten(bx, bz, 17, h);
      this.openAreas.push([bx, bz, 15]);
    }
    {
      const h = this.heightAt(c, c);
      this._flatten(c, c, 12, h);
      this.openAreas.push([c, c, 10]);
    }
    for (const [mx, mz] of this.mineSpots) {
      const h = this.heightAt(mx, mz);
      this._flatten(mx, mz, 7.5, h);
      this.openAreas.push([mx, mz, 6]);
    }
    for (const [cx, cz] of this.creepSpawns) {
      const h = this.heightAt(cx, cz);
      this._flatten(cx, cz, 6, h);
      this.openAreas.push([cx, cz, 5]);
    }

    this.spawnPoints = [
      [this.bases[0][0] + 7, this.bases[0][1] - 7],
      [this.bases[1][0] - 7, this.bases[1][1] + 7],
    ];

    // building anchors: ring slots around each base, plus a few forward spots
    for (let p = 0; p < 2; p++) {
      const [bx, bz] = this.bases[p];
      const anchors = [];
      for (let ring = 9; ring <= 16; ring += 3.5) {
        for (let a = 0; a < 14; a++) {
          const ang = (a / 14) * Math.PI * 2 + p * 0.35;
          const x = bx + Math.cos(ang) * ring;
          const z = bz + Math.sin(ang) * ring;
          if (x < 9 || z < 9 || x > S - 9 || z > S - 9) continue;
          anchors.push([x, z]);
        }
      }
      this.baseAnchors[p] = anchors;
    }
  }

  _inOpenArea(x, z, pad = 0) {
    for (const [ax, az, ar] of this.openAreas) {
      if (dist(x, z, ax, az) < ar + pad) return true;
    }
    return false;
  }

  // --- terrain mesh & painted texture ---------------------------------------
  _buildTerrainMesh() {
    const seg = 128;
    const geo = new THREE.PlaneGeometry(this.size, this.size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const half = this.size / 2;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + half, wz = pos.getZ(i) + half;
      pos.setY(i, this.heightAt(wx, wz));
    }
    geo.computeVertexNormals();

    const tex = this._paintGroundTexture();
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.position.set(half, 0, half);
    this.scene.add(this.terrain);
  }

  _paintGroundTexture() {
    const S = 2048;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(S, S);
    const d = img.data;
    const nz = this.noise;
    const nz2 = makeNoise2D(makeRNG(1234));
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const x = (px / S) * this.size, z = (py / S) * this.size;
        const patch = fbm(nz, x * 0.05, z * 0.05, 3) * 0.5 + 0.5;
        const fine = nz2(x * 0.35, z * 0.35) * 0.5 + 0.5;
        const speck = this.rngFast(px, py);
        let r = lerp(56, 82, patch) + fine * 14 + speck * 10;
        let g = lerp(64, 86, patch) + fine * 16 + speck * 10;
        let b = lerp(42, 50, patch) + fine * 8 + speck * 6;
        // dirt patches
        const dirt = fbm(nz, x * 0.02 + 100, z * 0.02 + 100, 3);
        if (dirt > 0.28) {
          const t = clamp((dirt - 0.28) * 3, 0, 1) * 0.75;
          r = lerp(r, 96, t); g = lerp(g, 78, t); b = lerp(b, 56, t);
        }
        // slope -> rocky gray
        const hx = this.heightAt(x + 1, z) - this.heightAt(x - 1, z);
        const hz = this.heightAt(x, z + 1) - this.heightAt(x, z - 1);
        const slope = clamp((Math.abs(hx) + Math.abs(hz)) * 0.9, 0, 1);
        if (slope > 0.25) {
          const t = clamp((slope - 0.25) * 2.2, 0, 1);
          r = lerp(r, 92, t); g = lerp(g, 90, t); b = lerp(b, 86, t);
        }
        const o = (py * S + px) * 4;
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // dirt roads between bases and the center mine
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = "#5d4a34";
    ctx.lineCap = "round";
    const c = this.size / 2;
    const road = (x1, z1, x2, z2, w) => {
      ctx.lineWidth = w / this.size * S;
      ctx.beginPath();
      ctx.moveTo(x1 / this.size * S, z1 / this.size * S);
      const mx = (x1 + x2) / 2 + (this.rng() - 0.5) * 30;
      const mz = (z1 + z2) / 2 + (this.rng() - 0.5) * 30;
      ctx.quadraticCurveTo(mx / this.size * S, mz / this.size * S, x2 / this.size * S, z2 / this.size * S);
      ctx.stroke();
    };
    for (const [bx, bz] of this.bases) {
      road(bx, bz, c, c, 22);
      road(bx, bz, bx + (c - bx) * 0.55, bz + (c - bz) * 0.2, 14);
    }
    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  rngFast(x, y) {
    const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  // --- path grid helpers -----------------------------------------------------
  cellOf(x, z) {
    return [clamp((x / this.cell) | 0, 0, this.grid - 1), clamp((z / this.cell) | 0, 0, this.grid - 1)];
  }
  centerOfCell(ci, cj) {
    return [ci * this.cell + this.cell / 2, cj * this.cell + this.cell / 2];
  }
  isBlocked(ci, cj) {
    if (ci < 0 || cj < 0 || ci >= this.grid || cj >= this.grid) return true;
    return this.blocked[cj * this.grid + ci] === 1;
  }
  setBlocked(ci, cj, v) {
    if (ci < 0 || cj < 0 || ci >= this.grid || cj >= this.grid) return;
    this.blocked[cj * this.grid + ci] = v ? 1 : 0;
  }
  blockArea(cx, cz, r) {
    const [ci0, cj0] = this.cellOf(cx - r, cz - r);
    const [ci1, cj1] = this.cellOf(cx + r, cz + r);
    for (let j = cj0; j <= cj1; j++)
      for (let i = ci0; i <= ci1; i++) {
        const [x, z] = this.centerOfCell(i, j);
        if (dist(x, z, cx, cz) < r + 0.6) this.setBlocked(i, j, true);
      }
  }
  unblockArea(cx, cz, r) {
    const [ci0, cj0] = this.cellOf(cx - r, cz - r);
    const [ci1, cj1] = this.cellOf(cx + r, cz + r);
    for (let j = cj0; j <= cj1; j++)
      for (let i = ci0; i <= ci1; i++) {
        const [x, z] = this.centerOfCell(i, j);
        if (dist(x, z, cx, cz) < r + 0.6 && !this.decorCells.has(j * this.grid + i)) this.setBlocked(i, j, false);
      }
  }

  // --- decor (trees, rocks) ---------------------------------------------------
  _scatterDecor() {
    const nz = this.noise;
    const forestCenters = [];
    for (let i = 0; i < 10; i++) {
      forestCenters.push([16 + this.rng() * (this.size - 32), 16 + this.rng() * (this.size - 32)]);
    }
    for (let fx = 4; fx < this.size - 4; fx += 3.1) {
      for (let fz = 4; fz < this.size - 4; fz += 3.1) {
        const jx = fx + (this.rng() - 0.5) * 2.4, jz = fz + (this.rng() - 0.5) * 2.4;
        if (this._inOpenArea(jx, jz, 2.5)) continue;
        let inForest = 0;
        for (const [cx, cz] of forestCenters) {
          if (dist(jx, jz, cx, cz) < 16 + nz(cx, cz) * 6) inForest = 1;
        }
        const edge = Math.min(jx, jz, this.size - jx, this.size - jz);
        if (edge < 9) inForest = 1; // trees along the cliff border
        if (inForest && this.rng() < 0.72) {
          this.treeSpots.push([jx, jz, 0.8 + this.rng() * 0.7]);
        } else if (this.rng() < 0.013) {
          this.rockSpots.push([jx, jz, 0.6 + this.rng() * 1.1]);
        }
      }
    }
    this._buildDecorMeshes();
  }

  _buildDecorMeshes() {
    for (const [x, z] of this.treeSpots) {
      const [ci, cj] = this.cellOf(x, z);
      if (!this.isBlocked(ci, cj)) { this.setBlocked(ci, cj, true); this.decorCells.add(cj * this.grid + ci); }
    }
    for (const [x, z] of this.rockSpots) {
      const [ci, cj] = this.cellOf(x, z);
      if (!this.isBlocked(ci, cj)) { this.setBlocked(ci, cj, true); this.decorCells.add(cj * this.grid + ci); }
    }

    // per-instance transforms are kept so instances can be rescaled (trees
    // shrink as they are chopped) or hidden (fog of war)
    this._treeXf = [];
    this._rockXf = [];

    // Trees: instanced trunk + cone (dark, windswept)
    const treeGeo = new THREE.ConeGeometry(1.6, 4.6, 6);
    treeGeo.translate(0, 3.4, 0);
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.4, 5);
    trunkGeo.translate(0, 1.2, 0);
    const treeMat = new THREE.MeshLambertMaterial({ color: 0x2c3a28 });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3a2c20 });
    const N = this.treeSpots.length;
    const cones = new THREE.InstancedMesh(treeGeo, treeMat, N);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, N);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pv = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) {
      const [x, z, s] = this.treeSpots[i];
      pv.set(x, this.heightAt(x, z) - 0.15, z);
      q.setFromAxisAngle(up, this.rng() * 6.28);
      sc.set(s, s * (0.85 + this.rng() * 0.4), s);
      m.compose(pv, q, sc);
      cones.setMatrixAt(i, m);
      trunks.setMatrixAt(i, m);
      this._treeXf.push({ p: pv.clone(), q: q.clone(), s: sc.clone() });
    }
    cones.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    this.scene.add(cones, trunks);
    this._treeCones = cones;
    this._treeTrunks = trunks;

    // Rocks
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x6a6862 });
    const RN = this.rockSpots.length;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, RN);
    const e = new THREE.Euler();
    for (let i = 0; i < RN; i++) {
      const [x, z, s] = this.rockSpots[i];
      pv.set(x, this.heightAt(x, z) + s * 0.3, z);
      q.setFromEuler(e.set(this.rng() * 0.6, this.rng() * 6.28, this.rng() * 0.6));
      sc.set(s * (0.8 + this.rng() * 0.5), s * 0.8, s * (0.8 + this.rng() * 0.5));
      m.compose(pv, q, sc);
      rocks.setMatrixAt(i, m);
      this._rockXf.push({ p: pv.clone(), q: q.clone(), s: sc.clone() });
    }
    rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(rocks);
    this._rocks = rocks;

    // last fog state per instance (2 = unknown, forces first fog pass to write)
    this._decorShown = new Uint8Array(N + RN).fill(2);
    // per-tree chopping fullness, so fog toggles re-show trees at the right size
    this._treeFull = new Float32Array(N).fill(1);
  }

  // Rescale one tree instance (chopping): frac 0..1 of full size.
  setTreeFullness(i, frac) {
    const xf = this._treeXf[i];
    if (!xf) return;
    frac = Math.max(0.001, frac);
    this._treeFull[i] = frac;
    if (!this._decorShown[i]) return; // hidden by fog — fog pass will apply it
    const m = new THREE.Matrix4();
    const s = xf.s.clone().multiplyScalar(frac);
    m.compose(xf.p, xf.q, s);
    this._treeCones.setMatrixAt(i, m);
    this._treeTrunks.setMatrixAt(i, m);
    this._treeCones.instanceMatrix.needsUpdate = true;
    this._treeTrunks.instanceMatrix.needsUpdate = true;
  }

  // Hide decor in cells the player has never explored (tall trees would poke
  // out of the flat fog overlay otherwise). Diff-based: only changed instances
  // get rewritten.
  updateDecorFog(fog) {
    if (!this._treeCones) return;
    const m = new THREE.Matrix4();
    const zero = new THREE.Vector3(0.0001, 0.0001, 0.0001);
    let dirty = false;
    const setInst = (mesh, i, xf, s) => {
      m.compose(xf.p, xf.q, s);
      mesh.setMatrixAt(i, m);
    };
    // trees: shown when explored, at their current (possibly chopped) fullness
    const N = this._treeXf.length;
    for (let i = 0; i < N; i++) {
      const [x, z] = this.treeSpots[i];
      const show = fog.isExplored(x, z);
      if (this._decorShown[i] === (show ? 1 : 0)) continue;
      this._decorShown[i] = show ? 1 : 0;
      if (show) {
        const s = this._treeXf[i].s.clone().multiplyScalar(this._treeFull[i]);
        setInst(this._treeCones, i, this._treeXf[i], s);
        setInst(this._treeTrunks, i, this._treeXf[i], s);
      } else {
        setInst(this._treeCones, i, this._treeXf[i], zero);
        setInst(this._treeTrunks, i, this._treeXf[i], zero);
      }
      dirty = true;
    }
    // rocks: shown when explored (indices N..N+R)
    for (let i = 0; i < this._rockXf.length; i++) {
      const [x, z] = this.rockSpots[i];
      const show = fog.isExplored(x, z);
      if (this._decorShown[N + i] === (show ? 1 : 0)) continue;
      this._decorShown[N + i] = show ? 1 : 0;
      setInst(this._rocks, i, this._rockXf[i], show ? this._rockXf[i].s : zero);
      dirty = true;
    }
    if (dirty) {
      this._treeCones.instanceMatrix.needsUpdate = true;
      this._treeTrunks.instanceMatrix.needsUpdate = true;
      this._rocks.instanceMatrix.needsUpdate = true;
    }
  }

  // --- A* pathfinding ---------------------------------------------------------
  findPath(sx, sz, tx, tz, maxNodes = 5000) {
    let [tci, tcj] = this.cellOf(tx, tz);
    const [sci, scj] = this.cellOf(sx, sz);
    if (this.isBlocked(tci, tcj)) {
      // nearest unblocked target cell (ring search)
      let best = null, bd = 1e9;
      for (let r = 1; r <= 6 && !best; r++) {
        for (let dj = -r; dj <= r; dj++) {
          for (let di = -r; di <= r; di++) {
            if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
            const i = tci + di, j = tcj + dj;
            if (!this.isBlocked(i, j)) {
              const [x, z] = this.centerOfCell(i, j);
              const dd = dist(x, z, tx, tz);
              if (dd < bd) { bd = dd; best = [i, j]; }
            }
          }
        }
      }
      if (!best) return null;
      tci = best[0]; tcj = best[1];
    }
    if (sci === tci && scj === tcj) return [[tx, tz]];

    const W = this.grid;
    const open = new Heap();
    const gScore = new Float32Array(W * W).fill(Infinity);
    const cameFrom = new Int32Array(W * W).fill(-1);
    const closed = new Uint8Array(W * W);
    const si = scj * W + sci, ti = tcj * W + tci;
    const h = (i, j) => {
      const dx = Math.abs(i - tci), dz = Math.abs(j - tcj);
      return (dx + dz) + 0.414 * Math.min(dx, dz);
    };
    gScore[si] = 0;
    open.push(si, h(sci, scj) * this.cell);
    let expanded = 0;
    const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (open.size) {
      const cur = open.pop();
      if (cur === ti) {
        const path = [];
        let c = cur;
        while (c !== -1 && c !== si) {
          const i = c % W, j = (c / W) | 0;
          path.push(this.centerOfCell(i, j));
          c = cameFrom[c];
        }
        path.reverse();
        path.push([tx, tz]);
        return this._smoothPath(sx, sz, path);
      }
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (++expanded > maxNodes) break;
      const ci = cur % W, cj = (cur / W) | 0;
      for (const [di, dj, cost] of DIRS) {
        const ni = ci + di, nj = cj + dj;
        if (this.isBlocked(ni, nj)) continue;
        if (di && dj && (this.isBlocked(ci + di, cj) || this.isBlocked(ci, cj + dj))) continue;
        const nIdx = nj * W + ni;
        if (closed[nIdx]) continue;
        const g = gScore[cur] + cost * this.cell;
        if (g < gScore[nIdx]) {
          gScore[nIdx] = g;
          cameFrom[nIdx] = cur;
          open.push(nIdx, g + h(ni, nj) * this.cell);
        }
      }
    }
    return null;
  }

  _smoothPath(sx, sz, path) {
    if (path.length <= 2) return path;
    const out = [];
    let ax = sx, az = sz, i = 0;
    while (i < path.length - 1) {
      let j = path.length - 1;
      for (; j > i + 1; j--) {
        if (this._lineClear(ax, az, path[j][0], path[j][1])) break;
      }
      out.push(path[j]);
      ax = path[j][0]; az = path[j][1];
      i = j;
    }
    return out;
  }

  _lineClear(x1, z1, x2, z2) {
    const d = dist(x1, z1, x2, z2);
    const steps = Math.ceil(d / (this.cell * 0.7));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const [ci, cj] = this.cellOf(lerp(x1, x2, t), lerp(z1, z2, t));
      if (this.isBlocked(ci, cj)) return false;
    }
    return true;
  }

  findOpenNear(x, z, r = 6) {
    for (let i = 0; i < 30; i++) {
      const ang = this.rng() * Math.PI * 2;
      const rr = r * (0.35 + this.rng() * 0.65);
      const px = clamp(x + Math.cos(ang) * rr, 4, this.size - 4);
      const pz = clamp(z + Math.sin(ang) * rr, 4, this.size - 4);
      const [ci, cj] = this.cellOf(px, pz);
      if (!this.isBlocked(ci, cj)) return [px, pz];
    }
    return [clamp(x, 4, this.size - 4), clamp(z, 4, this.size - 4)];
  }
}