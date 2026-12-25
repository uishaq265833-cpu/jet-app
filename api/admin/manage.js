// api/admin/manage.js (Vercel serverless function)
// School settings (cohort plan, mock rules, reminder text), the students dashboard, and reminder keys.
import { Redis } from "@upstash/redis";
import { createHash, generateKeyPairSync, timingSafeEqual } from "node:crypto";
import { sanitizePlan } from "../../src/study/plan.js";
import { sanitizeMockSettings } from "../../src/study/mock.js";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const sha = (s) => createHash("sha256").update(String(s)).digest();
const sameSecret = (a, b) => timingSafeEqual(sha(a), sha(b));
const avg = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);

export function sanitizeSchool(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const c = r.cohort && typeof r.cohort === "object" ? r.cohort : {};
  const msg = r.reminder && typeof r.reminder.message === "string" ? r.reminder.message.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 140) : "";
  return {
    cohort: { plan: sanitizePlan(c.plan), allowCustom: c.allowCustom !== false },
    mock: sanitizeMockSettings(r.mock),
    reminder: { message: msg || "Time for today's JET task. Open the app to see it." },
  };
}

export function summarise(rec, now) {
  const topics = Object.values(rec.topics || {});
  const mocks = Object.values(rec.mocks || {});
  const passedMocks = mocks.filter((m) => m.p);
  return {
    id: String(rec.id || ""),
    name: rec.name,
    updatedAt: rec.updatedAt,
    lastActive: rec.lastActive,
    inactiveDays: rec.lastActive ? Math.max(0, Math.floor((now - Date.parse(rec.lastActive)) / 86400000)) : null,
    subjects: rec.subjects || [],
    plan: rec.plan,
    custom: Boolean(rec.plan && rec.plan.custom),
    tokens: rec.tokens,
    streak: rec.streak,
    topicsDone: topics.filter((t) => t.done).length,
    diagAvg: avg(topics.filter((t) => t.d !== null).map((t) => t.d)),
    masteryAvg: avg(topics.filter((t) => t.a > 0).map((t) => t.m)),
    mocksPassed: passedMocks.length,
    mockBest: mocks.reduce((m, x) => Math.max(m, x.b), 0),
    attemptsToPass: avg(passedMocks.map((m) => m.a)),
    acc: rec.acc || {},
    pacing: rec.pacing,
    review: rec.review,
    skewDays: rec.skewDays || 0,
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST." });
  }
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 8) return res.status(500).json({ error: "ADMIN_PASSWORD is not set on the server (use at least 8 characters)." });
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

    if (body.action === "config_get") {
      const subs = (await redis.hgetall("push:subs")) || {};
      return res.status(200).json({
        school: sanitizeSchool(await redis.get("config:school")),
        push: { subscribers: Object.keys(subs).length, keysSet: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY), cronSet: Boolean(process.env.CRON_SECRET) },
      });
    }
    if (body.action === "config_set") {
      const school = sanitizeSchool(body.school);
      await redis.set("config:school", school);
      return res.status(200).json({ school });
    }

    if (body.action === "students") {
      const index = (await redis.hgetall("students:index")) || {};
      const codes = Object.keys(index).sort((a, b) => Number(index[b]) - Number(index[a])).slice(0, 300);
      const now = Date.now();
      const students = [];
      const weak = {};
      for (let i = 0; i < codes.length; i += 50) {
        const recs = await redis.mget(...codes.slice(i, i + 50).map((c) => `student:${c}`));
        recs.forEach((r) => {
          if (!r || typeof r !== "object") return;
          students.push(summarise(r, now));
          Object.keys(r.weak || {}).forEach((id) => {
            const w = weak[id] || (weak[id] = { topicId: id, title: (r.topics && r.topics[id] && r.topics[id].t) || id, subject: (r.topics && r.topics[id] && r.topics[id].s) || "", cards: 0, students: 0 });
            w.cards += r.weak[id];
            w.students += 1;
          });
        });
      }
      return res.status(200).json({ students, weak: Object.values(weak).sort((a, b) => b.cards - a.cards).slice(0, 10), total: Object.keys(index).length });
    }

    if (body.action === "vapid_generate") {
      const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
      const pub = publicKey.export({ format: "jwk" });
      const priv = privateKey.export({ format: "jwk" });
      const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, "base64url"), Buffer.from(pub.y, "base64url")]);
      return res.status(200).json({ publicKey: raw.toString("base64url"), privateKey: priv.d });
    }

    return res.status(400).json({ error: "Unknown action." });
  } catch (err) {
    console.error("admin manage failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
