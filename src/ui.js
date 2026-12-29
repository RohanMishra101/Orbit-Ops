import { SKINS, TRAILS } from "./cosmetics.js";
import { ENEMY_TYPES, POWER_UPS } from "./entities.js";
import { hydrateIcons, iconSvg } from "./icons.js";
import { MAPS } from "./maps.js";
import { ACHIEVEMENTS, rewardFor } from "./meta.js";
import { mapThumb } from "./render.js";
import { PERKS, SHIPS } from "./ships.js";
import { enemyCanvas, shipCanvas } from "./sprites.js";
import { MASTERIES, UPGRADES } from "./upgrades.js";
import { formatTime } from "./util.js";

const $ = (id) => document.getElementById(id);

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// A level-up card can't be picked this soon after it appears, so a click
// meant as a shot doesn't choose an upgrade by accident.
const CARD_LOCK_MS = 350;

/**
 * DOM screens and HUD. Screens form a stack so Settings / Leaderboard / Guide
 * return to wherever they were opened from. The HUD writes to the DOM
 * only when a displayed value changes.
 */
export class UI {
  constructor({ audio, onAction }) {
    this.audio = audio;
    this.onAction = onAction;
    this.stack = ["menu"];
    this.last = {};
    this.cardsShownAt = 0;
    hydrateIcons();
    this.hudEls = {
      root: $("hud"),
      score: $("hudScore"),
      time: $("hudTime"),
      wave: $("hudWave"),
      name: $("hudName"),
      level: $("hudLevel"),
      bar: $("hudBar"),
      health: $("hudHealth"),
      shield: $("hudShield"),
      healthText: $("hudHealthText"),
      xp: $("hudXp"),
      combo: $("hudCombo"),
      mult: $("hudMult"),
      comboFill: $("hudComboFill"),
      boss: $("hudBoss"),
      bossFill: $("hudBossFill"),
      dash: $("dashBtn"),
      boost: $("puBoost"),
      rapid: $("puRapid"),
      shieldPu: $("puShield"),
      stasis: $("puStasis"),
      double: $("puDouble"),
      bossName: $("hudBossName"),
    };
    this.renderGuide();

    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-action], [data-upgrade], [data-skin], [data-trail], [data-shop], [data-shop-tab]");
      if (!el) return;
      const d = el.dataset;
      if (d.upgrade != null) return this.pickUpgrade(Number(d.upgrade));
      if (d.shop) {
        const [kind, id] = d.shop.split(":");
        return this.onAction("buy", { kind, id });
      }
      if (d.shopTab) {
        this.audio.play("uiClick");
        return this.onAction("shop-tab", d.shopTab);
      }
      if (d.skin || d.trail) {
        this.audio.play("uiClick");
        return this.onAction("cosmetic", d.skin ? { kind: "skin", id: d.skin } : { kind: "trail", id: d.trail });
      }
      this.audio.play(d.action === "back" ? "uiBack" : "uiClick");
      if (d.action === "back") this.back();
      else this.onAction(d.action);
    });
    document.addEventListener("pointerover", (e) => {
      const el = e.target.closest(".btn, .tab, .shop-tab, .loadout-card, .close-btn, .upgrade-card, .swatch:not(.locked)");
      if (el && !el.contains(e.relatedTarget)) this.audio.play("uiHover");
    });
    // Clicking the dimmed backdrop of an overlay closes it like the X button.
    for (const id of ["screen-leaderboard", "screen-howto", "screen-settings", "screen-hangar", "screen-shop"]) {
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

  setDailyInfo(text) {
    $("dailyInfo").textContent = text;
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
      if (t.type === "checkbox") settings[t.name] = t.checked;
      else if (t.type === "range") settings[t.name] = Number(t.value);
      else settings[t.name] = t.value;
      onChange(settings, t.name);
    });
  }

  // ---------- HUD ----------

  showHud(on, name) {
    this.hudEls.root.hidden = !on;
    if (on && name != null) this.hudEls.name.textContent = name;
  }

  /** Forget what the HUD shows, so the next update writes everything (new run). */
  resetHud() {
    this.last = {};
  }

  set(key, value, apply) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply(value);
  }

  bump(node) {
    node.classList.remove("bump");
    void node.offsetWidth;
    node.classList.add("bump");
  }

  updateHud(h) {
    const el = this.hudEls;
    this.set("score", h.score, (v) => {
      el.score.textContent = v.toLocaleString("en-US");
      this.bump(el.score);
    });
    this.set("time", Math.floor(h.time), (v) => (el.time.textContent = formatTime(v)));
    this.set("wave", h.wave, (v) => (el.wave.textContent = `${h.mode === "daily" ? "Daily · " : ""}Wave ${Math.max(1, v)}`));
    this.set("health", Math.round(h.health), () => this.healthText(h));
    this.set("maxHealth", h.maxHealth, () => this.healthText(h));
    this.set("shield", Math.ceil(h.shield), (v) => {
      el.shield.style.transform = `scaleX(${v / h.shieldMax})`;
      this.healthText(h);
    });
    this.set("low", h.lowHealth, (v) => el.bar.classList.toggle("low", v));

    this.set("level", h.level, (v) => {
      el.level.textContent = v + 1;
      if (v > 0) this.bump(el.level);
    });
    this.set("xp", Math.round(h.xpFrac * 100), (v) => (el.xp.style.transform = `scaleX(${v / 100})`));

    this.set("mult", h.mult, (v) => {
      el.mult.textContent = `x${v}`;
      el.combo.classList.toggle("hot", v >= 5);
      if (v > 1) this.bump(el.mult);
    });
    this.set("comboOn", h.combo > 0, (v) => (el.combo.hidden = !v));
    this.set("comboFill", Math.round(h.comboFrac * 50), (v) => (el.comboFill.style.transform = `scaleX(${v / 50})`));

    this.set("bossOn", h.boss >= 0, (v) => (el.boss.hidden = !v));
    if (h.boss >= 0) this.set("bossName", h.bossName, (v) => (el.bossName.textContent = v));
    if (h.boss >= 0) this.set("boss", Math.round(h.boss * 200), (v) => (el.bossFill.style.transform = `scaleX(${v / 200})`));

    this.set("dash", Math.round(h.dash * 40), (v) => {
      el.dash.style.setProperty("--p", v / 40);
      el.dash.classList.toggle("ready", v >= 40);
    });

    this.powerUp("boost", el.boost, h.boost, h.boostLeft);
    this.powerUp("rapid", el.rapid, h.rapid, h.rapidLeft);
    this.powerUp("shieldPu", el.shieldPu, Math.min(1, h.shield / h.shieldMax), null);
    this.powerUp("stasis", el.stasis, h.stasis, h.stasisLeft);
    this.powerUp("double", el.double, h.double, h.doubleLeft);
  }

  healthText(h) {
    const el = this.hudEls;
    const health = Math.round(h.health);
    const shield = Math.ceil(h.shield);
    el.health.style.transform = `scaleX(${Math.min(1, health / h.maxHealth)})`;
    el.healthText.textContent = shield > 0 ? `${health} / ${h.maxHealth}  +${shield}` : `${health} / ${h.maxHealth}`;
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

  toast({ icon, title, text, reward }) {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${iconSvg(icon)}<span><b>${escapeHtml(title)}</b>${escapeHtml(text)}${reward ? `<small>Unlocked: ${escapeHtml(reward)}</small>` : ""}</span>`;
    el.addEventListener("animationend", () => el.remove());
    $("toasts").appendChild(el);
    // With reduced motion there is no animation to end, so cap the list instead.
    while ($("toasts").children.length > 3) $("toasts").firstChild.remove();
  }

  // ---------- level up ----------

  showUpgrades(choices, level, rerolls = 0) {
    $("upgradeLevel").textContent = `Level ${level + 1}`;
    $("rerollBtn").hidden = rerolls <= 0;
    $("rerollText").textContent = `Reroll (${rerolls} left)`;
    $("upgradeCards").innerHTML = choices
      .map((c, i) => {
        const pips = c.max
          ? `<span class="pips">${Array.from({ length: c.max }, (_, n) => `<span class="pip${n < c.level ? " on" : ""}"></span>`).join("")}</span>`
          : `<span class="upgrade-tag">Mastery${c.id === "repair" ? "" : ` ${c.level}`}</span>`;
        return `<button class="upgrade-card" data-upgrade="${i}" style="--c: ${c.color}">
          <kbd class="upgrade-key">${i + 1}</kbd>
          <span class="upgrade-icon">${iconSvg(c.icon)}</span>
          <span class="upgrade-name">${escapeHtml(c.name)}</span>
          ${pips}
          <span class="upgrade-desc">${escapeHtml(c.desc)}</span>
        </button>`;
      })
      .join("");
    this.cardsShownAt = performance.now();
    this.setScreen("upgrade");
  }

  pickUpgrade(index) {
    if (this.top !== "upgrade" || performance.now() - this.cardsShownAt < CARD_LOCK_MS) return;
    this.onAction("upgrade", index);
  }

  /** The upgrades owned, shown on the pause screen. */
  showBuild(owned) {
    $("pauseBuild").innerHTML = Object.entries(owned)
      .map(([id, level]) => {
        const def = UPGRADES[id] ?? MASTERIES[id];
        if (!def) return "";
        const count = def.max ? `${level}/${def.max}` : `x${level}`;
        return `<span class="build-chip" style="--c: ${def.color}">${iconSvg(def.icon)}${escapeHtml(def.name)} ${count}</span>`;
      })
      .join("");
  }

  // ---------- game over ----------

  showGameOver(stats, unlocked, wallet) {
    const sector = MAPS[stats.map]?.name ?? "";
    $("overMode").textContent = stats.mode === "daily" ? `Daily run · ${stats.dailyKey} · ${sector}` : sector;
    $("overCredits").textContent = `+${stats.credits.toLocaleString("en-US")} credits · ${wallet.toLocaleString("en-US")} in the bank`;
    $("overScore").textContent = stats.score.toLocaleString("en-US");
    $("overTime").textContent = formatTime(stats.durationMs / 1000);
    $("overKills").textContent = stats.kills;
    $("overCombo").textContent = `x${stats.maxMult}`;
    $("overLevel").textContent = stats.level + 1;
    $("overWave").textContent = Math.max(1, stats.wave);
    $("overBosses").textContent = stats.bosses;
    $("submitStatus").textContent = "Saving score…";
    $("overUnlocks").innerHTML = unlocked
      .map((a) => {
        const reward = rewardFor(a.id);
        return `<li>${iconSvg(a.icon)}<span><b>${escapeHtml(a.name)}</b>${escapeHtml(a.desc)}${reward ? ` · unlocked ${escapeHtml(reward)}` : ""}</span></li>`;
      })
      .join("");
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

  // ---------- shop, loadout and guide ----------

  /** The ship and sector shown on the menu, and the credits on the shop button. */
  renderLoadout(meta, color) {
    const p = meta.profile;
    $("loadoutShip").replaceChildren(shipCanvas(p.ship, color, 52));
    $("loadoutShipName").textContent = SHIPS[p.ship].name;
    $("loadoutMap").replaceChildren(mapThumb(p.map, 84, 52));
    $("loadoutMapName").textContent = MAPS[p.map].name;
    $("menuCredits").textContent = p.credits.toLocaleString("en-US");
  }

  /** `tab`: "ships", "maps" or "perks". */
  renderShop(meta, tab, color) {
    const p = meta.profile;
    $("shopCredits").textContent = p.credits.toLocaleString("en-US");
    for (const t of document.querySelectorAll(".shop-tab")) t.setAttribute("aria-selected", String(t.dataset.shopTab === tab));

    // One button per card: selected, select, or the price.
    const button = (kind, id) => {
      const price = meta.price(kind, id);
      if (kind !== "perk" && p[kind] === id) return `<button class="btn btn-small btn-chosen" disabled>${iconSvg("check")}Selected</button>`;
      if (kind !== "perk" && meta.owns(kind, id)) return `<button class="btn btn-small btn-primary" data-shop="${kind}:${id}">Select</button>`;
      if (price == null) return `<button class="btn btn-small btn-chosen" disabled>${iconSvg("check")}Maxed</button>`;
      const poor = p.credits < price;
      return `<button class="btn btn-small btn-buy${poor ? " poor" : ""}" data-shop="${kind}:${id}">${iconSvg("bounty")}${price.toLocaleString("en-US")}</button>`;
    };
    const mods = (m) => {
      const parts = [`${m.roster.length} enemy types`];
      if (m.mods.health > 1) parts.push(`+${Math.round((m.mods.health - 1) * 100)}% enemy health`);
      if (m.mods.spawn > 1) parts.push(`+${Math.round((m.mods.spawn - 1) * 100)}% enemies`);
      if (m.mods.credits > 1) parts.push(`+${Math.round((m.mods.credits - 1) * 100)}% credits`);
      return parts;
    };
    const list = (items) => `<ul class="traits">${items.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>`;

    let html = "";
    if (tab === "ships") {
      html = Object.entries(SHIPS)
        .map(
          ([id, ship]) => `<div class="shop-card${p.ship === id ? " selected" : ""}${meta.owns("ship", id) ? "" : " locked"}">
            <span class="shop-art" data-art="ship:${id}"></span>
            <b>${escapeHtml(ship.name)}</b><p>${escapeHtml(ship.desc)}</p>${list(ship.traits)}${button("ship", id)}
          </div>`,
        )
        .join("");
    } else if (tab === "maps") {
      html = Object.entries(MAPS)
        .map(
          ([id, map]) => `<div class="shop-card shop-card-map${p.map === id ? " selected" : ""}${meta.owns("map", id) ? "" : " locked"}">
            <span class="shop-art" data-art="map:${id}"></span>
            <b>${escapeHtml(map.name)}</b><p>${escapeHtml(map.desc)}</p>${list(mods(map))}${button("map", id)}
          </div>`,
        )
        .join("");
    } else {
      html = Object.entries(PERKS)
        .map(([id, perk]) => {
          const level = meta.perk(id);
          const pips = Array.from({ length: perk.max }, (_, n) => `<span class="pip${n < level ? " on" : ""}"></span>`).join("");
          return `<div class="shop-card shop-card-perk" style="--c: ${perk.color}">
            <span class="shop-icon">${iconSvg(perk.icon)}</span>
            <b>${escapeHtml(perk.name)}</b><p>${escapeHtml(perk.desc)}</p><span class="pips">${pips}</span>${button("perk", id)}
          </div>`;
        })
        .join("");
    }
    const body = $("shopBody");
    body.innerHTML = html;
    for (const el of body.querySelectorAll("[data-art]")) {
      const [kind, id] = el.dataset.art.split(":");
      el.appendChild(kind === "ship" ? shipCanvas(id, color, 84) : mapThumb(id, 240, 96));
    }
  }

  /** The enemy and power-up lists in the guide come straight from the game's tables. */
  renderGuide() {
    const enemies = Object.entries(ENEMY_TYPES);
    $("enemyCount").textContent = `${enemies.length} types`;
    const list = $("guideEnemies");
    list.innerHTML = enemies
      .map(([type, def]) => `<li data-enemy="${type}"><span><b>${escapeHtml(def.name)}</b>${escapeHtml(def.tip)}</span></li>`)
      .join("") + `<li><span class="dot" style="--c: #ffd166"></span><span><b>Elite</b>Any enemy with a gold ring: tougher, worth 3x</span></li>`;
    for (const li of list.querySelectorAll("[data-enemy]")) li.prepend(enemyCanvas(li.dataset.enemy, 40));
    $("guidePowerUps").innerHTML = Object.values(POWER_UPS)
      .map((def) => `<li><span style="color: ${def.color}">${iconSvg(def.icon)}</span><span><b>${escapeHtml(def.label)}</b>${escapeHtml(def.tip)}</span></li>`)
      .join("");
  }

  // ---------- hangar ----------

  renderHangar(meta) {
    const swatch = (kind, id, item, art) => {
      const usable = meta.canUse(kind === "skin" ? SKINS : TRAILS, id);
      const selected = meta.profile[kind] === id;
      const need = ACHIEVEMENTS.find((a) => a.id === item.unlock);
      const note = usable ? (selected ? "Selected" : "") : need ? need.desc : "";
      return `<button class="swatch${usable ? "" : " locked"}" data-${kind}="${id}" aria-pressed="${selected}" ${usable ? "" : 'aria-disabled="true"'} style="--c: ${item.hull ?? item.glow}">
        ${usable ? "" : `<span class="swatch-lock">${iconSvg("lock")}</span>`}
        ${art}
        <span>${escapeHtml(item.name)}</span>
        <small>${escapeHtml(note)}</small>
      </button>`;
    };
    $("skinList").innerHTML = Object.entries(SKINS)
      .map(([id, s]) => swatch("skin", id, s, '<span class="swatch-art"></span>'))
      .join("");
    $("trailList").innerHTML = Object.entries(TRAILS)
      .map(([id, t]) => swatch("trail", id, t, `<span class="swatch-art trail${t.rainbow ? " rainbow" : ""}"></span>`))
      .join("");

    const done = ACHIEVEMENTS.filter((a) => meta.has(a.id)).length;
    $("achCount").textContent = `${done} / ${ACHIEVEMENTS.length}`;
    $("achList").innerHTML = ACHIEVEMENTS.map((a) => {
      const reward = rewardFor(a.id);
      return `<li class="ach${meta.has(a.id) ? " done" : ""}">
        <span class="ach-icon">${iconSvg(meta.has(a.id) ? a.icon : "lock")}</span>
        <span><b>${escapeHtml(a.name)}</b>${escapeHtml(a.desc)}${reward ? `<em>Unlocks: ${escapeHtml(reward)}</em>` : ""}</span>
      </li>`;
    }).join("");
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
        return `<tr class="${r.isMe ? "me" : ""}"><td>${rank}</td><td>${escapeHtml(r.name)}</td><td>${Number(r.score).toLocaleString("en-US")}</td><td>${time}</td></tr>`;
      })
      .join("");
    const meEl = $("boardMe");
    const inList = rows.some((r) => r.isMe);
    meEl.hidden = !me || inList;
    if (me && !inList) meEl.textContent = `Your best: #${me.rank} · ${me.score} points`;
  }
}
