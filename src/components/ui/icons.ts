/**
 * One icon per action (audit section 7.3). New code imports these names, not lucide-react.
 * `npm run check:design` reads this export list: importing one of these Lucide icons directly
 * is a ratchet violation. Existing screens move over in 9.1c and their rebuilds.
 */
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookMarked,
  BookOpen,
  CircleDashed,
  CircleDot,
  CornerDownRight,
  Flag,
  Languages,
  LayoutGrid,
  Link2,
  MessageSquareText,
  Minimize2,
  PanelTop,
  Pencil,
  Save,
  SpellCheck,
  Unlink,
} from "lucide-react";

export {
  Plus as AddIcon,
  Trash2 as DeleteIcon,
  RotateCcw as RestartIcon,
  RefreshCw as RefreshIcon,
  SlidersHorizontal as OptionsIcon,
  Settings as SettingsIcon,
  History as HistoryIcon,
  Clock3 as DurationIcon,
  Clock3 as LaterIcon,
  Copy as CopyIcon,
  X as CloseIcon,
  Check as CorrectIcon,
  Check as ConfirmIcon,
  ShieldQuestion as AskIcon,
  X as WrongIcon,
  X as CancelIcon,
  Play as PlayIcon,
  Pause as PauseIcon,
  Square as StopIcon,
  Volume2 as ListenIcon,
  VolumeX as MuteIcon,
  Mic as RecordIcon,
  LoaderCircle as LoadingIcon,
  Lightbulb as HintIcon,
  TriangleAlert as WarningIcon,
  // The single AI icon, decided by the user: every AI action, including "regenerate".
  Sparkles as AiIcon,
  // Only for the "Tuteur IA" navigation entry; actions inside the tutor use AiIcon.
  BotMessageSquare as TutorNavIcon,
} from "lucide-react";

/*
 * Also one per meaning, for the leading icon every labelled button now has. They're plain consts,
 * not in the list above, on purpose: `check:design` treats that list as "may no longer be imported
 * directly", and existing screens still import these. Move them up when 9.1c has moved the screens.
 */
export const ContinueIcon = ArrowRight;
export const BackIcon = ArrowLeft;
export const SaveIcon = Save;
export const MinimizeIcon = Minimize2;
export const EditIcon = Pencil;
export const OpenIcon = PanelTop;
/* The quiz shell: mark a question to come back to, see all questions, a partly right answer. */
export const FlagIcon = Flag;
export const QuestionsIcon = LayoutGrid;
export const PartialIcon = CircleDot;
/* Showing a translation. */
export const TranslateIcon = Languages;
/* The click-and-choose question formats: move a step, put a clue with its word, take them apart. */
export const MoveUpIcon = ArrowUp;
export const MoveDownIcon = ArrowDown;
export const LinkIcon = Link2;
export const UnlinkIcon = Unlink;
/* Analyser mes réponses: a choice that wasn't kept, going to a place in the source, and back. */
export const NotRecordedIcon = CircleDashed;
export const JumpIcon = CornerDownRight;
export const ReturnIcon = ArrowUp;
/* Typing suggestions: one icon per kind, and for a word saved in the learner’s vocabulary. */
export const WordIcon = BookOpen;
export const ExpressionIcon = MessageSquareText;
export const ConstructionIcon = SpellCheck;
export const SavedWordIcon = BookMarked;

/** Icon sizes for JSX, the same numbers as `--icon-*` in tokens.css (a test keeps them equal). */
export const iconSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28 } as const;
