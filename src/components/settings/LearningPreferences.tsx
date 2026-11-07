"use client";

import WritingSuggestionsSettings from "./WritingSuggestionsSettings";
import PreferenceToggle from "./PreferenceToggle";
import LearnerAddressChoice from "./LearnerAddressChoice";
import LearningChoices from "./LearningChoices";
import s from "./LearningControls.module.css";
import { Accessibility, BookOpen, Languages, Volume2 } from "lucide-react";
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
export default function LearningPreferences() {
  const language = useSettingsLanguage();
  const en = language === "en";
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
  const rows = [
    {
      key: "reducedMotion" as const,
      icon: Accessibility,
      title: en ? "Reduce motion" : "Réduire les animations",
      help: en
        ? "Keep non-essential movement and transitions to a minimum."
        : "Limiter les mouvements et transitions non essentiels.",
    },
    {
      key: "translationHints" as const,
      icon: Languages,
      title: en ? "Translation hints" : "Aides à la traduction",
      help: en
        ? "Show English hints in activities that support them."
        : "Afficher des aides en anglais dans les activités compatibles.",
    },
    {
      key: "audioAutoplay" as const,
      icon: Volume2,
      title: en ? "Audio autoplay" : "Lecture audio automatique",
      help: en
        ? "Play French audio automatically when an activity offers it."
        : "Lancer l’audio français automatiquement lorsque l’activité le propose.",
    },
  ];
  return (
    <div className="settings-content stack">
      <section className="panel settings-intro">
        <span className="eyebrow">
          {en ? "LEARN YOUR WAY" : "APPRENEZ À VOTRE RYTHME"}
        </span>
        <h2>
          {en ? "Learning & accessibility" : "Apprentissage et accessibilité"}
        </h2>
        <p>
          {en
            ? "Set comfortable defaults. Activities can still override them when needed."
            : "Définissez vos préférences. Chaque activité peut toujours les remplacer si nécessaire."}
        </p>
      </section>
      <section className="panel settings-option-section">
        <div className={s.heading}>
          <span className={s.icon}>
            <BookOpen size={20} />
          </span>
          <div>
            <h3>{en ? "Study defaults" : "Préférences d’étude"}</h3>
            <p>
              {en
                ? "Choose a starting point for new activities."
                : "Choisissez votre point de départ pour les nouvelles activités."}
            </p>
          </div>
        </div>
        <LearningChoices
          label={en ? "Default CEFR level" : "Niveau CECR par défaut"}
          value={prefs.defaultLevel}
          onChange={(value) => update("defaultLevel", value)}
          options={["A1", "A2", "B1", "B2", "C1", "C2"].map((level, index) => ({
            value: level,
            label: level,
            description: (en
              ? [
                  "First steps",
                  "Everyday basics",
                  "Independent",
                  "Confident",
                  "Advanced",
                  "Proficient",
                ]
              : [
                  "Premiers pas",
                  "Au quotidien",
                  "Autonome",
                  "À l’aise",
                  "Avancé",
                  "Maîtrise",
                ])[index],
          }))}
        />
        <LearnerAddressChoice en={en} />
      </section>
      <WritingSuggestionsSettings />
      <section className="panel settings-option-section">
        <div className={s.heading}>
          <span className={s.icon}>
            <Accessibility size={20} />
          </span>
          <div>
            <h3>
              {en
                ? "Accessibility and study aids"
                : "Accessibilité et aides à l’étude"}
            </h3>
            <p>
              {en
                ? "Make reading and practice comfortable for you."
                : "Adaptez la lecture et les aides à vos habitudes."}
            </p>
          </div>
        </div>
        <LearningChoices
          size
          columns={3}
          label={en ? "Text size" : "Taille du texte"}
          value={prefs.textSize}
          onChange={(value) => update("textSize", value as LearningPreferencesValue["textSize"])}
          options={[
            {
              value: "default",
              label: en ? "Default" : "Normal",
              description: en
                ? "Standard reading size"
                : "Taille de lecture habituelle",
            },
            {
              value: "large",
              label: en ? "Larger" : "Plus grand",
              description: en
                ? "More comfortable reading"
                : "Une lecture plus confortable",
            },
            {
              value: "largest",
              label: en ? "Largest" : "Encore plus grand",
              description: en ? "The largest reading size" : "La plus grande taille de lecture",
            },
          ]}
        />
        <div className={s.stack}>
          {rows.map(({ key, icon: Icon, title, help }) => (
            <PreferenceToggle
              key={key}
              en={en}
              title={title}
              description={help}
              icon={<Icon size={18} />}
              checked={prefs[key]}
              onChange={(value) => update(key, value)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
