#!/usr/bin/env node
// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Prints the release notes for one version: its CHANGELOG.md section, then how to install and
 * the unsigned-installer note. Used by the release workflow:  node scripts/release-notes.mjs 2.0.10
 */
import fs from "node:fs";

const version = process.argv[2];
if (!version) throw new Error("Give the version, for example 2.0.10");
const changelog = fs.readFileSync("CHANGELOG.md", "utf8").replace(/\r\n/g, "\n");
const start = changelog.search(new RegExp(`^## ${version.replace(/[.+]/g, "\\$&")}\\b`, "m"));
if (start < 0) throw new Error(`CHANGELOG.md has no "## ${version}" section`);
const rest = changelog.slice(start);
const end = rest.slice(3).search(/^## /m);
const section = (end < 0 ? rest : rest.slice(0, end + 3)).split("\n").slice(1).join("\n").trim();

console.log(`${section}

## Install

- **Windows:** download \`FrenchPrep-Setup-${version}.exe\` and run it. Updating: run the new one; your data is kept.
- **Windows, no installer:** \`FrenchPrep-Portable-${version}.zip\`. Unzip anywhere and open \`Start FrenchPrep.cmd\`.
- **Other ways** (one line in PowerShell, winget, macOS and Linux, or asking an AI agent to install it): see [INSTALL.md](https://github.com/urbanvcode/french-prep-backup/blob/main/INSTALL.md).

> **Windows may warn you.** FrenchPrep is free and its installer is not signed with a paid certificate, so Windows may show "Windows protected your PC". Click **More info**, then **Run anyway**. Check your download against \`SHA256SUMS.txt\` below if you like: \`Get-FileHash .\\FrenchPrep-Setup-${version}.exe\`.

FrenchPrep needs your own AI account to create activities (recommended: your ChatGPT account through Codex, on Luna). It provides no accounts or credits.

Free for noncommercial use under the PolyForm Noncommercial License 1.0.0. Voices, models and data made by others keep their own licences: see THIRD-PARTY-NOTICES.md.
`);
