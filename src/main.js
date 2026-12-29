import { AudioEngine } from "./audio.js";
import { CONFIG } from "./config.js";
import { Game, State } from "./game.js";
import { Input } from "./input.js";
import { Meta, rewardFor } from "./meta.js";
import { MAPS, dailyMap } from "./maps.js";
import { Leaderboard } from "./net/leaderboard.js";
import { loadSettings, saveSettings } from "./settings.js";
import { UI } from "./ui.js";
import { seedFromKey, todayKey, validateName } from "./util.js";

const NAME_KEY = "orbitops.name";

const settings = loadSettings();
const audio = new AudioEngine(settings);
const canvas = document.getElementById("game");
const input = new Input(canvas);
const leaderboard = new Leaderboard(CONFIG.leaderboard);
const meta = new Meta();

let playerName = localStorage.getItem(NAME_KEY) ?? "";
let runPromise = Promise.resolve(null);
let runMode = "normal";
let runUnlocks = []; // achievements earned during the current run
let frameCount = 0;
let boardRange = "all";
let unsubscribeBoard = null;
let shopTab = "ships";

const ui = new UI({ audio, onAction: handleAction });

const game = new Game({
  canvas,
  input,
  audio,
  settings,
  hooks: {
    onState(state) {
      const inRun = state === State.PLAYING || state === State.PAUSED || state === State.UPGRADE;
      ui.showHud(inRun, playerName);
      if (state === State.PLAYING) {
        ui.setScreen(null);
        audio.setMusicMood("play");
      } else if (state === State.PAUSED) {
        ui.showBuild(game.run.upgrades);
        ui.setScreen("pause");
        audio.setMusicMood("menu");
      } else if (state === State.UPGRADE) {
        audio.setMusicMood("menu");
      } else if (state === State.MENU) {
        ui.setScreen("menu");
        audio.setMusicMood("menu");
      }
    },
    onUpgradeOffer(choices, level, rerolls) {
      ui.updateHud(game.hud());
      ui.showUpgrades(choices, level, rerolls);
    },
    onFrame(hud) {
      if (game.state !== State.PLAYING) return;
      ui.updateHud(hud);
      audio.setIntensity(hud.intensity);
      // Achievements are checked about once a second, not every frame.
      if (++frameCount % 60 === 0) announceUnlocks(meta.checkLive(hud));
    },
    async onGameOver(stats) {
      audio.play("gameOver");
      audio.setMusicMood("over");
      stats.credits = meta.payOut(stats);
      announceUnlocks(meta.commitRun(stats));
      ui.showGameOver(stats, runUnlocks, meta.profile.credits);
      const runId = await runPromise;
      const result = await leaderboard.submit({ ...stats, name: playerName, runId });
      ui.showSubmitResult(result);
    },
  },
});
game.setCosmetics(meta.cosmetics);
syncLoadout();

/** Push the profile's ship, sector and perks into the game and onto the menu. */
function syncLoadout() {
  const p = meta.profile;
  game.setLoadout({ ship: p.ship, map: p.map, perks: p.perks });
  ui.renderLoadout(meta, skinColor());
}

function skinColor() {
  return game.renderer.skinColor(meta.cosmetics.skin);
}

function openShop(tab = shopTab) {
  shopTab = tab;
  ui.renderShop(meta, shopTab, skinColor());
  if (ui.top !== "shop") ui.open("shop");
}

/** A click on a shop card's button: select it if owned, otherwise try to buy it. */
function shopClick({ kind, id }) {
  let ok;
  if (kind !== "perk" && meta.owns(kind, id)) {
    ok = meta.choose(kind, id);
    audio.play("uiClick");
  } else {
    ok = meta.buy(kind, id);
    audio.play(ok ? "buy" : "denied");
    if (ok) announceUnlocks(meta.checkShop());
  }
  if (!ok) return;
  syncLoadout();
  ui.renderShop(meta, shopTab, skinColor());
}

function announceUnlocks(list) {
  for (const a of list) {
    runUnlocks.push(a);
    ui.toast({ icon: a.icon, title: a.name, text: a.desc, reward: rewardFor(a.id) });
    audio.play("achievement");
  }
}

function startRun(mode = runMode) {
  runMode = mode;
  runUnlocks = [];
  audio.unlock();
  audio.playMusic();
  ui.resetHud();
  game.start({ mode });
  runPromise = leaderboard.startRun(playerName, mode);
}

/** Play and Daily run both need a valid pilot name first. */
function startFromMenu(mode) {
  const check = validateName(ui.getName(), CONFIG.name);
  if (!check.ok) {
    ui.showNameError(check.error);
    return;
  }
  ui.showNameError(null);
  playerName = check.name;
  localStorage.setItem(NAME_KEY, playerName);
  startRun(mode);
}

function handleAction(action, data) {
  switch (action) {
    case "play":
      startFromMenu("normal");
      break;
    case "daily":
      startFromMenu("daily");
      break;
    case "again":
    case "restart":
      startRun();
      break;
    case "pause":
      game.pause();
      break;
    case "resume":
      game.resume();
      break;
    case "upgrade":
      game.chooseUpgrade(data);
      break;
    case "reroll":
      game.rerollUpgrades();
      break;
    case "shop":
      openShop();
      break;
    case "shop-ships":
      openShop("ships");
      break;
    case "shop-maps":
      openShop("maps");
      break;
    case "shop-tab":
      openShop(data);
      break;
    case "buy":
      shopClick(data);
      break;
    case "quit":
    case "menu":
      game.quitToMenu();
      ui.setName(playerName);
      showDailyInfo();
      ui.renderLoadout(meta, skinColor());
      break;
    case "howto":
      ui.open("howto");
      break;
    case "settings":
      ui.open("settings");
      break;
    case "hangar":
      ui.renderHangar(meta);
      ui.open("hangar");
      break;
    case "cosmetic":
      if (meta.select(data.kind, data.id)) {
        game.setCosmetics(meta.cosmetics);
        ui.renderHangar(meta);
        ui.renderLoadout(meta, skinColor());
      }
      break;
    case "leaderboard":
      ui.open("leaderboard");
      showBoard(runMode === "daily" && game.state === State.OVER ? "dailyrun" : boardRange);
      unsubscribeBoard?.();
      unsubscribeBoard = leaderboard.subscribe(() => showBoard(boardRange, true));
      break;
    case "closed":
      if (ui.top !== "leaderboard") {
        unsubscribeBoard?.();
        unsubscribeBoard = null;
      }
      break;
  }
}

async function showBoard(range, quiet = false) {
  boardRange = range;
  ui.setBoardTab(range);
  if (!quiet) ui.boardLoading();
  const fallback = {
    local: "Online leaderboard is not set up yet – showing scores from this device.",
    offline: "Online leaderboard unreachable – showing scores from this device.",
  }[leaderboard.mode];
  let note = fallback ?? "Best score per pilot.";
  if (range === "device") note = "Every pilot who played on this device.";
  else if (range === "dailyrun") note = `Daily run for ${todayKey()} (UTC): same waves for everyone. ${fallback ? "Showing this device." : ""}`;
  ui.boardNote(note);
  try {
    ui.renderBoard(await leaderboard.top(range, playerName));
  } catch (err) {
    console.warn(err);
    ui.boardError(() => showBoard(range));
  }
}

function showDailyInfo() {
  const best = leaderboard.localDailyBest(playerName);
  const sector = MAPS[dailyMap(seedFromKey(todayKey()))].name;
  ui.setDailyInfo(best > 0 ? `${sector} · your best: ${best.toLocaleString("en-US")}` : `Today: ${sector}, same waves for everyone`);
}

for (const tab of document.querySelectorAll(".tab")) {
  tab.addEventListener("click", () => showBoard(tab.dataset.range));
}

// Enter on the name field starts the game (there is no <form>, so no reload).
document.getElementById("nameInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleAction("play");
});
document.getElementById("nameInput").addEventListener("input", () => ui.showNameError(null));

addEventListener("keydown", (e) => {
  // 1, 2 and 3 pick a level-up card.
  if (game.state === State.UPGRADE) {
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code];
    if (n != null) ui.pickUpgrade(n);
    else if (e.code === "KeyR") game.rerollUpgrades();
    return;
  }
  if (e.code !== "Escape" && e.code !== "KeyP") return;
  if (e.code === "KeyP" && e.target instanceof HTMLInputElement) return;
  if (game.state === State.PLAYING) game.pause();
  else if (game.state === State.PAUSED && ui.top === "pause") game.resume();
  else if (e.code === "Escape" && ui.back()) audio.play("uiBack");
});

// Pause automatically when the player leaves the tab or window.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) game.pause();
});
addEventListener("blur", () => game.pause());

ui.bindSettings(settings, (s, changed) => {
  audio.applySettings(s);
  saveSettings(s);
  if (changed === "quality") game.setQuality(s.quality);
});

// First interaction anywhere unlocks audio so menu sounds and music work.
addEventListener(
  "pointerdown",
  () => {
    audio.unlock();
    audio.playMusic();
  },
  { once: true },
);

ui.setName(playerName);
ui.setScreen("menu");
showDailyInfo();
leaderboard.init().then((mode) => ui.setNetStatus(mode));
ui.setNetStatus("local");

// Test/debug hook: open with ?debug to reach the game from the console.
if (new URLSearchParams(location.search).has("debug")) window.orbit = { game, leaderboard, ui, audio, meta };
