"use client";

import { FlaskConical, Search, PanelTop } from "lucide-react";
import PreferenceToggle from "./PreferenceToggle";
import { useState } from "react";
import { useSettingsLanguage } from "./useSettingsLanguage";
import {
  EXPERIMENTS,
  SEARCH_SHORTCUTS,
  saveExperiments,
  useExperiments,
  type SearchShortcut,
} from "@/lib/experimental-preferences";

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
  return (
    <div className="stack settings-content">
      <section className="panel stack">
        <span className="eyebrow">
          <FlaskConical size={15} /> {en ? "EXPERIMENTAL" : "EXPÉRIMENTAL"}
        </span>
        <h2>{en ? "Try what’s next" : "Essayez les nouveautés"}</h2>
        <p className="muted">
          {en
            ? "Enable each experiment separately. These tools are still evolving. Your choices are saved in this browser."
            : "Activez chaque expérience séparément. Ces outils évoluent encore. Vos choix sont conservés dans ce navigateur."}
        </p>
        {EXPERIMENTS.map((experiment) => (
          <section className="panel stack" key={experiment.id}>
            <PreferenceToggle
              checked={prefs.spotlight.enabled}
              disabled={!ready}
              en={en}
              onChange={(enabled) => update({ enabled })}
              icon={<Search size={20} />}
              title={en ? "Universal search" : experiment.title}
              description={
                en
                  ? "Find words, lessons, activities and series from any page. Open word cards here, or configure something new."
                  : "Retrouvez mots, leçons, activités et séries depuis chaque page. Ouvrez une fiche sur place ou préparez une création."
              }
            />
            <label className="stack" style={{ gap: 8 }}>
              <strong>
                {en ? "Search keyboard shortcut" : "Raccourci de recherche"}
              </strong>
              <select
                aria-label={
                  en ? "Search keyboard shortcut" : "Raccourci de recherche"
                }
                value={prefs.spotlight.shortcut}
                disabled={!ready || !prefs.spotlight.enabled}
                onChange={(event) =>
                  update({ shortcut: event.target.value as SearchShortcut })
                }
              >
                {Object.entries(SEARCH_SHORTCUTS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {en
                      ? label
                          .replace("Maj", "Shift")
                          .replace("Aucun raccourci", "No shortcut")
                      : label}
                  </option>
                ))}
              </select>
              <small className="muted">
                {en
                  ? "Disabling search also removes its button and keyboard shortcut. You can change the shortcut if it conflicts with another tool."
                  : "Désactiver la recherche retire son bouton et son raccourci. Changez le raccourci s’il est déjà utilisé par un autre outil."}
              </small>
            </label>
            <PreferenceToggle
              checked={prefs.spotlight.showTrigger}
              disabled={
                !ready ||
                !prefs.spotlight.enabled ||
                prefs.spotlight.shortcut === "none"
              }
              en={en}
              onChange={(showTrigger) => update({ showTrigger })}
              icon={<PanelTop size={20} />}
              title={
                en
                  ? "Show the search button"
                  : "Afficher le bouton de recherche"
              }
              description={
                en
                  ? "Hidden by default to keep the header quiet. Your shortcut still opens search. With no shortcut, the button stays visible."
                  : "Masqué par défaut pour alléger l’en-tête. Le raccourci ouvre toujours la recherche. Sans raccourci, le bouton reste visible."
              }
            />
          </section>
        ))}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
