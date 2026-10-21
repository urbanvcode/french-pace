"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import React, { useState } from "react";
import {
  Sparkles,
  BookOpen,
  Award,
  AlertTriangle,
  Workflow,
  Volume2,
  ArrowRight,
  HelpCircle,
  CheckCircle2,
  Layers,
  Compass,
  ChevronDown,
  MoreHorizontal,
  RefreshCw,
} from "lucide-react";
import { playFrenchAudio } from "@/lib/audioSettings";
import { DeepAnalysisResult } from "@/app/api/lesson-deep-analysis/route";
import InteractiveText from "@/components/vocabulary/InteractiveText";

interface FullAnalysisViewProps {
  analysis: DeepAnalysisResult | null;
  loading: boolean;
  onRefresh?: () => void;
  onSelectSentence?: (quote: string) => void;
  skill: "listening" | "reading";
}

export default function FullAnalysisView({
  analysis,
  loading,
  onRefresh,
  onSelectSentence,
  skill,
}: FullAnalysisViewProps) {
  const [activeTab, setActiveTab] = useState<
    "overview" | "progression" | "connectors" | "grammar" | "vocabulary" | "traps"
  >("overview");

  const askTutor = (prompt: string) => {
    window.dispatchEvent(
      new CustomEvent("frenchprep:ask-tutor", {
        detail: { prompt },
      })
    );
  };

  if (loading) {
    return formatQuotedNodes((
      <div className="panel full-analysis-loading">
        <RefreshCw size={24} className="spin-icon" color="var(--green)" />
        <h4>Génération de l&apos;analyse approfondie…</h4>
        <p className="small muted">
          Exploration de la structure argumentative, des connecteurs et des pièges de compréhension.
        </p>
      </div>
    ));
  }

  if (!analysis) {
    return formatQuotedNodes((
      <div className="panel full-analysis-empty">
        <Sparkles size={28} color="var(--green)" />
        <h4>Analyse pédagogique complète</h4>
        <p className="small muted">
          Obtenez une analyse guidée du document : structure, connecteurs, grammaire et pièges TCF/TEF.
        </p>
        <button className="button primary" onClick={onRefresh} style={{ marginTop: 12 }}>
          <Sparkles size={14} color="#bfdbfe" />
          Lancer l&apos;analyse du texte
        </button>
      </div>
    ));
  }

  const summaryPreview = analysis.summary.length > 190
    ? `${analysis.summary.slice(0, 190).replace(/\s+\S*$/, "")}…`
    : analysis.summary;

  return formatQuotedNodes((
    <div className="panel full-analysis-container">
      {/* Header Banner */}
      <header className="full-analysis-header">
        <div className="row between" style={{ alignItems: "center" }}>
          <span className="eyebrow">
            {skill === "listening" ? "COMPRÉHENSION ORALE" : "COMPRÉHENSION ÉCRITE"} · ANALYSE
          </span>
          <div className="row" style={{ gap: 6, alignItems: "center" }}>
            <span className="tutor-chip-ai-tag">
              <Sparkles size={11} /> IA
            </span>
            <span className="badge">Niveau {analysis.targetCefr}</span>
          </div>
        </div>
        <h3><InteractiveText text={analysis.theme} showVocabularyLink={false} /></h3>
        <details className="full-analysis-summary-details">
          <summary>
            <span className="full-analysis-summary-preview"><InteractiveText text={summaryPreview} showVocabularyLink={false} /></span>
            <span className="full-analysis-summary-toggle"><ChevronDown size={14} /> Lire le résumé</span>
          </summary>
          <p className="full-analysis-summary"><InteractiveText text={analysis.summary} showVocabularyLink={false} /></p>
        </details>
      </header>

      {/* Internal Navigation Tabs */}
      {activeTab !== "overview" && <nav className="full-analysis-nav">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
        >
          <Compass size={13} /> Synthèse
        </button>
        <button
          type="button"
          className={activeTab === "progression" ? "active" : ""}
          onClick={() => setActiveTab("progression")}
        >
          <Layers size={13} /> Structure ({analysis.progression.length})
        </button>
        <button
          type="button"
          className={activeTab === "connectors" ? "active" : ""}
          onClick={() => setActiveTab("connectors")}
        >
          <Workflow size={13} /> Connecteurs ({analysis.connectors.length})
        </button>
        <button
          type="button"
          className={activeTab === "grammar" ? "active" : ""}
          onClick={() => setActiveTab("grammar")}
        >
          <BookOpen size={13} /> Grammaire ({analysis.grammarPoints.length})
        </button>
        <button
          type="button"
          className={activeTab === "traps" ? "active" : ""}
          onClick={() => setActiveTab("traps")}
        >
          <AlertTriangle size={13} /> Pièges TCF/TEF ({analysis.trapsAndNuances.length})
        </button>
      </nav>}

      {/* Tab: Overview */}
      {activeTab === "overview" && (
        <div className="full-analysis-tab-body full-analysis-overview">
          <details className="analysis-synthesis-tip">
            <summary>
              <span className="analysis-synthesis-tip-icon"><Award size={18} /></span>
              <span className="analysis-synthesis-tip-heading">
                <span className="analysis-synthesis-kicker">LE RÉFLEXE À RETENIR</span>
                <strong>Conseil pour le TCF / TEF Canada</strong>
              </span>
              <span className="analysis-synthesis-tip-action">Lire le conseil <ChevronDown size={15} /></span>
            </summary>
            <div className="analysis-synthesis-tip-content">
              <p><InteractiveText text={analysis.examTip} showVocabularyLink={false} /></p>
              <button
                type="button"
                className="button small"
                onClick={() =>
                  askTutor(
                    `Conseil stratégique TCF/TEF pour ce document : « ${analysis.examTip} ». Comment puis-je appliquer précisément ce réflexe lors de l'examen ? Donne-moi 2 exemples concrets.`
                  )
                }
              >
                <Sparkles size={13} /> Approfondir avec le Tuteur IA
              </button>
            </div>
          </details>

          <section className="analysis-synthesis-links" aria-label="Explorer l'analyse">
            <button type="button" className="analysis-synthesis-link" onClick={() => setActiveTab("progression")}>
              <span className="analysis-synthesis-link-icon"><Layers size={16} /></span>
              <span><strong>Structure</strong><small>{analysis.progression.length} étapes du texte</small></span>
              <ArrowRight size={15} className="analysis-synthesis-link-arrow" />
            </button>
            <button type="button" className="analysis-synthesis-link" onClick={() => setActiveTab("connectors")}>
              <span className="analysis-synthesis-link-icon"><Workflow size={16} /></span>
              <span><strong>Connecteurs</strong><small>{analysis.connectors.length} articulations logiques</small></span>
              <ArrowRight size={15} className="analysis-synthesis-link-arrow" />
            </button>
            <button type="button" className="analysis-synthesis-link" onClick={() => setActiveTab("traps")}>
              <span className="analysis-synthesis-link-icon"><AlertTriangle size={16} /></span>
              <span><strong>Points de vigilance</strong><small>{analysis.trapsAndNuances.length} pièges à repérer</small></span>
              <ArrowRight size={15} className="analysis-synthesis-link-arrow" />
            </button>
            {analysis.grammarPoints.length > 0 && (
              <button type="button" className="analysis-synthesis-link" onClick={() => setActiveTab("grammar")}>
                <span className="analysis-synthesis-link-icon"><BookOpen size={16} /></span>
                <span><strong>Grammaire</strong><small>{analysis.grammarPoints.length} structures utiles</small></span>
                <ArrowRight size={15} className="analysis-synthesis-link-arrow" />
              </button>
            )}
          </section>
        </div>
      )}

      {/* Tab: Progression */}
      {activeTab === "progression" && (
        <div className="full-analysis-tab-body structure-tab-body">
          <div className="structure-list">
            {analysis.progression.map((item, idx) => (
              <article key={idx} className="structure-step">
                <header className="structure-step-header">
                  <span className="structure-step-number" aria-hidden="true">{String(idx + 1).padStart(2, "0")}</span>
                  <div className="structure-step-heading">
                    <span><InteractiveText text={item.step} showVocabularyLink={false} /></span>
                    <h4><InteractiveText text={item.title} showVocabularyLink={false} /></h4>
                  </div>
                  <button
                    type="button"
                    className="button small icon-only structure-step-tutor"
                    aria-label={`Demander au Tuteur IA à propos de : ${item.title}`}
                    title="Demander au Tuteur IA"
                    onClick={() =>
                      askTutor(
                        `Explique l'étape « ${item.title} » de ce document et sa fonction argumentative : « ${item.quote || item.explanation} » avec des explications claires pour le TCF/TEF.`
                      )
                    }
                  >
                    <Sparkles size={15} />
                  </button>
                </header>
                <p className="structure-step-explanation"><InteractiveText text={item.explanation} showVocabularyLink={false} /></p>
                {item.quote && (
                  <button
                    type="button"
                    className="structure-step-source"
                    aria-label={`Retrouver ce passage dans le texte : ${item.quote}`}
                    onClick={() => onSelectSentence?.(item.quote!)}
                  >
                    <span className="structure-step-source-label">Passage dans le texte <ArrowRight size={13} /></span>
                    <span className="structure-step-source-text">
                      « <InteractiveText text={item.quote} showVocabularyLink={false} /> »
                    </span>
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Connectors */}
      {activeTab === "connectors" && (
        <div className="full-analysis-tab-body analysis-detail-tab-body">
          <p className="analysis-detail-intro">
            <InteractiveText text="Ces connecteurs montrent comment les idées du texte s’enchaînent." showVocabularyLink={false} />
          </p>
          <div className="analysis-detail-list">
            {analysis.connectors.map((c, idx) => (
              <article key={idx} className="analysis-detail-card">
                <header className="analysis-detail-card-header">
                  <span className="analysis-detail-index" aria-hidden="true">{String(idx + 1).padStart(2, "0")}</span>
                  <div className="analysis-detail-card-title">
                    <div className="analysis-detail-title-meta">
                      <h4><InteractiveText text={c.connector} showVocabularyLink={false} /></h4>
                      <span className={`badge connector-${c.category}`}>{c.category}</span>
                    </div>
                  </div>
                  <div className="analysis-detail-card-actions">
                    <button
                      type="button"
                      className="button small icon-only analysis-detail-icon-button"
                      onClick={() => void playFrenchAudio(c.connector)}
                      aria-label={`Écouter « ${c.connector} »`}
                      title={`Écouter « ${c.connector} »`}
                    >
                      <Volume2 size={15} />
                    </button>
                    <button
                      type="button"
                      className="button small icon-only analysis-detail-icon-button"
                      aria-label={`Demander au Tuteur IA à propos de « ${c.connector} »`}
                      title="Demander au Tuteur IA"
                      onClick={() =>
                        askTutor(
                          `Explique le rôle du connecteur « ${c.connector} » (${c.category}) : « ${c.role} ». Donne deux exemples types examen TCF/TEF.`
                        )
                      }
                    >
                      <Sparkles size={15} />
                    </button>
                  </div>
                </header>
                <p className="analysis-detail-copy"><InteractiveText text={c.role} showVocabularyLink={false} /></p>
                {c.quote && (
                  <button
                    type="button"
                    className="analysis-detail-source"
                    aria-label={`Retrouver ce passage dans le texte : ${c.quote}`}
                    onClick={() => onSelectSentence?.(c.quote)}
                  >
                    <span className="analysis-detail-source-label">Passage dans le texte <ArrowRight size={13} /></span>
                    <span className="analysis-detail-source-copy">« <InteractiveText text={c.quote} showVocabularyLink={false} /> »</span>
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Grammar */}
      {activeTab === "grammar" && (
        <div className="full-analysis-tab-body analysis-detail-tab-body">
          <div className="analysis-detail-list">
            {analysis.grammarPoints.map((g, idx) => (
              <article key={idx} className="analysis-detail-card">
                <header className="analysis-detail-card-header">
                  <span className="analysis-detail-index" aria-hidden="true">{String(idx + 1).padStart(2, "0")}</span>
                  <div className="analysis-detail-card-title">
                    <span className="analysis-detail-kicker">Structure grammaticale</span>
                    <h4><InteractiveText text={g.structure} showVocabularyLink={false} /></h4>
                  </div>
                  <button
                    type="button"
                    className="button small icon-only analysis-detail-icon-button"
                    aria-label={`S'entraîner avec le Tuteur IA sur : ${g.structure}`}
                    title="S’entraîner avec le Tuteur IA"
                    onClick={() =>
                      askTutor(
                        `Entraîne-moi sur le point de grammaire « ${g.structure} » (${g.formula || ""}). Propose-moi 3 phrases concrètes d'entraînement avec corrections détaillées pour le TCF/TEF.`
                      )
                    }
                  >
                    <Sparkles size={15} />
                  </button>
                </header>
                {g.formula && (
                  <div className="analysis-detail-formula">
                    <span className="analysis-detail-formula-label">Formule</span>
                    <code className="analysis-detail-formula-sequence" aria-label={`Formule : ${g.formula}`}>
                      {g.formula.split(/\s*\+\s*/).map((part, partIndex) => (
                        <React.Fragment key={`${partIndex}-${part}`}>
                          {partIndex > 0 && <span className="analysis-detail-formula-operator" aria-hidden="true">+</span>}
                          <span className="analysis-detail-formula-token">
                            <InteractiveText text={part} showVocabularyLink={false} />
                          </span>
                        </React.Fragment>
                      ))}
                    </code>
                  </div>
                )}
                <p className="analysis-detail-copy"><InteractiveText text={g.explanation} showVocabularyLink={false} /></p>
                {g.exampleFromText && (
                  <button
                      type="button"
                      className="analysis-detail-source"
                      aria-label={`Retrouver cet exemple dans le texte : ${g.exampleFromText}`}
                      onClick={() => onSelectSentence?.(g.exampleFromText)}
                    >
                    <span className="analysis-detail-source-label">Exemple tiré du texte <ArrowRight size={13} /></span>
                    <span className="analysis-detail-source-copy">« <InteractiveText text={g.exampleFromText} showVocabularyLink={false} /> »</span>
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Traps */}
      {activeTab === "traps" && (
        <div className="full-analysis-tab-body analysis-detail-tab-body">
          <div className="analysis-detail-list">
            {analysis.trapsAndNuances.map((t, idx) => (
              <article key={idx} className="analysis-detail-card analysis-detail-trap">
                <header className="analysis-detail-card-header">
                  <span className="analysis-detail-index" aria-hidden="true">{String(idx + 1).padStart(2, "0")}</span>
                  <div className="analysis-detail-card-title">
                    <span className="analysis-detail-kicker">Point de vigilance</span>
                    <h4><InteractiveText text={t.title} showVocabularyLink={false} /></h4>
                  </div>
                  <button
                    type="button"
                    className="button small icon-only analysis-detail-icon-button"
                    aria-label={`Poser une question au Tuteur IA sur : ${t.title}`}
                    title="Poser au Tuteur IA"
                    onClick={() =>
                      askTutor(
                        `Comment déjouer le piège suivant au TCF/TEF Canada : « ${t.title} » (${t.warning}) ? Donne-moi un exemple de question piège et sa résolution méthodique.`
                      )
                    }
                  >
                    <Sparkles size={15} />
                  </button>
                </header>
                <div className="analysis-detail-trap-content">
                  <section className="analysis-detail-trap-section analysis-detail-trap-warning">
                    <div className="analysis-detail-trap-section-label">
                      <AlertTriangle size={13} />
                      <span>Le piège</span>
                    </div>
                    <p><InteractiveText text={t.warning} showVocabularyLink={false} /></p>
                  </section>
                  <section className="analysis-detail-trap-section analysis-detail-trap-remedy">
                    <div className="analysis-detail-trap-section-label">
                      <CheckCircle2 size={13} />
                      <span>Comment l’éviter</span>
                    </div>
                    <p><InteractiveText text={t.remedy} showVocabularyLink={false} /></p>
                  </section>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <footer className="full-analysis-footer">
        <span className="full-analysis-saved-status"><CheckCircle2 size={13} /> Analyse enregistrée sur cet appareil</span>
        <details className="full-analysis-refresh-menu">
          <summary aria-label="Options de l'analyse" title="Options de l'analyse">
            <MoreHorizontal size={18} />
          </summary>
          <div className="full-analysis-refresh-popover">
            <p>Régénérer remplacera l&apos;analyse enregistrée et utilisera des crédits IA.</p>
            <button type="button" className="button small" onClick={onRefresh}>
              <RefreshCw size={13} /> Régénérer l&apos;analyse
            </button>
          </div>
        </details>
      </footer>
    </div>
  ));
}
