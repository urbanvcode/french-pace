import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { isTestProcess, isolatedDatabaseUrl } from "./test-guard";

// Tests fail closed: without a validated isolated database no client is built,
// so a test run can never fall back to the learner's prisma/dev.db.
// Their writes may wait behind another test's slow disk commit: Prisma's default of 5 s then
// fails the query with « Socket timeout » and a worker drops the write (docs/overhaul/PROGRESS.md,
// "Intermittent tests"). A real stall ends in seconds, so waiting is what the test needs.
const testUrl = isTestProcess() ? `${isolatedDatabaseUrl()}?socket_timeout=30` : null;
const globalDb = globalThis as unknown as { prismaV4?: PrismaClient };
export const db =
  globalDb.prismaV4 ??
  new PrismaClient(
    testUrl ? { datasources: { db: { url: testUrl } } } : undefined,
  );
if (process.env.NODE_ENV !== "production") globalDb.prismaV4 = db;
