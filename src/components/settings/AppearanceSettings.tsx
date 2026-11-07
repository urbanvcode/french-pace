"use client";

import { Check, CircleOff, LayoutTemplate, Monitor, Moon, Rows3, Sparkles, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { readWordCardAura, saveWordCardAura } from "@/lib/word-card-aura";
import { readWordHoverStyle, saveWordHoverStyle, type WordHoverStyle } from "@/lib/word-hover-style";
import FrostSetting from "./FrostSetting";
import MenuLayoutSetting from "./MenuLayoutSetting";
import { QueueSettingsSection } from "@/components/QueueSettings";
import { useSettingsLanguage } from "./useSettingsLanguage";

type Theme = "light" | "dark" | "system";
type Accent = "green" | "blue" | "violet" | "terracotta";
const themes: { id: Theme; icon: typeof Sun; fr: string; en: string; noteFr: string; noteEn: string }[] = [
  { id: "light", icon: Sun, fr: "Clair", en: "Light", noteFr: "Interface lumineuse", noteEn: "Bright interface" },
  { id: "dark", icon: Moon, fr: "Sombre", en: "Dark", noteFr: "Confort en faible lumière", noteEn: "Comfort in low light" },
  { id: "system", icon: Monitor, fr: "Système", en: "System", noteFr: "Suit votre appareil", noteEn: "Follows your device" },
];
const accents: { id: Accent; fr: string; en: string; color: string }[] = [
  { id: "green", fr: "Forêt", en: "Forest", color: "#484850" },
  { id: "blue", fr: "Océan", en: "Ocean", color: "#276b9a" },
  { id: "violet", fr: "Prune", en: "Plum", color: "#6956a8" },
  { id: "terracotta", fr: "Terre cuite", en: "Terracotta", color: "#a84f35" },
];
const key = "frenchprep:appearance";
function read() { try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; } }
function apply(theme: Theme, accent: Accent) {
  const dark=theme==="dark"||(theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark?"dark":"light";
  document.documentElement.dataset.themeChoice = theme;
  document.documentElement.dataset.accent = accent;
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  window.dispatchEvent(new CustomEvent("frenchprep:appearance", { detail: { theme, accent } }));
}
export default function AppearanceSettings() {
  const language = useSettingsLanguage(); const en = language === "en";
  const [theme, setTheme] = useState<Theme>("light"); const [accent, setAccent] = useState<Accent>("green");
  const [aura, setAura] = useState(true);
  const [hoverStyle, setHoverStyle] = useState<WordHoverStyle>("focus");
  useEffect(() => { setAura(readWordCardAura()); setHoverStyle(readWordHoverStyle()); }, []);
  useEffect(() => { const prefs = read(); const t: Theme = ["light","dark","system"].includes(prefs.theme) ? prefs.theme : "light"; const a: Accent = accents.some(item => item.id === prefs.accent) ? prefs.accent : "green"; setTheme(t); setAccent(a); apply(t,a); }, []);
  function save(nextTheme: Theme, nextAccent: Accent) { localStorage.setItem(key, JSON.stringify({ ...read(), theme: nextTheme, accent: nextAccent })); setTheme(nextTheme); setAccent(nextAccent); apply(nextTheme,nextAccent); }
  return <div className="settings-content stack">
    <section className="panel settings-intro"><span className="eyebrow">{en ? "MAKE IT YOURS" : "À VOTRE IMAGE"}</span><h2>{en ? "Appearance" : "Apparence"}</h2><p>{en ? "Choose a display mode and an accent color for the whole app." : "Choisissez le mode d’affichage et la couleur d’accent de toute l’application."}</p></section>
    <section className="panel settings-option-section"><h3>{en ? "Display mode" : "Mode d’affichage"}</h3><p className="small muted">{en ? "System mode follows your device preference." : "Le mode système suit la préférence de votre appareil."}</p><div className="settings-choice-grid">{themes.map(({id,icon:Icon,fr,en:label,noteFr,noteEn})=><button key={id} className={`settings-choice ${theme===id?"selected":""}`} onClick={()=>save(id,accent)} aria-pressed={theme===id}><span className="settings-choice-icon"><Icon size={19}/></span><span><b>{en?label:fr}</b><small>{en?noteEn:noteFr}</small></span>{theme===id&&<Check size={17} className="settings-choice-check"/>}</button>)}</div></section>
    <MenuLayoutSetting en={en} />
    <FrostSetting en={en} />
    <QueueSettingsSection />
    <section className="panel settings-option-section"><h3>{en ? "Word card colours" : "Couleurs des fiches de mots"}</h3><p className="small muted">{en ? "A moving field of skill colours behind the word, which follows your pointer." : "Un dégradé animé aux couleurs des compétences, derrière le mot, qui suit votre pointeur."}</p><div className="settings-choice-grid">{([[true,Sparkles,"Animé","Animated","Couleurs en mouvement","Moving colours"],[false,CircleOff,"Désactivé","Off","Verre neutre, sans animation","Plain glass, no motion"]] as const).map(([value,Icon,fr,label,noteFr,noteEn])=><button key={label} className={`settings-choice ${aura===value?"selected":""}`} onClick={()=>{setAura(value);saveWordCardAura(value);}} aria-pressed={aura===value}><span className="settings-choice-icon"><Icon size={19}/></span><span><b>{en?label:fr}</b><small>{en?noteEn:noteFr}</small></span>{aura===value&&<Check size={17} className="settings-choice-check"/>}</button>)}</div></section>
    <section className="panel settings-option-section"><h3>{en ? "Reading aids" : "Aides de lecture"}</h3><p className="small muted">{en ? "The style of the word hover, the word card and the selection toolbar in texts." : "Le style de l’aperçu au survol, de la fiche du mot et de la barre de sélection dans les textes."}</p><div className="settings-choice-grid">{([["focus",LayoutTemplate,"Épuré","Focus","Verre dépoli, pastilles et icônes rondes","Frosted glass, pills and round icons"],["classic",Rows3,"Classique","Classic","Panneaux clairs et listes d’actions","Plain panels and action lists"]] as const).map(([value,Icon,fr,label,noteFr,noteEn])=><button key={value} className={`settings-choice ${hoverStyle===value?"selected":""}`} onClick={()=>{setHoverStyle(value);saveWordHoverStyle(value);}} aria-pressed={hoverStyle===value}><span className="settings-choice-icon"><Icon size={19}/></span><span><b>{en?label:fr}</b><small>{en?noteEn:noteFr}</small></span>{hoverStyle===value&&<Check size={17} className="settings-choice-check"/>}</button>)}</div></section>
    <section className="panel settings-option-section"><h3>{en ? "Accent color" : "Couleur d’accent"}</h3><p className="small muted">{en ? "Curated colors keep buttons, links, and focus states readable." : "Ces couleurs sélectionnées gardent les boutons, liens et indicateurs de focus lisibles."}</p><div className="settings-accent-row">{accents.map(item=><button key={item.id} className={`settings-accent ${accent===item.id?"selected":""}`} onClick={()=>save(theme,item.id)} aria-pressed={accent===item.id}><span style={{background:item.color}}>{accent===item.id&&<Check size={17}/>}</span>{en?item.en:item.fr}</button>)}</div></section>
  </div>;
}
