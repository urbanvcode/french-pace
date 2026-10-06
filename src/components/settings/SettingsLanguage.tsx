"use client";

import { Languages } from "lucide-react";
import { useEffect, useState } from "react";

export default function SettingsLanguage() {
  const [language,setLanguage] = useState<"fr"|"en">("fr");
  useEffect(()=>{ const saved = localStorage.getItem("frenchprep:settings-language") === "en" ? "en" : "fr"; setLanguage(saved); document.body.dataset.settingsLanguage=saved; },[]);
  function change(next:"fr"|"en") { setLanguage(next); localStorage.setItem("frenchprep:settings-language",next); document.body.dataset.settingsLanguage=next; window.dispatchEvent(new CustomEvent("frenchprep:settings-language",{detail:next})); }
  return <div className="settings-language"><Languages size={16}/><button className={language==="fr"?"active":""} onClick={()=>change("fr")}>FR</button><button className={language==="en"?"active":""} onClick={()=>change("en")}>EN</button></div>;
}
