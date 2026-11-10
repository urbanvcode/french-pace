"use client";

import { useRef, useState, type ReactNode } from "react";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import TooltipButton from "@/components/ui/TooltipButton";
import {
  AddIcon,
  AnalyseIcon,
  CloseIcon,
  ConnectorIcon,
  ConstructionIcon,
  CopyIcon,
  DeleteIcon,
  EditIcon,
  ExpressionIcon,
  HistoryIcon,
  HintIcon,
  ListenIcon,
  StatusIcon,
  TranslateIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { useSideGlide } from "@/lib/use-glide";
import s from "./sample.module.css";

type Bi = { fr: string; en: string };
export type SampleParagraph = {
  text: string;
  sentence: {
    translation: string;
    meaning: Bi;
    words: { start: number; end: number; text: string; lemma: string; meaning: Bi; partOfSpeech?: string }[];
    features: { category: string; title: Bi; explanation: Bi; anchors?: { start: number; end: number; text: string }[] }[];
    nuances?: Bi[];
  };
};

type Tool = "sense" | "words" | "grammar" | "connector" | "expression";
const TOOLS: { id: Tool; label: string; icon: ReactNode }[] = [
  { id: "sense", label: "Le sens", icon: <HintIcon size={iconSize.md} /> },
  { id: "words", label: "Mots", icon: <WordIcon size={iconSize.md} /> },
  { id: "grammar", label: "Grammaire", icon: <ConstructionIcon size={iconSize.md} /> },
  { id: "connector", label: "Connecteurs", icon: <ConnectorIcon size={iconSize.md} /> },
  { id: "expression", label: "Expressions", icon: <ExpressionIcon size={iconSize.md} /> },
];

/** The paragraph with its marks: words underlined, features tinted by kind. */
function Marked({ paragraph, only }: { paragraph: SampleParagraph; only?: Tool }) {
  const marks: { start: number; end: number; kind: string }[] = [];
  if (!only || only === "words")
    for (const word of paragraph.sentence.words) marks.push({ start: word.start, end: word.end, kind: "words" });
  for (const feature of paragraph.sentence.features)
    if (!only || only === feature.category)
      for (const anchor of feature.anchors || []) marks.push({ ...anchor, kind: feature.category });
  marks.sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let cursor = 0;
  marks.forEach((mark, index) => {
    if (mark.start < cursor) return;
    parts.push(paragraph.text.slice(cursor, mark.start));
    parts.push(
      <mark key={index} className={s.mark} data-kind={mark.kind}>
        {paragraph.text.slice(mark.start, mark.end)}
      </mark>,
    );
    cursor = mark.end;
  });
  parts.push(paragraph.text.slice(cursor));
  return <>{parts}</>;
}

function Rows({ paragraph, tool }: { paragraph: SampleParagraph; tool: Tool }) {
  const [open, setOpen] = useState<number | null>(null);
  const items =
    tool === "words"
      ? paragraph.sentence.words.map((word) => ({ term: word.text, kind: word.partOfSpeech || word.lemma, line: word.meaning.fr }))
      : paragraph.sentence.features
          .filter((feature) => feature.category === tool)
          .map((feature) => ({ term: feature.title.fr, kind: feature.anchors?.map((a) => a.text).join(" · ") || "", line: feature.explanation.fr }));
  if (!items.length) return <p className={s.quiet}>Rien de ce genre dans ce paragraphe.</p>;
  return (
    <div className={s.rows}>
      {items.map((item, index) => (
        <SurfaceButton key={index} className={s.row} aria-expanded={open === index} onClick={() => setOpen(open === index ? null : index)}>
          <span className={s.term}>{item.term}</span>
          {item.kind && <span className={s.kind}>{item.kind}</span>}
          {open === index && <span className={`${s.line} motion-unfold`}>{item.line}</span>}
        </SurfaceButton>
      ))}
    </div>
  );
}

function Sense({ paragraph }: { paragraph: SampleParagraph }) {
  const [tab, setTab] = useState<"sense" | "translation" | "keep">("sense");
  return (
    <div className={s.sense}>
      <Tabs
        label="Comprendre le paragraphe"
        fill
        value={tab}
        onChange={setTab}
        items={[
          { id: "sense", label: "Le sens" },
          { id: "translation", label: "Traduction" },
          { id: "keep", label: "À retenir" },
        ]}
      />
      {tab === "sense" && <p className={`${s.big} motion-fade-in`}>{paragraph.sentence.meaning.fr}</p>}
      {tab === "translation" && <p className={`${s.big} motion-fade-in`} lang="en">{paragraph.sentence.translation}</p>}
      {tab === "keep" && (
        <ul className={`${s.keep} motion-fade-in`}>
          {(paragraph.sentence.nuances || []).map((nuance, index) => (
            <li key={index}>{nuance.fr}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RecordHead({ title }: { title: string }) {
  return (
    <header className={s.head}>
      <div>
        <span className={s.headLabel}>
          <AnalyseIcon size={iconSize.md} aria-hidden="true" /> Analyse de texte · votre lecture
        </span>
        <h1>{title}</h1>
      </div>
      <div className={s.headTools}>
        <ControlButton size="row" icon={<EditIcon size={iconSize.md} />}>
          Écrire à partir de ce texte
        </ControlButton>
        <ControlGroup aria-label="Actions de l’analyse">
          <ControlButton variant="icon" tooltip="Écouter le texte">
            <ListenIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Copier le texte">
            <CopyIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Vos analyses">
            <HistoryIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Nouveau texte">
            <AddIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" danger tooltip="Supprimer l’analyse">
            <DeleteIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
      </div>
    </header>
  );
}

/** A · Le bureau: the text leads; the rail's tools open one panel beside it, for the paragraph chosen. */
function Desk({ title, paragraphs }: { title: string; paragraphs: SampleParagraph[] }) {
  const [tool, setTool] = useState<Tool | null>("sense");
  const [current, setCurrent] = useState(0);
  const card = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  useSideGlide([card, rail], tool);
  const active = TOOLS.find((item) => item.id === tool);
  return (
    <>
      <RecordHead title={title} />
      <div className={`${s.desk} ${tool ? s.deskOpen : ""}`}>
        <Surface material="panel" padding="none" className={s.textCard} ref={card}>
          {paragraphs.map((paragraph, index) => (
            <SurfaceButton
              key={index}
              className={s.paragraph}
              aria-pressed={current === index}
              onClick={() => setCurrent(index)}
            >
              <span className={s.number}>{index + 1}</span>
              <span lang="fr">
                <Marked paragraph={paragraph} only={tool && tool !== "sense" ? tool : undefined} />
              </span>
            </SurfaceButton>
          ))}
        </Surface>
        <div className={s.rail} ref={rail} role="toolbar" aria-orientation="vertical" aria-label="Outils de lecture">
          {TOOLS.map((item) => (
            <TooltipButton
              key={item.id}
              tooltip={item.label}
              aria-label={item.label}
              aria-pressed={tool === item.id}
              className={s.railButton}
              data-kind={item.id}
              onClick={() => setTool(tool === item.id ? null : item.id)}
            >
              {item.icon}
            </TooltipButton>
          ))}
        </div>
        {active && paragraphs[current] && (
          <Surface as="aside" material="panel" padding="none" className={`${s.panel} motion-fade-in`} aria-label={active.label}>
            <header className={s.panelHead}>
              <span className={s.panelMark} data-kind={active.id}>
                {active.icon}
              </span>
              <span className={s.panelTitles}>
                <strong>{active.label}</strong>
                <span>Paragraphe {current + 1}</span>
              </span>
              <ControlButton variant="icon" tooltip="Fermer le panneau" onClick={() => setTool(null)}>
                <CloseIcon size={iconSize.md} />
              </ControlButton>
            </header>
            {active.id === "sense" ? <Sense paragraph={paragraphs[current]} /> : <Rows paragraph={paragraphs[current]} tool={active.id} />}
          </Surface>
        )}
      </div>
    </>
  );
}

/** B · Paragraphe par paragraphe: each paragraph and its explanation side by side, in one card. */
function Paired({ title, paragraphs }: { title: string; paragraphs: SampleParagraph[] }) {
  const [only, setOnly] = useState<Tool | "all">("all");
  return (
    <>
      <RecordHead title={title} />
      <ChipRow label="Surligner" className={s.chips}>
        <Chip selected={only === "all"} onClick={() => setOnly("all")}>
          Tout
        </Chip>
        {TOOLS.filter((item) => item.id !== "sense").map((item) => (
          <Chip key={item.id} selected={only === item.id} icon={item.icon} className={s.kindChip} data-kind={item.id} onClick={() => setOnly(item.id)}>
            {item.label}
          </Chip>
        ))}
      </ChipRow>
      {paragraphs.map((paragraph, index) => (
        <Surface key={index} as="section" material="panel" padding="none" className={`${s.pair} motion-enter`}>
          <div className={s.pairText} lang="fr">
            <span className={s.number}>{index + 1}</span>
            <p>
              <Marked paragraph={paragraph} only={only === "all" ? undefined : only} />
            </p>
          </div>
          <div className={s.pairSide}>
            <Sense paragraph={paragraph} />
            <div className={s.points}>
              {paragraph.sentence.features.map((feature, featureIndex) => (
                <span key={featureIndex} className={s.point} data-kind={feature.category}>
                  {TOOLS.find((item) => item.id === feature.category)?.icon}
                  {feature.title.fr}
                </span>
              ))}
            </div>
          </div>
        </Surface>
      ))}
    </>
  );
}

export default function AnalyseSample({ title, paragraphs }: { title: string; paragraphs: SampleParagraph[] }) {
  const [view, setView] = useState<"desk" | "paired" | "compose">("desk");
  return (
    <div className={s.page}>
      <PageWash />
      <p className={s.sampleNote} role="note">
        <StatusIcon size={iconSize.sm} aria-hidden="true" />
        Échantillon 12.17, pas encore l’application : deux directions pour Analyse de texte, sur votre analyse
        enregistrée « {title} », et la page d’accueil commune. Rien n’est généré ici.
      </p>
      <Tabs
        label="Direction"
        size="row"
        value={view}
        onChange={setView}
        items={[
          { id: "desk", label: "A · Le bureau" },
          { id: "paired", label: "B · Paragraphe par paragraphe" },
          { id: "compose", label: "L’accueil (A et B)" },
        ]}
      />
      {view === "desk" && <Desk title={title} paragraphs={paragraphs} />}
      {view === "paired" && <Paired title={title} paragraphs={paragraphs} />}
      {view === "compose" && (
        <div className={s.compose}>
          <span className={s.headLabel}>
            <AnalyseIcon size={iconSize.md} aria-hidden="true" /> Analyse de texte
          </span>
          <h1 className={s.composeTitle}>Que souhaitez-vous comprendre ?</h1>
          <Tabs
            label="Mode de texte"
            size="row"
            value="reading"
            onChange={() => {}}
            items={[
              { id: "reading", label: "Comprendre un texte", icon: <AnalyseIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "writing", label: "Écriture libre", icon: <EditIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
          <Surface material="panel" padding="none" className={s.composer}>
            <div className={s.composerBox}>Collez ou saisissez votre texte en français : une expression, un article ou quelques paragraphes.</div>
            <div className={s.composerFoot}>
              <span className={s.quiet}>0 / 3 000 mots · brouillon gardé sur cet appareil</span>
              <ControlGroup aria-label="Langue d’aide">
                <ControlButton variant="icon" tooltip="Aide en anglais" aria-pressed>
                  <TranslateIcon size={iconSize.md} />
                </ControlButton>
              </ControlGroup>
              <ControlButton variant="primary" size="row" icon={<AnalyseIcon size={iconSize.md} />}>
                Analyser le texte
              </ControlButton>
            </div>
          </Surface>
          <div className={s.recent}>
            <strong>Vos analyses récentes</strong>
            <SurfaceButton className={s.recentRow}>
              <AnalyseIcon size={iconSize.md} aria-hidden="true" />
              <span>{title}</span>
              <span className={s.quiet}>530 caractères</span>
            </SurfaceButton>
          </div>
        </div>
      )}
    </div>
  );
}
