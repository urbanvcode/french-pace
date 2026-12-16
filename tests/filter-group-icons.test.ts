// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as icons from "../src/components/ui/icons";

/**
 * 12.15: a filter's pill says what it filters and each option shows its own mark or none. The
 * generic filter glyph (FilterIcon) is only for a control that opens all the filters.
 */
// The code only: its comments may name the glyph to say where it belongs.
const source = fs
  .readFileSync("src/components/ui/FilterGroup.tsx", "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^\s*\/\/.*$/gm, "");

test("FilterGroup never falls back to the generic filter icon", () => {
  assert.doesNotMatch(source, /\bFilterIcon\b/, "FilterGroup must not use FilterIcon on its pill or options");
  assert.doesNotMatch(source, /from "lucide-react"(?!.*type)/, "FilterGroup takes icons from icons.ts only");
});

test("an option with no mark renders no icon, and the chosen one its tick", () => {
  // The option row renders option.icon only when given, then the label, then the tick when chosen.
  assert.match(source, /\{option\.icon && <span className=\{s\.mark\}>\{option\.icon\}<\/span>\}/);
  assert.match(source, /\{selected && <CorrectIcon/);
});

test("the named icons for what a filter is about exist, apart from the generic one", () => {
  for (const name of ["LevelIcon", "TaskIcon", "FormatIcon", "ExamIcon", "StatusIcon", "StageIcon", "DateIcon", "SortIcon"] as const) {
    assert.ok(icons[name], `${name} is missing from icons.ts`);
    assert.notEqual(icons[name], icons.FilterIcon, `${name} must not be the generic filter glyph`);
  }
});
