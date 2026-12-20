// gateStorage.js
// Safe state, voucher validation and date helpers for the JET Activation Gate.
// No network calls live here. Network is only used by the explicit Sync action.

export const GATE_KEY = "jet.gate.v1";
export const SCHEMA_VERSION = 1;

const MAX_QUEUE = 100;
const MAX_USED = 200;

/* Safe localStorage (falls back to memory if storage is blocked/full) */

const memoryStore = {};

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (_) {
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch (_) {
    memoryStore[key] = value;
    return false;
  }
}

function safeRemove(key) {
  delete memoryStore[key];
  try {
    window.localStorage.removeItem(key);
  } catch (_) {
    /* ignore */
  }
}

/* Dates */

/** Returns epoch ms or null. Never throws, never returns NaN. */
export function parseDate(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || value.trim() === "") return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

const pad2 = (n) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" in device local time, or "--" if the clock value is invalid. */
export function todayString(nowMs) {
  if (typeof nowMs !== "number" || !Number.isFinite(nowMs)) return "--";
  const d = new Date(nowMs);
  if (Number.isNaN(d.getTime())) return "--";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Remaining time split into parts. Invalid input gives all zeros. */
export function countdownParts(targetMs, nowMs) {
  const zero = { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };
  if (
    typeof targetMs !== "number" || !Number.isFinite(targetMs) ||
    typeof nowMs !== "number" || !Number.isFinite(nowMs)
  ) {
    return zero;
  }
  const diff = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalMs: diff,
  };
}

export function formatCountdown(p) {
  const x = p || { days: 0, hours: 0, minutes: 0, seconds: 0 };
  return `${x.days} days ${x.hours} hours ${x.minutes} minutes ${x.seconds} seconds`;
}

export function formatDateTime(iso) {
  const t = parseDate(iso);
  if (t === null) return "Never";
  try {
    return new Date(t).toLocaleString(undefined, {
      year: "numeric", month: "short", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  } catch (_) {
    return new Date(t).toISOString();
  }
}

/* Offline voucher format
  Format:  JET-XXXX-XXXX-XXXX   (12 body characters)
    char 1      plan code        (S, P, C)
    char 2      token grant      (index in alphabet % TOKEN_STEPS.length)
    char 3      validity days    (index in alphabet % DAY_STEPS.length)
    chars 4-11  serial
    char 12     checksum of chars 1-11
  This only proves a code is well formed. It is NOT secure.
  The server must re-verify every queued code on Sync. */

export const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 31 chars, no I, L, O, 0, 1
const PLAN_MAP = {
  S: { plan: "Standard", cohort: "JET Standard" },
  P: { plan: "Premium", cohort: "JET Premium" },
  C: { plan: "Cohort Intensive", cohort: "JET Cohort Intensive" },
};
const TOKEN_STEPS = [10, 20, 30, 50, 100];
const DAY_STEPS = [30, 60, 90, 120, 180, 365];

const idx = (ch) => ALPHABET.indexOf(ch);

function checksumChar(body11) {
  let sum = 0;
  for (let i = 0; i < body11.length; i += 1) sum += idx(body11[i]) * (i + 1);
  return ALPHABET[sum % ALPHABET.length];
}

/** Normalise user input: uppercase, trim, strip spaces and dashes. */
export function normalizeCode(raw) {
  return String(raw == null ? "" : raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Returns { ok:true, code, grant:{tokens,days,plan,cohort} } or { ok:false, error }. */
export function validateVoucher(raw) {
  const flat = normalizeCode(raw);
  if (!flat) return { ok: false, error: "Enter your activation code first." };
  if (!flat.startsWith("JET") || flat.length !== 15) {
    return { ok: false, error: "Codes look like JET-XXXX-XXXX-XXXX. Check the code on your voucher." };
  }
  const body = flat.slice(3);
  for (const ch of body) {
    if (idx(ch) === -1) {
      return { ok: false, error: "This code has a character we do not use (the letters I, L, O and numbers 0, 1 are never in codes). Check and retype." };
    }
  }
  if (checksumChar(body.slice(0, 11)) !== body[11]) {
    return { ok: false, error: "This code is not valid. Check for a typing mistake." };
  }
  const planInfo = PLAN_MAP[body[0]];
  if (!planInfo) return { ok: false, error: "This code is not recognised for any JET plan." };
  return {
    ok: true,
    code: `JET-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`,
    grant: {
      tokens: TOKEN_STEPS[idx(body[1]) % TOKEN_STEPS.length],
      days: DAY_STEPS[idx(body[2]) % DAY_STEPS.length],
      plan: planInfo.plan,
      cohort: planInfo.cohort,
    },
  };
}

/** Developer helper: generate a valid test voucher. */
export function makeVoucher({ plan = "S", tokenIdx = 0, dayIdx = 0, serial } = {}) {
  let s = serial;
  if (!s) {
    s = "";
    for (let i = 0; i < 8; i += 1) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  const body11 = `${plan}${ALPHABET[tokenIdx % ALPHABET.length]}${ALPHABET[dayIdx % ALPHABET.length]}${s}`.slice(0, 11);
  const body = body11 + checksumChar(body11);
  return `JET-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

/* State schema, hydration and persistence */

export function defaultGateState() {
  return {
    version: SCHEMA_VERSION,
    tokens: 0,
    locked: false,
    activation: null,
    queue: [],
    usedCodes: [],
    lastSyncAttemptAt: null,
    lastSyncAt: null,
    lastSyncError: null,
  };
}

const isStr = (v) => typeof v === "string";
const cleanIso = (v) => (parseDate(v) === null ? null : v);

function sanitizeActivation(a) {
  if (!a || typeof a !== "object" || !isStr(a.code) || a.code === "") return null;
  return {
    code: a.code,
    activatedAt: cleanIso(a.activatedAt),
    expiresAt: cleanIso(a.expiresAt),
    plan: isStr(a.plan) ? a.plan : "",
    cohort: isStr(a.cohort) ? a.cohort : "",
    verified: a.verified === true,
  };
}

/** Rebuilds a safe state from anything, so corrupt data can never break rendering. */
export function sanitizeState(raw) {
  const base = defaultGateState();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const tokens = Number(raw.tokens);
  base.tokens = Number.isFinite(tokens) && tokens > 0 ? Math.floor(tokens) : 0;
  base.locked = raw.locked === true;
  base.activation = sanitizeActivation(raw.activation);
  base.queue = (Array.isArray(raw.queue) ? raw.queue : [])
    .filter((q) => q && typeof q === "object" && isStr(q.id) && isStr(q.code))
    .map((q) => ({
      id: q.id,
      code: q.code,
      createdAt: cleanIso(q.createdAt),
      tokensGranted: Number.isFinite(Number(q.tokensGranted)) ? Math.max(0, Math.floor(Number(q.tokensGranted))) : 0,
      status: "pending",
    }))
    .slice(-MAX_QUEUE);
  base.usedCodes = (Array.isArray(raw.usedCodes) ? raw.usedCodes : []).filter(isStr).slice(-MAX_USED);
  base.lastSyncAttemptAt = cleanIso(raw.lastSyncAttemptAt);
  base.lastSyncAt = cleanIso(raw.lastSyncAt);
  base.lastSyncError = isStr(raw.lastSyncError) ? raw.lastSyncError : null;
  return base;
}

export function loadGateState() {
  try {
    const text = safeGet(GATE_KEY);
    if (!text) return defaultGateState();
    return sanitizeState(JSON.parse(text));
  } catch (_) {
    return defaultGateState();
  }
}

/** Returns true if persisted to localStorage, false if only kept in memory. */
export function saveGateState(state) {
  try {
    return safeSet(GATE_KEY, JSON.stringify(sanitizeState(state)));
  } catch (_) {
    return false;
  }
}

export function resetGateState() {
  safeRemove(GATE_KEY);
}
