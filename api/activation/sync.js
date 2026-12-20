// api/activation/sync.js (Vercel serverless function)
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const DAY_MS = 86400000;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST." });
  }

  try {
    const items = Array.isArray(req.body && req.body.items) ? req.body.items.slice(0, 50) : [];
    const results = [];

    for (const it of items) {
      if (!it || typeof it.id !== "string" || typeof it.code !== "string" || it.id.length > 100) continue;
      const code = it.code.toUpperCase().trim();
      if (!/^JET-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
        results.push({ id: it.id, status: "rejected" });
        continue;
      }

      const key = `voucher:${code}`;
      const voucher = await redis.hgetall(key);
      if (!voucher || !voucher.plan) {
        results.push({ id: it.id, status: "rejected" });
        continue;
      }

      const nowMs = Date.now();
      const first = await redis.hsetnx(key, "claimedBy", it.id);
      if (first) {
        await redis.hset(key, { claimedAt: String(nowMs) });
      } else {
        const owner = await redis.hget(key, "claimedBy");
        if (owner !== it.id) {
          results.push({ id: it.id, status: "rejected" });
          continue;
        }
      }

      const claimedAt = Number(first ? nowMs : await redis.hget(key, "claimedAt")) || nowMs;
      const days = Number(voucher.days) || 30;
      results.push({
        id: it.id,
        status: "verified",
        plan: String(voucher.plan),
        cohort: String(voucher.cohort || ""),
        expiresAt: new Date(claimedAt + days * DAY_MS).toISOString(),
      });
    }

    return res.status(200).json({ results });
  } catch (err) {
    console.error("sync failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
