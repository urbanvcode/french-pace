// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  isolatedBrowserURL,
  isolatedTestEnvironment,
} from "../scripts/test-environment.mjs";
import { isolatedDatabaseUrl } from "../src/lib/test-guard";

function fakeRoot(protectedDatabases: string[] = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "isolation-guard-"));
  fs.writeFileSync(
    path.join(root, ".frenchprep-test.json"),
    JSON.stringify({ format: "frenchprep-isolated-tests-v1", protectedDatabases }),
  );
  return root;
}

test("tests refuse to start without an isolated database", () => {
  assert.throws(() => isolatedTestEnvironment({}), /isolated database/);
  assert.throws(
    () =>
      isolatedTestEnvironment({
        FRENCHPREP_TEST_DATABASE_URL: "file:./dev.db",
      }),
    /isolated database/,
  );
});

test("a test database outside the isolated directory is rejected", () => {
  const root = fakeRoot();
  const outside = path.join(os.tmpdir(), "..", "learner.sqlite");
  assert.throws(
    () =>
      isolatedTestEnvironment({
        FRENCHPREP_TEST_ROOT: root,
        FRENCHPREP_TEST_DATABASE_URL: `file:${outside.replaceAll("\\", "/")}`,
      }),
    /escapes the isolated test directory/,
  );
});

test("a test database that is the protected learner file is rejected", () => {
  const root = fakeRoot();
  const learner = path.join(root, "learner.sqlite");
  fs.writeFileSync(learner, "");
  fs.writeFileSync(
    path.join(root, ".frenchprep-test.json"),
    JSON.stringify({
      format: "frenchprep-isolated-tests-v1",
      protectedDatabases: [learner],
    }),
  );
  assert.throws(
    () =>
      isolatedTestEnvironment({
        FRENCHPREP_TEST_ROOT: root,
        FRENCHPREP_TEST_DATABASE_URL: `file:${learner.replaceAll("\\", "/")}`,
      }),
    /learner data/,
  );
});

test("browser tests never target the everyday app port", () => {
  const root = fakeRoot();
  const env = {
    FRENCHPREP_TEST_ROOT: root,
    FRENCHPREP_TEST_DATABASE_URL: `file:${path.join(root, "db.sqlite").replaceAll("\\", "/")}`,
  };
  assert.throws(
    () => isolatedBrowserURL({ ...env, FRENCHPREP_TEST_BASE_URL: "http://127.0.0.1:3000" }),
    /never the everyday app/,
  );
  assert.equal(
    isolatedBrowserURL({ ...env, FRENCHPREP_TEST_BASE_URL: "http://127.0.0.1:4123" }),
    "http://127.0.0.1:4123",
  );
});

test("the running suite uses its own database and data directory", async () => {
  const { dataPath, localEnvPath } = await import("../src/lib/runtime-paths");
  const root = fs.realpathSync(process.env.FRENCHPREP_TEST_ROOT!);
  assert.ok(dataPath("audio").startsWith(root));
  assert.ok(localEnvPath().startsWith(root));
  assert.ok(!dataPath("audio").startsWith(path.join(process.cwd(), "data")));
  await assert.rejects(
    async () => fetch("http://127.0.0.1:3000/"),
    /Unmocked network request blocked/,
  );
});

test("the client-safe database guard rejects paths outside the test root", () => {
  const env = { FRENCHPREP_TEST_ROOT: "C:/tmp/iso" };
  assert.throws(() => isolatedDatabaseUrl({}), /isolated database/);
  assert.throws(
    () => isolatedDatabaseUrl({ ...env, FRENCHPREP_TEST_DATABASE_URL: "file:D:/learner/prisma/dev.db" }),
    /escapes/,
  );
  assert.throws(
    () => isolatedDatabaseUrl({ ...env, FRENCHPREP_TEST_DATABASE_URL: "file:C:/tmp/iso/../dev.db" }),
    /plain local file/,
  );
  assert.equal(
    isolatedDatabaseUrl({ ...env, FRENCHPREP_TEST_DATABASE_URL: "file:C:/tmp/iso/cases/a/test.sqlite" }),
    "file:C:/tmp/iso/cases/a/test.sqlite",
  );
});
