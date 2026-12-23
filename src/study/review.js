// review.js - "Did You Know" cards: missed questions come back on a fixed schedule until cleared. No AI.
import { addDays } from "./plan.js";

export const REVIEW_KEY = "jet.review.v1";
export const INTERVALS = [0, 1, 3, 7, 14]; // days until a card returns, by box
const MAX_CARDS = 500;

export const defaultReview = () => ({ version: 1, cards: {}, clears: 0, lastClear: "" });
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

export function sanitizeReview(raw) {
  const out = defaultReview();
  if (!raw || typeof raw !== "object") return out;
  const cards = raw.cards && typeof raw.cards === "object" && !Array.isArray(raw.cards) ? raw.cards : {};
  Object.keys(cards).slice(0, MAX_CARDS).forEach((k) => {
    const c = cards[k];
    if (!c || typeof c !== "object" || !Array.isArray(c.options) || c.options.length < 2) return;
    const options = c.options.filter((o) => typeof o === "string").slice(0, 5).map((o) => o.slice(0, 400));
    const correct = Math.floor(Number(c.correct));
    if (!(correct >= 0 && correct < options.length)) return;
    const chosen = c.chosen === null || c.chosen === undefined ? null : Math.floor(Number(c.chosen));
    out.cards[k] = {
      key: k,
      topicId: str(c.topicId, 80),
      topic: str(c.topic, 120),
      subject: str(c.subject, 60),
      q: str(c.q, 800),
      options,
      correct,
      chosen: chosen !== null && chosen >= 0 && chosen < options.length ? chosen : null,
      explain: str(c.explain, 1000),
      misses: Math.max(1, Math.floor(Number(c.misses)) || 1),
      box: Math.min(INTERVALS.length - 1, Math.max(0, Math.floor(Number(c.box)) || 0)),
      due: /^\d{4}-\d{2}-\d{2}$/.test(c.due) ? c.due : "1970-01-01",
      status: c.status === "mastered" ? "mastered" : "active",
      lastAt: str(c.lastAt, 40),
    };
  });
  out.clears = Math.max(0, Math.floor(Number(raw.clears)) || 0);
  out.lastClear = /^\d{4}-\d{2}-\d{2}$/.test(raw.lastClear) ? raw.lastClear : "";
  return out;
}

export function loadReview() {
  try {
    const t = window.localStorage.getItem(REVIEW_KEY);
    return t ? sanitizeReview(JSON.parse(t)) : defaultReview();
  } catch (_) {
    return defaultReview();
  }
}
export function saveReview(r) {
  try {
    window.localStorage.setItem(REVIEW_KEY, JSON.stringify(sanitizeReview(r)));
    return true;
  } catch (_) {
    return false;
  }
}

/** Keeps a snapshot of each missed question. A repeat miss sends the card back to the start. */
export function addMissed(state, topic, questions, missed, today) {
  const s = sanitizeReview(state);
  (missed || []).forEach((m) => {
    const q = questions.find((x) => x.id === m.id);
    if (!q) return;
    const topicId = q._topicId || topic.id;
    const key = `${topicId}:${q._origId || q.id}`;
    const old = s.cards[key];
    s.cards[key] = {
      key,
      topicId,
      topic: q._topicTitle || topic.title,
      subject: q._subject || topic.subject,
      q: q.q,
      options: q.options,
      correct: q.answer,
      chosen: m.chosen,
      explain: q.explain || "",
      misses: old ? old.misses + 1 : 1,
      box: 0,
      due: today,
      status: "active",
      lastAt: new Date().toISOString(),
    };
  });
  const keys = Object.keys(s.cards);
  if (keys.length > MAX_CARDS) {
    keys
      .sort((a, b) => (s.cards[a].status === "mastered" ? 0 : 1) - (s.cards[b].status === "mastered" ? 0 : 1) || s.cards[a].lastAt.localeCompare(s.cards[b].lastAt))
      .slice(0, keys.length - MAX_CARDS)
      .forEach((k) => delete s.cards[k]);
  }
  return sanitizeReview(s);
}

/** Cards due today or earlier, most-missed first. */
export function dueCards(state, today) {
  return Object.values(state.cards)
    .filter((c) => c.status === "active" && c.due <= today)
    .sort((a, b) => b.misses - a.misses || a.due.localeCompare(b.due) || a.key.localeCompare(b.key));
}

export function gradeCard(state, key, knewIt, today) {
  const s = sanitizeReview(state);
  const c = s.cards[key];
  if (!c) return s;
  if (knewIt) {
    c.box = Math.min(c.box + 1, INTERVALS.length - 1);
    c.due = addDays(today, INTERVALS[c.box]);
  } else {
    c.box = 0;
    c.due = today;
  }
  return sanitizeReview(s);
}
export function masterCard(state, key) {
  const s = sanitizeReview(state);
  if (s.cards[key]) s.cards[key].status = "mastered";
  return s;
}
export function clearCard(state, key) {
  const s = sanitizeReview(state);
  delete s.cards[key];
  return s;
}
/** Clearing the queue earns one token per day. */
export function recordClear(state, today) {
  const s = sanitizeReview(state);
  if (s.lastClear !== today) {
    s.clears += 1;
    s.lastClear = today;
  }
  return s;
}
