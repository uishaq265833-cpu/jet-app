// Screens3.jsx - Account (name, sync, reminders), leaderboard, and the locked-plan notice.
import React, { useEffect, useState } from "react";
import { formatDateTime, loadGateState } from "../gateStorage.js";
import { BASE_CSS } from "./blocks.jsx";
import { buildReport, disableReminders, enableReminders, hasUnsyncedChanges, loadCloud, pushSupported, reminderStatus, saveCloud, setName, syncCloud } from "./cloud.js";

function useOnline() {
  const [on, setOn] = useState(() => (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean" ? navigator.onLine : true));
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return on;
}

function useCloud() {
  const [cloud, setCloud] = useState(loadCloud);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const online = useOnline();
  const sync = async () => {
    setBusy(true);
    setErr("");
    try {
      setCloud(await syncCloud());
    } catch (e) {
      setErr(e && e.message ? e.message : "Could not sync.");
    } finally {
      setBusy(false);
    }
  };
  return { cloud, setCloud, busy, err, sync, online, unsynced: hasUnsyncedChanges() };
}

function Shell({ title, children }) {
  return (
    <div className="sa">
      <style>{BASE_CSS}</style>
      <div className="sa-wrap">
        <div className="sa-top">
          <a className="sa-back" href="#/home">‹ Subjects</a>
          <h1 className="sa-title">{title}</h1>
        </div>
        {children}
      </div>
    </div>
  );
}

function SyncStatus({ cloud, online, unsynced }) {
  return (
    <>
      <p className="sa-p" style={{ marginBottom: 4 }}>
        {online ? "Online" : "Offline"} · {cloud.lastSyncAt ? `last synced ${formatDateTime(cloud.lastSyncAt)}` : "not synced yet"}
      </p>
      <p className="sa-sub">{unsynced ? "You have progress that has not been sent yet." : "Everything is synced."}</p>
    </>
  );
}

export function AccountScreen() {
  const { cloud, setCloud, busy, err, sync, online, unsynced } = useCloud();
  const [name, setNameText] = useState(cloud.name);
  const [saved, setSaved] = useState(false);
  const [rem, setRem] = useState("off");
  const [remErr, setRemErr] = useState("");
  const [remBusy, setRemBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    reminderStatus().then((s) => alive && setRem(s));
    return () => {
      alive = false;
    };
  }, []);
  const g = loadGateState();
  const a = g.activation;
  const saveName = () => {
    setCloud(setName(name));
    setSaved(true);
  };
  const toggle = async () => {
    setRemBusy(true);
    setRemErr("");
    try {
      setRem(rem === "on" ? await disableReminders() : await enableReminders());
    } catch (e) {
      setRemErr(e && e.message ? e.message : "Could not change reminders.");
    } finally {
      setRemBusy(false);
    }
  };
  const report = buildReport();
  return (
    <Shell title="Account">
      <div className="sa-card">
        <h2>Your plan</h2>
        <p className="sa-p">Plan: {(a && a.plan) || "None"} · Tokens: {g.tokens}</p>
        <p className="sa-p">Expires: {formatDateTime(a && a.expiresAt)}</p>
        <p className="sa-p">Verified online: {a && a.verified ? "Yes" : "Not yet. Open Activation and sync."}</p>
        <div className="sa-row">
          <a className="sa-btn primary" href="#/gate">Activation and sync</a>
          <a className="sa-btn" href="#/home/subjects">Change subjects</a>
        </div>
      </div>
      <div className="sa-card">
        <h2>Name on the leaderboard</h2>
        <input className="pl-input" style={{ width: "100%", padding: 12, borderRadius: 10, border: "1px solid #25344f", background: "#0c1527", color: "#e8edf8", font: "inherit" }} value={name} maxLength={24} placeholder={report.name} onChange={(e) => { setNameText(e.target.value); setSaved(false); }} aria-label="Name on the leaderboard" />
        <div className="sa-row"><button type="button" className="sa-btn primary" style={{ flex: 1 }} onClick={saveName}>Save name</button></div>
        {saved && <p className="sa-sub" style={{ marginTop: 8 }}>Saved. It shows after your next sync.</p>}
      </div>
      <div className="sa-card">
        <h2>Sync progress</h2>
        <SyncStatus cloud={cloud} online={online} unsynced={unsynced} />
        {Math.abs(cloud.skewDays) >= 1 && <p className="sa-p" style={{ color: "#f0c987", marginTop: 8 }}>Your phone's date looks {Math.abs(cloud.skewDays)} day(s) {cloud.skewDays > 0 ? "ahead" : "behind"}. Your plan dates may be wrong. Please set your phone's date to automatic.</p>}
        {err && <p className="sa-p" style={{ color: "#ffc9c7", marginTop: 8 }} role="alert">{err}</p>}
        <div className="sa-row">
          <button type="button" className="sa-btn primary" style={{ flex: 1 }} disabled={busy} onClick={sync}>{busy ? "Syncing..." : "Sync progress"}</button>
          <a className="sa-btn" style={{ flex: 1 }} href="#/home/leaderboard">Leaderboard</a>
        </div>
      </div>
      <div className="sa-card">
        <h2>Daily reminders</h2>
        <p className="sa-p">Get a notification each day to remind you of your study task.</p>
        {rem === "unsupported" ? (
          <p className="sa-sub">{pushSupported() ? "" : "This browser cannot show reminders. On iPhone, add JET to your Home Screen first."}</p>
        ) : rem === "blocked" ? (
          <p className="sa-sub">Notifications are blocked. Allow them for this app in your browser settings.</p>
        ) : (
          <div className="sa-row" style={{ marginTop: 0 }}>
            <button type="button" className="sa-btn primary" style={{ flex: 1 }} disabled={remBusy} onClick={toggle}>{rem === "on" ? "Turn reminders off" : "Turn reminders on"}</button>
          </div>
        )}
        <p className="sa-sub" style={{ marginTop: 8 }}>Reminders: {rem === "on" ? "on" : rem === "off" ? "off" : rem}</p>
        {remErr && <p className="sa-p" style={{ color: "#ffc9c7", marginTop: 8 }} role="alert">{remErr}</p>}
      </div>
    </Shell>
  );
}

export function LeaderboardPage() {
  const { cloud, busy, err, sync, online, unsynced } = useCloud();
  const rows = cloud.board && cloud.board.rows;
  return (
    <Shell title="Leaderboard">
      <div className="sa-card">
        <SyncStatus cloud={cloud} online={online} unsynced={unsynced} />
        {err && <p className="sa-p" style={{ color: "#ffc9c7", marginTop: 8 }} role="alert">{err}</p>}
        <div className="sa-row"><button type="button" className="sa-btn primary" style={{ flex: 1 }} disabled={busy} onClick={sync}>{busy ? "Syncing..." : "Sync progress"}</button></div>
      </div>
      {!rows ? (
        <div className="sa-card"><p className="sa-p">Tap Sync progress with internet to see the leaderboard.</p></div>
      ) : (
        <div className="sa-card">
          {cloud.board.me && <p className="sa-p">Your rank: {cloud.board.me.rank} of {cloud.board.total} · {cloud.board.me.tokens} tokens</p>}
          {rows.map((r) => (
            <div key={r.rank} className="pl-task" style={{ fontWeight: r.me ? 800 : 400 }}>
              <span>{r.rank}. {r.name}{r.me ? " (you)" : ""}</span>
              <span>{r.tokens} tokens{r.streak ? ` · ${r.streak}-day streak` : ""}</span>
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
}

export function LockedPlan() {
  return (
    <Shell title="Study plan">
      <div className="sa-card">
        <h2>Your plan is set by your teacher</h2>
        <p className="sa-p">Your cohort follows one study plan, so it can't be changed here. You can see it in your calendar.</p>
        <div className="sa-row"><a className="sa-btn primary" href="#/home/calendar">Open calendar</a></div>
      </div>
    </Shell>
  );
}
