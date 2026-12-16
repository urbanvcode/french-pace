// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { AccessibilityIcon, LearningIcon, iconSize } from "@/components/ui/icons";

import WritingSuggestionsSettings from "./WritingSuggestionsSettings";
import LearnerAddressChoice from "./LearnerAddressChoice";
import FreeFrenchSources from "./FreeFrenchSources";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { useEffect, useState } from "react";
import { useSettingsLanguage } from "./useSettingsLanguage";

export type LearningPreferencesValue = {
  textSize: "default" | "large" | "largest";
  reducedMotion: boolean;
  defaultLevel: string;
  translationHints: boolean;
  audioAutoplay: boolean;
};
export const LEARNING_PREFERENCES_KEY = "frenchprep:learning-preferences";
export const DEFAULT_LEARNING_PREFERENCES: LearningPreferencesValue = {
  textSize: "default",
  reducedMotion: false,
  defaultLevel: "B1",
  translationHints: true,
  audioAutoplay: false,
};
export function getLearningPreferences(): LearningPreferencesValue {
  if (typeof window === "undefined") return DEFAULT_LEARNING_PREFERENCES;
  try {
    return {
      ...DEFAULT_LEARNING_PREFERENCES,
      ...JSON.parse(localStorage.getItem(LEARNING_PREFERENCES_KEY) || "{}"),
    };
  } catch {
    return DEFAULT_LEARNING_PREFERENCES;
  }
}
/** Saves part of the preferences (the welcome uses it) and applies them at once. */
export function saveLearningPreferences(patch: Partial<LearningPreferencesValue>): LearningPreferencesValue {
  const next = { ...getLearningPreferences(), ...patch };
  localStorage.setItem(LEARNING_PREFERENCES_KEY, JSON.stringify(next));
  applyPreferences(next);
  return next;
}
function applyPreferences(value: LearningPreferencesValue) {
  document.documentElement.dataset.textSize = value.textSize;
  document.documentElement.dataset.reducedMotion = String(value.reducedMotion);
  document.documentElement.dataset.translationHints = String(
    value.translationHints,
  );
  document.documentElement.dataset.audioAutoplay = String(value.audioAutoplay);
  window.dispatchEvent(
    new CustomEvent("frenchprep:learning-preferences", { detail: value }),
  );
}
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const LEVEL_NOTES = {
  fr: ["Premiers pas", "Au quotidien", "Autonome", "À l’aise", "Avancé", "Maîtrise"],
  en: ["First steps", "Everyday basics", "Independent", "Confident", "Advanced", "Proficient"],
};

/** Réglages, Apprentissage: study defaults, writing help, and reading and accessibility. */
export default function LearningPreferences() {
  const en = useSettingsLanguage() === "en";
  const [prefs, setPrefs] = useState<LearningPreferencesValue>(
    DEFAULT_LEARNING_PREFERENCES,
  );
  useEffect(() => {
    const next = getLearningPreferences();
    setPrefs(next);
    applyPreferences(next);
  }, []);
  function update<K extends keyof LearningPreferencesValue>(
    field: K,
    value: LearningPreferencesValue[K],
  ) {
    const next = { ...prefs, [field]: value };
    localStorage.setItem(LEARNING_PREFERENCES_KEY, JSON.stringify(next));
    setPrefs(next);
    applyPreferences(next);
  }
  const toggles = [
    {
      key: "reducedMotion" as const,
      title: en ? "Reduce motion" : "Réduire les animations",
      help: en
        ? "Keep non-essential movement and transitions to a minimum."
        : "Limiter les mouvements et transitions non essentiels.",
    },
    {
      key: "translationHints" as const,
      title: en ? "Translation hints" : "Aides à la traduction",
      help: en
        ? "Show English hints in activities that support them."
        : "Afficher des aides en anglais dans les activités compatibles.",
    },
    {
      key: "audioAutoplay" as const,
      title: en ? "Audio autoplay" : "Lecture audio automatique",
      help: en
        ? "Play French audio automatically when an activity offers it."
        : "Lancer l’audio français automatiquement lorsque l’activité le propose.",
    },
  ];
  const levelLabel = en ? "Default CEFR level" : "Niveau CECR par défaut";
  const sizeLabel = en ? "Text size" : "Taille du texte";
  const levelIndex = Math.max(0, LEVELS.indexOf(prefs.defaultLevel as (typeof LEVELS)[number]));
  return (
    <>
      <SettingsPanel
      icon={<LearningIcon size={iconSize.md} />}
        title={en ? "Study defaults" : "Préférences d’étude"}
        meta={
          en
            ? "A starting point for new activities. Each activity can still change it."
            : "Le point de départ des nouvelles activités. Chaque activité peut toujours le changer."
        }
      >
        <SettingRow
          label={levelLabel}
          meta={`${prefs.defaultLevel} · ${LEVEL_NOTES[en ? "en" : "fr"][levelIndex]}`}
          control={
            <Tabs
              label={levelLabel}
              value={prefs.defaultLevel}
              onChange={(value: string) => update("defaultLevel", value)}
              items={LEVELS.map((level) => ({ id: level, label: level }))}
            />
          }
        />
        <LearnerAddressChoice en={en} />
      </SettingsPanel>
      <WritingSuggestionsSettings />
      <SettingsPanel
      icon={<AccessibilityIcon size={iconSize.md} />}
        title={en ? "Reading and accessibility" : "Lecture et accessibilité"}
        meta={
          en
            ? "Make reading and practice comfortable for you."
            : "Adaptez la lecture et les aides à vos habitudes."
        }
      >
        <SettingRow
          label={sizeLabel}
          meta={en ? "For every page, at once." : "Pour toutes les pages, aussitôt."}
          control={
            <Tabs
              label={sizeLabel}
              value={prefs.textSize}
              onChange={(value: LearningPreferencesValue["textSize"]) => update("textSize", value)}
              items={[
                { id: "default", label: en ? "Default" : "Normal" },
                { id: "large", label: en ? "Larger" : "Plus grand" },
                { id: "largest", label: en ? "Largest" : "Encore plus grand" },
              ]}
            />
          }
        />
        {toggles.map(({ key, title, help }) => (
          <Toggle
            key={key}
            layout="row"
            label={title}
            hint={help}
            checked={prefs[key]}
            onChange={(event) => update(key, event.target.checked)}
          />
        ))}
      </SettingsPanel>
      <FreeFrenchSources en={en} />
    </>
  );
}
