// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { PrismaClient } from "@prisma/client-frenchprep-v4";
import { isPronunciationFixture } from "../learning-evidence";

const LEDGER_KIND = "learning_evidence_repair";
const VERSION = "speaking-fixture-quarantine-v1";
type Change = { id: string; before: { kind: string }; after: { kind: string } };

/**
 * Reversibly reclassify speaking rows that exactly match the old test fixture.
 * Only `kind` changes; transcripts, scores and dates are untouched. Preview by default.
 */
export async function quarantineSpeakingFixtures(db: PrismaClient, apply = false) {
  const rows = await db.speakingSubmission.findMany({
    where: { kind: "pronunciation_test" },
  });
  const changes: Change[] = rows
    .filter(isPronunciationFixture)
    .map((row) => ({
      id: row.id,
      before: { kind: row.kind },
      after: { kind: "test_fixture" },
    }));
  if (!apply || !changes.length)
    return { applied: false, ids: changes.map((c) => c.id), ledgerId: null };
  const ledger = await db.$transaction(
    async (tx) => {
      for (const change of changes) {
        // The where clause re-checks the preview so concurrent edits abort the whole repair.
        const result = await tx.speakingSubmission.updateMany({
          where: { id: change.id, ...change.before },
          data: change.after,
        });
        if (result.count !== 1)
          throw new Error(`Row changed during repair: ${change.id}. Nothing applied.`);
      }
      return tx.practiceSession.create({
        data: {
          kind: LEDGER_KIND,
          reference: VERSION,
          questionsJson: "[]",
          metaJson: JSON.stringify({
            version: VERSION,
            createdAt: new Date().toISOString(),
            changes,
          }),
          status: "completed",
          completedAt: new Date(),
        },
      });
    },
    { timeout: 30000 },
  );
  return { applied: true, ids: changes.map((c) => c.id), ledgerId: ledger.id };
}

export async function rollbackSpeakingFixtureQuarantine(
  db: PrismaClient,
  ledgerId: string,
) {
  return db.$transaction(
    async (tx) => {
      const ledger = await tx.practiceSession.findUniqueOrThrow({
        where: { id: ledgerId },
      });
      const record = JSON.parse(ledger.metaJson || "{}");
      if (ledger.kind !== LEDGER_KIND || record.version !== VERSION)
        throw new Error("Unknown repair ledger.");
      if (record.rolledBackAt) throw new Error("Repair already rolled back.");
      for (const change of [...(record.changes as Change[])].reverse()) {
        const result = await tx.speakingSubmission.updateMany({
          where: { id: change.id, ...change.after },
          data: change.before,
        });
        if (result.count !== 1)
          throw new Error("A repaired row has since changed. Rollback cancelled.");
      }
      await tx.practiceSession.update({
        where: { id: ledgerId },
        data: {
          metaJson: JSON.stringify({
            ...record,
            rolledBackAt: new Date().toISOString(),
          }),
        },
      });
      return { rolledBack: true };
    },
    { timeout: 30000 },
  );
}
