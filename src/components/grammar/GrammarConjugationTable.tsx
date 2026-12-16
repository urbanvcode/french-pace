// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Palette } from "lucide-react";
import { HintIcon } from "@/components/ui/icons";
import TooltipButton from "@/components/ui/TooltipButton";
import { useId, useState } from "react";
import type { GeneratedGrammar } from "@/lib/generated-content";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { conjugationSegments } from "@/lib/grammar-highlights";
import GrammarInteractiveText from "./GrammarInteractiveText";

type Table = GeneratedGrammar["conjugationTables"][number];
const endings = ["e", "es", "e", "ions", "iez", "ent"];

function spokenConjugation(
  subject: string,
  form: string,
  subjunctive: boolean,
) {
  const subjects = subject.split("/").map((value) => value.trim());
  return subjects
    .map((person) => {
      if (!subjunctive) return `${person} ${form}`;
      const normalized = person.replace(/^(?:que|qu)['’]?\s*/iu, "");
      const intro = /^(?:il|elle|on|ils|elles)$/iu.test(normalized)
        ? `qu’${normalized}`
        : `que ${normalized}`;
      return `${intro} ${form}`;
    })
    .join(", ");
}

export default function GrammarConjugationTable({ table }: { table: Table }) {
  const [highlight, setHighlight] = useState(true);
  const [showFormation, setShowFormation] = useState(false);
  const formationId = useId();
  const subjunctive = /subjonctif présent/iu.test(table.title);
  const regularFinir =
    subjunctive &&
    table.rows.length === 6 &&
    table.rows.every((row, i) => row.form.trim() === `finiss${endings[i]}`);
  const segments = conjugationSegments(
    table.rows.map((row, index) => ({
      ...row,
      stem: row.stem ?? (regularFinir ? "finiss" : undefined),
      ending: row.ending ?? (regularFinir ? endings[index] : undefined),
    })),
  );
  const compound = segments.some((parts) =>
    parts.some((part) => part.role === "auxiliary"),
  );
  const canColor = segments.some((parts) => parts.length > 0);
  const steps = table.formationSteps?.length
    ? table.formationSteps
    : regularFinir
      ? [
          {
            title: "Partir du présent de l’indicatif",
            explanation: "Prenez la forme ils/elles du verbe finir au présent.",
            example: "ils finissent",
          },
          {
            title: "Trouver le radical",
            explanation:
              "Retirez la terminaison -ent. Il reste finiss-, le radical.",
            example: "finissent → finiss-",
          },
          {
            title: "Ajouter la terminaison",
            explanation:
              "Ajoutez -e, -es, -e, -ions, -iez ou -ent selon la personne. Finir garde le même radical pour les six personnes.",
            example: "finiss- + -e → que je finisse",
          },
        ]
      : [];

  return (
    <article className="grammar-conjugation-card">
      <div className="grammar-conjugation-heading">
        <h3>
          <GrammarInteractiveText
            text={table.title}
            className="grammar-heading-text"
          />
        </h3>
        <div className="grammar-conjugation-actions">
          {(steps.length > 0 || table.tipFrench || subjunctive) && (
            <TooltipButton
              tooltip="Comprendre la formation"
              aria-label="Comprendre la formation"
              aria-expanded={showFormation}
              aria-controls={showFormation ? formationId : undefined}
              className="grammar-conjugation-toggle"
              onClick={() => setShowFormation(!showFormation)}
            >
              <HintIcon size={17} />
            </TooltipButton>
          )}
          {canColor && (
            <TooltipButton
              tooltip={
                highlight
                  ? "Masquer les couleurs"
                  : compound
                    ? "Colorer auxiliaire et participe passé"
                    : "Colorer radical et terminaison"
              }
              aria-label={
                highlight
                  ? "Masquer les couleurs"
                  : compound
                    ? "Colorer auxiliaire et participe passé"
                    : "Colorer radical et terminaison"
              }
              type="button"
              className="grammar-conjugation-toggle"
              aria-pressed={highlight}
              onClick={() => setHighlight(!highlight)}
            >
              <Palette size={17} />
            </TooltipButton>
          )}
        </div>
      </div>
      {showFormation && (
        <div id={formationId}>
          {steps.length > 0 ? (
            <ol className="grammar-conjugation-steps">
              {steps.map((step, index) => (
                <li key={index}>
                  <span
                    className="grammar-conjugation-step-number"
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <div className="grammar-conjugation-step-content">
                    <h4>
                      <GrammarInteractiveText text={step.title} />
                    </h4>
                    <p>
                      <GrammarInteractiveText text={step.explanation} />
                    </p>
                    {step.example && (
                      <p className="grammar-conjugation-worked">
                        <GrammarInteractiveText text={step.example} />
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            table.formula && (
              <p className="grammar-conjugation-worked">
                <GrammarInteractiveText text={table.formula} />
              </p>
            )
          )}
          {(table.tipFrench || subjunctive) && (
            <aside className="grammar-conjugation-tip">
              <span className="grammar-conjugation-tip-icon" aria-hidden="true">
                ✦
              </span>
              <div>
                <h4>Astuce pour conjuguer facilement</h4>
                {table.tipFrench ? (
                  <p>
                    <GrammarInteractiveText text={table.tipFrench} />
                  </p>
                ) : (
                  <ul>
                    <li>
                      <GrammarInteractiveText text="Repère : partez de la forme ils au présent, puis retirez -ent pour trouver le radical." />
                    </li>
                    <li>
                      <GrammarInteractiveText text="Ajoutez les terminaisons dans l’ordre : -e, -es, -e, -ions, -iez, -ent." />
                    </li>
                    <li>
                      <GrammarInteractiveText text="Pour nous et vous, vérifiez le radical de nous au présent. Être et avoir sont irréguliers : apprenez leurs formes à part." />
                    </li>
                  </ul>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
      {highlight && canColor && (
        <div className="grammar-conjugation-legend" aria-label="Code couleur">
          <span>
            <i className="conjugation-stem" />{" "}
            {compound ? "Auxiliaire" : "Radical"}
          </span>
          <span>
            <i className="conjugation-ending" />{" "}
            {compound ? "Participe passé" : "Terminaison"}
          </span>
        </div>
      )}
      <table className="grammar-conjugation-forms">
        <thead>
          <tr>
            <th scope="col">Personne</th>
            <th scope="col">
              Forme {subjunctive ? "au subjonctif" : "conjuguée"}
            </th>
            <th scope="col" aria-label="Écouter" />
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => {
            const parts = segments[index];
            const segmented = highlight && parts.length > 0;
            const subject = subjunctive
              ? row.subject
                  .split("/")
                  .map((part) =>
                    /^(?:il|elle|on|ils|elles)$/iu.test(part.trim())
                      ? `qu’${part.trim()}`
                      : `que ${part.trim()}`,
                  )
                  .join(" / ")
              : row.subject;
            return (
              <tr key={index}>
                <th scope="row">
                  <GrammarInteractiveText text={subject} />
                </th>
                <td>
                  {segmented ? (
                    <span
                      className="grammar-conjugation-segments"
                      aria-label={row.form}
                    >
                      {parts.map((part, n) =>
                        part.role === "space" ? (
                          <span key={n}>{part.text}</span>
                        ) : (
                          <span
                            key={n}
                            className={
                              part.role === "stem" || part.role === "auxiliary"
                                ? "conjugation-stem"
                                : "conjugation-ending"
                            }
                          >
                            <GrammarInteractiveText
                              text={part.text}
                              contextText={`${subject} ${row.form} · ${table.title}`}
                            />
                          </span>
                        ),
                      )}
                    </span>
                  ) : (
                    <GrammarInteractiveText
                      text={row.form}
                      contextText={`${subject} ${row.form} · ${table.title}`}
                    />
                  )}
                </td>
                <td className="grammar-conjugation-audio-cell">
                  <PracticeAudioButton
                    text={spokenConjugation(row.subject, row.form, subjunctive)}
                    label="Écouter la conjugaison"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {showFormation && regularFinir && (
        <aside className="grammar-conjugation-exceptions">
          <h4>Quand le radical change</h4>
          <ul>
            <li>
              <GrammarInteractiveText text="Certains verbes ont deux radicaux. Prendre : ils prennent → prenn- (que je prenne), mais nous prenons → pren- (que nous prenions, que vous preniez). Pour nous et vous, partez du radical de nous au présent." />
            </li>
            <li>
              <GrammarInteractiveText
                text="Mémorisez les formes irrégulières : être → que je sois / que nous soyons ; avoir → que j’aie / que nous ayons. Autres radicaux : faire → fass-, pouvoir → puiss-, savoir → sach-."
                highlights={[
                  "que je sois",
                  "que nous soyons",
                  "que j’aie",
                  "que nous ayons",
                ]}
              />
            </li>
          </ul>
        </aside>
      )}
      {table.noteFrench && (
        <p className="grammar-v3-table-note">
          <GrammarInteractiveText text={table.noteFrench} />
        </p>
      )}
    </article>
  );
}
