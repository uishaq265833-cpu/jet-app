/* ----------------------------- Gate screen ------------------------- */

const maskCode = (c) => (typeof c === "string" && c.length > 4 ? `JET-****-****-${c.slice(-4)}` : "JET-****");

function GateScreen({ syncEndpoint = "/api/activation/sync", onOpenDashboard }) {
  const [state, setState, persisted] = useGateStore();
  const online = useOnline();
  const now = useNow(1000);

  const [code, setCode] = useState("");
  const [notice, setNotice] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [confirmLock, setConfirmLock] = useState(false);

  const mounted = useRef(true);
  const abortRef = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const say = useCallback((type, text) => {
    if (mounted.current) setNotice({ type, text });
  }, []);

  const activation = state.activation;
  const expiresMs = parseDate(activation && activation.expiresAt);
  const expired = expiresMs !== null && now >= expiresMs;
  const parts = countdownParts(expiresMs, now);
  const countdownText = formatCountdown(parts);
  const pending = state.queue.length;
  const canStudy = !state.locked && state.tokens > 0 && !expired;

  let banner;
  if (state.locked) {
    banner = { tone: "warn", title: "Study access is locked", text: "Enter a new activation code to reactivate, or tap Unlock if you still have tokens and an active plan." };
  } else if (expired && activation) {
    banner = { tone: "warn", title: "Your plan has expired", text: "Enter a new activation code. Without data, a valid code still works right away and syncs later." };
  } else if (state.tokens === 0 && !online) {
    banner = { tone: "info", title: "You are offline and have 0 tokens", text: "You can still activate: type your voucher code below and tap Activate. Or connect to the internet once and tap Sync." };
  } else if (state.tokens === 0) {
    banner = { tone: "info", title: "Activate to start studying", text: "Enter your voucher code below. If you already activated on another device, tap Sync." };
  } else {
    banner = { tone: "ok", title: "Study access is active", text: `You have ${state.tokens} tokens. You can open the study dashboard.` };
  }

  const handleActivate = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const result = validateVoucher(code);
    if (!result.ok) return say("error", result.error);
    if (state.usedCodes.includes(result.code)) {
      return say("error", "This code was already used on this device.");
    }
    const t = Date.now();
    const prevExpiry = parseDate(state.activation && state.activation.expiresAt);
    const base = Math.max(t, prevExpiry || 0);
    const expiresAt = new Date(base + result.grant.days * 86400000).toISOString();
    const activatedAt = new Date(t).toISOString();

    setState((prev) => ({
      ...prev,
      tokens: prev.tokens + result.grant.tokens,
      locked: false,
      activation: {
        code: result.code,
        activatedAt,
        expiresAt,
        plan: result.grant.plan,
        cohort: result.grant.cohort,
        verified: false,
      },
      queue: [
        ...prev.queue,
        { id: `${t}-${result.code}`, code: result.code, createdAt: activatedAt, tokensGranted: result.grant.tokens, status: "pending" },
      ].slice(-100),
      usedCodes: [...prev.usedCodes, result.code].slice(-200),
    }));
    setCode("");
    setConfirmLock(false);
    say(
      "success",
      online
        ? `Activated: ${result.grant.plan}, ${result.grant.tokens} tokens. Tap Sync to verify it online.`
        : `Activated offline: ${result.grant.plan}, ${result.grant.tokens} tokens. It will be verified when you tap Sync with internet.`
    );
  };

  const handleClear = () => {
    setCode("");
    setNotice(null);
  };

  const handleSync = async () => {
    if (syncing) return;
    const attemptAt = new Date().toISOString();
    if (!online) {
      const msg = "You are offline. Connect to the internet, then tap Sync again.";
      setState((p) => ({ ...p, lastSyncAttemptAt: attemptAt, lastSyncError: msg }));
      return say("error", msg);
    }
    const items = state.queue;
    if (items.length === 0) {
      setState((p) => ({ ...p, lastSyncAttemptAt: attemptAt, lastSyncAt: attemptAt, lastSyncError: null }));
      return say("info", "Nothing to sync. All activations are verified.");
    }

    setSyncing(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(syncEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        signal: ctrl.signal,
        body: JSON.stringify({ items: items.map(({ id, code: c, createdAt }) => ({ id, code: c, createdAt })) }),
      });
      if (!res.ok) throw new Error(`The server answered with status ${res.status}.`);
      const data = await res.json();
      const results = Array.isArray(data && data.results) ? data.results : [];
      const byId = new Map();
      results.forEach((r) => {
        if (r && typeof r.id === "string" && (r.status === "verified" || r.status === "rejected")) byId.set(r.id, r);
      });
      let verified = 0;
      let rejected = 0;
      items.forEach((it) => {
        const r = byId.get(it.id);
        if (r) (r.status === "verified" ? (verified += 1) : (rejected += 1));
      });
      if (!mounted.current) return;

      setState((prev) => {
        let tokens = prev.tokens;
        let act = prev.activation;
        const queue = [];
        prev.queue.forEach((it) => {
          const r = byId.get(it.id);
          if (!r) return queue.push(it);
          if (r.status === "verified") {
            if (act && act.code === it.code) {
              act = {
                ...act,
                verified: true,
                plan: typeof r.plan === "string" && r.plan ? r.plan : act.plan,
                cohort: typeof r.cohort === "string" && r.cohort ? r.cohort : act.cohort,
                expiresAt: parseDate(r.expiresAt) !== null ? r.expiresAt : act.expiresAt,
              };
            }
          } else {
            tokens = Math.max(0, tokens - it.tokensGranted);
            if (act && act.code === it.code) act = null;
          }
        });
        return { ...prev, tokens, activation: act, queue, lastSyncAttemptAt: attemptAt, lastSyncAt: new Date().toISOString(), lastSyncError: null };
      });

      if (rejected > 0) {
        say("error", `${rejected} code(s) were rejected by the server and their tokens were removed. ${verified} verified.`);
      } else {
        say("success", `Sync complete. ${verified} activation(s) verified.`);
      }
    } catch (err) {
      const msg =
        err && err.name === "AbortError"
          ? "Sync took too long or was cancelled. Check your connection and try again."
          : `Sync failed. ${err && err.message ? err.message : "Try again."}`;
      if (mounted.current) {
        setState((p) => ({ ...p, lastSyncAttemptAt: attemptAt, lastSyncError: msg }));
        say("error", msg);
      }
    } finally {
      clearTimeout(timer);
      if (mounted.current) setSyncing(false);
    }
  };

  const handleLockButton = () => {
    if (state.locked) {
      if (state.tokens > 0 && !expired) {
        setState((p) => ({ ...p, locked: false }));
        say("success", "Study access unlocked.");
      } else {
        say("error", "You need tokens and an active plan to unlock. Enter an activation code.");
      }
    } else {
      setConfirmLock(true);
    }
  };

  const confirmLockNow = () => {
    setState((p) => ({ ...p, locked: true }));
    setConfirmLock(false);
    say("info", "Study access is locked.");
  };

  const openDashboard = () => {
    if (!canStudy) return;
    try {
      if (typeof onOpenDashboard === "function") onOpenDashboard();
      else window.location.hash = "#/home";
    } catch (err) {
      say("error", "Could not open the dashboard. Reload the app and try again.");
    }
  };

  const syncLabel = syncing ? "Syncing..." : "Sync";

  return (
    <div className="jg">
      <style>{CSS}</style>
      <div className="jg-wrap">
        <header className="jg-card">
          <h1 className="jg-title">JET • Activation Gate</h1>
          <p className="jg-sub">JAMB Excellence Tutorial • Building Scholars. Securing Admissions.</p>
          <div className="jg-pills">
            <span className="jg-pill">Tokens: {state.tokens}</span>
            <span className="jg-pill">Queue: {pending}</span>
            <span className={`jg-pill ${online ? "" : "off"}`} role="status">
              <span className="jg-dot" aria-hidden="true" />
              {online ? "Online" : "Offline"}
            </span>
            <button
              type="button"
              className={`jg-pill ${online ? "" : "dim"}`}
              onClick={handleSync}
              disabled={syncing}
              aria-busy={syncing}
            >
              {syncLabel}
            </button>
            <button type="button" className="jg-pill danger" onClick={handleLockButton}>
              {state.locked ? "Unlock" : "Lock"}
            </button>
          </div>
        </header>

        <section className="jg-card jg-strip" aria-label="Date and plan time left">
          <span className="jg-today">Today: {todayString(now)}</span>
          <span className="jg-count" aria-live="off">{countdownText}</span>
        </section>

        {confirmLock && (
          <section className="jg-banner warn" role="alertdialog" aria-labelledby="jg-lock-t">
            <h2 id="jg-lock-t">Lock study access?</h2>
            <p>You will not be able to open study pages until you unlock or activate again. Your tokens are kept.</p>
            <div className="jg-row">
              <button type="button" className="jg-btn danger" onClick={confirmLockNow}>Yes, lock</button>
              <button type="button" className="jg-btn" onClick={() => setConfirmLock(false)}>Cancel</button>
            </div>
          </section>
        )}

        <section className={`jg-banner ${banner.tone}`} aria-live="polite">
          <h2>{banner.title}</h2>
          <p>{banner.text}</p>
        </section>

        {!persisted && (
          <section className="jg-banner warn">
            <p>Your browser is blocking storage, so activation will be lost when you close the app. Turn off private mode or free up space.</p>
          </section>
        )}

        <form className="jg-card" onSubmit={handleActivate} noValidate>
          <h2 className="jg-h">Activate with a code</h2>
          <label className="jg-label" htmlFor="jg-code">Activation code or access token</label>
          <input
            id="jg-code"
            className="jg-input"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="JET-XXXX-XXXX-XXXX"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={24}
            enterKeyHint="go"
            aria-invalid={notice && notice.type === "error" ? "true" : "false"}
          />
          <div className="jg-row">
            <button type="submit" className="jg-btn primary">Activate</button>
            <button type="button" className="jg-btn" onClick={handleClear}>Clear</button>
          </div>
          {notice && (
            <div className={`jg-msg ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
              {notice.text}
            </div>
          )}
          <p className="jg-help">Works without data. Your code is checked on this phone first, then verified online when you tap Sync.</p>
        </form>

        <section className="jg-card">
          <h2 className="jg-h">Your plan</h2>
          <dl className="jg-dl">
            <dt>Last activation</dt>
            <dd>{formatDateTime(activation && activation.activatedAt)}</dd>
            <dt>Plan</dt>
            <dd>{(activation && activation.plan) || "None yet"}</dd>
            <dt>Cohort</dt>
            <dd>{(activation && activation.cohort) || "None yet"}</dd>
            <dt>Time left</dt>
            <dd>{!activation ? "No active plan" : expired ? "Expired" : countdownText}</dd>
            <dt>Verified online</dt>
            <dd>{!activation ? "-" : activation.verified ? "Yes" : "Not yet"}</dd>
          </dl>
        </section>

        <section className="jg-card">
          <details>
            <summary>Queue and sync details</summary>
            <dl className="jg-dl" style={{ marginTop: 10 }}>
              <dt>Pending items</dt>
              <dd>{pending}</dd>
              <dt>Last attempt</dt>
              <dd>{formatDateTime(state.lastSyncAttemptAt)}</dd>
              <dt>Last success</dt>
              <dd>{formatDateTime(state.lastSyncAt)}</dd>
              <dt>Status</dt>
              <dd>{syncing ? "Syncing..." : state.lastSyncError ? state.lastSyncError : online ? "Ready to sync" : "Offline. Sync is paused."}</dd>
            </dl>
            {pending > 0 && (
              <ul className="jg-list">
                {state.queue.map((q) => (
                  <li key={q.id}>{maskCode(q.code)} • waiting since {formatDateTime(q.createdAt)}</li>
                ))}
              </ul>
            )}
          </details>
        </section>

        <section className="jg-card">
          <button type="button" className="jg-btn primary" style={{ width: "100%" }} onClick={openDashboard} disabled={!canStudy}>
            Go to study dashboard
          </button>
          {!canStudy && (
            <p className="jg-help">
              {state.locked
                ? "Locked. Unlock or activate again to continue."
                : expired
                ? "Your plan has expired. Enter a new code to continue."
                : "You need at least 1 token. Enter an activation code to continue."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

/* --------------------------- Error boundary ------------------------ */

class GateErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: 0 };
    this.reset = this.reset.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("JET Activation Gate crashed:", error, info && info.componentStack);
  }

  reset() {
    resetGateState();
    this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          style={{
            minHeight: "100dvh", background: "#0b1220", color: "#e8edf8", padding: 20,
            fontFamily: "system-ui, sans-serif", boxSizing: "border-box",
          }}
        >
          <div style={{ maxWidth: 520, margin: "0 auto", background: "#111a2e", border: "1px solid #6b2b2b", borderRadius: 14, padding: 16 }}>
            <h1 style={{ margin: "0 0 8px", fontSize: "1.2rem" }}>JET • Activation Gate</h1>
            <p style={{ margin: "0 0 12px", color: "#9aa8c4" }}>
              This screen hit a problem and could not load. Reset the view to try again. Your device will forget saved gate data.
            </p>
            <button
              type="button"
              onClick={this.reset}
              style={{ width: "100%", minHeight: 46, borderRadius: 10, border: 0, background: "#4f8cff", color: "#06101f", font: "inherit", fontWeight: 700 }}
            >
              Reset Gate View
            </button>
          </div>
        </div>
      );
    }
    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}

/* ------------------------------ Export ----------------------------- */

export default function ActivationGate(props) {
  return (
    <GateErrorBoundary>
      <GateScreen {...props} />
    </GateErrorBoundary>
  );
}

export { loadGateState, saveGateState, sanitizeState, defaultGateState };
