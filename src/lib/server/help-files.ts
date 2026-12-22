// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readNews, readNotices } from "@/lib/notices";

/** A file shipped beside the app. Missing, the page simply leaves out what it would have said. */
const read = (name: string) => readFile(path.join(/* turbopackIgnore: true */ process.cwd(), name), "utf8").catch(() => "");

export const helpNews = async () => readNews(await read("CHANGELOG.md"));
export const helpNotices = async () => readNotices(await read("THIRD-PARTY-NOTICES.md"));
