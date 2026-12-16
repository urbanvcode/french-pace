// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * SQLite allows one writer at a time, so a write can lose its wait for the lock: Prisma then
 * fails it with « Socket timeout » even though nothing is wrong. The writes that matter most
 * (a job's end, a reply already paid for) are worth waiting for. Only for writes that are
 * safe to repeat: each is conditional or merges into what is saved.
 */
const TRANSIENT =
  /Socket timeout|database is locked|database table is locked|Timed out|Transaction API error|Transaction already closed|Unable to start a transaction|P1008|P2024|P2028|P2034/iu;

export function isTransientDbError(error: unknown) {
  const { message, code } = error as { message?: unknown; code?: unknown };
  return TRANSIENT.test(`${typeof code === "string" ? code : ""} ${typeof message === "string" ? message : ""}`);
}

/** About a minute in all. Past that the database is really unavailable, not just busy. */
export const DB_WRITE_WAITS_MS = [200, 500, 1_000, 2_000, 4_000, 8_000, 15_000, 30_000];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function retryDbWrite<T>(write: () => Promise<T>, waitsMs: readonly number[] = DB_WRITE_WAITS_MS): Promise<T> {
  for (const wait of waitsMs) {
    try {
      return await write();
    } catch (error) {
      if (!isTransientDbError(error)) throw error;
      await sleep(wait);
    }
  }
  return write();
}
