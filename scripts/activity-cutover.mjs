// Chunk 6.6's checks on a throwaway copy of a database backup. It never opens the app's own database.
//
//   node scripts/activity-cutover.mjs read <label>   how every saved attempt reads, written to <label>.json
//   node scripts/activity-cutover.mjs reopen <label> what a live run saved, used as a learner would
//   FRENCHPREP_LIVE_EVAL=1 node scripts/activity-cutover.mjs live ...   real calls, see the run file
//
// FRENCHPREP_CUTOVER_BASE names the backup (default: fp-work/6.6-db/base.db). Each run works on its
// own copy; the copy stays in fp-work/6.6-db/runs so a report's sets can be read afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const [mode, ...args] = process.argv.slice(2).filter((x) => x !== "--");
const home = process.env.FRENCHPREP_CUTOVER_HOME || "E:/Generation/fp-work/6.6-db";
const base = process.env.FRENCHPREP_CUTOVER_BASE || path.join(home, "base.db");
if (!fs.existsSync(base)) throw new Error(`No backup at ${base}.`);
if (!["read", "reopen", "measure", "live"].includes(mode)) throw new Error("Use read, reopen, measure or live.");
const live = mode === "live" || mode === "measure";
if (live && process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it.");
  process.exit(2);
}
const root = fs.realpathSync(fs.mkdtempSync(path.join(home, "runs", `${mode}-`)));
const learnerDatabases = ["E:/Generation/french-prep/prisma/dev.db", "E:/Generation/french-prep-competences/prisma/dev.db"];
fs.writeFileSync(
  path.join(root, ".frenchprep-test.json"),
  JSON.stringify({ format: "frenchprep-isolated-tests-v1", protectedDatabases: learnerDatabases }),
);
const database = path.join(root, "copy.sqlite");
fs.copyFileSync(base, database);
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
const { FRENCHPREP_BLOCK_AI: _blocked, ...inherited } = process.env;
const env = {
  ...inherited,
  ...codexEnv,
  NODE_ENV: "test",
  FRENCHPREP_TEST_MODE: "1",
  FRENCHPREP_TEST_ROOT: root,
  FRENCHPREP_TEST_DATABASE_URL: `file:${database.replaceAll("\\", "/")}`,
  FRENCHPREP_CUTOVER_HOME: home,
  // Only a live run may reach a provider.
  ...(live ? {} : { FRENCHPREP_BLOCK_AI: "1" }),
};
const child = spawnSync(process.execPath, ["--import", "tsx", "scripts/activity-cutover-run.mts", mode, ...args], { env, stdio: "inherit" });
process.exitCode = child.status ?? 1;
