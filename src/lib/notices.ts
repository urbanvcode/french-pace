// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** THIRD-PARTY-NOTICES.md, cut into its sections: words to read, and rows to look through. */
export type Notice = { title: string; text: string[]; rows: string[][] };

export function readNotices(file: string): Notice[] {
  return file
    .replace(/\r/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/^## /m)
    .slice(1)
    .map((part) => {
      const [title, ...lines] = part.split("\n");
      const table = lines.filter((line) => line.startsWith("|"));
      const rows = table.slice(2).map((line) => line.slice(1, -1).split(" | ").map((cell) => cell.replace(/^\||\|$/g, "").trim()));
      const text = lines.filter((line) => line.trim() && !line.startsWith("|")).map((line) => line.replace(/^- /, "").trim());
      return { title: title.trim(), text, rows };
    });
}

/** The newest changelog entry in a few words: the bold phrases that open its lines. */
export function readNews(file: string): string[] {
  const entry = file.replace(/\r/g, "").split(/^## /m)[1] ?? "";
  return [...entry.matchAll(/\*\*(.+?)\*\*/g)].map((found) => found[1].replace(/[:.,]$/, "")).filter((text) => text.length > 24).slice(0, 4);
}
