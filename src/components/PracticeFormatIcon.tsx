// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  Shuffle,
  ListChecks,
  Blocks,
  TextCursorInput,
  Eraser,
  ArrowRightLeft,
  Link2,
  Headphones,
  Languages,
  MessagesSquare,
  PenLine,
  BookOpen,
  Layers,
} from "lucide-react";
import { DurationIcon } from "@/components/ui/icons";
export default function PracticeFormatIcon({
  format,
  size = 17,
}: {
  format: string;
  size?: number;
}) {
  const icons: Record<string, typeof Shuffle> = {
    conversation_gaps: MessagesSquare,
    mixed: Shuffle,
    choice: ListChecks,
    blank: ListChecks,
    sentence_builder: Blocks,
    order: Blocks,
    typed_gap: TextCursorInput,
    fill_blank: TextCursorInput,
    typed: TextCursorInput,
    repair: Eraser,
    correction: Eraser,
    transform: ArrowRightLeft,
    transformation: ArrowRightLeft,
    matching: Link2,
    collocation: Link2,
    listen_repeat: Headphones,
    listen_build: Headphones,
    listening_gaps: Headphones,
    listen_order: Headphones,
    listen: Headphones,
    translation: Languages,
    dialogue: MessagesSquare,
    dialogue_choice: MessagesSquare,
    sentence: PenLine,
    saved: BookOpen,
    due: DurationIcon,
    set: Layers,
    theme: BookOpen,
    expression: MessagesSquare,
    connector: Link2,
    paraphrase: ArrowRightLeft,
    register: MessagesSquare,
  };
  const Icon = icons[format] || PenLine;
  return <Icon size={size} />;
}
