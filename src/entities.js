import { CONFIG } from "./config.js";

export const POWER_UPS = {
  1: { key: "boost", tip: "+60% damage for 15 s", label: "Damage boost", icon: "boost", color: "#ff7a45" },
  2: { key: "rapid", tip: "Double fire rate for 15 s", label: "Rapid fire", icon: "rapid", color: "#ffd166" },
  3: { key: "heart", tip: "+25 health, extra turns into shield", label: "Repair", icon: "heart", color: "#ff5c7a" },
  4: { key: "shield", tip: "Absorbs hits until it breaks", label: "Shield", icon: "shield", color: "#7be0ff" },
  5: { key: "nuke", tip: "Blasts everything near you", label: "Nova bomb", icon: "bomb", color: "#ff4fd8" },
  6: { key: "magnet", tip: "Pulls every shard to you", label: "Shard magnet", icon: "magnet", color: "#7dffb0" },
  7: { key: "stasis", tip: "Freezes enemies and their shots for 4 s", label: "Stasis", icon: "snow", color: "#9fd0ff" },
  8: { key: "double", tip: "Score x2 for 15 s", label: "Double score", icon: "star", color: "#ffe066" },
};

/**
 * Every enemy type.
 * - `tip`: one line for the guide.
 * - `radius`, `health`, `speed`: [min, max] ranges.
 * - `ai`: the behaviour in behaviors.js; the other fields next to it are its settings.
 * - `shape`: the sprite in sprites.js (defaults to the type's own name).
 * - `cost`: what the wave director pays to spawn one. `weight`: how often it is
 *   picked. Types without a weight are only spawned by other enemies.
 * - `maxAlive`: cap on how many can be alive at once.
 * Which types appear, and when, is set per map in maps.js.
 */
export const ENEMY_TYPES = {
  // --- swarm ---
  chaser: { name: "Chaser", tip: "Heads straight for you", ai: "chase", radius: [20, 32], health: [40, 70], speed: [150, 225], damage: 18, points: 1, xp: 1, cost: 1, weight: 10, color: "#ff3b5c" },
  mini: { name: "Mite", tip: "Small and quick, comes out of splitters", ai: "chase", radius: [13, 15], health: [20, 20], speed: [250, 310], damage: 10, points: 1, xp: 1, cost: 0.5, color: "#ff8fa3" },
  gnat: { name: "Gnat", tip: "Tiny, jittery, arrives in swarms", ai: "swarm", radius: [9, 11], health: [10, 14], speed: [300, 360], damage: 8, points: 1, xp: 0.5, cost: 0.3, weight: 3, pack: 6, color: "#c6ff5e" },
  weaver: { name: "Weaver", tip: "Snakes from side to side on its way in", ai: "weave", radius: [17, 19], health: [30, 40], speed: [250, 290], damage: 14, points: 2, xp: 1, cost: 1.5, weight: 4, color: "#38d6ff" },
  hopper: { name: "Hopper", tip: "Sits still, then leaps at you", ai: "hop", radius: [18, 22], health: [45, 60], speed: [620, 700], damage: 16, points: 2, xp: 1, cost: 1.5, weight: 3, color: "#5effa1" },
  comet: { name: "Comet", tip: "Keeps gaining speed but turns slowly", ai: "comet", radius: [16, 18], health: [35, 45], speed: [240, 280], damage: 20, points: 2, xp: 1, cost: 1.5, weight: 2.5, color: "#ff8a3d" },
  seeker: { name: "Seeker", tip: "A fast homing missile with a wide turn", ai: "seeker", radius: [14, 16], health: [25, 35], speed: [380, 430], damage: 16, points: 2, xp: 1, cost: 1.5, weight: 2.5, color: "#ff5ea8" },
  orbiter: { name: "Orbiter", tip: "Circles you, then dives in", ai: "orbit", radius: [18, 20], health: [50, 65], speed: [260, 300], damage: 18, points: 2, xp: 2, cost: 2, weight: 2.5, color: "#ffe45e" },

  // --- chargers ---
  dasher: { name: "Dasher", tip: "Stops, aims, then charges down a lane", ai: "dash", range: 400, wind: 0.55, charge: 0.45, chargeSpeed: 900, rest: 0.7, radius: [22, 24], health: [70, 90], speed: [160, 190], damage: 26, points: 2, xp: 2, cost: 2, weight: 4, color: "#ffa630" },
  juggernaut: { name: "Juggernaut", tip: "A huge charger. Stay out of its lane", ai: "dash", range: 520, wind: 0.9, charge: 0.8, chargeSpeed: 760, rest: 1.2, radius: [46, 52], health: [330, 400], speed: [95, 115], damage: 38, points: 4, xp: 6, cost: 5, weight: 1.3, maxAlive: 4, color: "#ff6a2b" },

  // --- ranged ---
  shooter: { name: "Shooter", tip: "Keeps its distance and fires aimed shots", ai: "shoot", reload: 2.1, burst: 1, radius: [24, 26], health: [80, 100], speed: [125, 155], damage: 18, points: 2, xp: 3, cost: 3, weight: 3, maxAlive: 8, color: "#a77bff" },
  gunner: { name: "Gunner", tip: "Fires bursts of three", ai: "shoot", reload: 2.6, burst: 3, radius: [26, 28], health: [110, 130], speed: [115, 140], damage: 18, points: 3, xp: 3, cost: 3.5, weight: 2.2, maxAlive: 6, color: "#7f8cff" },
  chiller: { name: "Chiller", tip: "Its frost shots slow your ship", ai: "shoot", reload: 2.4, burst: 1, bullet: "frost", radius: [22, 24], health: [70, 90], speed: [125, 150], damage: 14, points: 2, xp: 3, cost: 3, weight: 2, maxAlive: 5, color: "#a6e9ff" },
  sniper: { name: "Sniper", tip: "Paints a laser line, then fires a very fast shot", ai: "sniper", radius: [20, 22], health: [55, 70], speed: [100, 120], damage: 16, points: 3, xp: 3, cost: 3, weight: 2, maxAlive: 4, color: "#ff3bd0" },
  mortar: { name: "Mortar", tip: "Lobs shells at where you are heading", ai: "mortar", radius: [30, 34], health: [140, 170], speed: [80, 100], damage: 20, points: 3, xp: 4, cost: 4, weight: 1.8, maxAlive: 4, color: "#ffb02e" },
  pulsar: { name: "Pulsar", tip: "Sends out rings of bullets", ai: "pulsar", radius: [30, 34], health: [160, 200], speed: [70, 90], damage: 20, points: 3, xp: 4, cost: 4, weight: 1.8, maxAlive: 4, color: "#4de3ff" },

  // --- splitters ---
  splitter: { name: "Splitter", tip: "Breaks into three mites", ai: "spin", split: { type: "mini", count: 3 }, radius: [38, 44], health: [130, 160], speed: [110, 140], damage: 22, points: 2, xp: 2, cost: 3, weight: 3, color: "#ff4fd8" },
  hydra: { name: "Hydra", tip: "Breaks into two splitters", ai: "spin", split: { type: "splitter", count: 2 }, radius: [52, 58], health: [300, 360], speed: [90, 110], damage: 26, points: 4, xp: 4, cost: 6, weight: 1.3, maxAlive: 3, color: "#d23cff" },

  // --- explosives ---
  bomber: { name: "Bomber", tip: "Runs up and blows itself up. Its blast hurts enemies too", ai: "bomb", trigger: 105, fuse: 0.65, blast: 150, radius: [24, 26], health: [60, 75], speed: [210, 240], damage: 34, points: 3, xp: 2, cost: 2.5, weight: 2.5, maxAlive: 8, color: "#ffe066" },
  minelayer: { name: "Minelayer", tip: "Circles you and drops mines", ai: "minelayer", radius: [26, 30], health: [120, 150], speed: [150, 170], damage: 18, points: 3, xp: 3, cost: 3.5, weight: 1.8, maxAlive: 3, color: "#ffd23c" },
  mine: { name: "Mine", tip: "Goes off when you come close", ai: "mine", trigger: 85, fuse: 0.45, blast: 120, radius: [14, 14], health: [30, 30], speed: [0, 0], damage: 28, points: 1, xp: 1, cost: 0, color: "#ffd23c" },

  // --- support ---
  medic: { name: "Medic", tip: "Repairs the enemies around it. Kill it first", ai: "medic", radius: [22, 24], health: [90, 110], speed: [150, 170], damage: 12, points: 3, xp: 3, cost: 3, weight: 1.6, maxAlive: 3, color: "#5effc2" },
  carrier: { name: "Carrier", tip: "Slow and tough, keeps launching gnats", ai: "carrier", radius: [48, 54], health: [380, 450], speed: [60, 75], damage: 26, points: 5, xp: 7, cost: 6, weight: 1.2, maxAlive: 2, drop: true, color: "#9bd13c" },
  guardian: { name: "Guardian", tip: "Shielded from the front. Hit it from behind", ai: "guardian", frontShield: true, radius: [30, 34], health: [200, 240], speed: [115, 135], damage: 24, points: 3, xp: 4, cost: 4, weight: 2, maxAlive: 5, color: "#5e9bff" },
  graviton: { name: "Graviton", tip: "Drags you toward it", ai: "graviton", radius: [34, 38], health: [220, 260], speed: [70, 85], damage: 22, points: 4, xp: 5, cost: 5, weight: 1.2, maxAlive: 2, color: "#b05eff" },

  // --- tricky ---
  phantom: { name: "Phantom", tip: "Blinks from place to place", ai: "blink", radius: [20, 22], health: [60, 75], speed: [170, 200], damage: 20, points: 3, xp: 3, cost: 3, weight: 2, color: "#c58cff" },
  wraith: { name: "Wraith", tip: "Fades out: can't be hit, can't hurt you", ai: "wraith", radius: [24, 26], health: [90, 110], speed: [150, 175], damage: 22, points: 3, xp: 3, cost: 3, weight: 1.8, color: "#8cf5ff" },

  // --- heavy ---
  tank: { name: "Tank", tip: "Slow and tough, always drops a power-up", ai: "spin", radius: [58, 66], health: [520, 600], speed: [78, 96], damage: 36, points: 5, xp: 8, cost: 6, weight: 1.4, maxAlive: 5, drop: true, color: "#e0355a" },

  // --- bosses ---
  boss: { name: "Dreadnought", tip: "Boss: bullet rings, volleys and charges", ai: "boss", boss: true, attacks: ["ring", "volley", "charge", "summon"], summon: "mini", radius: [96, 96], health: [3400, 3400], speed: [100, 100], damage: 40, points: 50, xp: 40, cost: 0, drop: true, color: "#ff2e4d" },
  leviathan: { name: "Leviathan", tip: "Boss: spiral arms of bullets", ai: "boss", boss: true, attacks: ["spiral", "summon", "ring", "charge"], summon: "weaver", radius: [104, 104], health: [3800, 3800], speed: [90, 90], damage: 40, points: 60, xp: 45, cost: 0, drop: true, color: "#9d6bff" },
  hive: { name: "Hive Queen", tip: "Boss: floods the arena with gnats and shells", ai: "boss", boss: true, attacks: ["summon", "barrage", "ring", "summon", "spiral"], summon: "gnat", radius: [110, 110], health: [4200, 4200], speed: [80, 80], damage: 40, points: 70, xp: 50, cost: 0, drop: true, color: "#9bd13c" },
};

export function createPlayer(world) {
  const p = CONFIG.player;
  return {
    x: world.w / 2,
    y: world.h / 2,
    vx: 0,
    vy: 0,
    radius: p.radius,
    angle: -Math.PI / 2,
    health: p.maxHealth,
    maxHealth: p.maxHealth,
    shield: 0,
    invuln: 0,
    fireCooldown: 0,
    muzzleFlash: 0,
    dashTime: 0,
    dashCooldown: 0,
    dashX: 0,
    dashY: 0,
    ghostTimer: 0,
    slow: 0, // seconds of frost slow left (from enemy frost bullets)
    pullX: 0, // pull from gravitons, applied on the next step
    pullY: 0,
    // Base stats come from the ship and shop perks; see Game.reset().
    base: null,
    // Derived from the base and the upgrades by applyUpgrades().
    damageMult: 1,
    fireRate: CONFIG.weapon.fireRate,
    spread: 0,
    pierce: 0,
    magnet: p.magnet,
    dashCooldownMax: CONFIG.dash.cooldown,
    comboWindow: CONFIG.combo.window,
    nova: 0,
    drones: 0,
    speed: p.speed,
    chain: 0,
    blast: 0,
    crit: 0,
    frost: 0,
    regen: 0,
    luck: 1,
  };
}

/** How much harder enemies hit after `elapsed` seconds. */
export function damageScale(elapsed) {
  const sc = CONFIG.scaling;
  return 1 + Math.min(sc.damageMax, elapsed * sc.damagePerSecond);
}

/** A point just outside a random edge of the camera view (`view` is in world coordinates). */
export function edgePoint(view, off, rng) {
  switch (rng.int(0, 3)) {
    case 0:
      return { x: view.x + rng.range(0, view.w), y: view.y - off }; // top
    case 1:
      return { x: view.x + view.w + off, y: view.y + rng.range(0, view.h) }; // right
    case 2:
      return { x: view.x + rng.range(0, view.w), y: view.y + view.h + off }; // bottom
    default:
      return { x: view.x - off, y: view.y + rng.range(0, view.h) }; // left
  }
}

/**
 * Create an enemy. `opts`: { x, y, elapsed, elite, healthMult, speedMult }.
 * Without x/y it appears just outside a random edge of the view.
 */
export function createEnemy(type, view, rng, opts = {}) {
  const def = ENEMY_TYPES[type];
  const sc = CONFIG.scaling;
  const elapsed = opts.elapsed ?? 0;
  const elite = !!opts.elite;
  const eliteCfg = CONFIG.elite;

  let radius = rng.int(def.radius[0], def.radius[1]);
  // Bigger ones of a type are tougher: health follows where the radius fell in its range.
  const span = def.radius[1] - def.radius[0];
  const t = span ? (radius - def.radius[0]) / span : rng();
  let health = def.health[0] + (def.health[1] - def.health[0]) * t;
  health *= 1 + elapsed * sc.healthPerSecond + (elapsed / sc.healthCurve) ** 2;
  health *= opts.healthMult ?? 1;
  let speed = rng.range(def.speed[0], def.speed[1]) * (1 + Math.min(sc.speedMax, elapsed * sc.speedPerSecond));
  speed *= opts.speedMult ?? 1;
  if (elite) {
    radius = Math.round(radius * eliteCfg.radius);
    health *= eliteCfg.health;
    speed *= 1.08;
  }
  health = Math.round(health);

  let x = opts.x;
  let y = opts.y;
  if (x == null) {
    const pt = edgePoint(view, radius + CONFIG.director.spawnMargin, rng);
    x = pt.x;
    y = pt.y;
  }

  return {
    type,
    def,
    x,
    y,
    radius,
    health,
    maxHealth: health,
    speed,
    damage: Math.round(def.damage * damageScale(elapsed)),
    points: def.points * (elite ? eliteCfg.points : 1),
    xp: def.xp * (elite ? eliteCfg.xp : 1),
    elite,
    angle: rng.range(0, 6.28),
    spin: rng.range(-1.5, 1.5),
    kvx: 0, // knockback velocity
    kvy: 0,
    hitFlash: 0,
    state: "seek",
    timer: rng.range(0.6, 1.6),
    dirX: 0,
    dirY: 0,
    strafe: rng() < 0.5 ? -1 : 1,
    shots: 0,
    shotTimer: 0,
    pattern: 0,
    aiming: 0, // 0..1 warning shown before an attack
    aimX: 0, // where a sniper's shot will go
    aimY: 0,
    age: 0, // seconds alive: drives the spawn-in and idle animation
    chill: 0, // seconds of frost slow left
    wave: rng.range(0, 6.28), // phase for weaving and orbiting
    alpha: 1, // phantoms and wraiths fade
    ghost: false, // true while it can neither be hit nor hurt the player
    pulse: 0, // medic heal / graviton field animation
    dead: false,
  };
}

/** Which power-up a drop is, picked by weight. */
export function rollPowerUp(rng) {
  const weights = CONFIG.powerUps.weights;
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i + 1;
  }
  return weights.length;
}

export function createPowerUp(x, y, type) {
  return { x, y, type, life: CONFIG.powerUps.lifetime, age: 0, dead: false };
}
