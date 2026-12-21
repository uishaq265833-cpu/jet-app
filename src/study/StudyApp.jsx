// StudyApp.jsx - subject choice, topic list and lessons (Phase 1).
import React, { useEffect, useState } from "react";
import { loadGateState, parseDate } from "../gateStorage";
import {
  ALL_SUBJECTS,
  COMPULSORY,
  getTopic,
  hubLink,
  isTopicUnlocked,
  lessonLink,
  loadStudy,
  parseHash,
  previousTopic,
  saveStudy,
  splitBold,
  svgToSrc,
  topicsFor,
} from "./data";

/* ------------------------------ helpers ---------------------------- */

const go = (hash) => {
  window.location.hash = hash;
};

function gateAllows() {
  try {
    const g = loadGateState();
    const exp = parseDate(g.activation && g.activation.expiresAt);
    const expired = exp !== null && Date.now() >= exp;
    return !g.locked && g.tokens > 0 && !expired;
  } catch (_) {
    return false;
  }
}

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
}

function useStudy() {
  const [study, setStudy] = useState(loadStudy);
  useEffect(() => {
    saveStudy(study);
  }, [study]);
  return [study, setStudy];
}

/* ------------------------------ styles ----------------------------- */

const CSS = `
.sa{min-height:100dvh;background:#0b1220;color:#e8edf8;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:16px;line-height:1.6;padding:0 14px 120px;overflow-x:hidden}
.sa *{box-sizing:border-box}
.sa-wrap{max-width:600px;margin:0 auto;display:flex;flex-direction:column;gap:12px;min-width:0}
.sa-top{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:12px;background:#0b1220;padding:max(12px,env(safe-area-inset-top)) 0 12px;border-bottom:1px solid #1b2742}
.sa-back{color:#4f8cff;text-decoration:none;font-weight:600;white-space:nowrap}
.sa-title{font-size:1.15rem;font-weight:700;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sa-card{background:#111a2e;border:1px solid #25344f;border-radius:16px;padding:16px;min-width:0;overflow-wrap:anywhere}
.sa-card h2{margin:0 0 10px;font-size:1.25rem;line-height:1.3}
.sa-h3{margin:4px 0 10px;font-size:1.05rem}
.sa-p{margin:0 0 12px;color:#c7d1e6}
.sa-sub{margin:0;color:#9aa8c4;font-size:.9rem}
.sa-note{margin:6px 0 0;color:#9aa8c4;font-size:.92rem}
.sa-note.big{color:#e8edf8;font-size:1rem}
.sa-box{border-radius:14px;padding:14px;border:1px solid #27467a;background:#12213b;margin:0 0 12px}
.sa-box.rem{background:#0f2a1c;border-color:#245c41}
.sa-box.a{background:#12213b}.sa-box.b{background:#11261d;border-color:#245c41}
.sa-tag{font-size:.72rem;font-weight:700;letter-spacing:.12em;color:#7fb0ff;margin-bottom:6px}
.sa-box.rem .sa-tag,.sa-box.b .sa-tag{color:#5fd39b}
.sa-tag.blue{color:#7fb0ff}
.sa-big{font-weight:700;font-size:1.05rem}
.sa-compare{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 12px}
.sa-compare .sa-box{margin:0}
.sa-facts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 12px}
.sa-fact{background:#12213b;border-radius:14px;padding:12px;font-size:.92rem;line-height:1.45}
.sa-fact:nth-child(4n+2),.sa-fact:nth-child(4n+3){background:#11261d}
.sa-num{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;background:#1d3a9e;font-weight:700;font-size:.85rem;margin-bottom:6px}
.sa-fact b{display:block;margin-bottom:4px}
.sa-img{width:100%;height:auto;border-radius:12px;border:1px solid #25344f;display:block}
.sa-check{background:#161f35}
.sa-checkh{margin:0 0 8px;color:#7fb0ff;font-size:1.05rem}
.sa-q{margin-top:14px;padding-top:12px;border-top:1px solid #25344f}
.sa-q:first-of-type{border-top:0;padding-top:0;margin-top:6px}
.sa-ql{font-size:.72rem;letter-spacing:.1em;color:#9aa8c4;font-weight:700}
.sa-qt{font-weight:700;margin:4px 0 10px}
.sa-opt{display:flex;gap:12px;align-items:center;width:100%;text-align:left;margin:0 0 8px;padding:12px;border-radius:12px;border:1px solid #2c3b59;background:#1b2740;color:#e8edf8;font:inherit;cursor:pointer}
.sa-opt[disabled]{cursor:default}
.sa-opt.ok{background:#12351f;border-color:#2fbf71}
.sa-opt.bad{background:#3a1717;border-color:#f0605d}
.sa-let{font-weight:700;color:#7fb0ff;min-width:16px}
.sa-exp{margin:4px 0 0;padding:10px 12px;border-radius:10px;font-size:.9rem}
.sa-exp.ok{background:#12281d;color:#b9f0d0}.sa-exp.bad{background:#2a1618;color:#ffc9c7}
.sa-topic{display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit;background:#111a2e;border:1px solid #25344f;border-radius:16px;padding:14px}
.sa-topic.locked{opacity:.65}
.sa-badge{flex:none;width:40px;height:40px;border-radius:10px;background:#162447;display:flex;align-items:center;justify-content:center;font-weight:700;color:#7fb0ff}
.sa-tmain{flex:1;min-width:0}
.sa-tname{font-weight:700;font-size:1.05rem;line-height:1.3}
.sa-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.sa-chip{font-size:.72rem;padding:2px 9px;border-radius:999px;border:1px solid #2c3b59;color:#9aa8c4}
.sa-chip.on{border-color:#2fbf71;color:#7fe0ab}
.sa-chip.cur{border-color:#4f8cff;color:#9cc0ff}
.sa-state{flex:none;font-size:.78rem;font-weight:700;padding:4px 10px;border-radius:999px;background:#1b2740;color:#9aa8c4}
.sa-state.free{background:#12351f;color:#7fe0ab}.sa-state.done{background:#12351f;color:#7fe0ab}
.sa-btn{min-height:46px;padding:10px 16px;border-radius:12px;border:1px solid #2c3b59;background:#1b2740;color:#e8edf8;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.sa-btn.primary{background:#1d4fd8;border-color:#1d4fd8}
.sa-btn[disabled]{opacity:.45;cursor:not-allowed}
.sa-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.sa-pick{min-height:48px;padding:8px 10px;border-radius:12px;border:1px solid #2c3b59;background:#1b2740;color:#e8edf8;font:inherit;text-align:left;cursor:pointer}
.sa-pick.on{border-color:#4f8cff;background:#16306b}
.sa-pick[disabled]{opacity:.7;cursor:default}
.sa-bar{position:fixed;left:0;right:0;bottom:0;z-index:10;background:#0b1220;border-top:1px solid #1b2742;padding:10px 14px max(10px,env(safe-area-inset-bottom))}
.sa-bar-in{max-width:600px;margin:0 auto;display:flex;gap:10px;align-items:center}
.sa-sel{flex:1;min-width:0;min-height:46px;border-radius:12px;border:1px solid #2c3b59;background:#111a2e;color:#7fb0ff;font:inherit;font-weight:700;padding:0 10px;text-overflow:ellipsis}
.sa-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
`;

/* --------------------------- lesson blocks ------------------------- */

function Inline({ text }) {
  return splitBold(text).map((p, i) =>
    p.bold ? <strong key={i}>{p.text}</strong> : <React.Fragment key={i}>{p.text}</React.Fragment>
  );
}

function Check({ block }) {
  const [picked, setPicked] = useState({});
  const qs = Array.isArray(block.questions) ? block.questions : [];
  return (
    <div className="sa-card sa-check">
      <h3 className="sa-checkh">How well do you understand this?</h3>
      {qs.map((q, qi) => {
        const sel = picked[qi];
        const answered = sel !== undefined;
        const opts = Array.isArray(q.options) ? q.options : [];
        return (
          <div key={qi} className="sa-q">
            <div className="sa-ql">QUESTION {qi + 1} OF {qs.length}</div>
            <div className="sa-qt"><Inline text={q.q} /></div>
            {opts.map((o, oi) => {
              let cls = "sa-opt";
              if (answered && oi === q.answer) cls += " ok";
              else if (answered && oi === sel) cls += " bad";
              return (
                <button
                  type="button"
                  key={oi}
                  className={cls}
                  disabled={answered}
                  onClick={() => setPicked((p) => ({ ...p, [qi]: oi }))}
                >
                  <span className="sa-let">{"ABCDE"[oi] || oi + 1}</span>
                  <span>{o}</span>
                </button>
              );
            })}
            {answered && (
              <div className={`sa-exp ${sel === q.answer ? "ok" : "bad"}`}>
                {sel === q.answer ? "Correct. " : "Not quite. "}
                {q.explain || ""}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Block({ b }) {
  switch (b.type) {
    case "text":
      return <p className="sa-p"><Inline text={b.text} /></p>;
    case "definition":
      return (
        <div className="sa-box">
          <div className="sa-tag">DEFINITION</div>
          <div className="sa-big"><Inline text={b.text} /></div>
          {b.note && <p className="sa-note"><Inline text={b.note} /></p>}
        </div>
      );
    case "compare":
      return (
        <div className="sa-compare">
          {[b.left, b.right].map(
            (c, i) =>
              c && (
                <div key={i} className={`sa-box ${i === 0 ? "a" : "b"}`}>
                  <div className="sa-tag">{c.title}</div>
                  <p className="sa-note big"><Inline text={c.text} /></p>
                </div>
              )
          )}
        </div>
      );
    case "remember":
      return (
        <div className="sa-box rem">
          <div className="sa-tag">{b.label || "REMEMBER"}</div>
          <p className="sa-note big"><Inline text={b.text} /></p>
        </div>
      );
    case "diagram": {
      const src = b.svg ? svgToSrc(b.svg) : b.src;
      return (
        <div className="sa-box">
          <div className="sa-tag blue">DIAGRAM</div>
          {b.title && <h3 className="sa-h3">{b.title}</h3>}
          {src && <img className="sa-img" src={src} alt={b.title || "Diagram"} />}
          {b.caption && <p className="sa-note"><Inline text={b.caption} /></p>}
        </div>
      );
    }
    case "facts":
      return (
        <div>
          {b.title && <h3 className="sa-h3">{b.title}</h3>}
          <div className="sa-facts">
            {(Array.isArray(b.items) ? b.items : []).map((it, i) => (
              <div key={i} className="sa-fact">
                <span className="sa-num">{i + 1}</span>
                <b>{it.title}</b>
                <Inline text={it.text} />
              </div>
            ))}
          </div>
        </div>
      );
    case "check":
      return <Check block={b} />;
    default:
      return null;
  }
}
