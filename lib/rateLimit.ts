/*
 * Fixed-window rate limiting for server routes.
 *
 * Counts live in Upstash Redis when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are set, so every server instance shares them and
 * they survive restarts (required on serverless hosts). Without them, or if
 * Redis can't be reached, it falls back to this instance's memory, which still
 * stops a simple loop but resets whenever the instance does.
 *
 * Keys are hashed, so no IPs or emails are stored in plain text.
 */

export type Rule = {
  /** Short name, part of the key and of the log line. */
  name: string;
  limit: number;
  windowSec: number;
};

export type Verdict = { ok: true } | { ok: false; rule: string; retryAfter: number };

const memory = new Map<string, { count: number; resetAt: number }>();
let warned = false;

async function sha256(text: string) {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

function memoryIncr(key: string, windowSec: number) {
  const now = Date.now();
  const hit = memory.get(key);
  if (!hit || hit.resetAt <= now) {
    if (memory.size > 10_000) memory.clear(); // never grow without bound
    memory.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return 1;
  }
  hit.count += 1;
  return hit.count;
}

/** INCR every key and set its expiry, in one round trip. Returns the new counts. */
async function redisIncr(keys: { key: string; ttl: number }[]): Promise<number[] | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (!warned && process.env.NODE_ENV === "production") {
      warned = true;
      console.warn("[rate-limit] Upstash is not configured: using per-instance memory only");
    }
    return null;
  }
  try {
    const commands = keys.flatMap(({ key, ttl }) => [
      ["INCR", key],
      ["EXPIRE", key, String(ttl)],
    ]);
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const out = (await res.json()) as { result?: unknown; error?: string }[];
    return keys.map((_, i) => {
      const r = out[i * 2];
      if (!r || r.error || typeof r.result !== "number") throw new Error(r?.error ?? "bad reply");
      return r.result;
    });
  } catch (err) {
    console.error("[rate-limit] Upstash unreachable, using memory:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Count one hit against every rule for `subject` (an IP, an email, "global"...)
 * and say whether any rule is now over its limit.
 */
export async function hit(scope: string, subject: string, rules: Rule[]): Promise<Verdict> {
  const now = Math.floor(Date.now() / 1000);
  const id = await sha256(`${scope}:${subject.toLowerCase()}`);
  const keys = rules.map((r) => {
    const window = Math.floor(now / r.windowSec);
    return {
      rule: r,
      key: `rl:${scope}:${r.name}:${id}:${window}`,
      ttl: r.windowSec,
      retryAfter: (window + 1) * r.windowSec - now,
    };
  });
  const counts =
    (await redisIncr(keys)) ?? keys.map(({ key, rule }) => memoryIncr(key, rule.windowSec));

  let worst: Verdict = { ok: true };
  counts.forEach((count, i) => {
    const k = keys[i];
    if (count > k.rule.limit && (worst.ok || k.retryAfter > worst.retryAfter)) {
      worst = { ok: false, rule: `${scope}/${k.rule.name}`, retryAfter: k.retryAfter };
    }
  });
  return worst;
}

/**
 * The caller's IP. On Vercel `x-vercel-forwarded-for` / `x-real-ip` are set by
 * the platform and can't be forged by the client; a raw `x-forwarded-for` can
 * be, so it comes last.
 */
export function clientIp(headers: Headers) {
  const pick = (name: string) => headers.get(name)?.split(",")[0]?.trim();
  return pick("x-vercel-forwarded-for") || pick("x-real-ip") || pick("x-forwarded-for") || "unknown";
}

/** "3 minutes", "1 hour"... for the message shown to the visitor. */
export function humanWait(sec: number) {
  if (sec < 90) return "a minute";
  if (sec < 3600) return `${Math.ceil(sec / 60)} minutes`;
  const h = Math.ceil(sec / 3600);
  return h === 1 ? "an hour" : `${h} hours`;
}
