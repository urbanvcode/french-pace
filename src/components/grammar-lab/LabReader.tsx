"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronDown,
  Clock3,
  Eye,
  Layers3,
  Lightbulb,
  ListChecks,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import type { LabRecord } from "@/lib/grammar-lab/store";
import type { PublicLabLesson } from "@/lib/grammar-lab/schema";
import { useAIProvider } from "@/lib/use-ai-provider";
import { post } from "@/components/ui";
import TooltipButton from "@/components/ui/TooltipButton";
import QuotedText from "@/components/ui/QuotedText";
import LabBlockView from "./LabBlocks";
import Sentence, { ConceptTag } from "./LabSentence";
import LabCheckCard, { type LabFeedback, type LabResponse } from "./LabCheck";
import LabPractice from "./LabPractice";
import s from "./GrammarLab.module.css";
type ReaderRecord = Omit<LabRecord, "lesson"> & { lesson: PublicLabLesson };
type Revision = { id: string; number: number; createdAt: string };
export default function LabReader({
  record,
  isCurrent,
  revisions,
}: {
  record: ReaderRecord;
  isCurrent: boolean;
  revisions: Revision[];
}) {
  const router = useRouter(),
    { provider, ready: providerReady } = useAIProvider(),
    { lesson, id, revisionId } = record,
    { plan } = lesson;
  const core = plan.steps.filter((s) => s.depth === "core"),
    details = plan.steps.filter((s) => s.depth === "detail");
  const [mode, setMode] = useState<"guided" | "reference" | "practice">(
      "guided",
    ),
    [active, setActive] = useState(core[0].id),
    [highlight, setHighlight] = useState(true),
    [answers, setAnswers] = useState<Record<string, LabFeedback>>({}),
    [progressReady, setProgressReady] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [finished, setFinished] = useState(false);
  const session = useRef<string | undefined>(undefined),
    saveQueue = useRef<Promise<void>>(Promise.resolve()),
    readerPanel = useRef<HTMLDivElement>(null),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    let ignore = false;
    const search = new URLSearchParams(location.search);
    const view = search.get("view");
    if (view === "reference" || view === "practice") setMode(view);
    fetch(
      `/api/grammar-lab/${id}/progress?revision=${encodeURIComponent(revisionId)}`,
      { cache: "no-store" },
    )
      .then(async (r) => {
        const result = await r.json();
        if (!r.ok) throw new Error(result.error);
        return result;
      })
      .then((data) => {
        if (ignore) return;
        session.current = data.sessionId;
        setAnswers(data.answers);
        setFinished(data.status === "completed");
        const hash = decodeURIComponent(location.hash.slice(1));
        const target = plan.steps.some((s) => s.id === hash)
          ? hash
          : data.stepId;
        if (plan.steps.some((s) => s.id === target)) setActive(target);
      })
      .catch((e) => {
        if (!ignore)
          setError(`La progression n’a pas pu être chargée. ${e.message}`);
      })
      .finally(() => {
        if (!ignore) setProgressReady(true);
      });
    const sync = () => {
      const hash = decodeURIComponent(location.hash.slice(1));
      if (plan.steps.some((s) => s.id === hash)) setActive(hash);
    };
    window.addEventListener("hashchange", sync);
    return () => {
      ignore = true;
      mounted.current = false;
      window.removeEventListener("hashchange", sync);
    };
  }, [id, revisionId, plan.steps]);
  function saveStep(stepId: string, status: "active" | "completed" = "active") {
    saveQueue.current = saveQueue.current
      .catch(() => {})
      .then(async () => {
        const r = await fetch(`/api/grammar-lab/${id}/progress`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            revisionId,
            sessionId: session.current,
            stepId,
            status,
          }),
        });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        session.current = data.sessionId;
      })
      .catch((e) => {
        if (mounted.current)
          setError(`Votre progression n’a pas été enregistrée. ${e.message}`);
      });
  }
  function selectStep(stepId: string) {
    setActive(stepId);
    const url = new URL(location.href);
    url.hash = stepId;
    if (mode !== "reference") url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
    if (progressReady) saveStep(stepId);
    requestAnimationFrame(() => {
      if (mode === "reference") {
        const target = document.getElementById(`section-${stepId}`);
        const detail = target?.closest("details");
        if (detail) detail.open = true;
        target?.scrollIntoView({ block: "start", behavior: "instant" });
      } else if (
        readerPanel.current &&
        readerPanel.current.getBoundingClientRect().top < 80
      )
        readerPanel.current.scrollIntoView({
          block: "start",
          behavior: "instant",
        });
      document
        .getElementById(`heading-${stepId}`)
        ?.focus({ preventScroll: true });
    });
  }
  async function submit(
    checkId: string,
    input: LabResponse,
    action: "answer" | "reveal" = "answer",
  ) {
    await saveQueue.current;
    const result = await post<LabFeedback & { sessionId: string }>(
      `/api/grammar-lab/${id}/practice`,
      { revisionId, sessionId: session.current, checkId, action, ...input },
    );
    session.current = result.sessionId;
    setAnswers((current) => ({ ...current, [checkId]: result }));
  }
  function changeMode(next: "guided" | "reference" | "practice") {
    setMode(next);
    const url = new URL(location.href);
    if (next === "guided") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    history.replaceState(null, "", url);
  }
  async function revise(blockId?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ href: string }>(
        `/api/grammar-lab/${id}/revision`,
        { revisionId, mode: blockId ? "examples" : "full", blockId, provider },
      );
      router.push(result.href);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "La version précédente est conservée. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }
  const currentIndex = core.findIndex((s) => s.id === active),
    stepPlan = plan.steps.find((s) => s.id === active) || core[0],
    values = Object.values(answers);
  const references = Array.isArray(record.metadata.references)
    ? (record.metadata.references as {
        title: string;
        url: string;
        note: string;
      }[])
    : [];
  function renderStep(stepId: string) {
    const planned = plan.steps.find((s) => s.id === stepId)!,
      content = lesson.steps.find((s) => s.id === stepId)!;
    return (
      <section
        className={s.lessonStep}
        key={stepId}
        id={`section-${stepId}`}
        aria-labelledby={`heading-${stepId}`}
      >
        <header className={s.stepHeader}>
          <small>
            {planned.depth === "detail"
              ? "ALLER PLUS LOIN"
              : `ÉTAPE ${core.findIndex((s) => s.id === stepId) + 1} / ${core.length}`}
          </small>
          <h2 id={`heading-${stepId}`} tabIndex={-1}>
            <QuotedText text={planned.title} />
          </h2>
          <p>
            <QuotedText text={planned.intent} />
          </p>
        </header>
        {content.blocks.map((block) => (
          <LabBlockView
            key={`${revisionId}-${block.id}`}
            block={block}
            plan={plan}
            highlight={highlight}
            lessonId={id}
            revisionId={revisionId}
            onRenew={
              isCurrent && providerReady && !busy
                ? (blockId) => void revise(blockId)
                : undefined
            }
          />
        ))}
        {content.checks.length > 0 && (
          <div className={s.inlineChecks}>
            {content.checks.map((check) => (
              <LabCheckCard
                key={`${revisionId}-${check.id}`}
                check={check}
                concepts={plan.concepts}
                highlight={highlight}
                feedback={answers[check.id]}
                onAnswer={(input) => submit(check.id, input)}
                onReveal={() => submit(check.id, {}, "reveal")}
              />
            ))}
          </div>
        )}
      </section>
    );
  }
  const recap = (
    <section className={s.recap}>
      <span className={s.blockIcon}>
        <ListChecks size={20} />
      </span>
      <div>
        <h3>À garder en tête</h3>
        <ul>
          {plan.recap.map((text) => (
            <li key={text}>
              <QuotedText text={text} />
            </li>
          ))}
        </ul>
        <p>
          {values.length} réponse{values.length === 1 ? "" : "s"} enregistrée
          {values.length === 1 ? "" : "s"} ·{" "}
          {values.filter((v) => v.firstCorrect).length} juste
          {values.filter((v) => v.firstCorrect).length === 1 ? "" : "s"} au
          premier essai
        </p>
        <button className={s.textButton} onClick={() => changeMode("practice")}>
          <BookOpenCheck size={17} />
          Pratiquer dans une nouvelle situation
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  );
  return (
    <div className={s.lab} data-grammar-lab="reader">
      <div className={s.readerTopline}>
        <Link href="/grammar-lab" className={s.back}>
          <ArrowLeft size={17} />
          L’atelier
        </Link>
        <div className={s.versionTools}>
          <span className={s.previewBadge}>Aperçu</span>
          <details className={s.versions}>
            <summary>
              Version {record.number}
              <ChevronDown size={14} />
            </summary>
            <div>
              {revisions.map((r) => (
                <Link
                  key={r.id}
                  href={`/grammar-lab/${id}?revision=${encodeURIComponent(r.id)}`}
                  aria-current={revisionId === r.id ? "page" : undefined}
                >
                  Version {r.number}
                  <small>
                    {new Date(r.createdAt).toLocaleDateString("fr-FR")}
                  </small>
                </Link>
              ))}
            </div>
          </details>
          {isCurrent && (
            <TooltipButton
              tooltip="Créer une nouvelle version"
              aria-label="Créer une nouvelle version"
              disabled={!providerReady || busy}
              onClick={() => void revise()}
            >
              <RefreshCw size={16} />
            </TooltipButton>
          )}
        </div>
      </div>
      <header className={s.readerHero}>
        <div className={s.meta}>
          <span>{plan.level}</span>
          <span>
            <Clock3 size={14} />
            {plan.estimatedMinutes} min
          </span>
          <span>
            {record.metadata.provider === "reference"
              ? "Parcours de référence"
              : "Votre leçon"}
          </span>
        </div>
        <h1>
          <QuotedText text={plan.title} />
        </h1>
        <p className={s.subtitle}>
          <QuotedText text={plan.summary} />
        </p>
        <div className={s.objectives}>
          <Target size={18} />
          <ul>
            {plan.objectives.map((o) => (
              <li key={o.id}>
                <QuotedText text={o.text} />
              </li>
            ))}
          </ul>
        </div>
      </header>
      {!isCurrent && (
        <p className={s.notice}>
          Vous consultez une version conservée. Ses réponses et sa progression
          lui restent associées.{" "}
          <Link href={`/grammar-lab/${id}`}>Ouvrir la version actuelle</Link>
        </p>
      )}
      <div className={s.readerToolbar}>
        <div className={s.modeTabs} role="group" aria-label="Mode de lecture">
          {[
            { id: "guided" as const, label: "Parcours guidé", Icon: Layers3 },
            {
              id: "reference" as const,
              label: "Fiche complète",
              Icon: BookOpen,
            },
            {
              id: "practice" as const,
              label: "S’entraîner",
              Icon: BookOpenCheck,
            },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              aria-pressed={mode === id}
              onClick={() => changeMode(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <TooltipButton
          tooltip={
            highlight
              ? "Masquer les repères de couleur"
              : "Afficher les repères de couleur"
          }
          aria-label={
            highlight
              ? "Masquer les repères de couleur"
              : "Afficher les repères de couleur"
          }
          aria-pressed={highlight}
          onClick={() => setHighlight(!highlight)}
        >
          <Eye size={17} />
        </TooltipButton>
      </div>
      <div className={s.legend} aria-label="Les notions de la leçon">
        {plan.concepts.map((c) => (
          <ConceptTag key={c.id} id={c.id} concepts={plan.concepts} />
        ))}
      </div>
      {busy && (
        <p className={s.loading} role="status">
          <Sparkles size={17} />
          Une nouvelle version est en préparation et sera vérifiée. La version
          actuelle reste disponible.
        </p>
      )}
      {error && (
        <div className={s.error} role="alert">
          {error}
          <button
            className={s.textButton}
            onClick={() => {
              setError("");
              if (error.startsWith("Votre progression"))
                saveStep(active, finished ? "completed" : "active");
            }}
          >
            {error.startsWith("Votre progression")
              ? "Réessayer l’enregistrement"
              : "Fermer ce message"}
          </button>
        </div>
      )}
      {mode === "practice" ? (
        <LabPractice
          id={id}
          revisionId={revisionId}
          plan={plan}
          highlight={highlight}
        />
      ) : (
        <div className={s.readerLayout}>
          <aside className={s.outline}>
            <nav aria-label="Étapes de la leçon">
              {core.map((step, i) => (
                <button
                  key={step.id}
                  aria-current={
                    mode === "guided" && active === step.id ? "step" : undefined
                  }
                  disabled={!progressReady}
                  onClick={() => selectStep(step.id)}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <span>{step.title}</span>
                </button>
              ))}
            </nav>
            {plan.prerequisites.length > 0 && (
              <details className={s.prerequisites}>
                <summary>
                  <Lightbulb size={17} />
                  Avant de commencer
                </summary>
                {plan.prerequisites.map((p, i) => (
                  <section key={i}>
                    <h4>{p.title}</h4>
                    <p>{p.explanation}</p>
                    <Sentence
                      sentence={p.example}
                      concepts={plan.concepts}
                      highlight={highlight}
                    />
                  </section>
                ))}
              </details>
            )}
            {details.length > 0 && (
              <div className={s.detailLinks}>
                <small>ALLER PLUS LOIN</small>
                {details.map((step) => (
                  <button
                    key={step.id}
                    aria-current={active === step.id ? "step" : undefined}
                    disabled={!progressReady}
                    onClick={() => selectStep(step.id)}
                  >
                    <Lightbulb size={16} />
                    {step.title}
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            )}
          </aside>
          <div className={s.readerPanel} ref={readerPanel}>
            {mode === "reference" ? (
              <>
                {core.map((step) => renderStep(step.id))}
                {details.map((step) => (
                  <details className={s.deepDetail} key={step.id}>
                    <summary>
                      <Lightbulb size={17} />
                      {step.title}
                      <ChevronDown size={16} />
                    </summary>
                    {renderStep(step.id)}
                  </details>
                ))}
                {recap}
              </>
            ) : (
              <>
                {renderStep(stepPlan.id)}
                {(finished || currentIndex === core.length - 1) && recap}
                <div className={s.stepNavigation}>
                  <button
                    className={s.secondary}
                    disabled={currentIndex === 0}
                    onClick={() =>
                      selectStep(core[Math.max(0, currentIndex - 1)].id)
                    }
                  >
                    <ArrowLeft size={17} />
                    Précédent
                  </button>
                  {currentIndex < core.length - 1 ? (
                    <button
                      className={s.primary}
                      onClick={() =>
                        selectStep(core[Math.max(0, currentIndex + 1)].id)
                      }
                    >
                      Continuer
                      <ArrowRight size={17} />
                    </button>
                  ) : (
                    <button
                      className={s.primary}
                      onClick={() => {
                        setFinished(true);
                        saveStep(stepPlan.id, "completed");
                      }}
                    >
                      <Check size={17} />
                      {finished ? "Lecture terminée" : "Terminer la lecture"}
                    </button>
                  )}
                </div>
                <p className={s.navigationNote}>
                  Vous pouvez avancer sans répondre aux vérifications.
                </p>
              </>
            )}
          </div>
        </div>
      )}
      {references.length > 0 && (
        <details className={s.references}>
          <summary>Repères et références</summary>
          <p>
            Les notes ci-dessous précisent certaines règles utilisées dans cet
            atelier. Elles ne constituent pas une certification de chaque phrase
            générée.
          </p>
          {references.map((r) => (
            <p key={r.url}>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.title}
              </a>
              <small>{r.note}</small>
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
