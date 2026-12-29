// The sectors (maps). Each has its own look, arena size, enemy roster, bosses
// and difficulty. They are bought in the shop with credits; the first is free.
//
// - `roster`: enemy types in the order they join the fight; a new one unlocks
//   every `unlockEvery` seconds.
// - `bosses`: boss types, taking turns.
// - `mods`: multipliers on enemy health, enemy speed, spawn rate and the
//   credits a run pays out.
// - `theme`: colours for the renderer. `props` are drawn only in the shop thumbnail.
//   `props` entries are [kind, x, y, size, depth, colour]: x/y are 0..1 across
//   the arena and depth is the parallax factor (small = far away).

export const MAPS = {
  station: {
    name: "Orbit Station",
    desc: "Home sector. A balanced mix of everything.",
    cost: 0,
    world: { w: 4200, h: 2800 },
    unlockEvery: 20,
    roster: ["chaser", "weaver", "dasher", "splitter", "shooter", "orbiter", "bomber", "guardian", "gunner", "tank", "medic", "juggernaut"],
    bosses: ["boss", "leviathan"],
    mods: { health: 1, speed: 1, spawn: 1, credits: 1 },
    theme: {
      bg: "#0b0a14",
      glow: "#1b1730",
      clouds: ["#2ee6d6", "#7b4dff", "#ff3b5c", "#3b6bff"],
      star: "#ffffff",
      grid: "#8fa8ff",
      wall: "#2ee6d6",
      props: [
        ["planet", 0.22, 0.3, 300, 0.1, "#3d6bff"],
        ["ringed", 0.8, 0.72, 190, 0.16, "#2ee6d6"],
        ["moon", 0.62, 0.2, 70, 0.22, "#c9c6e6"],
      ],
    },
  },
  nebula: {
    name: "Crimson Nebula",
    desc: "Swarm territory. Small, fast and far too many.",
    cost: 600,
    world: { w: 4400, h: 3000 },
    unlockEvery: 19,
    roster: ["chaser", "gnat", "hopper", "weaver", "comet", "bomber", "splitter", "seeker", "carrier", "hydra", "phantom", "tank"],
    bosses: ["hive", "boss"],
    mods: { health: 1.1, speed: 1.08, spawn: 1.3, credits: 1.2 },
    theme: {
      bg: "#140810",
      glow: "#2e0f22",
      clouds: ["#ff3b5c", "#ff4fd8", "#ff7a45", "#8f1f6b"],
      star: "#ffd9e2",
      grid: "#ff8fa3",
      wall: "#ff3b5c",
      props: [
        ["sun", 0.75, 0.25, 260, 0.08, "#ff4f6f"],
        ["planet", 0.2, 0.7, 170, 0.15, "#b0305f"],
        ["dust", 0.5, 0.5, 900, 0.3, "#ff4fd8"],
      ],
    },
  },
  belt: {
    name: "Asteroid Belt",
    desc: "A tight arena full of chargers, mines and shells.",
    cost: 1200,
    world: { w: 3300, h: 2300 },
    unlockEvery: 19,
    roster: ["chaser", "dasher", "comet", "minelayer", "shooter", "juggernaut", "mortar", "orbiter", "guardian", "tank", "seeker", "hydra"],
    bosses: ["boss", "hive"],
    mods: { health: 1.15, speed: 1, spawn: 1.05, credits: 1.3 },
    theme: {
      bg: "#100c08",
      glow: "#2a1d12",
      clouds: ["#ff9a3d", "#8a5a2e", "#ffd166", "#5a3a22"],
      star: "#ffe9c9",
      grid: "#ffc38f",
      wall: "#ffa630",
      props: [
        ["planet", 0.82, 0.22, 240, 0.09, "#a0623a"],
        ["rocks", 0.3, 0.35, 700, 0.35, "#7a5a44"],
        ["rocks", 0.68, 0.7, 800, 0.5, "#5c4434"],
        ["rocks", 0.15, 0.8, 500, 0.22, "#8f6b50"],
      ],
    },
  },
  rim: {
    name: "Frozen Rim",
    desc: "Snipers, shields and ghosts. Their shots slow you down.",
    cost: 2000,
    world: { w: 4200, h: 2800 },
    unlockEvery: 18,
    roster: ["chaser", "weaver", "chiller", "sniper", "guardian", "wraith", "splitter", "gunner", "pulsar", "medic", "phantom", "tank"],
    bosses: ["leviathan", "boss"],
    mods: { health: 1.1, speed: 1.1, spawn: 1.05, credits: 1.4 },
    theme: {
      bg: "#060d18",
      glow: "#0f2238",
      clouds: ["#7be0ff", "#3b8bff", "#c9f4ff", "#2ee6d6"],
      star: "#d9f6ff",
      grid: "#9fd0ff",
      wall: "#7be0ff",
      props: [
        ["ringed", 0.25, 0.25, 280, 0.09, "#8ad6ff"],
        ["moon", 0.78, 0.65, 120, 0.18, "#e6f7ff"],
        ["shards", 0.55, 0.4, 800, 0.4, "#a6e9ff"],
      ],
    },
  },
  forge: {
    name: "Solar Forge",
    desc: "Everything here explodes. More enemies, tougher too.",
    cost: 3000,
    world: { w: 4000, h: 2700 },
    unlockEvery: 17,
    roster: ["chaser", "hopper", "bomber", "mortar", "pulsar", "comet", "gunner", "minelayer", "seeker", "juggernaut", "graviton", "carrier"],
    bosses: ["boss", "leviathan", "hive"],
    mods: { health: 1.12, speed: 1.05, spawn: 1.2, credits: 1.6 },
    theme: {
      bg: "#140a04",
      glow: "#3a1806",
      clouds: ["#ff7a1f", "#ffd166", "#ff3b2e", "#ffb347"],
      star: "#fff1c9",
      grid: "#ffb347",
      wall: "#ff7a1f",
      props: [
        ["sun", 0.5, 0.45, 520, 0.06, "#ffb02e"],
        ["planet", 0.15, 0.2, 110, 0.18, "#6a2a14"],
        ["dust", 0.8, 0.75, 700, 0.3, "#ff7a1f"],
      ],
    },
  },
  rift: {
    name: "Void Rift",
    desc: "Every enemy there is, tougher and faster. The hardest sector.",
    cost: 4500,
    world: { w: 4600, h: 3100 },
    unlockEvery: 11,
    roster: [
      "chaser", "gnat", "weaver", "dasher", "phantom", "hopper", "splitter", "shooter", "orbiter", "wraith", "bomber", "comet",
      "guardian", "chiller", "seeker", "gunner", "graviton", "minelayer", "sniper", "medic", "mortar", "juggernaut", "pulsar",
      "hydra", "carrier", "tank",
    ],
    bosses: ["leviathan", "hive", "boss"],
    mods: { health: 1.25, speed: 1.1, spawn: 1.25, credits: 2 },
    theme: {
      bg: "#07040f",
      glow: "#190a2e",
      clouds: ["#b05eff", "#3dffb0", "#5e2bff", "#ff4fd8"],
      star: "#e6d9ff",
      grid: "#c58cff",
      wall: "#b05eff",
      props: [
        ["rift", 0.5, 0.5, 620, 0.07, "#b05eff"],
        ["planet", 0.85, 0.2, 130, 0.16, "#2a6b5a"],
        ["shards", 0.2, 0.7, 700, 0.4, "#8f5eff"],
        ["dust", 0.7, 0.8, 800, 0.28, "#3dffb0"],
      ],
    },
  },
};

export const MAP_IDS = Object.keys(MAPS);

/** The map for a daily run: it rotates through all the sectors by date. */
export function dailyMap(seed) {
  return MAP_IDS[seed % MAP_IDS.length];
}
