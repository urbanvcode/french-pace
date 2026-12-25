// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import postcss from "postcss";
import { skillColors, skills, type SkillId } from "../src/lib/skill-appearance";
import { skillIcons } from "../src/components/ui/skill-icons";
import * as icons from "../src/components/ui/icons";
import { readSkillHex, readSkillTones, scanTree } from "../scripts/check-design.mjs";

const read = (file: string) => fs.readFileSync(file, "utf8");
const frozen: Record<"light" | "dark", Record<string, string>> = JSON.parse(
  read("tests/fixtures/design-alias-values.json"),
);
const DARK = 'html[data-theme="dark"]';

function declarations(file: string, selector: string) {
  const out = new Map<string, string>();
  postcss.parse(read(file)).walkRules((rule) => {
    if (
      rule.selector === selector &&
      (rule.parent as { type: string }).type === "root"
    ) {
      rule.walkDecls(
        (decl) =>
          void out.set(decl.prop, decl.value.replace(/\s+/g, " ").trim()),
      );
    }
  });
  return out;
}
const root = () => declarations("src/styles/tokens.css", ":root");
const dark = () => declarations("src/styles/tokens.css", DARK);

function resolve(name: string, theme: "light" | "dark"): string {
  const value =
    (theme === "dark" ? dark().get(name) : undefined) ?? root().get(name);
  assert.ok(value, `${name} is not defined in tokens.css`);
  return value.replace(/var\((--[\w-]+)\)/g, (_, inner) =>
    resolve(inner, theme),
  );
}
const isColourLiteral = (value: string) =>
  /^(#[\da-f]{3,8}|rgba?\(.*\)|hsla?\(.*\))$/i.test(value);

for (const theme of ["light", "dark"] as const) {
  test(`old token names resolve to their exact old values in ${theme}`, () => {
    for (const [name, value] of Object.entries(frozen[theme])) {
      assert.equal(resolve(name, theme), value, name);
    }
  });
}

test("old names are defined once, in tokens.css, and globals.css no longer repeats them at root", () => {
  const globalsRoot = declarations("src/app/globals.css", ":root");
  const globalsDark = declarations("src/app/globals.css", DARK);
  for (const name of Object.keys(frozen.light)) {
    assert.equal(
      globalsRoot.has(name),
      false,
      `globals.css :root still defines ${name}`,
    );
    assert.equal(
      globalsDark.has(name),
      false,
      `globals.css dark block still defines ${name}`,
    );
  }
});

test("accent palettes can still win: aliases sit only on :root, never on the dark selector", () => {
  for (const name of ["--green", "--green-strong", "--soft", "--soft-strong"]) {
    assert.match(root().get(name) ?? "", /^var\(/, name);
    assert.equal(dark().has(name), false, name);
  }
});

test("tokens stay under 40 colours", () => {
  // The aura palette colours animations only, never screens, and has its own limit below. The
  // category tones (9.1c batch 5) are a family of their own, with a limit of 8 further down.
  const colours = [...root()].filter(
    ([name, value]) =>
      isColourLiteral(value) &&
      !name.startsWith("--aura-") &&
      !name.startsWith("--flag-") &&
      !name.startsWith("--tone-") &&
      !name.startsWith("--stage-") &&
      !name.startsWith("--avatar-") &&
      !name.startsWith("--medal-") &&
      !name.startsWith("--essential-colour-"),
  );
  assert.ok(colours.length < 40, `${colours.length} colour tokens`);
  assert.ok(
    colours.length > 20,
    `${colours.length} colour tokens: the count is not finding them`,
  );
});

test("the animation aura takes the logo's flag: its own colours are only the white of its light", () => {
  const aura = [...root()].filter(
    ([name, value]) => name.startsWith("--aura-") && isColourLiteral(value),
  );
  assert.deepEqual(aura.map(([name]) => name), ["--aura-glow"]);
  // Lottie reads these as hex: every step of the flag has to be one, in both themes.
  for (const slot of [1, 2, 3])
    for (const step of ["", "-bright", "-deep"])
      for (const block of [root(), dark()])
        assert.match(block.get(`--flag-${slot}${step}`) ?? "", /^#[\da-f]{6}$/i, `--flag-${slot}${step}`);
});

test("the broadcast stage stays at 8 colours, the same in both themes", () => {
  const stage = [...root()].filter(
    ([name, value]) => name.startsWith("--stage-") && isColourLiteral(value),
  );
  assert.equal(stage.length, 8);
  for (const [name] of stage) assert.equal(dark().has(name), false, name);
});

test("the drawn speakers' palette stays at 26 colours, the same in both themes (14.0)", () => {
  // ListeningAvatar's skin and hair tones and the face's fixed parts: an illustration, not the theme.
  const avatar = [...root()].filter(([name, value]) => name.startsWith("--avatar-") && isColourLiteral(value));
  assert.equal(avatar.length, 26);
  for (const [name] of avatar) assert.equal(dark().has(name), false, name);
});

test("the Essentials swatches are the colour words taught, the same in both themes (12.9)", () => {
  // Each names the colour a word means (« rouge », « bleu marine »…), so it never follows the theme.
  const swatches = [...root()].filter(([name, value]) => name.startsWith("--essential-colour-") && isColourLiteral(value));
  assert.ok(swatches.length >= 40 && swatches.length <= 50, `${swatches.length} swatches`);
  for (const [name] of swatches) assert.equal(dark().has(name), false, name);
});

test("the category tones stay at 8, each with a dark value", () => {
  const tones = [...root()].filter(
    ([name, value]) => name.startsWith("--tone-") && isColourLiteral(value),
  );
  assert.equal(tones.length, 8);
  for (const [name] of tones) assert.ok(dark().has(name), `${name} has no dark value`);
});

test("the dark block defines every colour token, apart from the named theme-independent ones", () => {
  const independent = new Set([
    "--danger",
    "--orange",
    "--violet",
    "--blue",
    "--on-image",
  ]);
  for (const name of root().keys())
    if (name.startsWith("--stage-") || name.startsWith("--essential-colour-") || name.startsWith("--avatar-") || name.startsWith("--medal-")) independent.add(name);
  for (const [name, value] of root()) {
    if (isColourLiteral(value) && !independent.has(name))
      assert.ok(dark().has(name), `${name} has no dark value`);
  }
  for (const name of ["--shadow-1", "--shadow-2", "--shadow-3"])
    assert.ok(dark().has(name), name);
  for (const name of dark().keys())
    assert.ok(root().has(name), `${name} has no light value`);
});

test("tokens.css avoids names that would repaint existing screens", () => {
  // Used today with fallbacks or only in a local scope: see the comment at the top of tokens.css.
  for (const name of [
    "--surface",
    "--surface-sunken",
    "--surface-alt",
    "--quiz-correct",
    "--quiz-incorrect",
    "--border",
    "--accent",
    "--accent-soft",
    "--text",
    "--text-muted",
    "--text-secondary",
  ]) {
    assert.equal(root().has(name), false, name);
    assert.equal(dark().has(name), false, name);
  }
});

test("--skill-* variables match skill-appearance.ts exactly", () => {
  const ids = Object.keys(skills) as SkillId[];
  assert.deepEqual([...ids].sort(), [
    "grammar",
    "listening",
    "reading",
    "speaking",
    "vocabulary",
    "writing",
  ]);
  const inCss = [...root().keys()]
    .filter((name) => name.startsWith("--skill-"))
    .sort();
  assert.deepEqual(inCss, ids.map((id) => `--skill-${id}`).sort());
  for (const id of ids) {
    assert.equal(root().get(`--skill-${id}`), skills[id].colour, id);
    assert.equal(dark().get(`--skill-${id}`), skills[id].colourDark, id);
    assert.equal(skillColors[id], `var(--skill-${id})`, id);
    assert.equal(skills[id].id, id);
    assert.ok(skills[id].label && skills[id].shortLabel, id);
    assert.ok(skillIcons[id], id);
  }
  assert.deepEqual(
    readSkillTones(read("src/lib/skill-appearance.ts")).sort(),
    ids.flatMap((id) => [skills[id].colour, skills[id].colourDark]).sort(),
  );
  for (const id of ids) {
    assert.ok(readSkillHex(read("src/lib/skill-appearance.ts")).has(skills[id].colour));
    assert.ok(!["Oral", "Écrit"].includes(skills[id].shortLabel), id);
  }
});

test("new shared components and samples take type and corners from tokens", () => {
  const legacy = ["ChoiceCards", "VisualOptions"];
  const files = [
    ...fs
      .readdirSync("src/components/ui")
      .filter((name) => name.endsWith(".module.css"))
      .filter((name) => !legacy.some((old) => name.startsWith(old)))
      .map((name) => `src/components/ui/${name}`),
    "src/components/settings/FrostSetting.module.css",
    "src/app/design/_samples/samples.module.css",
    "src/app/design/competences/competences.module.css",
    "src/app/design/landing/landing.module.css",
    "src/app/design/shell/shell.module.css",
    "src/app/design/quiz/quiz.module.css",
    "src/components/quiz-system/QuizShell.module.css",
    "src/components/quiz-system/ChoiceQuestion.module.css",
    "src/components/quiz-system/QuizResults.module.css",
    "src/components/quiz-system/QuizShell.module.css",
    "src/components/exams/ExamPlayer.module.css",
    "src/components/writing/WritingPaper.module.css",
    "src/app/design/exam-players/exam-players.module.css",
    ...fs
      .readdirSync("src/components/competence")
      .filter((name) => name.endsWith(".module.css"))
      .map((name) => `src/components/competence/${name}`),
  ];
  assert.ok(files.length > 10);
  for (const file of files) {
    const css = read(file);
    assert.doesNotMatch(css, /font-size:\s*\d/, file);
    assert.doesNotMatch(css, /border-radius:\s*[1-9]/, file);
    // The user's decision: the app's Inter everywhere on new screens, with no serif.
    assert.doesNotMatch(css, /--serif|font-family/, file);
  }
});

test("--on-skill reads on every solid competence fill, in both themes", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
      const c = parseInt(full.slice(at, at + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [high, low] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  for (const id of Object.keys(skills) as SkillId[]) {
    assert.ok(ratio(skills[id].colour, root().get("--on-skill")!) >= 4.5, id);
    assert.ok(ratio(skills[id].colourDark, dark().get("--on-skill")!) >= 4.5, id);
  }
});

test("soft green means a right answer, so only right-answer styles may read it", () => {
  const readers: string[] = [];
  const walk = (folder: string) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name).replaceAll("\\", "/");
      if (entry.isDirectory()) walk(full);
      else if (/\.(css|tsx?)$/.test(entry.name) && read(full).includes("--state-correct"))
        readers.push(full);
    }
  };
  walk("src");
  // Add a file here only when it shows a right answer.
  assert.deepEqual(readers.sort(), [
    // The activities redesign sample: right answers in its correction (11 Dec 2026).
    "src/app/design/atelier/page.module.css",
    // The dictation and retelling sample: right words and facts in its correction (21 Dec 2026).
    "src/app/design/ecoute/page.module.css",
    "src/components/answer-analysis/AnswerAnalysis.module.css",
    "src/components/answer-analysis/ResultsChart.module.css",
    "src/components/atelier/Atelier.module.css",
    // The corrected words in the learner's own text (21 Dec 2026).
    "src/components/atelier/MarkedText.module.css",
    // The right words put in the message, in Réparer mon texte (21 Dec 2026).
    "src/components/atelier/RepairCard.module.css",
    // The redesigned workshop: its path, its marking and its results (23 Dec 2026).
    "src/components/atelier/WorkshopPath.module.css",
    "src/components/atelier/WorkshopQuestion.module.css",
    "src/components/atelier/WorkshopScreens.module.css",
    // 12.17: a Daily French reply marked natural (the conversation's right answer).
    "src/components/daily-french/ConversationScene.module.css",
    // 13.7: an exam's right picture and the right answer's letter in its correction.
    "src/components/exams/ExamPlayer.module.css",
    // Where the answer was said, marked on the recording once it is corrected.
    "src/components/flashcards/ListeningScene.module.css",
    // The words of a reading that prove a right answer (23 Dec 2026).
    "src/components/flashcards/ReadingDesk.module.css",
    // Speaking: the way that is well said and the expression found again (24 Dec 2026).
    "src/components/flashcards/speaking/Prompter.module.css",
    "src/components/flashcards/speaking/Speaking.module.css",
    // The Défi's right pairs and sentence (8 Dec 2026).
    "src/components/game/serie/DefiGame.module.css",
    // Its exercises: the right answer, a right pair, a question answered right (25 Dec 2026).
    "src/components/grammar-lab/guide/Exercises.module.css",
    // A grammar lesson: the right option, the right sentence beside the mistake (25 Dec 2026).
    "src/components/grammar-lab/guide/Guide.module.css",
    // The Aide scenes show a right answer being found (16 Dec 2026).
    "src/components/help/scenes/scenes.module.css",
    "src/components/help/scenes/skills.module.css",
    "src/components/help/scenes/spaces.module.css",
    // « Mes erreurs »: the right answer beside the learner's, and a question put right (22 Dec 2026).
    "src/components/mistakes/Mistakes.module.css",
    "src/components/quiz-system/FormatQuestion.module.css",
    "src/components/quiz-system/QuizResults.module.css",
    // The path of questions marks each right one (22 Dec 2026).
    "src/components/quiz-system/QuizShell.module.css",
    // The wide card's corrections: the tick on the right answer (23 Dec 2026).
    "src/components/quiz-system/StageBody.module.css",
    // The tutor's word order and matching pairs, once right.
    "src/components/tutor/parts/parts.module.css",
    "src/components/ui/AnswerRow.module.css",
    "src/components/ui/Badge.module.css",
    // A piece of the ring for each question answered right (24 Dec 2026).
    "src/components/ui/PieceRing.module.css",
    // The word card: a sentence mended in place, the right answer of its question.
    "src/components/vocabulary/words/FichePages.module.css",
    // An example copied without a mistake (21 Dec 2026).
    "src/styles/tokens.css",
  ]);
});

test("tokens and materials are imported once, from the root layout", () => {
  const importing: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (
        /\.(css|tsx?)$/.test(entry.name) &&
        /import\s+["'][^"']*styles\/(tokens|materials)\.css/.test(read(full))
      )
        importing.push(full.replaceAll("\\", "/"));
    }
  };
  walk("src");
  assert.deepEqual(importing, ["src/app/layout.tsx"]);
  const layout = read("src/app/layout.tsx");
  assert.equal(layout.match(/styles\/tokens\.css/g)?.length, 1);
  assert.equal(layout.match(/styles\/materials\.css/g)?.length, 1);
  assert.ok(
    layout.indexOf("styles/tokens.css") < layout.indexOf("./globals.css"),
  );
});

test("materials define the three levels with fallbacks and a minimum fill", () => {
  const css = read("src/styles/materials.css");
  for (const name of [
    ".material-surface",
    ".material-frost",
    ".material-liquid",
  ])
    assert.ok(css.includes(name), name);
  assert.match(css, /--frost:\s*[\d.]+/);
  assert.match(css, /--material-text-fill-min:\s*\d+%/);
  assert.match(css, /max\(\s*var\(--material-fill-min\)/);
  const ast = postcss.parse(css);
  const solid = (atRule: string, params: RegExp) => {
    let found = false;
    ast.walkAtRules(atRule, (rule) => {
      if (params.test(rule.params))
        rule.walkDecls(
          "background",
          (decl) => void (found = decl.value === "var(--surface-card)"),
        );
    });
    assert.ok(found, `${atRule} ${params}`);
  };
  solid("supports", /^not /);
  solid("media", /prefers-reduced-transparency:\s*reduce/);
});

test("the AI icon is Sparkles and lucide-react is pinned in both package files", () => {
  assert.equal(icons.AiIcon.displayName, "Sparkles");
  assert.equal(icons.TutorNavIcon.displayName, "BotMessageSquare");
  const pkg = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  assert.match(pkg.dependencies["lucide-react"], /^\d+\.\d+\.\d+$/);
  assert.equal(
    lock.packages[""].dependencies["lucide-react"],
    pkg.dependencies["lucide-react"],
  );
  assert.equal(
    lock.packages["node_modules/lucide-react"].version,
    pkg.dependencies["lucide-react"],
  );
});

test("check-design self-test proves each rule fires", () => {
  const out = execFileSync(
    process.execPath,
    ["scripts/check-design.mjs", "--self-test"],
    { encoding: "utf8" },
  );
  assert.match(out, /all 8 rules fire/);
});

test("check-design ratchet on the real tree: over baseline fails, --update only lowers, --init refuses", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "design-baseline-"));
  const file = path.join(dir, "baseline.json");
  const run = (...args: string[]) =>
    spawnSync(
      process.execPath,
      ["scripts/check-design.mjs", "--baseline", file, ...args],
      { encoding: "utf8" },
    );
  try {
    // Built from today's scan, so this does not depend on the committed baseline's counts.
    const { counts } = scanTree() as unknown as {
      counts: Record<string, Record<string, number>>;
    };
    // Any category that still counts a file (14.2 took raw-button to zero).
    const rule = Object.keys(counts).find((name) => Object.values(counts[name]).some((n) => n > 0));
    if (!rule) {
      // 14.2a: every category is at zero outside the system's own files. The baseline holds nothing,
      // so the ratchet passes, --update drops a stale entry, and --init still refuses.
      fs.writeFileSync(file, JSON.stringify(counts));
      assert.equal(run().status, 0);
      const stale = JSON.parse(JSON.stringify(counts));
      stale["colour-literal"]["src/app/globals.css"] = 5;
      fs.writeFileSync(file, JSON.stringify(stale));
      assert.equal(run("--update").status, 0);
      assert.equal(JSON.parse(read(file))["colour-literal"]["src/app/globals.css"], undefined);
      assert.equal(run("--init").status, 1);
      return;
    }
    const fileWithButtons = Object.keys(counts[rule]).find((name) => counts[rule][name] > 0)!;
    const count = counts[rule][fileWithButtons];
    fs.writeFileSync(file, JSON.stringify(counts));
    assert.equal(run().status, 0);

    // A count one below reality, and a file missing from the baseline, both fail.
    const lower = JSON.parse(JSON.stringify(counts));
    lower[rule][fileWithButtons] = count - 1;
    fs.writeFileSync(file, JSON.stringify(lower));
    const failed = run();
    assert.equal(failed.status, 1);
    assert.ok(failed.stderr.includes(fileWithButtons));
    const missing = JSON.parse(JSON.stringify(counts));
    delete missing[rule][fileWithButtons];
    fs.writeFileSync(file, JSON.stringify(missing));
    assert.equal(run().status, 1);

    // --update does not raise that count or admit the file.
    assert.equal(run("--update").status, 1);
    assert.equal(
      JSON.parse(read(file))[rule][fileWithButtons],
      undefined,
    );

    // --update lowers a count that is too generous.
    const generous = JSON.parse(JSON.stringify(counts));
    generous[rule][fileWithButtons] = count + 5;
    fs.writeFileSync(file, JSON.stringify(generous));
    assert.equal(run("--update").status, 0);
    assert.equal(JSON.parse(read(file))[rule][fileWithButtons], count);

    assert.equal(run("--init").status, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("icon sizes in icons.ts equal the --icon-* tokens, and the spacing scale steps by 4", async () => {
  const { iconSize } = await import("../src/components/ui/icons");
  const css = read("src/styles/tokens.css");
  for (const [name, px] of Object.entries(iconSize))
    assert.match(css, new RegExp(`--icon-${name}: ${px}px;`), name);
  assert.match(css, /--space-1:\s*4px;/);
  assert.match(css, /--space-2:\s*8px;/);
});

test("competence text reads at 4.5:1 on the card and on its tint, in both themes", () => {
  const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const lum = (rgb: number[]) => {
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: number[], b: number[]) => {
    const [high, low] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  const tintShare = Number(root().get("--tint-share")!.replace("%", "")) / 100;
  for (const [theme, card, key] of [
    ["light", root().get("--surface-card")!, "colour"],
    ["dark", dark().get("--surface-card")!, "colourDark"],
  ] as const) {
    const cardRgb = channels(card.length === 4 ? `#${[...card.slice(1)].map((c) => c + c).join("")}` : card);
    for (const id of Object.keys(skills) as SkillId[]) {
      const tone = channels(skills[id][key]);
      const tint = tone.map((v, i) => v * tintShare + cardRgb[i] * (1 - tintShare));
      assert.ok(ratio(tone, cardRgb) >= 4.5, `${id} on card, ${theme}`);
      assert.ok(ratio(tone, tint) >= 4.5, `${id} on tint, ${theme}`);
    }
  }
});

test("the badge metals are one small family that looks the same in both themes", () => {
  // Bronze, silver and gold are metals, not theme colours (8 Dec 2026): light, body and deep.
  const medals = [...root()].filter(([name, value]) => name.startsWith("--medal-") && isColourLiteral(value));
  assert.ok(medals.length > 0 && medals.length <= 12, `${medals.length} medal colours`);
});
