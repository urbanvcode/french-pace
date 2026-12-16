// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ExperimentalIcon, iconSize } from "@/components/ui/icons";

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
      icon={<ExperimentalIcon size={iconSize.md} />}
      title={en ? "Try what’s next" : "Essayez les nouveautés"}
      meta={
        en
          ? "Tools still evolving, each on its own. Saved in this browser."
          : "Des outils qui évoluent encore, chacun à part. Gardé dans ce navigateur."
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
                ? "Find words, lessons and activities from any page."
                : "Retrouvez mots, leçons et activités depuis chaque page."
            }
          />
          <SettingRow
            label={shortcutLabel}
            meta={en ? "Change it if another tool uses it." : "À changer si un autre outil l’utilise."}
            info={en ? "Turning search off also removes its button and shortcut." : "Désactiver la recherche retire aussi son bouton et son raccourci."}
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
                ? "Hidden by default; the shortcut still opens search."
                : "Masqué par défaut ; le raccourci ouvre toujours la recherche."
            }
          />
        </SettingRows>
      ))}
      {error && <SettingNote role="alert">{error}</SettingNote>}
    </SettingsPanel>
  );
}
