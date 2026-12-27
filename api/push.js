// api/push.js (Vercel serverless function)
// POST: a verified student turns reminders on or off.
// GET: sends the daily reminder to everyone who turned it on (Vercel cron, or the admin's "send test" button).
import { Redis } from "@upstash/redis";
import { createHash, timingSafeEqual } from "node:crypto";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const CODE_RE = /^JET-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const sha = (x) => createHash("sha256").update(String(x)).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));

function cleanSub(sub) {
  if (!sub || typeof sub !== "object" || typeof sub.endpoint !== "string" || !/^https:\/\//.test(sub.endpoint) || sub.endpoint.length > 600) return null;
  const k = sub.keys;
  if (!k || typeof k.p256dh !== "string" || typeof k.auth !== "string" || k.p256dh.length > 200 || k.auth.length > 100) return null;
  return { endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "POST") {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const code = String(body.code || "").toUpperCase().trim();
      if (!CODE_RE.test(code)) return res.status(403).json({ error: "Not verified." });
      const voucher = await redis.hgetall(`voucher:${code}`);
      if (!voucher || !voucher.plan || !voucher.claimedBy) return res.status(403).json({ error: "Not verified." });
      if (body.unsubscribe === true) {
        await redis.hdel("push:subs", code);
        return res.status(200).json({ ok: true, on: false });
      }
      const sub = cleanSub(body.subscription);
      if (!sub) return res.status(400).json({ error: "That reminder request was not valid." });
      await redis.hset("push:subs", { [code]: sub });
      return res.status(200).json({ ok: true, on: true });
    }

    if (req.method === "GET") {
      const auth = String(req.headers.authorization || "");
      const cron = process.env.CRON_SECRET;
      const admin = process.env.ADMIN_PASSWORD;
      const okCron = cron && same(auth, `Bearer ${cron}`);
      const okAdmin = admin && admin.length >= 8 && same(req.headers["x-admin-key"] || "", admin);
      if (!okCron && !okAdmin) return res.status(401).json({ error: "Not allowed." });
      const pub = String(process.env.VAPID_PUBLIC_KEY || "").trim();
      const priv = String(process.env.VAPID_PRIVATE_KEY || "").trim();
      if (!pub || !priv) return res.status(500).json({ error: "VAPID keys are not set in Vercel yet. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, then redeploy." });
      let subject = String(process.env.VAPID_SUBJECT || "").trim() || "mailto:admin@example.com";
      if (!/^(mailto:|https?:\/\/)/i.test(subject) && subject.includes("@")) subject = `mailto:${subject}`;
      const webpush = (await import("web-push")).default;
      try {
        webpush.setVapidDetails(subject, pub, priv);
      } catch (e) {
        return res.status(500).json({ error: `Reminder setup problem: ${e.message}. Check VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT in Vercel. The two keys must come from the same Create reminder keys click.` });
      }
      const school = await redis.get("config:school");
      const message = (school && school.reminder && school.reminder.message) || "Time for today's JET task. Open the app to see it.";
      const payload = JSON.stringify({ title: "JET reminder", body: message, url: "/#/home" });
      const subs = (await redis.hgetall("push:subs")) || {};
      const entries = Object.entries(subs);
      if (entries.length === 0) return res.status(409).json({ error: "No phone has turned reminders on yet. On a student phone open Account and reminders, then tap Turn reminders on." });
      let sent = 0;
      let removed = 0;
      let failed = 0;
      let firstError = "";
      for (let i = 0; i < entries.length; i += 20) {
        const batch = entries.slice(i, i + 20);
        const results = await Promise.allSettled(batch.map(([, sub]) => webpush.sendNotification(sub, payload)));
        for (let j = 0; j < results.length; j += 1) {
          if (results[j].status === "fulfilled") sent += 1;
          else if ([404, 410].includes(results[j].reason && results[j].reason.statusCode)) {
            await redis.hdel("push:subs", batch[j][0]);
            removed += 1;
          } else {
            failed += 1;
            if (!firstError) firstError = String((results[j].reason && results[j].reason.message) || "unknown error");
          }
        }
      }
      if (sent === 0 && failed > 0) return res.status(500).json({ error: `Could not send any reminder: ${firstError}. This usually means the public and private keys do not match, so create new keys once, put both in Vercel, redeploy, and ask students to turn reminders off and on.` });
      return res.status(200).json({ sent, removed, failed, total: entries.length });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Not allowed." });
  } catch (err) {
    console.error("push failed", err);
    return res.status(500).json({ error: "Server error. Try again." });
  }
}
