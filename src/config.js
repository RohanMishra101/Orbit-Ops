// All gameplay tuning lives here. Speeds are px/s, durations are seconds.
export const CONFIG = {
  colors: {
    bg: "#0b0a14",
    bgGlow: "#1b1730",
    player: "#2ee6d6",
    enemy: "#ff3b5c",
    bullet: "#eafffd",
    enemyBullet: "#ffb347",
    xp: "#7dffb0",
    gold: "#ffd166",
    white: "#ffffff",
    shield: "#7be0ff",
  },

  step: 1 / 120, // fixed simulation step
  maxFrame: 0.25, // longest frame we will simulate after a stall

  // The arena is larger than the screen; the camera follows the player.
  world: { w: 4200, h: 2800 },

  camera: {
    follow: 7, // how quickly the camera catches up (higher = tighter)
    lookAhead: 0.16, // share of the mouse offset the camera leans toward
    overscan: 140, // how far past the arena wall the camera may show
    leash: 1500, // enemies farther than this from the player are moved back near the screen
  },

  player: {
    radius: 26,
    speed: 470,
    maxHealth: 100,
    invulnTime: 0.75,
    pushBack: 90,
    shieldAbsorb: 0.5, // a shield takes this share of the damage
    magnet: 130, // XP pickup radius
  },

  dash: {
    speed: 1500,
    time: 0.17,
    cooldown: 1.5,
    invuln: 0.3,
    novaRadius: 150,
    novaDamage: 110,
  },

  weapon: {
    damage: 50,
    bulletSpeed: 2200,
    bulletRadius: 6,
    fireRate: 6, // shots per second while the fire button is held
    rapidMult: 2,
    muzzle: 40,
    spreadAngle: 0.16, // radians between spread bullets
    sideDamage: 0.6, // damage share of the extra spread bullets
    life: 0.9,
    chainRange: 340, // how far a chain bullet looks for its next target
    critMult: 2.5,
    blastRadius: 80,
    frostTime: 1.6,
    frostSlow: 0.55, // speed share of a chilled enemy
  },

  drone: {
    orbit: 72,
    spin: 2.2,
    range: 520,
    cooldown: 0.85,
    damage: 0.45, // share of the player's bullet damage
  },

  enemyBullet: { speed: 330, radius: 9, damage: 14, life: 7 },

  // Enemies get tougher, faster and hit harder as the run goes on.
  scaling: {
    healthPerSecond: 1 / 70,
    healthCurve: 280, // adds (elapsed / this)^2, so the late game keeps up with a full build
    speedMax: 0.45,
    speedPerSecond: 1 / 700,
    damagePerSecond: 1 / 450,
    damageMax: 1.5, // at most +150%
  },

  // Elites get more common as the run goes on.
  elite: { from: 40, chance: 0.06, chancePerMinute: 0.01, maxChance: 0.16, health: 3, radius: 1.2, points: 3, xp: 4 },

  // Wave director: a threat budget that fills over time and is spent on enemies.
  director: {
    baseRate: 1.7, // threat per second at the start
    ramp: 0.042, // extra threat per second, per second of run time
    maxRate: 19,
    maxBudget: 16,
    minGap: 0.12, // shortest time between two spawns
    maxAlive: 140,
    assault: 24,
    lull: 4,
    lullRate: 0.3,
    bossRate: 0.5,
    bossEvery: 75,
    bossWarning: 3,
    bossHealthPerBoss: 0.9, // each boss has this much more health than the one before
    packChance: 0.09,
    packSize: 5,
    spawnMargin: 40,
  },

  combo: {
    window: 3, // seconds to get the next kill
    perLevel: 7, // kills per multiplier step
    maxMult: 8,
  },

  xp: {
    orbLife: 30,
    maxOrbs: 180,
    pullSpeed: 950,
    // XP needed to go from `level` to the next one.
    need: (level) => 8 + 7 * level + Math.floor(level * level * 0.8),
  },

  powerUps: {
    lifetime: 14,
    size: 44,
    boostDuration: 15,
    boostDamage: 1.6, // damage multiplier
    rapidDuration: 15,
    healAmount: 25,
    shieldAmount: 100,
    stasisDuration: 4, // enemies and their bullets stand still
    doubleDuration: 15, // score x2
    nukeDamage: 400,
    nukeRadius: 900,
    expireWarning: 2,
    dropChance: 0.075,
    maxOnField: 8,
    // Relative weights, in the order of POWER_UPS in entities.js:
    // boost, rapid, heart, shield, nuke, magnet, stasis, double.
    weights: [2, 2, 4, 2, 1, 1.5, 1, 1.5],
  },

  particles: {
    perKill: 12,
    minSpeed: 60,
    maxSpeed: 380,
    drag: 3,
    minLife: 0.35,
    maxLife: 0.9,
    max: 900,
  },

  // Must match LIMITS in supabase/functions/_shared/common.ts.
  limits: {
    maxKillsPerSecond: 18,
    killSlack: 60,
    maxScorePerKill: 240, // toughest elite, x8 combo, score x2 power-up
    bossBonus: 2400,
  },

  name: { min: 2, max: 16, pattern: /^[A-Za-z0-9 _-]+$/ },

  // Online leaderboard (Supabase). Leave empty to use the on-device leaderboard.
  // See .docs/leaderboard-setup.md.
  leaderboard: {
    supabaseUrl: "",
    supabaseAnonKey: "",
    size: 50,
  },
};
