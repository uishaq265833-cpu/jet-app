// Quiz.jsx - mock-style quiz used for the diagnostic and the mastery quiz.
import React, { useEffect, useState } from "react";
import { Inline } from "./blocks.jsx";
import { formatClock, scoreQuiz } from "./progress.js";

export const QUIZ_CSS = `
.qz-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.qz-time{font-weight:700;font-variant-numeric:tabular-nums;color:#9cc0ff}
.qz-time.low{color:#ffb4b2}
.qz-pal{background:#111a2e;border:1px solid #25344f;border-radius:14px;padding:10px 14px}
.qz-pal summary{cursor:pointer;font-weight:600;color:#9aa8c4}
.qz-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:6px;margin-top:10px}
.qz-n{min-height:40px;border-radius:10px;border:1px solid #2c3b59;background:#1b2740;color:#e8edf8;font:inherit;font-weight:700;cursor:pointer}
.qz-n.done{background:#16306b;border-color:#4f8cff}
.qz-n.flag{border-color:#f0a93a;color:#f0c987}
.qz-n.cur{outline:2px solid #fff}
.qz-opt.sel{border-color:#4f8cff;background:#16306b}
.qz-warn{padding:10px 12px;border-radius:10px;background:#3a2a10;color:#f0c987;font-size:.9rem}
.qz-flag{min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid #2c3b59;background:#1b2740;color:#e8edf8;font:inherit;cursor:pointer}
.qz-flag.on{border-color:#f0a93a;color:#f0c987}
.qz-confirm{position:fixed;left:12px;right:12px;bottom:84px;z-index:12;max-width:576px;margin:0 auto;background:#16223a;border:1px solid #27467a;border-radius:14px;padding:14px}
.qz-score{font-size:2.4rem;font-weight:800;line-height:1.1}
.qz-badge{display:inline-block;padding:4px 12px;border-radius:999px;font-weight:700;font-size:.85rem}
.qz-badge.ok{background:#12351f;color:#7fe0ab}.qz-badge.no{background:#3a1717;color:#ffc9c7}
.qz-rev{border-top:1px solid #25344f;padding:10px 0}
.qz-rev summary{cursor:pointer;font-weight:600}
.qz-rev p{margin:6px 0 0;font-size:.92rem;color:#c7d1e6}
`;

function useNow(ms, active) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms, active]);
  return now;
}

function Results({ questions, result, passMark, onBack, onRetry }) {
  const passed = passMark ? result.pct >= passMark : null;
  const mins = Math.floor(result.secs / 60);
  return (
    <>
      <div className="sa-card">
        <div className="qz-score">{result.pct}%</div>
        <p className="sa-p" style={{ marginTop: 6 }}>{result.score} of {result.total} correct · time used {mins}m {result.secs % 60}s</p>
        {passed !== null && (
          <p style={{ margin: "8px 0" }}>
            <span className={`qz-badge ${passed ? "ok" : "no"}`}>{passed ? "Passed" : "Not passed yet"}</span>
            <span className="sa-sub"> Pass mark {passMark}%</span>
          </p>
        )}
        <div className="sa-row">
          <button type="button" className="sa-btn primary" style={{ flex: 1 }} onClick={onBack}>Back to topic</button>
          <button type="button" className="sa-btn" style={{ flex: 1 }} onClick={onRetry}>{passed === false ? "Try again" : "Retake"}</button>
        </div>
      </div>
      <div className="sa-card">
        <h2>Review your answers</h2>
        {questions.map((q, i) => {
          const a = result.answers[i];
          const right = a === q.answer;
          return (
            <details key={q.id || i} className="qz-rev" open={!right}>
              <summary>{right ? "✓" : a === null ? "–" : "✗"} {i + 1}. <Inline text={q.q} /></summary>
              <p>Your answer: {a === null ? "no answer" : `${"ABCDE"[a]}) ${q.options[a]}`}</p>
              <p>Correct answer: {"ABCDE"[q.answer]}) {q.options[q.answer]}</p>
              {q.explain && <p>{q.explain}</p>}
            </details>
          );
        })}
      </div>
    </>
  );
}

export default function Quiz({ questions, settings, passMark, onFinish, onBack, onRetry }) {
  const total = questions.length;
  const timer = settings.timer || { mode: "off" };
  const instant = settings.feedback === "instant";
  const [startedAt] = useState(Date.now);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState(() => Array(total).fill(null));
  const [flags, setFlags] = useState(() => Array(total).fill(false));
  const [times, setTimes] = useState(() => Array(total).fill(0));
  const [qStart, setQStart] = useState(Date.now);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(null);
  const now = useNow(500, !result);

  const spent = () => Date.now() - qStart;
  const go = (i) => {
    if (i === idx || i < 0 || i >= total) return;
    setTimes((t) => {
      const c = t.slice();
      c[idx] += spent();
      return c;
    });
    setIdx(i);
    setQStart(Date.now());
    setConfirm(false);
  };
  const submit = () => {
    if (result) return;
    const t = times.slice();
    t[idx] += spent();
    const r = {
      ...scoreQuiz(questions, answers),
      secs: Math.round((Date.now() - startedAt) / 1000),
      times: t.map((x) => Math.round(x / 1000)),
      answers,
      at: new Date().toISOString(),
    };
    setResult(r);
    setConfirm(false);
    onFinish(r);
  };

  const setRemain = timer.mode === "set" ? timer.minutes * 60000 - (now - startedAt) : null;
  const qRemain = timer.mode === "question" ? timer.seconds * 1000 - (now - qStart) : null;
  const setOver = setRemain !== null && setRemain <= 0;
  const qOver = qRemain !== null && qRemain <= 0;
  useEffect(() => {
    if (setOver && !result) submit();
  }, [setOver]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (qOver && timer.onEnd === "auto" && !result) {
      if (idx < total - 1) go(idx + 1);
      else submit();
    }
  }, [qOver, idx]); // eslint-disable-line react-hooks/exhaustive-deps

  if (result) {
    return <Results questions={questions} result={result} passMark={passMark} onBack={onBack} onRetry={onRetry} />;
  }

  const q = questions[idx];
  const answered = answers[idx] !== null;
  const locked = instant && answered;
  const doneCount = answers.filter((a) => a !== null).length;
  const flagCount = flags.filter(Boolean).length;
  const choose = (oi) => {
    if (locked) return;
    setAnswers((a) => {
      const c = a.slice();
      c[idx] = oi;
      return c;
    });
  };
  const toggleFlag = () =>
    setFlags((f) => {
      const c = f.slice();
      c[idx] = !c[idx];
      return c;
    });
  const askSubmit = () => (doneCount < total || flagCount > 0 ? setConfirm(true) : submit());

  let clock = null;
  if (timer.mode === "set") clock = <span className={`qz-time ${setRemain < 60000 ? "low" : ""}`}>Time left {formatClock(setRemain)}</span>;
  else if (timer.mode === "question") clock = <span className={`qz-time ${qRemain < 10000 ? "low" : ""}`}>This question {formatClock(qRemain)}</span>;
  else clock = <span className="qz-time">Time used {formatClock(now - startedAt)}</span>;

  return (
    <>
      <div className="qz-head">
        <span className="sa-sub">{doneCount} of {total} answered</span>
        {clock}
      </div>
      <details className="qz-pal">
        <summary>Question palette</summary>
        <div className="qz-grid">
          {questions.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Go to question ${i + 1}`}
              className={`qz-n ${answers[i] !== null ? "done" : ""} ${flags[i] ? "flag" : ""} ${i === idx ? "cur" : ""}`}
              onClick={() => go(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </details>
      <div className="sa-card sa-check">
        <div className="qz-head">
          <div className="sa-ql">QUESTION {idx + 1} OF {total}</div>
          <button type="button" className={`qz-flag ${flags[idx] ? "on" : ""}`} onClick={toggleFlag}>{flags[idx] ? "Flagged" : "Flag for review"}</button>
        </div>
        <div className="sa-qt" style={{ marginTop: 8 }}><Inline text={q.q} /></div>
        {q.options.map((o, oi) => {
          let cls = "sa-opt";
          if (locked && oi === q.answer) cls += " ok";
          else if (locked && oi === answers[idx]) cls += " bad";
          else if (answers[idx] === oi) cls += " qz-opt sel";
          return (
            <button type="button" key={oi} className={cls} disabled={locked} onClick={() => choose(oi)}>
              <span className="sa-let">{"ABCDE"[oi]}</span>
              <span>{o}</span>
            </button>
          );
        })}
        {locked && (
          <div className={`sa-exp ${answers[idx] === q.answer ? "ok" : "bad"}`}>
            {answers[idx] === q.answer ? "Correct. " : "Not quite. "}
            {q.explain || ""}
          </div>
        )}
        {qOver && timer.onEnd === "warn" && <div className="qz-warn" style={{ marginTop: 10 }}>Time is up for this question. You can still answer it.</div>}
      </div>
      {confirm && (
        <div className="qz-confirm" role="alertdialog">
          <b>Submit now?</b>
          <p className="sa-sub" style={{ margin: "4px 0 10px" }}>
            {total - doneCount > 0 ? `${total - doneCount} unanswered. ` : ""}
            {flagCount > 0 ? `${flagCount} flagged for review.` : ""}
          </p>
          <div className="sa-row" style={{ marginTop: 0 }}>
            <button type="button" className="sa-btn primary" style={{ flex: 1 }} onClick={submit}>Yes, submit</button>
            <button type="button" className="sa-btn" style={{ flex: 1 }} onClick={() => setConfirm(false)}>Keep going</button>
          </div>
        </div>
      )}
      <div className="sa-bar">
        <div className="sa-bar-in">
          <button type="button" className="sa-btn" disabled={idx === 0} onClick={() => go(idx - 1)} aria-label="Previous question">‹</button>
          <button type="button" className="sa-btn primary" style={{ flex: 1 }} onClick={askSubmit}>Submit</button>
          <button type="button" className="sa-btn" disabled={idx === total - 1} onClick={() => go(idx + 1)} aria-label="Next question">›</button>
        </div>
      </div>
    </>
  );
}
