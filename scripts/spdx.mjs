// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Puts the licence line at the top of every FrenchPrep source file.
 *
 *   node scripts/spdx.mjs          add the line where it is missing
 *   node scripts/spdx.mjs --check  list files without it and fail (npm run check:spdx)
 *
 * The line goes after a shebang, an XML/charset header or a Python coding line, never before them,
 * and keeps each file's own line endings.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";

export const SPDX = "SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0";

/** Where our own source lives; generated, vendored and private folders stay out. */
const ROOTS = /^(src|scripts|tests|prisma|packaging)\/|^(install\.(ps1|sh)|next\.config\.ts|playwright[^/]*\.config\.ts|postcss\.config\.mjs|eslint\.config\.mjs)$/;
const SKIP = /(^|\/)(node_modules|generated)\/|\.d\.ts$/;

const COMMENT = {
  ts: (l) => `// ${l}`,
  tsx: (l) => `// ${l}`,
  js: (l) => `// ${l}`,
  mjs: (l) => `// ${l}`,
  cjs: (l) => `// ${l}`,
  prisma: (l) => `// ${l}`,
  css: (l) => `/* ${l} */`,
  py: (l) => `# ${l}`,
  ps1: (l) => `# ${l}`,
  sh: (l) => `# ${l}`,
  vbs: (l) => `' ${l}`,
  iss: (l) => `; ${l}`,
};

function files() {
  const listed = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" });
  return listed
    .split("\n")
    .map((f) => f.trim())
    .filter((f) => f && ROOTS.test(f) && !SKIP.test(f) && COMMENT[f.split(".").pop()] && fs.existsSync(f));
}

/** Lines that must stay first: a shebang, a CSS @charset, a Python coding cookie. */
function keepFirst(lines, ext) {
  let at = 0;
  if (lines[0]?.startsWith("#!")) at = 1;
  if (ext === "css" && lines[at]?.startsWith("@charset")) at += 1;
  if (ext === "py" && /coding[:=]/.test(lines[at] ?? "")) at += 1;
  return at;
}

const check = process.argv.includes("--check");
const missing = [];
for (const file of files()) {
  const text = fs.readFileSync(file, "utf8");
  if (text.slice(0, 600).includes(SPDX)) continue;
  missing.push(file);
  if (check) continue;
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const bom = text.startsWith("﻿") ? "﻿" : "";
  const lines = text.slice(bom.length).split(/\r?\n/);
  const ext = file.split(".").pop();
  lines.splice(keepFirst(lines, ext), 0, COMMENT[ext](SPDX));
  fs.writeFileSync(file, bom + lines.join(nl));
}

if (check) {
  if (missing.length) {
    console.error(`${missing.length} source file(s) without the licence line:\n  ${missing.slice(0, 40).join("\n  ")}`);
    console.error("Run: node scripts/spdx.mjs");
    process.exit(1);
  }
  console.log("Licence line: every source file has it.");
} else {
  console.log(`Licence line added to ${missing.length} file(s).`);
}
