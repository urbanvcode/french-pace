// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_ISSUE_URL,
  issueBody,
  issueTitle,
  issueUrl,
  redact,
  type ProblemFacts,
} from "../src/lib/problem-report";

test("keys, tokens and e-mails never reach a report", () => {
  const text = [
    "ANTHROPIC_API_KEY=sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789",
    "openai sk-proj-ABCDEFGHIJKLMNOPQRSTUV1234",
    "gemini AIzaSyA1234567890abcdefghijklmnopqrstu",
    "eleven sk_0123456789abcdef0123456789abcdef0123",
    'headers {"xi-api-key": "a1b2c3d4e5f6g7"}',
    "Authorization: Bearer abc.def.ghi1234567",
    "written by someone@example.com",
  ].join("\n");
  const clean = redact(text);
  for (const secret of [
    "sk-ant-api03",
    "sk-proj-ABC",
    "AIzaSyA",
    "sk_0123",
    "a1b2c3d4e5f6g7",
    "abc.def.ghi",
    "someone@example.com",
  ])
    assert.ok(!clean.includes(secret), `${secret} leaked: ${clean}`);
});

test("folder paths keep only their last two parts", () => {
  assert.equal(
    redact("at C:\\Users\\Someone\\FrenchPrep\\src\\lib\\db.ts:12"),
    "at …/lib/db.ts:12",
  );
  assert.equal(
    redact("open /home/someone/frenchprep/data/logs/x.jsonl"),
    "open …/logs/x.jsonl",
  );
  assert.ok(
    !redact("E:\\Generation\\french-prep\\prisma\\dev.db").includes(
      "Generation",
    ),
  );
});

const facts: ProblemFacts = {
  version: "2.0.10+1",
  install: "source",
  platform: "win32 10.0.26300 x64",
  node: "24.1.0",
  ai: ["codex"],
  voices: ["Edge (par défaut)"],
  entries: [
    {
      at: "2026-12-16T10:00:00.000Z",
      kind: "generation",
      where: "listening-activity v3",
      code: "part_failed",
      message: "Réponse invalide",
      details:
        "fournisseur : codex · clé sk-ant-api03-abcdefghijklmnopqrstuvwxyz",
    },
  ],
};

test("the issue names the version and the failed generation, without secrets", () => {
  assert.equal(
    issueTitle(facts),
    "[2.0.10+1] Generation: listening-activity v3",
  );
  const body = issueBody(
    facts,
    "Je créais une écoute B1, mon e-mail est a@b.fr",
  );
  assert.match(body, /Version: 2\.0\.10\+1/);
  assert.match(body, /part_failed/);
  assert.ok(!body.includes("sk-ant"));
  assert.ok(!body.includes("a@b.fr"));
});

test("a long report still makes a link GitHub accepts, and says it was shortened", () => {
  const long = {
    ...facts,
    entries: Array.from({ length: 12 }, () => ({
      ...facts.entries[0],
      details: "x".repeat(1200),
    })),
  };
  const { url, shortened } = issueUrl(issueTitle(long), issueBody(long));
  assert.ok(url.length <= MAX_ISSUE_URL);
  assert.equal(shortened, true);
  assert.ok(
    url.startsWith(
      "https://github.com/urbanvcode/french-prep-backup/issues/new?",
    ),
  );
  const short = issueUrl("t", "b", ["bug"]);
  assert.equal(short.shortened, false);
  assert.match(short.url, /labels=bug/);
});
