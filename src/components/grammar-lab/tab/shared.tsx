// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import TooltipButton from "@/components/ui/TooltipButton";
import { CloseIcon, SearchIcon, iconSize } from "@/components/ui/icons";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { NOTION_EXAMPLES, NOTION_NAMES } from "@/lib/grammar-lab/notions";
import { GRAMMAR_CATEGORIES, normalizeTopicText, type GrammarTopic } from "@/lib/grammar-topics";
import type { GrammarHome } from "@/lib/server/grammar-home";
import s from "./Grammar.module.css";

export type SavedLesson = GrammarHome["lessons"][number];
/** What the window is open on: a notion of the catalogue, or a question of one's own. */
export type Shown = { topic?: GrammarTopic; subject?: string; level?: string };
export const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
/** French keeps « ? », « : » and its quotation marks on the line of the word they belong to. */
export const tight = (text: string) => text.replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
export const nameOf = (topic: GrammarTopic) => tight(NOTION_NAMES[topic.id] ?? topic.title);
export const familyOf = (id: string) => GRAMMAR_CATEGORIES.find((family) => family.id === id);
export const plain = (text: string) => normalizeTopicText(text).trim();
export const dateText = (key: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", options).format(new Date(key.length > 10 ? key : `${key}T12:00:00`));
/** A lesson's own id, without the shelf's « studio: ». */
export const studioId = (id: string) => id.replace(/^studio:/, "");
export const lessonHref = (item: Pick<LabHistoryItem, "id" | "format"> | SavedLesson) => (item.format === "original" ? `/grammar/${encodeURIComponent(item.id)}` : item.format === "lab" ? `/grammar-lab/${item.id}` : `/grammar?lesson=${encodeURIComponent(studioId(item.id))}`);

/** A notion's sentence, with what it teaches lit. */
export const Example = ({ id }: { id: string }) => <span lang="fr">{(NOTION_EXAMPLES[id] ?? "").split("*").map((part, at) => (at % 2 ? <mark key={at} data-short={!part.includes(" ") || undefined}>{part}</mark> : part))}</span>;
export function Find({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (value: string) => void }) {
  return <label className={s.find}><SearchIcon {...lg} /><input type="text" role="searchbox" value={value} maxLength={300} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={label} />{value && <TooltipButton tooltip="Effacer" aria-label="Effacer la recherche" onClick={() => onChange("")}><CloseIcon {...md} /></TooltipButton>}</label>;
}
