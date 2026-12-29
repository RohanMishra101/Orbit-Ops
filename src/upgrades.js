import { CONFIG } from "./config.js";

/**
 * Upgrades offered on level-up. `max` is how many times one can be taken.
 * `desc(level)` describes what the next level gives. The effects are applied
 * in `applyUpgrades`, which rebuilds the player's stats from the levels owned.
 */
export const UPGRADES = {
  spread: { name: "Spread Shot", icon: "spread", color: "#ffd166", max: 2, desc: (l) => (l === 1 ? "Fire 3 bullets in a fan" : "Fire 5 bullets in a fan") },
  pierce: { name: "Piercing Rounds", icon: "pierce", color: "#7be0ff", max: 3, desc: () => "Bullets pass through 1 more enemy" },
  chain: { name: "Chain Shot", icon: "ricochet", color: "#a77bff", max: 3, desc: () => "Bullets jump to 1 more nearby enemy after a hit" },
  blast: { name: "Explosive Rounds", icon: "bomb", color: "#ff9a3d", max: 3, desc: (l) => `Hits explode for ${30 * l}% damage to enemies nearby` },
  crit: { name: "Critical Core", icon: "star", color: "#ffe066", max: 4, desc: (l) => `${12 * l}% chance to deal 2.5x damage` },
  frost: { name: "Cryo Rounds", icon: "snow", color: "#9fd0ff", max: 2, desc: (l) => (l === 1 ? "Bullets slow enemies for a moment" : "Stronger, longer slow") },
  drone: { name: "Orbit Drone", icon: "drone", color: "#2ee6d6", max: 3, desc: () => "A drone circles you and shoots nearby enemies" },
  damage: { name: "Hollow Points", icon: "damage", color: "#ff7a45", max: 5, desc: () => "+20% bullet damage" },
  overclock: { name: "Overclock", icon: "overclock", color: "#ffe066", max: 4, desc: () => "+15% fire rate" },
  thrusters: { name: "Thrusters", icon: "thrusters", color: "#8ecbff", max: 3, desc: () => "Dash recharges 20% faster" },
  engines: { name: "Afterburner", icon: "ship", color: "#8ecbff", max: 3, desc: () => "+8% movement speed" },
  nova: { name: "Dash Nova", icon: "nova", color: "#ff4fd8", max: 2, desc: (l) => (l === 1 ? "Dashing releases a shockwave that damages enemies and clears bullets" : "Bigger, stronger dash shockwave") },
  magnet: { name: "Magnet", icon: "magnet", color: "#7dffb0", max: 3, desc: () => "+50% pickup range" },
  vitality: { name: "Reinforced Hull", icon: "vitality", color: "#ff5c7a", max: 4, desc: () => "+25 max health and repair 25" },
  regen: { name: "Nanobots", icon: "repair", color: "#7dffb0", max: 3, desc: () => "Repair 1 health every 2 seconds" },
  keeper: { name: "Combo Keeper", icon: "keeper", color: "#ffb347", max: 2, desc: () => "+1 second to keep your combo" },
  lucky: { name: "Salvager", icon: "bounty", color: "#ffd166", max: 2, desc: () => "+50% power-up drops" },
};

// Masteries have no limit. They fill the choices once the upgrades above run
// out, so a level-up is never empty however long the run lasts.
export const MASTERIES = {
  m_damage: { name: "Damage Mastery", icon: "damage", color: "#ff7a45", desc: () => "+8% bullet damage" },
  m_rate: { name: "Rapid Mastery", icon: "overclock", color: "#ffe066", desc: () => "+5% fire rate" },
  m_hull: { name: "Hull Mastery", icon: "vitality", color: "#ff5c7a", desc: () => "+15 max health and repair 15" },
  repair: { name: "Field Repair", icon: "repair", color: "#7dffb0", desc: () => "Repair 50 health now" },
};

/** Three different choices for a level-up, picked with the run's loot RNG. */
export function rollUpgradeChoices(owned, rng) {
  const take = (pool, count, out) => {
    while (out.length < count && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return out;
  };
  const picks = take(Object.keys(UPGRADES).filter((id) => (owned[id] ?? 0) < UPGRADES[id].max), 3, []);
  take(Object.keys(MASTERIES), 3, picks);
  return picks.map((id) => {
    const def = UPGRADES[id] ?? MASTERIES[id];
    const level = (owned[id] ?? 0) + 1;
    return { id, name: def.name, icon: def.icon, color: def.color, level, max: def.max ?? 0, desc: def.desc(level) };
  });
}

/**
 * Rebuild the player's derived stats from its base stats (ship and shop perks,
 * in `player.base`) and the upgrade and mastery levels owned.
 */
export function applyUpgrades(player, owned) {
  const lv = (id) => owned[id] ?? 0;
  const base = player.base;
  player.spread = lv("spread");
  player.pierce = lv("pierce");
  player.chain = lv("chain");
  player.blast = lv("blast");
  player.crit = 0.12 * lv("crit");
  player.frost = lv("frost");
  player.drones = lv("drone");
  player.damageMult = base.damage * (1 + 0.2 * lv("damage")) * (1 + 0.08 * lv("m_damage"));
  player.fireRate = CONFIG.weapon.fireRate * base.fireRate * (1 + 0.15 * lv("overclock")) * (1 + 0.05 * lv("m_rate"));
  player.dashCooldownMax = CONFIG.dash.cooldown * base.dash * Math.pow(0.8, lv("thrusters"));
  player.speed = CONFIG.player.speed * base.speed * (1 + 0.08 * lv("engines"));
  player.nova = lv("nova");
  player.magnet = CONFIG.player.magnet * (1 + 0.5 * lv("magnet"));
  player.regen = 0.5 * lv("regen");
  player.comboWindow = CONFIG.combo.window + lv("keeper");
  player.luck = 1 + 0.5 * lv("lucky");
  const maxHealth = base.health + 25 * lv("vitality") + 15 * lv("m_hull");
  if (maxHealth > player.maxHealth) player.health += maxHealth - player.maxHealth;
  player.maxHealth = maxHealth;
}
