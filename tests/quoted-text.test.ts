// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { formatQuotedNodes } from "../src/components/ui/QuotedText";
const h = React.createElement;
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(h(React.Fragment, null, formatQuotedNodes(node)));
test("quoted learning terms become emphasis without guillemets or double angles", () => {
  const html = render(
    "Réemployez « y penser », « y accorder » et <<en dépendre>>.",
  );
  assert.ok(!/[«»]/.test(html));
  assert.ok(!html.includes("&lt;&lt;"));
  assert.equal((html.match(/<strong/g) || []).length, 3);
  assert.ok(html.includes("y penser</strong>, "));
  assert.ok(html.includes("en dépendre</strong>."));
});
test("formatting spans JSX fragments while retaining interactive elements and their labels", () => {
  const html = render(
    h(
      "p",
      null,
      "Utilisez « ",
      h("button", { "aria-label": "Explorer penser" }, "penser"),
      " à cela ».",
    ),
  );
  assert.ok(!/[«»]/.test(html));
  assert.ok(html.includes('aria-label="Explorer penser"'));
  assert.ok(
    html.includes('<strong class="inline-quoted-term">penser</strong>'),
  );
  assert.ok(html.includes("à cela</strong>."));
});
test("literal comparisons, apostrophes, unmatched quotes and source props stay intact", () => {
  const original = h(
    "p",
    { "data-source": "« l’activité »" },
    "L’activité vaut 3 < 4 ; un « fragment incomplet.",
  );
  assert.equal(formatQuotedNodes(original), original);
  const html = render(
    h("span", { title: "« source originale »" }, "« l’activité »"),
  );
  assert.ok(html.includes('title="« source originale »"'));
  assert.ok(html.includes("l’activité</strong>"));
});
