// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties } from "react";
import type { WordDetails } from "@/lib/vocabulary";
import { vocabularyHeadword } from "@/lib/vocabulary-headword";
import { conjugationEnding } from "@/lib/conjugation-ending";
import { COMMON_FRENCH_CONNECTORS, CONNECTOR_CATEGORY_LABELS, normalizeForSearch } from "@/lib/connectors";
import { useAIProvider } from "@/lib/use-ai-provider";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Chip, { ChipRow } from "@/components/ui/Chip";
import Tabs from "@/components/ui/Tabs";
import SoundBars from "@/components/ui/SoundBars";
import { AiIcon, KeywordIcon, ListenIcon, LoadingIcon, MoreIcon, NextIcon, PreviousIcon, SelectedIcon, iconSize } from "@/components/ui/icons";
import { post } from "../ui";
import { buildVisibleConjugations } from "./WordCard";
import InteractiveText from "./InteractiveText";
import VocabularyProgress from "./VocabularyProgress";
import type { WordCardNextContext } from "./WordCardNext";
import s from "./WordCardNext.module.css";

type Relation = "synonyms" | "antonyms" | "collocations" | "family";
type Paradigm = ReturnType<typeof buildVisibleConjugations>[number];

const familyLabels: Record<string, string> = {
  nominalisation: "nom",
  adjectif_derive: "adjectif",
  adverbe_derive: "adverbe",
  forme_feminine: "féminin",
  forme_masculine: "masculin",
  related: "mot lié",
};
const moods = [
  ["indicatif", "Indicatif"],
  ["subjonctif", "Subjonctif"],
  ["conditionnel", "Conditionnel"],
  ["impératif", "Impératif"],
  ["formes", "Formes"],
  ["constructions", "Constructions"],
] as const;
const shortPronouns: Record<string, string> = { "il/elle/on": "il", "ils/elles": "ils" };
const persons = [
  ["je", "1re personne", "singulier"],
  ["tu", "2e personne", "singulier"],
  ["il/elle/on", "3e personne", "singulier"],
  ["nous", "1re personne", "pluriel"],
  ["vous", "2e personne", "pluriel"],
  ["ils/elles", "3e personne", "pluriel"],
] as const;

/** A word that opens its own card when clicked. */
function WordLink({ form, onOpen, disabled }: { form: string; onOpen: () => void; disabled?: boolean }) {
  return (
    <SurfaceButton className={s.linkWord} lang="fr" disabled={disabled} onClick={onOpen} title={`Explorer « ${form} »`}>
      {form}
      <MoreIcon size={iconSize.md} aria-hidden="true" />
    </SurfaceButton>
  );
}

/** Relations: close and opposite words, usual combinations, the word's family, and its themes. */
export function Relations({ context, onDetails }: { context: WordCardNextContext; onDetails: (details: WordDetails) => void }) {
  const { word, root, details: d, forms, open, busy, onTagClick, setError } = context;
  const { provider } = useAIProvider();
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<{ preparedWords?: number; preparedFamilies?: number }>({});
  const family = d?.wordFamilyRelations?.length
    ? d.wordFamilyRelations.map((entry) => ({ form: entry.form, label: familyLabels[entry.relationType] || "mot lié", note: entry.note, partOfSpeech: entry.partOfSpeech || undefined }))
    : (d?.wordFamily || []).map((form) => ({ form, label: "", note: "", partOfSpeech: undefined }));
  const cards = root.details?.familyCards?.length ? root.details.familyCards : [{ french: word.french, partOfSpeech: word.partOfSpeech || "nom" }];
  const sections: { id: Relation; label: string; count: number }[] = [
    { id: "synonyms", label: "Synonymes", count: d?.synonyms?.length || 0 },
    { id: "antonyms", label: "Antonymes", count: d?.antonyms?.length || 0 },
    { id: "collocations", label: "Combinaisons", count: d?.collocations?.length || 0 },
    { id: "family", label: "Famille", count: Math.max(family.length, cards.length > 1 ? cards.length : 0) },
  ];
  const [section, setSection] = useState<Relation>(() => sections.find((item) => item.count)?.id || "synonyms");
  const pairs = section === "synonyms" ? d?.synonyms : section === "antonyms" ? d?.antonyms : undefined;
  const tags = (d?.tags || []).filter((tag, index, all) => all.findIndex((other) => normalizeForSearch(other) === normalizeForSearch(tag)) === index);

  async function completeFamily() {
    if (generating || busy) return;
    setGenerating(true);
    setError("");
    try {
      let result = await post("/api/vocabulary/enrich", { id: root.id, provider, onlyIfIncomplete: true });
      while (result.draftId && !result.ready && !result.prompt) {
        setProgress(result);
        result = await post("/api/vocabulary/enrich", { id: root.id, provider, onlyIfIncomplete: true, draftId: result.draftId });
      }
      if (result.prompt) throw new Error("Réessayez d’actualiser la fiche avec votre connexion IA.");
      if (result.details) onDetails(result.details);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de compléter la famille.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className={s.stack}>
      <ChipRow label="Liens du mot">
        {sections.map((item) => (
          <Chip key={item.id} className={s.pill} selected={section === item.id} count={item.count} onClick={() => setSection(item.id)}>
            {item.label}
          </Chip>
        ))}
      </ChipRow>
      <div className={`${s.links} motion-fade-in`} key={section}>
        {pairs?.map((item) => (
          <div key={item.form} className={s.link}>
            <WordLink form={item.form} disabled={busy} onOpen={() => open(item.form, item.partOfSpeech)} />
            <span className={s.linkGloss}>{[item.partOfSpeech, item.english].filter(Boolean).join(" · ")}</span>
            {item.distinction && <p className={s.body}>{item.distinction}</p>}
          </div>
        ))}
        {section === "collocations" &&
          d?.collocations?.map((item) => (
            <div key={item} className={s.link}>
              <SurfaceButton className={s.linkPhrase} lang="fr" disabled={busy} onClick={() => open(item)} title={`Explorer « ${item} »`}>
                {item}
              </SurfaceButton>
            </div>
          ))}
        {section === "family" &&
          family.map((item) => (
            <div key={`${item.form}-${item.label}`} className={s.link}>
              <WordLink form={item.form} disabled={busy} onOpen={() => open(item.form, item.partOfSpeech, true)} />
              {item.label && <span className={s.linkGloss}>{item.label}</span>}
              {item.note && <p className={s.body}>{item.note}</p>}
            </div>
          ))}
      </div>
      {section === "family" && (
        <div className={s.familyCards}>
          <span className={s.moodLabel}>Fiches de la famille</span>
          <ChipRow label="Entrées de la famille de mots">
            {cards.map((entry) => (
              <Chip
                key={`${entry.french}-${entry.partOfSpeech}`}
                className={s.pill}
                selected={entry.french === word.french && entry.partOfSpeech === word.partOfSpeech}
                disabled={busy || generating}
                onClick={() => open(entry.french, entry.partOfSpeech, true)}
              >
                {vocabularyHeadword(
                  entry.french,
                  entry.partOfSpeech,
                  entry.french === root.french
                    ? root.details?.gender
                    : root.details?.familyPreviews?.find((preview) => preview.french === entry.french && preview.partOfSpeech === entry.partOfSpeech)?.details.gender,
                )}{" "}
                <small>{entry.partOfSpeech}</small>
              </Chip>
            ))}
          </ChipRow>
          <ControlButton
            variant="secondary"
            size="comfortable"
            tooltip="Générer ensemble les entrées de la famille"
            disabled={generating || busy}
            icon={generating ? <LoadingIcon size={iconSize.md} className="spin" /> : <AiIcon size={iconSize.md} />}
            onClick={() => void completeFamily()}
          >
            Compléter la famille
          </ControlButton>
        </div>
      )}
      {generating && <VocabularyProgress busy words={progress.preparedWords} families={progress.preparedFamilies} label="Préparation des fiches de famille…" />}
      {section === "synonyms" && !pairs?.length && <p className={s.body}>{d?.synonymsNote || "Cette section sera ajoutée lors de l’actualisation de la fiche."}</p>}
      {section === "antonyms" && !pairs?.length && <p className={s.body}>{d?.antonymsNote || "Cette section sera ajoutée lors de l’actualisation de la fiche."}</p>}
      {section === "collocations" && !d?.collocations?.length && <p className={s.body}>Aucune collocation enregistrée.</p>}
      {section === "family" && (d?.familyNote ? <p className={s.body}>{d.familyNote}</p> : !family.length && <p className={s.body}>Aucun mot de la même famille enregistré.</p>)}
      {tags.length > 0 && (
        <div className={s.themesRow}>
          <span className={s.moodLabel}>Thèmes associés</span>
          <div className={s.themes} role="group" aria-label="Thèmes associés">
            {tags.map((tag) => (
              <SurfaceButton key={tag} className={s.theme} title={`Filtrer par #${tag}`} onClick={() => onTagClick?.(tag)}>
                <KeywordIcon size={iconSize.xs} aria-hidden="true" />
                {tag}
              </SurfaceButton>
            ))}
          </div>
        </div>
      )}
      {!d && <p className={s.empty}>Enrichissez la fiche pour afficher les collocations et la famille du mot.</p>}
    </div>
  );
}

/**
 * The lexicon writes a form shared by two persons once (« préviens » for je and tu), and a saved
 * table can then miss one of them. The missing person is read back from the same lexicon entries.
 */
function completeParadigm(table: Paradigm, details: WordDetails | null): Paradigm {
  if (table.kind !== "simple" || table.forms.length >= 6) return table;
  const forms = persons.flatMap(([pronoun, person, number]) => {
    const known = table.forms.find((form) => form.pronoun === pronoun);
    if (known) return [known];
    const entry = details?.inflections?.find((item) => [table.mood, table.tense, person, number].every((feature) => item.features.includes(feature)));
    return entry ? [{ pronoun, form: entry.form }] : [];
  });
  return forms.length > table.forms.length ? { ...table, forms, note: forms.length === 6 ? undefined : table.note } : table;
}

const kindLabel = (table: Paradigm) =>
  `${table.kind === "périphrase" ? "Construction verbale" : table.kind === "composé" ? "Temps composé" : table.kind === "impératif" ? "Ordre ou conseil" : table.kind === "non_personnel" ? "Sans sujet" : "Temps simple"} · ${table.source === "LEFFF" ? "Lexique" : table.source === "construction" ? "Construction" : "Fiche"}`;

/** Conjugaison: a row of moods, then every tense of the chosen mood, then its six forms in big type. */
export function Conjugation({ context }: { context: WordCardNextContext }) {
  const { details, playing, listen, open } = context;
  const all = useMemo(() => {
    const tables = buildVisibleConjugations(details).map((table) => completeParadigm(table, details));
    return moods.flatMap(([mood]) => tables.filter((table) => table.mood === mood));
  }, [details]);
  const [at, setAt] = useState(0);
  const current = all[Math.min(at, all.length - 1)];
  const others = useMemo(() => {
    const shownForms = new Set(all.flatMap((table) => table.forms.map((form) => form.form.replace(/^en\s+/i, "").trim().toLocaleLowerCase("fr"))));
    const groups = new Map<string, Set<string>>();
    for (const entry of details?.inflections || []) {
      const features = groups.get(entry.form) || new Set<string>();
      entry.features.forEach((feature) => features.add(feature));
      groups.set(entry.form, features);
    }
    const list = [...groups].map(([form, features]) => ({ form, features: [...features] }));
    return { total: list.length, rest: list.filter((entry) => !shownForms.has(entry.form.trim().toLocaleLowerCase("fr"))) };
  }, [all, details]);
  if (!current) return <p className={s.empty}>Cette fiche n’a pas encore de conjugaison.</p>;

  const inMood = all.filter((table) => table.mood === current.mood);
  const go = (table: Paradigm | undefined) => table && setAt(all.indexOf(table));
  const index = all.indexOf(current);
  const said = (form: { pronoun: string; form: string }) => [form.pronoun, form.form].filter(Boolean).join(" ");
  const spoken = current.forms.map(said).join(", ");
  const personal = current.kind !== "non_personnel" && current.kind !== "périphrase";
  return (
    <div className={s.stack}>
      <Tabs
        label="Modes et formes verbales"
        items={moods
          .map(([id, label]) => ({ id, label, count: all.filter((table) => table.mood === id).length }))
          .filter((mood) => mood.count > 0)
          .map((mood) => ({ ...mood, ariaLabel: `${mood.label} · ${mood.count} tableaux` }))}
        value={current.mood}
        onChange={(mood) => go(all.find((table) => table.mood === mood))}
      />
      <div className={s.tenses}>
        <ChipRow label="Temps">
          {inMood.map((table) => (
            <Chip key={table.tense} className={s.pill} selected={table === current} onClick={() => go(table)}>
              {table.label}
            </Chip>
          ))}
        </ChipRow>
        <ControlGroup aria-label="Parcourir les temps">
          <ControlButton variant="icon" tooltip={all[index - 1] ? `Précédent : ${all[index - 1].label}` : "Premier temps"} aria-label="Temps précédent" disabled={index <= 0} onClick={() => go(all[index - 1])}>
            <PreviousIcon size={iconSize.md} />
          </ControlButton>
          <span className={s.position}>
            {index + 1} / {all.length}
          </span>
          <ControlButton variant="icon" tooltip={all[index + 1] ? `Suivant : ${all[index + 1].label}` : "Dernier temps"} aria-label="Temps suivant" disabled={index >= all.length - 1} onClick={() => go(all[index + 1])}>
            <NextIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Écouter tout le temps" aria-label={`Écouter : ${current.label}`} onClick={() => listen(spoken)}>
            {playing === spoken ? <SoundBars /> : <ListenIcon size={iconSize.md} />}
          </ControlButton>
        </ControlGroup>
      </div>
      <div
        className={`${s.forms} motion-fade-in`}
        key={`${current.mood}-${current.tense}`}
        data-stacked={!personal || undefined}
        style={{ "--form-ch": Math.max(...current.forms.map((form) => form.form.length)) } as CSSProperties}
        aria-label={current.label}
        role="group"
        lang="fr"
      >
        {current.forms.map((form, position) => {
          const { stem, ending } = conjugationEnding(form.form, form.pronoun, current.tense, current.mood, current.kind);
          const pronoun = form.pronoun === "je" && /^[aeiouyhàâéèêëîïôûœ]/i.test(form.form) ? "j’" : shortPronouns[form.pronoun] || form.pronoun;
          const line = said(form);
          return (
            <div key={position} className={s.form}>
              <span className={s.pronoun} title={form.pronoun}>
                {pronoun}
              </span>
              <SurfaceButton className={s.verb} aria-label={`Écouter : ${line}`} title="Écouter" onClick={() => listen(line)}>
                {stem}
                <span className={s.ending}>{ending}</span>
                {playing === line && <SoundBars />}
              </SurfaceButton>
            </div>
          );
        })}
      </div>
      <p className={s.source}>
        {kindLabel(current)}
        {current.note ? ` · ${current.note}` : ""}
      </p>
      {others.total > 0 && (
        <p className={s.source} role="status">
          <SelectedIcon size={iconSize.sm} aria-hidden="true" /> {others.total - others.rest.length} / {others.total} formes du lexique sont réparties dans les tableaux.
        </p>
      )}
      {others.rest.length > 0 && (
        <details className={s.other}>
          <summary>Autres formes reconnues — {others.rest.length}</summary>
          <p className={s.source}>Ces formes sont conservées ici car le lexique ne fournit pas assez d’informations pour les placer dans un paradigme.</p>
          <div className={s.themes}>
            {others.rest.map((entry) => (
              <SurfaceButton key={entry.form} className={s.theme} title={entry.features.join(" · ") || "Forme attestée"} onClick={() => open(entry.form)}>
                {entry.form}
              </SurfaceButton>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** Grammaire, for a word that isn't a verb: its grammar note and the forms the lexicon knows. */
export function Grammar({ context }: { context: WordCardNextContext }) {
  const { word, details: d, forms, open } = context;
  const groups = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const entry of d?.inflections || []) {
      const features = map.get(entry.form) || new Set<string>();
      entry.features.forEach((feature) => features.add(feature));
      map.set(entry.form, features);
    }
    return [...map].map(([form, features]) => ({ form, features: [...features] }));
  }, [d]);
  const lower = (value: string) => value.trim().toLocaleLowerCase("fr");
  const isAdverb = word.partOfSpeech === "adverbe" || d?.partOfSpeech === "adverbe";
  const connector = COMMON_FRENCH_CONNECTORS.find((entry) => normalizeForSearch(entry.connector) === normalizeForSearch(word.french));
  const isConnector = word.partOfSpeech === "connecteur" || Boolean(connector);
  const slot = (gender: string, number: string) => [...new Set(groups.filter((entry) => entry.features.includes(gender) && entry.features.includes(number)).map((entry) => entry.form))];

  const rows: { label: string; forms: string[] }[] = [];
  if (word.partOfSpeech === "nom") {
    for (const number of ["singulier", "pluriel"] as const) {
      const found = [...new Set([...slot("masculin", number), ...slot("féminin", number)])];
      const fallback = number === "singulier" ? word.french : !found.length && d?.plural && d.plural !== word.french ? d.plural : "";
      const shown = found.length ? found : fallback ? [fallback] : [];
      if (shown.length) rows.push({ label: number === "singulier" ? "Singulier" : "Pluriel", forms: shown });
    }
  } else if (word.partOfSpeech === "adjectif") {
    for (const [gender, number, label] of [
      ["masculin", "singulier", "Masculin singulier"],
      ["féminin", "singulier", "Féminin singulier"],
      ["masculin", "pluriel", "Masculin pluriel"],
      ["féminin", "pluriel", "Féminin pluriel"],
    ]) {
      const found = slot(gender, number);
      if (found.length) rows.push({ label, forms: found });
    }
  } else if (isAdverb) {
    rows.push({ label: "Forme de référence", forms: [word.french] });
    const variants = groups.filter((entry) => lower(entry.form) !== lower(word.french)).map((entry) => entry.form);
    if (variants.length) rows.push({ label: "Autres formes", forms: variants });
  }
  const placed = new Set([...rows.flatMap((row) => row.forms), ...(isAdverb ? groups.map((entry) => entry.form) : [])].map(lower));
  const rest = groups.filter((entry) => !placed.has(lower(entry.form)));
  const note =
    word.partOfSpeech === "nom"
      ? `${d?.gender && d.gender !== "sans objet" ? `Nom ${d.gender}. ` : ""}Formes classées selon leur genre et leur nombre à partir du lexique morphologique.`
      : word.partOfSpeech === "adjectif"
        ? "Formes d’accord reconnues dans le lexique morphologique français."
        : isAdverb
          ? "Les adverbes ne s’accordent généralement pas. Les variantes ne sont affichées que si le lexique en reconnaît."
          : "";
  return (
    <div className={s.stack}>
      {rows.length > 0 && (
        <div className={s.forms} data-stacked lang="fr">
          {rows.map((row) => (
            <div key={row.label} className={s.form}>
              <span className={s.pronoun}>{row.label}</span>
              <span className={s.formWords}>
                {row.forms.map((form) => (
                  <SurfaceButton key={form} className={s.verb} title={`Explorer « ${form} »`} onClick={() => open(form)}>
                    {form}
                  </SurfaceButton>
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
      {isAdverb && rows.length === 1 && <p className={s.source}>Forme invariable.</p>}
      <p className={s.body}>
        <InteractiveText
          text={d?.grammarFrench || word.grammarFrench || "Générez la fiche complète pour afficher les formes grammaticales."}
          targetWord={word.french}
          targetWordForms={forms}
          onWordClick={(clicked) => open(clicked)}
        />
      </p>
      {isConnector && (
        <div className={s.trap}>
          <span className={s.moodLabel}>Fonction dans le discours</span>
          <span className={s.trapTitle}>
            {connector ? CONNECTOR_CATEGORY_LABELS[connector.category] : "Connecteur logique"}
            {connector ? ` · registre ${connector.register}` : ""}
          </span>
          <p className={s.body}>{connector?.explanation || `« ${word.french} » relie des mots ou des idées. Son rôle précis dépend de la phrase où il est employé.`}</p>
        </div>
      )}
      {note && <p className={s.source}>{note}</p>}
      {rest.length > 0 && (
        <details className={s.other}>
          <summary>Autres formes grammaticales — {rest.length}</summary>
          <p className={s.source}>
            {word.partOfSpeech === "nom" || word.partOfSpeech === "adjectif"
              ? "Formes reconnues que le lexique ne permet pas de classer par genre ou par nombre."
              : "Formes conservées dans la référence lexicale, sans catégorie morphologique plus précise."}
          </p>
          <div className={s.themes}>
            {rest.map((entry) => (
              <SurfaceButton key={entry.form} className={s.theme} title={entry.features.join(" · ") || "Forme attestée"} onClick={() => open(entry.form)}>
                {entry.form}
              </SurfaceButton>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
