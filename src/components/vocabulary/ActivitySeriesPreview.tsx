"use client";

import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  CircleAlert,
  Check,
  ChevronDown,
  ChevronUp,
  Languages,
  LockKeyhole,
  RotateCcw,
} from "lucide-react";
import GenerationSparkles from "@/components/GenerationSparkles";
import TooltipButton from "@/components/ui/TooltipButton";
import { type WordDetails } from "@/lib/vocabulary";
import { lexicalMatches } from "@/lib/lexical-match";
import InteractiveText from "./InteractiveText";
import s from "./ActivitySeriesPreview.module.css";

export default function ActivitySeriesPreview({
  words,
  selected,
  requiredWords,
  theme,
  busy,
  activity = true,
  onSelect,
  onGenerate,
  onSave,
}: {
  words: WordDetails[];
  selected: string[];
  requiredWords: string[];
  theme: string;
  busy: boolean;
  activity?: boolean;
  onSelect: (words: string[]) => void;
  onGenerate: () => void;
  onSave: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const isRequired = (word: WordDetails) =>
    requiredWords.some(
      (required) =>
        lexicalMatches(required, [
          { ...word, detailsJson: JSON.stringify(word) },
        ]).length > 0,
    );
  const missing = requiredWords.filter(
    (required) =>
      lexicalMatches(
        required,
        words.map((word) => ({ ...word, detailsJson: JSON.stringify(word) })),
      ).length === 0,
  );
  const fixed = words.filter(isRequired).map((word) => word.french);
  const hasOptional = fixed.length < words.length;
  const allSelected = selected.length === words.length;

  return (
    <section
      className={s.preview}
      aria-label={activity ? "Fiches de l’activité" : "Fiches proposées"}
    >
      <header className={s.header}>
        <div className={s.hero} aria-hidden="true">
          {busy ? (
            <GenerationSparkles variant="task" />
          ) : missing.length ? (
            <CircleAlert size={25} />
          ) : (
            <CheckCircle2 size={25} />
          )}
        </div>
        <span className={s.eyebrow}>VOTRE SÉRIE, À VOTRE MESURE</span>
        <div className={s.theme}>
          <Languages size={15} />
          <span>{theme}</span>
        </div>
        <h3>
          {missing.length
            ? "Votre série reste à compléter"
            : activity
              ? "Vos fiches sont prêtes"
              : "Choisissez vos fiches"}
        </h3>
        <p>
          {missing.length
            ? "Vérifiez les mots manquants avant d’ouvrir votre série."
            : activity
              ? "Les mots de l’activité restent inclus. Choisissez vos ajouts."
              : "Gardez les mots utiles, puis ouvrez votre série."}
        </p>
      </header>
      {missing.length > 0 && (
        <div className={s.missing} role="status">
          <CircleAlert size={16} />
          <span>À compléter : {missing.join(", ")}</span>
        </div>
      )}
      <div className={s.toolbar}>
        <span aria-live="polite">
          {selected.length} / {words.length} mots sélectionnés
        </span>
        {hasOptional && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onSelect(allSelected ? fixed : words.map((word) => word.french))
            }
          >
            {allSelected
              ? activity
                ? "Retirer les ajouts"
                : "Tout retirer"
              : "Tout garder"}
          </button>
        )}
      </div>
      <ul className={s.list} aria-label="Mots proposés">
        {words.map((word, index) => {
          const locked = isRequired(word);
          const included = selected.includes(word.french);
          const open = expanded === word.french;
          return (
            <li
              key={word.french}
              data-selected={included}
              style={{ animationDelay: `${Math.min(index, 7) * 25}ms` }}
            >
              <div className={s.row}>
                <button
                  type="button"
                  className={s.choose}
                  aria-pressed={included}
                  aria-label={`${word.french}${locked ? " · mot de l’activité" : ""}`}
                  disabled={busy || locked}
                  onClick={() =>
                    onSelect(
                      included
                        ? selected.filter((value) => value !== word.french)
                        : [...selected, word.french],
                    )
                  }
                >
                  <span className={s.selection} aria-hidden="true">
                    {locked ? (
                      <LockKeyhole size={13} />
                    ) : included ? (
                      <Check size={14} />
                    ) : null}
                  </span>
                  <span className={s.copy}>
                    <span className={s.word}>
                      <strong lang="fr">{word.french}</strong>
                      <small>{word.cefrLevel}</small>
                      {locked && <small className={s.required}>Activité</small>}
                    </span>
                    <span className={s.meaning}>{word.english}</span>
                  </span>
                </button>
                <TooltipButton
                  className={s.detailsButton}
                  tooltip={
                    open ? "Masquer les détails" : "Définition et exemple"
                  }
                  aria-label={`${open ? "Masquer" : "Voir"} les détails : ${word.french}`}
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? null : word.french)}
                >
                  {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </TooltipButton>
              </div>
              {open && (
                <div className={s.details}>
                  <span>{word.partOfSpeech}</span>
                  <p>
                    <InteractiveText text={word.definitionFrench} />
                  </p>
                  {word.examples[0] && (
                    <p className={s.example}>
                      <InteractiveText
                        text={word.examples[0].french}
                        targetWord={word.french}
                        targetWordForms={[
                          ...(word.inflections || []).map(
                            (entry) => entry.form,
                          ),
                          ...(word.conjugations || []).flatMap((table) =>
                            table.forms.map((form) => form.form),
                          ),
                        ]}
                        clickToOpen={false}
                      />
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <footer className={s.footer}>
        <p>Les fiches existantes sont réutilisées.</p>
        <div className={s.actions}>
          <TooltipButton
            className={s.regenerate}
            tooltip="Générer une autre proposition"
            aria-label="Générer une autre proposition"
            disabled={busy}
            onClick={onGenerate}
          >
            <RotateCcw size={16} />
          </TooltipButton>
          <button
            type="button"
            className={s.save}
            disabled={busy || !selected.length}
            onClick={onSave}
          >
            {busy ? (
              <GenerationSparkles variant="task" />
            ) : (
              <BookOpen size={16} />
            )}
            {busy ? "Enregistrement…" : "Enregistrer et ouvrir"}
          </button>
        </div>
      </footer>
    </section>
  );
}
