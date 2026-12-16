// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Updates a FrenchPace installed from source (git), keeping all your data.
//   npm run update             the latest release
//   npm run update -- --main   the newest code on main, for testers
//   npm run update -- --check  only say whether an update is available
//
// Steps: stop if FrenchPace is running or files were changed by hand, fetch, move to the new
// version, install packages, then upgrade the database (a copy is saved first, and put back
// if anything fails). Installed copies (Setup.exe, zip, winget) update through their own updater.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const main = args.includes("--main");
const checkOnly = args.includes("--check");
const say = (line) => console.log(`[update] ${line}`);
const stop = (line) => {
  console.error(`[update] ${line}`);
  process.exit(1);
};

function run(command, commandArgs, { capture = false } = {}) {
  const result = spawnSync(command, commandArgs, {
    cwd: root,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
    shell: process.platform === "win32" && command === "npm",
  });
  if (result.status !== 0) {
    if (capture) process.stderr.write(result.stderr || "");
    stop(
      `« ${command} ${commandArgs.join(" ")} » failed. Nothing else was changed.`,
    );
  }
  return (result.stdout || "").trim();
}
const git = (...a) => run("git", a, { capture: true });
const version = () =>
  JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;

const portInUse = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

if (!fs.existsSync(path.join(root, ".git")))
  stop(
    "This copy was not installed with git. Use the updater of your installer instead.",
  );
if (git("status", "--porcelain", "--untracked-files=no"))
  stop(
    "Some FrenchPace files were changed here. Save or undo those changes first (git status shows them).",
  );

const before = version();
say(`You have ${before.replace("+", ".")}. Looking for updates…`);
git("fetch", "--tags", "--prune", "origin");

let target;
if (main) {
  target = "origin/main";
} else {
  const tags = git("tag", "--list", "v*", "--sort=-v:refname")
    .split("\n")
    .filter(Boolean);
  if (!tags.length)
    stop(
      "No release found yet. Use « npm run update -- --main » for the newest code.",
    );
  target = tags[0];
}
const next = git("rev-parse", `${target}^{commit}`);
// Up to date when the target is this commit or already part of it.
if (
  spawnSync("git", ["merge-base", "--is-ancestor", next, "HEAD"], { cwd: root })
    .status === 0
) {
  say("You already have the latest version.");
  process.exit(0);
}
say(`Update available: ${target}.`);
if (checkOnly) process.exit(0);

if (await portInUse(3000))
  stop(
    "FrenchPace is running. Close it first (Stop FrenchPace.cmd), then run the update again.",
  );

if (main) {
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  if (branch !== "main")
    stop(
      `You are on « ${branch} ». Switch to main first, or update to the latest release without --main.`,
    );
  run("git", ["merge", "--ff-only", "origin/main"]);
} else {
  // A local branch for the release, so the copy is never left on a detached commit.
  run("git", ["checkout", "-B", "frenchprep-release", target]);
}

say("Installing packages…");
run("npm", ["ci", "--no-audit", "--no-fund"]);
run("npx", ["prisma", "generate"]);
say("Upgrading your database (a copy is saved first)…");
run(process.execPath, [path.join("scripts", "db-upgrade.mjs")]);

say(
  `Done: ${before.replace("+", ".")} → ${version().replace("+", ".")}. Start FrenchPace as usual; your data is kept.`,
);
