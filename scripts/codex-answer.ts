// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readCodexEvents } from "../src/lib/generation/providers/codex-cli";

/** The final answer in `codex exec --json` output, for the spikes that run the CLI themselves.
 * The app reads the same events through its provider. */
export function codexAnswer(stdout: string) {
  const events = readCodexEvents();
  for (const line of stdout.split(/\r?\n/u).filter(Boolean)) events.line(line);
  const { answer, completed, failed, issue, malformed } = events.state;
  if (malformed) throw new Error("Codex output was not readable.");
  if (failed || (issue && !(completed && answer)))
    throw new Error(`Codex could not complete the request: ${issue.slice(0, 300)}`);
  if (!answer) throw new Error("Codex returned no final answer.");
  return answer;
}
