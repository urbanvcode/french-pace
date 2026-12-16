// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * « Signaler un problème »: a report a learner reads before sending, then opens as a GitHub issue.
 * Pure functions, shared by the server (which gathers the facts) and the tests.
 *
 * Privacy first: keys, tokens, emails and folder paths are removed from everything, and the
 * learner's own texts (answers, writing, prompts) are never gathered in the first place.
 */

export const PROBLEM_REPOSITORY = "urbanvcode/french-prep-backup";

/** GitHub rejects very long issue links; past this the body is shortened and copied instead. */
export const MAX_ISSUE_URL = 7500;

const SECRET_PATTERNS: [RegExp, string][] = [
  [/sk-ant-[A-Za-z0-9_-]{10,}/g, "[key removed]"],
  [/sk-(?:proj-|or-v1-)?[A-Za-z0-9_-]{16,}/g, "[key removed]"],
  [/AIza[0-9A-Za-z_-]{20,}/g, "[key removed]"],
  [/\bsk_[a-f0-9]{24,}/g, "[key removed]"],
  [
    /\b(?:xi-api-key|api[-_]?key|authorization|token|secret|password)\b(["'\s:=]+)(?:Bearer\s+)?[^\s"',;]{6,}/gi,
    "$1[removed]",
  ],
  [/\bBearer\s+[A-Za-z0-9._~+/-]{10,}=*/g, "Bearer [removed]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email removed]"],
];

/**
 * Removes keys, tokens, e-mail addresses and the folder part of paths. A path keeps only its last
 * two parts (« …\src\lib\db.ts » → « …/lib/db.ts »), enough to find the code, nothing about the person.
 */
export function redact(text: string): string {
  let out = text;
  for (const [pattern, replacement] of SECRET_PATTERNS)
    out = out.replace(pattern, replacement);
  out = out.replace(
    /(?:[A-Za-z]:[\\/]|\\\\|\/(?:Users|home|mnt|var|private|tmp|opt)\/)[^\s"'`()<>|]*[\\/]([^\s"'`()<>|\\/]+[\\/][^\s"'`()<>|\\/]+)/g,
    "…/$1",
  );
  return out.replace(/\\/g, "/");
}

export type ProblemEntry = {
  at: string;
  /** page: the browser; server: an API route; generation: a failed AI job. */
  kind: "page" | "server" | "generation";
  where: string;
  message: string;
  code?: string;
  details?: string;
  /** The failure the learner pressed « report » on: it leads the report and names it. */
  reported?: boolean;
};

export type ProblemFacts = {
  version: string;
  install: "installed" | "source";
  platform: string;
  node: string;
  ai: string[];
  voices: string[];
  entries: ProblemEntry[];
};

export function issueTitle(facts: ProblemFacts, focus?: ProblemEntry): string {
  const lead = focus ?? facts.entries[0];
  const what = lead
    ? `${lead.kind === "generation" ? "Generation" : lead.kind === "page" ? "Page" : "Server"}: ${lead.where}`
    : "Problem report";
  return redact(`[${facts.version}] ${what}`).slice(0, 120);
}

/** The issue text, in the order a maintainer reads it. `note` is what the learner wrote. */
export function issueBody(facts: ProblemFacts, note = ""): string {
  const lines = [
    "### What happened",
    note.trim() ? redact(note.trim()) : "_(Describe what you were doing.)_",
    "",
    "### Environment",
    `- Version: ${facts.version}`,
    `- Install: ${facts.install === "installed" ? "installer or zip" : "source"}`,
    `- System: ${facts.platform} · Node ${facts.node}`,
    `- AI connected: ${facts.ai.join(", ") || "none"}`,
    `- Voices: ${facts.voices.join(", ") || "default"}`,
    "",
    `### Recent errors (${facts.entries.length})`,
  ];
  if (!facts.entries.length) lines.push("No errors recorded.");
  for (const entry of facts.entries) {
    lines.push(
      "",
      `**${entry.kind} · ${entry.where}** · ${entry.at}${entry.code ? ` · \`${entry.code}\`` : ""}`,
      "```",
      redact(entry.message).slice(0, 600),
      ...(entry.details ? [redact(entry.details).slice(0, 1200)] : []),
      "```",
    );
  }
  lines.push(
    "",
    "_Made by FrenchPrep's « Report a problem ». Keys, emails, folders and personal texts removed._",
  );
  return lines.join("\n");
}

/** A link that opens a prefilled issue. A body too long for a link is cut, and says so. */
export function issueUrl(title: string, body: string, labels: string[] = []) {
  const base = `https://github.com/${PROBLEM_REPOSITORY}/issues/new`;
  const make = (text: string) => {
    const params = new URLSearchParams({ title, body: text });
    if (labels.length) params.set("labels", labels.join(","));
    return `${base}?${params.toString()}`;
  };
  let url = make(body);
  if (url.length <= MAX_ISSUE_URL) return { url, shortened: false };
  const note =
    "\n\n_The full report was too long for the link: paste it here (it was copied)._";
  let cut = body.length;
  while (cut > 200) {
    cut = Math.floor(cut * 0.8);
    url = make(body.slice(0, cut) + note);
    if (url.length <= MAX_ISSUE_URL) break;
  }
  return { url, shortened: true };
}
