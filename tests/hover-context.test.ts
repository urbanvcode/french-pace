import test from "node:test";
import assert from "node:assert/strict";
import { hoverContextMeaning } from "../src/lib/hover-context";
import { invalidateHoverLookups } from "../src/lib/hover-lookup-cache";

test("contextual hover explains the sentence and caches by occurrence context", async () => {
  invalidateHoverLookups();
  const requests: Record<string, string>[] = [];
  const request = (async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)));
    return Response.json({
      help: {
        construction: "l’expression qui convient",
        role: "verbe convenir au présent",
        meaning: "the expression that fits the situation",
        explanation: "Convenir signifie ici être adapté à la situation.",
      },
    });
  }) as typeof fetch;
  const sentence = "Associez chaque situation à l’expression qui convient.";
  const results = await Promise.all([
    hoverContextMeaning("convient", sentence, "gemini", request),
    hoverContextMeaning("convient", sentence, "gemini", request),
  ]);
  assert.equal(results[0].help.meaning, "the expression that fits the situation");
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0], {
    word: "convient",
    sentence,
    provider: "gemini",
  });
  await hoverContextMeaning(
    "convient",
    "Il convient de partir.",
    "gemini",
    request,
  );
  assert.equal(requests.length, 2);
});

test("failed context resolution can be retried", async () => {
  invalidateHoverLookups();
  const request = (async () =>
    Response.json({}, { status: 503 })) as typeof fetch;
  await assert.rejects(
    hoverContextMeaning("convient", "Cela convient.", "gemini", request),
  );
  await assert.rejects(
    hoverContextMeaning("convient", "Cela convient.", "gemini", (async () =>
      Response.json({ help: {} })) as typeof fetch),
  );
});
