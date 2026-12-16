// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Rewrites the package list in THIRD-PARTY-NOTICES.md from package-lock.json.
//   node scripts/generate-third-party-notices.mjs          write the list
//   node scripts/generate-third-party-notices.mjs --check  fail if the list is stale or a licence is not allowed
// Only packages that ship with the app are listed (dev-only tools are left out).
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const file = path.join(root, "THIRD-PARTY-NOTICES.md");
const lock = JSON.parse(
  fs.readFileSync(path.join(root, "package-lock.json"), "utf8"),
);
const START = "<!-- packages:start -->";
const END = "<!-- packages:end -->";

// Licences that may ship inside a noncommercial app. Anything else needs a person to look at it.
const allowed = new Set([
  "MIT",
  "ISC",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "0BSD",
  "Unlicense",
  "CC0-1.0",
  "BlueOak-1.0.0",
  "Python-2.0",
  "MPL-2.0",
  "OFL-1.1",
  "CC-BY-4.0",
  "LGPL-3.0-or-later",
  "Apache-2.0 AND LGPL-3.0-or-later",
  "Apache-2.0 AND LGPL-3.0-or-later AND MIT",
  "(MIT OR CC0-1.0)",
  "(MIT OR Apache-2.0)",
  "(BSD-2-Clause OR MIT OR Apache-2.0)",
]);

const rows = [];
const problems = [];
for (const [where, info] of Object.entries(lock.packages)) {
  if (!where || info.dev || info.link) continue;
  const name = where.slice(
    where.lastIndexOf("node_modules/") + "node_modules/".length,
  );
  let licence = info.license;
  if (!licence) {
    const local = path.join(root, where, "package.json");
    if (fs.existsSync(local))
      licence = JSON.parse(fs.readFileSync(local, "utf8")).license;
  }
  licence = typeof licence === "string" ? licence : licence?.type || "UNKNOWN";
  if (!allowed.has(licence))
    problems.push(`${name}@${info.version}: ${licence}`);
  rows.push({ name, version: info.version, licence });
}
rows.sort(
  (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
);
const unique = rows.filter(
  (r, i) =>
    i === 0 || r.name !== rows[i - 1].name || r.version !== rows[i - 1].version,
);

const counts = {};
for (const r of unique) counts[r.licence] = (counts[r.licence] || 0) + 1;
const summary = Object.entries(counts)
  .sort((a, b) => b[1] - a[1])
  .map(([l, n]) => `${l} (${n})`)
  .join(", ");

const body = [
  START,
  "",
  `${unique.length} packages ship with the app. Licences: ${summary}.`,
  "",
  "| Package | Version | Licence |",
  "| :--- | :--- | :--- |",
  ...unique.map((r) => `| \`${r.name}\` | ${r.version} | ${r.licence} |`),
  "",
  END,
].join("\n");

const current = fs.readFileSync(file, "utf8");
const a = current.indexOf(START);
const b = current.indexOf(END);
if (a < 0 || b < 0)
  throw new Error(`${file} needs the ${START} and ${END} markers.`);
const next = current.slice(0, a) + body + current.slice(b + END.length);

if (process.argv.includes("--check")) {
  let failed = false;
  if (next.replace(/\r\n/g, "\n") !== current.replace(/\r\n/g, "\n")) {
    console.error(
      "THIRD-PARTY-NOTICES.md is stale: run node scripts/generate-third-party-notices.mjs",
    );
    failed = true;
  }
  if (problems.length) {
    console.error(
      "Licences that need review before release:\n  " + problems.join("\n  "),
    );
    failed = true;
  }
  if (failed) process.exit(1);
  console.log(
    `Third-party notices are current: ${unique.length} packages, all licences allowed.`,
  );
} else {
  fs.writeFileSync(file, next);
  console.log(`Wrote ${unique.length} packages to THIRD-PARTY-NOTICES.md.`);
  if (problems.length)
    console.warn(
      "Licences that need review before release:\n  " + problems.join("\n  "),
    );
}
