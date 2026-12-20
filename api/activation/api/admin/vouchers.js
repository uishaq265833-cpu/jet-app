// api/admin/vouchers.js (Vercel serverless function)
// Admin tools: create, list and delete vouchers. Needs ADMIN_PASSWORD in Vercel.
import { Redis } from "@upstash/redis";
import { createHash, timingSafeEqual } from "node:crypto";
import { makeVoucher, validateVoucher } from "../../src/gateStorage.js";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const sha = (s) => createHash("sha256").update(String(s)).digest();
const sameSecret = (a, b) => timingSafeEqual(sha(a), sha(b));
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
const CODE_RE = /^JET-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST." });
  }

  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 8) {
    return res.status(500).json({ error: "ADMIN_PASSWORD is not set on the server (use at least 8 characters)." });
  }

  try {
    // Block repeated wrong guesses: 8 tries per 15 minutes per address.
    const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
    const failKey = `admin:fail:${ip}`;
    const fails = Number(await redis.get(failKey)) || 0;
    if (fails >= 8) return res.status(429).json({ error: "Too many wrong attempts. Wait 15 minutes." });

    if (!sameSecret(req.headers["x-admin-key"] || "", expected)) {
      await redis.incr(failKey);
      await redis.expire(failKey, 900);
      return res.status(401).json({ error: "Wrong password." });
    }
    if (fails > 0) await redis.del(failKey);

    const body = req.body && typeof req.body === "object" ? req.body : {};

    if (body.action === "check") {
      return res.status(200).json({ ok: true });
    }

    if (body.action === "create") {
      const plan = ["S", "P", "C"].includes(body.plan) ? body.plan : "S";
      const count = clamp(parseInt(body.count, 10) || 1, 1, 200);
      const tokenIdx = clamp(parseInt(body.tokenIdx, 10) || 0, 0, 4);
      const dayIdx = clamp(parseInt(body.dayIdx, 10) || 0, 0, 5);
      const codes = [];
      let attempts = 0;
      while (codes.length < count && attempts < count * 5) {
        attempts += 1;
        const code = makeVoucher({ plan, tokenIdx, dayIdx });
        const v = validateVoucher(code);
        if (!v.ok) continue;
        const key = `voucher:${code}`;
        const made = await redis.hsetnx(key, "plan", v.grant.plan); // 0 means the code already exists
        if (!made) continue;
        await redis.hset(key, {
          cohort: v.grant.cohort,
          days: String(v.grant.days),
          tokens: String(v.grant.tokens),
          createdAt: String(Date.now()),
        });
        codes.push(code);
      }
      return res.status(200).json({ codes, plan: codes.length ? validateVoucher(codes[0]).grant : null });
    }

    if (body.action === "list") {
      let cursor = "0";
      const keys = [];
      do {
        const [next, batch] = await redis.scan(cursor, { match: "voucher:*", count: 500 });
        cursor = String(next);
        keys.push(...batch);
      } while (cursor !== "0" && keys.length < 2000);

      const shown = keys.slice(0, 500);
      const pipe = redis.pipeline();
      shown.forEach((k) => pipe.hgetall(k));
      const data = shown.length ? await pipe.exec() : [];
      const rows = shown
        .map((k, i) => {
          const h = data[i] || {};
          return {
            code: k.replace("voucher:", ""),
            plan: String(h.plan || ""),
            days: Number(h.days) || 0,
            tokens: Number(h.tokens) || 0,
            claimed: Boolean(h.claimedBy),
            createdAt: Number(h.createdAt) || 0,
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      const claimed = rows.filter((r) => r.claimed).length;
      return res.status(200).json({ total: keys.length, claimed, unused: rows.length - claimed, rows: rows.slice(0, 300) });
    }

    if (body.action === "delete") {
      const code = String(body.code || "").toUpperCase().trim();
      if (!CODE_RE.test(code)) return res.status(400).json({ error: "That is not a valid code." });
      const deleted = await redis.del(`voucher:${code}`);
      return res.status(200).json({ deleted });
    }

    return res.status(400).json({ error: "Unknown action." });
  } catch (err) {
    console.error("admin failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
