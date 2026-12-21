import React, { useEffect, useState } from "react";
import ActivationGate from "./ActivationGate.jsx";
import AdminPage from "./AdminPage.jsx";
import AdminContent from "./AdminContent.jsx";
import InstallBanner from "./InstallBanner.jsx";
import StudyWithContent from "./study/StudyWithContent.jsx";

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (hash === "#/admin") return <AdminPage />;
  if (hash === "#/admin/content") return <AdminContent />;
  if (hash.startsWith("#/home")) return <StudyWithContent />;
  return (
    <>
      <ActivationGate />
      <InstallBanner />
    </>
  );
}
