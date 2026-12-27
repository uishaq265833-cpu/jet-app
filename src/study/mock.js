// mock.js - general mock exams (unlimited retakes, one token per mock) and reward tokens.
export const MOCKS_KEY = "jet.mocks.v1";
export const COMPULSORY_NAME = "English Language";
// JAMB layout: English 60 questions, each other subject 40, 2 hours for the whole paper.
export const DEFAULT_MOCK = { perSubject: 40, englishQuestions: 60, minutes: 120, passPct: 90 };

export function sanitizeMockSettings(raw) {
  const out = { ...DEFAULT_MOCK };
  if (!raw || typeof raw !== "object") return out;
  const per = Math.round(Number(raw.perSubject));
  const eng = Math.round(Number(raw.englishQuestions));
  const min = Math.round(Number(raw.minutes));
  const pass = Math.round(Number(raw.passPct));
  if (per >= 1 && per <= 100) out.perSubject = per;
  if (eng >= 1 && eng <= 100) out.englishQuestions = eng;
  if (min >= 0 && min <= 300) out.minutes = min;
  if (pass >= 1 && pass <= 100) out.passPct = pass;
  return out;
}

export const defaultMocks = () => ({ version: 1, mocks: {} });
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function sanitizeMocks(raw) {
  const out = defaultMocks();
  if (!raw || typeof raw !== "object" || !raw.mocks || typeof raw.mocks !== "object") return out;
  Object.keys(raw.mocks).slice(0, 400).forEach((k) => {
    const m = raw.mocks[k];
    if (!m || typeof m !== "object" || !/^\d{1,3}$/.test(k)) return;
    const attempts = (Array.isArray(m.attempts) ? m.attempts : [])
      .filter((a) => a && typeof a === "object")
      .map((a) => {
        const total = Math.max(0, Math.floor(num(a.total)));
        const score = Math.min(total, Math.max(0, Math.floor(num(a.score))));
        return { score, total, pct: total ? Math.round((score / total) * 100) : 0, secs: Math.max(0, Math.floor(num(a.secs))), at: typeof a.at === "string" ? a.at : null };
      })
      .slice(-50);
    out.mocks[k] = { attempts, best: attempts.reduce((b, a) => Math.max(b, a.pct), 0), passed: m.passed === true };
  });
  return out;
}

export function loadMocks() {
  try {
    const t = window.localStorage.getItem(MOCKS_KEY);
    return t ? sanitizeMocks(JSON.parse(t)) : defaultMocks();
  } catch (_) {
    return defaultMocks();
  }
}
export function saveMocks(m) {
  try {
    window.localStorage.setItem(MOCKS_KEY, JSON.stringify(sanitizeMocks(m)));
    return true;
  } catch (_) {
    return false;
  }
}

/** Logs every attempt. The pass is recorded once and is never undone. */
export function recordMock(state, n, r, passPct) {
  const s = sanitizeMocks(state);
  const cur = s.mocks[n] || { attempts: [], best: 0, passed: false };
  const attempts = [...cur.attempts, { score: r.score, total: r.total, pct: r.pct, secs: r.secs, at: r.at }].slice(-50);
  s.mocks[n] = { attempts, best: Math.max(cur.best, r.pct), passed: cur.passed || r.pct >= passPct };
  return sanitizeMocks(s);
}

/* ---------- picking the questions (same questions every time for the same mock) ---------- */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, seed) {
  const a = list.slice();
  const r = rng(seed);
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * English gets its own number of questions, the other subjects share another.
 * Questions come first from the topics scheduled before this mock. If there are not enough,
 * the rest of that subject's questions fill the gap, so the paper keeps its full size.
 */
export function mockQuestions(schedule, mockDay, topics, subjects, settings) {
  const earlier = new Set(schedule.days.filter((d) => d.type === "work" && d.n < mockDay.n).flatMap((d) => d.topicIds));
  const out = [];
  subjects.forEach((subject, si) => {
    const count = subject === COMPULSORY_NAME ? settings.englishQuestions : settings.perSubject;
    const bank = (t) =>
      [...(Array.isArray(t.diagnostic) ? t.diagnostic : []), ...(Array.isArray(t.mastery) ? t.mastery : [])].map((q) => ({
        ...q,
        id: `${t.id}:${q.id}`,
        _origId: q.id,
        _topicId: t.id,
        _topicTitle: t.title,
        _subject: subject,
      }));
    const own = topics.filter((t) => t.subject === subject);
    const first = own.filter((t) => earlier.has(t.id)).flatMap(bank);
    const rest = own.filter((t) => !earlier.has(t.id)).flatMap(bank);
    const seed = mockDay.mock * 7919 + si * 104729;
    [...shuffle(first, seed), ...shuffle(rest, seed + 1)].slice(0, count).forEach((q) => out.push(q));
  });
  return out;
}

/** Reward tokens come from progress, so a repeat pass can never count twice. */
export function tokensEarned(progress, mocks, review) {
  let n = 0;
  Object.values((progress && progress.topics) || {}).forEach((t) => {
    if (t.diag && t.diag.done) n += 1;
    if (t.mastery && t.mastery.passed) n += 1;
  });
  Object.values((mocks && mocks.mocks) || {}).forEach((m) => {
    if (m.passed) n += 1;
  });
  return n + Math.max(0, Math.floor(num(review && review.clears)));
}
