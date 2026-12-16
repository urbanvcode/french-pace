// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { isolatedTestEnvironment } from "../../scripts/test-environment.mjs";
import { isTestProcess } from "./test-guard";

/**
 * An installed copy keeps everything the learner owns (database, audio, settings, logs) in its own
 * folder, apart from the program files, so an update can replace the program and keep the data.
 * The launcher sets FRENCHPREP_DATA_DIR; a source checkout leaves it unset and uses `data/`.
 */
export function installedDataDir(): string | null {
  const dir = process.env.FRENCHPREP_DATA_DIR?.trim();
  return dir && !isTestProcess() ? path.resolve(dir) : null;
}

/** Writable application data; tests are redirected into their isolated root. */
export function dataPath(...parts: string[]) {
  if (isTestProcess())
    return path.join(isolatedTestEnvironment().root, "data", ...parts);
  const installed = installedDataDir();
  return installed
    ? path.join(installed, ...parts)
    : path.join(process.cwd(), "data", ...parts);
}

/** Local settings file holding API keys; tests get their own copy location. */
export function localEnvPath() {
  if (isTestProcess())
    return path.join(isolatedTestEnvironment().root, ".env.local");
  return path.join(installedDataDir() ?? process.cwd(), ".env.local");
}

/**
 * Path inside the app folder to the large model and Python environment
 * folders under `data/` (they may be Windows junctions in a branch folder).
 * The Turbopack ignore comment stops `next build` from treating the path as
 * an asset to bundle, which panics when it follows those links. Keep every
 * `data/models` and `data/venvs` path behind this helper. In an installed
 * copy, those folders live in the data folder instead.
 */
export function appPath(...parts: string[]) {
  const joined = path.join(...parts);
  const installed = installedDataDir();
  if (installed && /^data([\\/]|$)/.test(joined))
    return path.join(installed, joined.slice(5));
  return path.join(/* turbopackIgnore: true */ process.cwd(), ...parts);
}
