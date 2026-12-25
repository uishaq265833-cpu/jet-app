import React, { useEffect, useState } from "react";
import ActivationGate from "./ActivationGate.jsx";
import AdminPage from "./AdminPage.jsx";
import AdminContent from "./AdminContent.jsx";
import AdminSchool from "./AdminSchool.jsx";
import InstallBanner from "./InstallBanner.jsx";
import StudyWithContent from "./study/StudyWithContent.jsx";
import { loadGateState, parseDate } from "./gateStorage.js";

function gateAllows() {
  try {
    const g = loadGateState();
    const exp = parseDate(g.activation && g.activation.expiresAt);
    return !g.locked && g.tokens > 0 && !(exp !== null && Date.now() >= exp);
  } catch (_) {
    return false;
  }
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  const [allowed, setAllowed] = useState(gateAllows);

  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  // Watch for activation finishing, so the gate can step aside.
  useEffect(() => {
    const id = setInterval(() => setAllowed(gateAllows()), 1000);
    return () => clearInterval(id);
  }, []);

  // Activated students go straight to their subjects. "#/gate" always opens the gate.
  const atStart = hash === "" || hash === "#" || hash === "#/";
  useEffect(() => {
    if (allowed && atStart) window.location.replace("#/home");
  }, [allowed, atStart]);

  if (hash === "#/admin") return <AdminPage />;
  if (hash === "#/admin/content") return <AdminContent />;
  if (hash === "#/admin/school") return <AdminSchool />;
  if (hash.startsWith("#/home")) {
    return (
      <>
        <StudyWithContent />
        {hash === "#/home" && (
          <div style={{ position: "fixed", left: 0, right: 0, bottom: 96, height: 0, transform: "translateZ(0)", zIndex: 45 }}>
            <InstallBanner />
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <ActivationGate />
      <InstallBanner />
    </>
  );
}
