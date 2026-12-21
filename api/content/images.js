// api/content/images.js (Vercel serverless function)
// Sends lesson pictures to a verified student's phone, a few at a time.
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const CODE_RE = /^JET-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const ID_RE = /^img-[a-f0-9]{8,16}$/;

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

    const ids = (Array.isArray(body.ids) ? body.ids : []).filter((id) => typeof id === "string" && ID_RE.test(id)).slice(0, 4);
    const images = {};
    for (const id of ids) {
      const data = await redis.get(`img:${id}`);
      if (typeof data === "string") images[id] = data;
    }
    return res.status(200).json({ images });
  } catch (err) {
    console.error("content images failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
