// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Measures how often the listening quality check rejects, on the real planning and generation
// code (private/docs/overhaul/MISSIONFIT-MEASURE.md). All data goes to a throwaway copy of this folder's
// own prisma/dev.db; reports go to data/eval-reports.
//
//   node scripts/missionfit-measure.mjs --dry                              no AI at all
//   FRENCHPREP_LIVE_EVAL=1 node scripts/missionfit-measure.mjs             real calls (Luna on Codex)
//
// Other arguments go to scripts/missionfit-measure-run.mts (see its header).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2).filter((x) => x !== "--");
const dry = args.includes("--dry");
// --probe: a small diagnostic run (scripts/missionfit-probe-run.mts) that keeps reply text in a temp folder.
const probe = args.includes("--probe");
if (!dry && process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error(
    "This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it, or pass --dry (no AI).",
  );
  process.exit(2);
}
const source = path.resolve("prisma/dev.db");
if (!fs.existsSync(source))
  throw new Error("This folder has no prisma/dev.db to copy.");
const root = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "frenchprep-missionfit-")),
);
// Only this folder's own database is protected here; no other folder is looked at.
fs.writeFileSync(
  path.join(root, ".frenchprep-test.json"),
  JSON.stringify({
    format: "frenchprep-isolated-tests-v1",
    protectedDatabases: [source],
  }),
);
const database = path.join(root, "measure.sqlite");
fs.copyFileSync(source, database);
// The Codex model settings only (never keys) from this folder's .env.local.
const codexEnv = {};
try {
  for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^(FRENCHPREP_CODEX_(?:MODEL|REASONING))=(.*)$/.exec(line.trim());
    if (m) codexEnv[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, "");
  }
} catch {
  /* no .env.local: the defaults decide, and the run refuses anything but Luna */
}
const { FRENCHPREP_BLOCK_AI: _blocked, ...base } = process.env;
const env = {
  ...base,
  ...codexEnv,
  NODE_ENV: "test",
  FRENCHPREP_TEST_MODE: "1",
  FRENCHPREP_TEST_ROOT: root,
  FRENCHPREP_TEST_DATABASE_URL: `file:${database.replaceAll("\\", "/")}`,
  FRENCHPREP_EVAL_REPORT_DIR: path.resolve("data/eval-reports"),
  // The probe keeps reply text here, outside the checkout and outside git; read it, then delete it.
  ...(probe ? { FRENCHPREP_PROBE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "frenchprep-probe-")) } : {}),
  // Dry runs can never reach a provider; live runs lift this in the child only.
  ...(dry ? { FRENCHPREP_BLOCK_AI: "1" } : {}),
};
const child = spawnSync(
  process.execPath,
  ["--import", "tsx", probe ? "scripts/missionfit-probe-run.mts" : "scripts/missionfit-measure-run.mts", ...args],
  { env, stdio: "inherit" },
);
// Clean up the throwaway copy (folder-cleanup rule); the report stays in data/eval-reports.
try {
  fs.rmSync(root, { recursive: true, force: true });
} catch {
  /* left in the temp folder */
}
process.exitCode = child.status ?? 1;
