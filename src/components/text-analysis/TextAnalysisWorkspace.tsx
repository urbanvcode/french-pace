// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  useCallback,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookPlus,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCopy,
  Languages,
  ScanText,
  TextCursorInput,
  BookOpen,
  SpellCheck,
  Link2,
  Quote,
  PanelLeftClose,
} from "lucide-react";
import {
  AddIcon,
  CloseIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  EditIcon,
  HistoryIcon,
  ListenIcon,
  LoadingIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import TooltipButton from "@/components/ui/TooltipButton";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorMessage, ManualExchange, post, patch } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import {
  analysisWordCount,
  chunkResultSchema,
  summarySchema,
  vocabularyFromAnalysis,
  recommendedVocabulary,
  paragraphAnalysis,
  type AnalysisLexeme,
  type AnalysisRecord,
  type Bilingual,
  type SentenceResult,
  type SourceSentence,
} from "@/lib/text-analysis";
import s from "./TextAnalysisWorkspace.module.css";
import d from "./TextAnalysisDesk.module.css";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import {
  AllCategoriesIcon,
  AnalyseIcon,
  ConnectorIcon,
  ConstructionIcon,
  ExpressionIcon,
  SaveWordIcon,
  TranslateIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { useSideGlide } from "@/lib/use-glide";
import AnchoredPopover from "./AnchoredPopover";
import FreeWriting, { type FreeWritingHandle } from "./FreeWriting";
import TextComposer from "./TextComposer";
import TextHistory from "./TextHistory";
import type { TextMode } from "@/lib/text-workspace";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

type CardJob = {
  jobId: string;
  ready: boolean;
  total: number;
  completed: number;
  skipped: number;
  failed: number;
  currentWord?: string;
  failures: { word?: string; error?: string }[];
  prompt?: string;
};
type Category = "vocabulary" | "grammar" | "connectors" | "expressions";
const labels: Record<Category, string> = {
  vocabulary: "Vocabulaire",
  grammar: "Grammaire",
  connectors: "Connecteurs",
  expressions: "Expressions",
};
const statuses: Record<string, string> = {
  complete: "Terminée",
  failed: "À réessayer",
  paused: "À reprendre",
  processing: "En cours",
};

const T = ({
  text,
  lang = "fr",
  words = [],
}: {
  text: string;
  lang?: "fr" | "en";
  words?: AnalysisLexeme[];
}) => (
  <InteractiveText
    analysisMode
    text={text}
    language={lang}
    analysisWords={words}
  />
);
const Icon = ({
  label,
  children,
  buttonRef,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) => (
  <ControlButton
    variant="icon"
    ref={buttonRef}
    tooltip={label}
    aria-label={label}
    className={s.icon}
    {...props}
  >
    {children}
  </ControlButton>
);

function Disclosure({
  title,
  children,
  expanded = false,
}: {
  title: ReactNode;
  children: ReactNode;
  expanded?: boolean;
}) {
  const [open, setOpen] = useState(expanded);
  useEffect(() => setOpen(expanded), [expanded]);
  const label =
    typeof title === "string"
      ? title
      : isValidElement<{ text?: string }>(title)
        ? title.props.text || "Détails"
        : "Détails";
  return (
    <section className={s.feature}>
      <TooltipButton
        tooltip={label}
        aria-expanded={open}
        className={s.disclosureHeading}
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronsDownUp size={14} /> : <ChevronRight size={14} />}
        <span>{label}</span>
      </TooltipButton>
      {open && <div>{children}</div>}
    </section>
  );
}

function CategoryGlyph({ category }: { category: Category }) {
  return (
    <span className={`${s.categoryGlyph} ${s[category]}`} aria-hidden="true">
      {category === "vocabulary" ? (
        <BookOpen size={15} />
      ) : category === "grammar" ? (
        <SpellCheck size={15} />
      ) : category === "connectors" ? (
        <Link2 size={15} />
      ) : (
        <Quote size={15} />
      )}
    </span>
  );
}

function LearningCopy({
  text,
  language = "fr",
  lead = false,
}: {
  text: string;
  language?: "fr" | "en";
  lead?: boolean;
}) {
  const sentences = text.split(/(?<=[.!?])\s+/u).filter(Boolean);
  return (
    <div className={lead ? s.meaningCopy : s.learningCopy}>
      {sentences.map((sentence, i) => (
        <p key={i}>
          {sentence
            .split(/(\*\*[^*]+\*\*|[«“"][^»”"]+[»”"])/gu)
            .map((part, j) =>
              /^\*\*|^[«“"]/u.test(part) ? (
                <strong key={j} className={s.emphasis}>
                  <T text={part.replace(/^\*\*|\*\*$/g, "")} lang={language} />
                </strong>
              ) : (
                <T key={j} text={part} lang={language} />
              ),
            )}
        </p>
      ))}
    </div>
  );
}
function pointLabel(feature: SentenceResult["features"][number]) {
  if (feature.category === "expressions")
    return (
      feature.vocabulary?.lemma || feature.anchors[0]?.text || feature.title.fr
    );
  if (feature.category === "connectors") {
    const text = feature.anchors.map((a) => a.text).join(" ");
    return (
      text.match(
        /\b(car|puisque|parce que|donc|mais|cependant|pourtant|ainsi|en revanche|bien que|afin de|pour que|alors|ensuite|concernant)\b/iu,
      )?.[0] ||
      feature.anchors[0]?.text ||
      feature.title.fr
    );
  }
  return feature.title.fr;
}

export default function TextAnalysisWorkspace() {
  const [workspaceMode, setWorkspaceMode] = useState<TextMode>("reading");
  const activeMode = useRef(workspaceMode);
  activeMode.current = workspaceMode;
  const writingRef = useRef<FreeWritingHandle>(null);
  const [writingId, setWritingId] = useState<string>();
  const [writingBusy, setWritingBusy] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "writing")
      setWorkspaceMode("writing");
  }, []);
  const { provider, ready } = useAIProvider(),
    { confirm, confirmDialog } = useConfirmDialog();
  const [draft, setDraft] = useState(""),
    [loaded, setLoaded] = useState(false),
    [language, setLanguage] = useState<"en" | "fr">("en");
  const [record, setRecord] = useState<AnalysisRecord | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<string | null>(null),
    [selectedWord, setSelectedWord] = useState<AnalysisLexeme | null>(null),
    [featureIndex, setFeatureIndex] = useState<number | null>(null),
    [reveal, setReveal] = useState(true),
    [category, setCategory] = useState<Category>("grammar");
  const [prompt, setPrompt] = useState(""),
    [manual, setManual] = useState(""),
    [renaming, setRenaming] = useState(false),
    [title, setTitle] = useState("");
  const [vocabSelected, setVocabSelected] = useState<string[]>([]),
    [job, setJob] = useState<CardJob | null>(null),
    [cardBusy, setCardBusy] = useState(false),
    [cardPrompt, setCardPrompt] = useState(""),
    [cardResponse, setCardResponse] = useState(""),
    [notice, setNotice] = useState("");
  const vocabularyAnchor = useRef<HTMLButtonElement>(null);
  // « Le bureau » (12.17, the user's pick): the paragraph's explanation is a panel beside the text,
  // closed with its own button and opened again from the rail or a paragraph.
  const [detailOpen, setDetailOpen] = useState(true);
  const passageCard = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const [vocabularyOpen, setVocabularyOpen] = useState(false);
  const run = useRef(0),
    cardRun = useRef(0),
    recordId = useRef<string | null>(null),
    mounted = useRef(true);
  const refreshHistory = useCallback(async () => {
    setHistoryRevision((value) => value + 1);
  }, []);
  useEffect(() => {
    mounted.current = true;
    try {
      setDraft(localStorage.getItem("frenchprep:text-analysis:draft") || "");
      setLanguage(
        localStorage.getItem("frenchprep:text-analysis:language") === "fr"
          ? "fr"
          : "en",
      );
    } catch {}
    setLoaded(true);
    return () => {
      mounted.current = false;
      run.current++;
      cardRun.current++;
    };
  }, []);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem("frenchprep:text-analysis:draft", draft);
        localStorage.setItem("frenchprep:text-analysis:language", language);
      } catch {}
  }, [draft, loaded, language]);
  const paragraphs = useMemo(
    () => (record ? paragraphAnalysis(record) : []),
    [record],
  );
  const sources = useMemo(() => paragraphs.map((p) => p.source), [paragraphs]);
  const results = useMemo(
    () =>
      new Map(
        paragraphs.flatMap((p) =>
          p.result ? [[p.source.id, p.result] as const] : [],
        ),
      ),
    [paragraphs],
  );
  const summary = useMemo(() => {
    const c = record?.chunks.find((c) => c.kind === "summary");
    return c?.resultJson ? summarySchema.parse(JSON.parse(c.resultJson)) : null;
  }, [record]);
  const vocabulary = useMemo(
    () => (record ? recommendedVocabulary(record) : []),
    [record],
  );
  const activeResult =
    (selected ? results.get(selected) : null) || results.values().next().value;
  const [detailTab, setDetailTab] = useState<
    "meaning" | "translation" | "points"
  >("meaning");
  const [pointPage, setPointPage] = useState(0);
  const completed = record?.chunks.filter((c) => c.resultJson).length || 0;
  const generating = busy || record?.status === "processing";
  const railItems: [Category | "all", string, ReactNode][] = [
    ["all", "Tout", <AllCategoriesIcon key="all" size={iconSize.md} />],
    [
      "vocabulary",
      labels.vocabulary,
      <WordIcon key="vocabulary" size={iconSize.md} />,
    ],
    [
      "grammar",
      labels.grammar,
      <ConstructionIcon key="grammar" size={iconSize.md} />,
    ],
    [
      "connectors",
      labels.connectors,
      <ConnectorIcon key="connectors" size={iconSize.md} />,
    ],
    [
      "expressions",
      labels.expressions,
      <ExpressionIcon key="expressions" size={iconSize.md} />,
    ],
  ];
  useSideGlide([passageCard, railRef], detailOpen);
  // Reopening a running analysis attaches to its saved progress instead of
  // attempting a competing generation request.
  useEffect(() => {
    if (!record || record.status !== "processing" || busy) return;
    let cancelled = false;
    const id = record.id;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/text-analysis/${id}`);
        if (!response.ok) return;
        const next: AnalysisRecord = await response.json();
        if (cancelled || recordId.current !== id) return;
        setRecord(next);
        const first = next.chunks
          .filter((chunk) => chunk.kind === "passage" && chunk.resultJson)
          .flatMap(
            (chunk) =>
              chunkResultSchema.parse(JSON.parse(chunk.resultJson!)).sentences,
          )[0];
        if (first) setSelected((current) => current || first.id);
        if (next.status !== "processing") void refreshHistory();
      } catch {
        /* Keep the last saved sections visible during connection loss. */
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [record?.id, record?.status, busy, refreshHistory]);
  const meaning = (b: Bilingual) => b[language];

  async function request<TValue>(url: string, method = "GET"): Promise<TValue> {
    const r = await fetch(url, { method });
    const v = await r.json();
    if (!r.ok) throw new Error(v.error || "Demande indisponible.");
    return v;
  }
  function show(next: AnalysisRecord) {
    recordId.current = next.id;
    setRecord(next);
    setTitle(next.title);
    setSelected(
      next.chunks
        .filter((c) => c.kind === "passage" && c.resultJson)
        .flatMap(
          (c) => chunkResultSchema.parse(JSON.parse(c.resultJson!)).sentences,
        )[0]?.id || null,
    );
    setSelectedWord(null);
    setFeatureIndex(null);
    setPrompt("");
    setManual("");
    setJob(null);
    setCardPrompt("");
    setVocabSelected([]);
    setRenaming(false);
    setVocabularyOpen(false);
    if (activeMode.current === "reading")
      window.history.replaceState(null, "", `/text-analysis?id=${next.id}`);
  }
  async function open(id: string) {
    run.current++;
    cardRun.current++;
    setBusy(false);
    setCardBusy(false);
    setError("");
    try {
      const next = await request<AnalysisRecord>(`/api/text-analysis/${id}`);
      show(next);
      if (next.vocabularyJobId)
        setJob(
          await post<CardJob>(`/api/text-analysis/${id}/vocabulary`, {
            action: "state",
            provider,
          }),
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analyse indisponible.");
    }
  }
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (id) void open(id); /* initial deep link only */
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function advance(initial: AnalysisRecord, response?: string) {
    const epoch = ++run.current;
    setBusy(true);
    setError("");
    setPrompt("");
    try {
      let next = initial;
      while (
        next.status !== "complete" &&
        run.current === epoch &&
        mounted.current
      ) {
        next = await post<AnalysisRecord>(
          `/api/text-analysis/${initial.id}/advance`,
          response ? { response } : {},
        );
        response = undefined;
        if (run.current !== epoch || !mounted.current) break;
        setRecord(next);
        const first = next.chunks
          .filter((c) => c.kind === "passage" && c.resultJson)
          .flatMap(
            (c) => chunkResultSchema.parse(JSON.parse(c.resultJson!)).sentences,
          )[0];
        if (first) setSelected((current) => current || first.id);
        if (next.prompt) {
          setPrompt(next.prompt);
          break;
        }
      }
    } catch (e) {
      if (run.current === epoch && mounted.current) {
        setError(e instanceof Error ? e.message : "Analyse impossible.");
        const next = await request<AnalysisRecord>(
          `/api/text-analysis/${initial.id}`,
        ).catch(() => null);
        if (next) setRecord(next);
      }
    } finally {
      if (run.current === epoch && mounted.current) {
        setBusy(false);
        void refreshHistory();
      }
    }
  }
  async function create(source = draft) {
    if (busy || cardBusy || record?.status === "processing") return;
    setBusy(true);
    setError("");
    try {
      const next = await post<AnalysisRecord>("/api/text-analysis", {
        source,
        provider,
        requestId: crypto.randomUUID(),
      });
      show(next);
      await refreshHistory();
      await advance(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création impossible.");
      setBusy(false);
    }
  }
  async function stop() {
    if (!record) return;
    run.current++;
    setBusy(false);
    setPrompt("");
    try {
      setRecord(
        await patch<AnalysisRecord>(`/api/text-analysis/${record.id}`, {
          action: "pause",
        }),
      );
      await refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Arrêt impossible.");
    }
  }
  async function remove(id: string) {
    if (
      !(await confirm({
        title: "Supprimer cette analyse ?",
        message:
          "Le texte et son analyse seront supprimés. Les mots ajoutés au vocabulaire sont conservés.",
        destructive: true,
      }))
    )
      return;
    try {
      await request(`/api/text-analysis/${id}`, "DELETE");
      if (recordId.current === id) {
        run.current++;
        cardRun.current++;
        recordId.current = null;
        setRecord(null);
        setBusy(false);
        setCardBusy(false);
        setJob(null);
        setPrompt("");
        if (activeMode.current === "reading")
          window.history.replaceState(null, "", "/text-analysis");
      }
      await refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Suppression impossible.");
    }
  }
  async function addWords(lemmas?: string[]) {
    if (!record || cardBusy || busy) return;
    const preview = await post<{ total: number; generate: number }>(
      `/api/text-analysis/${record.id}/vocabulary`,
      { action: "preview", provider, lemmas },
    );
    if (
      !(await confirm({
        title: "Ajouter au vocabulaire",
        message: `${preview.total} mots sélectionnés · ${preview.generate} fiches complètes à préparer. Cette génération utilise votre fournisseur IA. Les fiches complètes existantes sont réutilisées.`,
        confirmLabel: "Ajouter",
      }))
    )
      return;
    const next = await post<CardJob>(
      `/api/text-analysis/${record.id}/vocabulary`,
      { action: "create", provider, lemmas },
    );
    setJob(next);
    await advanceCards(next, record.id);
  }
  async function advanceCards(initial: CardJob, id: string, response?: string) {
    const epoch = ++cardRun.current;
    setCardBusy(true);
    setError("");
    setCardPrompt("");
    try {
      let next = initial;
      while (!next.ready && epoch === cardRun.current && mounted.current) {
        next = await post<CardJob>(`/api/text-analysis/${id}/vocabulary`, {
          action: "advance",
          provider,
          ...(response ? { response } : {}),
        });
        response = undefined;
        if (epoch !== cardRun.current || !mounted.current) break;
        setJob(next);
        if (next.prompt) {
          setCardPrompt(next.prompt);
          break;
        }
      }
    } catch (e) {
      if (epoch === cardRun.current)
        setError(e instanceof Error ? e.message : "Fiche indisponible.");
    } finally {
      if (epoch === cardRun.current && mounted.current) setCardBusy(false);
    }
  }
  async function safe(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible.");
    }
  }
  function pick(source: SourceSentence) {
    setOverlap(null);
    setPointPage(0);
    setDetailTab("meaning");
    setSelected(source.id);
    setSelectedWord(null);
    setFeatureIndex(null);
  }
  const [combined, setCombined] = useState(true);
  const [overlap, setOverlap] = useState<{
    from: number;
    to: number;
    id: string;
  } | null>(null);
  function passage(source: SourceSentence) {
    const result = results.get(source.id);
    const vocabularyAnchors =
      result?.words.filter((word) =>
        vocabulary.some((chosen) => chosen.lemma === word.lemma),
      ) || [];
    const combinedAnchors = [
      ...vocabularyAnchors.map((a) => ({
        ...a,
        category: "vocabulary" as Category,
      })),
      ...(result?.features.flatMap((f) =>
        f.anchors.map((a) => ({ ...a, category: f.category })),
      ) || []),
    ];
    const anchors = combined
      ? combinedAnchors
      : category === "vocabulary"
        ? [
            ...(result?.words.filter((word) =>
              vocabulary.some((chosen) => chosen.lemma === word.lemma),
            ) || []),
            ...(result?.features
              .filter(
                (feature) =>
                  feature.vocabulary &&
                  vocabulary.some(
                    (chosen) => chosen.lemma === feature.vocabulary!.lemma,
                  ),
              )
              .flatMap((feature) => feature.anchors) || []),
          ]
        : result?.features
            .filter((f) => f.category === category)
            .flatMap((f) =>
              f.anchors.map((a) => {
                if (category !== "connectors") return a;
                const label = pointLabel(f);
                const at = a.text
                  .toLocaleLowerCase("fr")
                  .indexOf(label.toLocaleLowerCase("fr"));
                return at >= 0
                  ? {
                      start: a.start + at,
                      end: a.start + at + label.length,
                      text: a.text.slice(at, at + label.length),
                    }
                  : a;
              }),
            ) || [];
    const boundaries = [
      ...new Set([
        0,
        source.text.length,
        ...anchors.flatMap((a) => [
          result?.words.find((w) => w.start < a.start && w.end > a.start)
            ?.start ?? a.start,
          result?.words.find((w) => w.start < a.end && w.end > a.end)?.end ??
            a.end,
        ]),
      ]),
    ].sort((a, b) => a - b);
    return (
      <div
        className={`${s.sentence} ${selected === source.id ? s.activeSentence : ""}`}
        key={source.id}
      >
        <Icon
          label={`Explorer le paragraphe ${source.paragraph + 1}`}
          aria-pressed={selected === source.id}
          onClick={() => pick(source)}
        >
          <span>{source.paragraph + 1}</span>
        </Icon>
        <div className={s.sentenceText}>
          {boundaries.slice(0, -1).map((from, i) => {
            const to = boundaries[i + 1],
              marked = anchors.some((a) => a.start < to && a.end > from);
            return (
              <span
                key={from}
                className={
                  marked
                    ? `${s.highlight} ${combined ? s.combinedHighlight : s[category]}`
                    : ""
                }
                data-analysis-highlight={
                  marked ? (combined ? "combined" : category) : undefined
                }
                data-categories={
                  combined
                    ? [
                        ...new Set(
                          combinedAnchors
                            .filter((a) => a.start < to && a.end > from)
                            .map((a) => a.category),
                        ),
                      ].join(" ")
                    : undefined
                }
              >
                <InteractiveText
                  analysisMode
                  text={source.text.slice(from, to)}
                  contextText={source.text}
                  analysisWords={result?.words.filter(
                    (w) => w.start >= from && w.end <= to,
                  )}
                  onAnalysisClick={(_word, event) => {
                    if (!marked || event?.altKey || !result) return;
                    setSelected(source.id);
                    setDetailTab("points");
                    if (combined) {
                      setOverlap({ from, to, id: source.id });
                      setSelectedWord(null);
                      setFeatureIndex(null);
                      return false;
                    }
                    setOverlap(null);
                    if (category === "vocabulary") {
                      const chosen = [
                        ...result.words,
                        ...result.features.flatMap((f) =>
                          f.vocabulary ? [f.vocabulary] : [],
                        ),
                      ].find(
                        (item) =>
                          vocabulary.some(
                            (word) => word.lemma === item.lemma,
                          ) &&
                          item.start < to &&
                          item.end > from,
                      );
                      if (!chosen) return;
                      setSelectedWord(chosen);
                      setFeatureIndex(null);
                      setPointPage(0);
                    } else {
                      const filtered = reveal
                        ? result.features
                        : result.features.filter(
                            (f) => f.category === category,
                          );
                      const index = filtered.findIndex((f) =>
                        f.anchors.some((a) => a.start < to && a.end > from),
                      );
                      if (index < 0) return;
                      setSelectedWord(null);
                      setFeatureIndex(index);
                      setPointPage(Math.floor(index / 5));
                    }
                    if (window.innerWidth <= 900)
                      requestAnimationFrame(() =>
                        document
                          .querySelector('[aria-label="Détail de l’analyse"]')
                          ?.scrollIntoView({
                            behavior: window.matchMedia(
                              "(prefers-reduced-motion: reduce)",
                            ).matches
                              ? "auto"
                              : "smooth",
                            block: "start",
                          }),
                      );
                    return false;
                  }}
                />
              </span>
            );
          })}
        </div>
      </div>
    );
  }
  function paragraphDetail(result: SentenceResult) {
    const source = sources.find((item) => item.id === result.id)!;
    const points =
      reveal || category === "vocabulary"
        ? result.features
        : result.features.filter((feature) => feature.category === category);
    const focused = featureIndex !== null ? points[featureIndex] : undefined;
    const visible = points.slice(pointPage * 5, pointPage * 5 + 5);
    const concise = (text: string) =>
      text
        .split(/(?<=[.!?])\s+/u)
        .slice(0, 2)
        .join(" ");
    return (
      <article key={result.id} className={s.detailCard}>
        <div className="row between">
          <h3>
            <T text={`Paragraphe ${source.paragraph + 1}`} />
          </h3>
          <ControlGroup
            className={s.iconToolbar}
            aria-label="Actions du paragraphe"
          >
            <Icon
              label={reveal ? "Filtrer les points" : "Tous les points"}
              aria-pressed={reveal}
              onClick={() => {
                setOverlap(null);
                setSelectedWord(null);
                setReveal(!reveal);
                setDetailTab("points");
                setPointPage(0);
                setFeatureIndex(null);
              }}
            >
              {reveal ? (
                <ChevronsDownUp size={18} />
              ) : (
                <ChevronsUpDown size={18} />
              )}
            </Icon>
            <Icon
              label="Écouter le paragraphe"
              onClick={() =>
                void playFrenchAudio(source.text, {
                  source: { title: "Votre texte" },
                })
              }
            >
              <ListenIcon size={16} />
            </Icon>
          </ControlGroup>
        </div>
        <div
          className={s.detailTabs}
          role="tablist"
          aria-label="Comprendre le paragraphe"
        >
          {(
            [
              ["meaning", "Le sens"],
              ["translation", "Traduction"],
              ["points", "À retenir"],
            ] as const
          ).map(([tab, label]) => (
            <TooltipButton
              key={tab}
              role="tab"
              tooltip={label}
              aria-selected={detailTab === tab}
              className={detailTab === tab ? s.activeTab : ""}
              onClick={() => {
                setDetailTab(tab);
                setFeatureIndex(null);
                setSelectedWord(null);
              }}
            >
              {label}
            </TooltipButton>
          ))}
        </div>
        <section role="tabpanel" className={s.detailBody}>
          {detailTab === "meaning" && (
            <>
              <h4 className={s.sectionEyebrow}>
                <T text="L’idée principale" />
              </h4>
              <LearningCopy
                lead
                text={concise(meaning(result.meaning))}
                language={language}
              />
              <h4 className={s.sectionEyebrow}>
                <T text="Les points utiles" />
              </h4>
              <div className={s.pointList}>
                {result.features.slice(0, 3).map((feature, i) => (
                  <TooltipButton
                    key={i}
                    tooltip={pointLabel(feature)}
                    className={s.pointChoice}
                    onClick={() => {
                      setCombined(false);
                      setOverlap(null);
                      setCategory(feature.category);
                      setDetailTab("points");
                      setReveal(false);
                      const index = result.features
                        .filter((f) => f.category === feature.category)
                        .indexOf(feature);
                      setPointPage(Math.floor(index / 5));
                      setFeatureIndex(index);
                    }}
                  >
                    <CategoryGlyph category={feature.category} />
                    <span className={s.pointLabel}>{pointLabel(feature)}</span>
                    <ChevronRight size={15} />
                  </TooltipButton>
                ))}
              </div>
              {!result.features.length && (
                <p className="muted">
                  <T text="Un passage simple : explorez librement les mots dans le texte." />
                </p>
              )}
            </>
          )}
          {detailTab === "translation" && (
            <>
              <h4>
                <T text="Traduction en anglais" />
              </h4>
              <p className={s.translation}>
                <T text={result.translation} lang="en" />
              </p>
            </>
          )}
          {detailTab === "points" && combined && overlap?.id === result.id ? (
            <div className={s.overlapLessons}>
              <TooltipButton
                tooltip="Retour aux points"
                className={s.backToPoints}
                onClick={() => setOverlap(null)}
              >
                <ChevronLeft size={15} />
                Retour aux points
              </TooltipButton>
              <div className={s.sourceQuote}>
                <T text={source.text.slice(overlap.from, overlap.to)} />
              </div>
              {result.words
                .filter(
                  (w) =>
                    w.start < overlap.to &&
                    w.end > overlap.from &&
                    vocabulary.some((v) => v.lemma === w.lemma),
                )
                .map((w) => (
                  <section key={w.start} className={s.lessonSection}>
                    <h5>
                      <CategoryGlyph category="vocabulary" /> Vocabulaire ·{" "}
                      <T text={w.lemma} />
                    </h5>
                    <LearningCopy
                      text={meaning(w.meaning)}
                      language={language}
                    />
                  </section>
                ))}
              {result.features
                .filter((f) =>
                  f.anchors.some(
                    (a) => a.start < overlap.to && a.end > overlap.from,
                  ),
                )
                .map((f, i) => (
                  <section key={i} className={s.lessonSection}>
                    <h5>
                      <CategoryGlyph category={f.category} />{" "}
                      {labels[f.category]}
                    </h5>
                    <h4>
                      <T text={pointLabel(f)} />
                    </h4>
                    <LearningCopy
                      text={meaning(f.explanation)}
                      language={language}
                    />
                  </section>
                ))}
            </div>
          ) : (
            detailTab === "points" && (
              <>
                {!focused && !selectedWord && (
                  <h4 className={s.sectionEyebrow}>
                    <T text={reveal ? "Points à retenir" : labels[category]} />
                  </h4>
                )}
                {category === "vocabulary" && !reveal ? (
                  selectedWord ? (
                    <div className={s.focusLesson}>
                      <TooltipButton
                        tooltip="Retour aux points"
                        className={s.backToPoints}
                        onClick={() => setSelectedWord(null)}
                      >
                        <ChevronLeft size={15} />
                        Retour aux points
                      </TooltipButton>
                      <header className={s.lessonHeading}>
                        <span className={s.lessonBadge}>
                          <CategoryGlyph category="vocabulary" />
                          Vocabulaire
                        </span>
                        <h4>
                          <T text={selectedWord.lemma} words={[selectedWord]} />
                        </h4>
                      </header>
                      <section className={s.lessonSection}>
                        <h5>Dans le texte</h5>
                        <div className={s.sourceQuote}>
                          <T text={selectedWord.text} words={[selectedWord]} />
                        </div>
                      </section>
                      <section className={s.lessonSection}>
                        <h5>Le sens ici</h5>
                        <LearningCopy
                          text={meaning(selectedWord.meaning)}
                          language={language}
                        />
                      </section>
                      <section className={s.lessonSection}>
                        <h5>Usage</h5>
                        <LearningCopy
                          text={meaning(selectedWord.role)}
                          language={language}
                        />
                      </section>
                      <div className="row between">
                        <small>{selectedWord.pronunciationSimple}</small>
                        <Icon
                          label={`Ajouter ${selectedWord.lemma}`}
                          disabled={generating || cardBusy}
                          onClick={() =>
                            void safe(() => addWords([selectedWord.lemma]))
                          }
                        >
                          <BookPlus size={15} />
                        </Icon>
                      </div>
                    </div>
                  ) : (
                    <div className={s.pointList}>
                      {vocabulary
                        .filter(
                          (word) =>
                            result.words.some(
                              (item) => item.lemma === word.lemma,
                            ) ||
                            result.features.some(
                              (feature) =>
                                feature.vocabulary?.lemma === word.lemma,
                            ),
                        )
                        .map((word) => (
                          <div key={word.lemma} className={s.selectedLexeme}>
                            <div className="row between">
                              <strong>
                                <T text={word.lemma} words={[word]} />
                              </strong>
                              <Icon
                                label={`Ajouter ${word.lemma}`}
                                disabled={generating || cardBusy}
                                onClick={() =>
                                  void safe(() => addWords([word.lemma]))
                                }
                              >
                                <BookPlus size={14} />
                              </Icon>
                            </div>
                            <p>
                              <T text={meaning(word.meaning)} lang={language} />
                            </p>
                            <small>{word.pronunciationSimple}</small>
                          </div>
                        ))}
                    </div>
                  )
                ) : (
                  <>
                    {focused ? (
                      <div className={s.focusLesson}>
                        <TooltipButton
                          tooltip="Retour aux points"
                          className={s.backToPoints}
                          onClick={() => setFeatureIndex(null)}
                        >
                          <ChevronLeft size={15} />
                          Retour aux points
                        </TooltipButton>
                        <header className={s.lessonHeading}>
                          <span className={s.lessonBadge}>
                            <CategoryGlyph category={focused.category} />
                            {labels[focused.category]}
                          </span>
                          <h4>
                            <T text={pointLabel(focused)} />
                          </h4>
                        </header>
                        <section className={s.lessonSection}>
                          <h5>Dans le texte</h5>
                          <div className={s.quoteStack}>
                            {focused.anchors.map((a, i) => (
                              <div key={i} className={s.sourceQuote}>
                                <T text={a.text} words={result.words} />
                              </div>
                            ))}
                          </div>
                        </section>
                        <section className={s.lessonSection}>
                          <h5>Comment ça fonctionne</h5>
                          <LearningCopy
                            text={concise(meaning(focused.explanation))}
                            language={language}
                          />
                        </section>
                        {focused.formula && (
                          <section className={s.lessonSection}>
                            <h5>Construction</h5>
                            <div className={s.formulaFlow}>
                              {focused.formula
                                .split(/\s*(\+|→)\s*/u)
                                .map((part, i) =>
                                  i % 2 ? null : (
                                    <div className={s.formulaStep} key={i}>
                                      {i > 0 && (
                                        <span
                                          className={s.formulaConnector}
                                          aria-hidden="true"
                                        >
                                          {
                                            focused.formula!.split(
                                              /\s*(\+|→)\s*/u,
                                            )[i - 1]
                                          }
                                        </span>
                                      )}
                                      <span className={s.formulaPart}>
                                        <T text={part} />
                                      </span>
                                    </div>
                                  ),
                                )}
                            </div>
                          </section>
                        )}
                        {focused.example && (
                          <section className={s.lessonSection}>
                            <h5>Un autre exemple</h5>
                            <div className={s.exampleCopy}>
                              <p>
                                <T text={focused.example.fr} />
                              </p>
                              <p>
                                <T text={focused.example.en} lang="en" />
                              </p>
                            </div>
                          </section>
                        )}
                      </div>
                    ) : (
                      <div className={s.pointList}>
                        {visible.map((feature, i) => (
                          <TooltipButton
                            key={i}
                            tooltip={pointLabel(feature)}
                            className={s.pointChoice}
                            onClick={() => setFeatureIndex(pointPage * 5 + i)}
                          >
                            <CategoryGlyph category={feature.category} />
                            <span className={s.pointLabel}>
                              {pointLabel(feature)}
                            </span>
                            <ChevronRight size={15} />
                          </TooltipButton>
                        ))}
                      </div>
                    )}
                    {!points.length && (
                      <p className="muted">
                        <T text="Aucun point particulier dans cette catégorie." />
                      </p>
                    )}
                    {!focused && points.length > 5 && (
                      <div className={s.pagination}>
                        <Icon
                          label="Points précédents"
                          disabled={!pointPage}
                          onClick={() => {
                            setPointPage(pointPage - 1);
                            setFeatureIndex(null);
                          }}
                        >
                          <ChevronLeft size={15} />
                        </Icon>
                        <span>
                          {pointPage + 1} / {Math.ceil(points.length / 5)}
                        </span>
                        <Icon
                          label="Points suivants"
                          disabled={(pointPage + 1) * 5 >= points.length}
                          onClick={() => {
                            setPointPage(pointPage + 1);
                            setFeatureIndex(null);
                          }}
                        >
                          <ChevronRight size={15} />
                        </Icon>
                      </div>
                    )}
                  </>
                )}
              </>
            )
          )}
        </section>
      </article>
    );
  }
  function selectMode(mode: TextMode, fresh = false) {
    setWorkspaceMode(mode);
    setVocabularyOpen(false);
    const url =
      mode === "writing"
        ? `/text-analysis?mode=writing${!fresh && writingId ? `&submission=${encodeURIComponent(writingId)}` : ""}`
        : `/text-analysis${!fresh && record ? `?id=${encodeURIComponent(record.id)}` : ""}`;
    window.history.replaceState(null, "", url);
  }
  async function transferToWriting(text: string) {
    if (writingBusy) return;
    if (
      writingRef.current?.hasDraft() &&
      !(await confirm({
        title: "Remplacer le brouillon d’écriture ?",
        message:
          "Ce texte remplacera le brouillon d’écriture conservé sur cet appareil. Les bilans enregistrés restent dans l’historique.",
      }))
    )
      return;
    writingRef.current?.useText(text);
    selectMode("writing", true);
  }
  async function newDocument() {
    const hasDraft =
      workspaceMode === "reading"
        ? !!draft.trim()
        : writingRef.current?.hasDraft();
    if (
      hasDraft &&
      !(await confirm({
        title: "Commencer un nouveau texte ?",
        message:
          "Le brouillon actuel sera effacé. Vos analyses et bilans enregistrés restent dans l’historique.",
      }))
    )
      return;
    if (workspaceMode === "writing") writingRef.current?.reset();
    else {
      run.current++;
      cardRun.current++;
      recordId.current = null;
      setRecord(null);
      setDraft("");
      setJob(null);
      setPrompt("");
      setCardPrompt("");
      setError("");
    }
    selectMode(workspaceMode, true);
  }
  return (
    <div className={`${s.workspace} ${d.page}`} data-screen="text-analysis">
      <PageWash />
      <header className={d.head}>
        <div className={d.headCopy}>
          <span className={d.headLabel}>
            <AnalyseIcon size={iconSize.md} aria-hidden="true" /> Analyse de
            texte
          </span>
          <h1>
            <T
              text={
                workspaceMode === "writing"
                  ? "Écrire et affiner votre français"
                  : record
                    ? "Votre lecture"
                    : "Que souhaitez-vous comprendre ?"
              }
            />
          </h1>
        </div>
        <div className={d.headTools}>
          <Tabs
            label="Mode de texte"
            size="row"
            value={workspaceMode}
            onChange={(next) => selectMode(next)}
            items={[
              {
                id: "reading",
                label: (
                  <>
                    <span className={d.wide}>Comprendre un texte</span>
                    <span className={d.narrow}>Comprendre</span>
                  </>
                ),
                ariaLabel: "Comprendre un texte",
                icon: <AnalyseIcon size={iconSize.md} aria-hidden="true" />,
              },
              {
                id: "writing",
                label: (
                  <>
                    <span className={d.wide}>Écriture libre</span>
                    <span className={d.narrow}>Écrire</span>
                  </>
                ),
                ariaLabel: "Écriture libre",
                icon: <EditIcon size={iconSize.md} aria-hidden="true" />,
              },
            ]}
          />
          <ControlGroup aria-label="Actions du texte">
            <ControlButton
              variant="icon"
              tooltip="Afficher ou masquer l’historique"
              aria-expanded={historyOpen}
              disabled={generating || writingBusy}
              onClick={() => {
                setVocabularyOpen(false);
                setHistoryOpen(!historyOpen);
              }}
            >
              <HistoryIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Nouveau texte"
              disabled={generating || cardBusy || writingBusy}
              onClick={() => void newDocument()}
            >
              <AddIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </div>
      </header>
      {historyOpen && (
        <TextHistory
          revision={historyRevision}
          currentReading={record?.id}
          currentWriting={writingId}
          onClose={() => setHistoryOpen(false)}
          onOpen={(item) => {
            setHistoryOpen(false);
            setWorkspaceMode(item.mode);
            if (item.mode === "reading") void open(item.id);
            else void writingRef.current?.open(item.id);
          }}
          onDeleteMany={async (items) => {
            setError("");
            if (
              !(await confirm({
                title: `Supprimer ${items.length} texte${items.length > 1 ? "s" : ""} ?`,
                message:
                  "Les analyses et les écrits choisis seront supprimés définitivement. Les mots ajoutés au vocabulaire et votre brouillon sont conservés.",
                destructive: true,
              }))
            )
              return;
            let failed = 0;
            for (const item of items) {
              try {
                if (item.mode === "reading") {
                  await request(`/api/text-analysis/${item.id}`, "DELETE");
                  if (recordId.current === item.id) {
                    run.current++;
                    cardRun.current++;
                    recordId.current = null;
                    setRecord(null);
                    setJob(null);
                    setPrompt("");
                  }
                } else {
                  await request(
                    `/api/writing/submissions/${item.id}`,
                    "DELETE",
                  );
                  if (writingId === item.id)
                    writingRef.current?.dismissResult();
                }
              } catch {
                failed++;
              }
            }
            await refreshHistory();
            if (failed)
              setError(
                `${failed} texte${failed > 1 ? "s n’ont" : " n’a"} pas pu être supprimé${failed > 1 ? "s" : ""}.`,
              );
          }}
          onDelete={async (item) => {
            // The history stays open: deleting is part of tidying it (12.17).
            setError("");
            try {
              if (item.mode === "reading") await remove(item.id);
              else if (
                await confirm({
                  title: "Supprimer cet écrit ?",
                  message:
                    "Le texte évalué et son bilan seront supprimés. Votre brouillon est conservé sur cet appareil.",
                  destructive: true,
                })
              ) {
                await request(`/api/writing/submissions/${item.id}`, "DELETE");
                if (writingId === item.id) writingRef.current?.dismissResult();
                await refreshHistory();
              }
            } catch (issue) {
              setError(
                issue instanceof Error
                  ? issue.message
                  : "Suppression impossible.",
              );
            }
          }}
        />
      )}
      <ErrorMessage
        message={
          error || (workspaceMode === "reading" ? record?.error || "" : "")
        }
        report="Text analysis"
      />
      <div hidden={workspaceMode !== "writing"}>
        <FreeWriting
          active={workspaceMode === "writing"}
          transferDisabled={generating || cardBusy}
          ref={writingRef}
          onSaved={refreshHistory}
          onEntryChange={setWritingId}
          onBusyChange={setWritingBusy}
          onTransfer={async (text) => {
            if (generating || cardBusy) return;
            if (
              draft.trim() &&
              draft !== text &&
              !(await confirm({
                title: "Remplacer le brouillon de lecture ?",
                message:
                  "Ce texte remplacera le brouillon de lecture conservé sur cet appareil. Vos analyses enregistrées restent dans l’historique.",
              }))
            )
              return;
            setDraft(text);
            setRecord(null);
            recordId.current = null;
            selectMode("reading", true);
          }}
        />
      </div>
      <div hidden={workspaceMode !== "reading"}>
        <div className={d.languageRow}>
          <Tabs
            label="Langue d’aide"
            size="row"
            value={language}
            onChange={setLanguage}
            items={[
              {
                id: "en",
                label: "Aide en anglais",
                icon: <TranslateIcon size={iconSize.md} aria-hidden="true" />,
              },
              { id: "fr", label: "Aide en français" },
            ]}
          />
        </div>
        {notice && <p role="status">{notice}</p>}
        {vocabularyOpen && record && (
          <AnchoredPopover
            anchor={vocabularyAnchor}
            label="Vocabulaire à retenir"
            onClose={() => setVocabularyOpen(false)}
          >
            <div className={s.popoverHeading}>
              <h2>
                À retenir <small>{vocabulary.length}</small>
              </h2>
              <Icon
                label="Fermer le vocabulaire"
                onClick={() => setVocabularyOpen(false)}
              >
                <CloseIcon size={15} />
              </Icon>
            </div>
            <div className={s.compactVocabulary}>
              {vocabulary.map((word) => (
                <div key={word.lemma} className={s.compactVocabularyRow}>
                  <input
                    type="checkbox"
                    aria-label={`Sélectionner ${word.lemma}`}
                    checked={vocabSelected.includes(word.lemma)}
                    onChange={(event) =>
                      setVocabSelected(
                        event.target.checked
                          ? [...vocabSelected, word.lemma]
                          : vocabSelected.filter(
                              (value) => value !== word.lemma,
                            ),
                      )
                    }
                  />
                  <div>
                    <strong>
                      <T text={word.lemma} words={[word]} />
                    </strong>
                    <small>
                      <T text={meaning(word.meaning)} lang={language} />
                    </small>
                  </div>
                  <Icon
                    label={`Ajouter ${word.lemma}`}
                    disabled={generating || cardBusy}
                    onClick={() => {
                      setVocabularyOpen(false);
                      void safe(() => addWords([word.lemma]));
                    }}
                  >
                    <BookPlus size={14} />
                  </Icon>
                </div>
              ))}
            </div>
            <div className={s.popoverFooter}>
              <small>{vocabSelected.length} sélectionnés</small>
              <div className="row">
                <Icon
                  label="Ajouter les mots sélectionnés"
                  disabled={!vocabSelected.length || generating || cardBusy}
                  onClick={() => {
                    setVocabularyOpen(false);
                    void safe(() => addWords(vocabSelected));
                  }}
                >
                  <BookPlus size={16} />
                </Icon>
                <Icon
                  label="Ajouter tout le vocabulaire"
                  disabled={generating || cardBusy}
                  onClick={() => {
                    setVocabularyOpen(false);
                    void safe(() => addWords());
                  }}
                >
                  <AddIcon size={16} />
                </Icon>
              </div>
            </div>
          </AnchoredPopover>
        )}
        <div className={s.main}>
          <div className={s.content}>
            {!record ? (
              <TextComposer
                mode="reading"
                initializing={!loaded}
                text={draft}
                onChange={setDraft}
                onSubmit={() => void create()}
                onTransfer={() => transferToWriting(draft)}
                busy={busy}
                disabled={!loaded || !ready || !draft.trim()}
              />
            ) : (
              <>
                <header className={s.recordHeader}>
                  {renaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void safe(async () => {
                          const next = await patch<AnalysisRecord>(
                            `/api/text-analysis/${record.id}`,
                            { action: "rename", title },
                          );
                          setRecord(next);
                          setRenaming(false);
                          await refreshHistory();
                        });
                      }}
                    >
                      <input
                        aria-label="Titre de l’analyse"
                        maxLength={100}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        autoFocus
                      />
                      <Icon label="Enregistrer le titre" type="submit">
                        <CorrectIcon size={16} />
                      </Icon>
                      <Icon label="Annuler" onClick={() => setRenaming(false)}>
                        <CloseIcon size={16} />
                      </Icon>
                    </form>
                  ) : (
                    <div>
                      <span className={d.headLabel}>
                        <T text="Votre texte" />
                      </span>
                      <h2>
                        <T
                          text={
                            record.title.length > 65
                              ? record.title
                                  .slice(0, 62)
                                  .replace(/\s+\S*$/, "") + "…"
                              : record.title
                          }
                        />
                      </h2>
                    </div>
                  )}
                  <div className={s.recordActions}>
                    <ControlButton
                      size="row"
                      icon={<EditIcon size={15} />}
                      disabled={generating || writingBusy}
                      onClick={() => transferToWriting(record.source)}
                    >
                      Écrire à partir de ce texte
                    </ControlButton>
                    <ControlGroup
                      className={s.iconToolbar}
                      aria-label="Actions de l’analyse"
                    >
                      <Icon
                        label="Renommer"
                        onClick={() => {
                          setTitle(record.title);
                          setRenaming(true);
                        }}
                      >
                        <TextCursorInput size={16} />
                      </Icon>
                      <Icon
                        label="Copier le texte"
                        onClick={() =>
                          void safe(async () => {
                            await navigator.clipboard.writeText(record.source);
                            setNotice("Texte copié.");
                          })
                        }
                      >
                        <ClipboardCopy size={16} />
                      </Icon>
                      <Icon
                        label="Créer une nouvelle analyse de ce texte"
                        disabled={generating || cardBusy}
                        onClick={() => void create(record.source)}
                      >
                        <RefreshIcon size={16} />
                      </Icon>
                      <Icon
                        label="Supprimer"
                        onClick={() => void remove(record.id)}
                      >
                        <DeleteIcon size={16} />
                      </Icon>
                    </ControlGroup>
                  </div>
                </header>
                {record.status !== "complete" && (
                  <div className={s.progress} role="status">
                    <span>
                      {generating ? (
                        <LoadingIcon size={15} className="spin" />
                      ) : (
                        <CorrectIcon size={15} />
                      )}{" "}
                      <T
                        text={
                          busy
                            ? "Analyse en cours"
                            : statuses[record.status] || record.status
                        }
                      />{" "}
                      · {completed}/{record.chunks.length}{" "}
                      <T text="sections enregistrées" />
                    </span>
                    <progress value={completed} max={record.chunks.length} />
                    {generating ? (
                      <Icon
                        label="Arrêter l’analyse"
                        onClick={() => void stop()}
                      >
                        <StopIcon size={16} />
                      </Icon>
                    ) : (
                      record.status !== "complete" && (
                        <Icon
                          label="Reprendre l’analyse"
                          disabled={cardBusy}
                          onClick={() => void advance(record)}
                        >
                          <PlayIcon size={16} />
                        </Icon>
                      )
                    )}
                  </div>
                )}
                {prompt && (
                  <section className={s.composer}>
                    <ManualExchange
                      renderText={(text) => <T text={text} />}
                      prompt={prompt}
                      response={manual}
                      setResponse={setManual}
                    />
                    <ControlButton
                      variant="primary"
                      aria-label="Valider la réponse"
                      disabled={!manual.trim() || busy}
                      onClick={() => {
                        setManual("");
                        void advance(record, manual);
                      }}
                    >
                      <CorrectIcon size={18} /> Valider l’analyse
                    </ControlButton>
                  </section>
                )}
                {summary && sources.length > 1 && (
                  <section className={s.overview}>
                    <h3>
                      <T text="Le sens du passage" />
                    </h3>
                    <p>
                      <T text={meaning(summary.meaning)} lang={language} />
                    </p>
                    <Disclosure
                      title={<T text="Traduction complète en anglais" />}
                    >
                      <p className={s.translation}>
                        <T text={summary.translation} lang="en" />
                      </p>
                    </Disclosure>
                  </section>
                )}
                <div className={`${d.desk} ${detailOpen ? d.deskOpen : ""}`}>
                  <Surface
                    as="section"
                    material="panel"
                    padding="none"
                    className={`${s.passage} ${d.passage}`}
                    ref={passageCard}
                  >
                    <p className={d.hint}>
                      <T text="Cliquez sur un surlignage pour son explication. Survolez les mots ; clic droit pour leurs options." />
                    </p>
                    <div className={s.original}>
                      {sources.map((source, i) => (
                        <div key={source.id}>
                          {record.source.slice(
                            i ? sources[i - 1].end : 0,
                            source.start,
                          )}
                          {passage(source)}
                        </div>
                      ))}
                      {record.source.slice(sources.at(-1)?.end || 0)}
                    </div>
                  </Surface>
                  <ControlGroup className={d.rail} ref={railRef} role="toolbar" aria-orientation="vertical" aria-label="Surligner">
                    {railItems.map(([key, label, icon]) => {
                      const pressed =
                        key === "all"
                          ? combined
                          : !combined && category === key;
                      return (
                        <ControlButton
                          variant="icon"
                          key={key}
                          tooltip={
                            key === "all" ? "Toutes les catégories" : label
                          }
                          aria-label={`Surligner : ${label}`}
                          aria-pressed={pressed}
                          tinted={pressed}
                          className={d.railButton}
                          data-kind={key}
                          onClick={() => {
                            setDetailOpen(true);
                            setOverlap(null);
                            setSelectedWord(null);
                            setFeatureIndex(null);
                            setDetailTab("points");
                            if (key === "all") {
                              setCombined(true);
                              setReveal(true);
                            } else {
                              setCombined(false);
                              setCategory(key);
                              setPointPage(0);
                              setReveal(false);
                            }
                          }}
                        >
                          {icon}
                        </ControlButton>
                      );
                    })}
                    {!!vocabulary.length && (
                      <ControlButton
                        variant="icon"
                        ref={vocabularyAnchor}
                        tooltip={`Vocabulaire à retenir (${vocabulary.length})`}
                        aria-label={`Vocabulaire à retenir (${vocabulary.length})`}
                        aria-expanded={vocabularyOpen}
                        className={d.railButton}
                        onClick={() => {
                          setHistoryOpen(false);
                          setVocabularyOpen(!vocabularyOpen);
                        }}
                      >
                        <SaveWordIcon size={iconSize.md} />
                        <span className={d.railCount}>{vocabulary.length}</span>
                      </ControlButton>
                    )}
                    {!detailOpen && (
                      <ControlButton
                        variant="icon"
                        tooltip="Ouvrir l’explication"
                        aria-label="Ouvrir l’explication"
                        className={d.railButton}
                        onClick={() => setDetailOpen(true)}
                      >
                        <AnalyseIcon size={iconSize.md} />
                      </ControlButton>
                    )}
                  </ControlGroup>
                  {detailOpen && (
                    <Surface
                      as="section"
                      material="panel"
                      padding="none"
                      className={`${s.details} ${d.panel} motion-fade-in`}
                      aria-label="Détail de l’analyse"
                    >
                      <div className={d.panelClose}>
                        <ControlButton
                          variant="icon"
                          tooltip="Fermer l’explication"
                          onClick={() => setDetailOpen(false)}
                        >
                          <CloseIcon size={iconSize.md} />
                        </ControlButton>
                      </div>
                      {activeResult ? (
                        paragraphDetail(activeResult)
                      ) : (
                        <div className={s.detailEmpty}>
                          {generating ? (
                            <LoadingIcon size={iconSize.xl} className="spin" />
                          ) : (
                            <AnalyseIcon size={iconSize.xl} />
                          )}
                          <h3>
                            <T
                              text={
                                busy
                                  ? "Votre première explication arrive"
                                  : "Choisissez un paragraphe"
                              }
                            />
                          </h3>
                          <p>
                            <T
                              text={
                                busy
                                  ? "Le sens, la traduction et la grammaire apparaîtront ici, section par section."
                                  : selected
                                    ? "Ce paragraphe n’a pas encore été analysé. Reprenez la génération pour découvrir son sens."
                                    : "Les numéros du texte ouvrent les points utiles de chaque paragraphe."
                              }
                            />
                          </p>
                          {record.status !== "complete" && !busy && (
                            <Icon
                              label="Reprendre l’analyse"
                              disabled={cardBusy}
                              onClick={() => void advance(record)}
                            >
                              <PlayIcon size={iconSize.md} />
                            </Icon>
                          )}
                        </div>
                      )}
                    </Surface>
                  )}
                </div>
                {job && (
                  <section className={s.cardJob} role="status">
                    <div className="row between">
                      <h3>
                        <T text="Fiches de vocabulaire" />
                      </h3>
                      {cardBusy ? (
                        <Icon
                          label="Mettre les fiches en pause après la section actuelle"
                          onClick={() => {
                            cardRun.current++;
                            setCardBusy(false);
                          }}
                        >
                          <StopIcon size={16} />
                        </Icon>
                      ) : (
                        !job.ready && (
                          <Icon
                            label="Reprendre les fiches"
                            disabled={busy}
                            onClick={() => void advanceCards(job, record.id)}
                          >
                            <PlayIcon size={16} />
                          </Icon>
                        )
                      )}
                    </div>
                    <p>
                      {job.completed + job.skipped}/{job.total}{" "}
                      <T text="fiches préparées" />{" "}
                      {job.currentWord && <T text={job.currentWord} />}
                    </p>
                    <progress
                      value={job.completed + job.skipped}
                      max={Math.max(1, job.total)}
                    />
                    {job.failures.map((f, i) => (
                      <p key={i}>
                        <T text={f.word || "Mot"} /> · {f.error}
                      </p>
                    ))}
                    {!!job.failed && (
                      <Icon
                        label="Réessayer les fiches échouées"
                        disabled={cardBusy || generating}
                        onClick={() =>
                          void safe(async () => {
                            const next = await post<CardJob>(
                              `/api/text-analysis/${record.id}/vocabulary`,
                              { action: "retry", provider },
                            );
                            setJob(next);
                            await advanceCards(next, record.id);
                          })
                        }
                      >
                        <RefreshIcon size={17} />
                      </Icon>
                    )}
                    {!!job.failed && (
                      <ReportFailureButton where="Text analysis: word cards" error={`${job.failed} word cards failed`} />
                    )}
                    {cardPrompt && (
                      <>
                        <ManualExchange
                          renderText={(text) => <T text={text} />}
                          prompt={cardPrompt}
                          response={cardResponse}
                          setResponse={setCardResponse}
                        />
                        <Icon
                          label="Valider la fiche"
                          disabled={cardBusy || !cardResponse.trim()}
                          onClick={() => {
                            setCardResponse("");
                            void advanceCards(job, record.id, cardResponse);
                          }}
                        >
                          <CorrectIcon size={17} />
                        </Icon>
                      </>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
