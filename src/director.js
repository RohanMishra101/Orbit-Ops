import { CONFIG } from "./config.js";
import { ENEMY_TYPES, edgePoint } from "./entities.js";

/**
 * Wave director. A threat budget fills over time (faster the longer the run
 * lasts) and is spent on enemies. Runs alternate between an assault and a
 * short lull, new enemy types unlock with time, and a boss arrives on a timer.
 * All rolls use the run's spawn RNG, so a daily run has the same waves for everyone.
 */
export function createDirector() {
  return {
    budget: 0.6,
    gap: 0,
    wave: 0,
    phase: "lull",
    phaseTimer: 0,
    nextBoss: CONFIG.director.bossEvery,
    bossWarned: false,
    bossAlive: false,
    bossCount: 0,
    next: null,
  };
}

export function updateDirector(game, dt) {
  const cfg = CONFIG.director;
  const r = game.run;
  const d = r.director;
  const rng = r.spawnRng;

  // Assault / lull cycle.
  d.phaseTimer -= dt;
  if (d.phaseTimer <= 0) {
    if (d.phase === "assault") {
      d.phase = "lull";
      d.phaseTimer = cfg.lull;
    } else {
      d.phase = "assault";
      d.phaseTimer = cfg.assault;
      d.wave += 1;
      game.announce(`Wave ${d.wave}`, d.wave === 1 ? "Survive" : "");
      if (d.wave > 1) game.audio.play("waveStart");
    }
  }

  // Boss on a timer, with a warning first.
  if (!d.bossAlive) {
    if (!d.bossWarned && r.elapsed >= d.nextBoss - cfg.bossWarning) {
      d.bossWarned = true;
      game.announce("Warning", "Boss incoming", true);
      game.audio.play("bossWarn");
    }
    if (r.elapsed >= d.nextBoss) {
      d.bossAlive = true;
      // The two bosses take turns; each one is tougher than the last.
      const bosses = game.map.bosses;
      const type = bosses[d.bossCount % bosses.length];
      const e = game.spawnEnemy(type, { healthMult: 1 + d.bossCount * cfg.bossHealthPerBoss }, rng);
      game.announce(e.def.name, "Destroy it", true);
      game.audio.play("bossSpawn");
      game.addShake(16);
    }
  }

  let rate = Math.min(cfg.maxRate, cfg.baseRate + r.elapsed * cfg.ramp) * game.map.mods.spawn;
  if (d.phase === "lull") rate *= cfg.lullRate;
  if (d.bossAlive) rate *= cfg.bossRate;
  d.budget = Math.min(cfg.maxBudget, d.budget + rate * dt);
  d.gap -= dt;
  if (d.gap > 0 || r.enemies.length >= cfg.maxAlive) return;

  // The next spawn is chosen ahead of time and the director saves up for it,
  // so expensive enemies still appear when cheap ones are affordable sooner.
  if (!d.next) d.next = planSpawn(r, game.map, rng);
  const next = d.next;
  if (d.budget < next.cost) return;
  d.budget -= next.cost;
  d.next = null;

  if (next.type === "pack") {
    // Several chasers from the same spot.
    const at = edgePoint(game.view, 60, rng);
    for (let i = 0; i < cfg.packSize; i++) {
      game.spawnEnemy("chaser", { x: at.x + rng.range(-70, 70), y: at.y + rng.range(-70, 70) }, rng);
    }
    d.gap = cfg.minGap * 3;
    return;
  }
  // Some types (gnats) arrive as a cluster.
  const pack = ENEMY_TYPES[next.type].pack;
  if (pack) {
    const at = edgePoint(game.view, 50, rng);
    for (let i = 0; i < pack; i++) {
      game.spawnEnemy(next.type, { x: at.x + rng.range(-50, 50), y: at.y + rng.range(-50, 50) }, rng);
    }
  } else {
    game.spawnEnemy(next.type, { elite: next.elite }, rng);
    if (next.elite) game.audio.play("eliteSpawn");
  }
  d.gap = cfg.minGap;
}

function planSpawn(run, map, rng) {
  const cfg = CONFIG.director;
  if (run.elapsed > 20 && rng() < cfg.packChance) return { type: "pack", cost: cfg.packSize, elite: false };
  const type = pickType(run, map, rng);
  const def = ENEMY_TYPES[type];
  const ec = CONFIG.elite;
  const chance = Math.min(ec.maxChance, ec.chance + (run.elapsed / 60) * ec.chancePerMinute);
  const elite = !def.pack && run.elapsed >= ec.from && rng() < chance;
  return { type, cost: def.cost * (def.pack ?? 1) * (elite ? 2 : 1), elite };
}

/** Weighted pick among the map's types that have unlocked and are under their cap. */
function pickType(run, map, rng) {
  let total = 0;
  const options = [];
  const unlocked = 1 + Math.floor(run.elapsed / map.unlockEvery);
  for (let i = 0; i < map.roster.length && i < unlocked; i++) {
    const type = map.roster[i];
    const def = ENEMY_TYPES[type];
    if (def.maxAlive && countType(run.enemies, type) >= def.maxAlive) continue;
    // Chasers make up less of the mix as the run goes on; the newest type shows up more.
    let weight = type === "chaser" ? Math.max(3, def.weight - run.elapsed / 25) : def.weight;
    if (i === unlocked - 1 && i > 0) weight *= 2;
    total += weight;
    options.push(type, weight);
  }
  let roll = rng() * total;
  for (let i = 0; i < options.length; i += 2) {
    roll -= options[i + 1];
    if (roll < 0) return options[i];
  }
  return "chaser";
}

export function countType(enemies, type) {
  let n = 0;
  for (const e of enemies) if (e.type === type && !e.dead) n += 1;
  return n;
}
