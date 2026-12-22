// progress.js - saved study progress, unlock rules, quiz scoring and page links. No network.
import { sanitizeSettings } from "./parseTopic.js";

export const PROGRESS_KEY = "jet.progress.v2";
export const PASS_MARK = 80;

const enc = encodeURIComponent;
export const routes = {
  home: "#/home",
  subjects: "#/home/subjects",
  account: "#/home/account",
  hub: (subject) => `#/home/s/${enc(subject)}`,
  topic: (id) => `#/home/t/${enc(id)}`,
  diag: (id) => `#/home/t/${enc(id)}/diag`,
  section: (id, sid) => `#/home/t/${enc(id)}/sec/${enc(sid)}`,
  mastery: (id) => `#/home/t/${enc(id)}/mastery`,
};

export function parseStudyRoute(hash) {
  const h = String(hash || "");
  if (!h.startsWith("#/home")) return { view: "home" };
  const dec = (s) => {
    try {
      return decodeURIComponent(s || "");
    } catch (_) {
      return "";
    }
  };
  const p = h.slice(7).split("/").filter(Boolean);
  if (p[0] === "subjects") return { view: "subjects" };
  if (p[0] === "account") return { view: "account" };
  if (p[0] === "s" && p[1]) return { view: "hub", subject: dec(p[1]) };
  if (p[0] === "t" && p[1]) {
    const topicId = dec(p[1]);
    if (p[2] === "diag") return { view: "diag", topicId };
    if (p[2] === "mastery") return { view: "mastery", topicId };
    if (p[2] === "sec" && p[3]) return { view: "section", topicId, sectionId: dec(p[3]) };
    return { view: "topic", topicId };
  }
  return { view: "home" };
}

/* ---------- saved progress ---------- */

export const defaultProgress = () => ({ version: 2, topics: {} });
const emptyTopic = () => ({ diag: null, sections: {}, mastery: { attempts: [], best: 0, passed: false } });
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function cleanAttempt(a) {
  if (!a || typeof a !== "object") return null;
  const total = Math.max(0, Math.floor(num(a.total)));
  const score = Math.min(total, Math.max(0, Math.floor(num(a.score))));
  return {
    score,
    total,
    pct: total ? Math.round((score / total) * 100) : 0,
    secs: Math.max(0, Math.floor(num(a.secs))),
    at: typeof a.at === "string" ? a.at : null,
  };
}

export function sanitizeProgress(raw) {
  const out = defaultProgress();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const topics = raw.topics && typeof raw.topics === "object" && !Array.isArray(raw.topics) ? raw.topics : {};
  Object.keys(topics).slice(0, 500).forEach((id) => {
    const t = topics[id];
    if (!t || typeof t !== "object") return;
    const sections = {};
    if (t.sections && typeof t.sections === "object") {
      Object.keys(t.sections).slice(0, 200).forEach((sid) => {
        if (t.sections[sid] === true) sections[sid] = true;
      });
    }
    const list = t.mastery && Array.isArray(t.mastery.attempts) ? t.mastery.attempts : [];
    const attempts = list.map(cleanAttempt).filter(Boolean).slice(-30);
    out.topics[id] = {
      diag: t.diag && t.diag.done === true ? { done: true, ...cleanAttempt(t.diag) } : null,
      sections,
      mastery: {
        attempts,
        best: attempts.reduce((m, a) => Math.max(m, a.pct), 0),
        passed: Boolean(t.mastery && t.mastery.passed === true),
      },
    };
  });
  return out;
}

export function loadProgress() {
  try {
    const text = window.localStorage.getItem(PROGRESS_KEY);
    return text ? sanitizeProgress(JSON.parse(text)) : defaultProgress();
  } catch (_) {
    return defaultProgress();
  }
}

export function saveProgress(p) {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(sanitizeProgress(p)));
    return true;
  } catch (_) {
    return false;
  }
}

const touch = (p, id, fn) => {
  const s = sanitizeProgress(p);
  s.topics[id] = fn(s.topics[id] || emptyTopic());
  return s;
};
export const recordDiagnostic = (p, id, r) =>
  touch(p, id, (t) => ({ ...t, diag: { done: true, score: r.score, total: r.total, pct: r.pct, secs: r.secs, at: r.at } }));
export const recordSection = (p, id, sid) => touch(p, id, (t) => ({ ...t, sections: { ...t.sections, [sid]: true } }));
export const recordMastery = (p, id, r, passMark = PASS_MARK) =>
  touch(p, id, (t) => {
    const attempts = [...t.mastery.attempts, { score: r.score, total: r.total, pct: r.pct, secs: r.secs, at: r.at }].slice(-30);
    return { ...t, mastery: { attempts, best: Math.max(t.mastery.best, r.pct), passed: t.mastery.passed || r.pct >= passMark } };
  });

/* ---------- topic roadmap and unlock rules ---------- */

export function topicItems(topic) {
  const items = [];
  if (Array.isArray(topic.diagnostic) && topic.diagnostic.length) items.push({ key: "diag", kind: "diag", title: "Diagnostic quiz" });
  (Array.isArray(topic.sections) ? topic.sections : []).forEach((s) => items.push({ key: `s:${s.id}`, kind: "section", id: s.id, title: s.title }));
  if (Array.isArray(topic.mastery) && topic.mastery.length) items.push({ key: "mastery", kind: "mastery", title: "Mastery quiz" });
  return items;
}

const progressOf = (progress, id) => (progress && progress.topics && progress.topics[id]) || emptyTopic();

function itemDone(item, t) {
  if (item.kind === "diag") return Boolean(t.diag && t.diag.done);
  if (item.kind === "section") return t.sections[item.id] === true;
  return t.mastery.passed === true;
}

/** Each item opens only when the one before it is done. */
export function itemStates(topic, progress) {
  const t = progressOf(progress, topic.id);
  let prevDone = true;
  return topicItems(topic).map((item) => {
    const done = itemDone(item, t);
    const unlocked = prevDone;
    prevDone = done;
    return { item, done, unlocked };
  });
}

export function topicComplete(topic, progress) {
  const s = itemStates(topic, progress);
  return s.length > 0 && s.every((x) => x.done);
}

export function playableTopics(subject, topics) {
  return topics.filter((t) => t.subject === subject && topicItems(t).length > 0).sort((a, b) => a.order - b.order);
}

export function previousPlayable(topic, topics) {
  const list = playableTopics(topic.subject, topics);
  const i = list.findIndex((t) => t.id === topic.id);
  return i > 0 ? list[i - 1] : null;
}

/** The first topic is open. Each next topic opens when the one before it is fully done. */
export function topicUnlocked(topic, progress, topics) {
  const list = playableTopics(topic.subject, topics);
  const i = list.findIndex((t) => t.id === topic.id);
  if (i === -1) return false;
  if (i === 0) return true;
  return topicComplete(list[i - 1], progress);
}

export function itemRoute(topic, item) {
  if (item.kind === "diag") return routes.diag(topic.id);
  if (item.kind === "mastery") return routes.mastery(topic.id);
  return routes.section(topic.id, item.id);
}

export function nextRouteAfter(topic, key) {
  const items = topicItems(topic);
  const i = items.findIndex((x) => x.key === key);
  return i >= 0 && i < items.length - 1 ? itemRoute(topic, items[i + 1]) : routes.topic(topic.id);
}

/* ---------- quiz helpers ---------- */

/** A topic's own TIMER/FEEDBACK lines win. Otherwise the admin defaults are used. */
export function effectiveSettings(topic, defaults) {
  const d = sanitizeSettings(defaults);
  const o = (topic && topic.settings) || {};
  return {
    timer: o.timer ? sanitizeSettings({ timer: o.timer }).timer : d.timer,
    feedback: o.feedback === "instant" || o.feedback === "after" ? o.feedback : d.feedback,
  };
}

export function scoreQuiz(questions, answers) {
  let score = 0;
  const missed = [];
  questions.forEach((q, i) => {
    const a = answers[i];
    if (a === q.answer) score += 1;
    else missed.push({ id: q.id, chosen: a === null || a === undefined ? null : a });
  });
  const total = questions.length;
  return { score, total, pct: total ? Math.round((score / total) * 100) : 0, missed };
}

export function formatClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
}
