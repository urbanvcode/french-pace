"use client";
import {
  TextCursorInput,
  RotateCcw,
  MessageSquareText,
  SpellCheck,
} from "lucide-react";
import { useWritingSuggestionsPreference } from "@/lib/writing/suggestion-preferences";
import { useSettingsLanguage } from "./useSettingsLanguage";
import {
  suggestionTypes,
  suggestionTypeLabels,
} from "@/lib/writing/suggestion-types";
import PreferenceToggle from "./PreferenceToggle";
import s from "./LearningControls.module.css";
export default function WritingSuggestionsSettings() {
  const en = useSettingsLanguage() === "en",
    preferences = useWritingSuggestionsPreference();
  const icons = {
    word: TextCursorInput,
    expression: MessageSquareText,
    construction: SpellCheck,
  };
  return (
    <section className="panel settings-option-section">
      <div className={s.heading}>
        <span className={s.icon}>
          <TextCursorInput size={20} />
        </span>
        <div>
          <h3>{en ? "Writing assistance" : "Aide à l’écriture"}</h3>
          <p>
            {en
              ? "Choose the help you want while you write."
              : "Choisissez les aides qui vous accompagnent quand vous écrivez."}
          </p>
        </div>
      </div>
      <PreferenceToggle
        pressed
        en={en}
        title={
          en
            ? "Word & phrase suggestions"
            : "Suggestions de mots et d’expressions"
        }
        description={
          en
            ? "Enable local suggestions by default in writing editors."
            : "Activer les suggestions locales par défaut dans les éditeurs."
        }
        checked={preferences.globalEnabled}
        disabled={!preferences.ready}
        onChange={preferences.setGlobal}
      />
      <div
        role="group"
        aria-label={
          en ? "Suggestion types by default" : "Types de suggestions par défaut"
        }
        className={`${s.grid} ${s.typeGrid}`}
      >
        {suggestionTypes.map((type) => {
          const Icon = icons[type];
          return (
            <PreferenceToggle
              key={type}
              en={en}
              title={suggestionTypeLabels[type][en ? "en" : "fr"]}
              description={
                suggestionTypeLabels[type][
                  en ? "englishDescription" : "description"
                ]
              }
              icon={<Icon size={18} />}
              checked={preferences.globalTypes[type]}
              disabled={!preferences.ready}
              onChange={(value) => preferences.setType(type, value)}
            />
          );
        })}
      </div>
      {!Object.values(preferences.globalTypes).some(Boolean) && (
        <p className={s.footnote}>
          {en
            ? "All types are off. Enable at least one to receive suggestions."
            : "Tous les types sont désactivés. Activez-en au moins un pour recevoir des suggestions."}
        </p>
      )}
      <div className={s.actions}>
        <button
          className={s.actionCard}
          aria-label={
            en
              ? "Apply default to every editor"
              : "Appliquer le choix général à tous les éditeurs"
          }
          disabled={!preferences.ready}
          onClick={preferences.resetOverrides}
        >
          <RotateCcw size={17} />
          <span>
            <b>
              {en
                ? "Restore defaults in editors"
                : "Rétablir les choix généraux"}
            </b>
            <small>
              {en
                ? "Replace individual editor choices with these settings."
                : "Remplacer les choix individuels des éditeurs par ces réglages."}
            </small>
          </span>
        </button>
        <button
          className={s.actionCard}
          aria-label={
            en
              ? "Reset learned suggestions"
              : "Réinitialiser les suggestions apprises"
          }
          disabled={!preferences.ready}
          onClick={preferences.resetLearning}
        >
          <RotateCcw size={17} />
          <span>
            <b>
              {en
                ? "Reset suggestion preferences"
                : "Réinitialiser les préférences apprises"}
            </b>
            <small>
              {en
                ? "Forget accepted and dismissed suggestions. Keep saved vocabulary."
                : "Oublier les suggestions choisies ou écartées. Conserver votre vocabulaire."}
            </small>
          </span>
        </button>
      </div>
      <p className={s.footnote}>
        {en
          ? "Saved on this device · Insert only when you choose · Suggestions stay off in exams."
          : "Enregistré sur cet appareil · Insertion à votre choix · Aucune suggestion dans les examens."}
      </p>
    </section>
  );
}
