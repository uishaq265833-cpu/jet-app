// api/admin/content.js (Vercel serverless function)
// Admin tools for lessons: save, list, read, delete topics, upload images, and timer/feedback defaults.
import { Redis } from "@upstash/redis";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { parseTopic, sanitizeSettings } from "../../src/study/parseTopic.js";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const sha = (s) => createHash("sha256").update(String(s)).digest();
const sameSecret = (a, b) => timingSafeEqual(sha(a), sha(b));
const ID_RE = /^[a-z0-9-]{3,60}$/;
const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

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

    if (body.action === "check") return res.status(200).json({ ok: true });

    if (body.action === "settings_get") {
      return res.status(200).json({ settings: sanitizeSettings(await redis.get("config:defaults")) });
    }
    if (body.action === "settings_set") {
      const settings = sanitizeSettings(body.settings);
      await redis.set("config:defaults", settings);
      return res.status(200).json({ settings });
    }

    if (body.action === "image_upload") {
      const data = String(body.dataUrl || "");
      if (data.length > 700000 || !IMAGE_RE.test(data)) {
        return res.status(400).json({ error: "That image is not allowed. Use a JPG, PNG or WebP picture under about 500 KB." });
      }
      const id = `img-${randomBytes(4).toString("hex")}`;
      await redis.set(`img:${id}`, data);
      await redis.hset("images:index", { [id]: data.length });
      return res.status(200).json({ id });
    }

    if (body.action === "save") {
      const text = typeof body.text === "string" ? body.text : "";
      const parsed = parseTopic(text);
      if (!parsed.ok) {
        return res.status(400).json({ error: "Fix the problems in the text first.", errors: parsed.errors, warnings: parsed.warnings });
      }
      const t = parsed.topic;
      const imageIds = new Set();
      t.sections.forEach((s) => s.blocks.forEach((b) => b.type === "image" && imageIds.add(b.imageId)));
      for (const id of imageIds) {
        const exists = await redis.exists(`img:${id}`);
        if (!exists) {
          return res.status(400).json({ error: `Image ${id} was not found. Upload it again with Add image.`, errors: [{ line: 0, msg: `Image ${id} was not found.` }], warnings: parsed.warnings });
        }
      }
      const rev = await redis.incr("content:rev");
      const now = Date.now();
      const meta = {
        subject: t.subject,
        order: t.order,
        title: t.title,
        sections: t.sections.length,
        diagnostic: t.diagnostic.length,
        mastery: t.mastery.length,
        rev,
        updatedAt: now,
      };
      await redis.set(`topic:${t.id}`, { ...t, rev, updatedAt: now });
      await redis.set(`topicsrc:${t.id}`, text);
      await redis.hset("topics:index", { [t.id]: rev });
      await redis.hset("topics:meta", { [t.id]: meta });
      await redis.hdel("topics:deleted", t.id);
      return res.status(200).json({ id: t.id, rev, counts: parsed.counts, warnings: parsed.warnings });
    }

    if (body.action === "list") {
      const meta = (await redis.hgetall("topics:meta")) || {};
      const rows = Object.keys(meta)
        .map((id) => ({ id, ...meta[id] }))
        .sort((a, b) => String(a.subject).localeCompare(String(b.subject)) || a.order - b.order);
      return res.status(200).json({ topics: rows });
    }

    if (body.action === "get") {
      const id = String(body.id || "");
      if (!ID_RE.test(id)) return res.status(400).json({ error: "Bad topic id." });
      const text = await redis.get(`topicsrc:${id}`);
      if (typeof text !== "string") return res.status(404).json({ error: "That topic has no saved text." });
      return res.status(200).json({ id, text });
    }

    if (body.action === "delete") {
      const id = String(body.id || "");
      if (!ID_RE.test(id)) return res.status(400).json({ error: "Bad topic id." });
      const rev = await redis.incr("content:rev");
      await redis.del(`topic:${id}`);
      await redis.del(`topicsrc:${id}`);
      await redis.hdel("topics:index", id);
      await redis.hdel("topics:meta", id);
      await redis.hset("topics:deleted", { [id]: rev });
      return res.status(200).json({ deleted: id });
    }

    return res.status(400).json({ error: "Unknown action." });
  } catch (err) {
    console.error("admin content failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
