import { TELEGRAPH } from "./behaviors.js";
import { CONFIG } from "./config.js";
import { SKINS, TRAILS } from "./cosmetics.js";
import { ENEMY_TYPES, POWER_UPS } from "./entities.js";
import { MAPS } from "./maps.js";
import { droneSprite, enemySprite, glowSprite, makeSprite, mix, orbSprite, powerUpSprite, rgba, shipSprite, shotSprite } from "./sprites.js";
import { TAU, makeRng, rand, seedFromKey } from "./util.js";

const C = CONFIG.colors;
const FONT = '"Chakra Petch", "Manrope", system-ui, sans-serif';
const CLOUD_TILE = 1500; // logical size of the repeating nebula texture
const CLOUD_PX = 512; // its real size: clouds are soft, so it can be small
const GRID = 160;

// ---------- sector art (planets, suns, rock fields...), used only in the shop thumbnails ----------

// Each painter draws around the origin; `size` is the diameter of the body
// (or of the whole field) and `pad` how much room the sprite needs around it.
const PROPS = {
  planet: { pad: 1.5, paint: (g, size, color) => planet(g, size / 2, color, true) },
  moon: {
    pad: 1.3,
    paint(g, size, color, rng) {
      const r = size / 2;
      planet(g, r, color, false);
      g.save();
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.clip();
      for (let i = 0; i < 7; i++) {
        const a = rng.range(0, TAU);
        const d = rng.range(0, r * 0.8);
        g.beginPath();
        g.arc(Math.cos(a) * d, Math.sin(a) * d, rng.range(r * 0.06, r * 0.2), 0, TAU);
        g.fillStyle = "rgba(10, 8, 24, 0.22)";
        g.fill();
      }
      g.restore();
    },
  },
  ringed: {
    pad: 2.6,
    paint(g, size, color) {
      const r = size / 2;
      const ring = (from, to) => {
        g.save();
        g.rotate(-0.42);
        for (const [k, alpha, width] of [[2.1, 0.35, 0.16], [1.75, 0.6, 0.1], [1.5, 0.3, 0.07]]) {
          g.beginPath();
          g.ellipse(0, 0, r * k, r * k * 0.26, 0, from, to);
          g.lineWidth = r * width;
          g.strokeStyle = rgba(color, alpha);
          g.stroke();
        }
        g.restore();
      };
      ring(Math.PI, TAU); // the far half goes behind the planet
      planet(g, r, color, true);
      ring(0, Math.PI);
    },
  },
  sun: {
    pad: 2.4,
    paint(g, size, color) {
      const r = size / 2;
      const glow = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.4);
      glow.addColorStop(0, rgba(color, 0.55));
      glow.addColorStop(0.35, rgba(color, 0.16));
      glow.addColorStop(1, rgba(color, 0));
      g.fillStyle = glow;
      g.fillRect(-r * 2.4, -r * 2.4, r * 4.8, r * 4.8);
      const body = g.createRadialGradient(0, 0, 0, 0, 0, r);
      body.addColorStop(0, "#fffdf0");
      body.addColorStop(0.55, mix(color, "#ffffff", 0.45));
      body.addColorStop(0.9, color);
      body.addColorStop(1, rgba(color, 0));
      g.fillStyle = body;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fill();
    },
  },
  dust: {
    pad: 1.2,
    paint(g, size, color, rng) {
      for (let i = 0; i < 9; i++) {
        const a = rng.range(0, TAU);
        const d = rng.range(0, size * 0.3);
        const r = rng.range(size * 0.12, size * 0.28);
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d * 0.6;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, rgba(color, 0.13));
        grad.addColorStop(1, rgba(color, 0));
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    },
  },
  rocks: {
    pad: 1.15,
    paint(g, size, color, rng) {
      g.globalAlpha = 0.5; // scenery, not obstacles: keep them faint
      for (let i = 0; i < 16; i++) {
        const a = rng.range(0, TAU);
        const d = rng.range(0, size * 0.46);
        const r = rng.range(size * 0.015, size * 0.06) * (i < 3 ? 1.8 : 1);
        g.save();
        g.translate(Math.cos(a) * d, Math.sin(a) * d * 0.7);
        g.rotate(rng.range(0, TAU));
        g.beginPath();
        const n = rng.int(6, 9);
        for (let k = 0; k < n; k++) {
          const b = (k / n) * TAU;
          const rr = r * rng.range(0.7, 1.1);
          g[k ? "lineTo" : "moveTo"](Math.cos(b) * rr, Math.sin(b) * rr);
        }
        g.closePath();
        const grad = g.createLinearGradient(-r, -r, r, r);
        grad.addColorStop(0, mix(color, "#ffffff", 0.25));
        grad.addColorStop(1, mix(color, "#000000", 0.6));
        g.fillStyle = grad;
        g.fill();
        g.lineWidth = 1.5;
        g.strokeStyle = "rgba(0, 0, 0, 0.4)";
        g.stroke();
        g.restore();
      }
    },
  },
  shards: {
    pad: 1.15,
    paint(g, size, color, rng) {
      g.globalAlpha = 0.5;
      for (let i = 0; i < 14; i++) {
        const a = rng.range(0, TAU);
        const d = rng.range(0, size * 0.46);
        const len = rng.range(size * 0.04, size * 0.12);
        g.save();
        g.translate(Math.cos(a) * d, Math.sin(a) * d * 0.7);
        g.rotate(rng.range(0, TAU));
        g.beginPath();
        g.moveTo(len, 0);
        g.lineTo(0, len * 0.22);
        g.lineTo(-len * 0.6, 0);
        g.lineTo(0, -len * 0.22);
        g.closePath();
        const grad = g.createLinearGradient(-len, 0, len, 0);
        grad.addColorStop(0, rgba(color, 0.15));
        grad.addColorStop(1, rgba(mixHex(color), 0.75));
        g.fillStyle = grad;
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = "rgba(255, 255, 255, 0.5)";
        g.stroke();
        g.restore();
      }
    },
  },
  rift: {
    pad: 1.5,
    paint(g, size, color) {
      const r = size / 2;
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
      glow.addColorStop(0, rgba(color, 0.4));
      glow.addColorStop(0.5, rgba(color, 0.1));
      glow.addColorStop(1, rgba(color, 0));
      g.fillStyle = glow;
      g.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
      g.rotate(-0.5);
      for (let i = 0; i < 7; i++) {
        const k = 1 - i / 8;
        g.beginPath();
        g.ellipse(0, 0, r * k, r * k * 0.36, i * 0.16, i * 0.9, i * 0.9 + 4.6);
        g.lineWidth = 2 + i * 0.6;
        g.strokeStyle = rgba(i % 2 ? "#ffffff" : color, 0.12 + i * 0.05);
        g.stroke();
      }
      g.beginPath();
      g.ellipse(0, 0, r * 0.2, r * 0.07, 0.9, 0, TAU);
      g.fillStyle = "#000000";
      g.fill();
    },
  },
};

/** A colour halfway to white, as a hex string (rgba() below needs hex). */
function mixHex(color) {
  const n = parseInt(color.slice(1), 16);
  const up = (v) => Math.min(255, Math.round(v + (255 - v) * 0.5));
  return `#${((1 << 24) | (up((n >> 16) & 255) << 16) | (up((n >> 8) & 255) << 8) | up(n & 255)).toString(16).slice(1)}`;
}

/** A lit sphere with cloud bands, a shadowed side and (optionally) a thin atmosphere. */
function planet(g, r, color, atmosphere) {
  if (atmosphere) {
    const air = g.createRadialGradient(0, 0, r * 0.9, 0, 0, r * 1.4);
    air.addColorStop(0, rgba(color, 0.35));
    air.addColorStop(1, rgba(color, 0));
    g.fillStyle = air;
    g.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
  }
  g.save();
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.clip();
  const body = g.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r * 1.1);
  body.addColorStop(0, mix(color, "#ffffff", 0.5));
  body.addColorStop(0.5, color);
  body.addColorStop(1, mix(color, "#000000", 0.55));
  g.fillStyle = body;
  g.fillRect(-r, -r, r * 2, r * 2);
  if (atmosphere) {
    g.rotate(-0.3);
    for (const [y, h, alpha] of [[-0.55, 0.14, 0.1], [-0.2, 0.2, 0.07], [0.25, 0.1, 0.12], [0.55, 0.22, 0.06]]) {
      g.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      g.fillRect(-r * 1.2, y * r, r * 2.4, h * r);
    }
    g.rotate(0.3);
  }
  const shadow = g.createRadialGradient(-r * 0.5, -r * 0.5, r * 0.6, -r * 0.2, -r * 0.2, r * 1.5);
  shadow.addColorStop(0, "rgba(4, 3, 12, 0)");
  shadow.addColorStop(1, "rgba(4, 3, 12, 0.85)");
  g.fillStyle = shadow;
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}

function paintClouds(g, theme, rng, tile) {
  for (let i = 0; i < 7; i++) {
    const x = rng.range(0, tile);
    const y = rng.range(0, tile);
    const r = rng.range(tile * 0.22, tile * 0.42);
    const color = theme.clouds[i % theme.clouds.length];
    const alpha = rng.range(0.07, 0.15);
    // Drawn nine times so the texture repeats without a seam.
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const cx = x + ox * tile;
        const cy = y + oy * tile;
        if (cx + r < 0 || cx - r > tile || cy + r < 0 || cy - r > tile) continue;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, rgba(color, alpha));
        grad.addColorStop(1, rgba(color, 0));
        g.fillStyle = grad;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  }
}

/** A small picture of a sector, for its shop card. */
export function mapThumb(mapId, w = 220, h = 110) {
  const theme = MAPS[mapId].theme;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = document.createElement("canvas");
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  const rng = makeRng(seedFromKey(mapId));
  const base = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7);
  base.addColorStop(0, theme.glow);
  base.addColorStop(1, theme.bg);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  g.save();
  g.scale(w / 700, w / 700);
  paintClouds(g, theme, rng, 700);
  g.restore();
  g.fillStyle = theme.star;
  for (let i = 0; i < 50; i++) {
    g.globalAlpha = rng.range(0.2, 0.8);
    g.fillRect(rng.range(0, w), rng.range(0, h), 1, 1);
  }
  g.globalAlpha = 1;
  const k = w / 1500;
  for (const [kind, x, y, size, , color] of theme.props) {
    g.save();
    g.translate(x * w, y * h);
    PROPS[kind].paint(g, size * k, color, rng);
    g.restore();
  }
  return c;
}

// ---------- renderer ----------

/** Draws the game. Glows and shapes are pre-rendered sprites; nothing uses shadowBlur. */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.time = 0;
    this.quality = 2;
    this.ox = 0;
    this.oy = 0;
    this.skin = "teal";
    this.trail = "standard";
    this.ship = "vanguard";
    this.mapId = "station";
    this.theme = MAPS.station.theme;
    this.world = MAPS.station.world;
    this.stars = [];
    this.motes = Array.from({ length: 22 }, () => ({ x: Math.random(), y: Math.random(), depth: rand(1.4, 2.2), size: rand(1.5, 3) }));
    this.floaters = [];
    this.bg = document.createElement("canvas");
    this.vignette = document.createElement("canvas");
    this.clouds = document.createElement("canvas");
    this.clouds.width = this.clouds.height = CLOUD_PX;
    this.enemySets = new Map();
    this.sprites = null;
    this.cam = { x: 0, y: 0 }; // centre of the view, in world coordinates
    this.mark = { x: 0, y: 0, a: 0 };
  }

  skinColor(skin) {
    return (SKINS[skin] ?? SKINS.teal).hull;
  }

  setCosmetics({ skin, trail }) {
    this.skin = SKINS[skin] ? skin : "teal";
    this.trail = TRAILS[trail] ? trail : "standard";
    if (this.view) this.buildSprites();
  }

  setShip(id) {
    if (id === this.ship) return;
    this.ship = id;
    if (this.sprites) this.sprites.player = shipSprite(id, this.skinColor(this.skin), this.view.dpr);
  }

  setMap(id) {
    if (id === this.mapId || !MAPS[id]) return;
    this.mapId = id;
    this.theme = MAPS[id].theme;
    this.world = MAPS[id].world;
    if (this.view) {
      this.buildBackdrop();
      this.seedFloaters();
    }
  }

  resize(view, quality) {
    const dprChanged = !this.view || this.dpr !== view.dpr;
    this.view = view;
    this.dpr = view.dpr;
    this.quality = quality;
    const { w, h, dpr } = view;
    for (const c of [this.bg, this.vignette]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    this.buildBackdrop();

    const v = this.vignette.getContext("2d");
    v.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 1.8);
    vg.addColorStop(0, "rgba(255, 46, 77, 0)");
    vg.addColorStop(1, "rgba(255, 46, 77, 0.75)");
    v.fillStyle = vg;
    v.fillRect(0, 0, w, h);

    if (dprChanged || !this.sprites) this.buildSprites();
    if (!this.floaters.length) this.seedFloaters();
  }

  /** Everything behind the action for the current sector: sky, nebula texture and stars. */
  buildBackdrop() {
    const { w, h, dpr } = this.view;
    const theme = this.theme;
    const rng = makeRng(seedFromKey(this.mapId));

    const cg = this.clouds.getContext("2d");
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.clearRect(0, 0, CLOUD_PX, CLOUD_PX);
    cg.scale(CLOUD_PX / CLOUD_TILE, CLOUD_PX / CLOUD_TILE);
    paintClouds(cg, theme, rng, CLOUD_TILE);

    const b = this.bg.getContext("2d", { alpha: false });
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    const base = b.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 1.5);
    base.addColorStop(0, theme.glow);
    base.addColorStop(1, theme.bg);
    b.fillStyle = base;
    b.fillRect(0, 0, w, h);
    // The faintest stars never move, so they are part of the sky.
    for (let i = 0; i < 260; i++) {
      b.globalAlpha = rng.range(0.08, 0.4);
      b.fillStyle = rng() < 0.2 ? theme.star : "#ffffff";
      b.fillRect(rng.range(0, w), rng.range(0, h), 1, 1);
    }
    b.globalAlpha = 1;
    // On the lowest quality the nebula is baked in and does not scroll.
    if (this.quality === 0) this.tileClouds(b, 0, 0, w, h);

    this.stars = Array.from({ length: 150 }, () => ({
      x: rng(),
      y: rng(),
      depth: rng.range(0.12, 0.62),
      size: rng() < 0.75 ? 1.2 : 2.2,
      phase: rng.range(0, TAU),
      tint: rng() < 0.3,
    }));
  }

  buildSprites() {
    const dpr = this.view.dpr;
    const skin = this.skinColor(this.skin);
    const trail = TRAILS[this.trail];
    const powerUps = {};
    for (const [type, def] of Object.entries(POWER_UPS)) powerUps[type] = powerUpSprite(def, dpr);
    const r = CONFIG.enemyBullet.radius;
    this.enemySets.clear();
    this.sprites = {
      powerUps,
      player: shipSprite(this.ship, skin, dpr),
      thrust: glowSprite(30, skin, dpr, 0.8),
      muzzle: glowSprite(34, trail.rainbow ? "#ffffff" : trail.glow, dpr, 1),
      eliteGlow: glowSprite(64, C.gold, dpr, 0.5),
      shots: {
        "": shotSprite(r, C.enemyBullet, "#ff5c2e", dpr),
        frost: shotSprite(r, "#a6e9ff", "#3b8bff", dpr),
        sniper: shotSprite(7, "#ff8fe6", "#ff3bd0", dpr),
      },
      orb: orbSprite(C.xp, dpr),
      drone: droneSprite(skin, dpr),
    };
  }

  /** Sprites for one enemy type, made the first time it is seen. */
  enemySet(type) {
    let set = this.enemySets.get(type);
    if (!set) {
      const R = ENEMY_TYPES[type].radius[1];
      const dpr = this.view.dpr;
      set = { R, normal: enemySprite(type, R, dpr, false), flash: enemySprite(type, R, dpr, true) };
      this.enemySets.set(type, set);
    }
    return set;
  }

  /** Build the sprites a run will need before it starts, so the first sighting of a type doesn't cost a frame. */
  warm(types) {
    for (const type of types) if (ENEMY_TYPES[type]) this.enemySet(type);
  }

  // ---------- menu background ("attract mode") ----------

  seedFloaters() {
    const view = this.view;
    const roster = MAPS[this.mapId].roster;
    this.floaters = Array.from({ length: 14 }, (_, i) => ({
      type: roster[i % roster.length],
      x: rand(0, view.w),
      y: rand(0, view.h),
      scale: rand(0.8, 1.25),
      vx: rand(-22, 22),
      vy: rand(-16, 16),
      angle: rand(0, TAU),
      spin: rand(-0.4, 0.4),
    }));
  }

  updateAttract(dt, view) {
    for (const b of this.floaters) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.spin * dt;
      const m = 110;
      if (b.x < -m) b.x = view.w + m;
      if (b.x > view.w + m) b.x = -m;
      if (b.y < -m) b.y = view.h + m;
      if (b.y > view.h + m) b.y = -m;
    }
  }

  // ---------- frame ----------

  base() {
    const dpr = this.view.dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, dpr * this.ox, dpr * this.oy);
  }

  /** Draw a sprite centred on (x, y), optionally scaled and rotated. */
  draw(sprite, x, y, scale = 1, angle = 0) {
    const ctx = this.ctx;
    const size = sprite.size * scale;
    if (!angle) {
      ctx.drawImage(sprite.c, x - size / 2, y - size / 2, size, size);
      return;
    }
    const dpr = this.view.dpr;
    const cos = Math.cos(angle) * dpr;
    const sin = Math.sin(angle) * dpr;
    ctx.setTransform(cos, sin, -sin, cos, dpr * (x + this.ox), dpr * (y + this.oy));
    ctx.drawImage(sprite.c, -size / 2, -size / 2, size, size);
    this.base();
  }

  /** True if a circle at world x, y is inside the view grown by `m`. */
  seen(x, y, m) {
    return x > this.x0 - m && x < this.x1 + m && y > this.y0 - m && y < this.y1 + m;
  }

  render(game) {
    const ctx = this.ctx;
    const view = this.view;
    const { w, h, dpr } = view;
    const r = game.run;
    const p = game.player;
    const playing = game.state !== "menu";
    const t = (this.time = performance.now() / 1000);
    const world = this.world;

    // The menu drifts slowly across the sector.
    if (playing) {
      this.cam.x = view.x + w / 2;
      this.cam.y = view.y + h / 2;
    } else {
      this.cam.x = world.w / 2 + Math.sin(t * 0.05) * world.w * 0.3;
      this.cam.y = world.h / 2 + Math.cos(t * 0.04) * world.h * 0.25;
    }

    this.ox = this.oy = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.bg, 0, 0, w, h);
    this.drawBackdrop(ctx, w, h);

    if (!playing) {
      this.drawFloaters(ctx);
      return;
    }

    this.x0 = view.x;
    this.y0 = view.y;
    this.x1 = view.x + w;
    this.y1 = view.y + h;
    this.ox = -view.x;
    this.oy = -view.y;
    if (r.shake > 0) {
      this.ox += rand(-r.shake, r.shake);
      this.oy += rand(-r.shake, r.shake);
    }
    this.base();
    this.drawArena(ctx);
    this.drawHazards(ctx, r.hazards);
    this.drawRings(ctx, r.rings);
    this.drawOrbs(r.orbs);
    this.drawPowerUps(ctx, r.powerUps);
    this.drawTelegraphs(ctx, r.enemies);
    this.drawEnemies(ctx, r.enemies, r.stasis > 0);
    ctx.globalCompositeOperation = "lighter";
    this.drawParticles(ctx, r.particles);
    this.drawBullets(ctx, r.bullets);
    ctx.globalCompositeOperation = "source-over";
    this.drawEnemyBullets(r.enemyBullets);
    if (game.state !== "over") this.drawPlayer(ctx, p, r);
    this.drawTexts(ctx, r.texts);

    this.ox = this.oy = 0;
    this.base();
    if (this.quality > 0) this.drawMotes(ctx, w, h);
    if (r.stasis > 0) {
      ctx.fillStyle = `rgba(120, 190, 255, ${0.05 + 0.03 * Math.sin(t * 6)})`;
      ctx.fillRect(0, 0, w, h);
    }
    this.drawIndicators(ctx, r, w, h);
    this.drawMinimap(ctx, r, p, w, h);
    if (r.banner) this.drawBanner(ctx, r.banner, w, h);

    // Red edge flash when hit, slow pulse when health is low.
    let alpha = r.hurtFlash * 0.8;
    if (game.state === "playing" && p.health <= p.maxHealth * 0.3) {
      alpha = Math.max(alpha, 0.25 + 0.2 * Math.sin(r.elapsed * 6));
    }
    if (alpha > 0.01) {
      ctx.globalAlpha = Math.min(alpha, 1);
      ctx.drawImage(this.vignette, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (r.flash > 0.01 && game.settings.shake) {
      ctx.globalAlpha = Math.min(0.5, r.flash * 0.5);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  // ---------- backdrop: every layer moves at its own speed ----------

  tileClouds(ctx, offX, offY, w, h) {
    const x0 = -((((offX % CLOUD_TILE) + CLOUD_TILE) % CLOUD_TILE));
    const y0 = -((((offY % CLOUD_TILE) + CLOUD_TILE) % CLOUD_TILE));
    for (let x = x0; x < w; x += CLOUD_TILE) {
      for (let y = y0; y < h; y += CLOUD_TILE) ctx.drawImage(this.clouds, x, y, CLOUD_TILE, CLOUD_TILE);
    }
  }

  drawBackdrop(ctx, w, h) {
    const t = this.time;
    const cam = this.cam;
    const world = this.world;
    if (this.quality > 0) this.tileClouds(ctx, cam.x * 0.06, cam.y * 0.06, w, h);

    const count = this.quality === 0 ? 60 : this.stars.length;
    const tint = this.theme.star;
    ctx.fillStyle = "#ffffff";
    let tinted = false;
    for (let i = 0; i < count; i++) {
      const s = this.stars[i];
      const x = (((s.x * w - cam.x * s.depth) % w) + w) % w;
      const y = (((s.y * h - cam.y * s.depth) % h) + h) % h;
      if (s.tint !== tinted) {
        tinted = s.tint;
        ctx.fillStyle = tinted ? tint : "#ffffff";
      }
      ctx.globalAlpha = (0.25 + s.depth) * (0.7 + 0.3 * Math.sin(t * 2 + s.phase));
      ctx.fillRect(x, y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  /** Dust close to the camera: it moves faster than the arena, which sells the depth. */
  drawMotes(ctx, w, h) {
    const cam = this.cam;
    ctx.fillStyle = this.theme.star;
    ctx.globalAlpha = 0.16;
    for (const m of this.motes) {
      const x = (((m.x * w - cam.x * m.depth) % w) + w) % w;
      const y = (((m.y * h - cam.y * m.depth) % h) + h) % h;
      ctx.fillRect(x, y, m.size, m.size);
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(ctx) {
    ctx.globalAlpha = 0.36;
    for (const b of this.floaters) {
      const s = this.enemySet(b.type);
      this.draw(s.normal, b.x, b.y, b.scale * Math.min(1, 34 / s.R), b.angle);
    }
    ctx.globalAlpha = 1;
  }

  /** The floor grid and the arena wall. */
  drawArena(ctx) {
    const world = this.world;
    const theme = this.theme;
    const x0 = Math.max(0, this.x0);
    const y0 = Math.max(0, this.y0);
    const x1 = Math.min(world.w, this.x1);
    const y1 = Math.min(world.h, this.y1);
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(theme.grid, 0.06);
    ctx.beginPath();
    for (let x = Math.ceil(x0 / GRID) * GRID; x <= x1; x += GRID) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let y = Math.ceil(y0 / GRID) * GRID; y <= y1; y += GRID) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.stroke();

    // Only bother with the wall when an edge of the arena is in view.
    if (this.x0 > 20 && this.y0 > 20 && this.x1 < world.w - 20 && this.y1 < world.h - 20) return;
    const m = 400;
    ctx.fillStyle = "rgba(3, 2, 8, 0.55)";
    ctx.fillRect(-m, -m, world.w + m * 2, m);
    ctx.fillRect(-m, world.h, world.w + m * 2, m);
    ctx.fillRect(-m, 0, m, world.h);
    ctx.fillRect(world.w, 0, m, world.h);
    ctx.strokeStyle = rgba(theme.wall, 0.16);
    ctx.lineWidth = 16;
    ctx.strokeRect(0, 0, world.w, world.h);
    ctx.strokeStyle = rgba(theme.wall, 0.9);
    ctx.lineWidth = 3;
    ctx.setLineDash([36, 14]);
    ctx.lineDashOffset = -this.time * 26;
    ctx.strokeRect(0, 0, world.w, world.h);
    ctx.setLineDash([]);
  }

  /** Where a shell is about to land: the circle fills up as it falls. */
  drawHazards(ctx, hazards) {
    for (const hz of hazards) {
      if (!this.seen(hz.x, hz.y, hz.radius)) continue;
      const k = 1 - Math.max(0, hz.delay) / hz.maxDelay;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius * k, 0, TAU);
      ctx.fillStyle = `rgba(255, 150, 40, ${0.12 + 0.2 * k})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, TAU);
      ctx.moveTo(hz.x - 12, hz.y);
      ctx.lineTo(hz.x + 12, hz.y);
      ctx.moveTo(hz.x, hz.y - 12);
      ctx.lineTo(hz.x, hz.y + 12);
      ctx.strokeStyle = `rgba(255, 190, 90, ${0.5 + 0.5 * k})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([14, 8]);
      ctx.lineDashOffset = this.time * 40;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  drawRings(ctx, rings) {
    for (const g of rings) {
      if (!this.seen(g.x, g.y, g.r1)) continue;
      const t = 1 - g.life / g.maxLife;
      const radius = g.r0 + (g.r1 - g.r0) * (1 - (1 - t) * (1 - t));
      ctx.beginPath();
      ctx.arc(g.x, g.y, Math.max(0.5, radius), 0, TAU);
      if (g.fill) {
        ctx.globalAlpha = 0.3 * (1 - t);
        ctx.fillStyle = g.color;
        ctx.fill();
      } else {
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = g.color;
        ctx.lineWidth = Math.max(1, g.width * (1 - t));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawOrbs(orbs) {
    const ctx = this.ctx;
    const sprite = this.sprites.orb;
    const t = this.time;
    for (const o of orbs) {
      if (!this.seen(o.x, o.y, 20)) continue;
      if (o.life < 3 && Math.floor(o.life * 8) % 2 === 0) continue; // blink before vanishing
      const s = 0.85 + 0.15 * Math.sin(t * 6 + o.x * 0.05);
      const size = sprite.size * s;
      ctx.drawImage(sprite.c, o.x - size / 2, o.y - size / 2, size, size);
    }
  }

  drawPowerUps(ctx, powerUps) {
    const cfg = CONFIG.powerUps;
    for (const u of powerUps) {
      if (!this.seen(u.x, u.y, 60)) continue;
      if (u.life < 2 && Math.floor(u.life * 8) % 2 === 0) continue; // blink before vanishing
      const bob = Math.sin(u.age * 4) * 4;
      const pulse = 1 + Math.sin(u.age * 6) * 0.06;
      this.draw(this.sprites.powerUps[u.type], u.x, u.y + bob, pulse);
      // Time left, as a ring that runs down.
      ctx.beginPath();
      ctx.arc(u.x, u.y + bob, cfg.size / 2 + 9, -Math.PI / 2, -Math.PI / 2 + TAU * (u.life / cfg.lifetime));
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  /** Warnings before an attack: a lane for a charge, a laser for a sniper, a circle for a blast. */
  drawTelegraphs(ctx, enemies) {
    const t = this.time;
    for (const e of enemies) {
      const def = e.def;
      if (def.ai === "graviton") {
        if (!this.seen(e.x, e.y, TELEGRAPH.graviton.range)) continue;
        // Rings falling into it show how far the pull reaches.
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const k = (e.pulse + i / 3) % 1;
          ctx.globalAlpha = 0.28 * k;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.radius + (TELEGRAPH.graviton.range - e.radius) * (1 - k), 0, TAU);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        continue;
      }
      if (e.state === "wind") {
        const c = def.boss ? TELEGRAPH.boss : def;
        const progress = 1 - Math.max(0, e.timer) / c.wind;
        const len = c.chargeSpeed * c.charge;
        if (!this.seen(e.x, e.y, len)) continue;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.dirX * len, e.y + e.dirY * len);
        ctx.strokeStyle = rgba(def.color, 0.1 + 0.14 * progress);
        ctx.lineWidth = e.radius * 2 * progress;
        ctx.stroke();
        ctx.strokeStyle = rgba("#ffffff", 0.25 + 0.5 * progress);
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 10]);
        ctx.lineDashOffset = -t * 80;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineCap = "butt";
      } else if (def.ai === "sniper" && e.state === "aim") {
        const a = Math.atan2(e.aimY - e.y, e.aimX - e.x);
        const locked = e.aiming > 0.74;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(a) * 1800, e.y + Math.sin(a) * 1800);
        ctx.strokeStyle = locked ? "rgba(255, 255, 255, 0.95)" : rgba(def.color, 0.25 + 0.5 * e.aiming);
        ctx.lineWidth = locked ? 3 : 1.5;
        ctx.stroke();
      } else if (e.state === "fuse" && def.blast) {
        if (!this.seen(e.x, e.y, def.blast)) continue;
        ctx.beginPath();
        ctx.arc(e.x, e.y, def.blast, 0, TAU);
        ctx.fillStyle = rgba("#ff5c2e", 0.08 + 0.22 * e.aiming);
        ctx.fill();
        ctx.strokeStyle = rgba("#ffd166", 0.5 + 0.5 * e.aiming);
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (e.aiming > 0 && this.seen(e.x, e.y, e.radius + 30)) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 6 + (1 - e.aiming) * 16, 0, TAU);
        ctx.strokeStyle = rgba(C.enemyBullet, 0.3 + 0.6 * e.aiming);
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  }

  drawEnemies(ctx, enemies, frozen) {
    const t = this.time;
    for (const e of enemies) {
      if (!this.seen(e.x, e.y, e.radius * 2.2)) continue;
      const set = this.enemySet(e.type);
      // New arrivals pop in; after that the body breathes a little.
      const life = e.age < 0.25 ? 0.5 + 2 * e.age : frozen ? 1 : 1 + 0.035 * Math.sin(t * 5 + e.wave);
      const scale = (e.radius / set.R) * life;
      if (e.elite) this.draw(this.sprites.eliteGlow, e.x, e.y, (e.radius * 2.2) / 64);
      // Winding up for a charge, or about to blow: it shakes.
      const jitter = e.state === "wind" || e.state === "fuse" ? 2.5 : 0;
      const x = e.x + (jitter ? rand(-jitter, jitter) : 0);
      const y = e.y + (jitter ? rand(-jitter, jitter) : 0);
      const angle = e.angle || 0.0001;
      if (e.alpha < 1) ctx.globalAlpha = Math.max(0.05, e.alpha);
      this.draw(set.normal, x, y, scale, angle);
      if (e.hitFlash > 0) {
        // White flash on a hit. Large enemies are hit constantly, so theirs is fainter.
        ctx.globalAlpha = Math.min(1, e.hitFlash / 0.08) * (e.radius > 50 ? 0.4 : 0.8);
        this.draw(set.flash, x, y, scale, angle);
      }
      ctx.globalAlpha = 1;
    }

    // Rings and arcs are batched: one path per kind.
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.gold;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -t * 30;
    ctx.beginPath();
    for (const e of enemies) {
      if (!e.elite || !this.seen(e.x, e.y, e.radius + 12)) continue;
      ctx.moveTo(e.x + e.radius + 9, e.y);
      ctx.arc(e.x, e.y, e.radius + 9, 0, TAU);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Guardian shields: the arc shows which side is covered.
    ctx.strokeStyle = C.shield;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const e of enemies) {
      if (!e.def.frontShield || !this.seen(e.x, e.y, e.radius + 14)) continue;
      const r = e.radius + 10;
      ctx.moveTo(e.x + Math.cos(e.angle - 1.2) * r, e.y + Math.sin(e.angle - 1.2) * r);
      ctx.arc(e.x, e.y, r, e.angle - 1.2, e.angle + 1.2);
    }
    ctx.stroke();
    ctx.lineCap = "butt";

    // Frozen or chilled.
    ctx.strokeStyle = "rgba(166, 233, 255, 0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const e of enemies) {
      if (!(frozen || e.chill > 0) || !this.seen(e.x, e.y, e.radius + 6)) continue;
      ctx.moveTo(e.x + e.radius + 3, e.y);
      ctx.arc(e.x, e.y, e.radius + 3, 0, TAU);
    }
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    for (const e of enemies) {
      if (e.health >= e.maxHealth || e.def.boss || e.ghost || !this.seen(e.x, e.y, e.radius + 8)) continue;
      const r = e.radius + 5;
      const from = -Math.PI / 2;
      ctx.moveTo(e.x + Math.cos(from) * r, e.y + Math.sin(from) * r);
      ctx.arc(e.x, e.y, r, from, from + TAU * Math.max(0, e.health / e.maxHealth));
    }
    ctx.stroke();
  }

  /** Square sparks, additive. Fill style only changes when the colour does. */
  drawParticles(ctx, particles) {
    let color = "";
    for (const p of particles) {
      if (!this.seen(p.x, p.y, 8)) continue;
      const k = p.life / p.maxLife;
      const size = p.r * (0.4 + 0.6 * k) * 2;
      if (p.color !== color) {
        color = p.color;
        ctx.fillStyle = color;
      }
      ctx.globalAlpha = k;
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  /** Bullets are streaks: a wide coloured stroke and a thin bright one, each a single path. */
  drawBullets(ctx, bullets) {
    if (!bullets.length) return;
    const trail = TRAILS[this.trail];
    const glow = trail.rainbow ? `hsl(${(this.time * 140) % 360}, 100%, 62%)` : trail.glow;
    const back = 0.017; // seconds of travel shown as the streak
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const b of bullets) {
      if (!this.seen(b.x, b.y, 50)) continue;
      ctx.moveTo(b.x - b.vx * back, b.y - b.vy * back);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = glow;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = trail.core;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.lineCap = "butt";
  }

  drawEnemyBullets(bullets) {
    const ctx = this.ctx;
    const shots = this.sprites.shots;
    for (const b of bullets) {
      if (!this.seen(b.x, b.y, 30)) continue;
      const sprite = shots[b.kind] ?? shots[""];
      const size = sprite.size * (0.9 + 0.12 * Math.sin(b.age * 14));
      ctx.drawImage(sprite.c, b.x - size / 2, b.y - size / 2, size, size);
    }
  }

  drawPlayer(ctx, p, r) {
    const sp = this.sprites;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 10) {
      // Engine glow trailing behind the direction of travel.
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(0.9, speed / 500);
      const k = p.radius / speed;
      const flicker = 0.9 + 0.2 * Math.sin(this.time * 40);
      this.draw(sp.thrust, p.x - p.vx * k * 0.9, p.y - p.vy * k * 0.9, flicker);
      this.draw(sp.thrust, p.x - p.vx * k * 1.6, p.y - p.vy * k * 1.6, 0.65 * flicker);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }

    const blink = p.invuln > 0 && p.dashTime <= 0 && Math.floor(p.invuln * 14) % 2 === 0;
    const recoil = p.muzzleFlash > 0 ? 3 : 0;
    ctx.globalAlpha = blink ? 0.4 : 1;
    this.draw(sp.player, p.x - Math.cos(p.angle) * recoil, p.y - Math.sin(p.angle) * recoil, 1, p.angle || 0.0001);
    ctx.globalAlpha = 1;

    if (p.muzzleFlash > 0) {
      const m = CONFIG.weapon.muzzle + 6;
      ctx.globalCompositeOperation = "lighter";
      this.draw(sp.muzzle, p.x + Math.cos(p.angle) * m, p.y + Math.sin(p.angle) * m, 0.6 + p.muzzleFlash * 8);
      ctx.globalCompositeOperation = "source-over";
    }

    if (p.drones) {
      const orbit = CONFIG.drone.orbit;
      for (let i = 0; i < p.drones; i++) {
        const a = r.droneAngle + (i / p.drones) * TAU;
        this.draw(sp.drone, p.x + Math.cos(a) * orbit, p.y + Math.sin(a) * orbit, 1, a + Math.PI / 2);
      }
    }

    // Dash recharge: an arc that fills around the ship.
    if (p.dashCooldown > 0) {
      const frac = 1 - p.dashCooldown / p.dashCooldownMax;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 12, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Hit by a frost shot: iced over until it wears off.
    if (p.slow > 0) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 6, 0, TAU);
      ctx.fillStyle = "rgba(166, 233, 255, 0.18)";
      ctx.fill();
      ctx.strokeStyle = "rgba(166, 233, 255, 0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (p.shield > 0) {
      const frac = Math.min(1, p.shield / CONFIG.powerUps.shieldAmount);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 18, 0, TAU);
      ctx.fillStyle = "rgba(123, 224, 255, 0.1)";
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = C.shield;
      ctx.globalAlpha = 0.35 + 0.65 * frac;
      ctx.setLineDash([16, 9]);
      ctx.lineDashOffset = -this.time * 34;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
  }

  drawTexts(ctx, texts) {
    if (!texts.length) return;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(8, 6, 18, 0.9)";
    for (const t of texts) {
      if (!this.seen(t.x, t.y, 120)) continue;
      ctx.globalAlpha = Math.min(1, t.life / (t.maxLife * 0.5));
      ctx.font = `700 ${t.big ? 26 : 20}px ${FONT}`;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color ?? C.white;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- screen-space overlays ----------

  /** Where an off-screen world point sits on the edge of the screen. Returns false if it is on screen. */
  edgeMark(x, y, w, h, inset) {
    const sx = x - this.x0;
    const sy = y - this.y0;
    if (sx >= 0 && sx <= w && sy >= 0 && sy <= h) return false;
    const dx = sx - w / 2;
    const dy = sy - h / 2;
    const k = Math.min((w / 2 - inset) / Math.abs(dx || 1e-6), (h / 2 - inset) / Math.abs(dy || 1e-6));
    this.mark.x = w / 2 + dx * k;
    this.mark.y = h / 2 + dy * k;
    this.mark.a = Math.atan2(dy, dx);
    return true;
  }

  arrow(ctx, size, color) {
    const { x, y, a } = this.mark;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(x + cos * size, y + sin * size);
    ctx.lineTo(x - cos * size * 0.7 - sin * size * 0.8, y - sin * size * 0.7 + cos * size * 0.8);
    ctx.lineTo(x - cos * size * 0.3, y - sin * size * 0.3);
    ctx.lineTo(x - cos * size * 0.7 + sin * size * 0.8, y - sin * size * 0.7 - cos * size * 0.8);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(8, 6, 18, 0.8)";
    ctx.stroke();
  }

  /** Arrows on the screen edge pointing at bosses and power-ups that are out of view. */
  drawIndicators(ctx, r, w, h) {
    const pulse = 1 + 0.15 * Math.sin(this.time * 8);
    for (const u of r.powerUps) {
      if (this.edgeMark(u.x, u.y, w, h, 30)) this.arrow(ctx, 9, POWER_UPS[u.type].color);
    }
    if (!r.director.bossAlive) return;
    for (const e of r.enemies) {
      if (e.def.boss && this.edgeMark(e.x, e.y, w, h, 44)) this.arrow(ctx, 18 * pulse, C.enemy);
    }
  }

  drawMinimap(ctx, r, p, w, h) {
    const world = this.world;
    const mw = w < 720 ? 92 : 148;
    const k = mw / world.w;
    const mh = world.h * k;
    const x0 = w - mw - 16;
    const y0 = w < 720 ? 64 : 76;
    ctx.fillStyle = "rgba(8, 6, 18, 0.6)";
    ctx.fillRect(x0, y0, mw, mh);
    ctx.fillStyle = C.enemy;
    for (const e of r.enemies) {
      if (e.def.boss || e.elite) continue;
      ctx.fillRect(x0 + e.x * k - 1, y0 + e.y * k - 1, 2, 2);
    }
    ctx.fillStyle = C.gold;
    for (const e of r.enemies) {
      if (e.elite) ctx.fillRect(x0 + e.x * k - 1.5, y0 + e.y * k - 1.5, 3, 3);
    }
    for (const u of r.powerUps) {
      ctx.fillStyle = POWER_UPS[u.type].color;
      ctx.fillRect(x0 + u.x * k - 2, y0 + u.y * k - 2, 4, 4);
    }
    for (const e of r.enemies) {
      if (!e.def.boss) continue;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x0 + e.x * k - 4, y0 + e.y * k - 4, 8, 8);
      ctx.fillStyle = C.enemy;
      ctx.fillRect(x0 + e.x * k - 3, y0 + e.y * k - 3, 6, 6);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
    const vx = Math.max(0, this.x0);
    const vy = Math.max(0, this.y0);
    ctx.strokeRect(x0 + vx * k, y0 + vy * k, (Math.min(world.w, this.x1) - vx) * k, (Math.min(world.h, this.y1) - vy) * k);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0 + p.x * k - 2, y0 + p.y * k - 2, 4, 4);
    ctx.strokeStyle = rgba(this.theme.wall, 0.7);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0, mw, mh);
  }

  /** Wave and boss announcements across the upper part of the screen. */
  drawBanner(ctx, banner, w, h) {
    const age = banner.maxLife - banner.life;
    const alpha = Math.min(1, age / 0.25, banner.life / 0.5);
    const size = Math.min(72, w * 0.1);
    const y = h * 0.27;
    const slide = (1 - Math.min(1, age / 0.25)) * 30;
    const color = banner.danger ? C.enemy : C.white;
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillStyle = rgba(banner.danger ? "#3a0612" : "#0b0a14", 0.55);
    ctx.fillRect(0, y - size * 0.85, w, size * (banner.sub ? 2.1 : 1.6));
    ctx.fillStyle = rgba(banner.danger ? C.enemy : C.player, 0.8);
    ctx.fillRect(0, y - size * 0.85, w, 2);
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(banner.text.toUpperCase(), w / 2 + slide, y);
    if (banner.sub) {
      ctx.font = `600 ${size * 0.32}px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.fillText(banner.sub.toUpperCase(), w / 2 - slide, y + size * 0.75);
    }
    ctx.globalAlpha = 1;
  }
}
