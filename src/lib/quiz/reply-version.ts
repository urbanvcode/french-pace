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
