// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { RowMark } from "@/components/ui/SectionHeading";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  ClearChoiceIcon,
  CollapseIcon,
  DisclosureIcon,
  LockedIcon,
  SaveWordIcon,
  SelectedIcon,
  ThemeIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import GenerationSparkles from "@/components/GenerationSparkles";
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
    <section className={s.preview} aria-label={activity ? "Fiches de l’activité" : "Fiches proposées"}>
      <header className={s.header}>
        <span className={s.mark} aria-hidden="true">
          {busy ? <GenerationSparkles variant="task" /> : <RowMark icon={missing.length ? WarningIcon : SelectedIcon} tone="vocabulary" size="lg" />}
        </span>
        <span className={s.stack}>
          <span className={`${t.meta} ${s.muted} ${s.theme}`}>
            <ThemeIcon size={iconSize.sm} aria-hidden="true" /> {theme || "Sujet au choix de l’IA"}
          </span>
          <h3 className={t.panelTitle}>
            {missing.length ? "Votre série reste à compléter" : activity ? "Vos fiches sont prêtes" : "Choisissez vos fiches"}
          </h3>
          <span className={`${t.meta} ${s.muted}`}>
            {missing.length
              ? "Vérifiez les mots manquants avant d’ouvrir votre série."
              : activity
                ? "Les mots de l’activité restent inclus. Choisissez vos ajouts."
                : "Gardez les mots utiles, puis ouvrez votre série."}
          </span>
        </span>
      </header>
      {missing.length > 0 && (
        <p className={`${t.meta} ${s.missing}`} role="status">
          <WarningIcon size={iconSize.sm} aria-hidden="true" /> À compléter : {missing.join(", ")}
        </p>
      )}
      <div className={s.toolbar}>
        <span className={`${t.meta} ${s.muted}`} aria-live="polite">
          {selected.length} / {words.length} mots sélectionnés
        </span>
        {hasOptional && (
          <ControlButton
            variant="quiet"
            size="row"
            icon={allSelected ? <ClearChoiceIcon size={iconSize.md} /> : <SelectedIcon size={iconSize.md} />}
            disabled={busy}
            onClick={() => onSelect(allSelected ? fixed : words.map((word) => word.french))}
          >
            {allSelected ? (activity ? "Retirer les ajouts" : "Tout retirer") : "Tout garder"}
          </ControlButton>
        )}
      </div>
      <ul className={s.list} aria-label="Mots proposés">
        {words.map((word, index) => {
          const locked = isRequired(word);
          const included = selected.includes(word.french);
          const open = expanded === word.french;
          return (
            <li key={word.french} data-selected={included} className="motion-enter" style={{ "--motion-order": Math.min(index, 8) } as CSSProperties}>
              <div className={s.row}>
                <SurfaceButton
                  className={s.choose}
                  aria-pressed={included}
                  aria-label={`${word.french}${locked ? " · mot de l’activité" : ""}`}
                  disabled={busy || locked}
                  onClick={() => onSelect(included ? selected.filter((value) => value !== word.french) : [...selected, word.french])}
                >
                  {locked ? (
                    <LockedIcon size={iconSize.md} aria-hidden="true" className={s.tick} />
                  ) : included ? (
                    <SelectedIcon size={iconSize.md} aria-hidden="true" className={s.tick} />
                  ) : (
                    <span className={s.circle} aria-hidden="true" />
                  )}
                  <span className={s.copy}>
                    <span className={s.word}>
                      <span lang="fr" className={s.french}>{word.french}</span>
                      <Badge>{word.cefrLevel}</Badge>
                      {locked && <Badge tone="word">Activité</Badge>}
                    </span>
                    <span lang="en" className={`${t.meta} ${s.muted}`}>{word.english}</span>
                  </span>
                </SurfaceButton>
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip={open ? "Masquer les détails" : "Définition et exemple"}
                  aria-label={`${open ? "Masquer" : "Voir"} les détails : ${word.french}`}
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? null : word.french)}
                >
                  {open ? <CollapseIcon size={iconSize.md} /> : <DisclosureIcon size={iconSize.md} />}
                </ControlButton>
              </div>
              {open && (
                <div className={`${s.details} motion-unfold`}>
                  <span className={`${t.meta} ${s.muted}`}>{word.partOfSpeech}</span>
                  <p className={t.body}>
                    <InteractiveText text={word.definitionFrench} />
                  </p>
                  {word.examples[0] && (
                    <p className={`${t.body} ${s.example}`}>
                      <InteractiveText
                        text={word.examples[0].french}
                        targetWord={word.french}
                        targetWordForms={[...(word.inflections || []).map((entry) => entry.form), ...(word.conjugations || []).flatMap((table) => table.forms.map((form) => form.form))]}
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
        <p className={`${t.meta} ${s.muted}`}>Les fiches existantes sont réutilisées.</p>
        <span className={s.actions}>
          <ControlButton variant="icon" size="row" tooltip="Générer une autre proposition" disabled={busy} onClick={onGenerate}>
            <AiIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={busy ? <GenerationSparkles variant="task" /> : <SaveWordIcon size={iconSize.md} />}
            disabled={busy || !selected.length}
            onClick={onSave}
          >
            {busy ? "Enregistrement…" : "Enregistrer et ouvrir"}
          </ControlButton>
        </span>
      </footer>
    </section>
  );
}
