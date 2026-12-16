// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** The live eval's cells: one real generation for skill × mode × level × provider. */
export const evalSkills = ["listening", "reading", "writing", "speaking"] as const;
export const evalModes = ["custom", "planned", "new-version", "link"] as const;
export const evalLevels = ["A2", "B1", "B2", "C1"] as const;
export type EvalSkill = (typeof evalSkills)[number];
export type EvalMode = (typeof evalModes)[number];
export type EvalLevel = (typeof evalLevels)[number];

export type EvalCell = {
  id: string;
  skill: EvalSkill;
  mode: EvalMode;
  level: EvalLevel;
  provider: string;
};

export type EvalOptions = {
  skills: EvalSkill[];
  modes: EvalMode[];
  levels: EvalLevel[];
  providers: string[];
  maxCells: number;
  maxCalls: number;
  cellTimeoutMinutes: number;
  dryRun: boolean;
};

/** A real run spends the learner's quota, so the default is one cell. */
export const defaultEvalOptions: EvalOptions = {
  skills: [...evalSkills],
  modes: [...evalModes],
  levels: [...evalLevels],
  providers: ["codex-cli"],
  maxCells: 1,
  maxCalls: 30,
  cellTimeoutMinutes: 20,
  dryRun: false,
};

function listOf<T extends string>(
  flag: string,
  value: string,
  allowed: readonly T[],
) {
  const items = value.split(",").map((item) => item.trim()).filter(Boolean);
  const unknown = items.filter((item) => !allowed.includes(item as T));
  if (!items.length || unknown.length)
    throw new Error(
      `${flag} accepts ${allowed.join(", ")}; received ${unknown.join(", ") || "nothing"}.`,
    );
  return items as T[];
}

function positive(flag: string, value: string) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1)
    throw new Error(`${flag} must be a positive whole number.`);
  return number;
}

export function parseEvalArgs(argv: string[]): EvalOptions {
  const options: EvalOptions = {
    ...defaultEvalOptions,
    providers: [...defaultEvalOptions.providers],
  };
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === "--dry-run") {
      options.dryRun = true;
      continue;
    }
    const value = argv[++index];
    if (value === undefined) throw new Error(`${flag} needs a value.`);
    if (flag === "--skills") options.skills = listOf(flag, value, evalSkills);
    else if (flag === "--modes") options.modes = listOf(flag, value, evalModes);
    else if (flag === "--levels") options.levels = listOf(flag, value, evalLevels);
    else if (flag === "--providers")
      options.providers = value.split(",").map((item) => item.trim()).filter(Boolean);
    else if (flag === "--max-cells") options.maxCells = positive(flag, value);
    else if (flag === "--max-calls") options.maxCalls = positive(flag, value);
    else if (flag === "--cell-timeout-minutes")
      options.cellTimeoutMinutes = positive(flag, value);
    else throw new Error(`Unknown option ${flag}.`);
  }
  return options;
}

/** Link lessons produce listening and reading lessons only. */
export function buildEvalCells(
  options: Pick<EvalOptions, "skills" | "modes" | "levels" | "providers">,
): EvalCell[] {
  return options.providers.flatMap((provider) =>
    options.skills.flatMap((skill) =>
      options.modes
        .filter((mode) => mode !== "link" || skill === "listening" || skill === "reading")
        .flatMap((mode) =>
          options.levels.map((level) => ({
            id: `${provider}/${skill}/${mode}/${level}`,
            skill,
            mode,
            level,
            provider,
          })),
        ),
    ),
  );
}

/** Pick cells spread evenly over the matrix, so a small budget doesn't test a
 * single skill. The same options always give the same cells. */
export function selectEvalCells(cells: EvalCell[], maxCells: number) {
  if (cells.length <= maxCells) return cells;
  return Array.from(
    { length: maxCells },
    (_, index) => cells[Math.floor((index * cells.length) / maxCells)],
  );
}
