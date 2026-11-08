"use client";

import { useState } from "react";
import SettingsPanel, { SettingNote, SettingRow, SettingRows } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { useSettingsLanguage } from "./useSettingsLanguage";
import {
  EXPERIMENTS,
  SEARCH_SHORTCUTS,
  saveExperiments,
  useExperiments,
  type SearchShortcut,
} from "@/lib/experimental-preferences";

/** Réglages, Expérimental: each experiment and its own settings. */
export default function ExperimentalSettings() {
  const { prefs, ready } = useExperiments();
  const en = useSettingsLanguage() === "en";
  const [error, setError] = useState("");
  function update(patch: Partial<typeof prefs.spotlight>) {
    try {
      saveExperiments({
        ...prefs,
        spotlight: { ...prefs.spotlight, ...patch },
      });
      setError("");
    } catch {
      setError(
        en
          ? "Your browser could not save this preference."
          : "Votre navigateur n’a pas pu enregistrer ce réglage.",
      );
    }
  }
  const shortcutLabel = en ? "Search keyboard shortcut" : "Raccourci de recherche";
  return (
    <SettingsPanel
      title={en ? "Try what’s next" : "Essayez les nouveautés"}
      meta={
        en
          ? "Turn on each experiment separately. These tools are still evolving. Your choices are saved in this browser."
          : "Activez chaque expérience séparément. Ces outils évoluent encore. Vos choix sont conservés dans ce navigateur."
      }
    >
      {EXPERIMENTS.map((experiment) => (
        <SettingRows key={experiment.id}>
          <Toggle
            layout="row"
            checked={prefs.spotlight.enabled}
            disabled={!ready}
            onChange={(event) => update({ enabled: event.target.checked })}
            label={en ? "Universal search" : experiment.title}
            hint={
              en
                ? "Find words, lessons, activities and series from any page. Open word cards there, or prepare something new."
                : "Retrouvez mots, leçons, activités et séries depuis chaque page. Ouvrez une fiche sur place ou préparez une création."
            }
          />
          <SettingRow
            label={shortcutLabel}
            meta={
              en
                ? "Turning search off also removes its button and shortcut. Change the shortcut if another tool uses it."
                : "Désactiver la recherche retire son bouton et son raccourci. Changez le raccourci s’il est déjà utilisé par un autre outil."
            }
            control={
              <Tabs
                label={shortcutLabel}
                value={prefs.spotlight.shortcut}
                onChange={(shortcut: SearchShortcut) => update({ shortcut })}
                items={(Object.entries(SEARCH_SHORTCUTS) as [SearchShortcut, string][]).map(([id, label]) => ({
                  id,
                  label: en
                    ? label.replace("Maj", "Shift").replace("Aucun raccourci", "None")
                    : label.replace("Aucun raccourci", "Aucun"),
                  disabled: !ready || !prefs.spotlight.enabled,
                }))}
              />
            }
          />
          <Toggle
            layout="row"
            checked={prefs.spotlight.showTrigger}
            disabled={!ready || !prefs.spotlight.enabled || prefs.spotlight.shortcut === "none"}
            onChange={(event) => update({ showTrigger: event.target.checked })}
            label={en ? "Show the search button" : "Afficher le bouton de recherche"}
            hint={
              en
                ? "Hidden by default to keep the header quiet. Your shortcut still opens search. With no shortcut, the button stays visible."
                : "Masqué par défaut pour alléger l’en-tête. Le raccourci ouvre toujours la recherche. Sans raccourci, le bouton reste visible."
            }
          />
        </SettingRows>
      ))}
      {error && <SettingNote role="alert">{error}</SettingNote>}
    </SettingsPanel>
  );
}
