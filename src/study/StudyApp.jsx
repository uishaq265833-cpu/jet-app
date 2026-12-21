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
/* ------------------------------ screens ---------------------------- */

function TopBar({ title, back, backLabel }) {
  return (
    <div className="sa-top">
      <a className="sa-back" href={back}>‹ {backLabel || "Back"}</a>
      <h1 className="sa-title">{title}</h1>
    </div>
  );
}

function Message({ title, text, link, linkLabel }) {
  return (
    <div className="sa-card">
      <h2>{title}</h2>
      <p className="sa-p">{text}</p>
      <a className="sa-btn primary" href={link}>{linkLabel}</a>
    </div>
  );
}

function Picker({ study, setStudy }) {
  const [picked, setPicked] = useState(() => study.subjects.filter((s) => s !== COMPULSORY));
  const toggle = (s) =>
    setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : p.length < 3 ? [...p, s] : p));
  const save = () => {
    if (picked.length !== 3) return;
    setStudy((s) => ({ ...s, subjects: [COMPULSORY, ...picked] }));
    go("#/home");
  };
  return (
    <>
      <TopBar title="Choose your subjects" back="#/" backLabel="Gate" />
      <div className="sa-card">
        <p className="sa-p">English Language is compulsory. Choose <b>3 more</b> subjects for your UTME combination.</p>
        <div className="sa-grid">
          <button type="button" className="sa-pick on" disabled>{COMPULSORY} (compulsory)</button>
          {ALL_SUBJECTS.map((s) => (
            <button key={s} type="button" className={`sa-pick ${picked.includes(s) ? "on" : ""}`} onClick={() => toggle(s)}>
              {s}
            </button>
          ))}
        </div>
        <p className="sa-sub" style={{ marginTop: 12 }}>{picked.length} of 3 chosen</p>
        <div className="sa-row">
          <button type="button" className="sa-btn primary" style={{ flex: 1 }} disabled={picked.length !== 3} onClick={save}>
            Save my subjects
          </button>
        </div>
      </div>
    </>
  );
}

function Home({ study }) {
  return (
    <>
      <TopBar title="JET Study" back="#/" backLabel="Gate" />
      <p className="sa-sub">Your subjects</p>
      {study.subjects.map((s) => {
        const list = topicsFor(s);
        const done = list.filter((t) => (study.progress[t.id] || {}).done).length;
        return (
          <a key={s} className="sa-topic" href={hubLink(s)}>
            <div className="sa-tmain">
              <div className="sa-tname">{s}</div>
              <p className="sa-sub">{list.length === 0 ? "No topics uploaded yet" : `${done} of ${list.length} topics done`}</p>
            </div>
            <span className="sa-back">›</span>
          </a>
        );
      })}
      <div className="sa-row">
        <a className="sa-btn" href="#/home/subjects">Change subjects</a>
      </div>
    </>
  );
}

function Chip({ label, state }) {
  return <span className={`sa-chip ${state === "done" ? "on" : state === "now" ? "cur" : ""}`}>{label}</span>;
}

function Hub({ subject, study }) {
  const list = topicsFor(subject);
  const done = list.filter((t) => (study.progress[t.id] || {}).done).length;
  return (
    <>
      <TopBar title={subject} back="#/home" backLabel="Subjects" />
      {list.length > 0 && <p className="sa-sub">{done} of {list.length} topics done</p>}
      {list.length === 0 && (
        <div className="sa-card"><p className="sa-p">No topics have been uploaded for {subject} yet. Check back soon.</p></div>
      )}
      {list.map((t) => {
        const prog = study.progress[t.id] || {};
        const playable = t.sections.length > 0;
        const open = playable && isTopicUnlocked(t, study.progress);
        const prev = previousTopic(t);
        const summary = prog.done ? "done" : open && (prog.section || 0) > 0 ? "now" : "";
        const inner = (
          <>
            <div className="sa-badge">{t.order}</div>
            <div className="sa-tmain">
              <div className="sa-tname">{t.title}</div>
              <p className="sa-sub">
                {!playable ? "Content coming soon" : open ? `${t.sections.length} sections` : prev ? `Finish ${prev.title} first` : "Locked"}
              </p>
              {playable && (
                <div className="sa-chips">
                  <Chip label="Diagnostic" />
                  <Chip label="Summary" state={summary} />
                  <Chip label="Mastery" />
                </div>
              )}
            </div>
            <span className={`sa-state ${prog.done ? "done" : open ? "free" : ""}`}>
              {prog.done ? "Done" : open ? "Open" : "Locked"}
            </span>
          </>
        );
        return open ? (
          <a key={t.id} className="sa-topic" href={lessonLink(t.id)}>{inner}</a>
        ) : (
          <div key={t.id} className="sa-topic locked">{inner}</div>
        );
      })}
    </>
  );
}

function LessonBody({ topic, study, setStudy }) {
  const total = topic.sections.length;
  const saved = study.progress[topic.id] || { section: 0, done: false };
  const [idx, setIdx] = useState(Math.min(Math.max(saved.section || 0, 0), total - 1));
  const section = topic.sections[idx];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [idx]);

  const remember = (i, done) =>
    setStudy((s) => {
      const old = s.progress[topic.id] || {};
      return { ...s, progress: { ...s.progress, [topic.id]: { section: i, done: done || old.done === true } } };
    });
  const jump = (i) => {
    setIdx(i);
    remember(i, false);
  };
  const finish = () => {
    remember(idx, true);
    go(hubLink(topic.subject));
  };

  return (
    <>
      <TopBar title={topic.title} back={hubLink(topic.subject)} backLabel="Topics" />
      <div className="sa-card">
        <h2>{section.title}</h2>
        {section.blocks.map((b, i) => (
          <Block key={`${section.id}-${i}`} b={b} />
        ))}
      </div>
      <div className="sa-bar">
        <div className="sa-bar-in">
          <button type="button" className="sa-btn" disabled={idx === 0} onClick={() => jump(idx - 1)} aria-label="Previous section">‹</button>
          <select className="sa-sel" value={idx} onChange={(e) => jump(Number(e.target.value))} aria-label="Jump to section">
            {topic.sections.map((s, i) => (
              <option key={s.id} value={i}>{`${i + 1} of ${total} · ${s.title}`}</option>
            ))}
          </select>
          {idx < total - 1 ? (
            <button type="button" className="sa-btn primary" onClick={() => jump(idx + 1)}>Next ›</button>
          ) : (
            <button type="button" className="sa-btn primary" onClick={finish}>Finish ✓</button>
          )}
        </div>
      </div>
    </>
  );
}

function Lesson({ topicId, study, setStudy }) {
  const topic = getTopic(topicId);
  if (!topic || topic.sections.length === 0) {
    return <Message title="Topic not found" text="This topic is not available yet." link="#/home" linkLabel="Back to subjects" />;
  }
  if (!isTopicUnlocked(topic, study.progress)) {
    const prev = previousTopic(topic);
    return (
      <Message
        title="This topic is locked"
        text={prev ? `Finish ${prev.title} first to open ${topic.title}.` : "This topic is not open yet."}
        link={hubLink(topic.subject)}
        linkLabel="Back to topics"
      />
    );
  }
  return <LessonBody key={topic.id} topic={topic} study={study} setStudy={setStudy} />;
}

/* ------------------------------- main ------------------------------ */

export default function StudyApp() {
  const hash = useHash();
  const [study, setStudy] = useStudy();
  const [allowed] = useState(gateAllows);
  const route = parseHash(hash);

  let body;
  if (!allowed) {
    body = (
      <Message
        title="Activate to start studying"
        text="Study access is locked or has no tokens. Go back to the Activation Gate and enter your code."
        link="#/"
        linkLabel="Go to Activation Gate"
      />
    );
  } else {
    const ready = study.subjects.length === 4;
    const view = !ready ? "subjects" : route.view;
    if (view === "subjects") body = <Picker study={study} setStudy={setStudy} />;
    else if (view === "hub" && study.subjects.includes(route.subject)) body = <Hub subject={route.subject} study={study} />;
    else if (view === "lesson") body = <Lesson topicId={route.topicId} study={study} setStudy={setStudy} />;
    else body = <Home study={study} />;
  }

  return (
    <div className="sa">
      <style>{CSS}</style>
      <div className="sa-wrap">{body}</div>
    </div>
  );
}
