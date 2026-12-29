import { readJSON, writeJSON } from "./util.js";

const KEY = "orbitops.settings";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const DEFAULTS = {
  music: 0.5,
  sfx: 0.8,
  ui: 0.6,
  muted: false,
  shake: !reducedMotion,
  quality: "auto", // auto | high | medium | low
};

export function loadSettings() {
  return { ...DEFAULTS, ...readJSON(KEY, {}) };
}

export function saveSettings(settings) {
  writeJSON(KEY, settings);
}
