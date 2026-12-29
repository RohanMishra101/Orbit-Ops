import { clamp } from "./util.js";

/**
 * Keyboard, mouse and touch state. Firing input only comes from the canvas,
 * so clicks on menus and buttons never shoot.
 */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.aim = { x: innerWidth / 2, y: innerHeight / 2 };
    this.fireHeld = false;
    this.firePending = false;
    this.dashPending = false;
    this.touch = { active: false, move: null, aim: null };
    this.enabled = false;

    addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      this.keys.add(e.code);
      if (!this.enabled) return;
      if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        if (!e.repeat) this.dashPending = true;
        e.preventDefault(); // Space must not scroll or press a focused button
      }
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.clear());

    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") {
        this.touch.active = false;
        this.aim.x = e.clientX;
        this.aim.y = e.clientY;
      }
    });
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || !this.enabled) return;
      if (e.button === 2) this.dashPending = true; // right click dashes
      if (e.button !== 0) return;
      this.fireHeld = true;
      this.firePending = true;
    });
    // On-screen dash button for touch players.
    document.getElementById("dashBtn")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (this.enabled) this.dashPending = true;
    });
    addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse" && e.button === 0) this.fireHeld = false;
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.setupTouch();
  }

  clear(keepKeys = false) {
    if (!keepKeys) this.keys.clear();
    this.fireHeld = false;
    this.firePending = false;
    this.dashPending = false;
    this.touch.move = null;
    this.touch.aim = null;
    this.endSticks?.();
  }

  /** `keepKeys` leaves held movement keys alone (used while a level-up choice is shown). */
  setEnabled(on, keepKeys = false) {
    this.enabled = on;
    if (!on) this.clear(keepKeys);
  }

  /** Movement vector, length <= 1. */
  moveAxis() {
    const t = this.touch.move;
    if (t) return { x: t.dx, y: t.dy };
    const k = this.keys;
    let x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    let y = (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) - (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0);
    if (x && y) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  /** Aim angle relative to (px, py). Touch aim stick overrides the mouse. */
  aimAngle(px, py, fallback) {
    const t = this.touch.aim;
    if (t && (t.dx || t.dy)) return Math.atan2(t.dy, t.dx);
    if (this.touch.active) return fallback; // touch player let go: keep the last aim
    const dx = this.aim.x - px;
    const dy = this.aim.y - py;
    return dx || dy ? Math.atan2(dy, dx) : fallback;
  }

  /**
   * How far the aim is from the centre of a w x h screen, in pixels: the
   * camera leans this way so the player sees more of where they are aiming.
   */
  lookOffset(w, h) {
    const out = this.look ?? (this.look = { x: 0, y: 0 });
    const t = this.touch.aim;
    if (t) {
      out.x = t.dx * w * 0.5;
      out.y = t.dy * h * 0.5;
    } else if (this.touch.active) {
      out.x = out.y = 0;
    } else {
      out.x = clamp(this.aim.x - w / 2, -w / 2, w / 2);
      out.y = clamp(this.aim.y - h / 2, -h / 2, h / 2);
    }
    return out;
  }

  consumeFire() {
    const v = this.firePending;
    this.firePending = false;
    return v;
  }

  consumeDash() {
    const v = this.dashPending;
    this.dashPending = false;
    return v;
  }

  isFiring() {
    return this.fireHeld || !!(this.touch.aim && this.touch.aim.mag > 0.35);
  }

  // Twin virtual sticks: left half moves, right half aims and fires.
  setupTouch() {
    const radius = 60;
    const sticks = new Map();
    const layer = document.getElementById("touchSticks");

    const makeKnob = (x, y) => {
      const el = document.createElement("div");
      el.className = "stick";
      el.innerHTML = '<div class="stick-knob"></div>';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      layer?.appendChild(el);
      return el;
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" || !this.enabled) return;
      this.touch.active = true;
      document.body.classList.add("is-touch");
      const side = e.clientX < innerWidth / 2 ? "move" : "aim";
      if ([...sticks.values()].some((s) => s.side === side)) return;
      const stick = { side, ox: e.clientX, oy: e.clientY, el: makeKnob(e.clientX, e.clientY) };
      sticks.set(e.pointerId, stick);
      this.touch[side] = { dx: 0, dy: 0, mag: 0 };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Pointer already gone; the stick ends on the next pointerup.
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      const s = sticks.get(e.pointerId);
      if (!s) return;
      let dx = e.clientX - s.ox;
      let dy = e.clientY - s.oy;
      const len = Math.hypot(dx, dy);
      const mag = clamp(len / radius, 0, 1);
      if (len > 0) {
        dx = (dx / len) * mag;
        dy = (dy / len) * mag;
      }
      this.touch[s.side] = { dx, dy, mag };
      s.el.firstChild.style.transform = `translate(${dx * radius}px, ${dy * radius}px)`;
    });

    const end = (e) => {
      const s = sticks.get(e.pointerId);
      if (!s) return;
      s.el.remove();
      sticks.delete(e.pointerId);
      this.touch[s.side] = null;
    };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);
    // Drop any stick still on screen when input is switched off (pause, level-up).
    this.endSticks = () => {
      for (const s of sticks.values()) s.el.remove();
      sticks.clear();
    };
  }
}
