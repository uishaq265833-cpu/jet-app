import React, { useEffect, useState } from "react";
import ActivationGate from "./ActivationGate.jsx";
import AdminPage from "./AdminPage.jsx";
import InstallBanner from "./InstallBanner.jsx";

function StudyHome() {
  return (
    <div style={{ minHeight: "100dvh", background: "#0b1220", color: "#e8edf8", padding: 20, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: "1.3rem" }}>Study dashboard</h1>
      <p>Your study pages will appear here.</p>
      <a href="#/" style={{ color: "#4f8cff" }}>Back to Activation Gate</a>
    </div>
  );
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (hash === "#/admin") return <AdminPage />;
  if (hash === "#/home") return <StudyHome />;
  return (
    <>
      <ActivationGate />
      <InstallBanner />
    </>
  );
}
