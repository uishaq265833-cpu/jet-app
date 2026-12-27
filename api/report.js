// api/report.js (Vercel serverless function)
// A student's phone sends its progress report here when the student taps Sync progress.
// The answer carries the leaderboard and the school's settings (cohort plan, mock rules, reminders).
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const CODE_RE = /^JET-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const n = (v, lo, hi, d = 0) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
};
const s = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max) : "");
const dk = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export function sanitizeReport(r) {
  if (!r || typeof r !== "object") return null;
  const out = {
    name: s(r.name, 24),
    subjects: (Array.isArray(r.subjects) ? r.subjects : []).map((x) => s(x, 40)).filter(Boolean).slice(0, 4),
    tokens: n(r.tokens, 0, 100000),
    streak: n(r.streak, 0, 3650),
    lastActive: typeof r.lastActive === "string" && Number.isFinite(Date.parse(r.lastActive)) ? r.lastActive : null,
    deviceTime: typeof r.deviceTime === "string" && Number.isFinite(Date.parse(r.deviceTime)) ? r.deviceTime : null,
    pacing: n(r.pacing, 0, 3600),
    plan: null,
    topics: {},
    mocks: {},
    acc: {},
    review: { active: 0, mastered: 0, clears: 0 },
    weak: {},
  };
  if (r.plan && typeof r.plan === "object" && dk(r.plan.s)) {
    out.plan = { s: r.plan.s, d: n(r.plan.d, 1, 365), day: n(r.plan.day, -1000, 1000), custom: r.plan.custom === true };
  }
  Object.keys(r.topics && typeof r.topics === "object" ? r.topics : {}).slice(0, 400).forEach((id) => {
    const t = r.topics[id];
    if (!t || typeof t !== "object" || !/^[a-z0-9-]{3,60}$/.test(id)) return;
    out.topics[id] = { s: s(t.s, 40), t: s(t.t, 80), d: t.d === null || t.d === undefined ? null : n(t.d, 0, 100), sec: n(t.sec, 0, 200), m: n(t.m, 0, 100), a: n(t.a, 0, 500), p: t.p === true, done: t.done === true };
  });
  Object.keys(r.mocks && typeof r.mocks === "object" ? r.mocks : {}).slice(0, 100).forEach((k) => {
    const m = r.mocks[k];
    if (m && /^\d{1,3}$/.test(k)) out.mocks[k] = { b: n(m.b, 0, 100), a: n(m.a, 0, 500), p: m.p === true };
  });
  Object.keys(r.acc && typeof r.acc === "object" ? r.acc : {}).slice(0, 6).forEach((k) => (out.acc[s(k, 40)] = n(r.acc[k], 0, 100)));
  if (r.review && typeof r.review === "object") out.review = { active: n(r.review.active, 0, 5000), mastered: n(r.review.mastered, 0, 5000), clears: n(r.review.clears, 0, 5000) };
  Object.keys(r.weak && typeof r.weak === "object" ? r.weak : {}).slice(0, 12).forEach((k) => {
    if (/^[a-z0-9-]{3,60}$/.test(k)) out.weak[k] = n(r.weak[k], 0, 500);
  });
  return out;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST." });
  }
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const code = String(body.code || "").toUpperCase().trim();
    if (!CODE_RE.test(code)) return res.status(403).json({ error: "Not verified.", reason: "not_verified" });
    const rl = `report:rl:${code}`;
    const calls = await redis.incr(rl);
    if (calls === 1) await redis.expire(rl, 60);
    if (calls > 30) return res.status(429).json({ error: "Too many requests. Wait a minute." });
    const voucher = await redis.hgetall(`voucher:${code}`);
    if (!voucher || !voucher.plan || !voucher.claimedBy) return res.status(403).json({ error: "Not verified.", reason: "not_verified" });

    const now = Date.now();
    const report = sanitizeReport(body.report);
    if (report) {
      const skewDays = report.deviceTime ? Math.round((Date.parse(report.deviceTime) - now) / 86400000) : 0;
      const name = report.name || `Student ${code.slice(-4)}`;
      const best = Object.values(report.mocks).reduce((m, x) => Math.max(m, x.b), 0);
      await redis.set(`student:${code}`, { ...report, id: code.slice(-4), name, updatedAt: now, skewDays });
      await redis.hset("students:index", { [code]: now });
      await redis.hset("board:scores", { [code]: { name, tokens: report.tokens, streak: report.streak, mock: best } });
    }

    const [board, school] = await Promise.all([redis.hgetall("board:scores"), redis.get("config:school")]);
    const all = Object.entries(board || {})
      .map(([c, v]) => ({ code: c, name: String(v.name || "Student"), tokens: Number(v.tokens) || 0, streak: Number(v.streak) || 0, mock: Number(v.mock) || 0 }))
      .sort((a, b) => b.tokens - a.tokens || b.mock - a.mock || b.streak - a.streak || a.name.localeCompare(b.name) || a.code.localeCompare(b.code));
    const ranked = all.map((x, i) => ({ ...x, rank: i + 1 }));
    const mine = ranked.find((x) => x.code === code);
    const rows = ranked.slice(0, 20).map((x) => ({ rank: x.rank, name: x.name, tokens: x.tokens, streak: x.streak, me: x.code === code }));
    const cfg = school && typeof school === "object" ? school : {};
    return res.status(200).json({
      ok: true,
      serverTime: new Date(now).toISOString(),
      board: { rows, total: ranked.length, me: mine ? { rank: mine.rank, tokens: mine.tokens } : null },
      config: { cohort: cfg.cohort || null, mock: cfg.mock || null, reminder: cfg.reminder || null, vapidPublic: String(process.env.VAPID_PUBLIC_KEY || "").trim()
    });
  } catch (err) {
    console.error("report failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
