// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { analysisPrompt } from "../src/lib/ai/prompts";
import { normalizeRfiArticleUrl } from "../src/lib/ingestion/rfi";

test("listening analysis follows the selected exam format", () => {
  const source = "La chronique présente les transports de la ville.";
  const tcf = analysisPrompt(source, "B2", "none", "listening", 5, "tcf");
  const tef = analysisPrompt(source, "B2", "none", "listening", 5, "tef");
  const general = analysisPrompt(
    source,
    "B2",
    "none",
    "listening",
    5,
    "general",
  );

  assert.match(tcf, /39 questions à choix multiple en 35 minutes/);
  assert.match(tcf, /un ensemble d’entraînement limité au document fourni/);
  assert.doesNotMatch(tcf, /FORMAT TEF CANADA/);
  assert.match(tef, /40 questions à choix multiple en 40 minutes/);
  assert.match(
    tef,
    /annonces, conversations, interviews, chroniques, reportages/,
  );
  assert.doesNotMatch(tef, /FORMAT TCF CANADA/);
  assert.match(general, /sans prétendre reproduire le TCF ou le TEF/);
  assert.match(general, /Génère exactement 5 QCM/);
});

test("RFI French-Facile podcast links recover the common missing 'an' typo", () => {
  const typo = new URL(
    normalizeRfiArticleUrl(
      "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fr%C3%A7ais-facile/20261001-example",
    ),
  );
  assert.equal(
    typo.pathname,
    "/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261001-example",
  );

  const valid = new URL(
    normalizeRfiArticleUrl(
      "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261001-example",
    ),
  );
  assert.equal(valid.pathname, typo.pathname);
});
