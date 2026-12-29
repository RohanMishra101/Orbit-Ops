import { BEHAVIORS } from "./behaviors.js";
import { CONFIG } from "./config.js";
import { countType, createDirector, updateDirector } from "./director.js";
import { POWER_UPS, createEnemy, createPlayer, createPowerUp, damageScale, edgePoint, rollPowerUp } from "./entities.js";
import { Grid } from "./grid.js";
import { MAPS, dailyMap } from "./maps.js";
import { Renderer } from "./render.js";
import { SHIPS } from "./ships.js";
import { applyUpgrades, rollUpgradeChoices } from "./upgrades.js";
import { Pool, TAU, clamp, dist2, makeRng, rand, seedFromKey, sweep, todayKey } from "./util.js";

export const State = {
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  UPGRADE: "upgrade", // level-up choice on screen, simulation halted
  OVER: "over",
};

const LOW_HEALTH = 0.3;

// Random numbers for things that are not part of the seeded run (effects, moving stragglers).
const fxRng = makeRng((Math.random() * 2 ** 32) >>> 0);

// Graphics quality levels: particle share and the device-pixel-ratio cap.
const QUALITY = [
  { particles: 0.35, dpr: 1 },
  { particles: 0.65, dpr: 1.5 },
  { particles: 1, dpr: 2 },
];

/**
 * Owns the simulation. All game timing runs off one clock advanced in
 * fixed steps; there are no setTimeout/setInterval calls in gameplay.
 */
export class Game {
  constructor({ canvas, input, audio, settings, hooks }) {
    this.canvas = canvas;
    this.input = input;
    this.audio = audio;
    this.settings = settings;
    this.hooks = hooks;
    this.state = State.MENU;
    // The camera: x/y is its top-left corner in world coordinates, w/h the screen size.
    this.view = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, dpr: 1 };
    this.cosmetics = { skin: "teal", trail: "standard" };
    this.bulletPool = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0, damage: 0, pierce: 0, chain: 0, life: 0, hit: null, drone: false, dead: false }));
    this.enemyBulletPool = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, damage: 0, age: 0, life: 0, kind: "", dead: false }));
    this.particlePool = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, life: 0, maxLife: 1, color: "", dead: false }));
    this.ringPool = new Pool(() => ({ x: 0, y: 0, r0: 0, r1: 0, life: 0, maxLife: 1, color: "", width: 0, fill: false, dead: false }));
    this.orbPool = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0, value: 0, life: 0, pull: false, dead: false }));
    this.grid = new Grid(128, 480);
    // What the next run starts with: set from the profile by setLoadout().
    this.loadout = { ship: "vanguard", map: "station", perks: {} };
    this.map = MAPS.station;
    this.world = this.map.world;
    this.renderer = new Renderer(canvas);
    this.quality = QUALITY.length - 1;
    this.perf = { ema: 1 / 60, slow: 0 };
    this.hudState = {};
    this.dirty = true;
    this.camGoal = { x: 0, y: 0 };
    this.acc = 0;
    this.last = performance.now();

    this.setQuality(settings.quality);
    // Resize events arrive in bursts; the rebuild happens once, on the next frame.
    addEventListener("resize", () => (this.pendingResize = true));
    this.reset();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- lifecycle ----------

  /** Ship, map and shop perks for the runs that follow. */
  setLoadout(loadout) {
    Object.assign(this.loadout, loadout);
    if (this.state === State.MENU) this.reset();
  }

  /** The only way a run's state is created. Everything starts from CONFIG, the ship and the map. */
  reset({ mode = "normal" } = {}) {
    const old = this.run;
    if (old) {
      old.bullets.forEach((b) => this.bulletPool.release(b));
      old.enemyBullets.forEach((b) => this.enemyBulletPool.release(b));
      old.particles.forEach((p) => this.particlePool.release(p));
      old.rings.forEach((p) => this.ringPool.release(p));
      old.orbs.forEach((o) => this.orbPool.release(o));
    }
    const dailyKey = mode === "daily" ? todayKey() : null;
    const seed = dailyKey ? seedFromKey(dailyKey) : (Math.random() * 2 ** 32) >>> 0;
    const { perks } = this.loadout;
    const perk = (id) => perks[id] ?? 0;

    // A daily run is the same sector for everyone; otherwise it is the one chosen.
    const mapId = dailyKey ? dailyMap(seed) : this.loadout.map;
    const map = MAPS[mapId] ?? MAPS.station;
    if (map !== this.map) {
      this.map = map;
      this.world = map.world;
      this.grid.resize(map.world.w, map.world.h);
    }
    this.renderer.setMap(mapId);

    const shipId = SHIPS[this.loadout.ship] ? this.loadout.ship : "vanguard";
    const ship = SHIPS[shipId];
    const p = (this.player = createPlayer(this.world));
    p.ship = shipId;
    p.base = {
      health: ship.stats.health + 10 * perk("hull"),
      damage: ship.stats.damage * (1 + 0.05 * perk("weapons")),
      fireRate: ship.stats.fireRate * (1 + 0.04 * perk("reactor")),
      speed: ship.stats.speed,
      dash: ship.stats.dash,
    };
    const upgrades = { ...ship.start };
    p.maxHealth = 0;
    applyUpgrades(p, upgrades);
    p.health = p.maxHealth;
    p.shield = ship.shield ?? 0;
    this.renderer.setShip(shipId);
    this.snapCamera();
    this.run = {
      mode,
      dailyKey,
      seed,
      map: mapId,
      ship: shipId,
      xpMult: 1 + 0.08 * perk("scanner"),
      rerolls: perk("reroll"),
      revives: perk("revive"),
      spawnRng: makeRng(seed), // waves: the same for everyone on a daily run
      lootRng: makeRng(seed ^ 0x9e3779b9), // drops, upgrade choices, split spawns
      director: createDirector(),
      elapsed: 0,
      kills: 0,
      score: 0,
      killLog: [],
      combo: 0,
      comboTimer: 0,
      mult: 1,
      maxMult: 1,
      level: 0,
      xp: 0,
      xpNeed: CONFIG.xp.need(0),
      xpChain: 0,
      pendingLevels: perk("headstart"), // free picks at the start
      upgrades,
      choices: null,
      boost: 0,
      rapid: 0,
      stasis: 0,
      double: 0,
      regenBank: 0,
      heartbeat: 0,
      pulse: 0,
      shake: 0,
      hurtFlash: 0,
      flash: 0,
      hitStop: 0,
      intensity: 0,
      droneAngle: 0,
      droneCooldowns: [0, 0, 0],
      noHit: 0,
      bestNoHit: 0,
      dashes: 0,
      bosses: 0,
      banner: null,
      enemies: [],
      bullets: [],
      enemyBullets: [],
      particles: [],
      rings: [],
      orbs: [],
      powerUps: [],
      hazards: [], // shells on their way down: { x, y, radius, delay, maxDelay, damage }
      texts: [],
    };
  }

  setState(next) {
    const prev = this.state;
    this.state = next;
    this.dirty = true;
    // The level-up screen keeps held movement keys so play continues smoothly.
    this.input.setEnabled(next === State.PLAYING, next === State.UPGRADE);
    this.hooks.onState?.(next, prev);
  }

  start(opts) {
    this.reset(opts);
    // The sector's roster, plus the types other enemies spawn.
    this.renderer.warm([...this.map.roster, ...this.map.bosses, "mini", "mine", "gnat", "splitter", "weaver"]);
    this.last = performance.now();
    this.acc = 0;
    this.setState(State.PLAYING);
  }

  pause() {
    if (this.state === State.PLAYING) this.setState(State.PAUSED);
  }

  resume() {
    if (this.state !== State.PAUSED) return;
    this.last = performance.now();
    this.acc = 0;
    this.setState(State.PLAYING);
  }

  quitToMenu() {
    this.reset();
    this.setState(State.MENU);
  }

  gameOver() {
    const r = this.run;
    const p = this.player;
    this.burst(p.x, p.y, 60, this.renderer.skinColor(this.cosmetics.skin), 1.6);
    this.ring(p.x, p.y, 10, 320, 0.7, "#ffffff", 8);
    r.flash = 0.6;
    this.addShake(24);
    this.setState(State.OVER);
    this.hooks.onGameOver?.({
      score: r.score,
      kills: r.kills,
      durationMs: Math.round(r.elapsed * 1000),
      killLog: r.killLog.slice(),
      mode: r.mode,
      dailyKey: r.dailyKey,
      maxMult: r.maxMult,
      level: r.level,
      bosses: r.bosses,
      wave: r.director.wave,
      dashes: r.dashes,
      bestNoHit: Math.max(r.bestNoHit, r.noHit),
      map: r.map,
      ship: r.ship,
    });
  }

  setCosmetics(cosmetics) {
    Object.assign(this.cosmetics, cosmetics);
    this.renderer.setCosmetics(this.cosmetics);
    this.dirty = true;
  }

  /** "auto" starts high and steps down if frames run long; "high"/"medium"/"low" are fixed. */
  setQuality(mode) {
    this.quality = { low: 0, medium: 1 }[mode] ?? 2;
    this.perf.slow = 0;
    this.resize();
  }

  resize() {
    const q = QUALITY[this.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
    const w = innerWidth;
    const h = innerHeight;
    const v = this.view;
    Object.assign(v, { w, h, cx: w / 2, cy: h / 2, dpr });
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.grid.resize(this.world.w, this.world.h);
    this.renderer.resize(v, this.quality);
    this.dirty = true;
    if (this.player) this.snapCamera();
  }

  // ---------- camera ----------

  /** Where the camera wants to be: centred on the player, leaning toward where they aim. */
  cameraTarget(out) {
    const v = this.view;
    const p = this.player;
    const c = CONFIG.camera;
    const world = this.world;
    const look = this.input.lookOffset(v.w, v.h);
    out.x = this.clampCamera(p.x + look.x * c.lookAhead - v.w / 2, v.w, world.w);
    out.y = this.clampCamera(p.y + look.y * c.lookAhead - v.h / 2, v.h, world.h);
    return out;
  }

  /** Keep the view inside the arena (plus a little overscan); centre it if the screen is larger. */
  clampCamera(value, screen, world) {
    const over = CONFIG.camera.overscan;
    const max = world - screen + over;
    return max < -over ? (world - screen) / 2 : clamp(value, -over, max);
  }

  snapCamera() {
    this.cameraTarget(this.view);
  }

  updateCamera(dt) {
    const v = this.view;
    const t = this.cameraTarget(this.camGoal);
    const k = 1 - Math.exp(-CONFIG.camera.follow * dt);
    v.x += (t.x - v.x) * k;
    v.y += (t.y - v.y) * k;
  }

  // ---------- loop ----------

  frame(now) {
    const dt = Math.min((now - this.last) / 1000, CONFIG.maxFrame);
    this.last = now;
    if (this.pendingResize) {
      this.pendingResize = false;
      this.resize();
    }

    if (this.state === State.PLAYING) {
      this.trackPerformance(dt);
      const r = this.run;
      if (r.hitStop > 0) {
        r.hitStop -= dt; // a few frozen frames on big hits
      } else {
        this.acc += dt;
        const step = CONFIG.step;
        while (this.acc >= step && this.state === State.PLAYING && this.run.hitStop <= 0) {
          this.update(step);
          this.acc -= step;
        }
        if (this.run.hitStop > 0) this.acc = 0;
      }
    } else if (this.state === State.OVER) {
      this.updateEffects(dt);
    }
    if (this.state === State.MENU) this.renderer.updateAttract(dt, this.view);

    // A frozen screen (pause, level-up, a settled game-over) is drawn once, not every frame.
    if (this.dirty || !this.isStill()) {
      this.renderer.render(this);
      this.dirty = false;
    }
    this.hooks.onFrame?.(this.hud());
    requestAnimationFrame((t) => this.frame(t));
  }

  /** True when nothing on the canvas is changing. */
  isStill() {
    if (this.state === State.PAUSED || this.state === State.UPGRADE) return true;
    if (this.state !== State.OVER) return false;
    const r = this.run;
    return !r.particles.length && !r.rings.length && !r.texts.length && r.shake <= 0 && r.flash <= 0 && r.hurtFlash <= 0;
  }

  /** In auto mode, drop one quality level when frames stay slow for a while. */
  trackPerformance(dt) {
    const perf = this.perf;
    perf.ema += (dt - perf.ema) * 0.05;
    if (this.settings.quality !== "auto" || this.quality === 0) return;
    if (perf.ema > 1 / 45) perf.slow += dt;
    else perf.slow = Math.max(0, perf.slow - dt);
    if (perf.slow > 2.5) {
      this.quality -= 1;
      perf.slow = 0;
      perf.ema = 1 / 60;
      this.resize();
    }
  }

  update(dt) {
    const r = this.run;
    const p = this.player;
    r.elapsed += dt;
    r.noHit += dt;

    this.updatePlayer(dt);
    this.updateCamera(dt);
    this.tickPowerUpTimers(dt);
    this.updateFiring(dt);
    this.updateDrones(dt);
    updateDirector(this, dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updateEnemyBullets(dt);
    this.updateHazards(dt);
    this.collidePlayer();
    this.updateOrbs(dt);
    this.updatePowerUps(dt);
    this.updateCombo(dt);
    this.updateEffects(dt);
    this.updateMood(dt);

    sweep(r.enemies);
    sweep(r.bullets, (b) => this.bulletPool.release(b));
    sweep(r.enemyBullets, (b) => this.enemyBulletPool.release(b));
    sweep(r.orbs, (o) => this.orbPool.release(o));
    sweep(r.powerUps);

    if (p.health <= 0) {
      if (r.revives > 0) this.revive();
      else this.gameOver();
    } else if (r.pendingLevels > 0) this.offerUpgrades();
  }

  // ---------- player ----------

  updatePlayer(dt) {
    const p = this.player;
    const v = this.view;
    const world = this.world;
    const axis = this.input.moveAxis();
    // The mouse is in screen coordinates, so aim from the player's place on screen.
    p.angle = this.input.aimAngle(p.x - v.x, p.y - v.y, p.angle);
    p.invuln = Math.max(0, p.invuln - dt);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);

    if (this.input.consumeDash() && p.dashCooldown <= 0 && p.dashTime <= 0) this.startDash(axis);

    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vx = p.dashX * CONFIG.dash.speed;
      p.vy = p.dashY * CONFIG.dash.speed;
      p.ghostTimer -= dt;
      if (p.ghostTimer <= 0) {
        p.ghostTimer = 0.025;
        this.ring(p.x, p.y, p.radius, p.radius * 0.6, 0.22, this.renderer.skinColor(this.cosmetics.skin), 0, true);
      }
    } else {
      // Frost shots slow the ship; gravitons drag it toward them.
      const speed = p.speed * (p.slow > 0 ? 0.6 : 1);
      p.vx = axis.x * speed + p.pullX;
      p.vy = axis.y * speed + p.pullY;
    }
    p.slow = Math.max(0, p.slow - dt);
    p.pullX = p.pullY = 0;
    p.x = clamp(p.x + p.vx * dt, p.radius, world.w - p.radius);
    p.y = clamp(p.y + p.vy * dt, p.radius, world.h - p.radius);

    if (p.regen > 0 && p.health < p.maxHealth) p.health = Math.min(p.maxHealth, p.health + p.regen * dt);
  }

  /** Dash in the move direction, or where the player aims when standing still. */
  startDash(axis) {
    const p = this.player;
    const r = this.run;
    const d = CONFIG.dash;
    const len = Math.hypot(axis.x, axis.y);
    if (len > 0.2) {
      p.dashX = axis.x / len;
      p.dashY = axis.y / len;
    } else {
      p.dashX = Math.cos(p.angle);
      p.dashY = Math.sin(p.angle);
    }
    p.dashTime = d.time;
    p.dashCooldown = p.dashCooldownMax;
    p.invuln = Math.max(p.invuln, d.invuln);
    p.ghostTimer = 0;
    r.dashes += 1;
    this.audio.play("dash");
    this.burst(p.x, p.y, 8, "#ffffff", 0.6);

    if (p.nova > 0) {
      const radius = d.novaRadius + 50 * (p.nova - 1);
      const damage = d.novaDamage * p.nova * p.damageMult;
      this.ring(p.x, p.y, p.radius, radius, 0.35, "#ff4fd8", 10);
      this.audio.play("nova");
      this.addShake(8);
      const enemies = r.enemies;
      for (let i = 0, n = enemies.length; i < n; i++) {
        const e = enemies[i];
        if (e.dead) continue;
        const reach = radius + e.radius;
        const d2 = dist2(p.x, p.y, e.x, e.y);
        if (d2 > reach * reach) continue;
        const len2 = Math.sqrt(d2) || 1;
        this.damageEnemy(e, damage, (e.x - p.x) / len2, (e.y - p.y) / len2, 520);
      }
      for (const b of r.enemyBullets) {
        if (dist2(p.x, p.y, b.x, b.y) < radius * radius) {
          b.dead = true;
          this.burst(b.x, b.y, 3, CONFIG.colors.enemyBullet, 0.4);
        }
      }
    }
  }

  tickPowerUpTimers(dt) {
    const r = this.run;
    const warn = CONFIG.powerUps.expireWarning;
    r.stasis = Math.max(0, r.stasis - dt);
    for (const key of ["boost", "rapid", "double"]) {
      const before = r[key];
      if (before <= 0) continue;
      r[key] = Math.max(0, before - dt);
      if (before > warn && r[key] <= warn) this.audio.play("expire");
    }
  }

  updateFiring(dt) {
    const p = this.player;
    const w = CONFIG.weapon;
    p.fireCooldown -= dt;
    const rapid = this.run.rapid > 0;
    const clicked = this.input.consumeFire();
    if (!clicked && !this.input.isFiring()) return;
    if (p.fireCooldown > 0) {
      if (clicked) this.input.firePending = true; // keep the click until the gun is ready
      return;
    }
    p.fireCooldown = 1 / (p.fireRate * (rapid ? w.rapidMult : 1));
    p.muzzleFlash = 0.06;

    const damage = this.bulletDamage();
    for (let i = -p.spread; i <= p.spread; i++) {
      this.fireBullet(p.x, p.y, p.angle + i * w.spreadAngle, i === 0 ? damage : damage * w.sideDamage, w.muzzle, false);
    }
    this.audio.play("shoot", { pitch: rapid ? 1.12 : 1, volume: rapid ? 0.7 : 1 });
  }

  bulletDamage() {
    const boost = this.run.boost > 0 ? CONFIG.powerUps.boostDamage : 1;
    return CONFIG.weapon.damage * this.player.damageMult * boost;
  }

  fireBullet(x, y, angle, damage, offset, drone) {
    const p = this.player;
    const w = CONFIG.weapon;
    const b = this.bulletPool.acquire();
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    b.x = x + cos * offset;
    b.y = y + sin * offset;
    b.vx = cos * w.bulletSpeed;
    b.vy = sin * w.bulletSpeed;
    b.damage = damage;
    b.pierce = drone ? 0 : p.pierce;
    b.chain = drone ? 0 : p.chain;
    b.life = w.life;
    b.hit = null;
    b.drone = drone;
    this.run.bullets.push(b);
  }

  /** Drones circle the player and each shoots the nearest enemy in range. */
  updateDrones(dt) {
    const p = this.player;
    if (!p.drones) return;
    const r = this.run;
    const cfg = CONFIG.drone;
    r.droneAngle = (r.droneAngle + cfg.spin * dt) % TAU;
    for (let i = 0; i < p.drones; i++) {
      r.droneCooldowns[i] -= dt;
      if (r.droneCooldowns[i] > 0) continue;
      const a = r.droneAngle + (i / p.drones) * TAU;
      const x = p.x + Math.cos(a) * cfg.orbit;
      const y = p.y + Math.sin(a) * cfg.orbit;
      let best = null;
      let bestD = cfg.range * cfg.range;
      for (const e of r.enemies) {
        if (e.dead || e.ghost) continue;
        const d2 = dist2(x, y, e.x, e.y);
        if (d2 < bestD) {
          bestD = d2;
          best = e;
        }
      }
      if (!best) {
        r.droneCooldowns[i] = 0.15; // look again shortly
        continue;
      }
      r.droneCooldowns[i] = cfg.cooldown;
      this.fireBullet(x, y, Math.atan2(best.y - y, best.x - x), this.bulletDamage() * cfg.damage, 8, true);
      this.audio.play("droneShoot");
    }
  }

  // ---------- enemies ----------

  spawnEnemy(type, opts = {}, rng = this.run.lootRng) {
    const r = this.run;
    const mods = this.map.mods;
    const e = createEnemy(type, this.view, rng, {
      ...opts,
      elapsed: r.elapsed,
      healthMult: (opts.healthMult ?? 1) * mods.health,
      speedMult: (opts.speedMult ?? 1) * mods.speed,
    });
    r.enemies.push(e);
    return e;
  }

  countType(type) {
    return countType(this.run.enemies, type);
  }

  /** Repair the damaged enemies around `e` by a share of their health. Returns how many it helped. */
  healAround(e, radius, share) {
    let healed = 0;
    const enemies = this.run.enemies;
    for (let i = 0, n = enemies.length; i < n; i++) {
      const o = enemies[i];
      if (o.dead || o === e || o.def.boss || o.health >= o.maxHealth) continue;
      if (dist2(e.x, e.y, o.x, o.y) > radius * radius) continue;
      o.health = Math.min(o.maxHealth, o.health + o.maxHealth * share);
      healed += 1;
    }
    if (healed) this.ring(e.x, e.y, e.radius, radius, 0.5, e.def.color, 3);
    return healed;
  }

  updateEnemies(dt) {
    const r = this.run;
    const p = this.player;
    const enemies = r.enemies;
    const grid = this.grid;
    const drag = Math.exp(-7 * dt);
    const frozen = r.stasis > 0;
    const leash = CONFIG.camera.leash;
    const leash2 = leash * leash;
    const slow = CONFIG.weapon.frostSlow - (p.frost > 1 ? 0.15 : 0);
    grid.clear();
    for (let i = 0, n = enemies.length; i < n; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      e.age += dt;
      if (!frozen) {
        let edt = dt;
        if (e.chill > 0) {
          e.chill -= dt;
          edt *= slow;
        }
        BEHAVIORS[e.def.ai](e, this, edt);
        if (e.dead) continue; // a bomber that just went off
      }
      if (e.kvx || e.kvy) {
        e.x += e.kvx * dt;
        e.y += e.kvy * dt;
        e.kvx *= drag;
        e.kvy *= drag;
        if (Math.abs(e.kvx) + Math.abs(e.kvy) < 2) e.kvx = e.kvy = 0;
      }
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      // Left far behind: bring it back to just outside the screen, so the
      // player can't simply outrun the whole wave.
      if (!e.def.boss && e.speed > 0 && dist2(p.x, p.y, e.x, e.y) > leash2) {
        const at = edgePoint(this.view, e.radius + CONFIG.director.spawnMargin, fxRng);
        e.x = at.x;
        e.y = at.y;
        e.state = "seek";
        e.aiming = 0;
      }
      grid.insert(e, CONFIG.weapon.bulletRadius);
    }

    // Soft separation so enemies don't stack on one spot. Bigger ones barely move.
    for (let i = 0, n = enemies.length; i < n; i++) {
      const e = enemies[i];
      if (e.dead || e.def.boss) continue;
      const cell = grid.at(e.x, e.y);
      for (let j = 0; j < cell.length; j++) {
        const o = cell[j];
        if (o === e) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const min = (e.radius + o.radius) * 0.9;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = ((min - d) / d) * (o.radius / (e.radius + o.radius)) * Math.min(1, 10 * dt);
        e.x += dx * push;
        e.y += dy * push;
      }
    }
  }

  /**
   * A bomber or mine going off. `hurtsPlayer` is true when its own fuse ran out
   * and false when the player shot it; either way the blast damages other enemies.
   */
  explode(e, hurtsPlayer) {
    const r = this.run;
    const p = this.player;
    const radius = e.def.blast;
    e.dead = true;
    this.ring(e.x, e.y, e.radius, radius, 0.4, e.def.color, 12);
    this.ring(e.x, e.y, 0, radius, 0.25, "#ffffff", 0, true);
    this.burst(e.x, e.y, 26, e.def.color, 1.5);
    this.burst(e.x, e.y, 10, "#ff7a45", 1.1);
    this.addShake(11);
    this.audio.play("bomb");
    const damage = 160 * (1 + r.elapsed * CONFIG.scaling.healthPerSecond);
    const enemies = r.enemies;
    for (let i = 0, n = enemies.length; i < n; i++) {
      const o = enemies[i];
      if (o.dead || o === e) continue;
      const reach = radius + o.radius;
      const d2 = dist2(e.x, e.y, o.x, o.y);
      if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) || 1;
      this.damageEnemy(o, damage, (o.x - e.x) / d, (o.y - e.y) / d, 380);
    }
    if (hurtsPlayer) {
      const reach = radius + p.radius * 0.5;
      if (dist2(e.x, e.y, p.x, p.y) < reach * reach) this.hurtPlayer(e.damage, e.x, e.y, 120);
    }
  }

  /** `kind`: "" (normal), "frost" (slows the ship) or "sniper" (fast and heavy). */
  fireEnemyBullet(x, y, angle, speedMult = 1, kind = "") {
    const cfg = CONFIG.enemyBullet;
    const b = this.enemyBulletPool.acquire();
    b.x = x;
    b.y = y;
    b.vx = Math.cos(angle) * cfg.speed * speedMult;
    b.vy = Math.sin(angle) * cfg.speed * speedMult;
    b.r = kind === "sniper" ? 7 : cfg.radius;
    b.damage = Math.round((kind === "sniper" ? 26 : kind === "frost" ? 9 : cfg.damage) * damageScale(this.run.elapsed));
    b.kind = kind;
    b.age = 0;
    b.life = cfg.life;
    this.run.enemyBullets.push(b);
  }

  /** A shell that lands at x, y after `delay` seconds. The renderer draws the warning circle. */
  addHazard(x, y, radius, delay, damage) {
    const { w, h } = this.world;
    damage = Math.round(damage * damageScale(this.run.elapsed));
    this.run.hazards.push({ x: clamp(x, 0, w), y: clamp(y, 0, h), radius, delay, maxDelay: delay, damage, dead: false });
  }

  updateHazards(dt) {
    const r = this.run;
    const p = this.player;
    if (!r.hazards.length || r.stasis > 0) return;
    for (const hz of r.hazards) {
      if (hz.dead) continue;
      hz.delay -= dt;
      if (hz.delay > 0) continue;
      hz.dead = true;
      this.ring(hz.x, hz.y, hz.radius * 0.3, hz.radius, 0.35, "#ffb02e", 10);
      this.ring(hz.x, hz.y, 0, hz.radius, 0.22, "#ffffff", 0, true);
      this.burst(hz.x, hz.y, 14, "#ffb02e", 1.2);
      this.audio.play("bomb", { volume: 0.7 });
      const reach = hz.radius + p.radius * 0.4;
      if (dist2(hz.x, hz.y, p.x, p.y) < reach * reach) this.hurtPlayer(hz.damage, hz.x, hz.y, 60);
      else if (dist2(hz.x, hz.y, p.x, p.y) < 500 * 500) this.addShake(6);
    }
    sweep(r.hazards);
  }

  // ---------- bullets ----------

  /** Moves the player's bullets and resolves hits through the grid. */
  updateBullets(dt) {
    const world = this.world;
    const w = CONFIG.weapon;
    const p = this.player;
    const m = 30;
    const br = w.bulletRadius;
    const grid = this.grid;
    for (const b of this.run.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -m || b.x > world.w + m || b.y < -m || b.y > world.h + m) {
        b.dead = true;
        continue;
      }

      const cell = grid.at(b.x, b.y);
      for (let i = 0; i < cell.length; i++) {
        const e = cell[i];
        if (e.dead || e.ghost || e === b.hit) continue;
        const rr = br + e.radius;
        if (dist2(b.x, b.y, e.x, e.y) >= rr * rr) continue;
        this.hitEnemy(b, e);
        break;
      }
    }
  }

  /** One bullet landing on one enemy: damage, crits, frost, blast, then pierce / chain / stop. */
  hitEnemy(b, e) {
    const p = this.player;
    const w = CONFIG.weapon;
    const speed = Math.hypot(b.vx, b.vy) || 1;
    const nx = b.vx / speed;
    const ny = b.vy / speed;
    let damage = b.damage;
    // A guardian's shield stops most of a shot that comes in from the front.
    if (e.def.frontShield && nx * Math.cos(e.angle) + ny * Math.sin(e.angle) < -0.35) {
      this.ring(b.x, b.y, 4, 26, 0.18, CONFIG.colors.shield, 3);
      this.audio.play("deflect");
      this.damageEnemy(e, damage * 0.12, nx, ny, 20);
      b.dead = true;
      return;
    }
    if (p.crit > 0 && Math.random() < p.crit) {
      damage *= w.critMult;
      this.run.texts.push({ x: e.x, y: e.y - e.radius - 6, text: `${Math.round(damage)}!`, life: 0.5, maxLife: 0.5, color: "#ffe066" });
      this.audio.play("crit");
    }
    if (p.frost > 0) e.chill = w.frostTime * (p.frost > 1 ? 1.5 : 1);
    this.spark(b.x, b.y, e.def.color);
    this.damageEnemy(e, damage, nx, ny, b.drone ? 60 : 150);

    if (p.blast > 0 && !b.drone) {
      const radius = w.blastRadius;
      const splash = damage * 0.3 * p.blast;
      this.ring(b.x, b.y, 8, radius, 0.22, "#ff9a3d", 5);
      const enemies = this.run.enemies;
      for (let i = 0, n = enemies.length; i < n; i++) {
        const o = enemies[i];
        if (o.dead || o === e) continue;
        const reach = radius + o.radius;
        const d2 = dist2(b.x, b.y, o.x, o.y);
        if (d2 > reach * reach) continue;
        const d = Math.sqrt(d2) || 1;
        this.damageEnemy(o, splash, (o.x - b.x) / d, (o.y - b.y) / d, 90);
      }
    }

    if (b.pierce > 0) {
      b.pierce -= 1;
      b.hit = e; // don't hit the same enemy again while passing through
      return;
    }
    if (b.chain > 0) {
      // Jump to the nearest other enemy in range.
      let best = null;
      let bestD = w.chainRange * w.chainRange;
      for (const o of this.run.enemies) {
        if (o.dead || o.ghost || o === e) continue;
        const d2 = dist2(b.x, b.y, o.x, o.y);
        if (d2 < bestD) {
          bestD = d2;
          best = o;
        }
      }
      if (best) {
        const d = Math.sqrt(bestD) || 1;
        b.vx = ((best.x - b.x) / d) * speed;
        b.vy = ((best.y - b.y) / d) * speed;
        b.chain -= 1;
        b.hit = e;
        b.life = Math.max(b.life, 0.3);
        this.audio.play("ricochet");
        return;
      }
    }
    b.dead = true;
  }

  updateEnemyBullets(dt) {
    const world = this.world;
    const p = this.player;
    const m = 200;
    const frozen = this.run.stasis > 0;
    for (const b of this.run.enemyBullets) {
      if (b.dead) continue;
      if (!frozen) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.age += dt;
      }
      if (b.age > b.life || b.x < -m || b.x > world.w + m || b.y < -m || b.y > world.h + m) {
        b.dead = true;
        continue;
      }
      const rr = p.radius * 0.8 + b.r;
      if (p.invuln <= 0 && dist2(p.x, p.y, b.x, b.y) < rr * rr) {
        b.dead = true;
        if (b.kind === "frost") p.slow = 1.6;
        this.hurtPlayer(b.damage, b.x, b.y, 30);
      }
    }
  }

  /** nx, ny: direction of the hit, used for knockback. */
  damageEnemy(e, damage, nx, ny, knock) {
    if (e.dead || e.ghost) return;
    e.health -= damage;
    e.hitFlash = 0.08;
    const k = (knock * 25) / e.radius;
    e.kvx += nx * k;
    e.kvy += ny * k;
    if (e.health <= 0) this.killEnemy(e);
    else this.audio.play(e.def.boss ? "bossHit" : "hit");
  }

  killEnemy(e) {
    const r = this.run;
    const d = r.director;
    const p = this.player;
    e.dead = true;
    r.kills += 1;
    r.killLog.push(Math.round(r.elapsed * 1000));

    // Combo: quick kills raise the score multiplier.
    const cc = CONFIG.combo;
    r.combo += 1;
    r.comboTimer = p.comboWindow;
    const mult = Math.min(cc.maxMult, 1 + Math.floor(r.combo / cc.perLevel));
    if (mult > r.mult) {
      this.audio.play("comboUp", { level: mult });
      r.texts.push({ x: p.x, y: p.y - p.radius - 24, text: `Combo x${mult}`, life: 1, maxLife: 1, big: true, color: CONFIG.colors.gold });
    }
    r.mult = mult;
    r.maxMult = Math.max(r.maxMult, mult);
    const gained = e.points * mult * (r.double > 0 ? 2 : 1);
    r.score += gained;
    r.texts.push({ x: e.x, y: e.y, text: `+${gained}`, life: 0.8, maxLife: 0.8, color: mult > 1 ? CONFIG.colors.gold : "#ffffff" });

    const big = e.radius > 50;
    const boss = !!e.def.boss;
    this.burst(e.x, e.y, CONFIG.particles.perKill + Math.round(e.radius / 3), e.def.color, 1 + e.radius / 80);
    this.ring(e.x, e.y, e.radius * 0.6, e.radius * (boss ? 4 : 2.2), boss ? 0.7 : 0.3, e.elite ? CONFIG.colors.gold : e.def.color, boss ? 10 : 4);
    this.addShake(boss ? 26 : big ? 12 : 5);
    if (boss) {
      r.hitStop = 0.22;
      r.flash = 0.7;
      this.audio.play("bossDie");
      this.audio.duck(0.3, 0.8);
    } else {
      if (big || e.elite) r.hitStop = 0.035;
      this.audio.play(big ? "explodeBig" : "explode", { size: e.radius, combo: mult });
    }
    if (e.def.blast) this.explode(e, false);

    this.dropXp(e.x, e.y, e.xp, e.radius);

    const pu = CONFIG.powerUps;
    if (e.def.drop || e.elite || r.lootRng() < pu.dropChance * p.luck) this.dropPowerUp(e.x, e.y, rollPowerUp(r.lootRng));

    if (e.def.split) {
      const { type, count } = e.def.split;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + r.lootRng() * TAU;
        const m = this.spawnEnemy(type, { x: e.x + Math.cos(a) * 18, y: e.y + Math.sin(a) * 18 });
        m.kvx = Math.cos(a) * 320;
        m.kvy = Math.sin(a) * 320;
      }
      this.audio.play("split");
    }

    if (boss) {
      d.bossAlive = false;
      d.bossWarned = false;
      d.bossCount += 1;
      d.nextBoss = r.elapsed + CONFIG.director.bossEvery;
      r.bosses += 1;
      this.dropPowerUp(e.x + 50, e.y, 3); // always a repair as well
      for (const b of r.enemyBullets) b.dead = true;
      this.announce("Boss destroyed", `+${gained} score`);
    }
  }

  dropPowerUp(x, y, type) {
    const r = this.run;
    const { w, h } = this.world;
    if (r.powerUps.length >= CONFIG.powerUps.maxOnField) return;
    r.powerUps.push(createPowerUp(clamp(x, 40, w - 40), clamp(y, 40, h - 40), type));
  }

  dropXp(x, y, value, radius) {
    const r = this.run;
    const { w, h } = this.world;
    if (r.orbs.length >= CONFIG.xp.maxOrbs) {
      // Field is full: add the value to an existing orb instead.
      r.orbs[r.orbs.length - 1].value += value;
      return;
    }
    const count = Math.min(6, Math.ceil(value / 3));
    for (let i = 0; i < count; i++) {
      const o = this.orbPool.acquire();
      const a = rand(0, TAU);
      const s = rand(40, 160);
      o.x = clamp(x + Math.cos(a) * radius * 0.4, 12, w - 12);
      o.y = clamp(y + Math.sin(a) * radius * 0.4, 12, h - 12);
      o.vx = Math.cos(a) * s;
      o.vy = Math.sin(a) * s;
      o.value = value / count;
      o.life = CONFIG.xp.orbLife;
      o.pull = false;
      r.orbs.push(o);
    }
  }

  // ---------- player damage ----------

  collidePlayer() {
    const p = this.player;
    if (p.invuln > 0) return;
    for (const e of this.run.enemies) {
      if (e.dead || e.ghost) continue;
      const rr = p.radius * 0.85 + e.radius;
      if (dist2(p.x, p.y, e.x, e.y) >= rr * rr) continue;
      this.hurtPlayer(e.damage, e.x, e.y, CONFIG.player.pushBack);
      break;
    }
  }

  hurtPlayer(damage, fromX, fromY, push) {
    const p = this.player;
    const pc = CONFIG.player;
    const r = this.run;
    if (p.invuln > 0) return;

    if (p.shield > 0) {
      p.shield = Math.max(0, p.shield - damage * pc.shieldAbsorb);
      this.audio.play(p.shield > 0 ? "shieldHit" : "shieldBreak");
      if (p.shield <= 0) this.ring(p.x, p.y, p.radius, p.radius * 3, 0.4, CONFIG.colors.shield, 5);
      p.invuln = pc.invulnTime * 0.5;
    } else {
      p.health = Math.max(0, p.health - damage);
      p.invuln = pc.invulnTime;
      r.hurtFlash = 1;
      r.hitStop = 0.05;
      r.bestNoHit = Math.max(r.bestNoHit, r.noHit);
      r.noHit = 0;
      if (r.mult > 1) this.audio.play("comboBreak");
      r.combo = 0;
      r.mult = 1;
      this.audio.play("hurt");
      this.audio.duck(0.45);
    }
    this.addShake(14);

    // Push the player away from what hit them, clamped to the screen.
    const d = Math.hypot(fromX - p.x, fromY - p.y) || 1;
    const { w, h } = this.world;
    p.x = clamp(p.x - ((fromX - p.x) / d) * push, p.radius, w - p.radius);
    p.y = clamp(p.y - ((fromY - p.y) / d) * push, p.radius, h - p.radius);
  }

  // ---------- pickups, XP and upgrades ----------

  updateOrbs(dt) {
    const p = this.player;
    const cfg = CONFIG.xp;
    const drag = Math.exp(-4 * dt);
    const magnet2 = p.magnet * p.magnet;
    const take = p.radius + 10;
    for (const o of this.run.orbs) {
      o.life -= dt;
      if (o.life <= 0) {
        o.dead = true;
        continue;
      }
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < take * take) {
        o.dead = true;
        this.collectXp(o.value);
        continue;
      }
      if (!o.pull && d2 < magnet2) o.pull = true;
      if (o.pull) {
        const d = Math.sqrt(d2) || 1;
        o.vx = (dx / d) * cfg.pullSpeed;
        o.vy = (dy / d) * cfg.pullSpeed;
      } else {
        o.vx *= drag;
        o.vy *= drag;
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
    }
  }

  collectXp(value) {
    const r = this.run;
    r.xp += value * r.xpMult;
    r.xpChain = Math.min(12, r.xpChain + 1);
    this.audio.play("xp", { step: r.xpChain });
    while (r.xp >= r.xpNeed) {
      r.xp -= r.xpNeed;
      r.level += 1;
      r.xpNeed = CONFIG.xp.need(r.level);
      r.pendingLevels += 1;
    }
  }

  offerUpgrades() {
    const r = this.run;
    const p = this.player;
    r.choices = rollUpgradeChoices(r.upgrades, r.lootRng);
    this.ring(p.x, p.y, p.radius, 260, 0.5, CONFIG.colors.xp, 6);
    this.audio.play("levelUp");
    this.setState(State.UPGRADE);
    this.hooks.onUpgradeOffer?.(r.choices, r.level, r.rerolls);
  }

  /** Swap the cards on offer for new ones. Rerolls are bought in the shop. */
  rerollUpgrades() {
    const r = this.run;
    if (this.state !== State.UPGRADE || r.rerolls <= 0) return;
    r.rerolls -= 1;
    r.choices = rollUpgradeChoices(r.upgrades, r.lootRng);
    this.audio.play("uiClick");
    this.hooks.onUpgradeOffer?.(r.choices, r.level, r.rerolls);
  }

  /** The Emergency Core perk: back to half health, with a blast that clears some room. */
  revive() {
    const r = this.run;
    const p = this.player;
    r.revives -= 1;
    p.health = Math.ceil(p.maxHealth / 2);
    this.nuke();
    p.invuln = 2.5;
    this.announce("Emergency core", "Back in the fight");
  }

  /** Called by the UI with the index of the card the player picked. */
  chooseUpgrade(index) {
    if (this.state !== State.UPGRADE) return;
    const r = this.run;
    const p = this.player;
    const choice = r.choices?.[index];
    if (!choice) return;

    if (choice.id === "repair") {
      p.health = Math.min(p.maxHealth, p.health + 50);
    } else {
      // Upgrades and masteries are both kept as levels and applied together.
      r.upgrades[choice.id] = (r.upgrades[choice.id] ?? 0) + 1;
      applyUpgrades(p, r.upgrades);
      if (choice.id === "vitality") p.health = Math.min(p.maxHealth, p.health + 25);
      if (choice.id === "m_hull") p.health = Math.min(p.maxHealth, p.health + 15);
    }
    this.audio.play("upgrade");
    r.texts.push({ x: p.x, y: p.y - p.radius - 10, text: choice.name, life: 1.2, maxLife: 1.2, big: true, color: choice.color });
    r.choices = null;
    r.pendingLevels -= 1;

    if (r.pendingLevels > 0) {
      this.offerUpgrades();
      return;
    }
    p.invuln = Math.max(p.invuln, 0.7); // a moment to get your bearings
    this.last = performance.now();
    this.acc = 0;
    this.setState(State.PLAYING);
  }

  updatePowerUps(dt) {
    const p = this.player;
    const reach = p.radius + CONFIG.powerUps.size / 2;
    for (const u of this.run.powerUps) {
      u.age += dt;
      u.life -= dt;
      if (u.life <= 0) {
        u.dead = true;
        continue;
      }
      if (dist2(p.x, p.y, u.x, u.y) < reach * reach) {
        u.dead = true;
        this.applyPowerUp(u.type);
      }
    }
  }

  applyPowerUp(type) {
    const p = this.player;
    const cfg = CONFIG.powerUps;
    const r = this.run;
    let label = "";
    switch (type) {
      case 1:
        r.boost = cfg.boostDuration; // picking it up again refreshes it
        label = "Damage up";
        break;
      case 2:
        r.rapid = cfg.rapidDuration;
        label = "Rapid fire";
        break;
      case 3: {
        // Health caps at max; any extra repair becomes shield.
        const overflow = Math.max(0, p.health + cfg.healAmount - p.maxHealth);
        p.health = Math.min(p.maxHealth, p.health + cfg.healAmount);
        if (overflow) p.shield = Math.min(cfg.shieldAmount, p.shield + overflow);
        label = `+${cfg.healAmount} HP`;
        break;
      }
      case 4:
        p.shield = cfg.shieldAmount;
        label = "Shield";
        break;
      case 5:
        this.nuke();
        label = "Nova bomb";
        break;
      case 6:
        for (const o of r.orbs) o.pull = true;
        label = "Shard magnet";
        break;
      case 7:
        r.stasis = cfg.stasisDuration;
        label = "Stasis";
        break;
      case 8:
        r.double = cfg.doubleDuration;
        label = "Score x2";
        break;
    }
    const color = POWER_UPS[type]?.color ?? "#ffffff";
    this.audio.play("pickup", { type });
    this.ring(p.x, p.y, p.radius, p.radius * 2.6, 0.35, color, 5);
    r.texts.push({ x: p.x, y: p.y - p.radius - 10, text: label, life: 1.1, maxLife: 1.1, big: true, color });
  }

  /** Nova bomb: heavy damage to everything near the player (bosses take half) and no more bullets. */
  nuke() {
    const r = this.run;
    const p = this.player;
    const cfg = CONFIG.powerUps;
    const damage = cfg.nukeDamage * (1 + r.elapsed * CONFIG.scaling.healthPerSecond);
    this.ring(p.x, p.y, p.radius, cfg.nukeRadius, 0.6, "#ff4fd8", 16);
    this.ring(p.x, p.y, p.radius, cfg.nukeRadius * 0.7, 0.45, "#ffffff", 8);
    r.flash = 0.6;
    this.addShake(20);
    this.audio.play("nuke");
    const enemies = r.enemies;
    for (let i = 0, n = enemies.length; i < n; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const d2 = dist2(p.x, p.y, e.x, e.y);
      if (d2 > cfg.nukeRadius * cfg.nukeRadius) continue;
      const d = Math.sqrt(d2) || 1;
      this.damageEnemy(e, e.def.boss ? damage * 0.5 : damage, (e.x - p.x) / d, (e.y - p.y) / d, 500);
    }
    for (const b of r.enemyBullets) b.dead = true;
    for (const hz of r.hazards) hz.dead = true;
  }

  updateCombo(dt) {
    const r = this.run;
    r.xpChain = Math.max(0, r.xpChain - dt * 4);
    if (r.combo <= 0) return;
    r.comboTimer -= dt;
    if (r.comboTimer > 0) return;
    if (r.mult > 1) this.audio.play("comboBreak");
    r.combo = 0;
    r.mult = 1;
  }

  // ---------- effects ----------

  announce(text, sub = "", danger = false) {
    this.run.banner = { text, sub, danger, life: 2.4, maxLife: 2.4 };
  }

  burst(x, y, count, color, power = 1) {
    const c = CONFIG.particles;
    const r = this.run;
    const share = QUALITY[this.quality].particles;
    count = Math.ceil(count * share);
    if (r.particles.length + count > c.max * share) return;
    for (let i = 0; i < count; i++) {
      const pt = this.particlePool.acquire();
      const a = rand(0, TAU);
      const s = rand(c.minSpeed, c.maxSpeed) * power;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(a) * s;
      pt.vy = Math.sin(a) * s;
      pt.r = rand(2, 6);
      pt.maxLife = pt.life = rand(c.minLife, c.maxLife);
      pt.color = color;
      r.particles.push(pt);
    }
  }

  /** Two small sparks where a bullet lands. */
  spark(x, y, color) {
    if (this.quality === 0) return;
    this.burst(x, y, 2, color, 0.5);
  }

  /** Expanding ring (shockwave), or a fading filled circle when `fill` is set. */
  ring(x, y, r0, r1, life, color, width, fill = false) {
    const g = this.ringPool.acquire();
    g.x = x;
    g.y = y;
    g.r0 = r0;
    g.r1 = r1;
    g.life = g.maxLife = life;
    g.color = color;
    g.width = width;
    g.fill = fill;
    this.run.rings.push(g);
  }

  /** Particles, rings, floating text, banner, shake and flashes. Also runs on the Game Over screen. */
  updateEffects(dt) {
    const r = this.run;
    const drag = Math.exp(-CONFIG.particles.drag * dt);
    for (const pt of r.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= drag;
      pt.vy *= drag;
      pt.life -= dt;
      if (pt.life <= 0) pt.dead = true;
    }
    sweep(r.particles, (pt) => this.particlePool.release(pt));
    for (const g of r.rings) {
      g.life -= dt;
      if (g.life <= 0) g.dead = true;
    }
    sweep(r.rings, (g) => this.ringPool.release(g));
    for (const t of r.texts) {
      t.y -= 46 * dt;
      t.life -= dt;
      if (t.life <= 0) t.dead = true;
    }
    sweep(r.texts);
    if (r.banner) {
      r.banner.life -= dt;
      if (r.banner.life <= 0) r.banner = null;
    }
    r.shake = Math.max(0, r.shake - 70 * dt);
    r.hurtFlash = Math.max(0, r.hurtFlash - 2.5 * dt);
    r.flash = Math.max(0, r.flash - 2.2 * dt);
  }

  /** Heartbeat at low health, a pulse while a boss is alive, and the music intensity. */
  updateMood(dt) {
    const p = this.player;
    const r = this.run;
    if (p.health > p.maxHealth * LOW_HEALTH) {
      r.heartbeat = 0;
    } else {
      r.heartbeat -= dt;
      if (r.heartbeat <= 0) {
        this.audio.play("heartbeat");
        r.heartbeat = 0.9;
      }
    }
    if (r.director.bossAlive) {
      r.pulse -= dt;
      if (r.pulse <= 0) {
        this.audio.play("bossPulse");
        r.pulse = 0.55;
      }
    }
    const target = clamp(r.enemies.length / 60 + (r.director.bossAlive ? 0.5 : 0) + (r.mult - 1) / 14, 0, 1);
    r.intensity += (target - r.intensity) * Math.min(1, dt * 0.8);
  }

  addShake(amount) {
    if (!this.settings.shake) return;
    this.run.shake = Math.max(this.run.shake, amount);
  }

  // ---------- HUD snapshot ----------

  /** One object, reused every frame. */
  hud() {
    const p = this.player;
    const r = this.run;
    const pu = CONFIG.powerUps;
    const h = this.hudState;
    h.score = r.score;
    h.kills = r.kills;
    h.time = r.elapsed;
    h.health = p.health;
    h.maxHealth = p.maxHealth;
    h.shield = p.shield;
    h.shieldMax = pu.shieldAmount;
    h.boost = r.boost / pu.boostDuration;
    h.boostLeft = r.boost;
    h.rapid = r.rapid / pu.rapidDuration;
    h.rapidLeft = r.rapid;
    h.stasis = r.stasis / pu.stasisDuration;
    h.stasisLeft = r.stasis;
    h.double = r.double / pu.doubleDuration;
    h.doubleLeft = r.double;
    h.bossName = "";
    h.lowHealth = p.health <= p.maxHealth * LOW_HEALTH;
    h.mult = r.mult;
    h.maxMult = r.maxMult;
    h.combo = r.combo;
    h.comboFrac = r.combo > 0 ? clamp(r.comboTimer / p.comboWindow, 0, 1) : 0;
    h.level = r.level;
    h.xpFrac = clamp(r.xp / r.xpNeed, 0, 1);
    h.dash = 1 - p.dashCooldown / p.dashCooldownMax;
    h.wave = r.director.wave;
    h.bosses = r.bosses;
    h.bestNoHit = Math.max(r.bestNoHit, r.noHit);
    h.dashes = r.dashes;
    h.intensity = r.intensity;
    h.mode = r.mode;
    h.slowed = p.slow > 0;
    h.enemies = r.enemies.length;
    h.boss = -1;
    if (r.director.bossAlive) {
      for (const e of r.enemies) {
        if (e.def.boss && !e.dead) {
          h.boss = clamp(e.health / e.maxHealth, 0, 1);
          h.bossName = e.def.name;
          break;
        }
      }
    }
    return h;
  }
}
