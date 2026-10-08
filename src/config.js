// All gameplay tuning lives here. Speeds are px/s, durations are seconds.
export const CONFIG = {
  colors: {
    bg: "#2b2730",
    bgGlow: "#3a3540",
    player: "#38a3a5",
    enemy: "#ef233c",
    enemyHurt: "#b8182a",
    bullet: "#e9fdfd",
    bulletGlow: "rgba(56, 163, 165, 0.45)",
    white: "#ffffff",
    shield: "#7be0e2",
  },

  step: 1 / 120, // fixed simulation step
  maxFrame: 0.25, // longest frame we will simulate after a stall

  player: {
    radius: 30,
    speed: 520,
    maxHealth: 100,
    contactDamage: 20,
    shieldContactDamage: 10,
    invulnTime: 0.75,
    pushBack: 120,
  },

  weapon: {
    damage: 50,
    bulletSpeed: 2400,
    bulletRadius: 6,
    clickCooldown: 0.1, // minimum gap between single shots
    rapidRate: 12, // shots per second while hold-to-fire is active
    muzzle: 45,
  },

  enemy: {
    minRadius: 20,
    maxRadius: 80,
    minSpeed: 150,
    maxSpeed: 300,
    spawnMargin: 50,
  },

  // Spawn interval shrinks from start to min as the run goes on.
  spawn: {
    first: 0.6,
    start: 1.0,
    min: 0.35,
    rampPerSecond: 0.004,
  },

  powerUps: {
    lifetime: 8,
    size: 48,
    boostDuration: 20,
    boostDamage: 70,
    rapidDuration: 20,
    healAmount: 25,
    shieldAmount: 100,
    expireWarning: 2,
    // Cumulative roll thresholds: below `none` drops nothing.
    drop: { none: 0.6, boost: 0.65, rapid: 0.7, heart: 0.85 }, // rest = shield
  },

  particles: {
    perKill: 15,
    minSpeed: 40,
    maxSpeed: 260,
    drag: 2.5,
    minLife: 0.6,
    maxLife: 1.2,
  },

  // Must match the plausibility limits in supabase/functions/submit-score.
  limits: {
    maxKillsPerSecond: 3.5,
    killSlack: 10,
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
