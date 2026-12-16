// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { writeFileAtomic } from "./atomic-file";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { localEnvPath } from "@/lib/runtime-paths";

const envFile = localEnvPath();
let edits = Promise.resolve();
export async function localEnvironment(file = envFile) {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  }
}
export function environmentValue(text: string, name: string) {
  const match = text.match(new RegExp(`^${name}=(.*)$`, "m"));
  if (!match) return undefined;
  return match[1].trim().replace(/^(["'])(.*)\1$/, "$2");
}
export async function localApiKey(name: string) {
  // Read saved changes on every request: no server restart, no stale process.env key.
  return (
    environmentValue(await localEnvironment(), name) ?? process.env[name] ?? ""
  );
}
export async function editLocalEnvironment(
  values: Record<string, string | null>,
  file = envFile,
) {
  const edit = edits
    .catch(() => {})
    .then(async () => {
      let text = await localEnvironment(file);
      for (const [name, value] of Object.entries(values)) {
        if (!/^[A-Z][A-Z0-9_]*$/.test(name))
          throw new Error("Invalid configuration name.");
        const pattern = new RegExp(`^${name}=.*(?:\\r?\\n|$)`, "gm");
        // Empty assignment masks a key inherited from the process until its next restart.
        const line = `${name}=${(value ?? "").replace(/[\r\n]/g, "").trim()}\n`;
        text = pattern.test(text)
          ? text.replace(pattern, () => line)
          : `${text.trimEnd()}${text.trim() ? "\n" : ""}${line}`;
      }
      await writeFileAtomic(file, text, {
        encoding: "utf8",
        mode: 0o600,
        makeDirectory: false,
      });
    });
  edits = edit;
  return edit;
}
