// AdminContent.jsx - private admin screen for lessons. Open it at your-link/#/admin/content
import React, { useRef, useState } from "react";
import { EXAMPLE_TOPIC, parseTopic } from "./study/parseTopic.js";/** If the cursor is not inside a ## section, returns the end of the last section instead. */
function sectionSafePos(text, pos) {
  const lines = text.split("\n");
  let part = "header";
  let atCursor = "header";
  let sectionEnd = -1;
  let offset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].trim();
    if (t.startsWith("## ")) part = "summary";
    else if (/^(DIAGNOSTIC|MASTERY)\s*:/.test(t)) part = "other";
    if (offset <= pos) atCursor = part;
    if (part === "summary" && t !== "") sectionEnd = offset + lines[i].length;
    offset += lines[i].length + 1;
  }
  if (atCursor === "summary") return pos;
  return sectionEnd >= 0 ? sectionEnd : pos;
}

async function callAdmin(key, payload) {
  const res = await fetch("/api/admin/content", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-key": key },
    body: JSON.stringify(payload),
  });
  let data = {};
  try {
    data = await res.json();
  } catch (_) {
    /* ignore */
  }
  if (!res.ok) {
    const e = new Error(data.error || `Server error ${res.status}`);
    e.errors = data.errors;
    throw e;
  }
  return data;
}

/** Shrinks a picture on the phone so it uploads fast and loads quickly for students. */
async function pictureToJpeg(file, maxWidth = 1000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read this picture."));
      el.src = url;
    });
    const scale = Math.min(1, maxWidth / img.width);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    let quality = 0.85;
    let data = canvas.toDataURL("image/jpeg", quality);
    while (data.length > 600000 && quality > 0.4) {
      quality -= 0.1;
      data = canvas.toDataURL("image/jpeg", quality);
    }
    if (data.length > 650000) throw new Error("This picture is too big even after shrinking. Use a smaller one.");
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const CSS = `
.ac{min-height:100dvh;background:#0b1220;color:#e8edf8;font-family:system-ui,sans-serif;font-size:15px;padding:14px;overflow-x:hidden}
.ac *{box-sizing:border-box}
.ac-wrap{max-width:640px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
.ac-card{background:#111a2e;border:1px solid #25344f;border-radius:14px;padding:14px;overflow-wrap:anywhere}
.ac h1{margin:0 0 4px;font-size:1.25rem}.ac h2{margin:0 0 10px;font-size:1rem}
.ac p{margin:0;color:#9aa8c4;font-size:.88rem}
.ac label{display:block;margin:10px 0 6px;color:#9aa8c4;font-size:.85rem}
.ac input,.ac select,.ac textarea{width:100%;padding:12px;border-radius:10px;border:1px solid #25344f;background:#0c1527;color:#e8edf8;font:inherit}
.ac textarea{font-family:ui-monospace,Menlo,monospace;font-size:13px;min-height:320px;line-height:1.45}
.ac button{min-height:44px;padding:10px 14px;border-radius:10px;border:1px solid #25344f;background:#16223a;color:#e8edf8;font:inherit;font-weight:600;cursor:pointer}
.ac button.p{background:#4f8cff;border-color:#4f8cff;color:#06101f}
.ac button.d{background:#7b2b2a;border-color:#7b2b2a}
.ac button[disabled]{opacity:.5}
.ac-row{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.ac-row>*{flex:1;min-width:120px}
.ac-msg{padding:10px 12px;border-radius:10px;font-size:.88rem;border:1px solid #6b2b2b;background:#2a1618}
.ac-ok{border-color:#245c41;background:#12281d}
.ac-item{padding:10px 0;border-top:1px solid #25344f;font-size:.88rem}
.ac-err{color:#ffc9c7;font-size:.86rem;margin:4px 0}.ac-warn{color:#f0c987;font-size:.86rem;margin:4px 0}
`;

export function ContentPanel({ adminKey, onLogout }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [mode, setMode] = useState("question");
  const [amount, setAmount] = useState(60);
  const [onEnd, setOnEnd] = useState("warn");
  const [feedback, setFeedback] = useState("after");
  const [text, setText] = useState("");
  const [check, setCheck] = useState(null);
  const [caption, setCaption] = useState("");
  const [list, setList] = useState(null);
  const [confirmDel, setConfirmDel] = useState("");
  const taRef = useRef(null);
  const fileRef = useRef(null);

  const run = async (fn) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: e && e.message ? e.message : "Something went wrong." });
      if (e && Array.isArray(e.errors)) setCheck({ ok: false, errors: e.errors, warnings: [] });
    } finally {
      setBusy(false);
    }
  };

  const applySettings = (s) => {
    const t = s.timer || {};
    setMode(t.mode || "question");
    setAmount(t.mode === "set" ? t.minutes || 50 : t.seconds || 60);
    setOnEnd(t.onEnd === "auto" ? "auto" : "warn");
    setFeedback(s.feedback === "instant" ? "instant" : "after");
  };
  const loadSettings = () => run(async () => applySettings((await callAdmin(adminKey, { action: "settings_get" })).settings));
  const saveSettings = () =>
    run(async () => {
      const n = Math.round(Number(amount));
      const timer = mode === "off" ? { mode: "off" } : mode === "set" ? { mode: "set", minutes: n } : { mode: "question", seconds: n, onEnd };
      const data = await callAdmin(adminKey, { action: "settings_set", settings: { timer, feedback } });
      applySettings(data.settings);
      setMsg({ ok: true, text: "Defaults saved. Topics without their own TIMER: or FEEDBACK: line will use these." });
    });

  const runCheck = () => {
    const r = parseTopic(text);
    setCheck(r);
    setMsg(r.ok ? { ok: true, text: "No problems found. You can save this topic." } : { ok: false, text: `${r.errors.length} problem(s) found. Fix them, then check again.` });
  };
  const save = () =>
    run(async () => {
      const r = await callAdmin(adminKey, { action: "save", text });
      setCheck({ ok: true, errors: [], warnings: r.warnings || [], counts: r.counts });
      setMsg({ ok: true, text: `Saved "${r.id}". Students get it when they tap Update lessons.` });
      if (list) setList((await callAdmin(adminKey, { action: "list" })).topics);
    });

  const addPicture = (file) =>
    run(async () => {
      if (!file) return;
      const dataUrl = await pictureToJpeg(file);
      const r = await callAdmin(adminKey, { action: "image_upload", dataUrl });
      const line = `IMG: ${r.id}${caption.trim() ? ` | ${caption.trim()}` : ""}`;
      const ta = taRef.current;
            const pos = sectionSafePos(text, ta && typeof ta.selectionStart === "number" ? ta.selectionStart : text.length);
      const before = text.slice(0, pos);
      const after = text.slice(pos);
      setText(`${before}${before && !before.endsWith("\n") ? "\n" : ""}${line}\n${after}`);
      setCaption("");
      setMsg({ ok: true, text: `Picture uploaded. Added the line ${line} at your cursor. It must stay inside a ## section.` });
    });

  const loadList = () => run(async () => setList((await callAdmin(adminKey, { action: "list" })).topics));
  const edit = (id) =>
    run(async () => {
      const r = await callAdmin(adminKey, { action: "get", id });
      setText(r.text);
      setCheck(null);
      setMsg({ ok: true, text: `Loaded "${id}" into the box. Change it and save.` });
      window.scrollTo(0, 0);
    });
  const del = (id) =>
    run(async () => {
      await callAdmin(adminKey, { action: "delete", id });
      setConfirmDel("");
      setList((await callAdmin(adminKey, { action: "list" })).topics);
      setMsg({ ok: true, text: `Deleted "${id}". Students lose it on their next update.` });
    });

  return (
    <>
      {msg && <div className={`ac-msg ${msg.ok ? "ac-ok" : ""}`} role="status">{msg.text}</div>}

      <div className="ac-card">
        <h2>Defaults for diagnostics</h2>
        <p>Used by every topic that has no TIMER: or FEEDBACK: line of its own.</p>
        <label htmlFor="ac-mode">Timer</label>
        <select id="ac-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="question">Per question (seconds)</option>
          <option value="set">Whole set (minutes)</option>
          <option value="off">No timer</option>
        </select>
        {mode !== "off" && (
          <>
            <label htmlFor="ac-amt">{mode === "set" ? "Minutes for the whole set" : "Seconds per question"}</label>
            <input id="ac-amt" type="number" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </>
        )}
        {mode === "question" && (
          <>
            <label htmlFor="ac-end">When time runs out</label>
            <select id="ac-end" value={onEnd} onChange={(e) => setOnEnd(e.target.value)}>
              <option value="warn">Show a warning only</option>
              <option value="auto">Move to the next question</option>
            </select>
          </>
        )}
        <label htmlFor="ac-fb">Answers</label>
        <select id="ac-fb" value={feedback} onChange={(e) => setFeedback(e.target.value)}>
          <option value="after">Show after the student submits</option>
          <option value="instant">Show at once after each answer</option>
        </select>
        <div className="ac-row">
          <button type="button" onClick={loadSettings} disabled={busy}>Load saved</button>
          <button type="button" className="p" onClick={saveSettings} disabled={busy}>Save defaults</button>
        </div>
      </div>

      <div className="ac-card">
        <h2>Add or edit a topic</h2>
        <p>Paste one topic in the format below. Use Check first, then Save.</p>
        <label htmlFor="ac-text">Topic text</label>
        <textarea id="ac-text" ref={taRef} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder="SUBJECT: Biology&#10;TOPIC: 3 | Respiration" />
        <label htmlFor="ac-cap">Picture caption (optional)</label>
        <input id="ac-cap" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Shown under the picture" />
        <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; addPicture(f); }} />
        <div className="ac-row">
          <button type="button" onClick={() => fileRef.current && fileRef.current.click()} disabled={busy}>Add image</button>
          <button type="button" onClick={() => { setText(EXAMPLE_TOPIC); setCheck(null); }} disabled={busy}>Insert example</button>
        </div>
        <div className="ac-row">
          <button type="button" onClick={runCheck} disabled={busy}>Check text</button>
          <button type="button" className="p" onClick={save} disabled={busy || !text.trim()}>{busy ? "Working..." : "Save topic"}</button>
        </div>
        {check && (
          <div style={{ marginTop: 12 }}>
            {check.ok && check.counts && (
              <p>Diagnostic: {check.counts.diagnostic} questions | Summary sections: {check.counts.sections} | Mastery: {check.counts.mastery} questions</p>
            )}
            {check.ok && check.topic && (
              <p>{check.topic.subject}, topic {check.topic.order}: {check.topic.title}</p>
            )}
            {(check.errors || []).map((e, i) => (
              <div key={`e${i}`} className="ac-err">{e.line ? `Line ${e.line}: ` : ""}{e.msg}</div>
            ))}
            {(check.warnings || []).map((w, i) => (
              <div key={`w${i}`} className="ac-warn">Note: {w}</div>
            ))}
          </div>
        )}
      </div>

      <div className="ac-card">
        <h2>Saved topics</h2>
        <div className="ac-row" style={{ marginTop: 0 }}>
          <button type="button" onClick={loadList} disabled={busy}>{list ? "Refresh" : "Load topics"}</button>
        </div>
        {list && list.length === 0 && <p style={{ marginTop: 10 }}>No topics saved yet.</p>}
        {list && list.map((t) => (
          <div className="ac-item" key={t.id}>
            <b>{t.subject} {t.order}. {t.title}</b>
            <div style={{ color: "#9aa8c4" }}>{t.diagnostic} diagnostic | {t.sections} sections | {t.mastery} mastery</div>
            <div className="ac-row" style={{ marginTop: 8 }}>
              <button type="button" onClick={() => edit(t.id)} disabled={busy}>Edit</button>
              {confirmDel === t.id ? (
                <button type="button" className="d" onClick={() => del(t.id)} disabled={busy}>Yes, delete</button>
              ) : (
                <button type="button" onClick={() => setConfirmDel(t.id)} disabled={busy}>Delete</button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="ac-card">
        <div className="ac-row" style={{ marginTop: 0 }}>
          <button type="button" onClick={onLogout}>Log out</button>
          <button type="button" onClick={() => { window.location.hash = "#/admin"; }}>Vouchers page</button>
        </div>
      </div>
    </>
  );
}

export default function AdminContent() {
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const login = async (e) => {
    if (e) e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await callAdmin(key, { action: "check" });
      setAuthed(true);
    } catch (err) {
      setMsg(err && err.message ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ac">
      <style>{CSS}</style>
      <div className="ac-wrap">
        <div className="ac-card">
          <h1>JET Lessons Admin</h1>
          <p>Private. Only the owner should use this page.</p>
        </div>
        {!authed ? (
          <form className="ac-card" onSubmit={login}>
            {msg && <div className="ac-msg" style={{ marginBottom: 10 }}>{msg}</div>}
            <h2>Admin password</h2>
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" placeholder="Enter admin password" />
            <div className="ac-row">
              <button type="submit" className="p" disabled={busy || !key}>{busy ? "Checking..." : "Open admin"}</button>
            </div>
          </form>
        ) : (
          <ContentPanel adminKey={key} onLogout={() => { setAuthed(false); setKey(""); }} />
        )}
      </div>
    </div>
  );
}
