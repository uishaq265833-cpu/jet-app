// api/content/sync.js (Vercel serverless function)
// Sends lessons to a student's phone. Only phones with a verified activation code may download.
import { Redis } from "@upstash/redis";
import { sanitizeSettings } from "../../src/study/parseTopic.js";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const CODE_RE = /^JET-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const PAGE = 12;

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

    const rlKey = `content:rl:${code}`;
    const calls = await redis.incr(rlKey);
    if (calls === 1) await redis.expire(rlKey, 60);
    if (calls > 60) return res.status(429).json({ error: "Too many requests. Wait a minute." });

    const voucher = await redis.hgetall(`voucher:${code}`);
    if (!voucher || !voucher.plan || !voucher.claimedBy) {
      return res.status(403).json({ error: "Not verified.", reason: "not_verified" });
    }

    const sinceRev = Math.max(0, Number(body.sinceRev) || 0);
    const [index, tombs, defaults, globalRev] = await Promise.all([
      redis.hgetall("topics:index"),
      redis.hgetall("topics:deleted"),
      redis.get("config:defaults"),
      redis.get("content:rev"),
    ]);

    const changed = Object.entries(index || {})
      .map(([id, rev]) => [id, Number(rev)])
      .filter(([, rev]) => rev > sinceRev)
      .sort((a, b) => a[1] - b[1]);
    const page = changed.slice(0, PAGE);
    const loaded = page.length ? await redis.mget(...page.map(([id]) => `topic:${id}`)) : [];
    const topics = loaded.filter((t) => t && typeof t === "object");
    const deleted = Object.entries(tombs || {})
      .filter(([, rev]) => Number(rev) > sinceRev)
      .map(([id]) => id);
    const hasMore = changed.length > PAGE;
    const nextSince = hasMore ? page[page.length - 1][1] : Math.max(Number(globalRev) || 0, sinceRev);

    return res.status(200).json({ topics, deleted, settings: sanitizeSettings(defaults), hasMore, nextSince });
  } catch (err) {
    console.error("content sync failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
