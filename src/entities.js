import { CONFIG } from "./config.js";
import { rand, randInt } from "./util.js";

export const POWER_UPS = {
  1: { key: "boost", label: "Damage boost", image: "img/boost.png" },
  2: { key: "rapid", label: "Rapid fire", image: "img/bullet.png" },
  3: { key: "heart", label: "Repair", image: "img/heart.png" },
  4: { key: "shield", label: "Shield", image: "img/shield.png" },
};

export function createPlayer(view) {
  const p = CONFIG.player;
  return {
    x: view.cx,
    y: view.cy,
    radius: p.radius,
    angle: -Math.PI / 2,
    health: p.maxHealth,
    maxHealth: p.maxHealth,
    shield: 0,
    invuln: 0,
    fireCooldown: 0,
  };
}

function healthForRadius(r) {
  if (r <= 35) return randInt(40, 60);
  if (r <= 60) return randInt(60, 150);
  return randInt(150, 300);
}

export function createEnemy(view) {
  const e = CONFIG.enemy;
  const radius = randInt(e.minRadius, e.maxRadius);
  const off = radius + e.spawnMargin;
  let x;
  let y;
  switch (randInt(0, 3)) {
    case 0: x = rand(0, view.w); y = -off; break; // top
    case 1: x = view.w + off; y = rand(0, view.h); break; // right
    case 2: x = rand(0, view.w); y = view.h + off; break; // bottom
    default: x = -off; y = rand(0, view.h); // left
  }
  const health = healthForRadius(radius);
  return {
    x,
    y,
    radius,
    health,
    maxHealth: health,
    speed: rand(e.minSpeed, e.maxSpeed),
    hitFlash: 0,
    dead: false,
  };
}

export function rollPowerUp() {
  const d = CONFIG.powerUps.drop;
  const r = Math.random();
  if (r < d.none) return 0;
  if (r < d.boost) return 1;
  if (r < d.rapid) return 2;
  if (r < d.heart) return 3;
  return 4;
}

export function createPowerUp(x, y, type) {
  return { x, y, type, life: CONFIG.powerUps.lifetime, age: 0, dead: false };
}
