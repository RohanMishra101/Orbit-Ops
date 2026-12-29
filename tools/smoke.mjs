// Headless smoke test: runs the simulation in Node with a simple bot and
// prints what happened. It catches crashes and gives rough balance numbers.
//
//   node tools/smoke.mjs [seconds=300] [runs=3] [skill=0.8] [map=station] [ship=vanguard]
//
// The first run is a daily run (its sector is picked by the date); the rest use `map`.
//
// The browser APIs the game touches are replaced with do-nothing stand-ins.

const noop = () => {};
const blackHole = () =>
  new Proxy(noop, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : blackHole()),
    apply: () => blackHole(),
    set: () => true,
  });

globalThis.innerWidth = 1600;
globalThis.innerHeight = 900;
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
globalThis.addEventListener = noop;
globalThis.requestAnimationFrame = noop;
globalThis.Path2D = class {};
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => blackHole() }),
  getElementById: () => null,
};

const { Game, State } = await import("../src/game.js");
const { CONFIG } = await import("../src/config.js");
const { LIMITS_CHECK } = await import("./validate-run.mjs");

const seconds = Number(process.argv[2] ?? 300);
const runs = Number(process.argv[3] ?? 3);
const skill = Number(process.argv[4] ?? 0.8);
const map = process.argv[5] ?? "station";
const ship = process.argv[6] ?? "vanguard";

/** Bot: aims at the nearest enemy, backs away from the crowd, dashes when cornered. */
function makeBot(game) {
  const bot = { axis: { x: 0, y: 0 }, angle: 0, dash: false };
  bot.think = () => {
    const p = game.player;
    const r = game.run;
    let best = null;
    let bestD = Infinity;
    let fx = 0;
    let fy = 0;
    const threats = [...r.enemies, ...r.enemyBullets, ...r.hazards];
    for (const e of threats) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const reach = (e.radius ?? e.r) + p.radius;
      if (e.ghost) continue;
      if (e.health != null && d < bestD) {
        bestD = d;
        best = e;
      }
      const w = 1 / Math.max(20, d - reach) ** 2;
      fx += (dx / d) * w;
      fy += (dy / d) * w;
    }
    // Stay away from the walls and drift toward shards.
    const { w, h } = game.world;
    fx += (w / 2 - p.x) * 1e-8;
    fy += (h / 2 - p.y) * 1e-8;
    const orb = r.orbs[0];
    if (orb) {
      const d = Math.hypot(orb.x - p.x, orb.y - p.y) || 1;
      fx += ((orb.x - p.x) / d) * 4e-5;
      fy += ((orb.y - p.y) / d) * 4e-5;
    }
    const len = Math.hypot(fx, fy) || 1;
    bot.axis.x = (fx / len) * skill;
    bot.axis.y = (fy / len) * skill;
    if (best) bot.angle = Math.atan2(best.y - p.y, best.x - p.x) + (Math.random() - 0.5) * (1 - skill) * 0.5;
    bot.dash = bestD < 90 && Math.random() < skill * 0.2;
  };
  return bot;
}

function runOnce(index) {
  let bot;
  const input = {
    setEnabled: noop,
    moveAxis: () => bot.axis,
    aimAngle: () => bot.angle,
    consumeDash: () => bot.dash,
    consumeFire: () => false,
    isFiring: () => true,
    lookOffset: () => ({ x: 0, y: 0 }),
    touch: {},
  };
  let over = null;
  const game = new Game({
    canvas: { getContext: () => blackHole() },
    input,
    audio: { play: noop, duck: noop },
    settings: { shake: true, quality: "high" },
    hooks: { onGameOver: (stats) => (over = stats) },
  });
  bot = makeBot(game);
  game.setLoadout({ map, ship });
  game.start({ mode: index === 0 ? "daily" : "normal" });

  const step = CONFIG.step;
  let peakEnemies = 0;
  let peakBullets = 0;
  let worstStep = 0;
  const picks = [];
  const t0 = performance.now();
  let steps = 0;
  while (game.run.elapsed < seconds && game.state !== State.OVER) {
    if (game.state === State.UPGRADE) {
      const c = game.run.choices;
      const i = Math.floor(Math.random() * c.length);
      picks.push(c[i].id);
      game.chooseUpgrade(i);
      continue;
    }
    if (steps % 6 === 0) bot.think();
    const s0 = performance.now();
    game.run.hitStop = 0;
    game.update(step);
    worstStep = Math.max(worstStep, performance.now() - s0);
    steps += 1;
    peakEnemies = Math.max(peakEnemies, game.run.enemies.length);
    peakBullets = Math.max(peakBullets, game.run.bullets.length + game.run.enemyBullets.length);
  }
  const ms = performance.now() - t0;
  const r = game.run;
  const stats = over ?? { score: r.score, kills: r.kills, durationMs: Math.round(r.elapsed * 1000), killLog: r.killLog };
  const problem = LIMITS_CHECK(stats);
  console.log(
    [
      `run ${index + 1} (${r.mode}, ${r.map}, ${r.ship})`,
      over ? `died at ${r.elapsed.toFixed(0)}s` : `survived ${r.elapsed.toFixed(0)}s`,
      `score ${r.score}`,
      `kills ${r.kills}`,
      `level ${r.level + 1}`,
      `wave ${r.director.wave}`,
      `bosses ${r.bosses}`,
      `health ${Math.round(game.player.health)}/${game.player.maxHealth}`,
      `max combo x${r.maxMult}`,
      `peak enemies ${peakEnemies}`,
      `peak bullets ${peakBullets}`,
      `avg step ${(ms / steps).toFixed(3)}ms`,
      `worst step ${worstStep.toFixed(2)}ms`,
      `server check: ${problem ?? "ok"}`,
    ].join(" | "),
  );
  console.log(`   upgrades: ${picks.join(", ")}`);
  return problem;
}

let failed = false;
for (let i = 0; i < runs; i++) failed = !!runOnce(i) || failed;
process.exit(failed ? 1 : 0);
