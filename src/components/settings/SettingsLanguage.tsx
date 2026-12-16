// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import Tabs from "@/components/ui/Tabs";

/** The language of Réglages itself, FR or EN, on this device. */
export default function SettingsLanguage() {
  const [language, setLanguage] = useState<"fr" | "en">("fr");
  useEffect(() => {
    const saved = localStorage.getItem("frenchprep:settings-language") === "en" ? "en" : "fr";
    setLanguage(saved);
    document.body.dataset.settingsLanguage = saved;
  }, []);
  function change(next: "fr" | "en") {
    setLanguage(next);
    localStorage.setItem("frenchprep:settings-language", next);
    document.body.dataset.settingsLanguage = next;
    window.dispatchEvent(new CustomEvent("frenchprep:settings-language", { detail: next }));
  }
  return (
    <Tabs
      label={language === "en" ? "Language of the settings" : "Langue des réglages"}
      value={language}
      onChange={change}
      items={[
        { id: "fr", label: "FR" },
        { id: "en", label: "EN" },
      ]}
    />
  );
}
