// Ship colours and bullet trails. `unlock` is the id of the achievement that
// unlocks the item (see meta.js); null means it is available from the start.

export const SKINS = {
  teal: { name: "Orbit Teal", hull: "#2ee6d6", unlock: null },
  ember: { name: "Ember", hull: "#ff7a45", unlock: "boss_slayer" },
  violet: { name: "Nebula", hull: "#a77bff", unlock: "exterminator" },
  lime: { name: "Reactor", hull: "#9dff6a", unlock: "fully_loaded" },
  gold: { name: "Solar Gold", hull: "#ffd166", unlock: "trifecta" },
  ghost: { name: "Ghost", hull: "#e8f0ff", unlock: "high_roller" },
};

export const TRAILS = {
  standard: { name: "Standard", core: "#eafffd", glow: "#2ee6d6", unlock: null },
  plasma: { name: "Plasma", core: "#ffe3fa", glow: "#ff4fd8", unlock: "combo_4" },
  solar: { name: "Solar", core: "#fff6d6", glow: "#ffb347", unlock: "marathon" },
  prism: { name: "Prism", core: "#ffffff", glow: "#ffffff", rainbow: true, unlock: "daily_pilot" },
};
