// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { isTestProcess, isolatedDatabaseUrl } from "./test-guard";

// Tests fail closed: without a validated isolated database no client is built,
// so a test run can never fall back to the learner's prisma/dev.db.
// Their writes may wait behind another test's slow disk commit: Prisma's default of 5 s then
// fails the query with « Socket timeout » and a worker drops the write (private/docs/overhaul/PROGRESS.md,
// "Intermittent tests"). A real stall ends in seconds, so waiting is what the test needs.
const testUrl = isTestProcess()
  ? `${isolatedDatabaseUrl()}?socket_timeout=30`
  : null;
// An installed copy keeps its database in the data folder (see installedDataDir in runtime-paths.ts).
// Read here without importing node:path, because this file also reaches client bundles.
const installedDir =
  typeof window === "undefined" && !testUrl
    ? process.env.FRENCHPREP_DATA_DIR?.trim()
    : undefined;
const installedUrl = installedDir
  ? `file:${installedDir.replaceAll("\\", "/").replace(/\/$/, "")}/frenchprep.db?socket_timeout=15`
  : null;
const globalDb = globalThis as unknown as { prismaV4?: PrismaClient };
export const db =
  globalDb.prismaV4 ??
  new PrismaClient(
    testUrl || installedUrl
      ? { datasources: { db: { url: (testUrl || installedUrl)! } } }
      : undefined,
  );
// The learner database runs in WAL mode, so reading (a word's hover) never waits behind a save
// (a word card starting or finishing locked it for 7 to 9 s, 1 Dec). The mode is kept in the file;
// this sets it again if a restored copy comes back without it. Test databases are left as they are:
// their runner copies database files, which WAL would split in two. Server only: this file also
// reaches client bundles, where any query throws and breaks the page.
if (typeof window === "undefined" && !testUrl && !globalDb.prismaV4)
  void db.$queryRawUnsafe("PRAGMA journal_mode = WAL").catch(() => {});
if (process.env.NODE_ENV !== "production") globalDb.prismaV4 = db;
