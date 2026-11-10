"use client";

import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import SurfaceButton from "./SurfaceButton";
import { SortAscendingIcon, SortDescendingIcon, SortIcon, iconSize } from "./icons";
import s from "./DataTable.module.css";

export type DataColumn<T> = {
  id: string;
  label: string;
  render: (row: T) => ReactNode;
  /** Gives the column a sort button; the value it sorts by. */
  sort?: (row: T) => string | number;
  /** The column that names the row: kept wide and first to read. */
  main?: boolean;
};

/**
 * The one data table (12.13): sortable headers, rows with dividers, and the whole row as the target
 * that opens it (pointer and keyboard), with its own actions as separate controls on top. No inner
 * scroll: on a narrow screen it scrolls sideways only.
 */
export default function DataTable<T>({
  label,
  caption,
  columns,
  rows,
  rowKey,
  rowLabel,
  onOpen,
  actions,
  empty,
  initialSort,
  sortState,
  onSort,
  rowId,
  rowData,
}: {
  label: string;
  caption: string;
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** What opening the row does, read out on focus: « Ouvrir : … ». */
  rowLabel: (row: T) => string;
  onOpen?: (row: T) => void;
  actions?: (row: T) => ReactNode;
  empty: ReactNode;
  initialSort?: { column: string; descending: boolean };
  /** A paged list sorts all its rows itself: it passes the sort it applied and hears the next. */
  sortState?: { column: string; descending: boolean };
  onSort?: (next: { column: string; descending: boolean }) => void;
  /** An id on each row, so a list can glide its rows when they re-order (useGlide). */
  rowId?: (row: T) => string;
  /** data-* attributes on a row, for its state. */
  rowData?: (row: T) => Record<string, string | undefined>;
}) {
  const [own, setOwn] = useState(initialSort || { column: columns[0].id, descending: false });
  const sort = sortState ?? own;
  const setSort = onSort ?? setOwn;
  const column = columns.find((c) => c.id === sort.column);
  const sorted = column?.sort && !onSort
    ? [...rows].sort((a, b) => {
        const x = column.sort!(a);
        const y = column.sort!(b);
        const compared =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), "fr", { numeric: true });
        return sort.descending ? -compared : compared;
      })
    : rows;
  const fromInside = (event: MouseEvent | KeyboardEvent) =>
    !!(event.target as Element).closest(
      "button:not([data-row-open]), a, input, .interactive-word, .global-word-menu, .selection-tutor-popover",
    );
  return (
    <div className={s.wrap} role="region" aria-label={label}>
      <table className={s.table}>
        <caption className={s.caption}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.id}
                scope="col"
                className={c.main ? s.main : ""}
                aria-sort={sort.column === c.id ? (sort.descending ? "descending" : "ascending") : "none"}
              >
                {c.sort ? (
                  <SurfaceButton
                    className={s.sort}
                    onClick={() =>
                      setSort({ column: c.id, descending: sort.column === c.id ? !sort.descending : false })
                    }
                  >
                    {c.label}
                    {sort.column === c.id ? (
                      sort.descending ? (
                        <SortDescendingIcon size={iconSize.sm} aria-hidden="true" />
                      ) : (
                        <SortAscendingIcon size={iconSize.sm} aria-hidden="true" />
                      )
                    ) : (
                      <SortIcon size={iconSize.sm} aria-hidden="true" className={s.idle} />
                    )}
                  </SurfaceButton>
                ) : (
                  <span className={s.headLabel}>{c.label}</span>
                )}
              </th>
            ))}
            {actions && (
              <th scope="col" className={s.actionsHead}>
                <span className={s.caption}>Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={rowKey(row)}
              id={rowId?.(row)}
              {...rowData?.(row)}
              className={onOpen ? s.openable : ""}
              tabIndex={onOpen ? 0 : undefined}
              aria-label={onOpen ? rowLabel(row) : undefined}
              onClick={(event) => {
                if (!onOpen || fromInside(event) || window.getSelection()?.toString().trim()) return;
                onOpen(row);
              }}
              onKeyDown={(event) => {
                if (!onOpen || event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpen(row);
                }
              }}
            >
              {columns.map((c) => (
                <td key={c.id} className={c.main ? s.main : ""}>
                  {c.render(row)}
                </td>
              ))}
              {actions && <td className={s.actions}>{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {!sorted.length && <div className={s.empty}>{empty}</div>}
    </div>
  );
}
