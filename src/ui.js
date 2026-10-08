import { formatTime } from "./util.js";

const $ = (id) => document.getElementById(id);

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * DOM screens and HUD. Screens form a stack so Settings / Leaderboard / How to
 * play return to wherever they were opened from. The HUD writes to the DOM
 * only when a displayed value changes.
 */
export class UI {
  constructor({ audio, onAction }) {
    this.audio = audio;
    this.onAction = onAction;
    this.stack = ["menu"];
    this.last = {};
    this.hudEls = {
      root: $("hud"),
      score: $("hudScore"),
      time: $("hudTime"),
      name: $("hudName"),
      bar: $("hudBar"),
      health: $("hudHealth"),
      shield: $("hudShield"),
      healthText: $("hudHealthText"),
      boost: $("puBoost"),
      rapid: $("puRapid"),
      shieldPu: $("puShield"),
    };

    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-action]");
      if (!el) return;
      const action = el.dataset.action;
      this.audio.play(action === "back" ? "uiBack" : "uiClick");
      if (action === "back") this.back();
      else this.onAction(action);
    });
    document.addEventListener("pointerover", (e) => {
      const el = e.target.closest(".btn, .tab, .close-btn");
      if (el && !el.contains(e.relatedTarget)) this.audio.play("uiHover");
    });
    // Clicking the dimmed backdrop of an overlay closes it like the X button.
    for (const id of ["screen-leaderboard", "screen-howto", "screen-settings"]) {
      $(id).addEventListener("click", (e) => {
        if (e.target === e.currentTarget) this.back();
      });
    }
  }

  // ---------- screens ----------

  get top() {
    return this.stack[this.stack.length - 1];
  }

  render() {
    for (const s of document.querySelectorAll(".screen")) s.hidden = true;
    if (this.top) {
      const el = $(`screen-${this.top}`);
      el.hidden = false;
      el.querySelector("[autofocus], .btn-primary, input")?.focus({ preventScroll: true });
    }
  }

  /** Replace the whole stack (e.g. go to the menu). */
  setScreen(id) {
    this.stack = id ? [id] : [];
    this.render();
  }

  open(id) {
    this.stack.push(id);
    this.render();
  }

  back() {
    if (this.stack.length <= 1) return false;
    this.stack.pop();
    this.render();
    this.onAction("closed");
    return true;
  }

  // ---------- menu ----------

  setName(name) {
    $("nameInput").value = name ?? "";
  }

  getName() {
    return $("nameInput").value;
  }

  showNameError(msg) {
    const input = $("nameInput");
    $("nameError").textContent = msg ?? "";
    input.classList.toggle("invalid", !!msg);
    if (msg) {
      input.focus();
      // restart the shake animation
      input.style.animation = "none";
      void input.offsetWidth;
      input.style.animation = "";
    }
  }

  setNetStatus(mode) {
    const el = $("netStatus");
    el.className = `net-status ${mode}`;
    el.textContent = {
      online: "Online leaderboard connected",
      offline: "Online leaderboard unreachable – scores saved on this device",
      local: "Scores are saved on this device",
    }[mode];
  }

  // ---------- settings ----------

  bindSettings(settings, onChange) {
    const form = $("settingsForm");
    for (const input of form.elements) {
      if (!input.name) continue;
      if (input.type === "checkbox") input.checked = !!settings[input.name];
      else input.value = settings[input.name];
    }
    form.addEventListener("input", (e) => {
      const t = e.target;
      settings[t.name] = t.type === "checkbox" ? t.checked : Number(t.value);
      onChange(settings);
    });
  }

  // ---------- HUD ----------

  showHud(on, name) {
    this.hudEls.root.hidden = !on;
    if (on) {
      this.hudEls.name.textContent = name;
      this.last = {};
    }
  }

  set(key, value, apply) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply(value);
  }

  updateHud(h) {
    const el = this.hudEls;
    this.set("score", h.score, (v) => {
      el.score.textContent = v;
      el.score.classList.remove("bump");
      void el.score.offsetWidth;
      el.score.classList.add("bump");
    });
    this.set("time", Math.floor(h.time), (v) => (el.time.textContent = formatTime(v)));
    this.set("health", Math.round(h.health), (v) => {
      el.health.style.transform = `scaleX(${v / h.maxHealth})`;
      el.healthText.textContent = h.shield > 0 ? `${v} + ${Math.ceil(h.shield)} shield` : `${v}`;
    });
    this.set("shield", Math.ceil(h.shield), (v) => {
      el.shield.style.transform = `scaleX(${v / h.shieldMax})`;
      el.healthText.textContent = v > 0 ? `${Math.round(h.health)} + ${v} shield` : `${Math.round(h.health)}`;
    });
    this.set("low", h.lowHealth, (v) => el.bar.classList.toggle("low", v));
    this.powerUp("boost", el.boost, h.boost, h.boostLeft);
    this.powerUp("rapid", el.rapid, h.rapid, h.rapidLeft);
    this.powerUp("shieldPu", el.shieldPu, h.shield / h.shieldMax, null);
  }

  powerUp(key, node, frac, secondsLeft) {
    // Quantize so the DOM is touched ~20 times per second at most.
    const q = Math.ceil(frac * 200) / 200;
    this.set(key, q, (v) => {
      node.hidden = v <= 0;
      node.style.setProperty("--p", v);
      const label = node.querySelector(".pu-time");
      label.textContent = secondsLeft == null ? `${Math.ceil(v * 100)}` : `${Math.ceil(secondsLeft)}`;
      node.classList.toggle("expiring", secondsLeft != null && secondsLeft > 0 && secondsLeft <= 2);
    });
  }

  // ---------- game over ----------

  showGameOver(stats) {
    const minutes = stats.durationMs / 60000;
    $("overScore").textContent = stats.score;
    $("overTime").textContent = formatTime(stats.durationMs / 1000);
    $("overKpm").textContent = minutes > 0 ? (stats.kills / minutes).toFixed(1) : "0";
    $("submitStatus").textContent = "Saving score…";
    this.setScreen("over");
  }

  showSubmitResult(res) {
    const el = $("submitStatus");
    const rank = res.rank ? `<span class="rank">Rank #${res.rank}</span>` : "";
    const best = res.isNewBest ? '<span class="best">New best!</span>' : "";
    const where = {
      online: "on the global leaderboard",
      local: "on this device",
      offline: "on this device (online leaderboard unreachable)",
      queued: "on this device – will upload when back online",
      unverified: "on this device – run could not be verified online",
      rejected: `on this device – online rejected: ${escapeHtml(res.error ?? "")}`,
    }[res.mode];
    el.innerHTML = `${rank} ${where} ${best}`.trim();
  }

  // ---------- leaderboard ----------

  setBoardTab(range) {
    for (const t of document.querySelectorAll(".tab")) t.setAttribute("aria-selected", String(t.dataset.range === range));
  }

  boardLoading() {
    $("boardBody").innerHTML = Array.from(
      { length: 6 },
      () => '<tr><td colspan="4"><div class="skeleton"></div></td></tr>',
    ).join("");
    $("boardState").innerHTML = "";
    $("boardMe").hidden = true;
  }

  boardError(onRetry) {
    $("boardBody").innerHTML = "";
    $("boardState").innerHTML = 'Could not load the leaderboard.<br /><button class="btn btn-small btn-primary">Retry</button>';
    $("boardState").querySelector("button").onclick = onRetry;
  }

  boardNote(text) {
    $("boardNote").textContent = text;
  }

  renderBoard({ rows, me }) {
    const body = $("boardBody");
    $("boardState").textContent = rows.length ? "" : "No scores yet – be the first!";
    body.innerHTML = rows
      .map((r) => {
        const rank = r.rank <= 3 ? `<span class="medal medal-${r.rank}">${r.rank}</span>` : r.rank;
        const time = r.durationMs == null ? "–" : formatTime(r.durationMs / 1000);
        return `<tr class="${r.isMe ? "me" : ""}"><td>${rank}</td><td>${escapeHtml(r.name)}</td><td>${r.score}</td><td>${time}</td></tr>`;
      })
      .join("");
    const meEl = $("boardMe");
    const inList = rows.some((r) => r.isMe);
    meEl.hidden = !me || inList;
    if (me && !inList) meEl.textContent = `Your best: #${me.rank} · ${me.score} points`;
  }
}
