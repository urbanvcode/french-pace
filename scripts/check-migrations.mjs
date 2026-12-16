// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Fails when prisma/schema.prisma has changes that no migration in prisma/migrations describes.
// Installed copies upgrade only through migrations, so a schema change without one would never reach them.
//   npm run check:migrations
// To add the missing migration:
//   node node_modules/prisma/build/index.js migrate diff --from-migrations prisma/migrations \
//     --to-schema-datamodel prisma/schema.prisma --shadow-database-url file:<abs>/tmp/shadow.db --script
// and save the output as prisma/migrations/<yyyymmddhhmmss>_<name>/migration.sql.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const shadow = path.join(root, "tmp", `shadow-check-${process.pid}.db`);
fs.mkdirSync(path.dirname(shadow), { recursive: true });
const run = spawnSync(
  process.execPath,
  [
    path.join(root, "node_modules", "prisma", "build", "index.js"),
    "migrate",
    "diff",
    "--from-migrations",
    path.join(root, "prisma", "migrations"),
    "--to-schema-datamodel",
    path.join(root, "prisma", "schema.prisma"),
    "--shadow-database-url",
    `file:${shadow.replaceAll("\\", "/")}`,
    "--script",
    "--exit-code",
  ],
  { cwd: root, encoding: "utf8" },
);
for (const suffix of ["", "-wal", "-shm", "-journal"])
  fs.rmSync(shadow + suffix, { force: true });
if (run.status === 0) {
  console.log("Migrations match the schema.");
} else if (run.status === 2) {
  console.error(
    "prisma/schema.prisma has changes with no migration. Add one with this SQL:\n",
  );
  console.error(run.stdout);
  process.exit(1);
} else {
  console.error(run.stdout + run.stderr);
  process.exit(1);
}
