// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LucideIcon } from "lucide-react";
import type { GrammarCategory } from "@/lib/grammar-topics";
import {
  AgreementIcon,
  AgreementLinkIcon,
  DeterminerIcon,
  MoodIcon,
  NotionIcon,
  PrepositionIcon,
  PronounIcon,
  SentenceIcon,
  TenseIcon,
  VerbConstructionIcon,
} from "@/components/ui/icons";

/** What a grammar category is about, as one icon (12.11): the catalogue's chips, my lessons' rows. */
export const grammarCategoryIcons: Record<GrammarCategory, LucideIcon> = {
  temps: TenseIcon,
  modes: MoodIcon,
  verbes: VerbConstructionIcon,
  pronoms: PronounIcon,
  accords: AgreementIcon,
  phrases: SentenceIcon,
};

/** What one notion is about (its grammar type), as one icon, for the notion's own row. */
const typeIcons: Record<string, LucideIcon> = {
  tense: TenseIcon,
  mood: MoodIcon,
  verb: VerbConstructionIcon,
  pronoun: PronounIcon,
  structure: SentenceIcon,
  determiner: DeterminerIcon,
  agreement: AgreementLinkIcon,
  preposition: PrepositionIcon,
  other: NotionIcon,
};

export function grammarTypeIcon(type: string): LucideIcon {
  return typeIcons[type] || NotionIcon;
}
