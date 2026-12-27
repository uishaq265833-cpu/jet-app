// cloud.js - student name, progress report, leaderboard, school settings and reminders.
// The network is used only when the student taps a button. Everything else works offline.
import { loadGateState } from "../gateStorage.js";
import { TOPICS, loadStudy } from "./data.js";
import { loadProgress, topicComplete } from "./progress.js";
import { loadMocks, tokensEarned } from "./mock.js";
import { loadReview } from "./review.js";
import { addDays, dateKey, dayNumber, loadPlan, savePlan } from "./plan.js";
import { runtime } from "./runtime.js";

export const CLOUD_KEY = "jet.cloud.v1";
const empty = () => ({ name: "", config: null, board: null, lastSyncAt: null, lastHash: "", serverTime: null, skewDays: 0 });

export function loadCloud() {
  try {
    const t = window.localStorage.getItem(CLOUD_KEY);
    const o = t ? JSON.parse(t) : null;
    return o && typeof o === "object" && !Array.isArray(o) ? { ...empty(), ...o } : empty();
  } catch (_) {
    return empty();
  }
}
export function saveCloud(c) {
  try {
    window.localStorage.setItem(CLOUD_KEY, JSON.stringify(c));
    return true;
  } catch (_) {
    return false;
  }
}
export const cleanName = (s) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 24);
export function setName(name) {
  const c = { ...loadCloud(), name: cleanName(name) };
  saveCloud(c);
  return c;
}

function streakOf(stamps, today) {
  const days = new Set(stamps.map((s) => (Number.isFinite(Date.parse(s)) ? dateKey(new Date(Date.parse(s))) : null)).filter(Boolean));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n += 1;
    d = addDays(d, -1);
  }
  return n;
}

/** Everything a teacher needs to see, built from what is saved on this phone. */
export function buildReport(now = new Date()) {
  const study = loadStudy();
  const progress = loadProgress();
  const mocks = loadMocks();
  const review = loadReview();
  const plan = loadPlan();
  const cloud = loadCloud();
  const code = (loadGateState().activation || {}).code || "";
  const today = dateKey(now);
  const topics = {};
  const stamps = [];
  const accAcc = {};
  let secs = 0;
  let qs = 0;
  TOPICS.forEach((t) => {
    const tp = progress.topics[t.id];
    if (!tp) return;
    const m = tp.mastery;
    if (tp.diag) {
      stamps.push(tp.diag.at);
      secs += tp.diag.secs || 0;
      qs += tp.diag.total || 0;
    }
    m.attempts.forEach((a) => {
      stamps.push(a.at);
      secs += a.secs;
      qs += a.total;
    });
    topics[t.id] = { s: t.subject, t: t.title, d: tp.diag ? tp.diag.pct : null, sec: Object.keys(tp.sections).length, m: m.best, a: m.attempts.length, p: m.passed, done: topicComplete(t, progress) };
    const parts = [];
    if (tp.diag) parts.push(tp.diag.pct);
    if (m.attempts.length) parts.push(m.best);
    if (parts.length) {
      const a = accAcc[t.subject] || (accAcc[t.subject] = { sum: 0, n: 0 });
      a.sum += parts.reduce((x, y) => x + y, 0) / parts.length;
      a.n += 1;
    }
  });
  const mockOut = {};
  Object.keys(mocks.mocks).forEach((k) => {
    const m = mocks.mocks[k];
    mockOut[k] = { b: m.best, a: m.attempts.length, p: m.passed };
    m.attempts.forEach((a) => {
      stamps.push(a.at);
      secs += a.secs;
      qs += a.total;
    });
  });
  const weakAll = {};
  const cards = Object.values(review.cards);
  cards.filter((c) => c.status === "active").forEach((c) => (weakAll[c.topicId] = (weakAll[c.topicId] || 0) + 1));
  const weak = {};
  Object.entries(weakAll).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([k, v]) => (weak[k] = v));
  const acc = {};
  Object.keys(accAcc).forEach((k) => (acc[k] = Math.round(accAcc[k].sum / accAcc[k].n)));
  const cohort = cloud.config && cloud.config.cohort && cloud.config.cohort.plan;
  const times = stamps.map((s) => Date.parse(s)).filter(Number.isFinite);
  return {
    name: cloud.name || (code ? `Student ${code.slice(-4)}` : "Student"),
    subjects: study.subjects,
    tokens: tokensEarned(progress, mocks, review),
    streak: streakOf(stamps, today),
    lastActive: times.length ? new Date(Math.max(...times)).toISOString() : null,
    deviceTime: now.toISOString(),
    pacing: qs ? Math.round(secs / qs) : 0,
    plan: plan ? { s: plan.startDate, d: plan.days, day: dayNumber(plan, today), custom: Boolean(cohort && (cohort.startDate !== plan.startDate || cohort.days !== plan.days)) } : null,
    topics,
    mocks: mockOut,
    acc,
    review: { active: cards.filter((c) => c.status === "active").length, mastered: cards.filter((c) => c.status === "mastered").length, clears: review.clears },
    weak,
  };
}

export function reportHash(report) {
  const { deviceTime, ...stable } = report; // eslint-disable-line no-unused-vars
  const s = JSON.stringify(stable);
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return String(h);
}
export const hasUnsyncedChanges = () => reportHash(buildReport()) !== loadCloud().lastHash;

/** The school's plan is applied here. If students may not change it, it replaces theirs. */
export function applyCohort(config) {
  const c = config && config.cohort;
  if (!c || !c.plan) return false;
  const mine = loadPlan();
  if (!c.allowCustom || !mine) {
    if (!mine || mine.startDate !== c.plan.startDate || mine.days !== c.plan.days) {
      savePlan(c.plan);
      return true;
    }
  }
  return false;
}
export function planLocked() {
  const c = loadCloud().config;
  return Boolean(c && c.cohort && c.cohort.plan && c.cohort.allowCustom === false);
}
/** Lesson settings from the content download plus the school's mock rules. */
export function setRuntimeSettings(contentSettings) {
  const cfg = loadCloud().config;
  runtime.settings = { ...(contentSettings || {}), mock: cfg && cfg.mock ? cfg.mock : contentSettings && contentSettings.mock ? contentSettings.mock : undefined };
}

async function post(f, url, payload) {
  const res = await f(url, { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(payload) });
  let data = {};
  try {
    data = await res.json();
  } catch (_) {
    /* ignore */
  }
  if (!res.ok) {
    if (res.status === 403) throw new Error("Your code is not verified yet. Open Activation and tap Sync first.");
    throw new Error(data.error || `Server error ${res.status}.`);
  }
  return data;
}

export async function syncCloud(fetchImpl) {
  const f = fetchImpl || ((...a) => fetch(...a));
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("You are offline. Your progress is saved on this phone. Tap Sync progress again when you have internet.");
  }
  const code = (loadGateState().activation || {}).code;
  if (!code) throw new Error("Activate with your code first.");
  const report = buildReport();
  const data = await post(f, "/api/report", { code, report });
  const next = {
    ...loadCloud(),
    config: data.config || null,
    board: data.board || null,
    lastSyncAt: new Date().toISOString(),
    lastHash: reportHash(report),
    serverTime: data.serverTime || null,
    skewDays: data.serverTime ? Math.round((Date.parse(report.deviceTime) - Date.parse(data.serverTime)) / 86400000) : 0,
  };
  saveCloud(next);
  if (applyCohort(next.config)) {
    // The school's plan just replaced the student's, so send a fresh report to keep the teacher's view right.
    const again = buildReport();
    await post(f, "/api/report", { code, report: again });
    next.lastHash = reportHash(again);
    saveCloud(next);
  }
  return next;
}

/* ---------- reminders (web push) ---------- */

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function reminderStatus() {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  try {
    const reg = await swReady();
    return (await reg.pushManager.getSubscription()) ? "on" : "off";
  } catch (_) {
    return "off";
  }
}

const swReady = () =>
  Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error("The app is still getting ready. Open it again in a moment and retry.")), 6000)),
  ]);

function keyBytes(s) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function enableReminders(fetchImpl) {
  const f = fetchImpl || ((...a) => fetch(...a));
  if (!pushSupported()) throw new Error("This browser cannot show reminders. On iPhone, add JET to your Home Screen first.");
  const code = (loadGateState().activation || {}).code;
  if (!code) throw new Error("Activate with your code first.");
  let pub = (loadCloud().config || {}).vapidPublic;
  if (!pub) {
    try {
      await syncCloud(f); // fetches the reminder key from the server
    } catch (_) {
      /* the message below explains */
    }
    pub = (loadCloud().config || {}).vapidPublic;
  }
  if (!pub) throw new Error("Reminders are not set up on the server yet. Ask your teacher to finish the reminder setup, then try again.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications were not allowed. You can allow them in your browser settings.");
  const reg = await swReady();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pub) });
  await post(f, "/api/push", { code, subscription: sub.toJSON() });
  return "on";
}

export async function disableReminders(fetchImpl) {
  const f = fetchImpl || ((...a) => fetch(...a));
  const code = (loadGateState().activation || {}).code;
  try {
    const reg = await swReady();
    const sub = await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch (_) {
    /* ignore */
  }
  if (code) await post(f, "/api/push", { code, unsubscribe: true });
  return "off";
}
