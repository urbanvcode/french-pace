"use client";

import { applyShelfSide, normalizeShelfSide } from "@/lib/menu-layout";
import { useEffect } from "react";
import { DEFAULT_LEARNING_PREFERENCES, LEARNING_PREFERENCES_KEY } from "@/components/settings/LearningPreferences";
import {
  applyFrost,
  applyPageGlass,
  applyWashStrength,
  normalizeFrost,
  normalizeWashStrength,
} from "@/lib/frost";

const APPEARANCE_KEY="frenchprep:appearance";
function applyAppearance() {
  try {
    const value=JSON.parse(localStorage.getItem(APPEARANCE_KEY)||"{}");
    const theme=["light","dark","system"].includes(value.theme)?value.theme:"light";
    const accent=["green","blue","violet","terracotta"].includes(value.accent)?value.accent:"green";
    const dark=theme==="dark"||(theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme=dark?"dark":"light"; document.documentElement.dataset.accent=accent; document.documentElement.dataset.themeChoice=theme;
    document.documentElement.style.colorScheme=dark?"dark":"light";
    applyFrost(normalizeFrost(value.frost));
    applyPageGlass(value.pageGlass !== false);
    applyWashStrength(normalizeWashStrength(value.washStrength));
    applyShelfSide(normalizeShelfSide(value.shelfSide));
  } catch { document.documentElement.dataset.theme="light"; document.documentElement.dataset.accent="green"; }
}
function applyLearning() {
  try { const prefs={...DEFAULT_LEARNING_PREFERENCES,...JSON.parse(localStorage.getItem(LEARNING_PREFERENCES_KEY)||"{}")}; document.documentElement.dataset.textSize=prefs.textSize; document.documentElement.dataset.reducedMotion=String(prefs.reducedMotion); document.documentElement.dataset.translationHints=String(prefs.translationHints); document.documentElement.dataset.audioAutoplay=String(prefs.audioAutoplay); }
  catch { document.documentElement.dataset.textSize="default"; }
}
export default function AppPreferences() {
  useEffect(()=>{
    applyAppearance(); applyLearning();
    const media=window.matchMedia("(prefers-color-scheme: dark)"); const onSystem=()=>{try{if(JSON.parse(localStorage.getItem(APPEARANCE_KEY)||"{}").theme==="system")applyAppearance();}catch{}};
    const onAppearance=()=>applyAppearance(); const onLearning=()=>applyLearning();
    media.addEventListener("change",onSystem); window.addEventListener("frenchprep:appearance",onAppearance); window.addEventListener("frenchprep:learning-preferences",onLearning);
    return()=>{media.removeEventListener("change",onSystem);window.removeEventListener("frenchprep:appearance",onAppearance);window.removeEventListener("frenchprep:learning-preferences",onLearning);};
  },[]);
  return null;
}
