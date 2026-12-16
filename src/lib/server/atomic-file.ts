// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const RETRYABLE = new Set(["EPERM", "EACCES", "EBUSY"]);

type Rename = (from: string, to: string) => Promise<void>;
type Options = {
  /** File mode for the saved file, such as 0o600 for secrets. */
  mode?: number;
  encoding?: BufferEncoding;
  /** Create the folder first. Default true. */
  makeDirectory?: boolean;
  /** For tests: replaces the real rename. */
  renameFile?: Rename;
  /** For tests: replaces the pause between tries. */
  pause?: (ms: number) => Promise<void>;
};

/** Windows refuses to replace a file while anything has it open, such as a page poll
 * reading it. Those reads are short, so a save waits for them to finish instead of failing. */
export async function replaceFile(
  temporary: string,
  file: string,
  options: Pick<Options, "renameFile" | "pause"> = {},
) {
  const move = options.renameFile ?? rename;
  const pause =
    options.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 1; ; attempt++) {
    try {
      return await move(temporary, file);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? "";
      if (attempt >= 20 || !RETRYABLE.has(code)) throw error;
      await pause(attempt * 10);
    }
  }
}

/** Saves a file by writing a temporary neighbour and replacing the target, so a reader
 * never sees half a file. Removes the temporary file whatever happens. */
export async function writeFileAtomic(
  file: string,
  content: string | Buffer,
  options: Options = {},
) {
  if (options.makeDirectory !== false)
    await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, {
      ...(options.mode === undefined ? {} : { mode: options.mode }),
      ...(options.encoding ? { encoding: options.encoding } : {}),
    });
    await replaceFile(temporary, file, options);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}
