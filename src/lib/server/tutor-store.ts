// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { DEFAULT_PROFILE_ID } from "@/lib/ai/features";
import type { TutorAttachment } from "@/lib/tutor/context";
import { readLegacyHistory } from "@/lib/tutor/legacy-history";
import { replyToText, tutorPartSchema, type TutorPart } from "@/lib/tutor/parts";
import { conversationTitle, type StoredMessage } from "@/lib/tutor/request";
import { nextPartSchema, type NextPart } from "@/lib/tutor/suggestions";

/** Conversations and notes on the server. Every read and write is by the one default profile for now. */
const owner = DEFAULT_PROFILE_ID;

type MessageRow = {
  id: string;
  role: string;
  text: string;
  partsJson: string;
  contextJson: string;
  hadImage: boolean;
  createdAt: Date;
};

function parsedArray(json: string): unknown[] {
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function storedMessage(row: MessageRow): StoredMessage {
  const saved = parsedArray(row.partsJson);
  const next = saved.map((part) => nextPartSchema.safeParse(part)).find((read) => read.success)?.data ?? null;
  return {
    id: row.id,
    role: row.role === "tutor" ? "tutor" : "learner",
    text: row.text,
    // A saved part that no longer fits the schema is left out rather than breaking the conversation.
    parts: saved.filter((part): part is TutorPart => tutorPartSchema.safeParse(part).success),
    // Saved after the parts in the same column; older replies have none.
    next: next as NextPart | null,
    attached: parsedArray(row.contextJson) as TutorAttachment[],
    hadImage: row.hadImage,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listConversations({
  query = "",
  archived = false,
  take = 50,
}: { query?: string; archived?: boolean; take?: number } = {}) {
  const wanted = query.trim();
  const rows = await db.tutorConversation.findMany({
    where: {
      profileId: owner,
      archived,
      ...(wanted
        ? {
            OR: [
              { title: { contains: wanted } },
              { messages: { some: { text: { contains: wanted } } } },
            ],
          }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: Math.min(Math.max(take, 1), 200),
    include: { _count: { select: { messages: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    archived: row.archived,
    updatedAt: row.updatedAt.toISOString(),
    messageCount: row._count.messages,
  }));
}

export async function readConversation(id: string) {
  const row = await db.tutorConversation.findFirst({
    where: { id, profileId: owner },
    include: { messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    archived: row.archived,
    updatedAt: row.updatedAt.toISOString(),
    messages: row.messages.map(storedMessage),
  };
}

export async function conversationExists(id: string) {
  return !!(await db.tutorConversation.findFirst({ where: { id, profileId: owner }, select: { id: true } }));
}

/** The newest turns, oldest first, as the prompt wants them. */
export async function recentTurns(conversationId: string, take: number) {
  const rows = await db.tutorMessage.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: { role: true, text: true },
  });
  return rows
    .reverse()
    .map((row) => ({ role: row.role === "tutor" ? ("tutor" as const) : ("learner" as const), text: row.text }));
}

/** A turn already saved under this id, so a replayed request spends no second call. */
export async function findSavedTurn(conversationId: string | undefined, turnId: string) {
  if (!conversationId) {
    const learner = await db.tutorMessage.findFirst({
      where: { turnId, role: "learner", conversation: { profileId: owner } },
      select: { conversationId: true },
    });
    if (!learner) return null;
    conversationId = learner.conversationId;
  }
  const rows = await db.tutorMessage.findMany({
    where: { conversationId, turnId, conversation: { profileId: owner } },
    include: { conversation: { select: { title: true } } },
  });
  const learner = rows.find((row) => row.role === "learner");
  const tutor = rows.find((row) => row.role === "tutor");
  if (!learner || !tutor) return null;
  return {
    conversationId,
    title: learner.conversation.title,
    learner: storedMessage(learner),
    tutor: storedMessage(tutor),
  };
}

/** The whole turn or nothing, and only once it succeeded. */
export async function saveTurn(input: {
  conversationId?: string;
  turnId: string;
  text: string;
  parts: TutorPart[];
  next?: NextPart | null;
  /** For a new conversation: the tutor's title, else the first message is used. */
  title?: string | null;
  attached: TutorAttachment[];
  hadImage: boolean;
}) {
  const replyText = replyToText(input.parts);
  return db.$transaction(async (tx) => {
    const conversation = input.conversationId
      ? await tx.tutorConversation.update({
          where: { id: input.conversationId },
          data: { updatedAt: new Date() },
        })
      : await tx.tutorConversation.create({
          data: { profileId: owner, title: input.title || conversationTitle(input.text) },
        });
    const learner = await tx.tutorMessage.create({
      data: {
        conversationId: conversation.id,
        role: "learner",
        text: input.text,
        contextJson: JSON.stringify(input.attached),
        hadImage: input.hadImage,
        turnId: input.turnId,
      },
    });
    const tutor = await tx.tutorMessage.create({
      data: {
        conversationId: conversation.id,
        role: "tutor",
        text: replyText,
        partsJson: JSON.stringify(input.next ? [...input.parts, input.next] : input.parts),
        turnId: input.turnId,
        // Saved in order even within one clock tick.
        createdAt: new Date(learner.createdAt.getTime() + 1),
      },
    });
    return {
      conversationId: conversation.id,
      title: conversation.title,
      learner: storedMessage(learner),
      tutor: storedMessage(tutor),
    };
  });
}

export async function updateConversation(id: string, data: { title?: string; archived?: boolean }) {
  const found = await db.tutorConversation.updateMany({ where: { id, profileId: owner }, data });
  return found.count > 0;
}

export async function deleteConversation(id: string) {
  const found = await db.tutorConversation.deleteMany({ where: { id, profileId: owner } });
  return found.count > 0;
}

/** Sessions already imported are left alone, so sending the history twice changes nothing. */
export async function importLegacyHistory(value: unknown) {
  const { conversations, skipped } = readLegacyHistory(value);
  let imported = 0;
  let alreadyThere = 0;
  for (const conversation of conversations) {
    const existing = await db.tutorConversation.findUnique({
      where: { profileId_legacyId: { profileId: owner, legacyId: conversation.legacyId } },
      select: { id: true },
    });
    if (existing) {
      alreadyThere++;
      continue;
    }
    const start = conversation.updatedAt.getTime() - conversation.messages.length;
    await db.tutorConversation.create({
      data: {
        profileId: owner,
        legacyId: conversation.legacyId,
        title: conversation.title,
        archived: conversation.archived,
        updatedAt: conversation.updatedAt,
        createdAt: new Date(start),
        messages: {
          create: conversation.messages.map((message, index) => ({
            role: message.role,
            text: message.text,
            // The old text stays as it was written; it has no parts to find.
            partsJson: message.role === "tutor" ? JSON.stringify([{ kind: "text", text: message.text }]) : "[]",
            hadImage: message.hadImage,
            createdAt: new Date(start + index),
          })),
        },
      },
    });
    imported++;
  }
  return { imported, alreadyThere, skipped };
}

export async function listNotes(take = 200) {
  const rows = await db.tutorNote.findMany({
    where: { profileId: owner },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(take, 1), 500),
    include: { conversation: { select: { title: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    text: row.text,
    conversationId: row.conversationId,
    conversationTitle: row.conversation?.title ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function createNote(text: string, conversationId?: string) {
  const linked = conversationId && (await conversationExists(conversationId)) ? conversationId : null;
  const row = await db.tutorNote.create({ data: { profileId: owner, text, conversationId: linked } });
  return { id: row.id, text: row.text, conversationId: row.conversationId, createdAt: row.createdAt.toISOString() };
}

export async function updateNote(id: string, text: string) {
  const found = await db.tutorNote.updateMany({ where: { id, profileId: owner }, data: { text } });
  return found.count > 0;
}

export async function deleteNote(id: string) {
  const found = await db.tutorNote.deleteMany({ where: { id, profileId: owner } });
  return found.count > 0;
}
