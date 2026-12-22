/*
 * POST /api/contact: the About page's "Talk with me" box sends its message here.
 * The Resend key lives only in the server environment (RESEND_API_KEY in
 * .env.local, or the host's env settings) and never reaches the browser.
 *
 * Abuse guards, cheapest first: same-origin check, per-IP rate limits, body
 * size cap, a honeypot field, a minimum fill time, strict validation, then
 * per-sender and site-wide limits right before anything reaches Resend.
 * Limits are shared across server instances through Upstash (lib/rateLimit.ts).
 */

import { clientIp, hit, humanWait, type Rule } from "@/lib/rateLimit";

const MAX_BODY = 12_000; // bytes
const LIMITS = { name: 80, email: 254, message: 5000 };
const MIN_FILL_MS = 2500; // humans take longer than this to write a message

/** Every request from one IP, valid or not (bots probing count too). */
const PER_IP: Rule[] = [
  { name: "min", limit: 3, windowSec: 60 },
  { name: "hour", limit: 6, windowSec: 3600 },
  { name: "day", limit: 12, windowSec: 86_400 },
];
/** Messages "from" one email address, whichever IP they come from. */
const PER_SENDER: Rule[] = [
  { name: "hour", limit: 3, windowSec: 3600 },
  { name: "day", limit: 5, windowSec: 86_400 },
];
/** The whole inbox: caps what any number of IPs together can spend of the Resend quota. */
const dailyCap = Number(process.env.CONTACT_DAILY_CAP) || 40;
const SITE: Rule[] = [
  { name: "hour", limit: Math.max(5, Math.ceil(dailyCap / 3)), windowSec: 3600 },
  { name: "day", limit: dailyCap, windowSec: 86_400 },
];

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Single line, no control characters (keeps headers and the subject clean). */
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();

const limited = (retryAfter: number, error: string) =>
  Response.json(
    { error },
    { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(retryAfter) } },
  );

export async function POST(request: Request) {
  // Only this site's own pages may post here.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return json(403, { error: "Forbidden." });
  }

  const ip = clientIp(request.headers);
  const byIp = await hit("contact-ip", ip, PER_IP);
  if (!byIp.ok) {
    console.warn("[contact] rate limited:", byIp.rule);
    return limited(byIp.retryAfter, `That's a lot of messages. Please try again in ${humanWait(byIp.retryAfter)}.`);
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("[contact] RESEND_API_KEY is not set");
    return json(503, { error: "Messages are switched off right now. Please email contact@francisoliver.site." });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json(413, { error: "That message is too long." });

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    return json(400, { error: "Something went wrong. Please try again." });
  }

  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const name = oneLine(str(data.name));
  const email = oneLine(str(data.email));
  const message = str(data.message).replace(/\r\n?/g, "\n").trim();
  const trap = str(data.company);
  const elapsed = typeof data.elapsed === "number" ? data.elapsed : 0;

  // Bots fill every field and submit instantly: pretend it worked.
  if (trap || elapsed < MIN_FILL_MS) return json(200, { ok: true });

  if (!name || name.length > LIMITS.name) return json(400, { error: "Please add your name.", field: "name" });
  if (email.length > LIMITS.email || !EMAIL_RE.test(email)) {
    return json(400, { error: "That email doesn't look right.", field: "email" });
  }
  if (message.length < 2) return json(400, { error: "Write a message first.", field: "message" });
  if (message.length > LIMITS.message) {
    return json(400, { error: `Keep it under ${LIMITS.message} characters.`, field: "message" });
  }

  // Last gate before spending the Resend quota: this sender, then the whole inbox.
  const bySender = await hit("contact-from", email, PER_SENDER);
  if (!bySender.ok) {
    console.warn("[contact] rate limited:", bySender.rule);
    return limited(
      bySender.retryAfter,
      `You've sent a few already, so I'll get back to you on those. You can send another in ${humanWait(bySender.retryAfter)}.`,
    );
  }
  const site = await hit("contact-site", "all", SITE);
  if (!site.ok) {
    console.warn("[contact] site-wide cap reached:", site.rule);
    return limited(site.retryAfter, "My inbox is busy right now. Please email contact@francisoliver.site directly.");
  }

  const to = process.env.CONTACT_TO ?? "contact@francisoliver.site";
  const from = process.env.CONTACT_FROM ?? "Portfolio <onboarding@resend.dev>";
  const html = `
    <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#111">
      <p style="margin:0 0 4px;color:#777;font-size:12px;text-transform:uppercase;letter-spacing:.04em">New message from your portfolio</p>
      <p style="margin:0 0 16px"><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;</p>
      <div style="white-space:pre-wrap;border-left:3px solid #111;padding-left:12px">${escapeHtml(message)}</div>
    </div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: `Portfolio: message from ${name}`.slice(0, 140),
        text: `${name} <${email}>\n\n${message}`,
        html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Log Resend's reason on the server only; never echo it (or the key) to the client.
      console.error("[contact] Resend refused:", res.status, (await res.text()).slice(0, 300));
      return json(502, { error: "Couldn't send that one. Please try again." });
    }
  } catch (err) {
    console.error("[contact] Resend unreachable:", err instanceof Error ? err.message : err);
    return json(502, { error: "Couldn't send that one. Please try again." });
  }

  return json(200, { ok: true });
}
