// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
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
  const sortBy = column?.sort && !onSort ? column.sort : undefined;
  // Speed pass (11 Nov): sorted once per change of rows or sort, each row's key read once, rather
  // than on every render with the sort function called twice per comparison.
  const sortRef = useRef(sortBy);
  sortRef.current = sortBy;
  const sorted = useMemo(() => {
    const by = sortRef.current;
    if (!by) return rows;
    const keyed = rows.map((row) => ({ row, key: by(row) }));
    keyed.sort((a, b) => {
      const compared =
        typeof a.key === "number" && typeof b.key === "number"
          ? a.key - b.key
          : String(a.key).localeCompare(String(b.key), "fr", { numeric: true });
      return sort.descending ? -compared : compared;
    });
    return keyed.map((item) => item.row);
  }, [rows, sort.column, sort.descending, !sortBy]);
  // The open handler is read when a row is used, so rows don't re-render when a parent passes a
  // new function each render.
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  // A long table mounts in steps of a few dozen rows a frame, so opening it answers at once.
  const shownCount = useProgressiveCount(sorted.length);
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
          {sorted.slice(0, shownCount).map((row) => (
            <Row
              key={rowKey(row)}
              row={row}
              id={rowId?.(row)}
              data={rowData?.(row)}
              label={onOpen ? rowLabel(row) : undefined}
              openable={!!onOpen}
              openRef={openRef as React.RefObject<((row: unknown) => void) | undefined>}
              columns={columns as DataColumn<unknown>[]}
              actions={actions as ((row: unknown) => ReactNode) | undefined}
            />
          ))}
        </tbody>
      </table>
      {!sorted.length && <div className={s.empty}>{empty}</div>}
    </div>
  );
}

const fromInside = (event: MouseEvent | KeyboardEvent) =>
  !!(event.target as Element).closest(
    "button:not([data-row-open]), a, input, .interactive-word, .global-word-menu, .selection-tutor-popover",
  );

type RowProps = {
  row: unknown;
  id?: string;
  data?: Record<string, string | undefined>;
  label?: string;
  openable: boolean;
  openRef: React.RefObject<((row: unknown) => void) | undefined>;
  columns: DataColumn<unknown>[];
  actions?: (row: unknown) => ReactNode;
};
const sameData = (a?: Record<string, string | undefined>, b?: Record<string, string | undefined>) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};
/**
 * One row, drawn again only when its row, its columns, its actions or its label change (speed pass,
 * 11 Nov): opening a row, typing in a search or re-sorting no longer redraws every other row. A
 * parent that builds its columns or actions anew on each render still gets a fresh row each time.
 */
const Row = memo(
  function Row({ row, id, data, label, openable, openRef, columns, actions }: RowProps) {
    return (
      <tr
        id={id}
        {...data}
        className={openable ? s.openable : ""}
        tabIndex={openable ? 0 : undefined}
        aria-label={label}
        onClick={(event) => {
          const open = openRef.current;
          if (!open || fromInside(event) || window.getSelection()?.toString().trim()) return;
          open(row);
        }}
        onKeyDown={(event) => {
          const open = openRef.current;
          if (!open || event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open(row);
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
    );
  },
  (a, b) =>
    a.row === b.row &&
    a.columns === b.columns &&
    a.actions === b.actions &&
    a.label === b.label &&
    a.id === b.id &&
    a.openable === b.openable &&
    sameData(a.data, b.data),
);

const FIRST_ROWS = 40;
const ROWS_PER_FRAME = 40;
/** How many rows to draw: the first few dozen at once, then more each frame until all are drawn. */
function useProgressiveCount(total: number) {
  const [count, setCount] = useState(Math.min(total, FIRST_ROWS));
  useEffect(() => {
    if (count >= total) return;
    const frame = requestAnimationFrame(() => setCount((n) => Math.min(total, n + ROWS_PER_FRAME)));
    return () => cancelAnimationFrame(frame);
  }, [count, total]);
  return Math.min(count, total);
}

