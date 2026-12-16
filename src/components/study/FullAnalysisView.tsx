// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { openTutor } from "@/lib/tutor/open";

import { Fragment } from "react";
import { DeepAnalysisResult } from "@/app/api/lesson-deep-analysis/route";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/Progress";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  HintIcon,
  JumpIcon,
  RefreshIcon,
  RuleIcon,
  ThreadIcon,
  TrapIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./FullAnalysisView.module.css";

interface FullAnalysisViewProps {
  analysis: DeepAnalysisResult | null;
  loading: boolean;
  onRefresh?: () => void;
  onSelectSentence?: (quote: string) => void;
  skill: "listening" | "reading";
}

const Words = ({ text }: { text: string }) => <InteractiveText text={text} showVocabularyLink={false} />;

/**
 * The text's analysis as one guide (12.4, the side panel rethink): what the text is about, the one
 * habit to keep, the text's thread step by step (each step points into the text), useful grammar
 * and the traps to watch, read top to bottom with the page's own scroll. No inner tabs. The
 * connectors live in « Liens », so they aren't repeated here.
 */
export default function FullAnalysisView({
  analysis,
  loading,
  onRefresh,
  onSelectSentence,
  skill,
}: FullAnalysisViewProps) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const askTutor = (prompt: string) => openTutor({ draft: prompt });

  if (loading)
    return formatQuotedNodes(
      <div className={s.guide} aria-busy="true">
        <div className={s.head}>
          <span className={`${t.label} ${s.withIcon}`}>
            <AiIcon size={iconSize.sm} aria-hidden="true" /> Analyse du texte
          </span>
          <span className={t.meta}>
            Exploration de la structure, de la grammaire et des pièges de compréhension…
          </span>
        </div>
        <Skeleton lines={5} label="Génération de l’analyse approfondie…" />
      </div>,
    );

  if (!analysis)
    return formatQuotedNodes(
      <div className={s.guide}>
        <div className={s.head}>
          <h3 className={t.panelTitle}>Analyse du texte</h3>
          <span className={t.meta}>
            Une lecture guidée du document : son fil, la grammaire utile et les pièges TCF / TEF.
          </span>
        </div>
        <div>
          <ControlButton
            variant="primary"
            size="row"
            icon={<AiIcon size={iconSize.md} />}
            onClick={onRefresh}
          >
            Lancer l’analyse du texte
          </ControlButton>
        </div>
      </div>,
    );

  const jump = (quote?: string) =>
    quote ? (
      <SurfaceButton
        className={s.source}
        aria-label={`Retrouver ce passage dans le texte : ${quote}`}
        onClick={() => onSelectSentence?.(quote)}
      >
        <JumpIcon size={iconSize.sm} aria-hidden="true" className={s.sourceIcon} />
        <span lang="fr">
          « <Words text={quote} /> »
        </span>
      </SurfaceButton>
    ) : null;

  return formatQuotedNodes(
    <div className={s.guide}>
      <div className={s.head}>
        <span className={s.meta}>
          <Badge icon={<AiIcon size={iconSize.xs} aria-hidden="true" />}>Analyse IA</Badge>
          <Badge>Niveau {analysis.targetCefr}</Badge>
          <span className={t.meta}>
            {skill === "listening" ? "Compréhension orale" : "Compréhension écrite"}
          </span>
        </span>
        <h3 className={t.panelTitle}>
          <Words text={analysis.theme} />
        </h3>
        <p className={t.body}>
          <Words text={analysis.summary} />
        </p>
      </div>

      <section className={s.tip} aria-label="Le réflexe à retenir">
        <span className={`${t.label} ${s.withIcon}`}>
          <HintIcon size={iconSize.sm} aria-hidden="true" /> Le réflexe à retenir
        </span>
        <p className={t.body}>
          <Words text={analysis.examTip} />
        </p>
        <ControlButton
          variant="icon"
          className={s.tipAsk}
          tooltip="Approfondir avec le tuteur IA"
          onClick={() =>
            askTutor(
              `Conseil stratégique TCF/TEF pour ce document : « ${analysis.examTip} ». Comment puis-je appliquer précisément ce réflexe lors de l'examen ? Donne-moi 2 exemples concrets.`,
            )
          }
        >
          <AiIcon size={iconSize.md} />
        </ControlButton>
      </section>

      {analysis.progression.length > 0 && (
        <section className={s.section} aria-labelledby="analysis-thread">
          <h4 id="analysis-thread" className={`${t.label} ${s.withIcon}`}>
            <ThreadIcon size={iconSize.sm} aria-hidden="true" /> Le fil du texte
          </h4>
          <ol className={s.thread}>
            {analysis.progression.map((item, idx) => (
              <li key={idx} className={`${s.step} motion-enter`} style={{ "--motion-order": idx } as React.CSSProperties}>
                <span className={s.number} aria-hidden="true">
                  {idx + 1}
                </span>
                <div className={s.stepBody}>
                  <div className={s.stepHead}>
                    <span className={s.stepTitle}>
                      <Words text={item.title} />
                    </span>
                    <ControlButton
                      variant="icon"
                      tooltip={`Demander au tuteur IA à propos de : ${item.title}`}
                      onClick={() =>
                        askTutor(
                          `Explique l'étape « ${item.title} » de ce document et sa fonction argumentative : « ${item.quote || item.explanation} » avec des explications claires pour le TCF/TEF.`,
                        )
                      }
                    >
                      <AiIcon size={iconSize.md} />
                    </ControlButton>
                  </div>
                  <span className={t.meta}>
                    <Words text={item.step} />
                  </span>
                  <span className={t.body}>
                    <Words text={item.explanation} />
                  </span>
                  {jump(item.quote)}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {analysis.grammarPoints.length > 0 && (
        <section className={s.section} aria-labelledby="analysis-grammar">
          <h4 id="analysis-grammar" className={`${t.label} ${s.withIcon}`}>
            <RuleIcon size={iconSize.sm} aria-hidden="true" /> Grammaire utile
          </h4>
          <ul className={s.list}>
            {analysis.grammarPoints.map((g, idx) => (
              <li key={idx} className={s.item}>
                <div className={s.stepHead}>
                  <span className={s.stepTitle}>
                    <Words text={g.structure} />
                  </span>
                  <ControlButton
                    variant="icon"
                    tooltip={`S’entraîner avec le tuteur IA sur : ${g.structure}`}
                    onClick={() =>
                      askTutor(
                        `Entraîne-moi sur le point de grammaire « ${g.structure} » (${g.formula || ""}). Propose-moi 3 phrases concrètes d'entraînement avec corrections détaillées pour le TCF/TEF.`,
                      )
                    }
                  >
                    <AiIcon size={iconSize.md} />
                  </ControlButton>
                </div>
                {g.formula && (
                  <span className={s.formula} aria-label={`Formule : ${g.formula}`}>
                    {g.formula.split(/\s*\+\s*/).map((part, partIndex) => (
                      <Fragment key={`${partIndex}-${part}`}>
                        {partIndex > 0 && (
                          <span className={s.plus} aria-hidden="true">
                            +
                          </span>
                        )}
                        <span className={s.token}>
                          <Words text={part} />
                        </span>
                      </Fragment>
                    ))}
                  </span>
                )}
                <span className={t.body}>
                  <Words text={g.explanation} />
                </span>
                {jump(g.exampleFromText)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {analysis.trapsAndNuances.length > 0 && (
        <section className={s.section} aria-labelledby="analysis-traps">
          <h4 id="analysis-traps" className={`${t.label} ${s.withIcon}`}>
            <TrapIcon size={iconSize.sm} aria-hidden="true" /> Points de vigilance
          </h4>
          <ul className={s.list}>
            {analysis.trapsAndNuances.map((trap, idx) => (
              <li key={idx} className={s.item}>
                <div className={s.stepHead}>
                  <span className={s.stepTitle}>
                    <Words text={trap.title} />
                  </span>
                  <ControlButton
                    variant="icon"
                    tooltip={`Poser une question au tuteur IA sur : ${trap.title}`}
                    onClick={() =>
                      askTutor(
                        `Comment déjouer le piège suivant au TCF/TEF Canada : « ${trap.title} » (${trap.warning}) ? Donne-moi un exemple de question piège et sa résolution méthodique.`,
                      )
                    }
                  >
                    <AiIcon size={iconSize.md} />
                  </ControlButton>
                </div>
                <span className={s.trapLine}>
                  <span className={t.label}>Le piège</span>
                  <span className={t.body}>
                    <Words text={trap.warning} />
                  </span>
                </span>
                <span className={s.trapLine}>
                  <span className={t.label}>Comment l’éviter</span>
                  <span className={t.body}>
                    <Words text={trap.remedy} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className={s.foot}>
        <span className={t.meta}>Analyse enregistrée</span>
        <ControlButton
          variant="icon"
          tooltip="Régénérer l’analyse"
          onClick={async () => {
            if (
              await confirm({
                title: "Régénérer l’analyse ?",
                message: "La nouvelle analyse remplacera celle qui est enregistrée.",
                confirmLabel: "Régénérer l’analyse",
              })
            )
              onRefresh?.();
          }}
        >
          <RefreshIcon size={iconSize.md} />
        </ControlButton>
      </footer>
      {confirmDialog}
    </div>,
  );
}
