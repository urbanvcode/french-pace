// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readReply } from "../src/lib/ai/request-worker";

const seed = { path: "/api/tutor", method: "POST", body: "{}", contentType: "application/json" } as never;

test("a refused reply in the version 2 shape saves its message, not « [object Object] » (14.2c)", () => {
  const body = JSON.stringify({
    version: 2,
    error: { code: "service", message: "Le tuteur n’a pas pu répondre. Réessayez dans un instant.", retryable: true },
  });
  const { error } = readReply(seed, new Response(body, { status: 502 }), body);
  assert.equal(error, "Le tuteur n’a pas pu répondre. Réessayez dans un instant.");
});

test("a refused reply with a plain string error keeps it, and one with none gets the default", () => {
  const plain = JSON.stringify({ error: "Texte trop long." });
  assert.equal(readReply(seed, new Response(plain, { status: 400 }), plain).error, "Texte trop long.");
  const none = JSON.stringify({ error: { code: "x" } });
  assert.equal(readReply(seed, new Response(none, { status: 500 }), none).error, "Génération interrompue.");
  const ok = JSON.stringify({ error: "ignored" });
  assert.equal(readReply(seed, new Response(ok, { status: 200 }), ok).error, undefined);
});
