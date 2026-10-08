import { AudioEngine } from "./audio.js";
import { CONFIG } from "./config.js";
import { POWER_UPS } from "./entities.js";
import { Game, State } from "./game.js";
import { Input } from "./input.js";
import { Leaderboard } from "./net/leaderboard.js";
import { loadSettings, saveSettings } from "./settings.js";
import { UI } from "./ui.js";
import { validateName } from "./util.js";

const NAME_KEY = "orbitops.name";

const settings = loadSettings();
const audio = new AudioEngine(settings);
const canvas = document.getElementById("game");
const input = new Input(canvas);
const leaderboard = new Leaderboard(CONFIG.leaderboard);

// Power-up icons are loaded once and shared by every drop.
const images = {};
for (const [type, def] of Object.entries(POWER_UPS)) {
  images[type] = new Image();
  images[type].src = def.image;
}

let playerName = localStorage.getItem(NAME_KEY) ?? "";
let runPromise = Promise.resolve(null);
let boardRange = "all";
let unsubscribeBoard = null;

const ui = new UI({ audio, onAction: handleAction });

const game = new Game({
  canvas,
  input,
  audio,
  settings,
  images,
  hooks: {
    onState(state) {
      ui.showHud(state === State.PLAYING || state === State.PAUSED, playerName);
      if (state === State.PLAYING) {
        ui.setScreen(null);
        audio.setMusicMood("play");
      } else if (state === State.PAUSED) {
        ui.setScreen("pause");
        audio.setMusicMood("menu");
      } else if (state === State.MENU) {
        ui.setScreen("menu");
        audio.setMusicMood("menu");
      }
    },
    onFrame(hud) {
      if (game.state === State.PLAYING) ui.updateHud(hud);
    },
    async onGameOver(stats) {
      audio.play("gameOver");
      audio.setMusicMood("over");
      ui.showGameOver(stats);
      const runId = await runPromise;
      const result = await leaderboard.submit({ ...stats, name: playerName, runId });
      ui.showSubmitResult(result);
    },
  },
});

function startRun() {
  audio.unlock();
  audio.playMusic();
  game.start();
  runPromise = leaderboard.startRun(playerName);
}

function handleAction(action) {
  switch (action) {
    case "play": {
      const check = validateName(ui.getName(), CONFIG.name);
      if (!check.ok) {
        ui.showNameError(check.error);
        return;
      }
      ui.showNameError(null);
      playerName = check.name;
      localStorage.setItem(NAME_KEY, playerName);
      startRun();
      break;
    }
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
    case "quit":
    case "menu":
      game.quitToMenu();
      ui.setName(playerName);
      break;
    case "howto":
      ui.open("howto");
      break;
    case "settings":
      ui.open("settings");
      break;
    case "leaderboard":
      ui.open("leaderboard");
      showBoard(boardRange);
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
  const notes = {
    local: "Online leaderboard is not set up yet – showing scores from this device.",
    offline: "Online leaderboard unreachable – showing scores from this device.",
  };
  ui.boardNote(range === "device" ? "Every pilot who played on this device." : notes[leaderboard.mode] ?? "Best score per pilot.");
  try {
    ui.renderBoard(await leaderboard.top(range, playerName));
  } catch (err) {
    console.warn(err);
    ui.boardError(() => showBoard(range));
  }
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

ui.bindSettings(settings, (s) => {
  audio.applySettings(s);
  saveSettings(s);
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
leaderboard.init().then((mode) => ui.setNetStatus(mode));
ui.setNetStatus("local");

// Test/debug hook: open with ?debug to reach the game from the console.
if (new URLSearchParams(location.search).has("debug")) window.orbit = { game, leaderboard, ui, audio };
