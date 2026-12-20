// InstallBanner.jsx - offers "install as app" (Android/Chrome) or shows iPhone steps.
import React, { useEffect, useState } from "react";

const DISMISS_KEY = "jet.install.dismissed";

function isStandalone() {
  try {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  } catch (_) {
    return false;
  }
}

function isIos() {
  try {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent || "");
  } catch (_) {
    return false;
  }
}

function wasDismissed() {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch (_) {
    return false;
  }
}

export default function InstallBanner() {
  const [promptEvt, setPromptEvt] = useState(null);
  const [hidden, setHidden] = useState(wasDismissed);
  const [installed, setInstalled] = useState(isStandalone);

  useEffect(() => {
    const onBefore = (e) => {
      e.preventDefault();
      setPromptEvt(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvt(null);
    };
    window.addEventListener("beforeinstallprompt", onBefore);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBefore);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch (_) {
      /* ignore */
    }
    setHidden(true);
  };

  const install = async () => {
    if (!promptEvt) return;
    try {
      promptEvt.prompt();
      await promptEvt.userChoice;
    } catch (_) {
      /* ignore */
    }
    setPromptEvt(null);
  };

  if (installed || hidden) return null;
  const ios = isIos();
  if (!promptEvt && !ios) return null;

  const box = {
    position: "fixed",
    left: 12,
    right: 12,
    bottom: "max(12px, env(safe-area-inset-bottom))",
    zIndex: 50,
    maxWidth: 536,
    margin: "0 auto",
    background: "#16223a",
    border: "1px solid #27467a",
    borderRadius: 14,
    padding: 14,
    color: "#e8edf8",
    fontFamily: "system-ui, sans-serif",
    fontSize: 14,
    boxShadow: "0 6px 24px rgba(0,0,0,.45)",
  };
  const btn = {
    minHeight: 44,
    padding: "10px 14px",
    borderRadius: 10,
    border: "1px solid #25344f",
    background: "#111a2e",
    color: "#e8edf8",
    font: "inherit",
    fontWeight: 600,
    flex: 1,
  };

  return (
    <div style={box} role="dialog" aria-label="Install JET">
      <strong>Install JET on your phone</strong>
      <div style={{ color: "#9aa8c4", marginTop: 4 }}>
        {promptEvt
          ? "Open it like a normal app, even without data."
          : "Tap the Share button in Safari, then choose Add to Home Screen."}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        {promptEvt && (
          <button type="button" style={{ ...btn, background: "#4f8cff", borderColor: "#4f8cff", color: "#06101f" }} onClick={install}>
            Install
          </button>
        )}
        <button type="button" style={btn} onClick={dismiss}>{promptEvt ? "Not now" : "Got it"}</button>
      </div>
    </div>
  );
}
