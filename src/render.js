import { CONFIG } from "./config.js";
import { TAU, rand } from "./util.js";

const C = CONFIG.colors;

/** Draws the game. Shadow/glow effects are pre-rendered once, never per frame. */
export class Renderer {
  constructor(canvas, images) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.images = images;
    this.time = 0;
    this.stars = Array.from({ length: 140 }, () => ({
      x: Math.random(),
      y: Math.random(),
      depth: rand(0.2, 1),
      size: Math.random() < 0.85 ? 1 : 2,
    }));
    this.bubbles = [];
    this.bg = document.createElement("canvas");
    this.vignette = document.createElement("canvas");
    this.glow = this.makeGlow(CONFIG.player.radius);
  }

  resize(view) {
    this.view = view;
    const { w, h, dpr } = view;
    for (const c of [this.bg, this.vignette]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }

    const b = this.bg.getContext("2d");
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = b.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 1.6);
    g.addColorStop(0, C.bgGlow);
    g.addColorStop(1, C.bg);
    b.fillStyle = g;
    b.fillRect(0, 0, w, h);

    const v = this.vignette.getContext("2d");
    v.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 1.8);
    vg.addColorStop(0, "rgba(239, 35, 60, 0)");
    vg.addColorStop(1, "rgba(239, 35, 60, 0.75)");
    v.fillStyle = vg;
    v.fillRect(0, 0, w, h);

    if (!this.bubbles.length) this.seedBubbles(view);
  }

  makeGlow(radius) {
    const size = radius * 4;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(size / 2, size / 2, radius * 0.6, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  // ---------- menu background ("attract mode") ----------

  seedBubbles(view) {
    this.bubbles = Array.from({ length: 14 }, (_, i) => ({
      x: rand(0, view.w),
      y: rand(0, view.h),
      r: rand(14, 70),
      vx: rand(-18, 18),
      vy: rand(-14, 14),
      teal: i === 0,
    }));
  }

  updateAttract(dt, view) {
    for (const b of this.bubbles) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const m = b.r + 10;
      if (b.x < -m) b.x = view.w + m;
      if (b.x > view.w + m) b.x = -m;
      if (b.y < -m) b.y = view.h + m;
      if (b.y > view.h + m) b.y = -m;
    }
  }

  // ---------- frame ----------

  render(game) {
    const ctx = this.ctx;
    const { w, h, dpr } = this.view;
    this.time = performance.now() / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.bg, 0, 0, w, h);
    this.drawStars(ctx, w, h, game.state === "playing" ? game.run.elapsed : this.time);

    if (game.state === "menu") {
      this.drawBubbles(ctx);
      return;
    }

    const r = game.run;
    ctx.save();
    if (r.shake > 0) ctx.translate(rand(-r.shake, r.shake), rand(-r.shake, r.shake));
    this.drawPowerUps(ctx, r.powerUps);
    this.drawParticles(ctx, r.particles);
    this.drawBullets(ctx, r.bullets);
    this.drawEnemies(ctx, r.enemies);
    if (game.state !== "over") this.drawPlayer(ctx, game.player);
    this.drawTexts(ctx, r.texts);
    ctx.restore();

    // Red edge flash when hit, slow pulse when health is low.
    const p = game.player;
    let alpha = r.hurtFlash * 0.8;
    if (game.state === "playing" && p.health <= p.maxHealth * 0.3) {
      alpha = Math.max(alpha, 0.25 + 0.2 * Math.sin(r.elapsed * 6));
    }
    if (alpha > 0.01) {
      ctx.globalAlpha = Math.min(alpha, 1);
      ctx.drawImage(this.vignette, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  drawStars(ctx, w, h, t) {
    ctx.fillStyle = "#ffffff";
    for (const s of this.stars) {
      const y = (s.y * h + t * 12 * s.depth) % h;
      ctx.globalAlpha = 0.15 + s.depth * 0.45;
      ctx.fillRect(s.x * w, y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  drawBubbles(ctx) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.white;
    for (const b of this.bubbles) {
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fillStyle = b.teal ? C.player : C.enemy;
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawPlayer(ctx, p) {
    const blink = p.invuln > 0 && Math.floor(p.invuln * 14) % 2 === 0;
    ctx.save();
    ctx.globalAlpha = blink ? 0.35 : 1;
    const gs = this.glow.width;
    ctx.drawImage(this.glow, p.x - gs / 2, p.y - gs / 2);

    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    // Barrel
    ctx.fillStyle = C.white;
    ctx.fillRect(0, -7.5, CONFIG.weapon.muzzle, 15);
    // Hull
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, TAU);
    ctx.fillStyle = C.player;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.white;
    ctx.stroke();
    ctx.restore();

    if (p.shield > 0) {
      const frac = p.shield / CONFIG.powerUps.shieldAmount;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 14, 0, TAU);
      ctx.fillStyle = "rgba(123, 224, 226, 0.12)";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = C.shield;
      ctx.globalAlpha = 0.35 + 0.65 * frac;
      ctx.setLineDash([14, 8]);
      ctx.lineDashOffset = -this.time * 30;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawEnemies(ctx, enemies) {
    ctx.lineWidth = 3;
    for (const e of enemies) {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, TAU);
      ctx.fillStyle = e.hitFlash > 0 ? C.white : e.health < e.maxHealth * 0.5 ? C.enemyHurt : C.enemy;
      ctx.fill();
      ctx.strokeStyle = C.white;
      ctx.stroke();
      if (e.health < e.maxHealth) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 7, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, e.health / e.maxHealth));
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.stroke();
      }
    }
  }

  drawBullets(ctx, bullets) {
    const r = CONFIG.weapon.bulletRadius;
    ctx.beginPath();
    for (const b of bullets) {
      ctx.moveTo(b.x + r * 2.2, b.y);
      ctx.arc(b.x, b.y, r * 2.2, 0, TAU);
    }
    ctx.fillStyle = C.bulletGlow;
    ctx.fill();
    ctx.beginPath();
    for (const b of bullets) {
      ctx.moveTo(b.x + r, b.y);
      ctx.arc(b.x, b.y, r, 0, TAU);
    }
    ctx.fillStyle = C.bullet;
    ctx.fill();
  }

  /** Particles batched into four alpha buckets: four fills instead of one per particle. */
  drawParticles(ctx, particles) {
    if (!particles.length) return;
    ctx.fillStyle = C.enemy;
    for (let bucket = 1; bucket <= 4; bucket++) {
      ctx.beginPath();
      let any = false;
      for (const p of particles) {
        if (Math.ceil((p.life / p.maxLife) * 4) !== bucket) continue;
        const r = p.r * (0.4 + 0.6 * (p.life / p.maxLife));
        ctx.moveTo(p.x + r, p.y);
        ctx.arc(p.x, p.y, r, 0, TAU);
        any = true;
      }
      if (!any) continue;
      ctx.globalAlpha = bucket / 4;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPowerUps(ctx, powerUps) {
    const size = CONFIG.powerUps.size;
    for (const u of powerUps) {
      if (u.life < 2 && Math.floor(u.life * 8) % 2 === 0) continue; // blink before vanishing
      const bob = Math.sin(u.age * 4) * 4;
      const pulse = 1 + Math.sin(u.age * 6) * 0.08;
      ctx.beginPath();
      ctx.arc(u.x, u.y + bob, (size / 2 + 8) * pulse, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.stroke();
      const img = this.images[u.type];
      if (img?.complete) ctx.drawImage(img, u.x - size / 2, u.y + bob - size / 2, size, size);
    }
  }

  drawTexts(ctx, texts) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const t of texts) {
      ctx.globalAlpha = Math.min(1, t.life / (t.maxLife * 0.5));
      ctx.font = `${t.big ? 30 : 24}px "Luckiest Guy", "Manrope", sans-serif`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = C.bg;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = C.white;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
