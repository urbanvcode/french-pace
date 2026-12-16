// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import InteractiveText from "@/components/vocabulary/InteractiveText";
import t from "@/components/ui/Type.module.css";
import { ReadingSheetIcon, TableIcon, iconSize } from "@/components/ui/icons";
import type { PublicUnit } from "@/lib/reading-exam";
import { paragraphs } from "@/lib/exams/paragraphs";

export { paragraphs };
import s from "./ExamPlayer.module.css";

const letters = ["A", "B", "C", "D"] as const;

/** French text with word hover and the word menu, and the evidence lit once it may be shown. */
export function Words({ text, evidence }: { text: string; evidence?: string }) {
  return <InteractiveText text={text} targetWord={evidence} />;
}

function Chart({ chart, charts, letter }: { chart: PublicUnit["charts"][number]; charts: PublicUnit["charts"]; letter: string }) {
  const values = charts.flatMap((c) => c.values);
  const min = Math.min(...values),
    max = Math.max(...values);
  const pad = Math.max((max - min) * 0.15, 1),
    low = min - pad,
    high = max + pad;
  const x = (i: number) => 45 + (i / Math.max(1, chart.values.length - 1)) * 275;
  const y = (v: number) => 165 - ((v - low) / (high - low)) * 130;
  return (
    <figure className={s.chart}>
      <figcaption className={t.label}>
        Graphique {letter} · <Words text={chart.title} />
      </figcaption>
      <span className={t.meta}>
        <Words text={chart.axisLabel} />
      </span>
      <svg viewBox="0 0 350 220" role="img" aria-label={`${chart.title}. ${chart.labels.map((label, i) => `${label} : ${chart.values[i]}`).join(", ")}`}>
        {[0, 1, 2, 3].map((i) => {
          const v = low + ((high - low) * i) / 3;
          return (
            <g key={i}>
              <line x1="45" x2="320" y1={y(v)} y2={y(v)} className={s.chartGrid} />
              <text x="38" y={y(v) + 4} textAnchor="end" className={s.chartText}>
                {v.toFixed(1)}
              </text>
            </g>
          );
        })}
        <polyline className={s.chartLine} points={chart.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
        {chart.values.map((v, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(v)} r="3" className={s.chartDot} />
            <text x={x(i)} y={y(v) - 9} textAnchor="middle" className={s.chartText}>
              {v.toLocaleString("fr")}
            </text>
            <text x={x(i)} y="185" transform={`rotate(-35 ${x(i)} 185)`} textAnchor="end" className={s.chartText}>
              {chart.labels[i]}
            </text>
          </g>
        ))}
      </svg>
      <table className={s.table} aria-label={`Données du graphique ${letter}`}>
        <caption className={`${t.meta} ${s.withIcon}`}>
          <TableIcon size={iconSize.sm} aria-hidden="true" /> Données du graphique {letter}
        </caption>
        <tbody>
          {chart.labels.map((label, i) => (
            <tr key={i}>
              <th scope="row">
                <Words text={label} />
              </th>
              <td>{chart.values[i].toLocaleString("fr")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/**
 * A reading unit's documents, as on an exam sheet: one after another, then the charts. A blank shows
 * its number while the attempt is open, and the right words once it is corrected.
 */
export function ReadingDocuments({
  unit,
  evidence,
  filled,
}: {
  unit: PublicUnit;
  /** Lit in the text once it may be shown: after the session, or once the question is corrected. */
  evidence?: { sourceId: string; quote: string };
  /** Corrected blanks: the blank's number and its right words. */
  filled?: Record<number, string>;
}) {
  return (
    <div className={unit.type === "comparison" ? s.docGrid : s.docs} data-exam-documents>
      {unit.documents.map((doc, i) => {
        const quote = evidence && evidence.sourceId === doc.id ? evidence.quote : undefined;
        return (
          <article key={doc.id} className={s.doc} lang="fr">
            <span className={`${t.meta} ${s.withIcon}`}>
              <ReadingSheetIcon size={iconSize.sm} aria-hidden="true" />
              {unit.type === "comparison" ? `Texte ${letters[i]}` : unit.documents.length > 1 ? `Document ${i + 1} sur ${unit.documents.length}` : "Document"}
            </span>
            <h3 className={t.panelTitle}>
              <Words text={doc.title} evidence={quote} />
            </h3>
            {doc.heading && (
              <span className={t.meta}>
                <Words text={doc.heading} evidence={quote} />
              </span>
            )}
            <div className={s.docBody}>
              {paragraphs(doc.body).map((para, p) => (
                <p key={p}>
                  {para.split(/(\[[12]\])/).map((part, j) => {
                    const blank = /^\[(\d)\]$/.exec(part);
                    if (!blank) return <Words key={j} text={part} evidence={quote} />;
                    const number = Number(blank[1]);
                    return (
                      <mark key={j} className={s.blank} data-filled={filled?.[number] ? true : undefined}>
                        {filled?.[number] ? <Words text={filled[number]} /> : `(${number}) …`}
                      </mark>
                    );
                  })}
                </p>
              ))}
            </div>
            {doc.rows.length > 0 && (
              <div className={s.tableScroll}>
                <table className={s.table}>
                  <tbody>
                    {doc.rows.map((row, r) => (
                      <tr key={r}>
                        {row.map((cell, c) => (
                          <td key={c}>
                            <Words text={cell} evidence={quote} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        );
      })}
      {unit.charts.map((chart, i) => (
        <Chart key={chart.id} chart={chart} charts={unit.charts} letter={letters[i]} />
      ))}
    </div>
  );
}
