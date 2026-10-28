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
export const categoryAppearance = {
  all: { icon: LayoutGrid, color: "#7c8793" },
  word: { icon: Languages, color: skillColors.vocabulary },
  grammar: { icon: SpellCheck, color: skillColors.grammar },
  activity: { icon: ListChecks, color: "#6683a5" },
  series: { icon: Layers, color: "#b58644" },
  list: { icon: List, color: "#b58644" },
  lesson: { icon: BookOpen, color: skillColors.reading },
  conversation: { icon: MessageCircle, color: skillColors["daily-french"] },
  news: { icon: Newspaper, color: "#ac738f" },
  navigation: { icon: Compass, color: "#7c8793" },
};
export const skillAppearance = {
  listening: { icon: Headphones, color: skillColors.listening },
  reading: { icon: BookOpen, color: skillColors.reading },
  writing: { icon: PenLine, color: skillColors.writing },
  speaking: { icon: Mic, color: skillColors.speaking },
  grammar: { icon: GraduationCap, color: skillColors.grammar },
  vocabulary: { icon: Languages, color: skillColors.vocabulary },
};
