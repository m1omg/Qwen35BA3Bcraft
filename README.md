# Qwencraft — War for the Ashen Vale

A browser-based real-time strategy game in the spirit of classic medieval RTS games,
with two original factions fighting over a gold-rich valley. Everything — 3D models,
terrain, sounds, icons — is generated procedurally in code; the title art, crests,
hero portraits and music tracks are AI-generated originals. No copyrighted assets.

## Run it

```bash
./start.sh          # or: npm start  (python3 -m http.server 8080)
```

Then open **http://localhost:8080** in any modern browser (Chrome/Firefox/Edge/Safari).
No build step, no dependencies to install — Three.js is vendored locally.

## The factions

### The Ashclan *(savage orc horde — Tolkien-savage, not space-orc)*
Iron, hunger, and the pack. Fast melee-heavy warbands, warg cavalry, cave-troll
brutes. The AI plays them aggressively: small, early, relentless waves.

| Unit | Role |
|---|---|
| Grub | Worker (gold, buildings) |
| Cutthroat | Melee raider |
| Cutbow | Goblin skirmisher (arrows) |
| Warg Rider | Fast cavalry |
| Rockhide Brute | Heavy troll, splash damage |
| **Vorlag the Cleaver** | Hero — *Blood Rage* (+40% dmg, +30% speed) |

Buildings: Great Hall · Ash Totem (supply) · Blood Pit · Warg Cage · Iron Foundry · Watchtower.

### The Grey Pale *(tragic undying — WC3-undead morality, lighter grey shade)*
Not cackling evil: souls greyed by grief that cannot let go. Slow, patient,
expendable — and they **raise the dead**, of either side. The AI turtles, macros
hard, and advances with big slow pushes.

| Unit | Role |
|---|---|
| Dredger | Worker (bone shovel) |
| Husk | Animated remains (melee) |
| Grave Bowman | Ranged (bone arrows) |
| Revenant | Heavy knight, regenerates |
| Wail Caller | Support caster — *Curse* (−30% dmg, −40% speed) |
| Ossuar Colossus | Towering bone horror |
| **Morvun, the Grey Baron** | Hero — *Death Coil* (95 dmg / heals Pale 90) + *Raise Dead* (any corpse → Husk +20% HP) |

Buildings: Barrow Mound · Wailing Obelisk (supply) · Bone Crypt · Ossuary · Grave Spire.

## Features (the classic RTS checklist)

- **Fog of war** — black unexplored, dimmed explored, live vision per unit/building; the AI is *honest*: it only strikes where its own scouts have been.
- **Economy** — worker harvest loops, gold mines deplete, supply caps from structures.
- **Base building** — placement ghosts with validity checks, worker construction, production queues with cancel/refund, rally points.
- **Heroes** — XP, 10 levels, mana, abilities with cooldowns, 25s respawn at the main hall.
- **Combat** — attack-move, hold position, formation moves, armor (−6%/pt), splash, tower auto-attack, creep camps ("Vale Maws") to test your army against.
- **UI** — minimap with click-to-jump, command card with hotkeys, tooltips, selection boxes, control groups, alerts ("your building under attack"), pause, victory/defeat screens, three difficulty levels.
- **Audio** — fully procedural WebAudio SFX; menu/battle music tracks with a procedural fallback score.

## Controls

| Input | Action |
|---|---|
| Left-drag | Box-select your units |
| Right-click | Move / attack / harvest / repair-build / set rally |
| **A** + click | Attack-move |
| **S** / **H** | Stop / Hold position |
| **B** | Construction menu (with a building selected) |
| **Q W E R T Y** | Command-card buttons |
| **Ctrl+1–5** | Assign control group · number selects · double-tap views |
| Arrow keys / mouse at screen edges | Scroll camera |
| Mouse wheel | Zoom · middle-drag or hold Q/E… rotate |
| **Esc** | Cancel placement / pause |
| **P** | Pause |

## Tech

- **Engine:** Three.js r160 (vendored, `js/vendor/`), vanilla ES modules, no framework.
- **World:** 192×192 procedural heightmap, painted ground texture, instanced forest,
  A* pathfinding on a blocked-cell grid with path smoothing.
- **AI:** difficulty-scaled economy/boom timing, race-flavored build orders and wave
  tactics, hero micro (Blood Rage in melee, Death Coil snipes, Raise Dead on corpses,
  retreats when hurt) — all through the same honest fog the player sees.
- **Rendering:** all unit/building models are procedural low-poly primitive kits with
  walk/attack animations, blob shadows, HP-bar sprites.

## Project layout

```
index.html          entry page + menus
css/style.css       WC3-style stone & gold UI
js/config.js        all balance data (units, buildings, abilities, difficulties)
js/world.js         terrain, texture painting, pathfinding, anchors
js/entities.js      Unit/Building/Mine/Corpse, models, projectiles, damage
js/fog.js           per-player fog of war layers
js/minimap.js       minimap rendering
js/ui.js            HUD, command card, build ghosts, menus
js/input.js         camera, selection, commands, hotkeys
js/ai.js            enemy controller
js/audio.js         procedural SFX + music
js/main.js          bootstrap & game loop
assets/ audio/      generated art & music (all optional — graceful fallbacks)
smoke.mjs           headless Playwright smoke test
```

*All names, lore, art and audio are original works. Any resemblance to living
characters is coincidental; the dead, fortunately, have no copyright.*