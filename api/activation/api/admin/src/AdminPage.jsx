// AdminPage.jsx - private admin screen. Open it at your-link/#/admin
import React, { useState } from "react";

// These lists must match the voucher rules in gateStorage.js
const PLANS = [["S", "Standard"], ["P", "Premium"], ["C", "Cohort Intensive"]];
const TOKENS = [[0, "10 tokens"], [1, "20 tokens"], [2, "30 tokens"], [3, "50 tokens"], [4, "100 tokens"]];
const DAYS = [[0, "30 days"], [1, "60 days"], [2, "90 days"], [3, "120 days"], [4, "180 days"], [5, "365 days"]];

async function callAdmin(key, payload) {
  const res = await fetch("/api/admin/vouchers", {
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
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
  return data;
}

const CSS = `
.ja{min-height:100dvh;background:#0b1220;color:#e8edf8;font-family:system-ui,sans-serif;font-size:15px;padding:14px;overflow-x:hidden}
.ja *{box-sizing:border-box}
.ja-wrap{max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
.ja-card{background:#111a2e;border:1px solid #25344f;border-radius:14px;padding:14px;overflow-wrap:anywhere}
.ja h1{margin:0 0 4px;font-size:1.25rem}.ja h2{margin:0 0 10px;font-size:1rem}
.ja p{margin:0;color:#9aa8c4;font-size:.88rem}
.ja label{display:block;margin:10px 0 6px;color:#9aa8c4;font-size:.85rem}
.ja input,.ja select,.ja textarea{width:100%;padding:12px;border-radius:10px;border:1px solid #25344f;background:#0c1527;color:#e8edf8;font:inherit}
.ja textarea{font-family:ui-monospace,Menlo,monospace;min-height:150px}
.ja button{min-height:44px;padding:10px 14px;border-radius:10px;border:1px solid #25344f;background:#16223a;color:#e8edf8;font:inherit;font-weight:600;cursor:pointer}
.ja button.p{background:#4f8cff;border-color:#4f8cff;color:#06101f}
.ja button.d{background:#7b2b2a;border-color:#7b2b2a}
.ja button[disabled]{opacity:.5}
.ja-row{display:flex;gap:8px;margin-top:12px}.ja-row>*{flex:1}
.ja-msg{padding:10px 12px;border-radius:10px;font-size:.88rem;border:1px solid #6b2b2b;background:#2a1618}
.ja-ok{border-color:#245c41;background:#12281d}
.ja-item{padding:10px 0;border-top:1px solid #25344f;font-size:.85rem}
.ja-code{font-family:ui-monospace,Menlo,monospace;font-size:.9rem}
.ja-tag{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font-size:.72rem;background:#16223a;border:1px solid #25344f}
.ja a{color:#4f8cff}
`;

export default function AdminPage() {
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }

  const [plan, setPlan] = useState("S");
  const [tokenIdx, setTokenIdx] = useState(2);
  const [dayIdx, setDayIdx] = useState(2);
  const [count, setCount] = useState(10);
  const [created, setCreated] = useState("");

  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState("");
  const [confirmDel, setConfirmDel] = useState("");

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

  const login = (e) => {
    if (e) e.preventDefault();
    run(async () => {
      await callAdmin(key, { action: "check" });
      setAuthed(true);
    });
  };

  const logout = () => {
    setAuthed(false);
    setKey("");
    setCreated("");
    setStats(null);
    setMsg(null);
  };

  const create = () =>
    run(async () => {
      const data = await callAdmin(key, { action: "create", plan, count: Number(count), tokenIdx, dayIdx });
      setCreated((data.codes || []).join("\n"));
      setMsg({ ok: true, text: `${(data.codes || []).length} codes created and saved. Copy them now and keep them private.` });
    });

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(created);
      setMsg({ ok: true, text: "Copied." });
    } catch (_) {
      setMsg({ ok: false, text: "Could not copy. Press and hold the text box, then choose Select all and Copy." });
    }
  };

  const loadList = () =>
    run(async () => {
      setStats(await callAdmin(key, { action: "list" }));
    });

  const del = (code) =>
    run(async () => {
      await callAdmin(key, { action: "delete", code });
      setConfirmDel("");
      setStats(await callAdmin(key, { action: "list" }));
      setMsg({ ok: true, text: `Deleted ${code}.` });
    });

  const rows = stats && Array.isArray(stats.rows)
    ? stats.rows.filter((r) => !filter || r.code.includes(filter.toUpperCase().trim()))
    : [];

  return (
    <div className="ja">
      <style>{CSS}</style>
      <div className="ja-wrap">
        <div className="ja-card">
          <h1>JET Admin</h1>
          <p>Private. Only the owner should use this page.</p>
        </div>

        {msg && <div className={`ja-msg ${msg.ok ? "ja-ok" : ""}`} role="status">{msg.text}</div>}

        {!authed ? (
          <form className="ja-card" onSubmit={login}>
            <h2>Admin password</h2>
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" placeholder="Enter admin password" />
            <div className="ja-row">
              <button type="submit" className="p" disabled={busy || key.length < 1}>{busy ? "Checking..." : "Open admin"}</button>
            </div>
          </form>
        ) : (
          <>
            <div className="ja-card">
              <h2>Create vouchers</h2>
              <label htmlFor="ja-plan">Plan</label>
              <select id="ja-plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
                {PLANS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <label htmlFor="ja-tok">Tokens per code</label>
              <select id="ja-tok" value={tokenIdx} onChange={(e) => setTokenIdx(Number(e.target.value))}>
                {TOKENS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <label htmlFor="ja-day">Valid for</label>
              <select id="ja-day" value={dayIdx} onChange={(e) => setDayIdx(Number(e.target.value))}>
                {DAYS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <label htmlFor="ja-n">How many codes (1 to 200)</label>
              <input id="ja-n" type="number" min="1" max="200" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
              <div className="ja-row">
                <button type="button" className="p" onClick={create} disabled={busy}>{busy ? "Working..." : "Create vouchers"}</button>
              </div>
              {created && (
                <>
                  <label htmlFor="ja-out">New codes (one per line)</label>
                  <textarea id="ja-out" readOnly value={created} />
                  <div className="ja-row"><button type="button" onClick={copyAll}>Copy all</button></div>
                </>
              )}
            </div>

            <div className="ja-card">
              <h2>All vouchers</h2>
              <div className="ja-row" style={{ marginTop: 0 }}>
                <button type="button" onClick={loadList} disabled={busy}>{busy ? "Loading..." : stats ? "Refresh" : "Load list"}</button>
              </div>
              {stats && (
                <>
                  <p style={{ marginTop: 10 }}>Total: {stats.total} | Claimed: {stats.claimed} | Unused: {stats.unused}</p>
                  <label htmlFor="ja-f">Search a code</label>
                  <input id="ja-f" value={filter} onChange={(e) => setFilter(e.target.value.toUpperCase())} placeholder="JET-" />
                  {rows.map((r) => (
                    <div className="ja-item" key={r.code}>
                      <span className="ja-code">{r.code}</span>
                      <span className="ja-tag">{r.claimed ? "claimed" : "unused"}</span>
                      <div>{r.plan} | {r.tokens || "?"} tokens | {r.days || "?"} days</div>
                      {confirmDel === r.code ? (
                        <div className="ja-row">
                          <button type="button" className="d" onClick={() => del(r.code)} disabled={busy}>Yes, delete</button>
                          <button type="button" onClick={() => setConfirmDel("")}>Cancel</button>
                        </div>
                      ) : (
                        <div className="ja-row"><button type="button" onClick={() => setConfirmDel(r.code)}>Delete</button></div>
                      )}
                    </div>
                  ))}
                  {rows.length === 0 && <p style={{ marginTop: 10 }}>No codes to show.</p>}
                </>
              )}
            </div>

            <div className="ja-card">
              <div className="ja-row" style={{ marginTop: 0 }}>
                <button type="button" onClick={logout}>Log out</button>
                <button type="button" onClick={() => { window.location.hash = "#/"; }}>Back to app</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
