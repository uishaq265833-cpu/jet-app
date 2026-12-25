// AdminSchool.jsx - school settings, students dashboard and reminders. Open it at your-link/#/admin/school
import React, { useState } from "react";

async function call(key, payload, method = "POST", url = "/api/admin/manage") {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "x-admin-key": key },
    body: method === "POST" ? JSON.stringify(payload) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch (_) {
    /* ignore */
  }
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
  return data;
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const COLS = [
  ["Name", (s) => s.name], ["Code ending", (s) => s.id], ["Last active", (s) => s.lastActive || ""], ["Inactive days", (s) => s.inactiveDays ?? ""],
  ["Day", (s) => (s.plan ? s.plan.day : "")], ["Plan days", (s) => (s.plan ? s.plan.d : "")], ["Custom plan", (s) => (s.custom ? "yes" : "no")],
  ["Tokens", (s) => s.tokens], ["Streak", (s) => s.streak], ["Topics done", (s) => s.topicsDone], ["Diagnostic avg", (s) => s.diagAvg ?? ""],
  ["Mastery avg", (s) => s.masteryAvg ?? ""], ["Mocks passed", (s) => s.mocksPassed], ["Best mock", (s) => s.mockBest], ["Attempts to pass", (s) => s.attemptsToPass ?? ""],
  ["Seconds per question", (s) => s.pacing], ["Review cards", (s) => (s.review ? s.review.active : "")], ["Clock off by days", (s) => s.skewDays],
];
const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
const toCsv = (rows) => [COLS.map((c) => csvCell(c[0])).join(","), ...rows.map((s) => COLS.map((c) => csvCell(c[1](s))).join(","))].join("\n");

const CSS = `
.as{min-height:100dvh;background:#0b1220;color:#e8edf8;font-family:system-ui,sans-serif;font-size:15px;padding:14px;overflow-x:hidden}
.as *{box-sizing:border-box}
.as-wrap{max-width:640px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
.as-card{background:#111a2e;border:1px solid #25344f;border-radius:14px;padding:14px;overflow-wrap:anywhere}
.as h1{margin:0 0 4px;font-size:1.25rem}.as h2{margin:0 0 10px;font-size:1rem}
.as p{margin:0;color:#9aa8c4;font-size:.88rem}
.as label{display:block;margin:10px 0 6px;color:#9aa8c4;font-size:.85rem}
.as input,.as select,.as textarea{width:100%;padding:12px;border-radius:10px;border:1px solid #25344f;background:#0c1527;color:#e8edf8;font:inherit}
.as input[type=checkbox]{width:auto;margin-right:8px}
.as button{min-height:44px;padding:10px 14px;border-radius:10px;border:1px solid #25344f;background:#16223a;color:#e8edf8;font:inherit;font-weight:600;cursor:pointer}
.as button.p{background:#4f8cff;border-color:#4f8cff;color:#06101f}
.as button[disabled]{opacity:.5}
.as-row{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.as-row>*{flex:1;min-width:120px}
.as-msg{padding:10px 12px;border-radius:10px;font-size:.88rem;border:1px solid #6b2b2b;background:#2a1618}
.as-ok{border-color:#245c41;background:#12281d}
.as-item{padding:10px 0;border-top:1px solid #25344f;font-size:.88rem}
.as-tag{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font-size:.72rem;background:#3a2a10;color:#f0c987}
.as textarea{font-family:ui-monospace,Menlo,monospace;font-size:12px;min-height:70px}
`;

export function SchoolPanel({ adminKey, onLogout }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [planOn, setPlanOn] = useState(false);
  const [start, setStart] = useState("");
  const [days, setDays] = useState("30");
  const [allow, setAllow] = useState(true);
  const [per, setPer] = useState("10");
  const [minutes, setMinutes] = useState("0");
  const [pass, setPass] = useState("90");
  const [text, setText] = useState("");
  const [push, setPush] = useState(null);
  const [keys, setKeys] = useState(null);
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("recent");

  const run = async (fn) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: e && e.message ? e.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  };
  const apply = (school) => {
    setPlanOn(Boolean(school.cohort.plan));
    setStart(school.cohort.plan ? school.cohort.plan.startDate : "");
    setDays(String(school.cohort.plan ? school.cohort.plan.days : 30));
    setAllow(school.cohort.allowCustom);
    setPer(String(school.mock.perSubject));
    setMinutes(String(school.mock.minutes));
    setPass(String(school.mock.passPct));
    setText(school.reminder.message);
  };
  const load = () => run(async () => { const r = await call(adminKey, { action: "config_get" }); apply(r.school); setPush(r.push); });
  const save = () =>
    run(async () => {
      const school = { cohort: { plan: planOn ? { startDate: start, days: Number(days) } : null, allowCustom: allow }, mock: { perSubject: Number(per), minutes: Number(minutes), passPct: Number(pass) }, reminder: { message: text } };
      const r = await call(adminKey, { action: "config_set", school });
      apply(r.school);
      setMsg({ ok: true, text: planOn && !r.school.cohort.plan ? "Saved, but the cohort plan was not valid (needs a real start date and 3 to 365 days), so it was left off." : "Saved. Students get this when they tap Update lessons or Sync progress." });
    });
  const makeKeys = () => run(async () => setKeys(await call(adminKey, { action: "vapid_generate" })));
  const sendTest = () =>
    run(async () => {
      const r = await call(adminKey, null, "GET", "/api/push");
      setMsg({ ok: true, text: `Reminder sent to ${r.sent} phone(s). ${r.removed} expired removed, ${r.failed} failed.` });
      try {
        setPush((await call(adminKey, { action: "config_get" })).push);
      } catch (_) {
        /* the message above is enough */
      }
    });
  const loadStudents = () => run(async () => setData(await call(adminKey, { action: "students" })));

  const rows = (data ? data.students : [])
    .filter((s) => !q || `${s.name} ${s.id}`.toLowerCase().includes(q.toLowerCase()))
    .filter((s) => filter === "all" || (filter === "custom" && s.custom) || (filter === "inactive" && (s.inactiveDays === null || s.inactiveDays >= 3)) || (filter === "clock" && Math.abs(s.skewDays) >= 1))
    .sort((a, b) => (sort === "tokens" ? b.tokens - a.tokens : sort === "mock" ? b.mockBest - a.mockBest : sort === "name" ? a.name.localeCompare(b.name) : (b.updatedAt || 0) - (a.updatedAt || 0)));

  return (
    <>
      {msg && <div className={`as-msg ${msg.ok ? "as-ok" : ""}`} role="status">{msg.text}</div>}

      <div className="as-card">
        <h2>Cohort plan, mocks and reminder text</h2>
        <div className="as-row" style={{ marginTop: 0 }}><button type="button" onClick={load} disabled={busy}>Load saved settings</button></div>
        <label><input type="checkbox" checked={planOn} onChange={(e) => setPlanOn(e.target.checked)} />Use one plan for the whole cohort</label>
        {planOn && (
          <>
            <label htmlFor="as-start">Start date</label>
            <input id="as-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            <label htmlFor="as-days">Number of days (3 to 365)</label>
            <input id="as-days" type="number" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
            <label><input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} />Students may use their own plan (their plan is flagged on the dashboard)</label>
          </>
        )}
        <label htmlFor="as-per">Mock: questions per subject</label>
        <input id="as-per" type="number" inputMode="numeric" value={per} onChange={(e) => setPer(e.target.value)} />
        <label htmlFor="as-min">Mock: minutes (0 = about 1 minute per question)</label>
        <input id="as-min" type="number" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <label htmlFor="as-pass">Mock: pass percentage to earn the token</label>
        <input id="as-pass" type="number" inputMode="numeric" value={pass} onChange={(e) => setPass(e.target.value)} />
        <label htmlFor="as-text">Daily reminder text</label>
        <input id="as-text" value={text} maxLength={140} onChange={(e) => setText(e.target.value)} />
        <div className="as-row"><button type="button" className="p" onClick={save} disabled={busy}>Save settings</button></div>
      </div>

      <div className="as-card">
        <h2>Reminder notifications</h2>
        <p>{push ? `${push.subscribers} phone(s) subscribed. Keys in Vercel: ${push.keysSet ? "yes" : "no"}. Cron secret: ${push.cronSet ? "yes" : "no"}.` : "Tap Load saved settings to see the status."}</p>
        <div className="as-row">
          <button type="button" onClick={makeKeys} disabled={busy}>Create reminder keys</button>
          <button type="button" onClick={sendTest} disabled={busy}>Send test reminder now</button>
        </div>
        {keys && (
          <>
            <p style={{ marginTop: 10 }}>Copy these into Vercel, Settings, Environment Variables. Make the private key a Secret and do not share it. Also add VAPID_SUBJECT (for example mailto:you@email.com) and CRON_SECRET (any long random text), then redeploy.</p>
            <label htmlFor="as-pub">VAPID_PUBLIC_KEY</label>
            <textarea id="as-pub" readOnly value={keys.publicKey} />
            <label htmlFor="as-priv">VAPID_PRIVATE_KEY</label>
            <textarea id="as-priv" readOnly value={keys.privateKey} />
          </>
        )}
      </div>

      <div className="as-card">
        <h2>Students</h2>
        <div className="as-row" style={{ marginTop: 0 }}>
          <button type="button" onClick={loadStudents} disabled={busy}>{data ? "Refresh" : "Load students"}</button>
          {data && <button type="button" onClick={() => download("jet-students.csv", toCsv(rows), "text/csv")}>Download CSV</button>}
          {data && <button type="button" onClick={() => download("jet-students.json", JSON.stringify(rows, null, 2), "application/json")}>Download JSON</button>}
        </div>
        {data && (
          <>
            <p style={{ marginTop: 10 }}>{data.total} student(s) have synced. Showing {rows.length}.</p>
            <label htmlFor="as-q">Search by name or code ending</label>
            <input id="as-q" value={q} onChange={(e) => setQ(e.target.value)} />
            <label htmlFor="as-f">Show</label>
            <select id="as-f" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">Everyone</option>
              <option value="custom">Custom plan only</option>
              <option value="inactive">Inactive for 3 days or more</option>
              <option value="clock">Phone date looks wrong</option>
            </select>
            <label htmlFor="as-s">Sort by</label>
            <select id="as-s" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="recent">Latest sync</option>
              <option value="tokens">Most tokens</option>
              <option value="mock">Best mock</option>
              <option value="name">Name</option>
            </select>
            {rows.map((s) => (
              <div className="as-item" key={s.id + s.name}>
                <b>{s.name}</b> <span style={{ color: "#9aa8c4" }}>(code ending {s.id})</span>
                {s.custom && <span className="as-tag">custom plan</span>}
                {Math.abs(s.skewDays) >= 1 && <span className="as-tag">clock off {s.skewDays}d</span>}
                <div style={{ color: "#c7d1e6" }}>
                  {s.plan ? `Day ${s.plan.day} of ${s.plan.d}` : "No plan"} · {s.tokens} tokens · {s.streak}-day streak · {s.topicsDone} topics done
                </div>
                <div style={{ color: "#9aa8c4" }}>
                  Diagnostic {s.diagAvg ?? "-"}% · Mastery {s.masteryAvg ?? "-"}% · Mocks passed {s.mocksPassed} (best {s.mockBest}%, attempts to pass {s.attemptsToPass ?? "-"}) · {s.pacing}s per question · Review cards {s.review ? s.review.active : 0}
                </div>
                <div style={{ color: "#9aa8c4" }}>Last active: {s.inactiveDays === null ? "never" : `${s.inactiveDays} day(s) ago`} · {Object.keys(s.acc).map((k) => `${k} ${s.acc[k]}%`).join(", ") || "no subject scores yet"}</div>
              </div>
            ))}
            <h2 style={{ marginTop: 16 }}>Cohort weak spots</h2>
            {data.weak.length === 0 && <p>No missed-question cards reported yet.</p>}
            {data.weak.map((w) => (
              <div className="as-item" key={w.topicId}>{w.subject}: {w.title} · {w.cards} cards across {w.students} student(s)</div>
            ))}
          </>
        )}
      </div>

      <div className="as-card">
        <div className="as-row" style={{ marginTop: 0 }}>
          <button type="button" onClick={onLogout}>Log out</button>
          <button type="button" onClick={() => { window.location.hash = "#/admin"; }}>Vouchers page</button>
        </div>
      </div>
    </>
  );
}

export default function AdminSchool() {
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const login = async (e) => {
    if (e) e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await call(key, { action: "check" });
      setAuthed(true);
    } catch (err) {
      setMsg(err && err.message ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="as">
      <style>{CSS}</style>
      <div className="as-wrap">
        <div className="as-card"><h1>JET School Admin</h1><p>Private. Only the owner should use this page.</p></div>
        {!authed ? (
          <form className="as-card" onSubmit={login}>
            {msg && <div className="as-msg" style={{ marginBottom: 10 }}>{msg}</div>}
            <h2>Admin password</h2>
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" placeholder="Enter admin password" />
            <div className="as-row"><button type="submit" className="p" disabled={busy || !key}>{busy ? "Checking..." : "Open admin"}</button></div>
          </form>
        ) : (
          <SchoolPanel adminKey={key} onLogout={() => { setAuthed(false); setKey(""); }} />
        )}
      </div>
    </div>
  );
}
