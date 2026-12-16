// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";

test("Français libre skips what it picked in the last two weeks", async () => {
  const { matchPick, optionKey } = await import("../src/lib/server/free-french");
  const jobs = { id: "easy-french-1", kind: "watch", sourceId: "easy-french", source: "Easy French", title: "Jobs in French: travail et métiers", minutes: 12, href: "https://www.youtube.com/watch?v=jobs" };
  const other = { id: "innerfrench-0", kind: "listen", sourceId: "innerfrench", source: "InnerFrench", title: "E200 Toutes les bonnes choses", minutes: 25, href: "https://example.org/e200" };
  const context = { theme: "Travail et métiers", words: ["travail"], level: "B1" };
  assert.equal(matchPick([jobs, other] as never, context)?.id, "easy-french-1");
  assert.equal(matchPick([jobs, other] as never, context, new Set([optionKey(jobs)]))?.id, "innerfrench-0");
  // When everything was picked recently, it still picks something.
  assert.equal(matchPick([jobs] as never, context, new Set([optionKey(jobs)]))?.id, "easy-french-1");
});
