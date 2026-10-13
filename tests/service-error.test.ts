import { test } from "node:test";
import assert from "node:assert/strict";
import { serviceError } from "../src/lib/service-error";

test("provider overload and proxy HTML display readable recovery messages", () => {
  assert.match(serviceError('{"error":{"code":503,"status":"UNAVAILABLE"}}'), /surchargé/);
  assert.match(serviceError("<!DOCTYPE html><html><head>failure</head></html>"), /dernière fiche sauvegardée/);
  assert.match(serviceError("", 429), /limite/);
  assert.equal(serviceError("Fiche invalide."), "Fiche invalide.");
});
