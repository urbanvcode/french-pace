"use client";

import { useEffect, useState } from "react";
import Chip from "@/components/ui/Chip";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import {
  AppearanceIcon,
  DarkThemeIcon,
  LightThemeIcon,
  SystemThemeIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { readWordCardAura, saveWordCardAura } from "@/lib/word-card-aura";
import { readWordHoverStyle, saveWordHoverStyle, type WordHoverStyle } from "@/lib/word-hover-style";
import FrostSetting from "./FrostSetting";
import MenuLayoutSetting from "./MenuLayoutSetting";
import { QueueSettingsSection } from "@/components/QueueSettings";
import { useSettingsLanguage } from "./useSettingsLanguage";
import s from "./AppearanceSettings.module.css";

type Theme = "light" | "dark" | "system";
type Accent = "green" | "blue" | "violet" | "terracotta";
const themes: { id: Theme; icon: typeof LightThemeIcon; fr: string; en: string }[] = [
  { id: "light", icon: LightThemeIcon, fr: "Clair", en: "Light" },
  { id: "dark", icon: DarkThemeIcon, fr: "Sombre", en: "Dark" },
  { id: "system", icon: SystemThemeIcon, fr: "Système", en: "System" },
];
const accents: { id: Accent; fr: string; en: string }[] = [
  { id: "green", fr: "Forêt", en: "Forest" },
  { id: "blue", fr: "Océan", en: "Ocean" },
  { id: "violet", fr: "Prune", en: "Plum" },
  { id: "terracotta", fr: "Terre cuite", en: "Terracotta" },
];
const key = "frenchprep:appearance";
function read() {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}");
  } catch {
    return {};
  }
}
function apply(theme: Theme, accent: Accent) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.themeChoice = theme;
  document.documentElement.dataset.accent = accent;
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  window.dispatchEvent(new CustomEvent("frenchprep:appearance", { detail: { theme, accent } }));
}

/** Réglages, Apparence: display, glass and colour, the menu, words and reading, the queue. */
export default function AppearanceSettings() {
  const en = useSettingsLanguage() === "en";
  const [theme, setTheme] = useState<Theme>("light");
  const [accent, setAccent] = useState<Accent>("green");
  const [aura, setAura] = useState(true);
  const [hoverStyle, setHoverStyle] = useState<WordHoverStyle>("focus");
  useEffect(() => {
    setAura(readWordCardAura());
    setHoverStyle(readWordHoverStyle());
    const prefs = read();
    const t: Theme = ["light", "dark", "system"].includes(prefs.theme) ? prefs.theme : "light";
    const a: Accent = accents.some((item) => item.id === prefs.accent) ? prefs.accent : "green";
    setTheme(t);
    setAccent(a);
    apply(t, a);
  }, []);
  function save(nextTheme: Theme, nextAccent: Accent) {
    localStorage.setItem(key, JSON.stringify({ ...read(), theme: nextTheme, accent: nextAccent }));
    setTheme(nextTheme);
    setAccent(nextAccent);
    apply(nextTheme, nextAccent);
  }
  const themeLabel = en ? "Display mode" : "Mode d’affichage";
  const hoverLabel = en ? "Reading aids" : "Aides de lecture";
  return (
    <>
      <SettingsPanel
      icon={<AppearanceIcon size={iconSize.md} />}
        title={en ? "Display" : "Affichage"}
        meta={en ? "For the whole app, on this device." : "Pour toute l’application, sur cet appareil."}
        data-appearance-display
      >
        <SettingRow
          icon={<SystemThemeIcon size={iconSize.md} />}
          label={themeLabel}
          meta={en ? "System follows your device." : "Système suit votre appareil."}
          control={
            <Tabs
              label={themeLabel}
              value={theme}
              onChange={(next: Theme) => save(next, accent)}
              items={themes.map(({ id, icon: Icon, fr, en: english }) => ({
                id,
                label: en ? english : fr,
                icon: <Icon size={iconSize.md} aria-hidden="true" />,
              }))}
            />
          }
        />
        <SettingRow
          label={en ? "Accent colour" : "Couleur d’accent"}
          meta={
            en
              ? "Chosen so links and focus rings stay readable."
              : "Choisies pour que les liens et le focus restent lisibles."
          }
          control={accents.map((item) => (
            <Chip
              key={item.id}
              selected={accent === item.id}
              onClick={() => save(theme, item.id)}
              icon={<span className={s.swatch} data-accent-swatch={item.id} aria-hidden="true" />}
            >
              {en ? item.en : item.fr}
            </Chip>
          ))}
        />
      </SettingsPanel>
      <FrostSetting en={en} />
      <MenuLayoutSetting en={en} />
      <SettingsPanel
      icon={<WordIcon size={iconSize.md} />}
        title={en ? "Words and reading" : "Mots et lecture"}
        meta={
          en
            ? "The word card, the hover preview and the selection bar in texts."
            : "La fiche du mot, l’aperçu au survol et la barre de sélection dans les textes."
        }
      >
        <Toggle
          layout="row"
          checked={aura}
          onChange={(event) => {
            setAura(event.target.checked);
            saveWordCardAura(event.target.checked);
          }}
          label={en ? "Moving colours on word cards" : "Couleurs en mouvement sur les fiches"}
          hint={
            en
              ? "A field of skill colours behind the word that follows your pointer. Off: plain glass, no motion."
              : "Un fond aux couleurs des compétences derrière le mot, qui suit votre pointeur. Désactivé : un verre neutre, sans animation."
          }
        />
        <SettingRow
          label={hoverLabel}
          meta={
            en
              ? "Focus: frosted glass, pills and round icons. Classic: plain panels and action lists."
              : "Épuré : verre dépoli, pastilles et icônes rondes. Classique : panneaux clairs et listes d’actions."
          }
          control={
            <Tabs
              label={hoverLabel}
              value={hoverStyle}
              onChange={(next: WordHoverStyle) => {
                setHoverStyle(next);
                saveWordHoverStyle(next);
              }}
              items={[
                { id: "focus", label: en ? "Focus" : "Épuré" },
                { id: "classic", label: en ? "Classic" : "Classique" },
              ]}
            />
          }
        />
      </SettingsPanel>
      <QueueSettingsSection />
    </>
  );
}
