// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// No Node imports: db.ts is reachable from client bundles, so this guard must
// stay plain string logic. The runner and bootstrap do the filesystem checks
// (marker file, symlinks, learner-database identity) before any test starts.

/** True for any test process; such processes must never touch learner data. */
type Env = Record<string, string | undefined>;

export function isTestProcess(env: Env = process.env) {
  return !!(
    env.NODE_TEST_CONTEXT ||
    env.FRENCHPREP_TEST_MODE ||
    env.FRENCHPREP_TEST_DATABASE_URL ||
    env.NODE_ENV === "test"
  );
}

function normalized(value: string) {
  return value.replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();
}

/** The isolated database URL, or an error when a test could reach learner data. */
export function isolatedDatabaseUrl(env: Env = process.env) {
  const root = env.FRENCHPREP_TEST_ROOT;
  const url = env.FRENCHPREP_TEST_DATABASE_URL;
  if (!root || !url?.startsWith("file:"))
    throw new Error(
      "Tests require an isolated database. Run npm test or npm run test:e2e.",
    );
  const file = normalized(url.slice(5));
  if (/[?#]/.test(file) || file.split("/").includes(".."))
    throw new Error("Test database must be a plain local file.");
  if (!file.startsWith(normalized(root) + "/"))
    throw new Error("Test database escapes the isolated test directory.");
  return url;
}
