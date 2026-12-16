// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";

export function useSettingsLanguage() {
  const [language,setLanguage] = useState<"fr"|"en">("fr");
  useEffect(()=>{
    const read = () => setLanguage(localStorage.getItem("frenchprep:settings-language") === "en" ? "en" : "fr");
    read();
    const listener = (event:Event) => setLanguage((event as CustomEvent<"fr"|"en">).detail);
    window.addEventListener("frenchprep:settings-language",listener);
    return ()=>window.removeEventListener("frenchprep:settings-language",listener);
  },[]);
  return language;
}
