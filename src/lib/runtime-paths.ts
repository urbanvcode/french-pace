import path from "node:path";
import { isolatedTestEnvironment } from "../../scripts/test-environment.mjs";
import { isTestProcess } from "./test-guard";

/** Writable application data; tests are redirected into their isolated root. */
export function dataPath(...parts: string[]) {
  const root = isTestProcess() ? isolatedTestEnvironment().root : process.cwd();
  return path.join(root, "data", ...parts);
}

/** Local settings file holding API keys; tests get their own copy location. */
export function localEnvPath() {
  return isTestProcess()
    ? path.join(isolatedTestEnvironment().root, ".env.local")
    : path.join(process.cwd(), ".env.local");
}

/**
 * Path inside the app folder to the large model and Python environment
 * folders under `data/` (they may be Windows junctions in a branch folder).
 * The Turbopack ignore comment stops `next build` from treating the path as
 * an asset to bundle, which panics when it follows those links. Keep every
 * `data/models` and `data/venvs` path behind this helper.
 */
export function appPath(...parts: string[]) {
  return path.join(/* turbopackIgnore: true */ process.cwd(), ...parts);
}
