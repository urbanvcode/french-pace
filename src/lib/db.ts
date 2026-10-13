import { PrismaClient } from "@prisma/client-frenchprep-v4";
const globalDb = globalThis as unknown as { prismaV4?: PrismaClient };
export const db =
  globalDb.prismaV4 ??
  new PrismaClient(
    process.env.FRENCHPREP_TEST_DATABASE_URL
      ? {
          datasources: {
            db: { url: process.env.FRENCHPREP_TEST_DATABASE_URL },
          },
        }
      : undefined,
  );
if (process.env.NODE_ENV !== "production") globalDb.prismaV4 = db;
