/**
 * One icon per action (audit section 7.3). New code imports these names, not lucide-react.
 * `npm run check:design` reads this export list: importing one of these Lucide icons directly
 * is a ratchet violation. Existing screens move over in 9.1c and their rebuilds.
 */
export {
  Plus as AddIcon,
  Trash2 as DeleteIcon,
  RotateCcw as RestartIcon,
  RefreshCw as RefreshIcon,
  SlidersHorizontal as OptionsIcon,
  Settings as SettingsIcon,
  History as HistoryIcon,
  Clock3 as DurationIcon,
  Copy as CopyIcon,
  X as CloseIcon,
  Check as CorrectIcon,
  X as WrongIcon,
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
