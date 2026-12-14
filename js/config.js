// ---------------------------------------------------------------------------
// Qwencraft — game data & balance
//
// Two races:
//  THE ASHCLAN  — savage orc warbands in the old style: no honor codes, no
//                 shamans' chants, just hunger, iron and beasts. Fast, brutal,
//                 melee-heavy, and their warlords attack early and often.
//  THE GREY PALE— the undying. Not cackling evil: souls greyed by grief who
//                 cannot let go of the world. Pale bone and cold blue flame.
//                 Slow, patient, expendable — and they raise the fallen (of
//                 either side) back to the fight.
// ---------------------------------------------------------------------------

export const WORLD = { size: 192, cell: 2, grid: 96 };

export const DIFFS = [
  { name: "Squire",  incomeMul: 1.00, waveBase: 4, waveStep: 2, think: 1.5, aggro: 0.8, heroDelay: 150 },
  { name: "Warlord", incomeMul: 1.15, waveBase: 6, waveStep: 2, think: 1.0, aggro: 1.0, heroDelay: 100 },
  { name: "Butcher", incomeMul: 1.30, waveBase: 8, waveStep: 3, think: 0.7, aggro: 1.25, heroDelay: 70 },
];

export const RACES = {
  ash: {
    id: "ash",
    name: "The Ashclan",
    tagline: "Iron, hunger, and the pack.",
    desc: "Savage orc warbands of the ember valleys. They keep no code and chant no prayers — they raid, they breed, and they send in wave after wave. Quick blades, faster wolves, and trolls that hit like rockfalls. Their warlords lead from the front, screaming.",
    color: "#c9702e",
    crest: "assets/crest_ash.png",
    music: "audio/battle.mp3",
    // structures workers (and only workers) can raise
    builds: ["lodge", "pit", "cage", "foundry", "tower"],
  },
  pale: {
    id: "pale",
    name: "The Grey Pale",
    tagline: "What grief refuses to rot.",
    desc: "The undying march of the barrow fields — pale, patient, and sorrowful. They do not hate the living; they simply cannot let go. Their dead rise again beside them, and every fallen soldier of either side may yet stand and fight. Slow to strike, impossible to stop.",
    color: "#9fb4c7",
    crest: "assets/crest_pale.png",
    music: "audio/battle.mp3",
    // structures workers (and only workers) can raise
    builds: ["obelisk", "crypt", "ossuary", "spire"],
  },
};

// --- Units ----------------------------------------------------------------
// range: center-to-center distance. speed: world units / sec.
export const UNITS = {
  // ---- Ashclan ----
  grub: {
    id: "grub", race: "ash", name: "Grub", kindLabel: "Worker",
    desc: "A snagaling scavenger. Hauls gold from mines and raises buildings. Tooth and nail, it does both.",
    cost: 55, time: 7, supply: 1, hp: 55, dmg: 5, range: 2.4, cd: 1.5,
    speed: 4.4, vision: 5, armor: 0, tags: ["worker"],
    train: "hall", icon: "pick", carry: 8, mineTime: 1.35,
  },
  cutthroat: {
    id: "cutthroat", race: "ash", name: "Cutthroat", kindLabel: "Melee",
    desc: "The backbone of every warband: a scarred raider with a notched axe and nothing left to lose.",
    cost: 115, lumber: 40, time: 16, supply: 1, hp: 240, dmg: 13, range: 2.6, cd: 1.35,
    speed: 4.6, vision: 6, armor: 0, tags: ["melee"],
    train: "pit", icon: "axe",
  },
  cutbow: {
    id: "cutbow", race: "ash", name: "Cutbow", kindLabel: "Ranged",
    desc: "Goblin skirmishers who loose barbed arrows before the blades even clash.",
    cost: 100, lumber: 35, time: 14, supply: 1, hp: 150, dmg: 11, range: 22, cd: 1.6,
    speed: 4.6, vision: 7, armor: 0, tags: ["ranged"],
    train: "pit", icon: "bow", proj: "arrow",
  },
  warg: {
    id: "warg", race: "ash", name: "Warg Rider", kindLabel: "Cavalry",
    desc: "Raider mounted on a half-starved warg. Gets there first, arrives screaming.",
    cost: 195, lumber: 70, time: 24, supply: 2, hp: 310, dmg: 17, range: 2.6, cd: 1.2,
    speed: 7.2, vision: 6, armor: 0, tags: ["melee", "cavalry"],
    train: "cage", icon: "wolf",
  },
  brute: {
    id: "brute", race: "ash", name: "Rockhide Brute", kindLabel: "Heavy Melee",
    desc: "A cave troll in iron plate. Its club does not so much hit the line as delete it.",
    cost: 390, lumber: 130, time: 34, supply: 3, hp: 880, dmg: 38, range: 2.9, cd: 1.9,
    speed: 3.1, vision: 6, armor: 2, tags: ["melee", "heavy"],
    train: "foundry", icon: "brute", splash: { r: 3.2, f: 0.35 },
  },
  vorlag: {
    id: "vorlag", race: "ash", name: "Vorlag the Cleaver", kindLabel: "Hero",
    desc: "Warlord of the Ashclan. Bolts of iron crammed into his jaw, a cleaver heavier than a grub is tall. He leads from the front, and his rage makes him faster.",
    cost: 425, lumber: 150, time: 26, supply: 0, hp: 620, dmg: 31, range: 2.7, cd: 1.3,
    speed: 4.9, vision: 8, armor: 1, tags: ["hero", "melee"],
    train: "hall", icon: "vorlag", portrait: "assets/portrait_vorlag.png",
    abilities: ["bloodrage"], cleave: { r: 2.8, f: 0.35 }, regen: 1.4, respawn: 25,
  },

  // ---- Grey Pale ----
  dredger: {
    id: "dredger", race: "pale", name: "Dredger", kindLabel: "Worker",
    desc: "A patient skeleton with a bone shovel. It has dug graves longer than kingdoms; gold is just more dirt.",
    cost: 55, time: 7, supply: 1, hp: 55, dmg: 5, range: 2.4, cd: 1.5,
    speed: 4.4, vision: 5, armor: 0, tags: ["worker"],
    train: "barrow", icon: "shovel", carry: 8, mineTime: 1.35,
  },
  husk: {
    id: "husk", race: "pale", name: "Husk", kindLabel: "Melee",
    desc: "What remains, animated. It feels no pain and keeps no formation. It simply arrives.",
    cost: 90, lumber: 30, time: 12, supply: 1, hp: 205, dmg: 11, range: 2.5, cd: 1.45,
    speed: 3.7, vision: 6, armor: 0, tags: ["melee"],
    train: "crypt", icon: "husk",
  },
  gravebow: {
    id: "gravebow", race: "pale", name: "Grave Bowman", kindLabel: "Ranged",
    desc: "An archer who missed his own burial. Loos splintered bones from a bow strung with grave-silk.",
    cost: 105, lumber: 35, time: 14, supply: 1, hp: 145, dmg: 12, range: 24, cd: 1.6,
    speed: 4.3, vision: 7, armor: 0, tags: ["ranged"],
    train: "crypt", icon: "bow", proj: "bone",
  },
  revenant: {
    id: "revenant", race: "pale", name: "Revenant", kindLabel: "Heavy Melee",
    desc: "A knight who refused the grave. Rust-colored plate, a sword still oiled out of habit, and a slow, unhurried hate.",
    cost: 255, lumber: 90, time: 24, supply: 2, hp: 440, dmg: 24, range: 2.6, cd: 1.5,
    speed: 4.1, vision: 6, armor: 2, tags: ["melee", "heavy"],
    train: "ossuary", icon: "revenant", regen: 2.5,
  },
  wailcaller: {
    id: "wailcaller", race: "pale", name: "Wail Caller", kindLabel: "Support Caster",
    desc: "A ghost that remembers being something else. Its curse drains the will to fight from enemies — and, some say, a little of its own memory with each casting.",
    cost: 215, lumber: 75, time: 22, supply: 1, hp: 185, mana: 300, manaRegen: 0.8, dmg: 8, range: 18, cd: 1.7,
    speed: 4.3, vision: 7, armor: 0, tags: ["ranged", "caster"],
    train: "ossuary", icon: "wail", abilities: ["curse"], proj: "wisp",
  },
  colossus: {
    id: "colossus", race: "pale", name: "Ossuar Colossus", kindLabel: "Heavy Melee",
    desc: "A hundred skeletons fused into one towering horror by necromantic grief. It remembers being a army, and it is very, very sad about it.",
    cost: 430, lumber: 140, time: 36, supply: 3, hp: 980, dmg: 35, range: 2.9, cd: 2.0,
    speed: 3.0, vision: 6, armor: 3, tags: ["melee", "heavy"],
    train: "ossuary", icon: "colossus",
  },
  morvun: {
    id: "morvun", race: "pale", name: "Morvun, the Grey Baron", kindLabel: "Hero",
    desc: "The oldest sorrow of the Pale: a baron who died keeping a border he no longer exists to defend. He raises the fallen of either banner, because the dead, he says, never chose sides while living.",
    cost: 425, lumber: 150, time: 26, supply: 0, hp: 660, mana: 400, manaRegen: 0.9, dmg: 28, range: 2.7, cd: 1.35,
    speed: 4.7, vision: 8, armor: 1, tags: ["hero"],
    train: "barrow", icon: "morvun", portrait: "assets/portrait_morvun.png",
    abilities: ["deathcoil", "raisd"], regen: 1.2, respawn: 25,
  },

  // ---- Neutral creeps ----
  valemaw: {
    id: "valemaw", race: "neutral", name: "Vale Maw", kindLabel: "Creep",
    desc: "A starved thing with too many jaws. It guards the rich ground and attacks anything that walks over it.",
    hp: 175, dmg: 13, range: 2.6, cd: 1.4, speed: 4.6, vision: 7, armor: 0,
    tags: ["melee", "creep"], xp: 20, aggro: 8, leash: 15,
  },
};

// --- Buildings -------------------------------------------------------------
// r: footprint half-size in world units (cells blocked around placement).
export const BUILDINGS = {
  // ---- Ashclan ----
  hall: {
    id: "hall", race: "ash", name: "Great Hall", main: true,
    desc: "The warband's heart: where grubs are hatched, heroes called, and the horn sounds the last charge.",
    cost: 650, time: 45, hp: 1300, armor: 4, supply: 8, r: 3.2, vision: 7,
    trains: ["grub"], hero: "vorlag",
    icon: "hall_ash",
  },
  lodge: {
    id: "lodge", race: "ash", name: "Ash Totem",
    desc: "A screaming totem of scrap and bone. Crowds the hall with more raiders than it can feed — but feeds them anyway.",
    cost: 100, lumber: 40, time: 18, hp: 420, armor: 1, supply: 6, r: 2.0, vision: 5,
    icon: "lodge_ash",
  },
  pit: {
    id: "pit", race: "ash", name: "Blood Pit",
    desc: "A fought-over mud bowl where cutthroats and cutbows are drilled with whatever is nearest.",
    cost: 190, lumber: 60, time: 30, hp: 950, armor: 2, r: 2.6, vision: 6,
    trains: ["cutthroat", "cutbow"], icon: "pit_ash",
  },
  cage: {
    id: "cage", race: "ash", name: "Warg Cage",
    desc: "Half-starved wargs are kept here until they are too angry to refuse a rider.",
    cost: 240, lumber: 80, time: 32, hp: 900, armor: 2, r: 2.6, vision: 6,
    trains: ["warg"], icon: "cage_ash",
  },
  foundry: {
    id: "foundry", race: "ash", name: "Iron Foundry",
    desc: "Slag, sweat and screaming metal. Trolls are plate-armored here, one rivet at a time, mostly by force.",
    cost: 310, lumber: 100, time: 38, hp: 1000, armor: 3, r: 2.6, vision: 6,
    trains: ["brute"], icon: "foundry_ash",
  },
  tower: {
    id: "tower", race: "ash", name: "Watchtower",
    desc: "A spiked tower. Cutbow snipe from the top; the rest of the warband pretends it was always the plan.",
    cost: 175, lumber: 60, time: 26, hp: 550, armor: 3, r: 1.9, vision: 9,
    attack: { dmg: 21, range: 26, cd: 1.3 }, trains: [], icon: "tower_ash",
  },

  // ---- Grey Pale ----
  barrow: {
    id: "barrow", race: "pale", name: "Barrow Mound", main: true,
    desc: "A hill of gray earth over older things. Dredgers are dug out of it, and the Grey Baron answers its horn.",
    cost: 650, time: 45, hp: 1300, armor: 4, supply: 8, r: 3.2, vision: 7,
    trains: ["dredger"], hero: "morvun",
    icon: "hall_pale",
  },
  obelisk: {
    id: "obelisk", race: "pale", name: "Wailing Obelisk",
    desc: "A stone that hums with every name the Pale have forgotten. The forgotten, it turns out, make excellent soldiers.",
    cost: 100, lumber: 40, time: 18, hp: 420, armor: 1, supply: 6, r: 2.0, vision: 5,
    icon: "obelisk_pale",
  },
  crypt: {
    id: "crypt", race: "pale", name: "Bone Crypt",
    desc: "Rows of quiet niches. What is laid in them is not buried — it is kept, in case the war needs it back.",
    cost: 190, lumber: 60, time: 30, hp: 950, armor: 2, r: 2.6, vision: 6,
    trains: ["husk", "gravebow"], icon: "crypt_pale",
  },
  ossuary: {
    id: "ossuary", race: "pale", name: "Ossuary",
    desc: "Bones are stacked here into worse and worse shapes. The Wail Callers teach the stacks to mourn — and to march.",
    cost: 310, lumber: 100, time: 38, hp: 1000, armor: 3, r: 2.6, vision: 6,
    trains: ["revenant", "wailcaller", "colossus"], icon: "ossuary_pale",
  },
  spire: {
    id: "spire", race: "pale", name: "Grave Spire",
    desc: "A needle of fused bone with a cold blue light in it. Enemies see the light. Then they see nothing.",
    cost: 175, lumber: 60, time: 26, hp: 550, armor: 3, r: 1.9, vision: 9,
    attack: { dmg: 21, range: 26, cd: 1.3 }, trains: [], icon: "spire_pale",
  },
};

// --- Abilities ---------------------------------------------------------------
export const ABILITIES = {
  bloodrage: {
    id: "bloodrage", name: "Blood Rage", icon: "bloodrage",
    desc: "The Ashclan warlord roars and his whole blood catches fire. +40% damage, +30% movement speed for 20s.",
    mana: 25, cd: 45, target: "self", dur: 20,
    fx: { dmgMul: 1.4, speedMul: 1.3 },
  },
  deathcoil: {
    id: "deathcoil", name: "Death Coil", icon: "deathcoil",
    desc: "A thread of cold grave-light. Scour an enemy for 95 damage, or — since the Pale are the dead too — mend a Pale ally for 90.",
    mana: 30, cd: 7, target: "unit", range: 22,
  },
  raisd: {
    id: "raisd", name: "Raise Dead", icon: "raisd",
    desc: "Pull a corpse (of either side) back into service as a Husk with +20% vitality. The dead, Morvun says, never chose sides while living.",
    cd: 12, target: "corpse", range: 15,
  },
  curse: {
    id: "curse", name: "Curse", icon: "curse",
    desc: "The Wail Caller sings a name its enemy used to have. Target takes 30% less damage and moves 40% slower for 12s.",
    mana: 25, cd: 6, target: "enemy", range: 20,
    fx: { dmgMul: 0.7, speedMul: 0.6 }, dur: 12,
  },
};

// Hotkeys for command-card buttons
export const CARD_HOTKEYS = ["q", "w", "e", "r", "t", "y"];

// Lumber: how much wood a single harvestable tree holds. Workers carry
// UNIT.carry per trip; trees shrink as they are chopped and vanish at 0.
export const TREE_LUMBER = 24;

// ---------------------------------------------------------------------------
// Config validation — every cross-reference between races, units, buildings
// and abilities. Called once at boot; problems are logged loudly AND shown
// in-game, so a mismatch (e.g. a stale cached file) can never fail silently
// as an empty build menu again.
// ---------------------------------------------------------------------------
export function validateConfig() {
  const problems = [];
  for (const [rid, r] of Object.entries(RACES)) {
    for (const bid of r.builds || []) {
      const b = BUILDINGS[bid];
      if (!b) problems.push(`RACES.${rid}.builds references unknown building "${bid}"`);
      else if (b.race !== rid) problems.push(`building "${bid}" is race ${b.race} but listed under ${rid}`);
      else if (b.main) problems.push(`main building "${bid}" must not be in ${rid}.builds — only workers construct`);
    }
  }
  for (const [uid, u] of Object.entries(UNITS)) {
    if (u.train) {
      const b = BUILDINGS[u.train];
      if (!b) problems.push(`UNITS.${uid}.train references unknown building "${u.train}"`);
      else if (b.race !== u.race) problems.push(`UNITS.${uid} (${u.race}) trains at ${b.id} (${b.race})`);
    }
    for (const aid of u.abilities || []) {
      if (!ABILITIES[aid]) problems.push(`UNITS.${uid}.abilities references unknown ability "${aid}"`);
    }
  }
  for (const [bid, b] of Object.entries(BUILDINGS)) {
    for (const uid of b.trains || []) {
      const u = UNITS[uid];
      if (!u) problems.push(`BUILDINGS.${bid}.trains references unknown unit "${uid}"`);
      else if (u.train !== bid) problems.push(`UNITS.${uid}.train is "${u.train}" but ${bid} lists it`);
    }
    if (b.hero) {
      const h = UNITS[b.hero];
      if (!h) problems.push(`BUILDINGS.${bid}.hero references unknown unit "${b.hero}"`);
      else if (h.train !== bid) problems.push(`UNITS.${b.hero}.train is "${h.train}" but ${bid} names it as hero`);
    }
  }
  return problems;
}

// Player colors (minimap / accents)
export const PLAYER_COLORS = ["#7fd07f", "#e05545"];