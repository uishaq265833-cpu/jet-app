// parseTopic.js - turns pasted topic text into a topic object.
// Shared by the admin page (live check) and the server (real check before saving).
import { ALL_SUBJECTS, COMPULSORY } from "./data.js";

export const DEFAULT_SETTINGS = { timer: { mode: "question", seconds: 60, onEnd: "warn" }, feedback: "after" };

const SUBJECTS = [COMPULSORY, ...ALL_SUBJECTS];
const KEYWORDS = new Set([
  "SUBJECT", "TOPIC", "ID", "TIMER", "FEEDBACK", "DIAGNOSTIC", "MASTERY", "DEFINITION", "NOTE",
  "COMPARE", "REMEMBER", "TRAP", "FORMULA", "FACTS", "DIAGRAM", "SVG", "IMG", "CHECK", "Q", "EXPLAIN",
]);
const KEY_RE = /^([A-Z]+)\s*:\s*(.*)$/;
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** "off" | "set 50" | "question 60 auto" | "question 60 warn" */
export function parseTimer(value) {
  const v = String(value || "").trim().toLowerCase();
  if (v === "off") return { mode: "off" };
  let m = v.match(/^set\s+(\d+)$/);
  if (m) {
    const minutes = Number(m[1]);
    return minutes >= 1 && minutes <= 300 ? { mode: "set", minutes } : null;
  }
  m = v.match(/^question\s+(\d+)(?:\s+(auto|warn))?$/);
  if (m) {
    const seconds = Number(m[1]);
    return seconds >= 5 && seconds <= 600 ? { mode: "question", seconds, onEnd: m[2] || "warn" } : null;
  }
  return null;
}

export function sanitizeSettings(raw) {
  const out = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  if (!raw || typeof raw !== "object") return out;
  const t = raw.timer;
  if (t && typeof t === "object") {
    if (t.mode === "off") out.timer = { mode: "off" };
    else if (t.mode === "set") {
      const m = Math.round(Number(t.minutes));
      out.timer = { mode: "set", minutes: m >= 1 && m <= 300 ? m : 50 };
    } else if (t.mode === "question") {
      const s = Math.round(Number(t.seconds));
      out.timer = { mode: "question", seconds: s >= 5 && s <= 600 ? s : 60, onEnd: t.onEnd === "auto" ? "auto" : "warn" };
    }
  }
  if (raw.feedback === "instant" || raw.feedback === "after") out.feedback = raw.feedback;
  return out;
}

export function parseTopic(input) {
  const errors = [];
  const warnings = [];
  const err = (line, msg) => errors.push({ line, msg });
  const text = String(input == null ? "" : input).replace(/\r\n?/g, "\n");
  if (text.length > 400000) {
    return { ok: false, errors: [{ line: 0, msg: "This text is too long. Split it into smaller topics." }], warnings, topic: null };
  }
  const lines = text.split("\n");

  const head = { subject: "", title: "", order: null, id: "", timer: null, feedback: null };
  const topic = { diagnostic: [], sections: [], mastery: [] };
  let part = "header"; // header | diagnostic | summary | mastery
  let section = null;
  let qTarget = null;
  let curQ = null;
  let inCheck = false;
  let curFacts = null;
  let lastBlock = null;
  let para = [];
  let svgMode = null;

  const flushPara = () => {
    if (para.length && section) {
      section.blocks.push({ type: "text", text: para.join(" ") });
      lastBlock = null;
    }
    para = [];
  };
  const finishQuestion = () => {
    if (!curQ) return;
    const q = curQ;
    curQ = null;
    if (!q.q) err(q.line, "Question has no text.");
    else if (q.options.length < 2) err(q.line, "Question needs at least 2 options (A) and B)).");
    else if (q.answer < 0) err(q.line, "Mark the correct option with * at the end of it.");
    else if (q.multi) err(q.line, "More than one option is marked with *. Mark only one.");
    else if (qTarget) qTarget.push({ q: q.q, options: q.options, answer: q.answer, explain: q.explain });
  };
  const endCheck = () => {
    finishQuestion();
    qTarget = null;
    inCheck = false;
  };
  const closeSection = () => {
    flushPara();
    endCheck();
    curFacts = null;
    if (!section) return;
    if (!section.blocks.length) err(section.line, `Section "${section.title}" is empty.`);
    section.blocks.forEach((b) => {
      if (b.type === "diagram" && !b.svg) err(section.line, `A DIAGRAM: in "${section.title}" needs an SVG: line.`);
      if (b.type === "facts" && !b.items.length) err(section.line, `A FACTS: list in "${section.title}" has no "- Title | text" lines.`);
      if (b.type === "check" && !b.questions.length) err(section.line, `A CHECK: in "${section.title}" has no questions.`);
    });
  };
  const finishSvg = (n) => {
    const raw = svgMode.parts.join("\n").trim();
    const b = svgMode.block;
    svgMode = null;
    if (!/^<svg[\s>]/i.test(raw) || !/<\/svg>\s*$/i.test(raw)) err(n, "SVG: must start with <svg and end with </svg>.");
    else if (raw.length > 60000) err(n, "This SVG is too big (over 60,000 characters).");
    else if (/<script/i.test(raw) || /\son[a-z]+\s*=/i.test(raw)) err(n, "This SVG contains scripts or event handlers, which are not allowed.");
    else b.svg = raw;
  };
  const needSection = (n, key) => {
    if (part !== "summary" || !section) {
      err(n, `${key}: must be inside a ## section.`);
      return false;
    }
    return true;
  };
  const side = (s) => {
    const k = s.indexOf("|");
    if (k < 1) return null;
    const title = s.slice(0, k).trim();
    const body = s.slice(k + 1).trim();
    return title && body ? { title, text: body } : null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const n = i + 1;
    const line = lines[i].trim();

    if (svgMode) {
      svgMode.parts.push(line);
      if (/<\/svg>/i.test(line)) finishSvg(n);
      continue;
    }
    if (line === "") {
      flushPara();
      curFacts = null;
      continue;
    }
    if (line.startsWith("## ")) {
      const title = line.slice(3).trim();
      if (!title) err(n, "Section heading is empty.");
      closeSection();
      part = "summary";
      section = { id: `s${topic.sections.length + 1}`, title: title || "Untitled", blocks: [], line: n };
      topic.sections.push(section);
      lastBlock = null;
      continue;
    }
    if (curFacts && line.startsWith("- ")) {
      const k = line.slice(2).indexOf("|");
      const title = k > 0 ? line.slice(2, 2 + k).trim() : "";
      const body = k > 0 ? line.slice(2 + k + 1).trim() : "";
      if (!title || !body) err(n, "Fact lines look like: - Title | text");
      else curFacts.items.push({ title, text: body });
      continue;
    }

    const km = KEY_RE.exec(line);
    if (km && KEYWORDS.has(km[1])) {
      const key = km[1];
      const val = km[2].trim();
      switch (key) {
        case "SUBJECT":
        case "TOPIC":
        case "ID":
        case "TIMER":
        case "FEEDBACK": {
          if (part !== "header") {
            err(n, `${key}: must be at the top, before the questions and sections.`);
            break;
          }
          if (key === "SUBJECT") {
            const lower = val.toLowerCase();
            const found = SUBJECTS.find((s) => s.toLowerCase() === lower) || (lower === "english" ? COMPULSORY : null);
            if (!found) err(n, `Unknown subject "${val}". Use one of: ${SUBJECTS.join(", ")}.`);
            else head.subject = found;
          } else if (key === "TOPIC") {
            const k = val.indexOf("|");
            const num = k > 0 ? Number(val.slice(0, k).trim()) : NaN;
            const title = k > 0 ? val.slice(k + 1).trim() : "";
            if (!Number.isInteger(num) || num < 1 || num > 999 || !title) err(n, "TOPIC: looks like TOPIC: 2 | Excretion (a number, then the title).");
            else {
              head.order = num;
              head.title = title;
            }
          } else if (key === "ID") {
            if (!/^[a-z0-9-]{3,60}$/.test(val)) err(n, "ID: may only use lowercase letters, numbers and dashes (3 to 60 characters).");
            else head.id = val;
          } else if (key === "TIMER") {
            const t = parseTimer(val);
            if (!t) err(n, "TIMER: use off, set 50 (minutes), question 60 auto or question 60 warn (seconds).");
            else head.timer = t;
          } else {
            const f = val.toLowerCase();
            if (f !== "instant" && f !== "after") err(n, "FEEDBACK: use instant or after.");
            else head.feedback = f;
          }
          break;
        }
        case "DIAGNOSTIC":
        case "MASTERY":
          closeSection();
          section = null;
          part = key.toLowerCase();
          qTarget = key === "DIAGNOSTIC" ? topic.diagnostic : topic.mastery;
          break;
        case "DEFINITION":
          if (!needSection(n, key)) break;
          endCheck();
          flushPara();
          curFacts = null;
          if (!val) err(n, "DEFINITION: needs text.");
          else {
            lastBlock = { type: "definition", text: val };
            section.blocks.push(lastBlock);
          }
          break;
        case "NOTE":
          if (!needSection(n, key)) break;
          if (para.length || !lastBlock || lastBlock.type !== "definition" || lastBlock.note) err(n, "NOTE: must come right after a DEFINITION: line.");
          else if (!val) err(n, "NOTE: needs text.");
          else lastBlock.note = val;
          break;
        case "COMPARE": {
          if (!needSection(n, key)) break;
          endCheck();
          flushPara();
          curFacts = null;
          const halves = val.split("||").map((s) => s.trim());
          const a = halves.length === 2 ? side(halves[0]) : null;
          const b = halves.length === 2 ? side(halves[1]) : null;
          if (!a || !b) err(n, "COMPARE: looks like COMPARE: Name | text || Name | text");
          else section.blocks.push({ type: "compare", left: a, right: b });
          lastBlock = null;
          break;
        }
        case "REMEMBER":
        case "TRAP":
        case "FORMULA":
          if (!needSection(n, key)) break;
          endCheck();
          flushPara();
          curFacts = null;
          if (!val) err(n, `${key}: needs text.`);
          else section.blocks.push({ type: "remember", label: key, text: val });
          lastBlock = null;
          break;
        case "FACTS":
          if (!needSection(n, key)) break;
          endCheck();
          flushPara();
          curFacts = { type: "facts", title: val, items: [] };
          section.blocks.push(curFacts);
          lastBlock = null;
          break;
        case "DIAGRAM": {
          if (!needSection(n, key)) break;
          endCheck();
          flushPara();
          curFacts = null;
          const k = val.indexOf("|");
          const title = (k >= 0 ? val.slice(0, k) : val).trim();
          const caption = k >= 0 ? val.slice(k + 1).trim() : "";
          lastBlock = { type: "diagram", title, caption, svg: "" };
          section.blocks.push(lastBlock);
          break;
        }
        case "IMG": {
          if (!needSection(n, key)) break;
          endCheck();
          flushPara();
          curFacts = null;
          const k = val.indexOf("|");
          const imageId = (k >= 0 ? val.slice(0, k) : val).trim();
          const caption = k >= 0 ? val.slice(k + 1).trim() : "";
          if (!/^img-[a-f0-9]{8,16}$/.test(imageId)) err(n, "IMG: looks like IMG: img-1a2b3c4d | caption. Use the Add image button to get the id.");
          else section.blocks.push({ type: "image", imageId, caption });
          lastBlock = null;
          break;
        }
        case "SVG": {
          if (!lastBlock || lastBlock.type !== "diagram" || lastBlock.svg || para.length) {
            err(n, "SVG: must come right after a DIAGRAM: line.");
            break;
          }
          svgMode = { block: lastBlock, parts: [val] };
          if (/<\/svg>/i.test(val)) finishSvg(n);
          break;
        }
        case "CHECK":
          if (!needSection(n, key)) break;
          endCheck();
          flushPara();
          curFacts = null;
          {
            const b = { type: "check", questions: [] };
            section.blocks.push(b);
            qTarget = b.questions;
            inCheck = true;
          }
          lastBlock = null;
          break;
        case "Q":
          if (!qTarget) {
            err(n, part === "summary" ? "Q: must come after CHECK: inside a section." : "Q: must be inside DIAGNOSTIC:, MASTERY: or a CHECK:.");
            break;
          }
          finishQuestion();
          curQ = { line: n, q: val, options: [], answer: -1, multi: false, explain: "" };
          break;
        case "EXPLAIN":
          if (!curQ) err(n, "EXPLAIN: must come after a question.");
          else curQ.explain = val;
          break;
        default:
          break;
      }
      continue;
    }

    const om = /^([A-E])\)\s*(.*)$/.exec(line);
    if (curQ && om) {
      let t = om[2].trim();
      let correct = false;
      if (t.endsWith("*")) {
        correct = true;
        t = t.slice(0, -1).trim();
      }
      if (om[1].charCodeAt(0) - 65 !== curQ.options.length) err(n, "Options must go in order: A), B), C), D).");
      else if (!t) err(n, `Option ${om[1]}) has no text.`);
      else {
        curQ.options.push(t);
        if (correct) {
          if (curQ.answer >= 0) curQ.multi = true;
          else curQ.answer = curQ.options.length - 1;
        }
      }
      continue;
    }
    if (curQ) {
      err(n, "This line is not part of the question. Options look like: A) text. Keep EXPLAIN: on one line.");
      continue;
    }
    if (part === "summary" && section && !inCheck) {
      para.push(line);
      continue;
    }
    if (part === "summary" && inCheck) {
      err(n, "Text after CHECK: must start with a keyword or a new ## section.");
      continue;
    }
    err(n, "This line is outside any part. Put it under DIAGNOSTIC:, a ## section or MASTERY:.");
  }

  if (svgMode) err(lines.length, "The SVG: was never closed with </svg>.");
  closeSection();
  finishQuestion();

  if (!head.subject) err(0, "SUBJECT: line is missing at the top.");
  if (head.order === null) err(0, "TOPIC: line is missing. Use TOPIC: 2 | Excretion");
  if (!topic.diagnostic.length && !topic.sections.length && !topic.mastery.length) err(0, "There is nothing to save yet: add DIAGNOSTIC:, a ## section or MASTERY:.");

  if (topic.diagnostic.length && topic.diagnostic.length !== 50) warnings.push(`Diagnostic has ${topic.diagnostic.length} questions (you planned 50).`);
  if (topic.mastery.length && topic.mastery.length !== 50) warnings.push(`Mastery has ${topic.mastery.length} questions (you planned 50).`);
  if (!topic.diagnostic.length) warnings.push("No diagnostic questions yet.");
  if (!topic.sections.length) warnings.push("No summary sections yet.");
  if (!topic.mastery.length) warnings.push("No mastery questions yet.");

  if (errors.length) return { ok: false, errors, warnings, topic: null };

  const settings = {};
  if (head.timer) settings.timer = head.timer;
  if (head.feedback) settings.feedback = head.feedback;
  const out = {
    id: head.id || `${slug(head.subject)}-${slug(head.title)}`,
    subject: head.subject,
    order: head.order,
    title: head.title,
    settings,
    sections: topic.sections.map((s) => ({ id: s.id, title: s.title, blocks: s.blocks })),
    diagnostic: topic.diagnostic.map((q, i) => ({ id: `d${i + 1}`, ...q })),
    mastery: topic.mastery.map((q, i) => ({ id: `m${i + 1}`, ...q })),
  };
  return {
    ok: true,
    errors,
    warnings,
    topic: out,
    counts: { diagnostic: out.diagnostic.length, sections: out.sections.length, mastery: out.mastery.length },
  };
}

export const EXAMPLE_TOPIC = `SUBJECT: Biology
TOPIC: 3 | Respiration
TIMER: question 60 warn
FEEDBACK: after

DIAGNOSTIC:
Q: Respiration releases energy from
A) glucose *
B) water
C) minerals
EXPLAIN: Glucose is broken down to release energy.

## What is respiration?
Respiration is the process that releases **energy** from food in every living cell.
DEFINITION: Respiration is the breakdown of food substances to release energy.
NOTE: It happens in all living cells, all the time.
REMEMBER: Breathing and respiration are not the same thing.
FACTS: Two types of respiration
- Aerobic | Uses oxygen and releases a lot of energy.
- Anaerobic | Does not use oxygen and releases little energy.
CHECK:
Q: Which type of respiration uses oxygen?
A) Aerobic *
B) Anaerobic
EXPLAIN: Aerobic means with oxygen.

MASTERY:
Q: The main gas used in aerobic respiration is
A) oxygen *
B) nitrogen
C) helium
EXPLAIN: Oxygen is needed to break down glucose fully.
`;
