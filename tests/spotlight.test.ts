// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  creationSuggestions,
  headword,
  NAVIGATION_ITEMS,
  rankSearch,
  searchIntent,
  type SearchItem,
} from "../src/lib/spotlight";
import { matchesSearchShortcut } from "../src/lib/experimental-preferences";

const items: SearchItem[] = [
  {
    id: "w1",
    kind: "word",
    title: "un échange",
    description: "an exchange; a swap",
    wordId: "w1",
  },
  {
    id: "w2",
    kind: "word",
    title: "prévoir",
    description: "to foresee; to plan",
    wordId: "w2",
  },
  {
    id: "g1",
    kind: "grammar",
    title: "Le passé composé",
    description: "Raconter un événement",
    aliases: ["perfect tense"],
    href: "/grammar/g1",
  },
  {
    id: "l1",
    kind: "lesson",
    title: "Un échange culturel",
    description: "B1 · reading",
    href: "/study/l1",
  },
];
test("global ranking tolerates accents, articles, English and transposed letters", () => {
  assert.equal(rankSearch(items, "echange", "all")[0].id, "w1");
  assert.equal(rankSearch(items, "swap", "all")[0].id, "w1");
  assert.equal(rankSearch(items, "echagne", "word")[0].id, "w1");
  assert.equal(rankSearch(items, "perfect tense", "all")[0].id, "g1");
  assert.equal(rankSearch(items, "un echange", "all")[0].id, "w1");
  assert.equal(rankSearch(items, "prévues", "word", ["prévoir"])[0].id, "w2");
  assert.equal(headword("l’échange"), "echange");
});
test("scope filters never leak other categories; exact matches outrank title substrings", () => {
  assert.deepEqual(
    rankSearch(items, "échange", "lesson").map((item) => item.id),
    ["l1"],
  );
  assert.deepEqual(
    rankSearch(items, "échange", "all").map((item) => item.id),
    ["w1", "l1"],
  );
  assert.equal(rankSearch(items, "zzzzz", "all").length, 0);
});
test("intent supports scoped search, navigation and explicit creation phrases", () => {
  assert.deepEqual(searchIntent("grammaire: passé composé"), {
    query: "passé composé",
    category: "grammar",
    creating: false,
  });
  assert.deepEqual(searchIntent("> réglages"), {
    query: "réglages",
    category: "navigation",
    creating: false,
  });
  assert.deepEqual(searchIntent("créer une activité sur les pronoms"), {
    query: "les pronoms",
    category: "activity",
    creating: true,
  });
  assert.deepEqual(searchIntent("create a grammar lesson about conditionals"), {
    query: "conditionals",
    category: "grammar",
    creating: true,
  });
  assert.equal(searchIntent("série: voyages").category, "series");
  assert.equal(searchIntent("échange", "word").category, "word");
});
test("creation suggestions suppress saved equivalents but retain relevant new types", () => {
  assert.ok(
    !creationSuggestions("échange", "all", items).some(
      (item) => item.create === "word",
    ),
  );
  assert.ok(
    creationSuggestions("échange", "all", items).some(
      (item) => item.create === "activity",
    ),
  );
  assert.deepEqual(
    creationSuggestions("voyage", "list", items).map((item) => item.create),
    ["list"],
  );
  assert.ok(
    !creationSuggestions("x".repeat(101), "all", items).some(
      (item) => item.create === "word",
    ),
  );
  assert.equal(creationSuggestions("", "navigation", items).length, 0);
});
test("navigation shortcuts point to concrete tabs and keep word cards out of page routing", () => {
  assert.equal(
    rankSearch(NAVIGATION_ITEMS, "keybind", "navigation")[0].href,
    "/settings?tab=experimental",
  );
  assert.equal(
    rankSearch(NAVIGATION_ITEMS, "favorites", "navigation")[0].href,
    "/vocabulary?mode=dictionary&favorite=1",
  );
  assert.ok(
    items
      .filter((item) => item.kind === "word")
      .every((item) => item.wordId && !item.href),
  );
});
test("configured shortcut requires the correct modifier combination", () => {
  const event = {
    key: "k",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
  };
  assert.equal(matchesSearchShortcut(event, "mod+k"), true);
  assert.equal(
    matchesSearchShortcut({ ...event, ctrlKey: false, metaKey: true }, "mod+k"),
    true,
  );
  assert.equal(
    matchesSearchShortcut({ ...event, shiftKey: true }, "mod+k"),
    false,
  );
  assert.equal(
    matchesSearchShortcut({ ...event, shiftKey: true }, "mod+shift+k"),
    true,
  );
  assert.equal(
    matchesSearchShortcut({ ...event, altKey: true }, "mod+k"),
    false,
  );
  assert.equal(matchesSearchShortcut(event, "none"), false);
});
