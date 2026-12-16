// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PROBLEM_REPOSITORY } from "./problem-report";

/** Aide's and Profil's « Suggest an idea »: GitHub's idea form, with the version already filled in. */
export function ideaUrl(version: string) {
  const params = new URLSearchParams({
    template: "idea.yml",
    version: version.replace("+", "."),
  });
  return `https://github.com/${PROBLEM_REPOSITORY}/issues/new?${params.toString()}`;
}
