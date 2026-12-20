// ActivationGate.jsx
// JET • Activation Gate for JAMB Excellence Tutorial.

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  countdownParts,
  defaultGateState,
  formatCountdown,
  formatDateTime,
  loadGateState,
  parseDate,
  resetGateState,
  sanitizeState,
  saveGateState,
  todayString,
  validateVoucher,
  GATE_KEY,
} from "./gateStorage";

/* ------------------------------ Hooks ------------------------------ */

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function useOnline() {
  const read = () => (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean" ? navigator.onLine : true);
  const [online, setOnline] = useState(read);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function useGateStore() {
  const [state, setState] = useState(() => loadGateState());
  const [persisted, setPersisted] = useState(true);

  useEffect(() => {
    setPersisted(saveGateState(state));
  }, [state]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === GATE_KEY || e.key === null) setState(loadGateState());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return [state, setState, persisted];
}

/* ------------------------------ Styles ----------------------------- */

const CSS = `
.jg{--bg:#0b1220;--card:#111a2e;--card2:#16223a;--line:#25344f;--text:#e8edf8;--muted:#9aa8c4;
--accent:#4f8cff;--ok:#2fbf71;--warn:#f0a93a;--err:#f0605d;
min-height:100vh;min-height:100dvh;background:var(--bg);color:var(--text);
font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:15px;line-height:1.45;
padding:max(14px,env(safe-area-inset-top)) 14px max(20px,env(safe-area-inset-bottom));overflow-x:hidden}
.jg *{box-sizing:border-box}
.jg-wrap{max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:12px;min-width:0}
.jg-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;min-width:0;overflow-wrap:anywhere}
.jg-title{margin:0;font-size:1.3rem;font-weight:700;letter-spacing:.2px}
.jg-sub{margin:4px 0 0;color:var(--muted);font-size:.85rem}
.jg-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.jg-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid var(--line);
background:var(--card2);color:var(--text);font:inherit;font-size:.82rem;min-height:34px}
.jg-dot{width:8px;height:8px;border-radius:50%;background:var(--ok)}
.jg-pill.off .jg-dot{background:var(--warn)}
button.jg-pill{cursor:pointer}
button.jg-pill:focus-visible,.jg-btn:focus-visible,.jg-input:focus-visible,.jg summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button.jg-pill[disabled]{opacity:.6;cursor:progress}
button.jg-pill.dim{opacity:.7}
button.jg-pill.danger{border-color:#6b2b2b;color:#ffb4b2}
.jg-strip{display:flex;flex-direction:column;gap:2px}
.jg-today{color:var(--muted);font-size:.85rem}
.jg-count{font-size:clamp(.95rem,4.4vw,1.15rem);font-weight:600;font-variant-numeric:tabular-nums}
.jg-banner{border-radius:12px;padding:12px 14px;border:1px solid var(--line);background:var(--card2)}
.jg-banner h2{margin:0 0 4px;font-size:1rem}
.jg-banner p{margin:0;color:var(--muted);font-size:.9rem}
.jg-banner.ok{border-color:#245c41}.jg-banner.warn{border-color:#6a4d17}.jg-banner.err{border-color:#6b2b2b}.jg-banner.info{border-color:#27467a}
.jg-h{margin:0 0 10px;font-size:1rem}
.jg-label{display:block;margin-bottom:6px;color:var(--muted);font-size:.85rem}
.jg-input{width:100%;padding:13px 12px;border-radius:10px;border:1px solid var(--line);background:#0c1527;color:var(--text);
font-size:1rem;letter-spacing:1px;font-family:ui-monospace,Menlo,Consolas,monospace}
.jg-row{display:flex;gap:8px;margin-top:10px}
.jg-btn{flex:1;min-height:46px;padding:10px 14px;border-radius:10px;border:1px solid var(--line);background:var(--card2);
color:var(--text);font:inherit;font-weight:600;cursor:pointer}
.jg-btn.primary{background:var(--accent);border-color:var(--accent);color:#06101f}
.jg-btn.danger{background:#7b2b2a;border-color:#7b2b2a}
.jg-btn[disabled]{opacity:.5;cursor:not-allowed}
.jg-msg{margin-top:10px;padding:10px 12px;border-radius:10px;font-size:.88rem;border:1px solid var(--line)}
.jg-msg.error{border-color:#6b2b2b;background:#2a1618}.jg-msg.success{border-color:#245c41;background:#12281d}
.jg-msg.info{border-color:#27467a;background:#12213b}
.jg-dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:8px 10px;margin:0;font-size:.88rem}
.jg-dl dt{color:var(--muted)}.jg-dl dd{margin:0}
.jg details summary{cursor:pointer;font-weight:600;list-style:none}
.jg details summary::-webkit-details-marker{display:none}
.jg details summary::before{content:"+ ";color:var(--muted)}.jg details[open] summary::before{content:"- "}
.jg-list{margin:10px 0 0;padding:0;list-style:none;font-size:.85rem;color:var(--muted)}
.jg-list li{padding:6px 0;border-top:1px solid var(--line)}
.jg-help{margin:8px 0 0;color:var(--muted);font-size:.82rem}
@media (prefers-reduced-motion:no-preference){.jg-btn,.jg-pill{transition:opacity .15s}}
`;
