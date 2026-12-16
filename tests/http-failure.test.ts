// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { failure } from "../src/lib/http";

test("a missing database record becomes a readable 404, never Prisma's invocation text", async () => {
  const error = Object.assign(new Error("Invalid `prisma.scheduledActivityAttempt.findUniqueOrThrow()` invocation: No record was found for a query."), { code: "P2025" });
  const response = failure(error);
  assert.equal(response.status, 404);
  const body = await response.json();
  assert.doesNotMatch(body.error, /prisma|invocation/i);
  assert.match(body.error, /n’existe plus/);
});
