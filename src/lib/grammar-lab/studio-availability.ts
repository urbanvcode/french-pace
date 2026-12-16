// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { GRAMMAR_TOPICS, normalizeTopicText } from "../grammar-topics";
import { db } from "../db";
import { Prisma } from "@prisma/client-frenchprep-v4";
export async function studioAvailability() {
  const rows = await db.$queryRaw<
    {
      id: string;
      title: string;
      level: string;
      format: "original" | "studio";
      topic: string | null;
      topicId: string | null;
    }[]
  >(Prisma.sql`
    SELECT substr(l.id,8) AS id,l.title,l.level,'studio' AS format,
      CASE WHEN json_valid(r.metadataJson) THEN json_extract(r.metadataJson,'$.request.topic') ELSE NULL END AS topic,
      CASE WHEN json_valid(r.metadataJson) THEN json_extract(r.metadataJson,'$.catalogueTopicId') ELSE NULL END AS topicId
    FROM GrammarLabLesson l LEFT JOIN GrammarLabRevision r ON r.id=l.activeRevisionId WHERE l.id LIKE 'studio:g-%'
    UNION ALL SELECT id,titleFrench AS title,level,'original' AS format,concept AS topic,NULL AS topicId FROM GrammarLesson
  `);
  return rows
    .map((row) => ({
      id: row.id,
      title: row.title,
      level: row.level,
      format: row.format,
      topic: row.topic || row.title,
      topicIds: GRAMMAR_TOPICS.filter(
        (topic) =>
          row.topicId === topic.id ||
          [topic.title, topic.concept].some((label) =>
            [row.title, row.topic || ""].some(
              (value) =>
                normalizeTopicText(label) === normalizeTopicText(value),
            ),
          ),
      ).map((topic) => topic.id),
    }))
    .sort((a, b) =>
      a.format === b.format ? 0 : a.format === "studio" ? -1 : 1,
    );
}
