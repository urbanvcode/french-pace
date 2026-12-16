// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { replaceFile, writeFileAtomic } from "../src/lib/server/atomic-file";

const busy = () => Object.assign(new Error("busy"), { code: "EPERM" });
const noPause = async () => {};

test("a save waits for a short read instead of failing", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "atomic-file-"));
  try {
    const target = path.join(dir, "a.json");
    let calls = 0;
    const { rename } = await import("node:fs/promises");
    await writeFileAtomic(target, "new", {
      pause: noPause,
      renameFile: async (from, to) => {
        if (++calls <= 5) throw busy();
        await rename(from, to);
      },
    });
    assert.equal(calls, 6);
    assert.equal(readFileSync(target, "utf8"), "new");
    assert.deepEqual(readdirSync(dir), ["a.json"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a save gives up after 20 tries and leaves no temporary file", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "atomic-file-"));
  try {
    const target = path.join(dir, "a.json");
    writeFileSync(target, "old");
    let calls = 0;
    await assert.rejects(
      writeFileAtomic(target, "new", {
        pause: noPause,
        renameFile: async () => {
          calls++;
          throw busy();
        },
      }),
      { code: "EPERM" },
    );
    assert.equal(calls, 20);
    assert.equal(readFileSync(target, "utf8"), "old");
    assert.deepEqual(readdirSync(dir), ["a.json"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("other errors are not retried", async () => {
  let calls = 0;
  await assert.rejects(
    replaceFile("a", "b", {
      pause: noPause,
      renameFile: async () => {
        calls++;
        throw Object.assign(new Error("gone"), { code: "ENOENT" });
      },
    }),
    { code: "ENOENT" },
  );
  assert.equal(calls, 1);
});

test("every temporary-file save in the app uses the shared helper", () => {
  for (const name of [
    "activity-audio-versions",
    "audio-lab",
    "audio-lab-anchors",
    "listening-audio",
    "listening-session-audio",
    "local-api-keys",
    "news-audio",
    "news-images",
  ]) {
    const source = readFileSync(path.join("src/lib/server", name + ".ts"), "utf8");
    assert.match(source, /from "\.\/atomic-file"/, name);
    assert.doesNotMatch(source, /\brename\(/, `${name} renames a file itself`);
  }
});
