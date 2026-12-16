// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { wordCount } from "@/lib/schemas";

/** Words against the task's limits, worked out by the app, never by the model. */
export function lengthStatus(
  text: string,
  min: number | null,
  max: number | null,
) {
  const count = wordCount(text);
  return {
    count,
    min,
    max,
    status:
      min !== null && count < min
        ? "short"
        : max !== null && count > max
          ? "long"
          : "within",
  };
}
