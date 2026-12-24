// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * One icon per action (audit section 7.3). New code imports these names, not lucide-react.
 * `npm run check:design` reads this export list: importing one of these Lucide icons directly
 * is a ratchet violation. Existing screens move over in 9.1c and their rebuilds.
 */
import {
  ShieldCheck,
  ArrowRightFromLine,
  SearchX,
  Bug,
  Map as MapGlyph,
  Bookmark,
  BookmarkCheck,
  MonitorPlay,
  CalendarSync,
  Calendar1,
  CalendarPlus2,
  Infinity as InfinityMark,
  Square,
  PanelLeft,
  PanelLeftClose,
  Globe2,
  Mail,
  Phone,
  Scissors,
  ListCollapse,
  Rocket,
  Reply,
  Blocks,
  ClipboardList,
  ScanSearch,
  Drama,
  Network,
  Ear,
  MessageSquare,
  ScrollText,
  TextQuote,
  MessageCircleQuestion,
  Lightbulb,
  Feather,
  Microscope,
  PenLine,
  BriefcaseBusiness,
  Coffee,
  House,
  Plane,
  Shuffle,
  Utensils,
  Minus,
  TrendingDown,
  TrendingUp,
  Snail,
  Rabbit,
  Volume1,
  Waves,
  FlagTriangleLeft,
  FlagTriangleRight,
  Captions,
  CaptionsOff,
  Focus,
  NotebookPen,
  Repeat,
  StepBack,
  Timer,
  CircleCheck,
  GraduationCap,
  Megaphone,
  MessageSquareQuote,
  ChevronUp,
  MessagesSquare,
  ListOrdered,
  FileText,
  ArrowBigUp,
  GitCompare,
  Brain,
  ClipboardCheck,
  Shapes,
  FileBadge,
  Signpost,
  CalendarRange,
  CopyPlus,
  ListRestart,
  FileCheck2,
  CalendarClock,
  CalendarX2,
  AudioLines,
  PackageOpen,
  ArrowDown,
  AppWindow,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  BookMarked,
  BookOpen,
  BookOpenText,
  CalendarDays,
  CalendarPlus,
  ChartNoAxesColumn,
  ArrowUpDown,
  ChevronDown,
  ListFilter,
  ChevronLeft,
  Compass,
  ChevronRight,
  Flame,
  Leaf,
  List,
  CircleDashed,
  CircleDot,
  CornerDownRight,
  Dumbbell,
  FastForward,
  Flag,
  Gauge,
  ImagePlus,
  Languages,
  LayoutGrid,
  ListChecks,
  Link2,
  ListStart,
  Maximize2,
  MessageSquareText,
  Minimize2,
  OctagonAlert,
  PanelRight,
  PanelTop,
  Pencil,
  Repeat2,
  Rewind,
  Save,
  ScanText,
  Scale,
  Search,
  SpellCheck,
  Unlink,
  StickyNote,
  Table2,
  Target,
  Unplug,
  Eye,
  RefreshCcw,
  ArrowUpRight,
  Image as Picture,
  Layers,
  MessageCircle,
  Newspaper,
  LayoutDashboard,
  CalendarCheck,
  Library,
  FileAudio,
  Ellipsis,
  FlaskConical,
  Palette,
  PlugZap,
  Database,
  Stethoscope,
  Download,
  Upload,
  KeyRound,
  EyeOff,
  Sun,
  Moon,
  Monitor,
  HardDrive,
  LifeBuoy,
  MessageSquareWarning,
  Terminal,
  Accessibility,
  TextCursorInput,
  Info,
  AudioWaveform,
  Type,
  Eraser,
  CircleHelp,
  Quote,
  Crosshair,
  Workflow,
  Tag,
  Hash,
  PanelRightClose,
  PanelRightOpen,
  BookmarkPlus,
  Clock3,
  GitBranch,
  UsersRound,
  MapPin,
  Tags,
  ArrowDownAZ,
  Layers3,
  SquareCheck,
  CheckCheck,
  ExternalLink,
  Video,
  Headphones,
  Zap,
  TextSearch,
  IdCard,
  Equal,
  ArrowLeftRight,
  ArrowRightLeft,
  Star,
  ThumbsUp,
  ThumbsDown,
  Cpu,
  Cloud,
  Wallet,
  UserRound,
  Speech,
  Handshake,
  Clapperboard,
  BedDouble,
  CarTaxiFront,
  ListX,
  Boxes,
  Undo2,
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
  Keyboard as CopyTypingIcon,
  GalleryVerticalEnd as CardsIcon,
  X as CloseIcon,
  X as DismissIcon,
  Check as CorrectIcon,
  Check as ConfirmIcon,
  ShieldQuestion as AskIcon,
  X as WrongIcon,
  X as CancelIcon,
  Play as PlayIcon,
  MousePointer2 as PointerIcon,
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
export const RevealIcon = Eye;
export const TurnOverIcon = RefreshCcw;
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
export const AnalyseIcon = ScanText;
export const JumpIcon = CornerDownRight;
export const ReturnIcon = ArrowUp;
/** Take back what was just done. */
export const UndoIcon = Undo2;
/* Typing suggestions: one icon per kind, and for a word saved in the learner’s vocabulary. */
export const WordIcon = BookOpen;
export const ExpressionIcon = MessageSquareText;
export const ConstructionIcon = SpellCheck;
export const SavedWordIcon = BookMarked;
/* The tutor: send, open larger, attach a picture, search history, the parts of a reply, and what
 * it can see. */
export const SendIcon = ArrowUp;
export const ExpandIcon = Maximize2;
export const ImageIcon = ImagePlus;
export const SearchIcon = Search;
export const MoreIcon = ChevronRight;
export const RuleIcon = Scale;
export const TrapIcon = OctagonAlert;
export const NoteIcon = StickyNote;
export const ArchiveIcon = Archive;
export const UnarchiveIcon = ArchiveRestore;
export const PlanIcon = CalendarPlus;
export const ActivityIcon = Dumbbell;
export const LessonIcon = BookOpenText;
export const ScreenIcon = AppWindow;
export const TodayIcon = CalendarDays;
/** « Ajouter à aujourd’hui »: a missed activity joins today's session. */
export const AddToTodayIcon = CalendarPlus;
export const ReadingSheetIcon = PanelRight;
export const OfflineIcon = Unplug;
/* The premium voice (paid, with credits), and the account it draws from. */
export const PremiumVoiceIcon = AudioLines;
/* The sound player and the job list: seek, speed, karaoke, run a job next, a notice when done. */
/* Stopping a recording, as a labelled action. The sound card's own play, pause and stop are the
 * soft filled marks of ui/PlayPauseMark (icons pass, 11 Nov). */
export const SoundStopIcon = Square;
export const SeekBackIcon = Rewind;
export const SeekForwardIcon = FastForward;
export const SpeedIcon = Gauge;
export const KaraokeIcon = Target;
export const RunNextIcon = ListStart;
export const NoticeIcon = Bell;
// Results by target (11.4): the chart and its table, the misses that come back, what to review.
export const ChartIcon = ChartNoAxesColumn;
export const TableIcon = Table2;
export const RecurringIcon = Repeat2;
export const ReviewNextIcon = ListChecks;

/* The home page: a way out to another page, a headline, a picture standing in, a revision set and a conversation. */
export const GoIcon = ArrowUpRight;
export const NewsIcon = Newspaper;
export const PictureIcon = Picture;
export const RevisionIcon = Layers;
export const ConversationIcon = MessageCircle;

/* The Planifier (12.13): the previous and next week, the whole list, the streak, a rest day, the next step. */
export const PreviousIcon = ChevronLeft;
export const NextIcon = ChevronRight;
export const AllActivitiesIcon = List;
export const StreakIcon = Flame;
export const RestDayIcon = Leaf;
export const MilestoneIcon = Target;
/** 12.13c: a week of days (« Votre organisation ») and a month grid. */
export const WeekIcon = CalendarRange;
export const MonthIcon = CalendarDays;
/** The Planifier's views bar: one day (« Aujourd’hui »), beside the week and the month. */
export const DayViewIcon = Calendar1;
/** The day's thread: its mission, words and structure. */
export const ThreadIcon = Compass;
/** Opens or closes a row's details in place. */
export const DisclosureIcon = ChevronDown;
/* Shared data tables and filters (12.13): sorting and filtering a list. */
export const SortIcon = ArrowUpDown;
export const SortAscendingIcon = ArrowUp;
export const SortDescendingIcon = ArrowDown;
export const FilterIcon = ListFilter;
/* 12.18: the ways back from the error and 404 pages, the shared file picker, the selection toolbar's
 * « more », the search's categories and its « expérimental » mark. Home, Planifier and the lessons
 * are the menu's own icons. */
export const HomeIcon = LayoutDashboard;
export const PlannerIcon = CalendarCheck;
export const LibraryIcon = Library;
export const AudioFileIcon = FileAudio;
export const MoreActionsIcon = Ellipsis;
export const ExperimentalIcon = FlaskConical;
export const AllCategoriesIcon = LayoutGrid;
export const ActivityListIcon = ListChecks;
/** Keep this version of an activity to come back to; once kept it shows SavedActivityIcon. Also the door to the saved list. */
export const SaveActivityIcon = Bookmark;
export const SavedActivityIcon = BookmarkCheck;
export const ListIcon = List;
/** The menu's two forms, as the profile popup's quick setting offers them: full, or compact to a circle. */
export const MenuFullIcon = PanelLeft;
export const MenuCompactIcon = PanelLeftClose;
export const PlaceIcon = Compass;
/* 12.15, Activités: an activity's last report, what's late and what's coming. */
export const ReportIcon = FileCheck2;
export const CatchUpIcon = CalendarX2;
export const UpcomingIcon = CalendarClock;
/** Do the same exercise again, and start an activity over from nothing. */
export const RepeatExerciseIcon = CopyPlus;
export const StartOverIcon = ListRestart;

/* What a filter is about, on its pill (FilterGroup, 12.15). FilterIcon is only for « all filters »;
 * a sort shows SortIcon. */
export const LevelIcon = GraduationCap;
export const TaskIcon = ClipboardCheck;
export const FormatIcon = Shapes;
export const ExamIcon = FileBadge;
export const StatusIcon = CircleDot;
export const StageIcon = Signpost;
export const DateIcon = CalendarRange;

/* Readability pass (Planifier, Mes progrès): a longer explanation kept behind a small info mark. */
export const InfoIcon = Info;

/* 12.10, Réglages: each section's mark and the settings' own actions. */
export const AppearanceIcon = Palette;
export const LearningIcon = GraduationCap;
export const ConnectionIcon = PlugZap;
export const DataIcon = Database;
export const DiagnosticIcon = Stethoscope;
export const DownloadIcon = Download;
export const UploadIcon = Upload;
export const KeyIcon = KeyRound;
export const ConcealIcon = EyeOff;
export const LightThemeIcon = Sun;
export const DarkThemeIcon = Moon;
export const SystemThemeIcon = Monitor;
export const StorageIcon = HardDrive;
export const GuideIcon = LifeBuoy;
/* Speaking under pressure: the examiner cuts in, and the lines that get a learner out of trouble. */
export const InterruptIcon = MessageSquareWarning;
export const RescueIcon = LifeBuoy;
export const CommandIcon = Terminal;
export const AccessibilityIcon = Accessibility;
export const WritingAidIcon = TextCursorInput;
export const VoiceIcon = AudioWaveform;
export const TextSizeIcon = Type;

/* 12.15, the activity creator: what a listening or speaking task is about. */
export const ArgumentIcon = Megaphone;
export const AnnouncementIcon = Megaphone;
export const DialogueIcon = MessagesSquare;
export const SequenceIcon = ListOrdered;
export const CompareIcon = GitCompare;
export const InferenceIcon = Brain;

/* 12.5, the writing workshop's tool strip and evaluation: each icon says its tool. « Formules »
 * uses 12.6's PhrasesIcon below: useful phrases to reuse are one action. */
/** A model answer to study, then rephrase (« Exemple »). */
export const ModelAnswerIcon = FileText;
/** Capital letters on the accent keys (« Majuscules »). */
export const CapitalsIcon = ArrowBigUp;
/* 12.6, the speaking activity's side card: its mission, its useful expressions, and a part folding up. */
export const MissionIcon = Target;
export const PhrasesIcon = MessageSquareQuote;
export const CollapseIcon = ChevronUp;

/** A choice that is chosen, in a list of choices (12.15, the activity creator). */
export const SelectedIcon = CircleCheck;

/* 12.4, the reading series: finish the test, clear a choice, a question with no answer, the proof
 * in the document, and a task to train on next. */
export const FinishIcon = ClipboardCheck;
export const ClearChoiceIcon = Eraser;
export const UnansweredIcon = CircleHelp;
export const EvidenceIcon = Quote;
export const TrainTaskIcon = Crosshair;

/* 12.4, the lesson desk: the reading tools (connectors, key words, numbers) and the side panel.
 * ConnectorIcon also marks the connectors found in a text in the writing workshop (12.5). */
export const ConnectorIcon = Workflow;
export const KeywordIcon = Tag;
export const NumbersIcon = Hash;
export const HidePanelIcon = PanelRightClose;
export const ShowPanelIcon = PanelRightOpen;
/** Keep a word of the lesson in my vocabulary; once kept it shows SavedWordIcon. */
export const SaveWordIcon = BookmarkPlus;

/** The conversation's topics (12.8): free talk, daily life, settling in, travel, work, leisure. */
export const TopicFreeIcon = Shuffle;
export const TopicDailyIcon = Coffee;
export const TopicSettleIcon = House;
export const TopicTravelIcon = Plane;
export const TopicWorkIcon = BriefcaseBusiness;
export const TopicLeisureIcon = Utensils;

/* 12.17, Daily French: browse the situations, the cards view of a list, choosing several items
 * of a list to act on them, and choosing all of them. */
export const ExploreIcon = Compass;
export const CardsViewIcon = LayoutGrid;
export const SelectManyIcon = SquareCheck;
export const SelectAllIcon = CheckCheck;

/* 12.17, Actualités: open the original article at its publisher, a story with a video, and a story
 * whose publisher gives its own audio. */
export const SourceIcon = ExternalLink;
/** Signaler un problème: opens the report that goes to GitHub. */
export const ProblemReportIcon = Bug;
/** The guided tour of the app (Aide, the welcome). */
export const TourIcon = MapGlyph;
/** The learner's profile, as on the bottom row's last button (the tour, Aide). */
export const ProfileIcon = UserRound;
/** The licence and third-party notices (Aide, À propos). */
export const LicenceIcon = ScrollText;
export const VideoIcon = Video;
export const SourceAudioIcon = Headphones;
/** A verb as it is used in a text (an action word), and the questions that check a text was understood. */
export const VerbIcon = Zap;
export const ComprehensionIcon = CircleHelp;

/* 12.3, listening: the player's timing, a sentence or exchange on repeat, the transcript, going back
 * one line, showing only the line being spoken, and listening notes. */
export const TimingIcon = Timer;
export const LoopIcon = Repeat;
export const TranscriptIcon = Captions;
export const HideTranscriptIcon = CaptionsOff;
export const PreviousLineIcon = StepBack;
export const CurrentLineIcon = Focus;
export const ListeningNotesIcon = NotebookPen;
/** Slower and faster than normal speed; a soft and a full background sound. */
export const SlowIcon = Snail;
export const FastIcon = Rabbit;
export const QuietIcon = Volume1;
export const ImmersiveIcon = Waves;
/** One step less, beside AddIcon's one step more, such as a sound level. */
export const RemoveIcon = Minus;
/* Mes progrès: a competence against the two months before. */
export const TrendUpIcon = TrendingUp;
export const TrendDownIcon = TrendingDown;
export const SteadyIcon = Minus;
/** Where a loop starts and ends, on a line of the transcript. */
export const LoopStartIcon = FlagTriangleLeft;
export const LoopEndIcon = FlagTriangleRight;

/*
 * Vocabulary (12.9): the four spaces, the collection's filters and their options. The maps name a
 * part of speech, a saved word's theme and an essentials category by what it is.
 */
import {
  LibraryBig as VocabDictionary,
  BookCopy as VocabSeries,
  Compass as VocabEssentials,
  Star as VocabStar,
  StarOff as VocabStarOff,
  Tags as VocabTags,
  Feather as VocabFeather,
  Dumbbell as VocabDumbbell,
  Gauge as VocabGauge,
  CalendarArrowDown as VocabNewest,
  CalendarArrowUp as VocabOldest,
  ArrowUpAZ as VocabZa,
  ChartNoAxesColumnIncreasing as VocabFrequency,
  LayoutGrid as VocabGrid,
  Shuffle as VocabShuffle,
  Shapes as VocabShapes,
  Languages as VocabLanguages,
  BookOpen as VocabBookOpen,
  Type as VocabType,
  MessageSquare as VocabMessage,
  Link2 as VocabLink,
  Layers as VocabLayers,
  CalendarDays as VocabCalendar,
  UsersRound as VocabPeople,
  House as VocabHouse,
  ShoppingBag as VocabBag,
  MessageCircleHeart as VocabHeart,
  BriefcaseBusiness as VocabWork,
  GraduationCap as VocabStudies,
  HeartPulse as VocabHealth,
  TrainFront as VocabTrain,
  Plane as VocabPlane,
  Utensils as VocabUtensils,
  BookOpenText as VocabBookText,
  Leaf as VocabLeaf,
  Cpu as VocabTech,
  Banknote as VocabMoney,
  ClipboardList as VocabAdmin,
  Radio as VocabRadio,
  Smile as VocabSmile,
  Bookmark as VocabBookmark,
  Clock3 as VocabClock,
  CircleCheck as VocabCheck,
  TriangleAlert as VocabAlert,
  Hash as VocabHash,
  Palette as VocabPalette,
  Ruler as VocabRuler,
  SpellCheck as VocabSpell,
  Shirt as VocabShirt,
  CookingPot as VocabPot,
  Apple as VocabApple,
  UserRound as VocabPronoun,
  MapPin as VocabPreposition,
  Pointer as VocabDeterminer,
  Ellipsis as VocabOther,
  LockKeyhole as VocabLocked,
  type LucideIcon as VocabLucideIcon,
} from "lucide-react";
/** « Dictionnaire & Répertoire »: the saved words and the frequent words. */
export const DictionaryIcon = VocabDictionary;
/** « Créer une série »: a set of new words on one subject. */
export const SeriesIcon = VocabSeries;
/** « Repères essentiels »: the basics to find one's way. */
export const EssentialsIcon = VocabEssentials;
export const FavoriteIcon = VocabStar;
export const NotFavoriteIcon = VocabStarOff;
export const ThemeIcon = VocabTags;
/** What kind of word it is (verb, noun…). */
export const WordKindIcon = VocabShapes;
export const DifficultyIcon = VocabGauge;
export const EasyIcon = VocabFeather;
export const HardIcon = VocabDumbbell;
export const NewestIcon = VocabNewest;
export const OldestIcon = VocabOldest;
export const ReverseAlphabeticalIcon = VocabZa;
/** How common a word is: « Répertoire fréquent », a word's frequency. */
export const FrequencyIcon = VocabFrequency;
/** Cards laid out as a grid, beside ListIcon's list. */
export const GridViewIcon = VocabGrid;
export const RandomIcon = VocabShuffle;
/** Something kept that cannot be removed here, such as an activity's own words in its series. */
export const LockedIcon = VocabLocked;
/** A word's learning status: to learn, learning, learned, to review. */
export const learningStatusIcons: Record<string, VocabLucideIcon> = {
  to_learn: VocabBookmark,
  learning: VocabClock,
  mastered: VocabCheck,
  review: VocabAlert,
};
/** A saved word's part of speech, by the database value. */
export const partOfSpeechIcons: Record<string, VocabLucideIcon> = {
  verbe: VocabLanguages,
  nom: VocabBookOpen,
  adjectif: VocabType,
  adverbe: VocabMessage,
  connecteur: VocabLink,
  locution: VocabLayers,
  pronom: VocabPronoun,
  préposition: VocabPreposition,
  déterminant: VocabDeterminer,
  autre: VocabOther,
};
/** A saved word's theme, by the id in vocabulary-themes.ts. */
export const vocabularyThemeIcons: Record<string, VocabLucideIcon> = {
  daily: VocabCalendar,
  personal: VocabPeople,
  housing: VocabHouse,
  clothing: VocabShirt,
  relations: VocabHeart,
  work: VocabWork,
  studies: VocabStudies,
  health: VocabHealth,
  transport: VocabTrain,
  travel: VocabPlane,
  food: VocabUtensils,
  shopping: VocabBag,
  society: VocabBookText,
  language: VocabLanguages,
  nature: VocabLeaf,
  culture: VocabBookText,
  technology: VocabTech,
  finance: VocabMoney,
  administration: VocabAdmin,
  media: VocabRadio,
  emotions: VocabSmile,
  sports: VocabDumbbell,
};
/** An essentials category, by its id in vocabulary-essentials.ts. */
export const essentialCategoryIcons: Record<string, VocabLucideIcon> = {
  numbers: VocabHash,
  dates: VocabClock,
  space: VocabEssentials,
  colors: VocabPalette,
  amounts: VocabRuler,
  alphabet: VocabSpell,
  clothing: VocabShirt,
  kitchen: VocabPot,
  cooking: VocabUtensils,
  housing: VocabHouse,
  home: VocabHouse,
  food: VocabApple,
};

/* 12.11, grammar: what a notion is about (tenses, moods, verbs, pronouns, agreements, sentences,
 * determiners, prepositions), a notion of the catalogue, the alphabetical order and my lessons. */
export const TenseIcon = Clock3;
export const MoodIcon = Compass;
/** A grammar family: verb constructions (« Verbes »). VerbIcon is a verb as used in a text (12.17). */
export const VerbConstructionIcon = GitBranch;
export const PronounIcon = UsersRound;
export const AgreementIcon = ListChecks;
export const AgreementLinkIcon = Link2;
export const SentenceIcon = MessageSquareText;
export const DeterminerIcon = Tags;
export const PrepositionIcon = MapPin;
export const NotionIcon = BookOpen;
export const AlphabeticalIcon = ArrowDownAZ;
export const MyLessonsIcon = Layers3;

/** Icon sizes for JSX, the same numbers as `--icon-*` in tokens.css (a test keeps them equal). */
export const iconSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28 } as const;
/* The tutor's next steps (tutor redesign, 11 Nov): what each tap asks for. */
export const AskExampleIcon = TextQuote;
export const AskQuizIcon = MessageCircleQuestion;
export const AskExplainIcon = Lightbulb;
export const AskSimplerIcon = Feather;
export const AskDeeperIcon = Microscope;
export const AskPracticeIcon = PenLine;
/* How deep the tutor's replies go: Rapide, Normal, Détaillé. */
export const DepthFastIcon = Rocket;
export const DepthNormalIcon = MessageSquare;
export const DepthDetailedIcon = ScrollText;
/* The tutor's reply pieces (11 Nov): a sentence formula, a text's plan, an error hunt, registers, a
 * word family, a dictation. */
export const FormulaIcon = Blocks;
export const OutlineIcon = ClipboardList;
export const SpotErrorIcon = ScanSearch;
export const RegisterIcon = Drama;
export const WordFamilyIcon = Network;
export const DictationIcon = Ear;
/* The tutor asked something: the answers to pick. */
export const ReplyChoiceIcon = Reply;
/* The word cards (12.19): check a word's meaning in its sentence, read it in its sentence, open its
 * full card. */
export const CheckMeaningIcon = ScanSearch;
export const InSentenceIcon = TextSearch;
export const WordCardIcon = IdCard;
/** A word's relations on its card: words of close meaning, of opposite meaning. */
export const SynonymIcon = Equal;
export const AntonymIcon = ArrowLeftRight;
/** Swap sides in a dialogue: the learner plays the other person. */
export const SwapRoleIcon = ArrowRightLeft;
/* The lesson creator (12.1): what each choice is. */
/** Français général, the course with no exam format. */
export const GeneralCourseIcon = Globe2;
/** A message to someone: a writing task, an everyday reading document. */
export const MessageTaskIcon = Mail;
/** A story or account to write, or an article to continue. */
export const StoryTaskIcon = BookOpenText;
/** A summary to write. */
export const SummaryTaskIcon = ListCollapse;
/** A spoken interview about yourself. */
export const InterviewIcon = UserRound;
/** A phone call to get information. */
export const PhoneTaskIcon = Phone;
/** Part of an audio, cut out to practise on. */
export const ClipIcon = Scissors;
/** Gaps to fill in a sentence, and in a text. */
export const SentenceGapIcon = Type;
export const TextGapIcon = TextCursorInput;
/** Practice aimed at one kind of task. */
export const FocusTaskIcon = Focus;
/* The audio lab (12.10b): a listening score, a sample kept or set aside, where an engine runs, the
 * credits, the order a dialogue is prepared in, and what each test scenario is about. */
export const RatingIcon = Star;
export const KeepIcon = ThumbsUp;
export const SetAsideIcon = ThumbsDown;
export const LocalEngineIcon = Cpu;
export const OnlineEngineIcon = Cloud;
export const CreditsIcon = Wallet;
export const BySpeakerIcon = UserRound;
export const PronunciationIcon = Speech;
export const ConsensusIcon = Handshake;
export const CinemaIcon = Clapperboard;
export const HotelIcon = BedDouble;
export const DepartureIcon = CarTaxiFront;
/* How each line is to be played: the scene's plan of interpretation. */
export const PerformanceIcon = Drama;
/* The bottom row's lists (fixes desk, 11 Nov): take one row or group off the list, clear the whole
 * list, and the two ways similar rows fold together (by kind, or by work session). Taking a row off
 * never stops a job or deletes what it made. DismissIcon (X) is in the export list above. */
export const ClearListIcon = ListX;
export const GroupByKindIcon = Boxes;
export const GroupBySessionIcon = Clock3;

/* The Planifier's recalculation: rebuild the programme from today, add weeks after the goal, and
 * open-ended practice that keeps adding them. */
export const RecalculateIcon = CalendarSync;
export const ExtendIcon = CalendarPlus2;
export const OpenEndedIcon = InfinityMark;
/** « ? »: hover or focus for an explanation in English (HelpTip). */
export const HelpIcon = CircleHelp;

/* Encouragement (30 Nov 2026): a joker that saves a streak, and « Français libre », French the
 * learner chooses outside the plan, with its four ways in. */
export const JokerIcon = ShieldCheck;
/** A Bouclier, the streak's day protector (8 Dec 2026: jokers were renamed). */
export const ShieldIcon = ShieldCheck;
/** The starter pack's « Démo » tag. */
export const DemoIcon = PackageOpen;
/** « Suggest an idea »: a feature or an improvement, on GitHub. */
export const IdeaIcon = Lightbulb;
/** Conditions d'utilisation and Confidentialité. */
export const TermsIcon = ScrollText;
export const PrivacyIcon = ShieldCheck;
/* The Défi du jour as a game (8 Dec 2026): lives, the boss question, points and its round kinds. */
export { Crown as BossIcon, Award as ScoreIcon } from "lucide-react";
export const QuickRoundIcon = Zap;
export const OrderWordsIcon = ListOrdered;
export const LifeIcon = VocabHealth;
export const MatchPairsIcon = VocabLink;
export const FreeFrenchIcon = Coffee;
/** « Buy me a coffee »: support the project (opens buymeacoffee.com). */
export const SupportIcon = Coffee;
export const FreeListenIcon = Headphones;
export const FreeWatchIcon = MonitorPlay;
export const FreeReadIcon = BookOpenText;
export const FreeSpeakIcon = MessagesSquare;

/** Révision: where a session's words come from (4 Dec 2026). */
export const ThemesIcon = Tags;
export const RandomPickIcon = Shuffle;

/** Why an answer doesn't fit (24 Dec 2026): nothing says it, it is true of something else, the opposite is said, it goes too far, or its form is wrong. */
export const NowhereIcon = SearchX;
export const ElsewhereIcon = Signpost;
export const OppositeIcon = ArrowLeftRight;
export const FarIcon = ArrowRightFromLine;
export const FormFaultIcon = SpellCheck;
