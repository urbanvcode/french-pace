// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";

const wordQuerySchema = z.object({ wordId: z.string().min(1) });
const listQuerySchema = z.object({ listId: z.string().min(1) });
const dictionaryQuerySchema = z.object({
  listId: z.string().min(1),
  q: z.string().max(100).default(""),
  favorite: z.enum(["", "1", "0"]).default(""),
  level: z.enum(["", "A1", "A2", "B1", "B2", "C1", "C2"]).default(""),
  pos: z.string().max(32).default(""),
  sort: z.enum(["az", "za", "newest", "oldest", "favorites"]).default("az"),
});
const createSchema = z.object({
  name: z.string().trim().min(1).max(40),
  wordId: z.string().min(1).optional(),
});
const renameSchema = z.object({
  listId: z.string().min(1),
  name: z.string().trim().min(1).max(40),
});
const membershipSchema = z
  .object({
    listId: z.string().min(1),
    wordId: z.string().min(1).optional(),
    wordIds: z.array(z.string().min(1)).min(1).max(500).optional(),
    inList: z.boolean(),
  })
  .refine((body) => Boolean(body.wordId || body.wordIds?.length), {
    message: "Sélectionnez au moins un mot.",
  });
const deleteSchema = z.object({ listId: z.string().min(1) });

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const wordId = params.get("wordId");
    const listId = params.get("listId");
    const dictionary = params.get("dictionary") === "1";

    if (dictionary) {
      const query = dictionaryQuerySchema.parse({
        listId: listId || "",
        q: params.get("q") || "",
        favorite: params.get("favorite") || "",
        level: params.get("level") || "",
        pos: params.get("pos") || "",
        sort: params.get("sort") || "az",
      });
      const orderBy =
        query.sort === "favorites"
          ? [{ favorite: "desc" as const }, { french: "asc" as const }]
          : query.sort === "za"
            ? [{ french: "desc" as const }]
            : query.sort === "newest"
              ? [{ createdAt: "desc" as const }, { french: "asc" as const }]
              : query.sort === "oldest"
                ? [{ createdAt: "asc" as const }, { french: "asc" as const }]
                : [{ french: "asc" as const }];
      const words = await db.vocabularyItem.findMany({
        where: {
          saved: true,
          customLists: { none: { listId: query.listId } },
          ...(query.favorite === "1" ? { favorite: true } : {}),
          ...(query.favorite === "0" ? { favorite: false } : {}),
          ...(query.level ? { cefrLevel: query.level } : {}),
          ...(query.pos ? { partOfSpeech: query.pos } : {}),
          ...(query.q
            ? {
                OR: [
                  { french: { contains: query.q } },
                  { english: { contains: query.q } },
                  { definitionFrench: { contains: query.q } },
                ],
              }
            : {}),
        },
        orderBy,
        take: 100,
        select: {
          id: true,
          french: true,
          english: true,
          definitionFrench: true,
          partOfSpeech: true,
          cefrLevel: true,
          favorite: true,
          grammarFrench: true,
          notes: true,
          contextSentence: true,
          status: true,
          difficulty: true,
          repetitions: true,
          learnedAt: true,
          detailsJson: true,
        },
      });
      return Response.json({ words });
    }

    if (listId) {
      const query = listQuerySchema.parse({ listId });
      const list = await db.vocabularyList.findUnique({
        where: { id: query.listId },
        select: {
          id: true,
          name: true,
          createdAt: true,
          words: {
            orderBy: { createdAt: "desc" },
            select: {
              createdAt: true,
              word: {
                select: {
                  id: true,
                  french: true,
                  english: true,
                  definitionFrench: true,
                  partOfSpeech: true,
                  cefrLevel: true,
                  favorite: true,
                  grammarFrench: true,
                  notes: true,
                  contextSentence: true,
                  status: true,
                  difficulty: true,
                  repetitions: true,
                  learnedAt: true,
                  detailsJson: true,
                },
              },
            },
          },
        },
      });
      if (!list)
        return Response.json(
          { error: "Cette liste n’existe plus." },
          { status: 404 },
        );
      return Response.json({
        list: {
          id: list.id,
          name: list.name,
          createdAt: list.createdAt,
          wordCount: list.words.length,
        },
        words: list.words.map((entry) => entry.word),
      });
    }

    if (wordId) {
      wordQuerySchema.parse({ wordId });
      const lists = await db.vocabularyList.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          createdAt: true,
          _count: { select: { words: true } },
          words: { where: { wordId }, select: { wordId: true } },
        },
      });

      return Response.json({
        lists: lists.map((list) => ({
          id: list.id,
          name: list.name,
          createdAt: list.createdAt,
          wordCount: list._count.words,
          containsWord: list.words.length > 0,
        })),
      });
    }

    const lists = await db.vocabularyList.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        createdAt: true,
        _count: { select: { words: true } },
      },
    });
    return Response.json({
      lists: lists.map((list) => ({
        id: list.id,
        name: list.name,
        createdAt: list.createdAt,
        wordCount: list._count.words,
      })),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = createSchema.parse(await jsonBody(request));
    const list = await db.vocabularyList.create({
      data: {
        name: body.name,
        ...(body.wordId ? { words: { create: { wordId: body.wordId } } } : {}),
      },
      select: {
        id: true,
        name: true,
        createdAt: true,
        _count: { select: { words: true } },
      },
    });

    return Response.json(
      {
        list: {
          id: list.id,
          name: list.name,
          createdAt: list.createdAt,
          wordCount: list._count.words,
          ...(body.wordId ? { containsWord: true } : {}),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unique constraint"))
      return Response.json(
        { error: "Une liste porte déjà ce nom." },
        { status: 409 },
      );
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const rawBody = await jsonBody(request);
    if (
      rawBody &&
      typeof rawBody === "object" &&
      Object.prototype.hasOwnProperty.call(rawBody, "name")
    ) {
      const body = renameSchema.parse(rawBody);
      try {
        const list = await db.vocabularyList.update({
          where: { id: body.listId },
          data: { name: body.name },
          select: {
            id: true,
            name: true,
            createdAt: true,
            _count: { select: { words: true } },
          },
        });
        return Response.json({
          success: true,
          list: {
            id: list.id,
            name: list.name,
            createdAt: list.createdAt,
            wordCount: list._count.words,
          },
        });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.includes("Unique constraint")
        )
          return Response.json(
            { error: "Une liste porte déjà ce nom." },
            { status: 409 },
          );
        throw error;
      }
    }

    const body = membershipSchema.parse(rawBody);
    if (body.inList) {
      const wordIds = body.wordIds || [body.wordId!];
      await db.$transaction(
        wordIds.map((wordId) =>
          db.vocabularyListWord.upsert({
            where: {
              listId_wordId: { listId: body.listId, wordId },
            },
            create: { listId: body.listId, wordId },
            update: {},
          }),
        ),
      );
    } else {
      await db.vocabularyListWord.deleteMany({
        where: {
          listId: body.listId,
          wordId: { in: body.wordIds || [body.wordId!] },
        },
      });
    }
    const wordCount = await db.vocabularyListWord.count({
      where: { listId: body.listId },
    });
    return Response.json({
      success: true,
      listId: body.listId,
      wordCount,
      containsWord: body.inList,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const body = deleteSchema.parse(await jsonBody(request));
    await db.vocabularyList.delete({ where: { id: body.listId } });
    return Response.json({ success: true, listId: body.listId });
  } catch (error) {
    return failure(error);
  }
}
