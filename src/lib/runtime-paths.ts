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
