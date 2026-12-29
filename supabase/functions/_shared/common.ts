import { createClient, type SupabaseClient, type User } from "jsr:@supabase/supabase-js@2";

// Must match CONFIG.limits in src/config.js.
export const LIMITS = {
  maxKillsPerSecond: 18,
  killSlack: 60,
  maxScorePerKill: 240, // toughest elite, x8 combo, score x2 power-up
  bossBonus: 2400, // extra score allowed per boss that could have appeared
  bossEveryMs: 75_000, // CONFIG.director.bossEvery
  clockToleranceMs: 3000,
  maxRunMs: 6 * 60 * 60 * 1000,
  runStartCooldownMs: 3000,
};

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

export const admin: SupabaseClient = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

/** Resolve the signed-in (anonymous) player from the request's JWT. */
export async function getUser(req: Request): Promise<User | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data.user;
}
