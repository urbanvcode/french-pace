// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { skills, skillTones, type SkillId } from "../src/lib/skill-appearance";

const folder = "src/components/competence/skill-graphics";
const files = fs.readdirSync(folder).map((name) => path.join(folder, name));
const read = (file: string) => fs.readFileSync(file, "utf8").replaceAll(String.fromCharCode(13), "");
const art = files.map(read).join("\n");
const css = read(path.join(folder, "skill-graphics.module.css"));
const tokens = read("src/styles/tokens.css");

test("the art holds no colour of its own, and no gradient or animation that moves layout", () => {
  for (const file of files) {
    const source = read(file);
    assert.doesNotMatch(source, /#[\da-f]{3,8}\b(?!\$)/i, `${file} has a hex colour`);
    assert.doesNotMatch(source, /\b(?:rgba?|hsla?|oklch)\(/i, `${file} has a colour function`);
    assert.doesNotMatch(source, /(?:fill|stroke|stopColor)="(?!none)[a-z]/i, `${file} has a named colour`);
    assert.doesNotMatch(source, /Gradient/, `${file} has a gradient`);
  }
  for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) {
    for (const [, property] of body.matchAll(/^\s*([a-z-]+):/gm))
      assert.ok(["opacity", "transform"].includes(property), `animates ${property}`);
  }
});

test("every graphic is decorative, and every moving class stops under both reduced-motion switches", () => {
  assert.match(art, /aria-hidden="true"/);
  assert.equal([...art.matchAll(/<svg\b/g)].length, 1, "one shared frame draws every svg");
  const moving = [...css.matchAll(/^\.(\w+) \{\n(?:[^}]*?)animation:/gm)].map((m) => m[1]);
  assert.ok(moving.length >= 5);
  const device = css.slice(css.indexOf("@media (prefers-reduced-motion"));
  for (const name of moving) {
    assert.match(device, new RegExp(`\\.${name}\\b`), `${name}: system setting`);
    assert.match(css, new RegExp(`data-reduced-motion="true"\\]\\) \\.${name}\\b`), `${name}: Réglages`);
  }
});

test("all six competences and three states have a scene", () => {
  const index = read(path.join(folder, "index.tsx"));
  for (const skill of Object.keys(skills)) assert.match(index, new RegExp(`\\b${skill}: \\w+Scene`), skill);
  for (const state of ["empty", "success", "error"]) assert.match(index, new RegExp(`\\b${state}: \\w+State`), state);
});

/* The tones, worked out as the browser mixes them: gamma-encoded sRGB, as in color-mix(in srgb). */
const rgb = (hex: string) => {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  return [1, 3, 5].map((at) => parseInt(full.slice(at, at + 2), 16));
};
const mix = (a: number[], percent: number, b: number[]) =>
  a.map((value, i) => (value * percent + b[i] * (100 - percent)) / 100);
const luminance = (colour: number[]) => {
  const [r, g, b] = colour.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const percents = (name: string) => {
  const match = css.match(new RegExp(`--${name}: color-mix\\(in srgb, currentColor (\\d+)%`));
  assert.ok(match, name);
  return Number(match[1]);
};
const cardLight = rgb(tokens.match(/--surface-card: (#\w+)/)![1]);
// With its brace: the file's opening comment also names this selector.
const darkTokens = tokens.slice(tokens.indexOf('html[data-theme="dark"] {'));
const cardDark = rgb(darkTokens.match(/--surface-card: (#\w+)/)![1]);

test("the sparrow and main shapes stand out from what they sit on, in every colour and theme", () => {
  for (const id of Object.keys(skills) as SkillId[]) {
    const light = rgb(skillTones[id].light);
    const dark = rgb(skillTones[id].dark);
    const contexts = [
      { name: "hero light", ink: cardLight, ground: light },
      { name: "hero dark", ink: dark, ground: mix(dark, 24, cardDark) },
      { name: "card light", ink: light, ground: cardLight },
      { name: "card dark", ink: dark, ground: cardDark },
    ];
    for (const { name, ink, ground } of contexts) {
      const tone = (t: string) => mix(ink, percents(t), ground);
      const where = `${id} ${name}`;
      assert.ok(contrast(ink, ground) >= 3, `${where}: ink on ground ${contrast(ink, ground).toFixed(2)}`);
      assert.ok(contrast(ink, tone("t1")) >= 2.5, `${where}: ink on niche ${contrast(ink, tone("t1")).toFixed(2)}`);
      // Layers next to each other must separate, or a scene turns to one flat shape.
      assert.ok(contrast(tone("t1"), tone("t3")) >= 1.25, `${where}: niche against mid ${contrast(tone("t1"), tone("t3")).toFixed(2)}`);
      assert.ok(contrast(tone("t3"), ink) >= 1.5, `${where}: mid against ink ${contrast(tone("t3"), ink).toFixed(2)}`);
    }
  }
});
