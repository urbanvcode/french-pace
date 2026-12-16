// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { applyLottiePalette, hexToChannels } from "../src/lib/lottie-palette";
import { greenHue } from "../scripts/check-green.mjs";

type Json = Record<string, any>;

const LOOPS = ["ai-fusion", "queue-perles", "speaking-onde", "listening-onde"];
const ONCE = ["correct-eclosion", "results-eclat", "ready-goutte", "tutor-bulle"];
const load = (name: string): Json =>
  JSON.parse(fs.readFileSync(`public/animations/${name}.json`, "utf8"));

function walk(value: unknown, visit: (node: Json) => void) {
  if (Array.isArray(value)) value.forEach((item) => walk(item, visit));
  else if (value && typeof value === "object") {
    visit(value as Json);
    Object.values(value).forEach((item) => walk(item, visit));
  }
}
const paints = (data: Json) => {
  const found: Json[] = [];
  walk(data, (node) => {
    if (["fl", "st", "gf", "gs"].includes(node.ty)) found.push(node);
  });
  return found;
};
const numbers = (value: unknown): number[] =>
  typeof value === "number"
    ? [value]
    : value && typeof value === "object"
      ? Object.values(value).flatMap(numbers)
      : [];

const tokens = fs.readFileSync("src/styles/tokens.css", "utf8");
const dark = tokens.slice(tokens.indexOf('\nhtml[data-theme="dark"] {'));
const flagLight = tokens.slice(tokens.indexOf("--flag-1:"));
const flagDark = tokens.slice(tokens.search(/html\[data-theme="dark"\] \{\s*--flag-1:/));
const value = (block: string, name: string) =>
  block.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim();

test("the palette paints fills and gradients without touching stops, transparency or the original", () => {
  const source = {
    layers: [
      {
        shapes: [
          { ty: "fl", nm: "--a", c: { k: [0, 0, 0, 1] } },
          {
            ty: "gr",
            it: [
              {
                ty: "gf",
                nm: "--a|--b",
                g: { p: 2, k: { k: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 1, 0] } },
              },
            ],
          },
        ],
      },
    ],
    assets: [
      { layers: [{ shapes: [{ ty: "st", nm: "--b", c: { k: [0, 0, 0, 1] } }] }] },
    ],
  };
  const original = JSON.stringify(source);
  const read = (name: string) => (name === "--a" ? "#ff0000" : "#00f");
  const painted = applyLottiePalette(source, read) as Json;
  assert.deepEqual(painted.layers[0].shapes[0].c.k, [1, 0, 0, 1]);
  assert.deepEqual(painted.layers[0].shapes[1].it[0].g.k.k, [0, 1, 0, 0, 1, 0, 0, 1, 0, 0.5, 1, 0]);
  assert.deepEqual(painted.assets[0].layers[0].shapes[0].c.k, [0, 0, 1, 1]);
  assert.equal(JSON.stringify(source), original);
});

test("a palette token that is not a hex colour fails loudly", () => {
  assert.throws(() => hexToChannels("var(--aura-rose)"), /not a hex colour/);
  assert.throws(() => hexToChannels(""), /not a hex colour/);
});

for (const name of [...LOOPS, ...ONCE]) {
  test(`${name}: every colour comes from a token defined for both themes`, () => {
    const used = paints(load(name));
    assert.ok(used.length > 0);
    for (const paint of used) {
      assert.ok(String(paint.nm).startsWith("--"), `${paint.ty} has no token name`);
      for (const token of String(paint.nm).split("|")) {
        const named = value(tokens, token);
        assert.ok(named, `${token} is not in tokens.css`);
        // The aura names the flag's tokens (U.9): what Lottie is painted with is what they end in.
        const inner = (named as string).match(/^var\((--[\w-]+)\)$/)?.[1];
        const light = inner ? value(flagLight, inner) : named;
        const night = inner ? value(flagDark, inner) : (value(dark, token) ?? named);
        assert.doesNotThrow(() => hexToChannels(light as string));
        assert.doesNotThrow(() => hexToChannels(night as string));
      }
    }
  });

  test(`${name}: small enough and long enough to hold a still at frame 60`, () => {
    const size = fs.statSync(`public/animations/${name}.json`).size;
    assert.ok(size < 120 * 1024, `${size} bytes`);
    assert.ok(load(name).op > 60);
  });
}

for (const name of LOOPS) {
  test(`${name}: ends exactly where it starts, so the loop has no jump`, () => {
    let checked = 0;
    walk(load(name), (node) => {
      if (node.a !== 1 || !Array.isArray(node.k)) return;
      const first = numbers(node.k[0].s);
      const last = numbers(node.k[node.k.length - 1].s);
      assert.equal(first.length, last.length);
      first.forEach((n, i) =>
        assert.ok(Math.abs(n - last[i]) < 0.15, `${n} against ${last[i]}`),
      );
      checked++;
    });
    assert.ok(checked > 0);
  });
}

test("one-shots rest from frame 60 onward, so that frame is a true still", () => {
  for (const name of ONCE) {
    walk(load(name), (node) => {
      if (node.a !== 1 || !Array.isArray(node.k)) return;
      const moving = node.k.filter((key: Json, i: number) => {
        const next = node.k[i + 1];
        return next && next.t > 60 && JSON.stringify(key.s) !== JSON.stringify(next.s);
      });
      assert.equal(moving.length, 0, name);
    });
  }
});

test("green appears only in the right-answer animation, and the aura palette has none", () => {
  for (const name of [...LOOPS, ...ONCE]) {
    const usesGreen = paints(load(name)).some((paint) =>
      String(paint.nm).includes("--state-correct"),
    );
    assert.equal(usesGreen, name === "correct-eclosion", name);
  }
  // The aura takes the logo's flag (U.9): none of the flag's steps is green, in either theme.
  for (const slot of [1, 2, 3]) {
    for (const step of ["", "-bright", "-deep"]) {
      for (const block of [flagLight, flagDark]) {
        assert.equal(greenHue(value(block, `--flag-${slot}${step}`) as string), false, `${slot}${step}`);
      }
    }
  }
  assert.match(tokens, /--aura-indigo:\s*var\(--flag-1\)/);
});
