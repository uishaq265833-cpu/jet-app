import React, { useEffect, useState } from "react";
import ActivationGate from "./ActivationGate.jsx";
import AdminPage from "./AdminPage.jsx";
import InstallBanner from "./InstallBanner.jsx";
import StudyApp from "./study/StudyApp.jsx";

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (hash === "#/admin") return <AdminPage />;
  if (hash.startsWith("#/home")) return <StudyApp />;
  return (
    <>
      <ActivationGate />
      <InstallBanner />
    </>
  );
}
