// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { quizItemVersion } from "./schema";

/**
 * `v` is our schema version, not the model's to choose. Models number it like a question (2, 3…),
 * leave it out of a repair, or once wrote `{"v":"q4"}` with no `id`: the question's own name in the
 * wrong field, which cost a repair for nothing it could fix. So `v` is set by code, the name goes
 * back to `id` when `id` is missing, and what was found stays in `versionFrom` on the saved row.
 * The question schema leaves that field out of what ships.
 */
export function settleReplyVersion(item: { v?: unknown; id?: unknown; versionFrom?: unknown }) {
  if (item.v === quizItemVersion) return;
  if ((typeof item.id !== "string" || !item.id) && typeof item.v === "string" && item.v.trim()) item.id = item.v.trim();
  item.versionFrom = item.v ?? "missing";
  item.v = quizItemVersion;
}

/**
 * An `id` is only a name, and a missing one sent a whole set back for repair (« Question mal formée :
 * id », 5 times in 84 jobs in 6.5c). A number becomes its text. A question with none takes the first
 * free `q` number. This runs on a list the model sent; a repair's replies are lined up by the engine.
 */
export function settleReplyIds(list: unknown[]) {
  const items = list.filter((item): item is { id?: unknown } => !!item && typeof item === "object");
  for (const item of items) if (typeof item.id === "number") item.id = String(item.id);
  const taken = new Set(items.map((item) => item.id));
  let next = 1;
  for (const item of items) {
    if (typeof item.id === "string" && item.id) continue;
    while (taken.has(`q${next}`)) next += 1;
    item.id = `q${next}`;
    taken.add(item.id);
  }
}
