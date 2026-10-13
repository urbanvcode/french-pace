"use client";


import VisualSelect from "@/components/ui/VisualSelect";
import { Accessibility, BookOpen, Languages, Type, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSettingsLanguage } from "./useSettingsLanguage";

export type LearningPreferencesValue = { textSize: "default" | "large"; reducedMotion: boolean; defaultLevel: string; translationHints: boolean; audioAutoplay: boolean };
export const LEARNING_PREFERENCES_KEY = "frenchprep:learning-preferences";
export const DEFAULT_LEARNING_PREFERENCES: LearningPreferencesValue = { textSize: "default", reducedMotion: false, defaultLevel: "B1", translationHints: true, audioAutoplay: false };
export function getLearningPreferences(): LearningPreferencesValue {
  if (typeof window === "undefined") return DEFAULT_LEARNING_PREFERENCES;
  try { return { ...DEFAULT_LEARNING_PREFERENCES, ...JSON.parse(localStorage.getItem(LEARNING_PREFERENCES_KEY) || "{}") }; } catch { return DEFAULT_LEARNING_PREFERENCES; }
}
function applyPreferences(value: LearningPreferencesValue) {
  document.documentElement.dataset.textSize = value.textSize;
  document.documentElement.dataset.reducedMotion = String(value.reducedMotion);
  document.documentElement.dataset.translationHints = String(value.translationHints);
  document.documentElement.dataset.audioAutoplay = String(value.audioAutoplay);
  window.dispatchEvent(new CustomEvent("frenchprep:learning-preferences", { detail: value }));
}
export default function LearningPreferences() {
  const language=useSettingsLanguage(); const en=language==="en";
  const [prefs,setPrefs]=useState<LearningPreferencesValue>(DEFAULT_LEARNING_PREFERENCES);
  useEffect(()=>{ const next=getLearningPreferences(); setPrefs(next); applyPreferences(next); },[]);
  function update<K extends keyof LearningPreferencesValue>(field:K,value:LearningPreferencesValue[K]) { const next={...prefs,[field]:value}; localStorage.setItem(LEARNING_PREFERENCES_KEY,JSON.stringify(next)); setPrefs(next); applyPreferences(next); }
  const rows=[
    {key:"textSize" as const,icon:Type,title:en?"Text size":"Taille du texte",help:en?"Increase reading text across the app.":"Agrandit le texte de lecture dans l’application."},
    {key:"reducedMotion" as const,icon:Accessibility,title:en?"Reduce motion":"Réduire les animations",help:en?"Limit non-essential movement and transitions.":"Limite les mouvements et transitions non essentiels."},
    {key:"translationHints" as const,icon:Languages,title:en?"Translation hints":"Aides à la traduction",help:en?"Show English hints where a learning activity supports them.":"Affiche des aides en anglais lorsque l’activité les propose."},
    {key:"audioAutoplay" as const,icon:Volume2,title:en?"Audio autoplay":"Lecture audio automatique",help:en?"Allow learning activities to play their French audio automatically.":"Autorise les activités à lire automatiquement leur audio français."},
  ];
  return <div className="settings-content stack"><section className="panel settings-intro"><span className="eyebrow">{en?"LEARN YOUR WAY":"APPRENEZ À VOTRE RYTHME"}</span><h2>{en?"Learning & accessibility":"Apprentissage et accessibilité"}</h2><p>{en?"Set comfortable defaults. Activities can still override them when needed.":"Définissez vos préférences. Chaque activité peut toujours les remplacer si nécessaire."}</p></section>
    <section className="panel settings-option-section"><h3>{en?"Study defaults":"Préférences d’étude"}</h3><label className="settings-level-setting"><span className="settings-choice-icon"><BookOpen size={18}/></span><span><b>{en?"Default CEFR level":"Niveau CECR par défaut"}</b><small>{en?"Used as the starting level in new practice activities.":"Utilisé comme niveau de départ dans les nouvelles activités."}</small></span><VisualSelect value={prefs.defaultLevel} onChange={e=>update("defaultLevel",e.target.value)} aria-label={en?"Default CEFR level":"Niveau CECR par défaut"}>{["A1","A2","B1","B2","C1","C2"].map(level=><option key={level}>{level}</option>)}</VisualSelect></label></section>
    <section className="panel settings-option-section"><h3>{en?"Accessibility and study aids":"Accessibilité et aides à l’étude"}</h3><div className="settings-preference-list">{rows.map(({key,icon:Icon,title,help})=><label className="settings-preference-row" key={key}><span className="settings-choice-icon"><Icon size={18}/></span><span className="settings-preference-copy"><b>{title}</b><small>{help}</small></span>{key==="textSize"?<VisualSelect value={prefs.textSize} onChange={e=>update("textSize",e.target.value as LearningPreferencesValue["textSize"])} aria-label={title}><option value="default">{en?"Default":"Normal"}</option><option value="large">{en?"Larger":"Plus grand"}</option></VisualSelect>:<input type="checkbox" checked={prefs[key] as boolean} onChange={e=>update(key,e.target.checked as never)} aria-label={title}/>}</label>)}</div></section>
  </div>;
}
