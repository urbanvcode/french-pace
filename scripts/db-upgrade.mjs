// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Brings the learner database up to this version's schema without losing anything.
//   node scripts/db-upgrade.mjs            upgrade (run while FrenchPace is stopped)
//   node scripts/db-upgrade.mjs --check    report what would happen, change nothing
//
// Steps: a consistent snapshot first (SQLite VACUUM INTO), then the migrations in prisma/migrations.
// A database made before migrations existed (by `prisma db push`) is recognised: if it already
// matches the schema it is only marked as up to date; if it is older, `db push` brings it forward
// and refuses any change that would lose data. On any failure the snapshot is put back.
//
// The database is prisma/dev.db, or <FRENCHPREP_DATA_DIR>/frenchprep.db in an installed copy.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const checkOnly = process.argv.includes("--check");
const dataDir = process.env.FRENCHPREP_DATA_DIR?.trim();
const database = dataDir
  ? path.resolve(dataDir, "frenchprep.db")
  : path.join(root, "prisma", "dev.db");
const backupDir = dataDir
  ? path.resolve(dataDir, "backups", "database")
  : path.join(root, "data", "backups", "database");
const migrationsDir = path.join(root, "prisma", "migrations");
const prismaCli = path.join(
  root,
  "node_modules",
  "prisma",
  "build",
  "index.js",
);
const KEEP_BACKUPS = 5;

const say = (line) => console.log(`[database] ${line}`);
const sqlitePath = (p) => p.replaceAll("\\", "/");
const migrations = fs
  .readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

// Prisma reads the database from the schema, so run it on a copy of the schema that names this database.
const work = path.join(root, "tmp", `db-upgrade-${process.pid}`);
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
const schema = path.join(work, "schema.prisma");
fs.writeFileSync(
  schema,
  fs
    .readFileSync(path.join(root, "prisma", "schema.prisma"), "utf8")
    .replace(
      /url\s*=\s*"file:[^"]*"/,
      `url = "file:${sqlitePath(database)}?socket_timeout=15"`,
    ),
);
fs.cpSync(migrationsDir, path.join(work, "migrations"), { recursive: true });

function prisma(args, { allowFail = false, input } = {}) {
  // `migrate diff` names its inputs itself and refuses --schema.
  const withSchema =
    args[0] === "migrate" && args[1] === "diff"
      ? args
      : [...args, "--schema", schema];
  const run = spawnSync(process.execPath, [prismaCli, ...withSchema], {
    cwd: root,
    encoding: "utf8",
    input,
    env: { ...process.env, CI: "1", PRISMA_HIDE_UPDATE_MESSAGE: "1" },
  });
  const output = `${run.stdout || ""}${run.stderr || ""}`;
  if (run.status !== 0 && !allowFail)
    throw new Error(
      `prisma ${args[0]} ${args[1] || ""} failed:\n${output.trim()}`,
    );
  return { status: run.status, output };
}

const execute = (sql) => prisma(["db", "execute", "--stdin"], { input: sql });

function snapshot() {
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(backupDir, `before-upgrade-${stamp}.db`);
  execute(`VACUUM INTO '${sqlitePath(file).replaceAll("'", "''")}';`);
  const old = fs
    .readdirSync(backupDir)
    .filter((f) => f.startsWith("before-upgrade-") && f.endsWith(".db"))
    .sort()
    .slice(0, -KEEP_BACKUPS);
  for (const f of old) fs.rmSync(path.join(backupDir, f), { force: true });
  return file;
}

function restore(file) {
  for (const suffix of ["-wal", "-shm", "-journal"])
    fs.rmSync(database + suffix, { force: true });
  fs.copyFileSync(file, database);
}

function main() {
  if (!fs.existsSync(database)) {
    say(`No database yet at ${database}.`);
    if (checkOnly) return say("Would create it from the migrations.");
    fs.mkdirSync(path.dirname(database), { recursive: true });
    prisma(["migrate", "deploy"]);
    return say("Created a new database.");
  }

  const status = prisma(["migrate", "status"], { allowFail: true }).output;
  if (/Database schema is up to date/i.test(status))
    return say("Already up to date.");
  const pending = migrations.filter((m) => status.includes(m));
  // Not recorded as applied, though the tables exist: a database made by `db push`.
  const legacy = pending.includes(migrations[0]);
  if (checkOnly) {
    if (legacy)
      return say(
        "Made before migrations: would check it against the schema, then mark it up to date.",
      );
    return say(
      `Would apply: ${pending.join(", ") || "(see prisma migrate status)"}`,
    );
  }

  const backup = snapshot();
  say(`Saved a copy first: ${backup}`);
  try {
    if (legacy) {
      const diff = prisma(
        [
          "migrate",
          "diff",
          "--from-url",
          `file:${sqlitePath(database)}`,
          "--to-schema-datamodel",
          schema,
          "--exit-code",
        ],
        { allowFail: true },
      );
      if (diff.status === 2) {
        say(
          "The database is older than this version: bringing it forward, refusing any loss of data.",
        );
        prisma(["db", "push", "--skip-generate"]);
      } else if (diff.status !== 0) throw new Error(diff.output.trim());
      for (const m of migrations)
        prisma(["migrate", "resolve", "--applied", m], { allowFail: true });
      const keep = migrations.map((m) => `'${m}'`).join(", ");
      execute(
        `DELETE FROM "_prisma_migrations" WHERE "migration_name" NOT IN (${keep});`,
      );
      say(
        "Recognised a database made before migrations; it is now marked up to date.",
      );
    } else {
      prisma(["migrate", "deploy"]);
      say(`Applied ${pending.length || "the pending"} migration(s).`);
    }
    const after = prisma(["migrate", "status"], { allowFail: true }).output;
    if (!/Database schema is up to date/i.test(after))
      throw new Error(`Still not up to date:\n${after.trim()}`);
    say("Up to date.");
  } catch (error) {
    restore(backup);
    say("The upgrade failed, so your database was put back exactly as it was.");
    throw error;
  }
}

try {
  main();
} catch (error) {
  console.error(String(error?.message || error));
  process.exitCode = 1;
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
