// StudyWithContent.jsx - loads saved lessons, shows the study screens, and offers "Update lessons".
import React, { useEffect, useState } from "react";
import StudyApp from "./StudyApp.jsx";
import { applyTopics, loadContent, syncContent } from "./contentStore.js";
import { planLocked, setRuntimeSettings, syncCloud } from "./cloud.js";
import { AccountScreen, LeaderboardPage, LockedPlan } from "./Screens3.jsx";

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
}

function when(iso) {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "never";
  try {
    return new Date(t).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch (_) {
    return "recently";
  }
}

export function UpdateBar({ lastSyncAt, busy, status, onUpdate }) {
  const box = {
    position: "fixed", left: 12, right: 12, bottom: "max(12px, env(safe-area-inset-bottom))", zIndex: 40,
    maxWidth: 576, margin: "0 auto", background: "#16223a", border: "1px solid #27467a", borderRadius: 14,
    padding: 12, color: "#e8edf8", fontFamily: "system-ui, sans-serif", fontSize: 14, boxShadow: "0 6px 24px rgba(0,0,0,.45)",
  };
  const btn = {
    minHeight: 44, padding: "8px 14px", borderRadius: 10, border: "1px solid #1d4fd8", background: "#1d4fd8",
    color: "#fff", font: "inherit", fontWeight: 700, flex: "none",
  };
  const link = { color: "#7fb0ff", fontWeight: 600, textDecoration: "none" };
  return (
    <div style={box}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700 }}>Lessons</div>
          <div style={{ color: "#9aa8c4", fontSize: 13 }}>Last updated: {when(lastSyncAt)}</div>
        </div>
        <button type="button" style={{ ...btn, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={onUpdate}>
          {busy ? "Updating..." : "Update lessons"}
        </button>
      </div>
      <div style={{ marginTop: 8, display: "flex", gap: 16, fontSize: 13 }}>
        <a style={link} href="#/home/leaderboard">Leaderboard</a>
        <a style={link} href="#/home/account">Account and reminders</a>
      </div>
      {status && (
        <div style={{ marginTop: 8, color: status.ok ? "#7fe0ab" : "#ffc9c7", fontSize: 13 }} role="status">{status.text}</div>
      )}
    </div>
  );
}

export default function StudyWithContent() {
  const hash = useHash();
  const [ready, setReady] = useState(false);
  const [version, setVersion] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let alive = true;
    loadContent().then((content) => {
      if (!alive) return;
      applyTopics(content);
      setRuntimeSettings(content.state.settings);
      setLastSyncAt(content.state.lastSyncAt);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const update = async () => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const r = await syncContent();
      let extra = r.missingImages ? ` ${r.missingImages} picture(s) could not be downloaded. Try again.` : "";
      let cloudOk = true;
      try {
        await syncCloud(); // school settings, plan, leaderboard and your progress report
      } catch (e) {
        cloudOk = false;
        extra += ` Progress sync did not finish: ${e && e.message ? e.message : "try again"}`;
      }
      setRuntimeSettings(r.fresh.state.settings);
      setLastSyncAt(r.fresh.state.lastSyncAt);
      setVersion((v) => v + 1);
      setStatus({ ok: r.missingImages === 0 && cloudOk, text: `Updated. ${r.added} new or changed, ${r.removed} removed.${extra}` });
    } catch (e) {
      setStatus({ ok: false, text: e && e.message ? e.message : "Could not update. Try again." });
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return <div style={{ minHeight: "100dvh", background: "#0b1220", color: "#9aa8c4", padding: 24, fontFamily: "system-ui, sans-serif" }}>Loading lessons...</div>;
  }
  if (hash === "#/home/account") return <AccountScreen />;
  if (hash === "#/home/leaderboard") return <LeaderboardPage />;
  if (hash === "#/home/plan" && planLocked()) return <LockedPlan />;
  return (
    <>
      <StudyApp key={version} />
      {hash === "#/home" && <UpdateBar lastSyncAt={lastSyncAt} busy={busy} status={status} onUpdate={update} />}
    </>
  );
}
