// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "../db";
export const studioReplacementSource = z.object({
  id: z.string().min(1).max(100),
  format: z.enum(["original", "studio"]),
});
export async function finalizeStudioReplacement(
  lessonId: string,
  source?: z.infer<typeof studioReplacementSource>,
) {
  if (!source) return;
  const rootId = "studio:" + lessonId;
  if (source.format === "studio" && source.id === lessonId)
    throw new Error("La nouvelle leçon doit être distincte de la précédente.");
  await db.$transaction(async (tx) => {
    const replacement = await tx.grammarLabLesson.findUnique({
      where: { id: rootId },
    });
    const revision =
      replacement?.activeRevisionId &&
      (await tx.grammarLabRevision.findUnique({
        where: { id: replacement.activeRevisionId },
      }));
    if (!revision || revision.lessonId !== rootId)
      throw new Error(
        "La nouvelle leçon doit être enregistrée avant le remplacement.",
      );
    const metadata = JSON.parse(revision.metadataJson);
    if (
      metadata.review?.approved !== true ||
      metadata.replacementSource?.id !== source.id ||
      metadata.replacementSource?.format !== source.format
    )
      throw new Error("Le remplacement doit correspondre à la leçon validée.");
    if (source.format === "original")
      await tx.grammarLesson.deleteMany({ where: { id: source.id } });
    else {
      if (!source.id.startsWith("g-"))
        throw new Error("Une leçon de référence ne peut pas être remplacée.");
      await tx.grammarLabLesson.deleteMany({
        where: { id: "studio:" + source.id },
      });
    }
  });
}
