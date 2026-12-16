// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { guideForPath, guides } from "../src/lib/help-guides";
import {
  glossary,
  shortcuts,
  topics,
  troubleshooting,
} from "../src/lib/help-reference";

const texts = (value: unknown): { fr: string; en: string }[] => {
  if (!value || typeof value !== "object") return [];
  if ("fr" in value && "en" in value)
    return [value as { fr: string; en: string }];
  return Object.values(value).flatMap(texts);
};

test("every help text has both French and English", () => {
  const empty = texts({
    guides,
    topics,
    troubleshooting,
    glossary,
    shortcuts,
  }).filter((text) => !text.fr.trim() || !text.en.trim());
  assert.deepEqual(empty, []);
});

test("guides have unique slugs, real related guides and a mark in the icon map", () => {
  const slugs = guides.map((g) => g.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  const icons = fs.readFileSync("src/components/help/space-icons.ts", "utf8");
  for (const guide of guides) {
    for (const related of guide.related)
      assert.ok(slugs.includes(related), `${guide.slug} → ${related}`);
    assert.ok(
      icons.includes(`"${guide.mark}":`) || icons.includes(`  ${guide.mark}:`),
      `${guide.slug}: mark ${guide.mark}`,
    );
    assert.ok(guide.steps.length >= 3, `${guide.slug}: at least three steps`);
  }
});

test("every screen of the menu has its guide, for the « ? » of the top bar", () => {
  const menu = fs.readFileSync("src/components/Navbar.tsx", "utf8");
  const routes = [...menu.matchAll(/href: "(\/[^"]*)"/g)]
    .map((m) => m[1])
    .filter((r) => r !== "/aide");
  const skills = [
    "/vocabulary",
    "/grammar",
    "/listening",
    "/reading",
    "/writing",
    "/speaking",
  ];
  for (const route of [...routes, ...skills, "/settings", "/exams", "/serie"])
    assert.ok(guideForPath(route), `no guide for ${route}`);
  assert.equal(guideForPath("/schedule")?.slug, "planifier");
  assert.equal(guideForPath("/settings/audio-lab")?.slug, "reglages");
  assert.equal(guideForPath("/grammar-lab")?.slug, "grammaire");
  assert.equal(guideForPath("/aide/planifier"), undefined);
});

test("question and troubleshooting ids are unique, so links to #id open the right one", () => {
  const ids = topics.flatMap((t) => t.questions.map((q) => q.id));
  assert.equal(new Set(ids).size, ids.length);
  const fixes = troubleshooting.map((f) => f.id);
  assert.equal(new Set(fixes).size, fixes.length);
});
