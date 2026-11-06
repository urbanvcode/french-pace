import {
  BookOpen,
  Compass,
  GraduationCap,
  Headphones,
  Languages,
  Layers,
  LayoutGrid,
  List,
  ListChecks,
  MessageCircle,
  Mic,
  Newspaper,
  PenLine,
  SpellCheck,
} from "lucide-react";
import { skillColors } from "@/lib/skill-appearance";
import { toneColour } from "@/lib/tone-appearance";
export const categoryAppearance = {
  all: { icon: LayoutGrid, color: toneColour("slate") },
  word: { icon: Languages, color: skillColors.vocabulary },
  grammar: { icon: SpellCheck, color: skillColors.grammar },
  activity: { icon: ListChecks, color: toneColour("sky") },
  series: { icon: Layers, color: toneColour("sand") },
  list: { icon: List, color: toneColour("sand") },
  lesson: { icon: BookOpen, color: "var(--action-tone)" },
  conversation: { icon: MessageCircle, color: skillColors["daily-french"] },
  news: { icon: Newspaper, color: toneColour("orchid") },
  navigation: { icon: Compass, color: toneColour("slate") },
};
export const skillAppearance = {
  listening: { icon: Headphones, color: skillColors.listening },
  reading: { icon: BookOpen, color: skillColors.reading },
  writing: { icon: PenLine, color: skillColors.writing },
  speaking: { icon: Mic, color: skillColors.speaking },
  grammar: { icon: GraduationCap, color: skillColors.grammar },
  vocabulary: { icon: Languages, color: skillColors.vocabulary },
};
