// ---------------------------------------------------------------------------
// GLB model registry — optional high-detail replacements for the procedural
// low-poly models. Every file under assets/models3d/ is OPTIONAL: if it is
// missing, fails to download, or fails to parse, the entity simply keeps its
// procedural model (graceful fallback — the game never breaks over a 404).
//
// Normalization: each GLB is scaled so a unit's bounding box has the listed
// height (world units) or a building fits its footprint, then grounded at
// y=0 and centered on x/z. The result is a plain THREE.Group compatible with
// buildUnitModel/buildBuildingModel's { group, parts } contract — parts stays
// empty, so _animate's guards skip rig animation and only the subtle GLB bob
// (userData.glbBob) applies.
// ---------------------------------------------------------------------------
import * as THREE from "three";
import { GLTFLoader } from "./vendor/GLTFLoader.js";

// defId -> asset description. height: unit's target bounding-box height.
// footprint: building's target max(x,z) extent. rotY: optional facing fix.
export const GLB_REGISTRY = {
  // --- Ashclan units ---
  vorlag: { kind: "unit", height: 2.9 },
  grub: { kind: "unit", height: 1.7 },
  cutthroat: { kind: "unit", height: 1.8 },
  cutbow: { kind: "unit", height: 1.5 },
  warg: { kind: "unit", height: 2.5 },
  brute: { kind: "unit", height: 2.6 },
  // --- Grey Pale units ---
  morvun: { kind: "unit", height: 2.9 },
  dredger: { kind: "unit", height: 1.7 },
  husk: { kind: "unit", height: 1.7 },
  gravebow: { kind: "unit", height: 1.8 },
  revenant: { kind: "unit", height: 2.2 },
  wailcaller: { kind: "unit", height: 2.0 },
  colossus: { kind: "unit", height: 3.4 },
  // --- neutral creep ---
  valemaw: { kind: "unit", height: 1.5 },
  // --- Ashclan buildings ---
  hall: { kind: "building", footprint: 8.4 },
  lodge: { kind: "building", footprint: 4.4 },
  pit: { kind: "building", footprint: 5.7 },
  cage: { kind: "building", footprint: 5.7 },
  foundry: { kind: "building", footprint: 5.7 },
  tower: { kind: "building", footprint: 4.2 },
  // --- Grey Pale buildings ---
  barrow: { kind: "building", footprint: 8.4 },
  obelisk: { kind: "building", footprint: 4.4 },
  crypt: { kind: "building", footprint: 5.7 },
  ossuary: { kind: "building", footprint: 5.7 },
  spire: { kind: "building", footprint: 4.2 },
};

// Two model versions (owner's decision): the default loads the COMPRESSED GLBs
// from assets/models3d/ (textures resized to 1024 + WebP, ~1-2 MB each).
// Append ?models=hq to the URL for the full-quality originals in
// assets/models3d/big/ (~12-17 MB each).
const HQ = new URLSearchParams(location.search).get("models") === "hq";
const GLB_DIR = HQ ? "assets/models3d/big/" : "assets/models3d/";

const cache = new Map(); // defId -> cloned-and-normalized template Object3D
let loadAttempted = false;

// Kick off downloads. Fire-and-forget: call at boot, do not await.
// onLoaded(defId) fires for each model that arrives — main.js uses it to
// swap meshes on entities that spawned before the download finished.
export function preloadModels3D(onLoaded) {
  if (loadAttempted) return;
  loadAttempted = true;
  const loader = new GLTFLoader();
  for (const [defId, desc] of Object.entries(GLB_REGISTRY)) {
    const url = GLB_DIR + defId + ".glb";
    loader.loadAsync(url).then((gltf) => {
      cache.set(defId, gltf.scene);
      console.info("[qwencraft] GLB model loaded:", defId);
      if (onLoaded) onLoaded(defId);
    }).catch(() => {
      // optional asset — procedural fallback stays in place, silently
      console.info("[qwencraft] no GLB for", defId, "— using procedural model");
    });
  }
}

// clone a cached template, normalize its scale/grounding. Returns a fresh
// Group each call so entities never share mutable transforms.
function instantiate(defId, desc) {
  const src = cache.get(defId);
  if (!src) return null;
  const obj = src.clone(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (!isFinite(box.min.x) || box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const target = desc.kind === "unit" ? desc.height : desc.footprint;
  const extent = desc.kind === "unit" ? Math.max(size.y, 0.01) : Math.max(size.x, size.z, 0.01);
  const s = target / extent;
  obj.scale.multiplyScalar(s);
  // re-measure after scaling, then ground and center
  const box2 = new THREE.Box3().setFromObject(obj);
  const center = box2.getCenter(new THREE.Vector3());
  obj.position.x -= center.x;
  obj.position.z -= center.z;
  obj.position.y -= box2.min.y;
  if (desc.rotY) obj.rotation.y = desc.rotY;
  const g = new THREE.Group();
  g.add(obj);
  g.userData.glb = true;
  if (desc.kind === "unit") g.userData.glbBob = true;
  return { group: g, parts: {} };
}

// Hook points used by entities.js — return null to fall back to procedural.
export function tryUnitModel3D(defId) {
  const desc = GLB_REGISTRY[defId];
  if (!desc || desc.kind !== "unit") return null;
  try { return instantiate(defId, desc); } catch (e) { console.warn("[qwencraft] GLB unit failed:", defId, e); return null; }
}

export function tryBuildingModel3D(defId) {
  const desc = GLB_REGISTRY[defId];
  if (!desc || desc.kind !== "building") return null;
  try { return instantiate(defId, desc); } catch (e) { console.warn("[qwencraft] GLB building failed:", defId, e); return null; }
}