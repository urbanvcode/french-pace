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
  Clock3,
  Layers,
} from "lucide-react";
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
    due: Clock3,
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
