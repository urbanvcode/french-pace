import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { isTestProcess, isolatedDatabaseUrl } from "./test-guard";

// Tests fail closed: without a validated isolated database no client is built,
// so a test run can never fall back to the learner's prisma/dev.db.
const testUrl = isTestProcess() ? isolatedDatabaseUrl() : null;
const globalDb = globalThis as unknown as { prismaV4?: PrismaClient };
export const db =
  globalDb.prismaV4 ??
  new PrismaClient(
    testUrl ? { datasources: { db: { url: testUrl } } } : undefined,
  );
if (process.env.NODE_ENV !== "production") globalDb.prismaV4 = db;
