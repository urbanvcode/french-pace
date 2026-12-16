// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const labBackupTables = [
  "grammarLabLesson",
  "grammarLabRevision",
  "grammarLabSession",
] as const;
/** Old complete backups predate the experiment; importing them starts with an empty lab. */
export function upgradeLabBackup(
  version: number,
  database: Record<string, unknown[]>,
) {
  if (version < 5) for (const name of labBackupTables) database[name] = [];
  return database;
}
