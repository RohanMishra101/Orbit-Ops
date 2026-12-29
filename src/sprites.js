import { CONFIG } from "./config.js";
import { ENEMY_TYPES } from "./entities.js";
import { iconPaths } from "./icons.js";
import { SHIPS } from "./ships.js";
import { TAU } from "./util.js";

// Everything on screen is drawn once into an offscreen canvas (a "sprite") and
// then blitted each frame. This file holds the artwork: one outline and one
// set of details per enemy shape and per ship. All shapes face +x and are
// given in units of the body radius R.

const DARK = "rgba(10, 7, 22, 0.78)";
const LIGHT = "rgba(255, 255, 255, 0.8)";

// ---------- colour helpers ----------

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex, a) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function mix(hex, other, t) {
  const a = rgb(hex);
  const b = rgb(other);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

// ---------- path helpers ----------

/** An offscreen canvas `size` logical pixels wide, drawn once with the origin at its centre. */
export function makeSprite(size, dpr, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = Math.max(2, Math.ceil(size * dpr));
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  g.translate(size / 2, size / 2);
  draw(g, size);
  return { c, size };
}

/** Adds a closed polygon to the current path. Points are x, y pairs in units of R. */
function poly(g, R, pts) {
  // All parts of an outline must wind the same way, or the places where two
  // of them overlap would be left unfilled. Circles wind positive, so do these.
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i += 2) area += pts[i] * pts[(i + 3) % n] - pts[(i + 2) % n] * pts[i + 1];
  if (area >= 0) {
    g.moveTo(pts[0] * R, pts[1] * R);
    for (let i = 2; i < n; i += 2) g.lineTo(pts[i] * R, pts[i + 1] * R);
  } else {
    g.moveTo(pts[n - 2] * R, pts[n - 1] * R);
    for (let i = n - 4; i >= 0; i -= 2) g.lineTo(pts[i] * R, pts[i + 1] * R);
  }
  g.closePath();
}

/** The same polygon on both sides of the x axis. */
function mirror(g, R, pts) {
  poly(g, R, pts);
  poly(
    g,
    R,
    pts.map((v, i) => (i % 2 ? -v : v)),
  );
}

function ngon(g, n, radius, offset = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + offset;
    g[i ? "lineTo" : "moveTo"](Math.cos(a) * radius, Math.sin(a) * radius);
  }
  g.closePath();
}

function star(g, points, outer, inner, offset = 0) {
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU + offset;
    const r = i % 2 ? inner : outer;
    g[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}

function circle(g, x, y, r) {
  g.moveTo(x + r, y);
  g.arc(x, y, r, 0, TAU);
}

function disc(g, x, y, r, fill) {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fillStyle = fill;
  g.fill();
}

/** A glowing light: white-hot centre fading into the colour. */
function core(g, x, y, r, color) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.4, mix(color, "#ffffff", 0.45));
  grad.addColorStop(1, rgba(color, 0));
  disc(g, x, y, r, grad);
}

/** A dark socket with a pupil that looks forward. */
function eye(g, x, y, r, pupil = "#ffffff") {
  disc(g, x, y, r, DARK);
  disc(g, x + r * 0.3, y, r * 0.42, pupil);
}

function line(g, R, x0, y0, x1, y1, width, style = DARK) {
  g.beginPath();
  g.moveTo(x0 * R, y0 * R);
  g.lineTo(x1 * R, y1 * R);
  g.lineWidth = width * R;
  g.lineCap = "round";
  g.strokeStyle = style;
  g.stroke();
}

function ringLine(g, r, width, style) {
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.lineWidth = width;
  g.strokeStyle = style;
  g.stroke();
}

// ---------- enemy artwork ----------

// outline(g, R) adds the silhouette to the current path;
// details(g, R, color) paints on top of the filled body.
const SHAPES = {
  // A crab: round shell with two pincers.
  chaser: {
    outline(g, R) {
      circle(g, -0.1 * R, 0, 0.86 * R);
      mirror(g, R, [0.3, 0.5, 1.2, 0.62, 0.95, 0.12, 0.5, 0.2]);
    },
    details(g, R) {
      eye(g, 0.28 * R, 0, 0.34 * R);
      line(g, R, -0.75, 0.3, -0.3, 0.62, 0.08);
      line(g, R, -0.75, -0.3, -0.3, -0.62, 0.08);
    },
  },
  mini: {
    outline(g, R) {
      star(g, 3, 1.15 * R, 0.62 * R);
    },
    details(g, R) {
      eye(g, 0.15 * R, 0, 0.36 * R);
    },
  },
  gnat: {
    outline(g, R) {
      poly(g, R, [1.25, 0, -0.5, 0.45, -0.95, 1.05, -0.55, 0, -0.95, -1.05, -0.5, -0.45]);
    },
    details(g, R, color) {
      core(g, 0.15 * R, 0, 0.5 * R, color);
    },
  },
  // A boomerang.
  weaver: {
    outline(g, R) {
      poly(g, R, [0.95, 0, 0.1, 0.55, -0.35, 1.2, -1, 1.05, -0.35, 0.3, -0.6, 0, -0.35, -0.3, -1, -1.05, -0.35, -1.2, 0.1, -0.55]);
    },
    details(g, R, color) {
      line(g, R, -0.4, 0.95, 0.05, 0.4, 0.09);
      line(g, R, -0.4, -0.95, 0.05, -0.4, 0.09);
      core(g, 0.25 * R, 0, 0.42 * R, color);
    },
  },
  // Four legs around a small body.
  hopper: {
    outline(g, R) {
      star(g, 4, 1.25 * R, 0.55 * R, TAU / 8);
    },
    details(g, R, color) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + TAU / 8;
        line(g, R, Math.cos(a) * 0.5, Math.sin(a) * 0.5, Math.cos(a) * 1, Math.sin(a) * 1, 0.08);
      }
      disc(g, 0, 0, 0.42 * R, DARK);
      core(g, 0, 0, 0.36 * R, color);
    },
  },
  // A teardrop with a burning nose.
  comet: {
    outline(g, R) {
      g.moveTo(-1.45 * R, 0);
      g.quadraticCurveTo(-0.2 * R, 0.9 * R, 0.35 * R, 0.72 * R);
      g.arc(0.3 * R, 0, 0.72 * R, 1.5, -1.5, true);
      g.quadraticCurveTo(-0.2 * R, -0.9 * R, -1.45 * R, 0);
      g.closePath();
    },
    details(g, R) {
      line(g, R, -1.05, 0, -0.3, 0, 0.1, LIGHT);
      line(g, R, -0.7, 0.28, -0.2, 0.36, 0.07, LIGHT);
      line(g, R, -0.7, -0.28, -0.2, -0.36, 0.07, LIGHT);
      core(g, 0.4 * R, 0, 0.6 * R, "#fff0a8");
    },
  },
  // A missile with tail fins.
  seeker: {
    outline(g, R) {
      poly(g, R, [1.35, 0, 0.65, 0.42, -0.55, 0.42, -1.15, 0.95, -0.95, 0.3, -1.15, 0, -0.95, -0.3, -1.15, -0.95, -0.55, -0.42, 0.65, -0.42]);
    },
    details(g, R, color) {
      line(g, R, 0.25, -0.4, 0.25, 0.4, 0.1);
      line(g, R, -0.25, -0.4, -0.25, 0.4, 0.1);
      core(g, 0.78 * R, 0, 0.34 * R, color);
      core(g, -1.05 * R, 0, 0.3 * R, "#ffd9a0");
    },
  },
  // A hexagon carrying two small moons.
  orbiter: {
    outline(g, R) {
      ngon(g, 6, 0.95 * R);
      circle(g, 0, 1.02 * R, 0.26 * R);
      circle(g, 0, -1.02 * R, 0.26 * R);
    },
    details(g, R, color) {
      disc(g, 0, 0, 0.56 * R, DARK);
      ringLine(g, 0.56 * R, 0.07 * R, LIGHT);
      core(g, 0, 0, 0.42 * R, color);
      disc(g, 0, 1.02 * R, 0.11 * R, "#ffffff");
      disc(g, 0, -1.02 * R, 0.11 * R, "#ffffff");
    },
  },
  // An arrowhead.
  dasher: {
    outline(g, R) {
      poly(g, R, [1.3, 0, 0.1, 0.5, -0.95, 1.0, -0.5, 0.25, -0.75, 0, -0.5, -0.25, -0.95, -1.0, 0.1, -0.5]);
    },
    details(g, R, color) {
      line(g, R, -0.1, 0, 0.85, 0, 0.13, LIGHT);
      line(g, R, -0.7, 0.72, -0.1, 0.36, 0.08);
      line(g, R, -0.7, -0.72, -0.1, -0.36, 0.08);
      core(g, -0.55 * R, 0, 0.32 * R, color);
    },
  },
  // A battering ram.
  juggernaut: {
    outline(g, R) {
      poly(g, R, [1.2, 0.5, 0.55, 1.0, -0.95, 0.92, -0.65, 0.3, -0.95, 0, -0.65, -0.3, -0.95, -0.92, 0.55, -1.0, 1.2, -0.5]);
    },
    details(g, R, color) {
      g.beginPath();
      poly(g, R, [1.08, 0.42, 0.72, 0.42, 0.72, -0.42, 1.08, -0.42]);
      g.fillStyle = DARK;
      g.fill();
      for (const y of [-0.24, 0, 0.24]) line(g, R, 0.8, y, 1.0, y, 0.07, "#ffd166");
      line(g, R, 0.4, 0.8, -0.6, 0.72, 0.07);
      line(g, R, 0.4, -0.8, -0.6, -0.72, 0.07);
      disc(g, -0.05 * R, 0, 0.36 * R, DARK);
      core(g, -0.05 * R, 0, 0.3 * R, color);
    },
  },
  // A diamond turret with one barrel.
  shooter: {
    outline(g, R) {
      poly(g, R, [1.05, 0, 0, 1.05, -1.05, 0, 0, -1.05]);
      poly(g, R, [0.4, 0.16, 1.4, 0.16, 1.4, -0.16, 0.4, -0.16]);
    },
    details(g, R, color) {
      disc(g, 0, 0, 0.5 * R, DARK);
      ringLine(g, 0.5 * R, 0.06 * R, LIGHT);
      core(g, 0, 0, 0.36 * R, color);
      line(g, R, 0.62, 0, 1.25, 0, 0.1);
    },
  },
  // A wider hull with three barrels.
  gunner: {
    outline(g, R) {
      poly(g, R, [0.75, 0.6, 0.2, 1.05, -0.9, 0.75, -1.05, 0, -0.9, -0.75, 0.2, -1.05, 0.75, -0.6]);
      for (const y of [-0.5, 0, 0.5]) poly(g, R, [0.3, y + 0.13, 1.35, y + 0.13, 1.35, y - 0.13, 0.3, y - 0.13]);
    },
    details(g, R, color) {
      for (const y of [-0.5, 0, 0.5]) line(g, R, 0.85, y, 1.22, y, 0.09);
      disc(g, -0.15 * R, 0, 0.46 * R, DARK);
      core(g, -0.15 * R, 0, 0.34 * R, color);
      line(g, R, -0.8, 0.5, -0.4, 0.75, 0.07);
      line(g, R, -0.8, -0.5, -0.4, -0.75, 0.07);
    },
  },
  // A snowflake.
  chiller: {
    outline(g, R) {
      star(g, 6, 1.22 * R, 0.6 * R);
    },
    details(g, R) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        line(g, R, 0, 0, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.07, LIGHT);
      }
      disc(g, 0, 0, 0.34 * R, DARK);
      core(g, 0, 0, 0.3 * R, "#e8fbff");
    },
  },
  // Long and thin, with a scope.
  sniper: {
    outline(g, R) {
      poly(g, R, [1.6, 0.09, 0.3, 0.3, -0.4, 0.95, -0.95, 0.75, -0.7, 0.25, -0.95, 0, -0.7, -0.25, -0.95, -0.75, -0.4, -0.95, 0.3, -0.3, 1.6, -0.09]);
    },
    details(g, R) {
      line(g, R, 0.3, 0, 1.45, 0, 0.07);
      disc(g, -0.1 * R, 0, 0.36 * R, DARK);
      core(g, -0.1 * R, 0, 0.3 * R, "#ff4d6d");
      line(g, R, -0.7, 0.6, -0.4, 0.72, 0.07, LIGHT);
      line(g, R, -0.7, -0.6, -0.4, -0.72, 0.07, LIGHT);
    },
  },
  // A squat launcher with a wide tube.
  mortar: {
    outline(g, R) {
      ngon(g, 8, 1.06 * R, TAU / 16);
    },
    details(g, R) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + TAU / 8;
        disc(g, Math.cos(a) * 0.8 * R, Math.sin(a) * 0.8 * R, 0.09 * R, LIGHT);
      }
      disc(g, 0, 0, 0.62 * R, DARK);
      ringLine(g, 0.62 * R, 0.08 * R, LIGHT);
      ringLine(g, 0.4 * R, 0.05 * R, "rgba(255,255,255,0.35)");
      core(g, 0, 0, 0.3 * R, "#ff7a1f");
    },
  },
  // A radio star: rings around a bright centre.
  pulsar: {
    outline(g, R) {
      star(g, 10, 1.14 * R, 0.86 * R);
    },
    details(g, R, color) {
      ringLine(g, 0.7 * R, 0.07 * R, DARK);
      ringLine(g, 0.48 * R, 0.05 * R, LIGHT);
      core(g, 0, 0, 0.46 * R, color);
    },
  },
  // Three cells stuck together.
  splitter: {
    outline(g, R) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        circle(g, Math.cos(a) * R * 0.44, Math.sin(a) * R * 0.44, R * 0.62);
      }
    },
    details(g, R) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        const b = a + TAU / 6;
        line(g, R, 0, 0, Math.cos(b) * 0.5, Math.sin(b) * 0.5, 0.07);
        eye(g, Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, R * 0.22);
      }
    },
  },
  // Five cells around a heart.
  hydra: {
    outline(g, R) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        circle(g, Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, R * 0.5);
      }
      circle(g, 0, 0, 0.5 * R);
    },
    details(g, R, color) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        eye(g, Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66, R * 0.17);
      }
      disc(g, 0, 0, 0.36 * R, DARK);
      core(g, 0, 0, 0.32 * R, color);
    },
  },
  // A round bomb with studs and a hazard band.
  bomber: {
    outline(g, R) {
      star(g, 8, 1.14 * R, 0.92 * R);
    },
    details(g, R) {
      g.save();
      g.beginPath();
      g.arc(0, 0, 0.84 * R, 0, TAU);
      g.clip();
      g.fillStyle = DARK;
      for (let x = -1.2; x < 1.2; x += 0.44) {
        g.beginPath();
        poly(g, R, [x, -0.2, x + 0.22, -0.2, x + 0.42, 0.2, x + 0.2, 0.2]);
        g.fill();
      }
      g.restore();
      core(g, 0, -0.5 * R, 0.24 * R, "#ff3b2e");
      core(g, 0, 0.5 * R, 0.24 * R, "#ff3b2e");
    },
  },
  // A freighter with a mine bay at the back.
  minelayer: {
    outline(g, R) {
      poly(g, R, [1.1, 0.35, 0.45, 0.95, -1.05, 0.8, -1.05, -0.8, 0.45, -0.95, 1.1, -0.35]);
    },
    details(g, R) {
      g.beginPath();
      poly(g, R, [-0.95, 0.6, -0.2, 0.6, -0.2, -0.6, -0.95, -0.6]);
      g.fillStyle = DARK;
      g.fill();
      for (const y of [-0.3, 0.3]) core(g, -0.58 * R, y * R, 0.24 * R, "#ff5c2e");
      disc(g, 0.5 * R, 0, 0.28 * R, DARK);
      disc(g, 0.58 * R, 0, 0.11 * R, "#ffffff");
    },
  },
  mine: {
    outline(g, R) {
      star(g, 8, 1.35 * R, 0.75 * R);
    },
    details(g, R) {
      disc(g, 0, 0, 0.55 * R, DARK);
      core(g, 0, 0, 0.5 * R, "#ff3b2e");
    },
  },
  // A cross.
  medic: {
    outline(g, R) {
      poly(g, R, [1.1, 0.42, 0.42, 0.42, 0.42, 1.1, -0.42, 1.1, -0.42, 0.42, -1.1, 0.42, -1.1, -0.42, -0.42, -0.42, -0.42, -1.1, 0.42, -1.1, 0.42, -0.42, 1.1, -0.42]);
    },
    details(g, R) {
      disc(g, 0, 0, 0.56 * R, DARK);
      line(g, R, -0.32, 0, 0.32, 0, 0.2, "#ffffff");
      line(g, R, 0, -0.32, 0, 0.32, 0.2, "#ffffff");
    },
  },
  // A long hull with hangar bays down each side.
  carrier: {
    outline(g, R) {
      poly(g, R, [1.2, 0, 0.7, 0.8, -0.85, 0.9, -1.15, 0.45, -1.15, -0.45, -0.85, -0.9, 0.7, -0.8]);
    },
    details(g, R, color) {
      g.fillStyle = DARK;
      for (const s of [-1, 1]) {
        for (const x of [-0.7, -0.2, 0.3]) {
          g.beginPath();
          poly(g, R, [x, s * 0.42, x + 0.36, s * 0.42, x + 0.3, s * 0.72, x, s * 0.72]);
          g.fill();
        }
      }
      line(g, R, -0.9, 0, 0.7, 0, 0.16);
      for (let x = -0.8; x < 0.7; x += 0.3) disc(g, x * R, 0, 0.04 * R, "#ffffff");
      core(g, 0.85 * R, 0, 0.26 * R, color);
    },
  },
  // A blunt body behind a heavy front plate (the energy shield is drawn live).
  guardian: {
    outline(g, R) {
      circle(g, -0.15 * R, 0, 0.82 * R);
      poly(g, R, [0.45, 1.08, 0.95, 0.6, 1.08, 0, 0.95, -0.6, 0.45, -1.08, 0.3, -0.5, 0.3, 0.5]);
    },
    details(g, R, color) {
      line(g, R, 0.72, 0.55, 0.82, 0, 0.1, LIGHT);
      line(g, R, 0.72, -0.55, 0.82, 0, 0.1, LIGHT);
      disc(g, -0.2 * R, 0, 0.42 * R, DARK);
      core(g, -0.2 * R, 0, 0.34 * R, color);
    },
  },
  // A small black hole.
  graviton: {
    outline(g, R) {
      circle(g, 0, 0, R);
    },
    details(g, R, color) {
      disc(g, 0, 0, 0.78 * R, DARK);
      g.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(0, 0, (0.66 - i * 0.14) * R, i * 2.1, i * 2.1 + 4.2);
        g.lineWidth = 0.07 * R;
        g.strokeStyle = i === 1 ? LIGHT : mix(color, "#ffffff", 0.4);
        g.stroke();
      }
      disc(g, 0, 0, 0.26 * R, "#000000");
      ringLine(g, 0.26 * R, 0.05 * R, "#ffffff");
    },
  },
  // A hooded kite.
  phantom: {
    outline(g, R) {
      poly(g, R, [1.15, 0, 0.15, 0.85, -1.15, 0.6, -0.55, 0.22, -0.9, 0, -0.55, -0.22, -1.15, -0.6, 0.15, -0.85]);
    },
    details(g, R) {
      line(g, R, 0.2, 0.3, 0.6, 0.16, 0.12, "#ffffff");
      line(g, R, 0.2, -0.3, 0.6, -0.16, 0.12, "#ffffff");
      line(g, R, -0.85, 0.45, -0.1, 0.5, 0.06);
      line(g, R, -0.85, -0.45, -0.1, -0.5, 0.06);
    },
  },
  // A ghost: round head, ragged tail.
  wraith: {
    outline(g, R) {
      g.moveTo(0.2 * R, -0.95 * R);
      g.arc(0.2 * R, 0, 0.95 * R, -Math.PI / 2, Math.PI / 2);
      g.lineTo(-1.2 * R, 0.95 * R);
      g.lineTo(-0.7 * R, 0.48 * R);
      g.lineTo(-1.3 * R, 0.2 * R);
      g.lineTo(-0.75 * R, 0);
      g.lineTo(-1.3 * R, -0.2 * R);
      g.lineTo(-0.7 * R, -0.48 * R);
      g.lineTo(-1.2 * R, -0.95 * R);
      g.closePath();
    },
    details(g, R) {
      eye(g, 0.5 * R, 0.36 * R, 0.2 * R);
      eye(g, 0.5 * R, -0.36 * R, 0.2 * R);
      line(g, R, -0.5, 0.7, 0, 0.7, 0.06, LIGHT);
      line(g, R, -0.5, -0.7, 0, -0.7, 0.06, LIGHT);
    },
  },
  // Layered armour.
  tank: {
    outline(g, R) {
      ngon(g, 8, 1.06 * R, TAU / 16);
    },
    details(g, R, color) {
      g.beginPath();
      ngon(g, 8, 0.72 * R, TAU / 16);
      g.lineWidth = 0.09 * R;
      g.strokeStyle = DARK;
      g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        disc(g, Math.cos(a) * R * 0.87, Math.sin(a) * R * 0.87, R * 0.055, LIGHT);
        line(g, R, Math.cos(a + TAU / 16) * 0.72, Math.sin(a + TAU / 16) * 0.72, Math.cos(a + TAU / 16) * 1.0, Math.sin(a + TAU / 16) * 1.0, 0.05);
      }
      disc(g, 0, 0, 0.4 * R, DARK);
      core(g, 0, 0, 0.34 * R, color);
    },
  },
  // Dreadnought: a spiked wheel around a golden reactor.
  boss: {
    outline(g, R) {
      star(g, 12, 1.12 * R, 0.88 * R);
    },
    details(g, R, color) {
      disc(g, 0, 0, 0.66 * R, "rgba(14, 8, 24, 0.85)");
      ringLine(g, 0.66 * R, 0.04 * R, "#ffd166");
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        line(g, R, Math.cos(a) * 0.4, Math.sin(a) * 0.4, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.035, "#ffd166");
        disc(g, Math.cos(a + TAU / 12) * 0.78 * R, Math.sin(a + TAU / 12) * 0.78 * R, 0.05 * R, "#ffffff");
      }
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.38);
      grad.addColorStop(0, "#fff7d6");
      grad.addColorStop(0.5, "#ffd166");
      grad.addColorStop(1, rgba(color, 0.9));
      disc(g, 0, 0, 0.38 * R, grad);
    },
  },
  // Leviathan: six blades around a single eye.
  leviathan: {
    outline(g, R) {
      star(g, 6, 1.18 * R, 0.7 * R);
      circle(g, 0, 0, 0.82 * R);
    },
    details(g, R, color) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        line(g, R, Math.cos(a) * 0.7, Math.sin(a) * 0.7, Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0.04, LIGHT);
      }
      disc(g, 0, 0, 0.6 * R, "rgba(14, 8, 24, 0.85)");
      ringLine(g, 0.6 * R, 0.04 * R, mix(color, "#ffffff", 0.6));
      ringLine(g, 0.46 * R, 0.02 * R, "rgba(255,255,255,0.4)");
      core(g, 0, 0, 0.44 * R, color);
      g.beginPath();
      g.ellipse(0, 0, 0.07 * R, 0.3 * R, 0, 0, TAU);
      g.fillStyle = "#0a0716";
      g.fill();
    },
  },
  // Hive Queen: a honeycomb.
  hive: {
    outline(g, R) {
      ngon(g, 6, 1.12 * R);
    },
    details(g, R, color) {
      const cell = (x, y, lit) => {
        g.save();
        g.translate(x * R, y * R);
        g.beginPath();
        ngon(g, 6, 0.3 * R);
        g.fillStyle = "rgba(14, 8, 24, 0.85)";
        g.fill();
        g.lineWidth = 0.03 * R;
        g.strokeStyle = mix(color, "#ffffff", 0.5);
        g.stroke();
        g.restore();
        if (lit) core(g, x * R, y * R, 0.22 * R, color);
      };
      cell(0, 0, true);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + TAU / 12;
        cell(Math.cos(a) * 0.6, Math.sin(a) * 0.6, i % 2 === 0);
      }
    },
  },
};

/** One enemy type at radius R. `flash` gives the plain white silhouette used for the hit flash. */
export function enemySprite(type, R, dpr, flash = false) {
  const def = ENEMY_TYPES[type];
  const shape = SHAPES[def.shape ?? type] ?? SHAPES.chaser;
  const color = def.color;
  return makeSprite(R * 4, dpr, (g, size) => {
    g.lineJoin = "round";
    if (flash) {
      g.beginPath();
      shape.outline(g, R);
      g.fillStyle = "#ffffff";
      g.fill();
      return;
    }
    const glow = g.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.9);
    glow.addColorStop(0, rgba(color, 0.5));
    glow.addColorStop(1, rgba(color, 0));
    g.fillStyle = glow;
    g.fillRect(-size / 2, -size / 2, size, size);

    // Stroke first, fill on top: overlapping parts then share one clean outline.
    g.beginPath();
    shape.outline(g, R);
    g.lineWidth = Math.max(3, R * 0.16);
    g.strokeStyle = mix(color, "#ffffff", 0.72);
    g.stroke();
    const body = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.35);
    body.addColorStop(0, mix(color, "#ffffff", 0.45));
    body.addColorStop(0.5, color);
    body.addColorStop(1, mix(color, "#0a0716", 0.6));
    g.fillStyle = body;
    g.fill();
    // A darker belly gives the body some depth.
    g.save();
    g.clip();
    const shade = g.createLinearGradient(0, -R, 0, R * 1.2);
    shade.addColorStop(0.45, "rgba(10, 7, 22, 0)");
    shade.addColorStop(1, "rgba(10, 7, 22, 0.45)");
    g.fillStyle = shade;
    g.fillRect(-size / 2, -size / 2, size, size);
    g.restore();
    shape.details(g, R, color);
  });
}

// ---------- ships ----------

const HULLS = {
  // Swept-wing fighter.
  vanguard: {
    outline(g, R) {
      poly(g, R, [1.3, 0, 0.35, 0.42, -0.1, 1.12, -0.85, 1.12, -0.55, 0.45, -0.95, 0.3, -0.95, -0.3, -0.55, -0.45, -0.85, -1.12, -0.1, -1.12, 0.35, -0.42]);
    },
    details(g, R, color) {
      line(g, R, -0.6, 0.95, 0, 0.6, 0.08);
      line(g, R, -0.6, -0.95, 0, -0.6, 0.08);
      cockpit(g, R, 0.2, 0.36, 0.22);
      engines(g, R, [0.0], color);
    },
    guns: [[0.5, 0, 1.0]],
  },
  // Two forward prongs.
  striker: {
    outline(g, R) {
      poly(g, R, [1.35, 0.5, 0.2, 0.75, -0.55, 1.1, -0.95, 0.7, -0.7, 0, -0.95, -0.7, -0.55, -1.1, 0.2, -0.75, 1.35, -0.5, 0.55, -0.28, 0.75, 0, 0.55, 0.28]);
    },
    details(g, R, color) {
      line(g, R, 0.3, 0.55, 1.15, 0.47, 0.07, LIGHT);
      line(g, R, 0.3, -0.55, 1.15, -0.47, 0.07, LIGHT);
      cockpit(g, R, -0.05, 0.3, 0.24);
      engines(g, R, [-0.45, 0.45], color);
    },
    guns: [[0.6, 0, 0.9]],
  },
  // A wide armoured brick.
  bulwark: {
    outline(g, R) {
      poly(g, R, [1.05, 0.4, 0.7, 1.0, -0.45, 1.2, -1.05, 0.8, -1.05, -0.8, -0.45, -1.2, 0.7, -1.0, 1.05, -0.4]);
    },
    details(g, R, color) {
      g.beginPath();
      poly(g, R, [0.6, 0.78, -0.35, 0.96, -0.82, 0.64, -0.82, -0.64, -0.35, -0.96, 0.6, -0.78, 0.82, -0.32, 0.82, 0.32]);
      g.lineWidth = 0.07 * R;
      g.strokeStyle = DARK;
      g.stroke();
      for (const y of [-0.62, 0.62]) disc(g, 0.15 * R, y * R, 0.09 * R, LIGHT);
      cockpit(g, R, 0.1, 0.36, 0.3);
      engines(g, R, [-0.5, 0, 0.5], color);
    },
    guns: [[0.6, 0, 0.95]],
  },
  // A thin crescent.
  specter: {
    outline(g, R) {
      poly(g, R, [1.4, 0, 0.3, 0.3, -0.3, 0.75, -1.25, 1.15, -0.7, 0.4, -0.45, 0, -0.7, -0.4, -1.25, -1.15, -0.3, -0.75, 0.3, -0.3]);
    },
    details(g, R, color) {
      line(g, R, -1.0, 0.95, -0.15, 0.48, 0.07, LIGHT);
      line(g, R, -1.0, -0.95, -0.15, -0.48, 0.07, LIGHT);
      cockpit(g, R, 0.3, 0.34, 0.15);
      engines(g, R, [0], color);
    },
    guns: [[0.7, 0, 0.82]],
  },
  // A round core with four drone pods.
  swarmlord: {
    outline(g, R) {
      circle(g, 0, 0, 0.8 * R);
      for (const [x, y] of [[0.5, 0.82], [0.5, -0.82], [-0.6, 0.78], [-0.6, -0.78]]) circle(g, x * R, y * R, 0.32 * R);
    },
    details(g, R, color) {
      for (const [x, y] of [[0.5, 0.82], [0.5, -0.82], [-0.6, 0.78], [-0.6, -0.78]]) {
        disc(g, x * R, y * R, 0.17 * R, DARK);
        core(g, x * R, y * R, 0.15 * R, "#ffffff");
      }
      ringLine(g, 0.58 * R, 0.06 * R, DARK);
      cockpit(g, R, 0.1, 0.34, 0.3);
      engines(g, R, [0], color);
    },
    guns: [[0.5, 0, 1.0]],
  },
  // A needle with a long cannon.
  lancer: {
    outline(g, R) {
      poly(g, R, [1.1, 0.14, 0.4, 0.32, -0.2, 0.5, -0.75, 1.15, -1.1, 1.0, -0.85, 0.34, -1.1, 0, -0.85, -0.34, -1.1, -1.0, -0.75, -1.15, -0.2, -0.5, 0.4, -0.32, 1.1, -0.14]);
    },
    details(g, R, color) {
      line(g, R, -0.85, 0.95, -0.35, 0.5, 0.07, LIGHT);
      line(g, R, -0.85, -0.95, -0.35, -0.5, 0.07, LIGHT);
      cockpit(g, R, -0.1, 0.4, 0.18);
      engines(g, R, [-0.3, 0.3], color);
    },
    guns: [[0.2, 0, 1.4]],
  },
};

/** Dark canopy with a highlight. */
function cockpit(g, R, x, rx, ry) {
  g.beginPath();
  g.ellipse(x * R, 0, rx * R, ry * R, 0, 0, TAU);
  g.fillStyle = "rgba(8, 10, 26, 0.85)";
  g.fill();
  g.lineWidth = 0.045 * R;
  g.strokeStyle = "rgba(255,255,255,0.55)";
  g.stroke();
  g.beginPath();
  g.ellipse(x * R, 0, rx * R * 0.66, ry * R * 0.6, 0, -2.6, -0.7);
  g.lineWidth = 0.05 * R;
  g.strokeStyle = "rgba(255,255,255,0.75)";
  g.stroke();
}

/** Engine lights at the back of the hull, at the given y positions. */
function engines(g, R, ys, color) {
  for (const y of ys) {
    g.beginPath();
    poly(g, R, [-0.98, y - 0.14, -0.72, y - 0.14, -0.72, y + 0.14, -0.98, y + 0.14]);
    g.fillStyle = DARK;
    g.fill();
    core(g, -0.92 * R, y * R, 0.2 * R, mix(color, "#ffffff", 0.3));
  }
}

function drawShip(g, shape, color, R, size) {
  const hull = HULLS[shape] ?? HULLS.vanguard;
  g.lineJoin = "round";
  if (size) {
    const glow = g.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 2.1);
    glow.addColorStop(0, rgba(color, 0.42));
    glow.addColorStop(1, rgba(color, 0));
    g.fillStyle = glow;
    g.fillRect(-size / 2, -size / 2, size, size);
  }
  // Guns first, so the hull overlaps their roots. Each is [start x, y, length] in R.
  const muzzle = CONFIG.weapon.muzzle / CONFIG.player.radius;
  for (const [x, y, scale] of hull.guns) {
    const len = (muzzle - x) * scale;
    g.beginPath();
    g.roundRect(x * R, y * R - 0.2 * R, len * R, 0.4 * R, 0.1 * R);
    g.fillStyle = "#eef6ff";
    g.fill();
    g.fillStyle = color;
    g.fillRect((x + len - 0.3) * R, y * R - 0.2 * R, 0.16 * R, 0.4 * R);
  }
  g.beginPath();
  hull.outline(g, R);
  g.lineWidth = Math.max(3, R * 0.2);
  g.strokeStyle = "#ffffff";
  g.stroke();
  const body = g.createLinearGradient(0, -R * 1.1, 0, R * 1.1);
  body.addColorStop(0, mix(color, "#ffffff", 0.55));
  body.addColorStop(0.5, color);
  body.addColorStop(1, mix(color, "#0a0716", 0.55));
  g.fillStyle = body;
  g.fill();
  hull.details(g, R, color);
}

export function shipSprite(shipId, color, dpr) {
  const R = CONFIG.player.radius;
  return makeSprite(R * 4.6, dpr, (g, size) => drawShip(g, SHIPS[shipId]?.shape, color, R, size));
}

// ---------- small canvases for the DOM (shop cards, guide) ----------

/** A ship drawn pointing up, for a shop card. */
export function shipCanvas(shipId, color, px = 72) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const R = px / 3.4;
  const s = makeSprite(px, dpr, (g) => {
    g.rotate(-Math.PI / 2);
    g.translate(-R * 0.15, 0);
    drawShip(g, SHIPS[shipId]?.shape, color, R, 0);
  });
  s.c.style.width = s.c.style.height = `${px}px`;
  return s.c;
}

/** An enemy portrait, for the guide. */
export function enemyCanvas(type, px = 44) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const big = enemySprite(type, px / 2.9, dpr);
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil(px * dpr);
  c.style.width = c.style.height = `${px}px`;
  const g = c.getContext("2d");
  const k = big.c.width / big.size; // sprite pixels per logical pixel
  const src = px * 1.05 * k;
  g.drawImage(big.c, (big.c.width - src) / 2, (big.c.height - src) / 2, src, src, 0, 0, c.width, c.height);
  return c;
}

// ---------- other sprites ----------

export function glowSprite(radius, color, dpr, strength = 0.9) {
  return makeSprite(radius * 2, dpr, (g, size) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, radius);
    grad.addColorStop(0, rgba(color, strength));
    grad.addColorStop(0.35, rgba(color, strength * 0.35));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(-size / 2, -size / 2, size, size);
  });
}

/** An enemy shot: a bright ball with a ring. */
export function shotSprite(radius, color, edge, dpr) {
  return makeSprite(radius * 5, dpr, (g, size) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.3, color);
    grad.addColorStop(0.45, rgba(edge, 0.6));
    grad.addColorStop(1, rgba(edge, 0));
    g.fillStyle = grad;
    g.fillRect(-size / 2, -size / 2, size, size);
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, radius, 0, TAU);
    g.stroke();
  });
}

export function orbSprite(color, dpr) {
  return makeSprite(30, dpr, (g, size) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    grad.addColorStop(0, rgba(color, 0.7));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(-size / 2, -size / 2, size, size);
    g.beginPath();
    poly(g, 1, [0, -7, 5, 0, 0, 7, -5, 0]);
    g.fillStyle = "#eafff2";
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 1.5;
    g.stroke();
  });
}

export function droneSprite(color, dpr) {
  return makeSprite(44, dpr, (g, size) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    grad.addColorStop(0, rgba(color, 0.6));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(-size / 2, -size / 2, size, size);
    g.lineJoin = "round";
    g.beginPath();
    poly(g, 1, [11, 0, 2, 5, -7, 9, -4, 0, -7, -9, 2, -5]);
    g.lineWidth = 4;
    g.strokeStyle = "#ffffff";
    g.stroke();
    g.fillStyle = color;
    g.fill();
    disc(g, 1, 0, 2.6, "rgba(8, 10, 26, 0.85)");
  });
}

export function powerUpSprite(def, dpr) {
  const R = CONFIG.powerUps.size / 2;
  return makeSprite(R * 3.4, dpr, (g, size) => {
    const glow = g.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 1.7);
    glow.addColorStop(0, rgba(def.color, 0.55));
    glow.addColorStop(1, rgba(def.color, 0));
    g.fillStyle = glow;
    g.fillRect(-size / 2, -size / 2, size, size);
    const face = g.createRadialGradient(0, -R * 0.4, 0, 0, 0, R);
    face.addColorStop(0, "#2a2444");
    face.addColorStop(1, "#0f0c1c");
    g.beginPath();
    ngon(g, 6, R * 1.08, TAU / 12);
    g.fillStyle = face;
    g.fill();
    g.lineJoin = "round";
    g.lineWidth = 3;
    g.strokeStyle = def.color;
    g.stroke();
    const icon = iconPaths(def.icon);
    const s = (R * 1.1) / 12;
    g.scale(s, s);
    g.translate(-12, -12);
    g.fillStyle = g.strokeStyle = def.color;
    g.lineWidth = 2.2;
    g.lineCap = g.lineJoin = "round";
    if (icon.f) g.fill(icon.f, "evenodd");
    if (icon.s) g.stroke(icon.s);
  });
}
