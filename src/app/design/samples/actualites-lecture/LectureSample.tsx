"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import SoundBars from "@/components/ui/SoundBars";
import Badge from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/Progress";
import TooltipButton from "@/components/ui/TooltipButton";
import {
  BackIcon,
  CloseIcon,
  ComprehensionIcon,
  ConnectorIcon,
  ConstructionIcon,
  ContinueIcon,
  DisclosureIcon,
  ExpressionIcon,
  FinishIcon,
  ListenIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  SaveWordIcon,
  SourceIcon,
  StatusIcon,
  VerbIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { useSideGlide } from "@/lib/use-glide";
import { EasyNewsCategoryIcon, easyNewsCategoryStyle } from "@/components/easy-news/EasyNewsCategory";
import type { EasyNewsDailyDigest } from "@/lib/easy-news-digest";
import s from "./sample.module.css";

type Pack = {
  keyVocabulary?: { french: string; cefrLevel: string; english: string; definitionFrench: string; partOfSpeech: string; context: string }[];
  verbs?: { verb: string; cefrLevel: string; tense: string; explanation: string; quote: string }[];
  grammarPoints?: { point: string; cefrLevel: string; explanation: string; quote: string }[];
  connectors?: { connector: string; cefrLevel: string; category: string; explanation: string; quote: string }[];
  keyPhrases?: { phrase: string; cefrLevel: string; explanation: string }[];
  questions?: { questionFrench: string; options: string[]; correctIndex: number; explanation: string }[];
};
export type SampleArticle = {
  id: string;
  title: string;
  category: string;
  sourceName: string;
  publishedAt: string | null;
  imageUrl: string | null;
  easyText: string;
  originalText: string;
  pack: Pack;
};
export type SampleDigest = {
  dateKey: string;
  content: EasyNewsDailyDigest;
  sources: { title: string; source: string; category: string; imageUrl: string | null }[];
};

type Tool = "words" | "verbs" | "grammar" | "connectors" | "phrases" | "questions";
type Row = { id: string; term: string; level: string; kind: string; line: string; more: ReactNode };

function toolRows(pack: Pack, tool: Tool): Row[] {
  if (tool === "words")
    return (pack.keyVocabulary || []).map((item, i) => ({
      id: `w${i}`,
      term: item.french,
      level: item.cefrLevel,
      kind: `${item.partOfSpeech} · ${item.english}`,
      line: item.definitionFrench,
      more: <q className={s.quote}>{item.context}</q>,
    }));
  if (tool === "verbs")
    return (pack.verbs || []).map((item, i) => ({
      id: `v${i}`,
      term: item.verb,
      level: item.cefrLevel,
      kind: item.tense,
      line: item.explanation,
      more: <q className={s.quote}>{item.quote}</q>,
    }));
  if (tool === "grammar")
    return (pack.grammarPoints || []).map((item, i) => ({
      id: `g${i}`,
      term: item.point,
      level: item.cefrLevel,
      kind: "Grammaire",
      line: item.explanation,
      more: <q className={s.quote}>{item.quote}</q>,
    }));
  if (tool === "connectors")
    return (pack.connectors || []).map((item, i) => ({
      id: `c${i}`,
      term: item.connector,
      level: item.cefrLevel,
      kind: item.category,
      line: item.explanation,
      more: <q className={s.quote}>{item.quote}</q>,
    }));
  if (tool === "phrases")
    return (pack.keyPhrases || []).map((item, i) => ({
      id: `p${i}`,
      term: item.phrase,
      level: item.cefrLevel,
      kind: "Locution",
      line: item.explanation,
      more: null,
    }));
  return [];
}

const TOOLS: { id: Tool; label: string; icon: ReactNode; note: string }[] = [
  { id: "words", label: "Mots", icon: <WordIcon size={iconSize.md} />, note: "Les mots utiles du texte" },
  { id: "verbs", label: "Verbes", icon: <VerbIcon size={iconSize.md} />, note: "Les verbes et leurs temps" },
  { id: "grammar", label: "Grammaire", icon: <ConstructionIcon size={iconSize.md} />, note: "Les structures à remarquer" },
  { id: "connectors", label: "Connecteurs", icon: <ConnectorIcon size={iconSize.md} />, note: "Comment le texte s’enchaîne" },
  { id: "phrases", label: "Locutions", icon: <ExpressionIcon size={iconSize.md} />, note: "Les expressions toutes faites" },
  { id: "questions", label: "Questions", icon: <ComprehensionIcon size={iconSize.md} />, note: "Vérifier votre compréhension" },
];

const longDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";

/** The text with the pack's words marked, so the tools have something to point at. */
function MarkedText({ text, pack }: { text: string; pack: Pack }) {
  const terms = [
    ...(pack.keyVocabulary || []).map((item) => item.french),
    ...(pack.connectors || []).map((item) => item.connector),
  ]
    .filter((term) => term.length > 2)
    .sort((a, b) => b.length - a.length);
  const paragraphs = text.split(/\n\s*\n/).filter(Boolean);
  return (
    <>
      {paragraphs.map((paragraph, index) => {
        const parts: ReactNode[] = [];
        let rest = paragraph;
        let key = 0;
        while (rest) {
          let best: { at: number; term: string } | null = null;
          for (const term of terms) {
            const at = rest.toLocaleLowerCase("fr").indexOf(term.toLocaleLowerCase("fr"));
            if (at >= 0 && (!best || at < best.at)) best = { at, term };
          }
          if (!best) {
            parts.push(rest);
            break;
          }
          parts.push(rest.slice(0, best.at));
          parts.push(
            <mark key={key++} className={s.mark}>
              {rest.slice(best.at, best.at + best.term.length)}
            </mark>,
          );
          rest = rest.slice(best.at + best.term.length);
        }
        return <p key={index}>{parts}</p>;
      })}
    </>
  );
}

function ToolRows({ rows }: { rows: Row[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className={s.toolRows}>
      {rows.map((row) => (
        <div key={row.id} className={s.toolRow} data-open={open === row.id || undefined}>
          <SurfaceButton className={s.toolRowHead} aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>
            <span className={s.term}>
              {row.term} <Badge>{row.level}</Badge>
            </span>
            <span className={s.kind}>{row.kind}</span>
            <span className={s.line}>{row.line}</span>
            <DisclosureIcon size={iconSize.sm} className={s.disclosure} aria-hidden="true" />
          </SurfaceButton>
          {open === row.id && (
            <div className={`${s.toolRowMore} motion-unfold`}>
              {row.more}
              <ControlGroup aria-label={`Outils : ${row.term}`}>
                <ControlButton variant="icon" tooltip={`Écouter : ${row.term}`}>
                  <ListenIcon size={iconSize.md} />
                </ControlButton>
                <ControlButton variant="icon" tooltip={`Garder « ${row.term} » dans le vocabulaire`}>
                  <SaveWordIcon size={iconSize.md} />
                </ControlButton>
              </ControlGroup>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Questions({ pack }: { pack: Pack }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  return (
    <ol className={s.questions}>
      {(pack.questions || []).map((question, q) => (
        <li key={q}>
          <span className={s.questionText}>{question.questionFrench}</span>
          <div className={s.options}>
            {question.options.map((option, o) => {
              const chosen = answers[q] === o;
              const verdict = answers[q] === undefined ? undefined : o === question.correctIndex ? "right" : chosen ? "wrong" : undefined;
              return (
                <SurfaceButton
                  key={o}
                  className={s.option}
                  aria-pressed={chosen}
                  data-verdict={verdict}
                  onClick={() => setAnswers({ ...answers, [q]: o })}
                >
                  <span className={s.optionLetter}>{"ABCD"[o]}</span>
                  {option}
                </SurfaceButton>
              );
            })}
          </div>
          {answers[q] !== undefined && <p className={`${s.explain} motion-unfold`}>{question.explanation}</p>}
        </li>
      ))}
    </ol>
  );
}

function ArticleHead({ article, compact = false }: { article: SampleArticle; compact?: boolean }) {
  return (
    <header className={`${s.articleHead} ${compact ? s.articleHeadCompact : ""}`} style={easyNewsCategoryStyle(article.category)}>
      {article.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={article.imageUrl} alt="" className={s.banner} />
      )}
      <div className={s.articleHeadCopy}>
        <ControlLink href="/easy-news" icon={<BackIcon size={iconSize.sm} />}>
          Toutes les actualités
        </ControlLink>
        <span className={s.rubric}>
          <EasyNewsCategoryIcon category={article.category} size={iconSize.sm} />
          {article.category} · {article.sourceName} · {longDate(article.publishedAt)}
        </span>
        <h1>{article.title}</h1>
      </div>
    </header>
  );
}

/** Direction A, « Le bureau »: the text leads alone; a rail of tools beside it opens one panel next to it. */
function ArticleDesk({ article }: { article: SampleArticle }) {
  const [version, setVersion] = useState<"easy" | "source">("easy");
  const [tool, setTool] = useState<Tool | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  useSideGlide([card, rail], tool);
  const active = TOOLS.find((item) => item.id === tool);
  return (
    <>
      <ArticleHead article={article} />
      <div className={`${s.desk} ${tool ? s.deskOpen : ""}`}>
        <Surface material="panel" padding="none" className={s.readingCard} ref={card}>
          <div className={s.readingBar}>
            <ControlButton variant="icon" size="row" tinted className={s.listen} tooltip="Écouter l’article">
              <ListenIcon size={iconSize.md} />
            </ControlButton>
            <Tabs
              label="Version de l’article"
              size="row"
              value={version}
              onChange={setVersion}
              items={[
                { id: "easy", label: "Français facile" },
                { id: "source", label: "Original" },
              ]}
            />
            <ControlButton variant="icon" size="row" tooltip={`Lire chez ${article.sourceName}`}>
              <SourceIcon size={iconSize.md} />
            </ControlButton>
          </div>
          <div className={s.reading} lang="fr">
            <MarkedText text={version === "easy" ? article.easyText : article.originalText} pack={article.pack} />
          </div>
          <div className={s.readingFoot}>
            <ControlButton size="row" icon={<FinishIcon size={iconSize.md} />} tinted className={s.listen}>
              Marquer comme étudié
            </ControlButton>
          </div>
        </Surface>
        <div className={s.rail} ref={rail} role="toolbar" aria-label="Outils de l’article" aria-orientation="vertical">
          {TOOLS.map((item) => (
            <TooltipButton
              key={item.id}
              tooltip={item.label}
              aria-label={item.label}
              aria-pressed={tool === item.id}
              className={s.railButton}
              onClick={() => setTool(tool === item.id ? null : item.id)}
            >
              {item.icon}
            </TooltipButton>
          ))}
        </div>
        {active && (
          <Surface as="aside" material="panel" padding="none" className={`${s.panel} motion-fade-in`} aria-label={active.label}>
            <header className={s.panelHead}>
              <span className={s.panelMark}>{active.icon}</span>
              <span className={s.panelTitles}>
                <strong>{active.label}</strong>
                <span>{active.note}</span>
              </span>
              <ControlButton variant="icon" tooltip="Fermer le panneau" onClick={() => setTool(null)}>
                <CloseIcon size={iconSize.md} />
              </ControlButton>
            </header>
            {active.id === "questions" ? <Questions pack={article.pack} /> : <ToolRows rows={toolRows(article.pack, active.id)} />}
          </Surface>
        )}
      </div>
    </>
  );
}

/** Direction B, « Lire, comprendre, vérifier »: three steps, one at a time, full width. */
function ArticleSteps({ article }: { article: SampleArticle }) {
  const [step, setStep] = useState<"read" | "words" | "check">("read");
  const [version, setVersion] = useState<"easy" | "source">("easy");
  return (
    <>
      <ArticleHead article={article} compact />
      <Surface material="panel" padding="none" className={s.steps}>
        <Tabs
          label="Étapes de l’article"
          fill
          size="row"
          value={step}
          onChange={setStep}
          items={[
            { id: "read", label: "1 · Lire", icon: <WordIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "words", label: "2 · Comprendre les mots", icon: <ConstructionIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "check", label: "3 · Vérifier", icon: <ComprehensionIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
      </Surface>
      {step === "read" && (
        <Surface material="panel" padding="none" className={`${s.stepBody} motion-step-forward`}>
          <div className={s.readingBar}>
            <ControlButton variant="icon" size="row" tinted className={s.listen} tooltip="Écouter l’article">
              <ListenIcon size={iconSize.md} />
            </ControlButton>
            <Tabs
              label="Version de l’article"
              size="row"
              value={version}
              onChange={setVersion}
              items={[
                { id: "easy", label: "Français facile" },
                { id: "source", label: "Original" },
              ]}
            />
          </div>
          <div className={s.reading} lang="fr">
            <MarkedText text={version === "easy" ? article.easyText : article.originalText} pack={article.pack} />
          </div>
          <div className={s.readingFoot}>
            <ControlButton size="row" icon={<ContinueIcon size={iconSize.md} />} onClick={() => setStep("words")}>
              Comprendre les mots
            </ControlButton>
          </div>
        </Surface>
      )}
      {step === "words" && (
        <div className={`${s.glossary} motion-step-forward`}>
          {TOOLS.filter((item) => item.id !== "questions").map((item) => (
            <Surface key={item.id} as="section" material="panel" padding="none" className={s.glossaryGroup} aria-label={item.label}>
              <h2 className={s.glossaryHead}>
                <span className={s.panelMark}>{item.icon}</span>
                {item.label}
                <span className={s.count}>{toolRows(article.pack, item.id).length}</span>
              </h2>
              <ToolRows rows={toolRows(article.pack, item.id)} />
            </Surface>
          ))}
        </div>
      )}
      {step === "check" && (
        <Surface material="panel" padding="none" className={`${s.stepBody} motion-step-forward`}>
          <Questions pack={article.pack} />
        </Surface>
      )}
    </>
  );
}

const order = (value: number) => ({ "--motion-order": value }) as CSSProperties;

/** Résumé A, « Le journal parlé »: listening leads; one section on stage, the chapters beside, a player bar. */
function DigestRadio({ digest }: { digest: SampleDigest }) {
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const sections = digest.content.sections;
  const section = sections[current];
  const source = digest.sources[section.sourceIndex - 1];
  return (
    <div className={s.radio}>
      <header className={s.digestHead}>
        <span className={s.digestLabel}>Le résumé du jour · {new Date(`${digest.dateKey}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</span>
        <h1>{digest.content.headline}</h1>
        <p>{digest.content.subtitle}</p>
      </header>
      <div className={s.radioBody}>
        <Surface
          as="article"
          material="panel"
          padding="none"
          className={`${s.stage} motion-fade-in`}
          key={current}
          style={easyNewsCategoryStyle(source?.category || "")}
        >
          {source?.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={source.imageUrl} alt="" className={s.stagePhoto} />
          )}
          <div className={s.stageCopy}>
            <span className={s.rubric}>
              <EasyNewsCategoryIcon category={source?.category || ""} size={iconSize.sm} />
              {source?.category} · {source?.source}
            </span>
            <p className={s.stageText} lang="fr">
              {section.summary}
            </p>
            <ControlLink href="/easy-news" tinted className={s.stageGo} icon={<ContinueIcon size={iconSize.md} />}>
              Lire l’article
            </ControlLink>
          </div>
        </Surface>
        <Surface as="nav" material="panel" padding="none" className={s.chapterList} aria-label="Les sujets du résumé">
          {sections.map((item, index) => {
            const src = digest.sources[item.sourceIndex - 1];
            return (
              <SurfaceButton
                key={index}
                className={s.chapter}
                aria-current={index === current ? "true" : undefined}
                style={{ ...order(index), ...easyNewsCategoryStyle(src?.category || "") }}
                onClick={() => setCurrent(index)}
              >
                <span className={s.chapterNumber}>{index === current && playing ? <SoundBars /> : index + 1}</span>
                <span className={s.chapterCopy}>
                  <span className={s.rubric}>
                    <EasyNewsCategoryIcon category={src?.category || ""} size={iconSize.xs} />
                    {src?.category}
                  </span>
                  <span className={s.chapterTitle}>{src?.title}</span>
                </span>
              </SurfaceButton>
            );
          })}
        </Surface>
      </div>
      <Surface material="panel" padding="none" className={s.playerBar}>
        <ControlGroup aria-label="Lecture du résumé">
          <ControlButton variant="icon" tooltip="Sujet précédent" disabled={current === 0} onClick={() => setCurrent(current - 1)}>
            <PreviousIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Sujet suivant" disabled={current === sections.length - 1} onClick={() => setCurrent(current + 1)}>
            <NextIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
        <ControlButton
          variant="icon"
          size="comfortable"
          tinted
          className={s.play}
          tooltip={playing ? "Mettre en pause" : "Écouter le résumé"}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <PauseIcon size={iconSize.lg} /> : <PlayIcon size={iconSize.lg} />}
        </ControlButton>
        <div className={s.playerProgress}>
          <span>
            Sujet {current + 1} sur {sections.length}
          </span>
          <ProgressBar label="Avancement du résumé" value={current + 1} max={sections.length} colour="var(--aura-indigo)" />
        </div>
        <span className={s.playerMeta}>Voix gratuite · environ 6 min</span>
      </Surface>
    </div>
  );
}

/** Résumé B, « La lettre du matin »: reading leads; one editorial column with a slim audio bar on top. */
function DigestLetter({ digest }: { digest: SampleDigest }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className={s.letter}>
      <Surface material="panel" padding="none" className={s.letterBar}>
        <ControlButton
          variant="icon"
          size="row"
          tinted
          className={s.play}
          tooltip={playing ? "Mettre en pause" : "Écouter la lettre"}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <PauseIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
        </ControlButton>
        <span className={s.letterBarText}>{playing ? <><SoundBars /> En lecture · l’introduction</> : "Écouter toute la lettre · environ 6 min"}</span>
        <ProgressBar label="Avancement" value={playing ? 1 : 0} max={8} colour="var(--aura-indigo)" />
      </Surface>
      <Surface as="article" material="panel" padding="none" className={s.letterPage}>
        <span className={s.digestLabel}>
          Le résumé du jour · {new Date(`${digest.dateKey}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
        </span>
        <h1>{digest.content.headline}</h1>
        <p className={s.letterSub}>{digest.content.subtitle}</p>
        <p className={s.letterIntro} lang="fr">
          {digest.content.introduction}
        </p>
        <ol className={s.letterSections}>
          {digest.content.sections.map((section, index) => {
            const src = digest.sources[section.sourceIndex - 1];
            return (
              <li key={index} style={easyNewsCategoryStyle(src?.category || "")} className="motion-enter">
                {src?.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src.imageUrl} alt="" className={s.letterPhoto} />
                )}
                <div>
                  <span className={s.rubric}>
                    <EasyNewsCategoryIcon category={src?.category || ""} size={iconSize.sm} />
                    {src?.category} · {src?.source}
                  </span>
                  <p lang="fr">{section.summary}</p>
                  <ControlLink href="/easy-news" variant="quiet" icon={<ContinueIcon size={iconSize.sm} />}>
                    Lire l’article
                  </ControlLink>
                </div>
              </li>
            );
          })}
        </ol>
        <p className={s.letterClosing} lang="fr">
          {digest.content.closing}
        </p>
      </Surface>
    </div>
  );
}

export default function LectureSample({ article, digest }: { article: SampleArticle | null; digest: SampleDigest | null }) {
  const [view, setView] = useState<"desk" | "steps" | "radio" | "letter">("desk");
  return (
    <div className={s.page}>
      <PageWash />
      <p className={s.sampleNote} role="note">
        <StatusIcon size={iconSize.sm} aria-hidden="true" />
        Échantillon 12.17, pas encore l’application : deux directions pour l’article et deux pour le résumé du
        jour, sur un article et un résumé réels déjà enregistrés. Rien n’est généré ici.
      </p>
      <Tabs
        label="Direction"
        size="row"
        value={view}
        onChange={setView}
        items={[
          { id: "desk", label: "Article A · Le bureau" },
          { id: "steps", label: "Article B · En trois étapes" },
          { id: "radio", label: "Résumé A · Le journal parlé" },
          { id: "letter", label: "Résumé B · La lettre du matin" },
        ]}
      />
      {view === "desk" && article && <ArticleDesk article={article} />}
      {view === "steps" && article && <ArticleSteps article={article} />}
      {view === "radio" && digest && <DigestRadio digest={digest} />}
      {view === "letter" && digest && <DigestLetter digest={digest} />}
    </div>
  );
}
