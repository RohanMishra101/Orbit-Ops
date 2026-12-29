// POST /functions/v1/start-run
// body: { mode?: "normal" | "daily" } -> { run_id }
// Issues a server-side run id when the player presses Play, so submit-score
// can check the run really lasted as long as the client claims.
import { LIMITS, admin, cors, getUser, json } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const user = await getUser(req);
  if (!user) return json({ error: "not signed in" }, 401);

  const { data: last } = await admin
    .from("runs")
    .select("started_at")
    .eq("user_id", user.id)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last && Date.now() - Date.parse(last.started_at) < LIMITS.runStartCooldownMs) {
    return json({ error: "too many runs, slow down" }, 429);
  }

  let mode = "normal";
  try {
    if ((await req.json())?.mode === "daily") mode = "daily";
  } catch {
    // No body: a normal run.
  }

  const { data, error } = await admin.from("runs").insert({ user_id: user.id, mode }).select("id").single();
  if (error) return json({ error: error.message }, 500);
  return json({ run_id: data.id });
});
