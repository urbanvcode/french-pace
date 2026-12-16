// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Fragment } from "react";
import { Workflow } from "lucide-react";
import { AddIcon } from "@/components/ui/icons";
import GrammarInteractiveText from "./GrammarInteractiveText";
import s from "./GrammarFormulaStructure.module.css";
import { splitFormula, unwrapFormulaGroup } from "@/lib/grammar-formula";

function kind(text: string) {
  if (/verbe|terminaison|radical/i.test(text)) return "verb";
  if (/sujet|antécédent/i.test(text)) return "subject";
  if (/expression|connecteur|^que$|^dont$|^ce (?:qui|que|dont)$/i.test(text))
    return "connector";
  return "clause";
}

export default function GrammarFormulaStructure({ text }: { text: string }) {
  const branches = splitFormula(text, "|\n");
  return (
    <div className={s.structure} aria-label="Schéma de construction">
      <header className={s.heading}>
        <Workflow size={17} />
        <span>Structure de la phrase</span>
      </header>
      <div className={s.branches}>
        {branches.map((raw, index) => {
          // Strip brackets only when they surround the entire branch.
          const row = unwrapFormulaGroup(raw);
          const heading = row.match(/^([^:+]{1,45}):\s*/);
          const body = heading ? row.slice(heading[0].length) : row;
          return (
            <div className={s.branch} key={index}>
              {heading && <h4>{heading[1]}</h4>}
              <div className={s.flow}>
                {splitFormula(body, "+")
                  .map(unwrapFormulaGroup)
                  .map((part, n) => (
                    <Fragment key={n}>
                      {n > 0 && (
                        <span className={s.join} aria-label="puis">
                          <AddIcon size={14} />
                        </span>
                      )}
                      <span className={s.component} data-kind={kind(part)}>
                        <GrammarInteractiveText
                          text={part}
                          contextText={text}
                        />
                      </span>
                    </Fragment>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
