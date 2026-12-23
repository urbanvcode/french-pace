// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, type Page } from "@playwright/test";

/**
 * Finds rows where a capsule (ControlGroup) sits beside a pill or round control, and reports
 * their heights. The source is a plain string, run in the page.
 */
export const CONTROL_ROWS_SOURCE = `(() => {
  const isCapsule = (el) => el && el.getAttribute && el.getAttribute("role") === "group" && /ControlButton[^ ]*__group/.test(String(el.className));
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
  };
  const pill = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.borderRadius.includes("%") || parseFloat(cs.borderRadius) >= r.height / 2 - 1;
  };
  const short = (cls) => String(cls).split(" ").map((c) => c.replace(/^.*?__.*?__/, "").replace(/^.*__/, "")).filter(Boolean).join(" ").slice(0, 70);
  return () => {
    const rows = [];
    for (const cap of document.querySelectorAll('[role="group"]')) {
      if (!isCapsule(cap) || !visible(cap)) continue;
      const cr = cap.getBoundingClientRect();
      const seen = new Set();
      const neighbours = [];
      let scope = cap.parentElement;
      for (let depth = 0; depth < 2 && scope; depth++, scope = scope.parentElement) {
        for (const b of scope.querySelectorAll("button, a")) {
          if (seen.has(b) || cap.contains(b) || !visible(b)) continue;
          if (isCapsule(b.closest('[role="group"]'))) continue;
          if (b.closest("form")) continue; // a button inside a field belongs to the field
          if (b.closest("[data-quiz-path]")) continue; // a stop is a point on the path, sized by how many there are
          // A tab sits inside its bar (12.17): the bar is what stands in the row, so measure it.
          const r = (b.getAttribute("role") === "tab" && b.closest('[role="tablist"]') || b).getBoundingClientRect();
          if (Math.abs(r.top + r.height / 2 - (cr.top + cr.height / 2)) > 24) continue;
          if (!pill(b) || r.height < 28 || r.height > 70) continue;
          seen.add(b);
          neighbours.push({
            label: (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 30),
            height: Math.round(r.height * 10) / 10,
            shared: /ControlButton/.test(String(b.className)),
            cls: short(b.className),
          });
        }
      }
      rows.push({
        group: cap.getAttribute("aria-label"),
        bare: /__bare/.test(String(cap.className)),
        height: Math.round(cr.height * 10) / 10,
        neighbours,
      });
    }
    return rows;
  };
})()`;

export type ControlRow = {
  group: string | null;
  bare: boolean;
  height: number;
  neighbours: { label: string; height: number; shared: boolean; cls: string }[];
};

export async function controlRows(page: Page): Promise<ControlRow[]> {
  return page.evaluate(`(${CONTROL_ROWS_SOURCE})()`) as Promise<ControlRow[]>;
}

/**
 * Controls in one row share one height: a pill or round icon button beside a capsule is as tall
 * as the capsule. Fails with the rows that differ, so a new screen cannot bring the mismatch back.
 * `min` guards against a test that found no row at all.
 */
export async function expectControlRowsMatch(page: Page, min = 1) {
  const rows = (await controlRows(page)).filter((row) => !row.bare && row.neighbours.length);
  const wrong = rows.flatMap((row) =>
    row.neighbours
      .filter((neighbour) => Math.abs(neighbour.height - row.height) > 0.5)
      .map((neighbour) => `${row.group} ${row.height}px beside ${neighbour.label} ${neighbour.height}px (${neighbour.cls})`),
  );
  expect(wrong, "controls in one row share one height").toEqual([]);
  expect(rows.length, "rows found").toBeGreaterThanOrEqual(min);
}
