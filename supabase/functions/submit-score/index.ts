// POST /functions/v1/submit-score
// body: { run_id, score, kills, duration_ms, kill_log: number[] }
// -> { rank, personal_best, is_new_best }
//
// Checks are plausibility checks, not proof: a browser game can always be
// tampered with, but these stop replays and obviously forged scores.
import { LIMITS, admin, cors, getUser, json } from "../_shared/common.ts";

const isInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function validate(body: any): string | null {
  if (!body || typeof body.run_id !== "string") return "run_id missing";
  if (!isInt(body.score) || !isInt(body.kills) || !isInt(body.duration_ms)) return "invalid numbers";
  if (body.duration_ms > LIMITS.maxRunMs) return "run too long";

  const maxKills = (body.duration_ms / 1000) * LIMITS.maxKillsPerSecond + LIMITS.killSlack;
  if (body.kills > maxKills) return "kill rate not possible";

  // Score comes from kills (enemy value x combo multiplier), so it is capped by them.
  const bosses = Math.floor(body.duration_ms / LIMITS.bossEveryMs);
  if (body.score > body.kills * LIMITS.maxScorePerKill + bosses * LIMITS.bossBonus) return "score too high for the kills";

  // The kill log must list one timestamp per kill, in order, inside the run,
  // and never run ahead of how fast enemies can spawn.
  const log = body.kill_log;
  if (!Array.isArray(log) || log.length !== body.kills) return "kill log does not match kills";
  let prev = 0;
  for (let i = 0; i < log.length; i++) {
    const t = log[i];
    if (!isInt(t) || t < prev || t > body.duration_ms) return "kill log out of order";
    const earliest = ((i + 1 - LIMITS.killSlack) / LIMITS.maxKillsPerSecond) * 1000;
    if (t < earliest) return "kills too fast";
    prev = t;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const user = await getUser(req);
  if (!user) return json({ error: "not signed in" }, 401);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  const problem = validate(body);
  if (problem) return json({ error: problem }, 422);

  const { data: profile } = await admin.from("profiles").select("banned").eq("user_id", user.id).maybeSingle();
  if (!profile) return json({ error: "set a pilot name first" }, 400);
  if (profile.banned) return json({ error: "account suspended" }, 403);

  const { data: run } = await admin.from("runs").select("user_id, started_at, submitted, mode").eq("id", body.run_id).maybeSingle();
  if (!run || run.user_id !== user.id) return json({ error: "unknown run" }, 404);
  if (run.submitted) return json({ error: "run already submitted" }, 409);

  // Game time excludes pauses, so it can never exceed real time since the run started.
  const realMs = Date.now() - Date.parse(run.started_at);
  if (body.duration_ms > realMs + LIMITS.clockToleranceMs) return json({ error: "run longer than real time" }, 422);

  // Claim the run atomically so the same run cannot be submitted twice.
  const { data: claimed } = await admin
    .from("runs")
    .update({ submitted: true })
    .eq("id", body.run_id)
    .eq("submitted", false)
    .select("id");
  if (!claimed?.length) return json({ error: "run already submitted" }, 409);

  const { data: prevBest } = await admin
    .from("scores")
    .select("score")
    .eq("user_id", user.id)
    .order("score", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error: insertError } = await admin.from("scores").insert({
    run_id: body.run_id,
    user_id: user.id,
    score: body.score,
    kills: body.kills,
    duration_ms: body.duration_ms,
    mode: run.mode,
    // A daily run counts for the UTC day it started on.
    daily_date: run.mode === "daily" ? new Date(run.started_at).toISOString().slice(0, 10) : null,
  });
  if (insertError) return json({ error: insertError.message }, 500);

  const { data: mine } = await admin
    .from("leaderboard_all_time")
    .select("rank, score")
    .eq("user_id", user.id)
    .maybeSingle();

  return json({
    rank: mine?.rank ?? null,
    personal_best: mine?.score ?? body.score,
    is_new_best: body.score > (prevBest?.score ?? -1),
  });
});
