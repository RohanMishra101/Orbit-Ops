// Ships (the playable characters) and the permanent shop upgrades ("perks").
// Both are bought with credits earned from runs and kept in the profile.

/**
 * `stats` are multipliers on the base numbers in CONFIG (health is absolute),
 * `start` is the upgrades the ship begins every run with, and `shape` is its
 * sprite in sprites.js.
 */
export const SHIPS = {
  vanguard: {
    name: "Vanguard",
    desc: "Balanced all-rounder.",
    cost: 0,
    shape: "vanguard",
    stats: { health: 100, damage: 1, fireRate: 1, speed: 1, dash: 1 },
    start: {},
    traits: ["100 hull", "No weak spots"],
  },
  striker: {
    name: "Striker",
    desc: "Fast guns, thin armour.",
    cost: 500,
    shape: "striker",
    stats: { health: 80, damage: 1, fireRate: 1.25, speed: 1.05, dash: 1 },
    start: { spread: 1 },
    traits: ["+25% fire rate", "Starts with Spread Shot", "80 hull"],
  },
  bulwark: {
    name: "Bulwark",
    desc: "A flying fortress that repairs itself.",
    cost: 900,
    shape: "bulwark",
    stats: { health: 160, damage: 1.05, fireRate: 0.95, speed: 0.88, dash: 1.15 },
    start: { regen: 1 },
    shield: 50,
    traits: ["160 hull", "Starts with Nanobots and a shield", "Slower"],
  },
  specter: {
    name: "Specter",
    desc: "Lives on its dash.",
    cost: 1400,
    shape: "specter",
    stats: { health: 85, damage: 1, fireRate: 1, speed: 1.15, dash: 0.65 },
    start: { nova: 1 },
    traits: ["Dash recharges 35% faster", "Starts with Dash Nova", "+15% speed"],
  },
  swarmlord: {
    name: "Swarmlord",
    desc: "Lets its drones do the work.",
    cost: 2000,
    shape: "swarmlord",
    stats: { health: 110, damage: 0.85, fireRate: 1, speed: 1, dash: 1 },
    start: { drone: 2 },
    traits: ["Starts with 2 Orbit Drones", "-15% bullet damage"],
  },
  lancer: {
    name: "Lancer",
    desc: "Glass cannon. Every shot counts.",
    cost: 3000,
    shape: "lancer",
    stats: { health: 70, damage: 1.45, fireRate: 0.85, speed: 1.05, dash: 1 },
    start: { pierce: 1, crit: 1 },
    traits: ["+45% bullet damage", "Starts with Piercing and Critical Core", "70 hull"],
  },
};

/** Permanent upgrades. `cost(level)` is the price of the next level. */
export const PERKS = {
  hull: { name: "Hull Plating", icon: "vitality", color: "#ff5c7a", max: 5, desc: "+10 max health per level", cost: (l) => 150 + l * 150 },
  weapons: { name: "Weapons Lab", icon: "damage", color: "#ff7a45", max: 5, desc: "+5% bullet damage per level", cost: (l) => 200 + l * 200 },
  reactor: { name: "Reactor Tuning", icon: "overclock", color: "#ffe066", max: 5, desc: "+4% fire rate per level", cost: (l) => 200 + l * 200 },
  scanner: { name: "Shard Scanner", icon: "xp", color: "#7dffb0", max: 5, desc: "+8% experience per level", cost: (l) => 150 + l * 150 },
  salvage: { name: "Salvage Rights", icon: "bounty", color: "#ffd166", max: 5, desc: "+10% credits per level", cost: (l) => 200 + l * 250 },
  reroll: { name: "Reroll Chips", icon: "replay", color: "#8ecbff", max: 3, desc: "+1 upgrade reroll per run", cost: (l) => 300 + l * 300 },
  headstart: { name: "Head Start", icon: "thrusters", color: "#2ee6d6", max: 2, desc: "Begin each run with a free upgrade", cost: (l) => 600 + l * 900 },
  revive: { name: "Emergency Core", icon: "heart", color: "#ff4fd8", max: 1, desc: "Come back once per run with half health", cost: () => 2500 },
};

/** Credits paid out for a finished run. */
export function creditsFor(stats, mapCredits, salvageLevel) {
  const base = stats.score * 0.06 + stats.bosses * 40 + (stats.durationMs / 60000) * 12;
  return Math.round(base * mapCredits * (1 + 0.1 * salvageLevel));
}
