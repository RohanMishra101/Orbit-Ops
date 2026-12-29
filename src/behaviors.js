import { TAU } from "./util.js";

// How enemies move and attack. Each function is one `ai` from ENEMY_TYPES and
// is called once per simulation step with the enemy, the game and dt. Timers
// are seconds counted down here. `game.view` is the camera rectangle and
// `game.world` the arena size, both in world coordinates.

function seek(e, p, dt, mult = 1) {
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const len = Math.hypot(dx, dy) || 1;
  e.x += (dx / len) * e.speed * mult * dt;
  e.y += (dy / len) * e.speed * mult * dt;
  return len;
}

function face(e, p) {
  e.angle = Math.atan2(p.y - e.y, p.x - e.x);
}

/** Turn `angle` toward `target` by at most `max` radians. */
function turnToward(angle, target, max) {
  let d = (target - angle) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return angle + Math.max(-max, Math.min(max, d));
}

/** Inside the camera view, shrunk by `inset` on every side. */
function onScreen(e, view, inset = 0) {
  return e.x > view.x + inset && e.x < view.x + view.w - inset && e.y > view.y + inset && e.y < view.y + view.h - inset;
}

/** Hold a distance band from the player while circling. Returns the distance. */
function keepRange(e, p, dt, near, far, sideways = 0.7) {
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  let forward = 0;
  if (len > far) forward = 1;
  else if (len < near) forward = -0.8;
  const side = forward === 0 ? sideways : sideways * 0.5;
  e.x += (nx * forward - ny * side * e.strafe) * e.speed * dt;
  e.y += (ny * forward + nx * side * e.strafe) * e.speed * dt;
  e.angle = Math.atan2(dy, dx);
  return len;
}

// ---------- swarm ----------

function chase(e, game, dt) {
  seek(e, game.player, dt);
  face(e, game.player);
}

function spin(e, game, dt) {
  seek(e, game.player, dt);
  e.angle += e.spin * dt;
}

// Tiny and jittery: heads for the player but keeps changing its mind.
function swarm(e, game, dt) {
  const p = game.player;
  e.wave += dt * 9;
  const a = Math.atan2(p.y - e.y, p.x - e.x) + Math.sin(e.wave) * 0.9;
  e.x += Math.cos(a) * e.speed * dt;
  e.y += Math.sin(a) * e.speed * dt;
  e.angle = a;
}

// Snakes from side to side on its way in, which makes it hard to hit.
function weave(e, game, dt) {
  const p = game.player;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const len = Math.hypot(dx, dy) || 1;
  e.wave += dt * 5.5;
  const sway = Math.cos(e.wave) * (len > 120 ? 1.15 : 0.3);
  const vx = dx / len - (dy / len) * sway;
  const vy = dy / len + (dx / len) * sway;
  e.x += vx * e.speed * dt;
  e.y += vy * e.speed * dt;
  e.angle = Math.atan2(vy, vx);
}

// Sits still, then leaps a short way toward the player.
function hop(e, game, dt) {
  const p = game.player;
  e.timer -= dt;
  if (e.state === "leap") {
    e.x += e.dirX * e.speed * dt;
    e.y += e.dirY * e.speed * dt;
    if (e.timer <= 0) {
      e.state = "seek";
      e.timer = 0.45;
    }
    return;
  }
  face(e, p);
  e.aiming = e.timer < 0.15 ? 1 : 0;
  if (e.timer <= 0) {
    const len = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    e.dirX = (p.x - e.x) / len;
    e.dirY = (p.y - e.y) / len;
    e.state = "leap";
    e.timer = 0.28;
    e.aiming = 0;
  }
}

// Gets faster the longer it lives and turns slowly, so it overshoots.
function comet(e, game, dt) {
  const p = game.player;
  const boost = Math.min(2.4, 1 + e.age * 0.22);
  e.angle = turnToward(e.angle, Math.atan2(p.y - e.y, p.x - e.x), 1.5 * dt);
  e.x += Math.cos(e.angle) * e.speed * boost * dt;
  e.y += Math.sin(e.angle) * e.speed * boost * dt;
}

// A homing missile: quick, with a wide turning circle.
function seeker(e, game, dt) {
  const p = game.player;
  e.angle = turnToward(e.angle, Math.atan2(p.y - e.y, p.x - e.x), 2.3 * dt);
  e.x += Math.cos(e.angle) * e.speed * dt;
  e.y += Math.sin(e.angle) * e.speed * dt;
}

// Circles the player in a shrinking orbit, then dives in.
function orbit(e, game, dt) {
  const p = game.player;
  const dx = e.x - p.x;
  const dy = e.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  e.timer -= dt;
  if (e.state === "dive") {
    seek(e, p, dt, 1.5);
    face(e, p);
    if (e.timer <= 0) {
      e.state = "seek";
      e.timer = 3;
    }
    return;
  }
  const want = 250;
  const radial = len > want + 30 ? -1 : len < want - 30 ? 0.6 : 0;
  const vx = (dx / len) * radial - (dy / len) * e.strafe;
  const vy = (dy / len) * radial + (dx / len) * e.strafe;
  e.x += vx * e.speed * dt;
  e.y += vy * e.speed * dt;
  e.angle = Math.atan2(vy, vx);
  if (e.timer <= 0 && len < want + 80) {
    e.state = "dive";
    e.timer = 0.9;
  }
}

// ---------- chargers ----------

// Walks up, stops and shows a warning lane, then charges in a straight line.
function dash(e, game, dt) {
  const p = game.player;
  const d = e.def;
  e.timer -= dt;
  switch (e.state) {
    case "seek": {
      const len = seek(e, p, dt);
      face(e, p);
      if (len < d.range && e.timer <= 0 && onScreen(e, game.view)) {
        e.state = "wind";
        e.timer = d.wind;
        e.dirX = (p.x - e.x) / len;
        e.dirY = (p.y - e.y) / len;
        game.audio.play("dasherWind", { pitch: e.radius > 40 ? 0.7 : 1 });
      }
      break;
    }
    case "wind":
      if (e.timer <= 0) {
        e.state = "charge";
        e.timer = d.charge;
      }
      break;
    case "charge":
      e.x += e.dirX * d.chargeSpeed * dt;
      e.y += e.dirY * d.chargeSpeed * dt;
      if (e.timer <= 0) {
        e.state = "rest";
        e.timer = d.rest;
      }
      break;
    default: // rest
      seek(e, p, dt, 0.35);
      face(e, p);
      if (e.timer <= 0) {
        e.state = "seek";
        e.timer = 0.4;
      }
  }
}

// ---------- ranged ----------

// Keeps its distance, circles the player and fires aimed shots (a burst for gunners).
function shoot(e, game, dt) {
  const p = game.player;
  const d = e.def;
  keepRange(e, p, dt, 300, 430);
  if (!onScreen(e, game.view, e.radius)) {
    e.aiming = 0;
    if (!onScreen(e, game.view, -e.radius)) seek(e, p, dt, 0.6); // pushed off the edge: come back
    return;
  }
  if (e.shots > 0) {
    e.shotTimer -= dt;
    if (e.shotTimer <= 0) {
      fireAt(e, game, e.angle, d.bullet);
      e.shots -= 1;
      e.shotTimer = 0.13;
    }
    return;
  }
  e.timer -= dt;
  e.aiming = e.timer < 0.45 ? 1 - e.timer / 0.45 : 0;
  if (e.timer <= 0) {
    fireAt(e, game, e.angle, d.bullet);
    if (e.elite) {
      fireAt(e, game, e.angle - 0.22, d.bullet);
      fireAt(e, game, e.angle + 0.22, d.bullet);
    }
    e.shots = d.burst - 1;
    e.shotTimer = 0.13;
    e.timer = d.reload;
    e.aiming = 0;
  }
}

function fireAt(e, game, angle, kind) {
  game.fireEnemyBullet(e.x + Math.cos(angle) * e.radius, e.y + Math.sin(angle) * e.radius, angle, 1, kind);
  game.audio.play("enemyShoot");
}

// Stays far away, paints a laser line on the player, then fires a very fast shot along it.
const SNIPER = { aim: 1.15, lock: 0.3, reload: 2.8 };

function sniper(e, game, dt) {
  const p = game.player;
  e.timer -= dt;
  if (e.state === "aim") {
    // The line follows the player until the last moment, then locks.
    if (e.timer > SNIPER.lock) {
      e.aimX = p.x;
      e.aimY = p.y;
      e.angle = Math.atan2(p.y - e.y, p.x - e.x);
    }
    e.aiming = 1 - Math.max(0, e.timer) / SNIPER.aim;
    if (e.timer <= 0) {
      const a = Math.atan2(e.aimY - e.y, e.aimX - e.x);
      game.fireEnemyBullet(e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius, a, 3.2, "sniper");
      game.audio.play("sniperShot");
      e.state = "seek";
      e.timer = SNIPER.reload;
      e.aiming = 0;
    }
    return;
  }
  keepRange(e, p, dt, 520, 680, 0.4);
  if (e.timer <= 0 && onScreen(e, game.view, e.radius)) {
    e.state = "aim";
    e.timer = SNIPER.aim;
    e.aimX = p.x;
    e.aimY = p.y;
  }
}

// Lobs shells that land where the player was standing a moment ago.
function mortar(e, game, dt) {
  const p = game.player;
  keepRange(e, p, dt, 380, 560, 0.3);
  e.timer -= dt;
  e.aiming = e.timer < 0.4 ? 1 - e.timer / 0.4 : 0;
  if (e.timer <= 0 && onScreen(e, game.view, -40)) {
    game.addHazard(p.x + p.vx * 0.4, p.y + p.vy * 0.4, 110, 1.1, 24);
    if (e.elite) game.addHazard(p.x - p.vx * 0.3, p.y - p.vy * 0.3, 110, 1.4, 24);
    game.audio.play("mortar");
    e.timer = 3.2;
    e.aiming = 0;
  }
}

// Drifts in slowly and sends out rings of bullets.
function pulsar(e, game, dt) {
  const p = game.player;
  seek(e, p, dt, Math.hypot(p.x - e.x, p.y - e.y) > 320 ? 1 : 0.15);
  e.angle += 0.8 * dt;
  e.timer -= dt;
  e.aiming = e.timer < 0.6 ? 1 - e.timer / 0.6 : 0;
  if (e.timer <= 0 && onScreen(e, game.view)) {
    const count = e.elite ? 14 : 10;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + e.angle;
      game.fireEnemyBullet(e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius, a, 0.7);
    }
    game.audio.play("bossShoot", { pitch: 1.5, volume: 0.6 });
    e.timer = 2.7;
    e.aiming = 0;
  }
}

// ---------- explosives ----------

// Rushes in, then stops and blows up. The blast also hurts other enemies.
function bomb(e, game, dt) {
  const p = game.player;
  if (e.state === "fuse") {
    e.timer -= dt;
    e.aiming = 1 - Math.max(0, e.timer) / e.def.fuse;
    if (e.timer <= 0) game.explode(e, true);
    return;
  }
  const len = seek(e, p, dt);
  face(e, p);
  if (len < e.def.trigger + p.radius) {
    e.state = "fuse";
    e.timer = e.def.fuse;
    game.audio.play("fuse");
  }
}

// Circles the player at a distance and leaves mines behind.
function minelayer(e, game, dt) {
  const p = game.player;
  keepRange(e, p, dt, 260, 380, 1);
  e.timer -= dt;
  if (e.timer <= 0 && onScreen(e, game.view)) {
    e.timer = 2.2;
    if (game.countType("mine") < 14) {
      game.spawnEnemy("mine", { x: e.x, y: e.y });
      game.audio.play("split", { pitch: 0.7 });
    }
  }
}

// Sits where it was dropped; goes off when the player comes close, and fizzles out after a while.
function mine(e, game, dt) {
  const p = game.player;
  e.angle += 1.2 * dt;
  if (e.state === "fuse") {
    e.timer -= dt;
    e.aiming = 1 - Math.max(0, e.timer) / e.def.fuse;
    if (e.timer <= 0) game.explode(e, true);
    return;
  }
  if (e.age > 18) {
    e.dead = true; // not a kill: no score, no drop
    return;
  }
  const reach = e.def.trigger + p.radius;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  if (e.age > 0.6 && dx * dx + dy * dy < reach * reach) {
    e.state = "fuse";
    e.timer = e.def.fuse;
    game.audio.play("fuse");
  }
}

// ---------- support ----------

// Hangs back and repairs the enemies around it.
function medic(e, game, dt) {
  const p = game.player;
  keepRange(e, p, dt, 420, 560, 0.5);
  e.pulse = Math.max(0, e.pulse - dt * 2);
  e.timer -= dt;
  if (e.timer <= 0) {
    e.timer = 1.6;
    if (game.healAround(e, 230, 0.12)) e.pulse = 1;
  }
}

// Slow and tough; keeps launching gnats.
function carrier(e, game, dt) {
  const p = game.player;
  seek(e, p, dt, Math.hypot(p.x - e.x, p.y - e.y) > 380 ? 1 : 0.2);
  e.angle += 0.3 * dt;
  e.timer -= dt;
  e.aiming = e.timer < 0.5 ? 1 - e.timer / 0.5 : 0;
  if (e.timer <= 0 && onScreen(e, game.view, -60)) {
    e.timer = 3.6;
    e.aiming = 0;
    if (game.countType("gnat") < 30) {
      for (let i = 0; i < 3; i++) {
        const a = e.angle + (i / 3) * TAU;
        game.spawnEnemy("gnat", { x: e.x + Math.cos(a) * e.radius, y: e.y + Math.sin(a) * e.radius });
      }
      game.audio.play("split");
    }
  }
}

// Carries a shield on its front that stops most of a bullet. It turns slowly, so get behind it.
function guardian(e, game, dt) {
  const p = game.player;
  e.angle = turnToward(e.angle, Math.atan2(p.y - e.y, p.x - e.x), 1.5 * dt);
  e.x += Math.cos(e.angle) * e.speed * dt;
  e.y += Math.sin(e.angle) * e.speed * dt;
}

// Drags the player toward itself while it is on screen.
const GRAVITON = { range: 520, pull: 190 };

function graviton(e, game, dt) {
  const p = game.player;
  const dx = e.x - p.x;
  const dy = e.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  seek(e, p, dt, len > 260 ? 1 : 0.2);
  e.angle += 1.4 * dt;
  e.pulse = (e.pulse + dt * 0.9) % 1;
  if (len < GRAVITON.range && len > p.radius) {
    const force = GRAVITON.pull * (1 - len / GRAVITON.range + 0.35);
    p.pullX += (dx / len) * force;
    p.pullY += (dy / len) * force;
  }
}

// ---------- tricky ----------

// Vanishes and reappears somewhere else near the player. Harmless while it fades in.
function blink(e, game, dt) {
  const p = game.player;
  e.timer -= dt;
  if (e.state === "fade") {
    e.alpha = 1 - Math.max(0, e.timer) / 0.45;
    if (e.timer <= 0) {
      e.state = "seek";
      e.ghost = false;
      e.alpha = 1;
      e.timer = 2.4;
    }
    return;
  }
  seek(e, p, dt);
  face(e, p);
  if (e.timer <= 0 && onScreen(e, game.view)) {
    const a = Math.random() * TAU;
    const d = 190 + Math.random() * 90;
    const w = game.world;
    game.burst(e.x, e.y, 8, e.def.color, 0.6);
    e.x = Math.min(Math.max(p.x + Math.cos(a) * d, e.radius), w.w - e.radius);
    e.y = Math.min(Math.max(p.y + Math.sin(a) * d, e.radius), w.h - e.radius);
    e.state = "fade";
    e.ghost = true;
    e.alpha = 0;
    e.timer = 0.45;
    game.audio.play("blink");
  }
}

// Fades between solid and ghost. As a ghost it can't be hit and can't hurt you.
function wraith(e, game, dt) {
  const p = game.player;
  seek(e, p, dt);
  face(e, p);
  e.timer -= dt;
  if (e.timer <= 0) {
    e.ghost = !e.ghost;
    e.timer = e.ghost ? 1.5 : 2.2;
  }
  const target = e.ghost ? 0.22 : 1;
  e.alpha += (target - e.alpha) * Math.min(1, dt * 8);
}

// ---------- bosses ----------

// Drifts toward the player and cycles through the attacks listed in its
// definition. Below half health it attacks faster and with more bullets.
const BOSS = { keep: 300, wind: 0.85, charge: 0.7, chargeSpeed: 780 };

function boss(e, game, dt) {
  const p = game.player;
  const view = game.view;
  const world = game.world;
  const rage = e.health < e.maxHealth * 0.5;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const len = Math.hypot(dx, dy) || 1;
  e.angle += (rage ? 1.1 : 0.6) * dt;
  e.timer -= dt;
  e.aiming = 0;

  // Out of sight (just spawned, or the player ran): close in fast, no attacks.
  if (!onScreen(e, view, e.radius * 0.5) && e.state !== "charge") {
    e.state = "seek";
    seek(e, p, dt, len > 1200 ? 5 : 2.2);
    e.timer = Math.max(e.timer, 0.6);
    return;
  }

  switch (e.state) {
    case "seek":
      if (len > BOSS.keep) seek(e, p, dt);
      else {
        e.x += (-dy / len) * e.speed * 0.6 * e.strafe * dt;
        e.y += (dx / len) * e.speed * 0.6 * e.strafe * dt;
      }
      if (e.timer <= 0) {
        const attacks = e.def.attacks;
        const attack = attacks[e.pattern % attacks.length];
        e.pattern += 1;
        e.state = attack;
        e.shotTimer = 0.35;
        if (attack === "ring") e.shots = rage ? 3 : 2;
        else if (attack === "volley") e.shots = rage ? 6 : 4;
        else if (attack === "spiral") e.shots = rage ? 64 : 44;
        else if (attack === "barrage") e.shots = rage ? 8 : 5;
        else if (attack === "charge") {
          e.state = "wind";
          e.timer = BOSS.wind;
          e.dirX = dx / len;
          e.dirY = dy / len;
          game.audio.play("dasherWind", { pitch: 0.6 });
        } else {
          const type = e.def.summon;
          const count = (rage ? 6 : 4) * (type === "gnat" ? 2 : 1);
          for (let i = 0; i < count; i++) {
            const a = (i / count) * TAU + e.angle;
            game.spawnEnemy(type, { x: e.x + Math.cos(a) * (e.radius + 20), y: e.y + Math.sin(a) * (e.radius + 20) });
          }
          game.audio.play("split");
          rest(e, rage);
        }
      }
      break;
    case "ring":
      e.shotTimer -= dt;
      e.aiming = 1 - Math.max(0, e.shotTimer) / 0.6;
      if (e.shotTimer <= 0) {
        const count = rage ? 20 : 16;
        const offset = e.shots * 0.19;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + offset;
          game.fireEnemyBullet(e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius, a, 0.85);
        }
        game.audio.play("bossShoot");
        e.shots -= 1;
        e.shotTimer = 0.6;
        if (e.shots <= 0) rest(e, rage);
      }
      break;
    case "volley":
      seek(e, p, dt, 0.4);
      e.shotTimer -= dt;
      if (e.shotTimer <= 0) {
        const aim = Math.atan2(dy, dx);
        const half = rage ? 2 : 1;
        for (let i = -half; i <= half; i++) {
          const a = aim + i * 0.2;
          game.fireEnemyBullet(e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius, a, 1.25);
        }
        game.audio.play("enemyShoot", { pitch: 0.75 });
        e.shots -= 1;
        e.shotTimer = 0.26;
        if (e.shots <= 0) rest(e, rage);
      }
      break;
    case "spiral":
      // Two (three when enraged) arms of bullets sweeping round.
      seek(e, p, dt, 0.25);
      e.shotTimer -= dt;
      if (e.shotTimer <= 0) {
        const arms = rage ? 3 : 2;
        for (let i = 0; i < arms; i++) {
          const a = e.shots * 0.21 + (i / arms) * TAU;
          game.fireEnemyBullet(e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius, a, 0.9);
        }
        game.audio.play("enemyShoot", { pitch: 1.3 });
        e.shots -= 1;
        e.shotTimer = 0.075;
        if (e.shots <= 0) rest(e, rage);
      }
      break;
    case "barrage":
      // Shells rain down around the player.
      e.shotTimer -= dt;
      if (e.shotTimer <= 0) {
        const a = Math.random() * TAU;
        const d = Math.random() * 220;
        game.addHazard(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 120, 1, 26);
        game.audio.play("mortar");
        e.shots -= 1;
        e.shotTimer = 0.22;
        if (e.shots <= 0) rest(e, rage);
      }
      break;
    case "wind":
      if (e.timer <= 0) {
        e.state = "charge";
        e.timer = BOSS.charge;
      }
      break;
    case "charge":
      e.x += e.dirX * BOSS.chargeSpeed * dt;
      e.y += e.dirY * BOSS.chargeSpeed * dt;
      if (e.timer <= 0) rest(e, rage);
      break;
  }

  // The boss stays inside the arena.
  e.x = Math.min(Math.max(e.x, e.radius), world.w - e.radius);
  e.y = Math.min(Math.max(e.y, e.radius), world.h - e.radius);
}

function rest(e, rage) {
  e.state = "seek";
  e.timer = rage ? 0.9 : 1.5;
  e.strafe = -e.strafe;
}

export const BEHAVIORS = {
  chase,
  spin,
  swarm,
  weave,
  hop,
  comet,
  seeker,
  orbit,
  dash,
  shoot,
  sniper,
  mortar,
  pulsar,
  bomb,
  minelayer,
  mine,
  medic,
  carrier,
  guardian,
  graviton,
  blink,
  wraith,
  boss,
};

/** Constants the renderer needs to draw warnings. */
export const TELEGRAPH = { boss: BOSS, graviton: GRAVITON };
