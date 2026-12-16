// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { db } from "../src/lib/db";

// Chunk 6.7: scripts/mcp-server.ts saves a generated writing exercise through the creator's shared
// save. This starts the real server, the way a connected AI would, and calls its tool.

const created: string[] = [];
after(async () => {
  await db.writingPrompt.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

type Reply = { id?: number; result?: { content?: { text: string }[]; tools?: { name: string }[] }; error?: unknown };

function startServer() {
  const child = spawn(process.execPath, ["--import", "tsx", "scripts/mcp-server.ts"], { env: process.env, stdio: ["pipe", "pipe", "pipe"] });
  let buffer = "";
  const waiting = new Map<number, (reply: Reply) => void>();
  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString();
    for (let at = buffer.indexOf("\n"); at >= 0; at = buffer.indexOf("\n")) {
      const line = buffer.slice(0, at).trim();
      buffer = buffer.slice(at + 1);
      if (!line) continue;
      const reply = JSON.parse(line) as Reply;
      if (reply.id !== undefined) waiting.get(reply.id)?.(reply);
    }
  });
  let next = 0;
  const call = (method: string, params: object = {}) =>
    new Promise<Reply>((resolve, reject) => {
      const id = ++next;
      const timer = setTimeout(() => reject(new Error(`No answer to ${method}`)), 60_000);
      waiting.set(id, (reply) => (clearTimeout(timer), resolve(reply)));
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  return { call, notify: (method: string) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method })}\n`), stop: () => child.kill() };
}

test("the MCP server still lists its writing tools and saves an exercise as the creator does", async () => {
  const server = startServer();
  try {
    await server.call("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    server.notify("notifications/initialized");
    const tools = (await server.call("tools/list")).result?.tools?.map((tool) => tool.name) ?? [];
    for (const name of ["get_writing_generation_prompt", "save_generated_writing", "save_lesson_analysis", "list_writing_prompts"])
      assert.ok(tools.includes(name), name);
    const lesson = await db.lesson.create({ data: { title: "Leçon MCP", rawText: "Un texte.", sourceType: "text", primarySkill: "reading" } });
    const exerciseJson = JSON.stringify({
      titleFrench: "Une lettre à la mairie",
      titleEnglish: "A letter to the town hall",
      instructionsFrench: "Écrivez une lettre à la mairie pour demander une piste cyclable le long de votre rue.",
      instructionsEnglish: "Write a letter to the town hall.",
      level: "B1",
      tags: ["ville"],
      suggestedWords: 135,
    });
    const saved = await server.call("tools/call", {
      name: "save_generated_writing",
      arguments: { exam: "tef", task: "sectionA", theme: "La ville", lessonId: lesson.id, exerciseJson },
    });
    const { id } = JSON.parse(saved.result!.content![0].text) as { id: string };
    created.push(id);
    const row = await db.writingPrompt.findUniqueOrThrow({ where: { id } });
    assert.deepEqual(
      [row.lessonId, row.promptType, row.title, row.examType, row.minWords, row.maxWords, row.suggestedWords, row.targetCefr, row.tagsJson, row.generated],
      [lesson.id, "sectionA", "Une lettre à la mairie", "tef", 80, null, 100, "B1", '["ville"]', true],
    );
    assert.equal(row.englishInstructions, "Write a letter to the town hall.");
    await db.lesson.delete({ where: { id: lesson.id } });
  } finally {
    server.stop();
  }
});
