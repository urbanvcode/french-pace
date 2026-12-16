// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ContextPack } from "./context";
import type { TutorStarter } from "./starters";
import { readTutorFailure, TUTOR_ERRORS, type TutorErrorBody, type TutorErrorCode } from "./errors";
import { LEGACY_HISTORY_KEY, LEGACY_IMPORTED_KEY } from "./legacy-history";
import type { StoredMessage, TutorTurnReply } from "./request";
import { TUTOR_CONTRACT_VERSION } from "./request";
import type { TutorPart } from "./parts";
import { TURN_STREAM_TYPE, turnStreamDecoder, type TurnStreamEvent } from "./stream-events";

/** The browser's half of the contract. No component touches `fetch` for a turn directly. */
export type TutorFailure = TutorErrorBody["error"];

export type TurnRequest = {
  provider: string;
  form: "full" | "mini";
  depth?: "fast" | "normal" | "detailed";
  level: string;
  frenchOnly: boolean;
  conversationId?: string;
  turnId: string;
  text: string;
  exclude: readonly string[];
  context?: ContextPack;
  image?: { mimeType: string; base64: string };
};

export type TurnResult = { ok: true; reply: TutorTurnReply } | { ok: false; failure: TutorFailure };

const failureOf = (code: TutorErrorCode): TutorFailure => ({
  code,
  message: TUTOR_ERRORS[code].message,
  retryable: TUTOR_ERRORS[code].retryable,
});

/** What the chat may show while a reply is written. Null: nothing yet, or what was shown is taken back. */
export type ReplyDraft = { parts: TutorPart[]; writing: string | null } | null;

function resultOf(body: unknown, status: number): TurnResult {
  if (status >= 200 && status < 300 && (body as { tutor?: unknown } | null)?.tutor)
    return { ok: true, reply: body as TutorTurnReply };
  return { ok: false, failure: readTutorFailure(body, status) };
}

/**
 * Reads a streamed turn. Its last line holds the same status and body as the plain answer, so the
 * result is decided exactly as it is there; a stream that ends without that line failed.
 */
async function readTurnStream(response: Response, onDraft: (draft: ReplyDraft) => void): Promise<TurnResult> {
  const reader = response.body!.getReader();
  const decode = turnStreamDecoder();
  let parts: TutorPart[] = [];
  let done: Extract<TurnStreamEvent, { type: "done" }> | null = null;
  const apply = (event: TurnStreamEvent) => {
    if (event.type === "done") done = event;
    else if (event.type === "reset") {
      parts = [];
      onDraft(null);
    } else {
      if (event.parts) parts = event.parts;
      onDraft({ parts, writing: event.writing });
    }
  };
  for (;;) {
    const { value, done: ended } = await reader.read();
    for (const event of decode(value, ended)) apply(event);
    if (ended) break;
  }
  const last = done as Extract<TurnStreamEvent, { type: "done" }> | null;
  return last ? resultOf(last.body, last.status) : { ok: false, failure: failureOf("service") };
}

/**
 * One turn. With `onDraft`, the reply is asked for as a stream and shown as it is written where the
 * connection can; the result is the same either way, and a connection that can't stream simply sends
 * no drafts.
 */
export async function sendTutorTurn(
  request: TurnRequest,
  signal?: AbortSignal,
  onDraft?: (draft: ReplyDraft) => void,
): Promise<TurnResult> {
  try {
    const response = await fetch("/api/tutor", {
      method: "POST",
      headers: { "content-type": "application/json", ...(onDraft ? { accept: TURN_STREAM_TYPE } : {}) },
      body: JSON.stringify({ version: TUTOR_CONTRACT_VERSION, ...request }),
      signal,
    });
    if (onDraft && response.body && (response.headers.get("content-type") ?? "").includes(TURN_STREAM_TYPE))
      return await readTurnStream(response, onDraft);
    const body: unknown = await response.json().catch(() => null);
    return resultOf(body, response.status);
  } catch (error) {
    return { ok: false, failure: failureOf(error instanceof Error && error.name === "AbortError" ? "stopped" : "service") };
  }
}

/** There's no real measure of a reply's progress, so the line approaches its end and never reaches it. */
export const waitProgress = (seconds: number) => 1 - Math.exp(-seconds / 8);

export type TurnStage = "reply" | "check" | "rewrite" | "recheck";

/** What the wait line says, from what the server reports. Nothing here says the reply is ready. */
export function waitLabel(stage: TurnStage | null, seconds: number, writing = false) {
  if (stage === "check") return "Le tuteur vérifie son quiz";
  if (stage === "rewrite") return "Le tuteur réécrit son quiz";
  if (stage === "recheck") return "Le tuteur vérifie son nouveau quiz";
  if (writing) return "Le tuteur écrit sa réponse";
  return seconds < 3 ? "Le tuteur lit votre message" : "Le tuteur rédige sa réponse";
}

/** Null when the server has nothing to say about this turn, which the line can bear. */
export async function fetchTurnStage(turnId: string): Promise<TurnStage | null> {
  try {
    const response = await fetch(`/api/tutor/stage?turnId=${encodeURIComponent(turnId)}`, { cache: "no-store" });
    return response.ok ? (((await response.json()) as { stage?: TurnStage | null }).stage ?? null) : null;
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Stops the turn's job, the same Stop the job list uses. The job may not exist for a moment after the
 * send, so this asks again briefly. Returns whether a job was stopped.
 */
export async function cancelTutorTurn(turnId: string, tries = 4, waitMs = 400) {
  for (let attempt = 0; attempt < tries; attempt++) {
    if (attempt) await sleep(waitMs);
    try {
      const response = await fetch("/api/tutor/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ turnId }),
      });
      if (response.ok && ((await response.json()) as { stopped: number }).stopped > 0) return true;
    } catch {
      // The next try, or the job's own end, settles it.
    }
  }
  return false;
}

export type ConversationSummary = {
  id: string;
  title: string;
  archived: boolean;
  updatedAt: string;
  messageCount: number;
};
export type ConversationDetail = {
  id: string;
  title: string;
  archived: boolean;
  updatedAt: string;
  messages: StoredMessage[];
};

export async function fetchConversations(query = "", archived = false): Promise<ConversationSummary[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (archived) params.set("archived", "1");
  const response = await fetch(`/api/tutor/conversations${params.size ? `?${params}` : ""}`);
  if (!response.ok) throw new Error("history");
  return ((await response.json()) as { conversations: ConversationSummary[] }).conversations;
}

export async function fetchConversation(id: string): Promise<ConversationDetail | null> {
  const response = await fetch(`/api/tutor/conversations/${encodeURIComponent(id)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("conversation");
  return ((await response.json()) as { conversation: ConversationDetail }).conversation;
}

export async function deleteConversation(id: string) {
  const response = await fetch(`/api/tutor/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
  return response.ok || response.status === 404;
}

export async function archiveConversation(id: string, archived: boolean) {
  const response = await fetch(`/api/tutor/conversations/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ archived }),
  });
  return response.ok;
}

export async function renameConversation(id: string, title: string) {
  try {
    const response = await fetch(`/api/tutor/conversations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export type TutorNoteRow = {
  id: string;
  text: string;
  conversationId: string | null;
  conversationTitle: string | null;
  createdAt: string;
};

export async function fetchNotes(): Promise<TutorNoteRow[]> {
  const response = await fetch("/api/tutor/notes");
  if (!response.ok) throw new Error("notes");
  return ((await response.json()) as { notes: TutorNoteRow[] }).notes;
}

export async function deleteNote(id: string) {
  const response = await fetch(`/api/tutor/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
  return response.ok || response.status === 404;
}

export type AttachedItem = { key: string; label: string; detail: string; starter?: TutorStarter };
export type TutorContextInfo = { attached: AttachedItem[]; imagesAccepted: boolean };

export async function fetchTutorContext(provider: string): Promise<TutorContextInfo> {
  const response = await fetch(`/api/tutor/context?provider=${encodeURIComponent(provider)}`);
  if (!response.ok) return { attached: [], imagesAccepted: false };
  return (await response.json()) as TutorContextInfo;
}

const IMPORT_BATCH_CHARS = 1_500_000;

/** Pictures are dropped here: only that there was one is kept, and they would overflow the request. */
export function legacyImportBatches(raw: string): unknown[][] {
  let sessions: unknown;
  try {
    sessions = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(sessions)) return [];
  const batches: unknown[][] = [];
  let batch: unknown[] = [];
  let size = 0;
  for (const session of sessions) {
    const light = JSON.parse(
      JSON.stringify(session, (key, value) => (key === "image" && value ? true : value)),
    ) as unknown;
    const chars = JSON.stringify(light).length;
    if (chars > IMPORT_BATCH_CHARS) continue;
    if (size + chars > IMPORT_BATCH_CHARS && batch.length) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(light);
    size += chars;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

/**
 * Brings the old browser history over, once. The old key is left in the browser, untouched, so a
 * failed or partial import can be tried again and the learner's device is never emptied behind their
 * back. A failure leaves the mark unset, so the next visit tries again, and that changes nothing
 * that is already there.
 */
let importing: Promise<boolean> | null = null;
export function importLegacyHistoryOnce(storage: Pick<Storage, "getItem" | "setItem">) {
  // React runs a page's first effect twice in development; one import is enough.
  importing ??= runLegacyImport(storage).finally(() => {
    importing = null;
  });
  return importing;
}

async function runLegacyImport(storage: Pick<Storage, "getItem" | "setItem">) {
  if (storage.getItem(LEGACY_IMPORTED_KEY)) return false;
  const raw = storage.getItem(LEGACY_HISTORY_KEY);
  if (raw) {
    for (const sessions of legacyImportBatches(raw)) {
      const response = await fetch("/api/tutor/conversations/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessions }),
      });
      if (!response.ok) return false;
    }
  }
  storage.setItem(LEGACY_IMPORTED_KEY, "1");
  return !!raw;
}

export type HistoryGroup = { label: string; rows: ConversationSummary[] };

const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Dates, and nothing guessed from the content: the old groups by subject were often wrong. */
export function groupByDay(rows: readonly ConversationSummary[], now = new Date()): HistoryGroup[] {
  const today = dayStart(now);
  const labels = ["Aujourd’hui", "Hier", "Cette semaine", "Plus ancien"];
  const groups = labels.map((label) => ({ label, rows: [] as ConversationSummary[] }));
  for (const row of rows) {
    const days = Math.round((today - dayStart(new Date(row.updatedAt))) / 86_400_000);
    groups[days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3].rows.push(row);
  }
  return groups.filter((group) => group.rows.length);
}
