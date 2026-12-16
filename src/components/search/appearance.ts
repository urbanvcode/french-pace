// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  ActivityListIcon,
  AllCategoriesIcon,
  ConstructionIcon,
  ConversationIcon,
  LessonIcon,
  ListIcon,
  NewsIcon,
  PlaceIcon,
  RevisionIcon,
  TranslateIcon,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { skillColors } from "@/lib/skill-appearance";
import { toneColour } from "@/lib/tone-appearance";
export const categoryAppearance = {
  all: { icon: AllCategoriesIcon, color: toneColour("slate") },
  word: { icon: TranslateIcon, color: skillColors.vocabulary },
  grammar: { icon: ConstructionIcon, color: skillColors.grammar },
  activity: { icon: ActivityListIcon, color: toneColour("sky") },
  series: { icon: RevisionIcon, color: toneColour("sand") },
  list: { icon: ListIcon, color: toneColour("sand") },
  lesson: { icon: LessonIcon, color: "var(--action-tone)" },
  conversation: { icon: ConversationIcon, color: skillColors["daily-french"] },
  news: { icon: NewsIcon, color: toneColour("orchid") },
  navigation: { icon: PlaceIcon, color: toneColour("slate") },
};
export const skillAppearance = {
  listening: { icon: skillIcons.listening, color: skillColors.listening },
  reading: { icon: skillIcons.reading, color: skillColors.reading },
  writing: { icon: skillIcons.writing, color: skillColors.writing },
  speaking: { icon: skillIcons.speaking, color: skillColors.speaking },
  grammar: { icon: skillIcons.grammar, color: skillColors.grammar },
  vocabulary: { icon: skillIcons.vocabulary, color: skillColors.vocabulary },
};
