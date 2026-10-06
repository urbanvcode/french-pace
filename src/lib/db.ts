import { PrismaClient } from "@prisma/client-frenchprep-v3";
const globalDb = globalThis as unknown as { prismaV2?: PrismaClient };
export const db = globalDb.prismaV2 ?? new PrismaClient(process.env.NODE_ENV === "test" && process.env.FRENCHPREP_TEST_DATABASE_URL ? { datasources: { db: { url: process.env.FRENCHPREP_TEST_DATABASE_URL } } } : undefined);
if (process.env.NODE_ENV !== "production") globalDb.prismaV2 = db;
