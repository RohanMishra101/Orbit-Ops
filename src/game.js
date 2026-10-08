import { CONFIG } from "./config.js";
import { createEnemy, createPlayer, createPowerUp, rollPowerUp } from "./entities.js";
import { Renderer } from "./render.js";
import { Pool, clamp, dist2, rand, sweep } from "./util.js";

export const State = {
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  OVER: "over",
};

const LOW_HEALTH = 0.3;

/**
 * Owns the simulation. All game timing runs off one clock advanced in
 * fixed steps; there are no setTimeout/setInterval calls in gameplay.
 */
export class Game {
  constructor({ canvas, input, audio, settings, images, hooks }) {
    this.canvas = canvas;
    this.input = input;
    this.audio = audio;
    this.settings = settings;
    this.hooks = hooks;
    this.state = State.MENU;
    this.view = { w: 0, h: 0, cx: 0, cy: 0, dpr: 1 };
    this.bulletPool = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0, damage: 0, dead: false }));
    this.particlePool = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, life: 0, maxLife: 1, dead: false }));
    this.renderer = new Renderer(canvas, images);
    this.acc = 0;
    this.last = performance.now();

    this.resize();
    addEventListener("resize", () => this.resize());
    this.reset();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- lifecycle ----------

  /** The only way a run's state is created. Everything starts from CONFIG. */
  reset() {
    if (this.run) {
      this.run.bullets.forEach((b) => this.bulletPool.release(b));
      this.run.particles.forEach((p) => this.particlePool.release(p));
    }
    this.player = createPlayer(this.view);
    this.run = {
      elapsed: 0,
      kills: 0,
      killLog: [],
      spawnTimer: CONFIG.spawn.first,
      boost: 0,
      rapid: 0,
      heartbeat: 0,
      shake: 0,
      hurtFlash: 0,
      enemies: [],
      bullets: [],
      particles: [],
      powerUps: [],
      texts: [],
    };
  }

  setState(next) {
    const prev = this.state;
    this.state = next;
    this.input.setEnabled(next === State.PLAYING);
    this.hooks.onState?.(next, prev);
  }

  start() {
    this.reset();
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
    this.setState(State.OVER);
    this.hooks.onGameOver?.({
      score: r.kills,
      kills: r.kills,
      durationMs: Math.round(r.elapsed * 1000),
      killLog: r.killLog.slice(),
    });
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = innerWidth;
    const h = innerHeight;
    const v = this.view;
    const oldW = v.w || w;
    const oldH = v.h || h;
    Object.assign(v, { w, h, cx: w / 2, cy: h / 2, dpr });
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.renderer.resize(v);
    if (this.player) {
      // Keep the player at the same relative spot and inside the screen.
      const r = this.player.radius;
      this.player.x = clamp((this.player.x / oldW) * w, r, w - r);
      this.player.y = clamp((this.player.y / oldH) * h, r, h - r);
    }
  }

  // ---------- loop ----------

  frame(now) {
    const dt = Math.min((now - this.last) / 1000, CONFIG.maxFrame);
    this.last = now;

    if (this.state === State.PLAYING) {
      this.acc += dt;
      const step = CONFIG.step;
      while (this.acc >= step && this.state === State.PLAYING) {
        this.update(step);
        this.acc -= step;
      }
    } else if (this.state === State.OVER) {
      this.updateEffects(dt);
    }
    if (this.state === State.MENU) this.renderer.updateAttract(dt, this.view);

    this.renderer.render(this);
    this.hooks.onFrame?.(this.hud());
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    const r = this.run;
    const p = this.player;
    const v = this.view;
    r.elapsed += dt;

    // Movement, kept inside the screen.
    const axis = this.input.moveAxis();
    p.x = clamp(p.x + axis.x * CONFIG.player.speed * dt, p.radius, v.w - p.radius);
    p.y = clamp(p.y + axis.y * CONFIG.player.speed * dt, p.radius, v.h - p.radius);
    p.angle = this.input.aimAngle(p.x, p.y, p.angle);
    p.invuln = Math.max(0, p.invuln - dt);

    this.tickPowerUpTimers(dt);
    this.updateFiring(dt);
    this.updateSpawner(dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.collideBullets();
    this.collidePlayer();
    this.updatePowerUps(dt);
    this.updateEffects(dt);
    this.updateHeartbeat(dt);

    sweep(r.enemies);
    sweep(r.bullets, (b) => this.bulletPool.release(b));
    sweep(r.powerUps);

    if (p.health <= 0) this.gameOver();
  }

  tickPowerUpTimers(dt) {
    const r = this.run;
    const warn = CONFIG.powerUps.expireWarning;
    for (const key of ["boost", "rapid"]) {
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
    const wants = rapid ? this.input.isFiring() || clicked : clicked || (this.input.touch.aim && this.input.isFiring());
    if (!wants) return;
    if (p.fireCooldown > 0) {
      if (clicked) this.input.firePending = true; // keep the click until the gun is ready
      return;
    }
    p.fireCooldown = rapid ? 1 / w.rapidRate : w.clickCooldown;

    const b = this.bulletPool.acquire();
    const cos = Math.cos(p.angle);
    const sin = Math.sin(p.angle);
    b.x = p.x + cos * w.muzzle;
    b.y = p.y + sin * w.muzzle;
    b.vx = cos * w.bulletSpeed;
    b.vy = sin * w.bulletSpeed;
    b.damage = this.bulletDamage();
    this.run.bullets.push(b);
    this.audio.play("shoot", { pitch: rapid ? 1.1 : 1, volume: rapid ? 0.7 : 1 });
  }

  bulletDamage() {
    return CONFIG.weapon.damage + (this.run.boost > 0 ? CONFIG.powerUps.boostDamage : 0);
  }

  spawnInterval() {
    const s = CONFIG.spawn;
    return Math.max(s.min, s.start - this.run.elapsed * s.rampPerSecond);
  }

  updateSpawner(dt) {
    const r = this.run;
    r.spawnTimer -= dt;
    while (r.spawnTimer <= 0) {
      r.enemies.push(createEnemy(this.view));
      r.spawnTimer += this.spawnInterval();
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.run.enemies) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      e.x += (dx / len) * e.speed * dt;
      e.y += (dy / len) * e.speed * dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
    }
  }

  updateBullets(dt) {
    const { w, h } = this.view;
    const m = 20;
    for (const b of this.run.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -m || b.x > w + m || b.y < -m || b.y > h + m) b.dead = true;
    }
  }

  /** Hits are resolved immediately; each bullet damages at most one enemy. */
  collideBullets() {
    const br = CONFIG.weapon.bulletRadius;
    const enemies = this.run.enemies;
    for (const b of this.run.bullets) {
      if (b.dead) continue;
      for (const e of enemies) {
        if (e.dead) continue;
        const rr = br + e.radius;
        if (dist2(b.x, b.y, e.x, e.y) >= rr * rr) continue;
        b.dead = true;
        e.health -= b.damage;
        e.hitFlash = 0.07;
        if (e.health <= 0) this.killEnemy(e);
        else {
          this.addShake(3);
          this.audio.play("hit");
        }
        break;
      }
    }
  }

  killEnemy(e) {
    const r = this.run;
    e.dead = true;
    r.kills += 1;
    r.killLog.push(Math.round(r.elapsed * 1000));
    this.addShake(e.radius > 60 ? 12 : 7);
    this.audio.play(e.radius > 60 ? "explodeBig" : "explode", { pitch: 1.35 - (e.radius - 20) / 120 });
    this.burst(e.x, e.y, CONFIG.particles.perKill + Math.round(e.radius / 4));
    r.texts.push({ x: e.x, y: e.y, text: "+1", life: 0.9, maxLife: 0.9 });
    const type = rollPowerUp();
    if (type) r.powerUps.push(createPowerUp(e.x, e.y, type));
  }

  collidePlayer() {
    const p = this.player;
    const pc = CONFIG.player;
    for (const e of this.run.enemies) {
      if (e.dead) continue;
      const rr = p.radius + e.radius;
      const d2 = dist2(p.x, p.y, e.x, e.y);
      if (d2 >= rr * rr || p.invuln > 0) continue;

      if (p.shield > 0) {
        p.shield = Math.max(0, p.shield - pc.shieldContactDamage);
        this.audio.play(p.shield > 0 ? "shieldHit" : "shieldBreak");
        p.invuln = pc.invulnTime * 0.5;
      } else {
        p.health = Math.max(0, p.health - pc.contactDamage);
        p.invuln = pc.invulnTime;
        this.run.hurtFlash = 1;
        this.audio.play("hurt");
        this.audio.duck(0.45);
      }
      this.addShake(14);

      // Push the player away from the enemy, clamped to the screen.
      const d = Math.sqrt(d2) || 1;
      const { w, h } = this.view;
      p.x = clamp(p.x - ((e.x - p.x) / d) * pc.pushBack, p.radius, w - p.radius);
      p.y = clamp(p.y - ((e.y - p.y) / d) * pc.pushBack, p.radius, h - p.radius);
      break;
    }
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
        label = "DAMAGE UP";
        break;
      case 2:
        r.rapid = cfg.rapidDuration;
        label = "RAPID FIRE";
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
        label = "SHIELD";
        break;
    }
    this.audio.play("pickup", { type });
    r.texts.push({ x: p.x, y: p.y - p.radius - 10, text: label, life: 1.1, maxLife: 1.1, big: true });
  }

  burst(x, y, count) {
    const c = CONFIG.particles;
    for (let i = 0; i < count; i++) {
      const pt = this.particlePool.acquire();
      const a = rand(0, Math.PI * 2);
      const s = rand(c.minSpeed, c.maxSpeed);
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(a) * s;
      pt.vy = Math.sin(a) * s;
      pt.r = rand(3, 9);
      pt.maxLife = pt.life = rand(c.minLife, c.maxLife);
      this.run.particles.push(pt);
    }
  }

  /** Particles, floating text, shake and hurt flash. Also runs on the Game Over screen. */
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
    for (const t of r.texts) {
      t.y -= 40 * dt;
      t.life -= dt;
      if (t.life <= 0) t.dead = true;
    }
    sweep(r.texts);
    r.shake = Math.max(0, r.shake - 60 * dt);
    r.hurtFlash = Math.max(0, r.hurtFlash - 2.5 * dt);
  }

  updateHeartbeat(dt) {
    const p = this.player;
    const r = this.run;
    if (p.health > p.maxHealth * LOW_HEALTH) {
      r.heartbeat = 0;
      return;
    }
    r.heartbeat -= dt;
    if (r.heartbeat <= 0) {
      this.audio.play("heartbeat");
      r.heartbeat = 0.9;
    }
  }

  addShake(amount) {
    if (!this.settings.shake) return;
    this.run.shake = Math.max(this.run.shake, amount);
  }

  // ---------- HUD snapshot ----------

  hud() {
    const p = this.player;
    const r = this.run;
    const pu = CONFIG.powerUps;
    return {
      score: r.kills,
      time: r.elapsed,
      health: p.health,
      maxHealth: p.maxHealth,
      shield: p.shield,
      shieldMax: pu.shieldAmount,
      boost: r.boost / pu.boostDuration,
      boostLeft: r.boost,
      rapid: r.rapid / pu.rapidDuration,
      rapidLeft: r.rapid,
      lowHealth: p.health <= p.maxHealth * LOW_HEALTH,
    };
  }
}
