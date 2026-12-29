import { SKINS, TRAILS } from "./cosmetics.js";
import { MAPS } from "./maps.js";
import { PERKS, SHIPS, creditsFor } from "./ships.js";
import { readJSON, writeJSON } from "./util.js";

const KEY = "orbitops.profile";

/**
 * Achievements. `test` gets a snapshot with this run's numbers (kills, score,
 * time, maxMult, level, bosses, bestNoHit) and the lifetime totals including
 * this run (totalKills, totalDashes), plus `dailyDone` when a daily run ends.
 */
export const ACHIEVEMENTS = [
  { id: "first_contact", name: "First Contact", desc: "Destroy your first enemy", icon: "damage", test: (s) => s.totalKills >= 1 },
  { id: "centurion", name: "Centurion", desc: "Destroy 100 enemies in one run", icon: "skull", test: (s) => s.kills >= 100 },
  { id: "exterminator", name: "Exterminator", desc: "Destroy 1,000 enemies in total", icon: "skull", test: (s) => s.totalKills >= 1000 },
  { id: "combo_4", name: "Chain Reaction", desc: "Reach a x4 combo", icon: "keeper", test: (s) => s.maxMult >= 4 },
  { id: "combo_8", name: "Unstoppable", desc: "Reach a x8 combo", icon: "keeper", test: (s) => s.maxMult >= 8 },
  { id: "boss_slayer", name: "Boss Slayer", desc: "Destroy a boss", icon: "crown", test: (s) => s.bosses >= 1 },
  { id: "trifecta", name: "Trifecta", desc: "Destroy 3 bosses in one run", icon: "crown", test: (s) => s.bosses >= 3 },
  { id: "survivor", name: "Survivor", desc: "Survive for 3 minutes", icon: "shield", test: (s) => s.time >= 180 },
  { id: "marathon", name: "Marathon", desc: "Survive for 8 minutes", icon: "shield", test: (s) => s.time >= 480 },
  { id: "untouchable", name: "Untouchable", desc: "Go 90 seconds without losing health", icon: "heart", test: (s) => s.bestNoHit >= 90 },
  { id: "fully_loaded", name: "Fully Loaded", desc: "Reach level 10 in one run", icon: "xp", test: (s) => s.level >= 10 },
  { id: "high_roller", name: "High Roller", desc: "Score 10,000 in one run", icon: "trophy", test: (s) => s.score >= 10000 },
  { id: "daily_pilot", name: "Daily Pilot", desc: "Finish a daily run", icon: "calendar", test: (s) => s.dailyDone },
  { id: "dash_master", name: "Dash Master", desc: "Dash 200 times in total", icon: "dash", test: (s) => s.totalDashes >= 200 },
  { id: "collector", name: "Fleet Admiral", desc: "Own every ship", icon: "ship", test: (s) => s.shipsOwned >= s.shipsTotal },
  { id: "explorer", name: "Explorer", desc: "Own every sector", icon: "calendar", test: (s) => s.mapsOwned >= s.mapsTotal },
];

/** What an achievement unlocks, e.g. "Ember ship colour", or "" when nothing. */
export function rewardFor(id) {
  for (const s of Object.values(SKINS)) if (s.unlock === id) return `${s.name} ship colour`;
  for (const t of Object.values(TRAILS)) if (t.unlock === id) return `${t.name} bullet trail`;
  return "";
}

const DEFAULTS = {
  kills: 0,
  dashes: 0,
  bosses: 0,
  runs: 0,
  bestScore: 0,
  unlocked: {}, // achievements
  skin: "teal",
  trail: "standard",
  credits: 0,
  ships: ["vanguard"], // owned
  maps: ["station"], // owned
  perks: {}, // perk id -> level
  ship: "vanguard", // selected
  map: "station", // selected
};

/** Lifetime progress kept on the device: totals, achievements and the chosen cosmetics. */
export class Meta {
  constructor() {
    this.profile = { ...DEFAULTS, ...readJSON(KEY, {}) };
    this.profile.unlocked ??= {};
    const p = this.profile;
    p.ships = [...new Set(["vanguard", ...(p.ships ?? [])])].filter((id) => SHIPS[id]);
    p.maps = [...new Set(["station", ...(p.maps ?? [])])].filter((id) => MAPS[id]);
    p.perks ??= {};
    if (!p.ships.includes(p.ship)) p.ship = "vanguard";
    if (!p.maps.includes(p.map)) p.map = "station";
    if (!this.canUse(SKINS, this.profile.skin)) this.profile.skin = "teal";
    if (!this.canUse(TRAILS, this.profile.trail)) this.profile.trail = "standard";
  }

  save() {
    writeJSON(KEY, this.profile);
  }

  has(id) {
    return !!this.profile.unlocked[id];
  }

  canUse(table, id) {
    const item = table[id];
    return !!item && (!item.unlock || this.has(item.unlock));
  }

  get cosmetics() {
    return { skin: this.profile.skin, trail: this.profile.trail };
  }

  select(kind, id) {
    const table = kind === "skin" ? SKINS : TRAILS;
    if (!this.canUse(table, id)) return false;
    this.profile[kind] = id;
    this.save();
    return true;
  }

  // ---------- shop ----------

  perk(id) {
    return this.profile.perks[id] ?? 0;
  }

  owns(kind, id) {
    return this.profile[kind === "ship" ? "ships" : "maps"].includes(id);
  }

  /** Price of a ship, a map or the next level of a perk; null when there is nothing left to buy. */
  price(kind, id) {
    if (kind === "perk") return this.perk(id) >= PERKS[id].max ? null : PERKS[id].cost(this.perk(id));
    if (this.owns(kind, id)) return null;
    return (kind === "ship" ? SHIPS : MAPS)[id].cost;
  }

  /** Buy it if there are enough credits. A bought ship or map is selected straight away. */
  buy(kind, id) {
    const p = this.profile;
    const price = this.price(kind, id);
    if (price == null || p.credits < price) return false;
    p.credits -= price;
    if (kind === "perk") p.perks[id] = this.perk(id) + 1;
    else {
      p[kind === "ship" ? "ships" : "maps"].push(id);
      p[kind] = id;
    }
    this.save();
    return true;
  }

  choose(kind, id) {
    if (!this.owns(kind, id)) return false;
    this.profile[kind] = id;
    this.save();
    return true;
  }

  /** Pay out a finished run. Returns the credits earned. */
  payOut(stats) {
    const earned = creditsFor(stats, MAPS[stats.map]?.mods.credits ?? 1, this.perk("salvage"));
    this.profile.credits += earned;
    this.save();
    return earned;
  }

  /** Achievements that depend only on what is owned; checked after a purchase. */
  checkShop() {
    return this.unlock({ totalKills: this.profile.kills, totalDashes: this.profile.dashes });
  }

  /** Unlock whatever the snapshot now satisfies. Returns the newly unlocked achievements. */
  unlock(snapshot) {
    snapshot.shipsOwned = this.profile.ships.length;
    snapshot.shipsTotal = Object.keys(SHIPS).length;
    snapshot.mapsOwned = this.profile.maps.length;
    snapshot.mapsTotal = Object.keys(MAPS).length;
    const fresh = [];
    for (const a of ACHIEVEMENTS) {
      if (this.has(a.id) || !a.test(snapshot)) continue;
      this.profile.unlocked[a.id] = new Date().toISOString();
      fresh.push(a);
    }
    if (fresh.length) this.save();
    return fresh;
  }

  /** Check during a run, from the HUD snapshot. */
  checkLive(h) {
    return this.unlock({
      kills: h.kills,
      score: h.score,
      time: h.time,
      maxMult: h.maxMult,
      level: h.level,
      bosses: h.bosses,
      bestNoHit: h.bestNoHit,
      totalKills: this.profile.kills + h.kills,
      totalDashes: this.profile.dashes + h.dashes,
      dailyDone: false,
    });
  }

  /** Add a finished run to the lifetime totals and check once more. */
  commitRun(stats) {
    const p = this.profile;
    p.kills += stats.kills;
    p.dashes += stats.dashes;
    p.bosses += stats.bosses;
    p.runs += 1;
    p.bestScore = Math.max(p.bestScore, stats.score);
    this.save();
    return this.unlock({
      kills: stats.kills,
      score: stats.score,
      time: stats.durationMs / 1000,
      maxMult: stats.maxMult,
      level: stats.level,
      bosses: stats.bosses,
      bestNoHit: stats.bestNoHit,
      totalKills: p.kills,
      totalDashes: p.dashes,
      dailyDone: stats.mode === "daily" && stats.score > 0,
    });
  }
}
