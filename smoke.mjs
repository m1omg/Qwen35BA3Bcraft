// Headless smoke test with REAL mouse/keyboard input: menu flow, box select,
// worker construction menu, full build flow (place → auto-build → resume
// mining), no-selection alert + right-click rescue, overlap rejection,
// training, and the Pale race's build menu. Exits 1 on console/page errors.
import { chromium } from "/tmp/opencode/pw/node_modules/playwright/index.mjs";

const errors = [];
const browser = await chromium.launch({
  executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell",
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE: " + m.text()); });
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

let failures = 0;
function check(name, ok, extra = "") {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (extra ? "  [" + extra + "]" : ""));
  if (!ok) failures++;
}

// project a world point to screen coords inside the page
async function toScreen(x, y, z) {
  return page.evaluate(([x, y, z]) => {
    const G = window.G;
    const v = G.units[0].mesh.position.clone().set(x, y, z);
    v.project(G.cameraObj);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }, [x, y, z]);
}
async function realClick(x, y, button = "left") {
  await page.mouse.move(x, y);
  await page.waitForTimeout(350);          // let frames run (headless FPS is low)
  await page.mouse.down({ button });
  await page.waitForTimeout(60);
  await page.mouse.up({ button });
  await page.waitForTimeout(250);
}

// ---------------------------------------------------------------- boot & menu
await page.goto("http://localhost:8080/index.html", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(800);
check("menu visible", await page.isVisible("#screen-menu"));
await page.click("#btn-new");
await page.waitForTimeout(300);
check("race screen", await page.isVisible("#screen-race"));
await page.click('.race-card[data-race="ash"]');
await page.click("#btn-attack");
await page.waitForFunction(() => window.G && window.G.state === "playing", null, { timeout: 20000 });
await page.waitForTimeout(1500);

const boot = await page.evaluate(() => ({
  cfgProblems: window.G.cfgProblems || ["validateConfig not exposed"],
  buildings: window.G.buildings.filter((b) => b.owner === window.G.me).map((b) => b.defId),
  workers: window.G.units.filter((u) => u.owner === window.G.me && u.def.tags.includes("worker")).length,
  lumber: window.G.me.lumber,
  trees: window.G.trees.length,
  hudWood: document.getElementById("wood-amt").textContent,
}));
check("config validates clean", boot.cfgProblems.length === 0, JSON.stringify(boot.cfgProblems));
check("main building exists", boot.buildings.includes("hall"));
check("6 workers", boot.workers === 6);
check("lumber economy present", boot.lumber === 150 && boot.trees > 100 && boot.hudWood === "150",
  "lumber=" + boot.lumber + " trees=" + boot.trees + " hud=" + boot.hudWood);

// ------------------------------------------- real drag-box select of workers
// center camera on the worker cluster first (a player would just look at them)
await page.evaluate(() => {
  const G = window.G;
  const ws = G.units.filter((u) => u.owner === G.me && u.def.tags.includes("worker"));
  G.camera.tx = ws.reduce((s, u) => s + u.x, 0) / ws.length;
  G.camera.tz = ws.reduce((s, u) => s + u.z, 0) / ws.length;
});
await page.waitForTimeout(600);
const pts = await page.evaluate(() => {
  const G = window.G;
  return G.units.filter((u) => u.owner === G.me && u.def.tags.includes("worker"))
    .map((u) => {
      const v = G.units[0].mesh.position.clone().set(u.x, u.y + 1, u.z);
      v.project(G.cameraObj);
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
    });
});
const minX = Math.min(...pts.map((p) => p.x)) - 60, maxX = Math.max(...pts.map((p) => p.x)) + 60;
const minY = Math.min(...pts.map((p) => p.y)) - 60, maxY = Math.max(...pts.map((p) => p.y)) + 60;
await page.mouse.move(minX, minY);
await page.mouse.down();
await page.mouse.move(maxX, maxY, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(400);
const sel = await page.evaluate(() => ({
  n: window.G.selected.length,
  // box-select grabs workers and (optionally) own buildings caught in the box
  sane: window.G.selected.every((s) => s.kind === "building" || (s.kind === "unit" && s.def.tags.includes("worker"))),
  workers: window.G.selected.filter((s) => s.kind === "unit" && s.def.tags.includes("worker")).length,
}));
check("drag-box selects workers", sel.n >= 2 && sel.sane && sel.workers >= 2, sel.n + " selected, " + sel.workers + " workers");

// --------------------------------------------- worker card → construct menu
const wcard = await page.evaluate(() => ({
  btns: [...document.querySelectorAll("#cmdd-card .cmd-btn")].map((b) => b.querySelector(".cmd-hotkey")?.textContent || "?"),
}));
check("worker card has Construct (B)", wcard.btns.includes("B"), wcard.btns.join(","));
await page.keyboard.press("b");
await page.waitForTimeout(350);
const menu = await page.evaluate(() => ({
  name: document.getElementById("sel-name").textContent,
  count: document.querySelectorAll("#cmdd-card .cmd-btn").length,
}));
check("construct menu lists 5 ash buildings + back", menu.count === 6 && menu.name === "Construct", JSON.stringify(menu));

// ------------------------------- full WC3 flow: place lodge, workers build it
// (give the test player lumber so costs are payable)
await page.evaluate(() => { window.G.me.lumber = 500; });
// click the first menu button (Ash Totem / lodge) with a real mouse
const btn0 = await page.evaluate(() => {
  const r = document.querySelectorAll("#cmdd-card .cmd-btn")[0].getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await realClick(btn0.x, btn0.y);
const inMode = await page.evaluate(() => !!window.G.ui.buildMode);
check("build mode entered from menu click", inMode);

// find a placeable spot on screen near base
const spot = await page.evaluate(() => {
  const G = window.G;
  const anchors = G.world.baseAnchors[0];
  const out = [];
  for (const [x, z] of anchors) {
    if (G.ui.canPlaceAt(x, z, G.ui.buildMode.def)) out.push({ x, z });
  }
  return out;
});
check("placeable anchors exist", spot.length > 0, spot.length + " found");
let placedAt = null;
for (const s of spot) {
  const sp = await toScreen(s.x, 0, s.z);
  if (sp.x > 120 && sp.x < 1000 && sp.y > 90 && sp.y < 560) { placedAt = { ...s, sx: sp.x, sy: sp.y }; break; }
}
check("anchor visible on screen", !!placedAt, JSON.stringify(placedAt));
await realClick(placedAt.sx, placedAt.sy);
const afterPlace = await page.evaluate(() => {
  const G = window.G;
  const b = G.buildings.find((x) => x.defId === "lodge");
  return {
    placed: !!b,
    builders: G.units.filter((u) => u.order && u.order.t === "build" && u.order.building === b).length,
    selectedWorkers: G.selected.filter((u) => u.kind === "unit" && u.def.tags.includes("worker")).length,
  };
});
check("lodge placed", afterPlace.placed);
check("ALL selected workers assigned as builders", afterPlace.builders === afterPlace.selectedWorkers && afterPlace.builders > 0,
  afterPlace.builders + "/" + afterPlace.selectedWorkers);

// teleport builders next to the site (skip the walk — headless time is slow),
// then the lodge must complete on its own
await page.evaluate(() => {
  const G = window.G;
  const b = G.buildings.find((x) => x.defId === "lodge");
  let i = 0;
  for (const u of G.units) {
    if (u.order && u.order.t === "build" && u.order.building === b) {
      const a = (i / 6) * Math.PI * 2;
      u.x = b.x + Math.cos(a) * 3; u.z = b.z + Math.sin(a) * 3;
      u.path = null; u.repathT = 0;
      i++;
    }
  }
});
await page.waitForFunction(() => {
  const b = window.G.buildings.find((x) => x.defId === "lodge");
  return b && b.complete;
}, null, { timeout: 40000 });
check("lodge completes WITHOUT right-click", true);
await page.waitForTimeout(1500);
const resumed = await page.evaluate(() =>
  window.G.units.filter((u) => u.owner === window.G.me && u.def.tags.includes("worker") && u.order.t === "harvest").length);
check("builders resume mining after completion", resumed >= 1, resumed + " harvesting");

// ------- placement is a WORKER action: no workers selected → refused + alert
await page.evaluate(() => { window.G.selected.length = 0; window.G.ui.onSelectionChanged(); });
await page.evaluate(() => window.G.ui.enterBuildMode("pit"));
const pitSpot = await page.evaluate(() => {
  const G = window.G;
  for (const [x, z] of G.world.baseAnchors[0]) {
    if (G.ui.canPlaceAt(x, z, G.ui.buildMode.def)) return { x, z };
  }
  return null;
});
const pitScreen = await toScreen(pitSpot.x, 0, pitSpot.z);
await realClick(pitScreen.x, pitScreen.y);
const noSel = await page.evaluate(() => {
  const G = window.G;
  return {
    placed: !!G.buildings.find((x) => x.defId === "pit"),
    stillInMode: !!G.ui.buildMode,
    alertShown: document.getElementById("alert-box").textContent.includes("worker's job"),
  };
});
check("placement REFUSED with no workers (worker action)", !noSel.placed);
check("refusal keeps build mode + warns", noSel.stillInMode && noSel.alertShown, JSON.stringify(noSel));

// ---- one worker starts it, abandons mid-build, another worker is assigned --
const oneWorker = await page.evaluate(() => {
  const G = window.G;
  G.ui.exitBuildMode();
  G.selected.length = 0;
  const w = G.units.find((u) => u.owner === G.me && u.def.tags.includes("worker") && !u.dead);
  G.selected.push(w);
  G.ui.onSelectionChanged();
  G.ui.enterBuildMode("pit");
  return true;
});
const pitSpot2 = await page.evaluate(() => {
  const G = window.G;
  for (const [x, z] of G.world.baseAnchors[0]) {
    if (G.ui.canPlaceAt(x, z, G.ui.buildMode.def)) return { x, z };
  }
  return null;
});
const pitScreen2 = await toScreen(pitSpot2.x, 0, pitSpot2.z);
await realClick(pitScreen2.x, pitScreen2.y);
const oneBuilt = await page.evaluate(() => {
  const G = window.G;
  const b = G.buildings.find((x) => x.defId === "pit");
  return { placed: !!b, builders: b ? G.units.filter((u) => u.order.t === "build" && u.order.building === b).length : 0 };
});
check("single worker can start construction", oneBuilt.placed && oneBuilt.builders === 1, JSON.stringify(oneBuilt));

// abandon: the builder gets a move order far away → scaffold stays incomplete
await page.evaluate(() => {
  const G = window.G;
  const b = G.buildings.find((x) => x.defId === "pit");
  for (const u of G.units) if (u.order.t === "build" && u.order.building === b) u.giveOrder({ t: "move", x: b.x + 30, z: b.z + 30 });
});
await page.waitForTimeout(1200);
const abandoned = await page.evaluate(() => {
  const G = window.G;
  const b = G.buildings.find((x) => x.defId === "pit");
  return { complete: b.complete, progress: b.progress, anyBuilder: G.units.some((u) => u.order.t === "build" && u.order.building === b) };
});
check("abandoned scaffold stays incomplete", !abandoned.complete && !abandoned.anyBuilder, JSON.stringify(abandoned));

// rescue: select ALL workers, real right-click on the scaffold
await page.evaluate(() => {
  const G = window.G;
  G.selected.length = 0;
  for (const u of G.units) if (u.owner === G.me && u.def.tags.includes("worker") && !u.dead) G.selected.push(u);
  G.ui.onSelectionChanged();
});
const pitB = await page.evaluate(() => { const b = window.G.buildings.find((x) => x.defId === "pit"); return { x: b.x, y: b.y, z: b.z }; });
const pitScr2 = await toScreen(pitB.x, pitB.y + 0.5, pitB.z);
await realClick(pitScr2.x, pitScr2.y, "right");
const rescued = await page.evaluate(() => {
  const G = window.G;
  const b = G.buildings.find((x) => x.defId === "pit");
  return G.units.filter((u) => u.order.t === "build" && u.order.building === b).length;
});
check("right-click assigns workers to unfinished scaffold", rescued >= 1, rescued + " builders");

// ---------------------------------------------------- overlap rejection
const overlap = await page.evaluate(() => {
  const G = window.G;
  const lodge = G.buildings.find((x) => x.defId === "lodge");
  const hall = G.buildings.find((x) => x.defId === "hall");
  const onLodge = G.ui.canPlaceAt(lodge.x, lodge.z, G.BUILDINGS ? G.BUILDINGS.lodge : { r: 2 });
  const onHall = G.ui.canPlaceAt(hall.x, hall.z, { r: 2 });
  // also try to actually confirm a build right on top of the lodge
  G.ui.enterBuildMode("lodge");
  G.ui.buildMode.x = lodge.x; G.ui.buildMode.z = lodge.z;
  G.ui.updateGhost(lodge.x, lodge.z);
  const before = G.buildings.filter((b) => b.defId === "lodge").length;
  G.ui.confirmBuild();
  const after = G.buildings.filter((b) => b.defId === "lodge").length;
  G.ui.exitBuildMode();
  return { onLodge, onHall, refused: before === after };
});
check("cannot place on existing building", overlap.onLodge === false && overlap.onHall === false);
check("confirmBuild refuses overlapping spot", overlap.refused);

// ------------------------------------------------------------- training
await page.evaluate(() => {
  const G = window.G;
  G.selected.length = 0;
  G.selected.push(G.buildings.find((b) => b.defId === "hall"));
  G.ui.onSelectionChanged();
});
await page.keyboard.press("w");   // train Grub (2nd button on the hall card)
await page.waitForTimeout(300);
const queued = await page.evaluate(() => {
  const G = window.G;
  const hall = G.buildings.find((b) => b.defId === "hall");
  return { q: hall.queue.length, supplyBefore: G.me.supplyUsed };
});
check("grub queued from hall card (W)", queued.q === 1);
await page.evaluate(() => { window.G.buildings.find((b) => b.defId === "hall").queue[0].t = 6.8; });
// NOTE: starting workers are grubs too — wait for the queue to drain AND the
// supply to tick up, which only the *spawned* grub can do
await page.waitForFunction((wantSupply) => {
  const G = window.G;
  const hall = G.buildings.find((b) => b.defId === "hall");
  return hall.queue.length === 0 && G.me.supplyUsed === wantSupply;
}, queued.supplyBefore + 1, { timeout: 15000 });
const trained = await page.evaluate(() => ({ supply: window.G.me.supplyUsed, cap: window.G.me.supplyCap }));
check("grub spawned, supply updated", trained.supply === queued.supplyBefore + 1, trained.supply + "/" + trained.cap);

// hall card must NOT offer construction anymore
const hallCard = await page.evaluate(() => {
  const G = window.G;
  G.selected.length = 0;
  G.selected.push(G.buildings.find((b) => b.defId === "hall"));
  G.ui.onSelectionChanged();
  return [...document.querySelectorAll("#cmdd-card .cmd-btn .cmd-hotkey")].map((e) => e.textContent);
});
check("hall card has no Construct button", !hallCard.includes("B"), hallCard.join(","));

// ---- lumber gates training (canTrain reports why)
const lum = await page.evaluate(() => {
  const G = window.G;
  const hall = G.buildings.find((b) => b.defId === "hall" && b.owner === G.me && b.complete);
  const gold0 = G.me.gold, lum0 = G.me.lumber;
  G.me.gold = 2000; G.me.lumber = 10;
  const poor = hall.canTrain("cutthroat"); // needs 40 lumber
  G.me.lumber = 200;
  const rich = hall.canTrain("cutthroat");
  G.me.gold = gold0; G.me.lumber = lum0;
  return { poor: poor.why, rich: rich.ok || rich.why };
});
check("training blocked without lumber", lum.poor === "lumber", lum.poor);
check("training ok with lumber", lum.rich !== "lumber", lum.rich);

// ---- right-click a tree → workers chop it (lumber economy)
const chop = await page.evaluate(() => {
  const G = window.G;
  const w = G.units.find((u) => u.owner === G.me && u.def.tags.includes("worker") && !u.dead && u.order.t === "idle");
  if (!w) return { skipped: true };
  const tree = G.trees.find((t) => !t.dead && t.amount > 0);
  w.tree = tree;
  w.giveOrder({ t: "chop", phase: "toTree" });
  return { order: w.order.t, amount: tree.amount };
});
check("chop order accepted", chop.skipped || chop.order === "chop", JSON.stringify(chop));

// ---- fog hides unexplored decor
const fog = await page.evaluate(() => {
  const G = window.G;
  const [bx, bz] = G.world.bases[0];
  let far = -1;
  for (let i = 0; i < G.trees.length; i++) {
    const t = G.trees[i];
    if (Math.hypot(t.x - bx, t.z - bz) > 70) { far = i; break; }
  }
  return { far, shown: far >= 0 ? G.world._decorShown[far] : null };
});
check("unexplored tree hidden by fog", fog.far < 0 || fog.shown === 0, JSON.stringify(fog));

// ------------------------------------------------- edge scrolling (real mouse)
// WC3-style: all 4 edges + 4 corners pan the map, even with the cursor over
// HUD panels at the very window edge; screen-relative direction holds after
// camera rotation; stops when the pointer leaves the window; suppressed while
// a drag-select box is being drawn.
const VP = page.viewportSize();
const CX = Math.floor(VP.width / 2), CY = Math.floor(VP.height / 2);
const EDGE = 2;                                   // px from window edge (inside 18px band)
const camXY = () => page.evaluate(() => ({ tx: window.G.camera.tx, tz: window.G.camera.tz, yaw: window.G.camera.yaw }));

// park the camera mid-map, hold the cursor at (mx,my), then decompose the
// world movement into screen-space components and assert the direction
async function edgePan(label, mx, my, expRight, expFwd) {
  await page.evaluate(() => { window.G.camera.tx = 96; window.G.camera.tz = 96; });
  const b = await camXY();
  await page.mouse.move(mx, my);
  await page.waitForTimeout(500);
  const a = await camXY();
  await page.mouse.move(CX, CY);                  // back to center → pan stops
  await page.waitForTimeout(120);
  const dx = a.tx - b.tx, dz = a.tz - b.tz;
  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  const right = dx * cos - dz * sin;              // · screen right = (cos, -sin)
  const fwd = -dx * sin - dz * cos;               // · screen up/forward = (-sin, -cos)
  const ok = (v, e) => e === 0 ? Math.abs(v) < 0.2 : Math.sign(v) === e && Math.abs(v) > 0.3;
  check(label, ok(right, expRight) && ok(fwd, expFwd),
    `right=${right.toFixed(2)} fwd=${fwd.toFixed(2)} yaw=${b.yaw.toFixed(2)}`);
}

// the bottom bar is full-width HUD (bottom 178px) — prove the bottom-edge
// test point really sits over a HUD element, not the canvas
const hudAtBottom = await page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  return !!el && el.id !== "game-canvas";
}, [CX, VP.height - EDGE]);
check("bottom edge cursor is over HUD (not canvas)", hudAtBottom);

await edgePan("edge: top pans up", CX, EDGE, 0, +1);
await edgePan("edge: bottom pans down (over HUD)", CX, VP.height - EDGE, 0, -1);
await edgePan("edge: left pans left", EDGE, CY, -1, 0);
await edgePan("edge: right pans right", VP.width - EDGE, CY, +1, 0);
await edgePan("edge: top-left corner", EDGE, EDGE, -1, +1);
await edgePan("edge: top-right corner", VP.width - EDGE, EDGE, +1, +1);
await edgePan("edge: bottom-left corner (over HUD)", EDGE, VP.height - EDGE, -1, -1);
await edgePan("edge: bottom-right corner (over HUD)", VP.width - EDGE, VP.height - EDGE, +1, -1);

// rotated camera (Q/E only changes yaw) — must stay screen-relative
await page.evaluate(() => { window.G.camera.yaw = 2.35; });
await edgePan("edge rotated 135°: top pans up", CX, EDGE, 0, +1);
await edgePan("edge rotated 135°: right pans right", VP.width - EDGE, CY, +1, 0);
await edgePan("edge rotated 135°: bottom-left corner", EDGE, VP.height - EDGE, -1, -1);
await page.evaluate(() => { window.G.camera.yaw = 0; });

// pointer leaves the window → panning stops (blur simulates leaving; no
// mousemove fires while outside, overWindow stays false)
await page.mouse.move(EDGE, CY);
await page.waitForTimeout(300);
await page.evaluate(() => window.dispatchEvent(new Event("blur")));
const lb = await camXY();
await page.waitForTimeout(400);                   // cursor parked at the edge
const la = await camXY();
check("edge scroll stops when pointer leaves window",
  Math.hypot(la.tx - lb.tx, la.tz - lb.tz) < 0.2,
  `moved=${Math.hypot(la.tx - lb.tx, la.tz - lb.tz).toFixed(3)}`);

// drag-select suppresses edge panning
await page.evaluate(() => { window.G.camera.tx = 96; window.G.camera.tz = 96; });
const db = await camXY();
await page.mouse.move(CX, CY);
await page.mouse.down();
await page.mouse.move(EDGE, CY - 120, { steps: 6 });   // drag to the left edge
await page.waitForTimeout(450);
const da = await camXY();
await page.mouse.up();
await page.mouse.move(CX, CY);
check("no edge pan while drag-selecting",
  Math.hypot(da.tx - db.tx, da.tz - db.tz) < 0.2,
  `moved=${Math.hypot(da.tx - db.tx, da.tz - db.tz).toFixed(3)}`);

// ------------------------------------------------------- Pale race sanity
await page.goto("http://localhost:8080/index.html?race=pale&diff=0", { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.G && window.G.state === "playing", null, { timeout: 20000 });
await page.waitForTimeout(1200);
const pale = await page.evaluate(() => {
  const G = window.G;
  G.selected.length = 0;
  for (const u of G.units) if (u.owner === G.me && u.def.tags.includes("worker")) G.selected.push(u);
  G.ui.onSelectionChanged();
  G.ui.hotkeyBuild();
  return {
    cfg: (G.cfgProblems || []).length,
    menuCount: document.querySelectorAll("#cmdd-card .cmd-btn").length,
    name: document.getElementById("sel-name").textContent,
  };
});
check("pale: config clean", pale.cfg === 0);
check("pale: construct menu lists 4 buildings + back", pale.menuCount === 5 && pale.name === "Construct", JSON.stringify(pale));

// ---------------------------------------------------------------- verdict
await page.waitForTimeout(3000);   // let the sim run a bit with everything loaded
const realErrors = errors.filter((e) => !e.includes("404"));
check("no console/page errors", realErrors.length === 0, realErrors.slice(0, 5).join(" | "));
await page.screenshot({ path: "/tmp/opencode/qwencraft_smoke.png" });
await browser.close();
console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL CHECKS PASSED");
process.exit(failures || realErrors.length ? 1 : 0);