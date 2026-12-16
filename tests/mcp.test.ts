// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { db } from "../src/lib/db";
import { sampleText, sampleAnalysis } from "../src/lib/sample";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
test(
  "MCP starts over stdio and exposes lesson, writing, and grammar tools",
  { timeout: 20000 },
  async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [
        path.resolve("node_modules/tsx/dist/cli.mjs"),
        "--tsconfig",
        path.resolve("tsconfig.json"),
        path.resolve("scripts/mcp-server.ts"),
      ],
      stderr: "pipe",
      cwd: tmpdir(),
      env: {
        NODE_ENV: "test",
        ...(process.env.FRENCHPREP_TEST_DATABASE_URL
          ? {
              FRENCHPREP_TEST_DATABASE_URL:
                process.env.FRENCHPREP_TEST_DATABASE_URL,
              FRENCHPREP_TEST_ROOT: process.env.FRENCHPREP_TEST_ROOT!,
            }
          : {}),
      },
    });
    const client = new Client({ name: "frenchprep-test", version: "1.0.0" });
    let lessonId: string | undefined;
    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      assert.ok(tools.length >= 11);
      assert.ok(tools.some((t) => t.name === "save_lesson_analysis"));
      assert.ok(tools.some((t) => t.name === "save_generated_writing"));
      assert.ok(tools.some((t) => t.name === "save_generated_grammar"));
      const result = await client.callTool({
        name: "list_lessons",
        arguments: {},
      });
      assert.equal(result.isError, undefined);
      assert.ok(Array.isArray(result.content));
      const lesson = await db.lesson.create({
        data: {
          title: "MCP test",
          sourceType: "text",
          rawText: sampleText,
          cefrLevel: "B1",
        },
      });
      lessonId = lesson.id;
      const prompt = await client.callTool({
        name: "get_lesson_prompt",
        arguments: { lessonId },
      });
      assert.ok(!prompt.isError);
      const saved = await client.callTool({
        name: "save_lesson_analysis",
        arguments: { lessonId, analysisJson: JSON.stringify(sampleAnalysis) },
      });
      assert.ok(!saved.isError);
      assert.equal(await db.quizQuestion.count({ where: { lessonId } }), 5);
    } finally {
      await client.close();
      if (lessonId) {
        await db.vocabularyItem.deleteMany({ where: { lessonId } });
        await db.lesson.delete({ where: { id: lessonId } });
      }
      await db.$disconnect();
    }
  },
);
