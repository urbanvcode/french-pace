// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import {
  quarantineSpeakingFixtures,
  rollbackSpeakingFixtureQuarantine,
} from "../src/lib/server/evidence-repair";

// Usage: tsx scripts/repair-learning-evidence.ts --database <absolute path> [--apply | --rollback <ledgerId>]
// Preview is the default. Always take a fresh backup before --apply on learner data.
async function main() {
  const args = process.argv.slice(2);
  const database = args[args.indexOf("--database") + 1];
  if (!args.includes("--database") || !path.isAbsolute(database) || !fs.existsSync(database))
    throw new Error("Supply an existing absolute --database path.");
  const db = new PrismaClient({
    datasources: { db: { url: `file:${database.replaceAll("\\", "/")}` } },
  });
  try {
    const result = args.includes("--rollback")
      ? await rollbackSpeakingFixtureQuarantine(db, args[args.indexOf("--rollback") + 1])
      : await quarantineSpeakingFixtures(db, args.includes("--apply"));
    console.log(JSON.stringify("ids" in result ? { ...result, count: result.ids.length } : result, null, 2));
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
