// plan.js - study plan: start date, number of days, automatic split of topics, calendar states, links.
import { playableTopics, topicComplete } from "./progress.js";

export const PLAN_KEY = "jet.plan.v1";
export const MIN_DAYS = 3;
export const MAX_DAYS = 365;

export const extraRoutes = {
  plan: "#/home/plan",
  calendar: "#/home/calendar",
  review: "#/home/review",
  mock: (n) => `#/home/mock/${n}`,
};

export function parseExtraRoute(hash) {
  const h = String(hash || "");
  if (h === extraRoutes.plan) return { view: "plan" };
  if (h === extraRoutes.calendar) return { view: "calendar" };
  if (h === extraRoutes.review) return { view: "review" };
  const m = /^#\/home\/mock\/(\d{1,3})$/.exec(h);
  return m ? { view: "mock", mock: Number(m[1]) } : null;
}

/* ---------- dates (all in the phone's local time) ---------- */

const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseKey(k) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}

export function addDays(key, n) {
  const d = parseKey(key);
  if (!d) return "";
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function diffDays(a, b) {
  const x = parseKey(a);
  const y = parseKey(b);
  if (!x || !y) return 0;
  const ms = Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.round(ms / 86400000);
}

export function fmtDate(key) {
  const d = parseKey(key);
  if (!d) return "--";
  try {
    return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  } catch (_) {
    return key;
  }
}

/* ---------- the plan ---------- */

export function sanitizePlan(raw) {
  if (!raw || typeof raw !== "object") return null;
  const days = Math.round(Number(raw.days));
  if (!parseKey(raw.startDate) || !Number.isFinite(days) || days < MIN_DAYS || days > MAX_DAYS) return null;
  return { startDate: raw.startDate, days };
}

export function loadPlan() {
  try {
    const text = window.localStorage.getItem(PLAN_KEY);
    return text ? sanitizePlan(JSON.parse(text)) : null;
  } catch (_) {
    return null;
  }
}

export function savePlan(plan) {
  try {
    if (!plan) window.localStorage.removeItem(PLAN_KEY);
    else window.localStorage.setItem(PLAN_KEY, JSON.stringify(sanitizePlan(plan)));
    return true;
  } catch (_) {
    return false;
  }
}

export const endDate = (plan) => addDays(plan.startDate, plan.days - 1);
/** 1 on the start date. 0 or less before it. Above the number of days after it ends. */
export const dayNumber = (plan, today) => diffDays(plan.startDate, today) + 1;
/** Every 3rd day is a mock day, and so is the last day. */
export const isMockDay = (n, days) => n % 3 === 0 || n === days;

/**
 * Spreads the topics of the student's subjects evenly over the study days.
 * Subjects take turns, so each subject's topics stay in their own order.
 */
export function buildSchedule(plan, topics, subjects) {
  const days = [];
  const work = [];
  let mocks = 0;
  for (let n = 1; n <= plan.days; n += 1) {
    const mock = isMockDay(n, plan.days);
    const day = { n, date: addDays(plan.startDate, n - 1), type: mock ? "mock" : "work", topicIds: [], mock: mock ? ++mocks : 0 };
    days.push(day);
    if (!mock) work.push(day);
  }
  const lists = subjects.map((s) => playableTopics(s, topics));
  const seq = [];
  for (let i = 0; lists.some((l) => i < l.length); i += 1) lists.forEach((l) => i < l.length && seq.push(l[i].id));
  if (work.length) {
    const base = Math.floor(seq.length / work.length);
    const extra = seq.length % work.length;
    let k = 0;
    work.forEach((d, i) => {
      const c = base + (i < extra ? 1 : 0);
      d.topicIds = seq.slice(k, k + c);
      k += c;
    });
  }
  return { days, endDate: endDate(plan), totalTopics: seq.length, workDays: work.length, mocks };
}

/** A topic is closed until its day arrives. A topic that is not in the plan is never date-locked. */
export function topicOpenDate(schedule, topicId) {
  const d = schedule && schedule.days.find((x) => x.topicIds.includes(topicId));
  return d ? d.date : null;
}
export function topicDateOpen(schedule, topicId, today) {
  const date = topicOpenDate(schedule, topicId);
  return date === null || date <= today;
}

export function dayDone(day, ctx) {
  if (day.type === "mock") {
    const m = ctx.mocks && ctx.mocks.mocks && ctx.mocks.mocks[day.mock];
    return Boolean(m && m.passed);
  }
  return day.topicIds.every((id) => {
    const t = ctx.topicsById[id];
    return t ? topicComplete(t, ctx.progress) : true;
  });
}

/** completed | today | missed | upcoming */
export function dayStatus(day, today, ctx) {
  if (day.date > today) return "upcoming";
  if (dayDone(day, ctx)) return "completed";
  return day.date === today ? "today" : "missed";
}
