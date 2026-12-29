// One vector icon set for the whole game. Each icon is drawn on a 24x24 grid
// and has a filled part (`f`), a stroked part (`s`), or both. The DOM uses
// them as inline SVG (`iconSvg`) and the canvas as Path2D (`iconPaths`).

const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;

const HEART =
  "M12 21s-7.5-4.6-9.6-9.3C.9 8.2 2.9 4.5 6.5 4.5c2.1 0 3.6 1.1 5.5 3.2 1.9-2.1 3.4-3.2 5.5-3.2 3.6 0 5.6 3.7 4.1 7.2C19.5 16.4 12 21 12 21z";
const BOLT = "M13.5 2L5 13.5h5.5L9.5 22 19 10h-5.8z";

export const ICONS = {
  // Power-ups
  boost: { f: "M12 2.5l8 8h-5V14H9v-3.5H4zM9 16h6v2.5H9zM9 20h6v2H9z" },
  rapid: { f: BOLT },
  heart: { f: HEART },
  shield: { f: "M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" },

  // Upgrades
  spread: { s: "M12 20V4M12 20L4.5 7M12 20l7.5-13", f: circle(12, 20, 2) },
  pierce: { f: "M2 11h14V7l6 5-6 5v-4H2z", s: "M9 3.5v4M9 16.5v4" },
  ricochet: { s: "M3 5l6 12 5-9 4.5 9M14.5 17h4v-4" },
  drone: { f: circle(12, 12, 3.2) + circle(19, 6, 2.2), s: circle(12, 12, 8.5) },
  magnet: { f: "M4 3h5v9a3 3 0 0 0 6 0V3h5v9a8 8 0 0 1-16 0z" },
  vitality: { f: `${HEART}M11 8.5h2V11h2.5v2H13v2.5h-2V13H8.5v-2H11z` },
  thrusters: { s: "M4 6l6 6-6 6M12 6l6 6-6 6" },
  overclock: { s: "M4 17a8 8 0 1 1 16 0M12 17l4.5-6.5", f: circle(12, 17, 1.8) },
  damage: {
    f: "M12 2l2.2 5.6L20 5l-2.6 5.8L23 12l-5.6 1.2L20 19l-5.8-2.6L12 22l-2.2-5.6L4 19l2.6-5.8L1 12l5.6-1.2L4 5l5.8 2.6z",
  },
  nova: { s: `${circle(12, 12, 3.5)}M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M5 5l2.4 2.4M16.6 16.6L19 19M19 5l-2.4 2.4M5 19l2.4-2.4` },
  keeper: { s: `${circle(12, 12, 9)}M12 7v5l3.5 2.2` },
  repair: { s: "M12 5v14M5 12h14" },
  bomb: { f: circle(10.5, 14, 7), s: "M15 9l3-3M18 6c1-2 3-2 4-1M18 6l1.5-3" },
  snow: { s: "M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 6l-2.5-2.5M12 6l2.5-2.5M12 18l-2.5 2.5M12 18l2.5 2.5" },
  star: { f: "M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z" },
  bounty: { f: "M12 2l7 10-7 10-7-10z" },

  // Interface
  play: { f: "M7 4l13 8-13 8z" },
  pause: { f: "M6 4h4v16H6zM14 4h4v16h-4z" },
  replay: { s: "M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5" },
  trophy: { f: "M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3z" },
  settings: { s: "M4 7h9M19 7h1M4 17h1M11 17h9", f: circle(16, 7, 2.6) + circle(8, 17, 2.6) },
  help: { s: `${circle(12, 12, 9)}M12 11v6`, f: circle(12, 7.6, 1.3) },
  ship: { f: "M12 2l3 7 6 4-6 1.5-1 5.5h-4l-1-5.5L3 13l6-4z" },
  calendar: { s: "M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4", f: circle(12, 15, 1.8) },
  lock: { f: "M7 10V7a5 5 0 0 1 10 0v3h1.5v11h-13V10zm2.5 0h5V7a2.5 2.5 0 0 0-5 0z" },
  check: { s: "M5 12.5l4.5 4.5L19 7.5" },
  close: { s: "M6 6l12 12M18 6L6 18" },
  crown: { f: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" },
  home: { f: "M12 3l9 8h-2.5v9h-4.5v-6h-4v6H5.5v-9H3z" },
  dash: { s: "M4 6l6 6-6 6M12 6l6 6-6 6" },
  xp: { f: "M12 2l7 10-7 10-7-10z" },
  skull: { f: "M12 2.5a8 8 0 0 0-5 14.2V20h10v-3.3a8 8 0 0 0-5-14.2zM8.7 9.5a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 0 0 0-3.6zm6.6 0a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 0 0 0-3.6z" },
};

/** Inline SVG markup for the DOM. Colour comes from `currentColor`. */
export function iconSvg(name, cls = "") {
  const icon = ICONS[name];
  if (!icon) return "";
  const fill = icon.f ? `<path d="${icon.f}" fill="currentColor" fill-rule="evenodd"/>` : "";
  const stroke = icon.s
    ? `<path d="${icon.s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
    : "";
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${fill}${stroke}</svg>`;
}

/** Path2D objects for the canvas, cached per icon. */
const pathCache = new Map();
export function iconPaths(name) {
  let paths = pathCache.get(name);
  if (!paths) {
    const icon = ICONS[name] ?? {};
    paths = { f: icon.f ? new Path2D(icon.f) : null, s: icon.s ? new Path2D(icon.s) : null };
    pathCache.set(name, paths);
  }
  return paths;
}

/** Replace every `<i data-icon="name">` placeholder in the page with its SVG. */
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll("[data-icon]")) {
    el.innerHTML = iconSvg(el.dataset.icon);
  }
}
