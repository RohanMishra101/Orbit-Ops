export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const TAU = Math.PI * 2;

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Remove items flagged `dead` in place, without allocating. */
export function sweep(arr, onRemove) {
  let w = 0;
  for (let r = 0; r < arr.length; r++) {
    const item = arr[r];
    if (item.dead) onRemove?.(item);
    else arr[w++] = item;
  }
  arr.length = w;
}

/** Fixed-size free list so hot entities (bullets, particles) are reused. */
export class Pool {
  constructor(create) {
    this.create = create;
    this.free = [];
  }
  acquire() {
    const item = this.free.pop() ?? this.create();
    item.dead = false;
    return item;
  }
  release(item) {
    this.free.push(item);
  }
}

export function formatTime(seconds) {
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function validateName(raw, rules) {
  const name = (raw ?? "").trim().replace(/\s+/g, " ");
  if (name.length < rules.min) return { ok: false, name, error: `Name needs at least ${rules.min} characters` };
  if (name.length > rules.max) return { ok: false, name, error: `Name can be at most ${rules.max} characters` };
  if (!rules.pattern.test(name)) return { ok: false, name, error: "Use letters, numbers, spaces, _ or -" };
  return { ok: true, name };
}

export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or disabled: nothing useful to do.
  }
}
