// The same plausibility checks as supabase/functions/submit-score, run against
// CONFIG.limits. The smoke test uses it to prove a legitimate run would be
// accepted by the server. Keep the two in step.
import { CONFIG } from "../src/config.js";

const isInt = (v) => Number.isInteger(v) && v >= 0;

export function LIMITS_CHECK(body, L = CONFIG.limits) {
  const durationMs = body.durationMs;
  const log = body.killLog;
  if (!isInt(body.score) || !isInt(body.kills) || !isInt(durationMs)) return "invalid numbers";
  const maxKills = (durationMs / 1000) * L.maxKillsPerSecond + L.killSlack;
  if (body.kills > maxKills) return "kill rate not possible";
  const bosses = Math.floor(durationMs / 1000 / CONFIG.director.bossEvery);
  if (body.score > body.kills * L.maxScorePerKill + bosses * L.bossBonus) return "score too high for the kills";
  if (!Array.isArray(log) || log.length !== body.kills) return "kill log does not match kills";
  let prev = 0;
  for (let i = 0; i < log.length; i++) {
    const t = log[i];
    if (!isInt(t) || t < prev || t > durationMs) return "kill log out of order";
    const earliest = ((i + 1 - L.killSlack) / L.maxKillsPerSecond) * 1000;
    if (t < earliest) return "kills too fast";
    prev = t;
  }
  return null;
}
