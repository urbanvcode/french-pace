// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LabRecord } from "@/lib/grammar-lab/store";
import type { PublicLabLesson } from "@/lib/grammar-lab/schema";
import { useAIProvider } from "@/lib/use-ai-provider";
import { post } from "@/components/ui";
import type { CSSProperties } from "react";
import PageWash from "@/components/ui/PageWash";
import Badge from "@/components/ui/Badge";
import SkillMark from "@/components/ui/SkillMark";
import ModeSwitch from "@/components/ui/ModeSwitch";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  ActivityListIcon,
  BackIcon,
  CloseIcon,
  ConcealIcon,
  DisclosureIcon,
  DurationIcon,
  FinishIcon,
  HintIcon,
  HistoryIcon,
  LessonIcon,
  LoadingIcon,
  MissionIcon,
  NextIcon,
  PreviousIcon,
  RefreshIcon,
  RevealIcon,
  SequenceIcon,
  TaskIcon,
  iconSize,
} from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import LabBlockView from "./LabBlocks";
import Sentence, { ConceptTag } from "./LabSentence";
import LabCheckCard, { type LabFeedback, type LabResponse } from "./LabCheck";
import LabPractice from "./LabPractice";
import s from "./GrammarLab.module.css";
import SurfaceButton from "@/components/ui/SurfaceButton";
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
        className={`${s.lessonStep} material-panel`}
        key={stepId}
        id={`section-${stepId}`}
        aria-labelledby={`heading-${stepId}`}
      >
        <header className={s.stepHeader}>
          <small>
            {planned.depth === "detail"
              ? "Aller plus loin"
              : `Étape ${core.findIndex((s) => s.id === stepId) + 1} sur ${core.length}`}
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
        <ActivityListIcon size={iconSize.lg} aria-hidden="true" />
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
        <ControlButton
          variant="quiet"
          size="row"
          icon={<TaskIcon size={iconSize.md} aria-hidden="true" />}
          onClick={() => changeMode("practice")}
        >
          Pratiquer dans une nouvelle situation
        </ControlButton>
      </div>
    </section>
  );
  return (
    <div className={s.lab} data-grammar-lab="reader">
      {/* A lesson's wash is quiet: its colours belong to the concepts (12.11). */}
      <PageWash
        skill="grammar"
        style={{ "--wash-share": "calc(var(--wash-skill-share) * 0.45)" } as CSSProperties}
      />
      <div className={s.readerTopline}>
        <ControlLink
          href="/grammar-lab"
          icon={<BackIcon size={iconSize.md} aria-hidden="true" />}
        >
          L’atelier
        </ControlLink>
        <div className={s.versionTools}>
          <Badge>Aperçu</Badge>
          <details className={s.versions}>
            <summary>
              <HistoryIcon size={iconSize.sm} aria-hidden="true" />
              Version {record.number}
              <DisclosureIcon size={iconSize.sm} aria-hidden="true" />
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
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Créer une nouvelle version"
              disabled={!providerReady || busy}
              onClick={() => void revise()}
            >
              <RefreshIcon size={iconSize.md} />
            </ControlButton>
          )}
        </div>
      </div>
      <header className={s.readerHero}>
        <div className={s.meta}>
          <SkillMark skill="grammar" size="sm" />
          <span className={s.levelTag}>{plan.level}</span>
          <span>
            <DurationIcon size={iconSize.sm} aria-hidden="true" />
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
          <MissionIcon size={iconSize.md} aria-hidden="true" />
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
        <ModeSwitch
          className={s.modes}
          label="Mode de lecture"
          value={mode}
          onChange={(next) => changeMode(next)}
          items={[
            { id: "guided", label: "Parcours guidé", icon: SequenceIcon },
            { id: "reference", label: "Fiche complète", icon: LessonIcon },
            { id: "practice", label: "S’entraîner", icon: TaskIcon },
          ]}
        />
        <ControlButton
          variant="icon"
          size="row"
          tooltip={
            highlight
              ? "Masquer les repères de couleur"
              : "Afficher les repères de couleur"
          }
          aria-pressed={highlight}
          onClick={() => setHighlight(!highlight)}
        >
          {highlight ? <RevealIcon size={iconSize.md} /> : <ConcealIcon size={iconSize.md} />}
        </ControlButton>
      </div>
      <div className={s.legend} aria-label="Les notions de la leçon">
        {plan.concepts.map((c) => (
          <ConceptTag key={c.id} id={c.id} concepts={plan.concepts} />
        ))}
      </div>
      {busy && (
        <p className={s.loading} role="status">
          <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
          Une nouvelle version est en préparation et sera vérifiée. La version
          actuelle reste disponible.
        </p>
      )}
      {error && (
        <div className={s.error} role="alert">
          {error}
          <ControlButton
            variant="quiet"
            size="row"
            icon={
              error.startsWith("Votre progression") ? (
                <RefreshIcon size={iconSize.md} aria-hidden="true" />
              ) : (
                <CloseIcon size={iconSize.md} aria-hidden="true" />
              )
            }
            onClick={() => {
              setError("");
              if (error.startsWith("Votre progression"))
                saveStep(active, finished ? "completed" : "active");
            }}
          >
            {error.startsWith("Votre progression")
              ? "Réessayer l’enregistrement"
              : "Fermer ce message"}
          </ControlButton>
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
          <aside className={`${s.outline} material-panel`}>
            <nav aria-label="Étapes de la leçon">
              {core.map((step, i) => (
                <SurfaceButton
                  key={step.id}
                  aria-current={
                    mode === "guided" && active === step.id ? "step" : undefined
                  }
                  disabled={!progressReady}
                  onClick={() => selectStep(step.id)}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <span>{step.title}</span>
                </SurfaceButton>
              ))}
            </nav>
            {plan.prerequisites.length > 0 && (
              <details className={s.prerequisites}>
                <summary>
                  <HintIcon size={iconSize.md} aria-hidden="true" />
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
                <small>Aller plus loin</small>
                {details.map((step) => (
                  <SurfaceButton
                    key={step.id}
                    aria-current={active === step.id ? "step" : undefined}
                    disabled={!progressReady}
                    onClick={() => selectStep(step.id)}
                  >
                    <HintIcon size={iconSize.sm} aria-hidden="true" />
                    {step.title}
                    <NextIcon size={iconSize.sm} aria-hidden="true" />
                  </SurfaceButton>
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
                      <HintIcon size={iconSize.md} aria-hidden="true" />
                      {step.title}
                      <DisclosureIcon size={iconSize.md} aria-hidden="true" />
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
                  <ControlButton
                    size="comfortable"
                    icon={<PreviousIcon size={iconSize.md} aria-hidden="true" />}
                    disabled={currentIndex === 0}
                    onClick={() =>
                      selectStep(core[Math.max(0, currentIndex - 1)].id)
                    }
                  >
                    Précédent
                  </ControlButton>
                  {currentIndex < core.length - 1 ? (
                    <ControlButton
                      variant="primary"
                      size="comfortable"
                      className={s.next}
                      icon={<NextIcon size={iconSize.md} aria-hidden="true" />}
                      onClick={() =>
                        selectStep(core[Math.max(0, currentIndex + 1)].id)
                      }
                    >
                      Continuer
                    </ControlButton>
                  ) : (
                    <ControlButton
                      variant="primary"
                      size="comfortable"
                      className={s.finish}
                      icon={<FinishIcon size={iconSize.md} aria-hidden="true" />}
                      onClick={() => {
                        setFinished(true);
                        saveStep(stepPlan.id, "completed");
                      }}
                    >
                      {finished ? "Lecture terminée" : "Terminer la lecture"}
                    </ControlButton>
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
