import { readJSON, todayKey, writeJSON } from "../util.js";

const LOCAL_KEY = "orbitops.scores"; // every run played on this device
const LEGACY_KEY = "leaderboard"; // old { name, score } array from the first version
const PENDING_KEY = "orbitops.pendingScores"; // online submissions waiting for a retry

const VIEWS = { all: "leaderboard_all_time", week: "leaderboard_weekly", day: "leaderboard_daily", dailyrun: "leaderboard_daily_run" };
const SINCE = { all: 0, week: 7 * 864e5, day: 864e5 };

/**
 * Leaderboard client. Uses Supabase when configured (global, shared between
 * players) and always keeps an on-device history. Falls back to local only
 * when the backend is not configured or unreachable.
 */
export class Leaderboard {
  constructor(cfg) {
    this.cfg = cfg;
    this.client = null;
    this.userId = null;
    this.mode = "local"; // local | online | offline
    this.lastName = null;
  }

  get online() {
    return this.mode === "online";
  }

  async init() {
    this.migrateLegacy();
    const { supabaseUrl, supabaseAnonKey } = this.cfg;
    if (!supabaseUrl || !supabaseAnonKey) return this.mode;
    try {
      const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
      this.client = createClient(supabaseUrl, supabaseAnonKey);
      let {
        data: { session },
      } = await this.client.auth.getSession();
      if (!session) {
        const { data, error } = await this.client.auth.signInAnonymously();
        if (error) throw error;
        session = data.session;
      }
      this.userId = session.user.id;
      this.mode = "online";
      this.flushPending();
      addEventListener("online", () => this.flushPending());
    } catch (err) {
      console.warn("Online leaderboard unavailable:", err);
      this.mode = "offline";
    }
    return this.mode;
  }

  // ---------- writes ----------

  async setName(name) {
    if (!this.online || name === this.lastName) return;
    const { error } = await this.client.from("profiles").upsert({ user_id: this.userId, display_name: name });
    if (!error) this.lastName = name;
  }

  /** Ask the server for a run id when a run starts. Returns null when offline. `mode`: normal | daily. */
  async startRun(name, mode = "normal") {
    if (!this.online) return null;
    try {
      await this.setName(name);
      const { data, error } = await this.client.functions.invoke("start-run", { body: { mode } });
      if (error) throw error;
      return data.run_id;
    } catch (err) {
      console.warn("start-run failed:", err);
      return null;
    }
  }

  /**
   * Save a finished run. Always stored on the device; submitted online when possible.
   * Returns { mode, rank, best, isNewBest }.
   */
  async submit(result) {
    // A daily run is ranked against today's daily runs, any other run against all runs.
    const range = result.mode === "daily" ? "dailyrun" : "all";
    const before = this.localBest(result.name, range);
    this.saveLocal(result);
    const local = {
      rank: this.localRank(result.name, range),
      best: Math.max(before, result.score),
      isNewBest: result.score > before,
    };
    if (!this.online) return { mode: this.mode, ...local };
    if (!result.runId) return { mode: "unverified", ...local };

    try {
      const data = await this.sendScore(result);
      return { mode: "online", rank: data.rank, best: data.personal_best, isNewBest: data.is_new_best };
    } catch (err) {
      if (err.retry) {
        this.queue(result);
        return { mode: "queued", ...local };
      }
      return { mode: "rejected", error: err.message, ...local };
    }
  }

  async sendScore(r) {
    await this.setName(r.name);
    const { data, error } = await this.client.functions.invoke("submit-score", {
      body: { run_id: r.runId, score: r.score, kills: r.kills, duration_ms: r.durationMs, kill_log: r.killLog },
    });
    if (error) {
      const status = error.context?.status ?? 0;
      let message = error.message;
      try {
        message = (await error.context.json()).error ?? message;
      } catch {}
      const e = new Error(message);
      e.retry = !(status >= 400 && status < 500); // 4xx = rejected for good
      throw e;
    }
    return data;
  }

  queue(result) {
    const pending = readJSON(PENDING_KEY, []);
    if (!pending.some((p) => p.runId === result.runId)) pending.push(result);
    writeJSON(PENDING_KEY, pending);
  }

  async flushPending() {
    if (!this.online) return;
    const pending = readJSON(PENDING_KEY, []);
    if (!pending.length) return;
    const keep = [];
    for (const r of pending) {
      try {
        await this.sendScore(r);
      } catch (err) {
        if (err.retry) keep.push(r);
      }
    }
    writeJSON(PENDING_KEY, keep);
  }

  // ---------- reads ----------

  /** range: all | week | day | dailyrun | device. Returns { rows, me, source }. */
  async top(range, playerName) {
    if (range === "device" || !this.online) {
      return { ...this.localTop(range === "device" ? "all" : range, playerName), source: "device" };
    }
    const view = VIEWS[range];
    const cols = "rank, display_name, score, duration_ms, created_at, user_id";
    const [list, mine] = await Promise.all([
      this.client.from(view).select(cols).order("rank").limit(this.cfg.size),
      this.client.from(view).select(cols).eq("user_id", this.userId).maybeSingle(),
    ]);
    if (list.error) throw list.error;
    const map = (r) => ({
      rank: r.rank,
      name: r.display_name,
      score: r.score,
      durationMs: r.duration_ms,
      at: r.created_at,
      isMe: r.user_id === this.userId,
    });
    return { rows: list.data.map(map), me: mine.data ? map(mine.data) : null, source: "online" };
  }

  /** Live updates while the leaderboard is open. Returns an unsubscribe function. */
  subscribe(onChange) {
    if (!this.online) return () => {};
    let timer = 0;
    const channel = this.client
      .channel("scores-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "scores" }, () => {
        clearTimeout(timer);
        timer = setTimeout(onChange, 2000);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      this.client.removeChannel(channel);
    };
  }

  // ---------- on-device storage ----------

  saveLocal(r) {
    const runs = readJSON(LOCAL_KEY, []);
    const run = { name: r.name, score: r.score, durationMs: r.durationMs, at: new Date().toISOString() };
    if (r.mode === "daily") run.daily = r.dailyKey; // which day's daily run this was
    runs.push(run);
    runs.sort((a, b) => b.score - a.score);
    writeJSON(LOCAL_KEY, runs.slice(0, 200));
  }

  localBest(name, range = "all") {
    const today = todayKey();
    return readJSON(LOCAL_KEY, [])
      .filter((r) => r.name === name && (range !== "dailyrun" || r.daily === today))
      .reduce((m, r) => Math.max(m, r.score), 0);
  }

  /** Best score in today's daily run for this pilot on this device. */
  localDailyBest(name) {
    return this.localBest(name, "dailyrun");
  }

  localRows(range) {
    const since = SINCE[range] ? Date.now() - SINCE[range] : 0;
    const today = todayKey();
    const best = new Map();
    for (const r of readJSON(LOCAL_KEY, [])) {
      if (range === "dailyrun" && r.daily !== today) continue;
      if (since && (!r.at || Date.parse(r.at) < since)) continue;
      const cur = best.get(r.name);
      if (!cur || r.score > cur.score || (r.score === cur.score && (r.durationMs ?? 1e12) < (cur.durationMs ?? 1e12))) {
        best.set(r.name, r);
      }
    }
    return [...best.values()]
      .sort((a, b) => b.score - a.score || (a.durationMs ?? 1e12) - (b.durationMs ?? 1e12))
      .map((r, i) => ({ rank: i + 1, ...r }));
  }

  localRank(name, range = "all") {
    return this.localRows(range).find((r) => r.name === name)?.rank ?? null;
  }

  localTop(range, playerName) {
    const rows = this.localRows(range).map((r) => ({ ...r, isMe: r.name === playerName }));
    return { rows: rows.slice(0, this.cfg.size), me: rows.find((r) => r.isMe) ?? null };
  }

  /** Scores from the first version move into on-device history once, then the old key is removed. */
  migrateLegacy() {
    const legacy = readJSON(LEGACY_KEY, null);
    if (!Array.isArray(legacy)) return;
    const runs = readJSON(LOCAL_KEY, []);
    for (const r of legacy) {
      const name = String(r?.name ?? "").trim();
      const score = Number(r?.score);
      if (name && Number.isFinite(score)) runs.push({ name, score, durationMs: null, at: null });
    }
    writeJSON(LOCAL_KEY, runs);
    localStorage.removeItem(LEGACY_KEY);
  }
}
