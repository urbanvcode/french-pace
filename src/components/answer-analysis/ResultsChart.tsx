// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Tooltip from "@/components/ui/Tooltip";
import { ChartIcon, CorrectIcon, PartialIcon, TableIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import { isWritingTarget, misses, type ResultGroup } from "@/lib/quiz/patterns";
import s from "./ResultsChart.module.css";

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/** The words for one group's counts, in the order of its bar: right, then partly right, then wrong. */
export function describeGroup(group: ResultGroup) {
  if (!group.scored) return "Aucune réponse comptée";
  // A writing mistake has no right answers beside it (M.2): only the mistakes are counted.
  if (isWritingTarget(group)) return `${plural(group.wrong, "faute")} relevée${group.wrong > 1 ? "s" : ""}`;
  const parts = [plural(group.right, "juste")];
  if (group.partial) parts.push(`${group.partial} en partie`);
  parts.push(plural(group.wrong, "fausse"));
  return `${parts.join(", ")} sur ${group.scored}`;
}

const tones = [
  { key: "right", label: "Juste", Icon: CorrectIcon },
  { key: "partial", label: "En partie", Icon: PartialIcon },
  { key: "wrong", label: "Faux", Icon: WrongIcon },
] as const;

/**
 * Results by part or target: one bar per group, split into right, partly right and wrong, with the counts
 * in words beside it and the same figures as a table. The colours are the results' own verdict tokens, and
 * the verdicts are also told apart by icon and word, never by colour alone. A bar shows shares, so a group
 * of three answers and a group of thirty read on the same scale; the count says how much it rests on.
 */
export default function ResultsChart({
  groups,
  title,
  note,
  limit = 8,
  rowLabel = "Cible",
  id,
}: {
  groups: ResultGroup[];
  title: string;
  /** One line under the title, such as what the groups are sorted by. */
  note?: string;
  /** Bars shown before the table; the table always has them all. */
  limit?: number;
  /** The table's first column: what each row is, such as « Cible » or « Partie ». */
  rowLabel?: string;
  id?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const heading = useId();
  const used = tones.filter(({ key }) => groups.some((group) => group[key] > 0));
  const bars = groups.slice(0, limit);
  return (
    <section className={s.chart} aria-labelledby={heading} data-results-chart={id} data-view={view}>
      <header className={s.head}>
        <div className={s.titles}>
          <h3 id={heading} className={s.title}>
            {title}
          </h3>
          {note && <p className={s.note}>{note}</p>}
        </div>
        <ControlButton
          size="row"
          variant="secondary"
          icon={view === "chart" ? <TableIcon size={iconSize.md} aria-hidden="true" /> : <ChartIcon size={iconSize.md} aria-hidden="true" />}
          aria-pressed={view === "table"}
          data-chart-view
          onClick={() => setView(view === "chart" ? "table" : "chart")}
        >
          {view === "chart" ? "Voir en tableau" : "Voir le graphique"}
        </ControlButton>
      </header>
      {view === "chart" ? (
        <>
          <ul className={s.legend} aria-label="Légende">
            {used.map(({ key, label, Icon }) => (
              <li key={key} className={s.legendItem} data-tone={key}>
                <span className={s.swatch} aria-hidden="true">
                  <Icon size={iconSize.xs} />
                </span>
                {label}
              </li>
            ))}
          </ul>
          <ul className={s.rows}>
            {bars.map((group) => (
              <li key={group.id} className={s.row} data-chart-row={group.id}>
                <span lang="fr" className={s.name}>
                  {group.label}
                </span>
                <span className={s.count}>{describeGroup(group)}</span>
                <Tooltip text={describeGroup(group)}>
                  <span className={s.bar} aria-hidden="true">
                    {tones.map(({ key }) =>
                      group[key] ? <span key={key} className={s.share} data-tone={key} style={{ flexGrow: group[key] }} /> : null,
                    )}
                  </span>
                </Tooltip>
              </li>
            ))}
          </ul>
          {groups.length > bars.length && (
            <p className={s.more} data-chart-more>
              {plural(groups.length - bars.length, "autre")} dans le tableau.
            </p>
          )}
        </>
      ) : (
        <div className={s.tableWrap} tabIndex={0} role="region" aria-label={`${title}, en tableau`}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{rowLabel}</th>
                <th scope="col">Justes</th>
                <th scope="col" className={s.wideOnly}>
                  En partie
                </th>
                <th scope="col" className={s.wideOnly}>
                  Fausses
                </th>
                <th scope="col" className={s.narrowOnly}>
                  À revoir
                </th>
                <th scope="col" className={s.wideOnly}>
                  Comptées
                </th>
                <th scope="col" className={s.narrowOnly}>
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.id} data-chart-table-row={group.id}>
                  <th scope="row" lang="fr">
                    {group.label}
                  </th>
                  <td>{group.right}</td>
                  <td className={s.wideOnly}>{group.partial}</td>
                  <td className={s.wideOnly}>{group.wrong}</td>
                  <td className={s.narrowOnly}>{misses(group)}</td>
                  <td>{group.scored}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
