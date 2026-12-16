// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { post } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, HistoryIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { LabPlan, PublicLabCheck } from "@/lib/grammar-lab/schema";
import type { LabFeedback } from "./LabCheck";
import LabQuiz, { type LabQuizSet } from "./LabQuiz";
import s from "./GrammarLab.module.css";
type HistoryItem = {
  id: string;
  createdAt: string;
  total: number;
  answered: number;
  status: string;
};
type SeriesReply = {
  sessionId: string;
  revisionId: string;
  checks: PublicLabCheck[];
  answers: Record<string, LabFeedback>;
  status?: string;
};
export default function LabPractice({
  id,
  revisionId,
  plan,
  highlight = true,
}: {
  id: string;
  revisionId: string;
  plan: LabPlan;
  highlight?: boolean;
}) {
  const { provider, ready } = useAIProvider();
  const savedSession = useSearchParams().get("session");
  const [focus, setFocus] = useState(""),
    [count, setCount] = useState(5),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [set, setSet] = useState<LabQuizSet | null>(null),
    [history, setHistory] = useState<HistoryItem[]>([]);
  async function refresh() {
    const r = await fetch(
      `/api/grammar-lab/${id}/practice?revision=${encodeURIComponent(revisionId)}`,
      { cache: "no-store" },
    );
    const data = await r.json();
    if (!r.ok) throw new Error(data.error);
    setHistory(data.sessions);
  }
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
    if (savedSession)
      void openSet(savedSession).catch((e) => setError(e.message));
  }, [id, revisionId]); // eslint-disable-line react-hooks/exhaustive-deps
  function rememberSet(value: SeriesReply) {
    if (value.revisionId !== revisionId)
      throw new Error(
        "Cette série appartient à une autre version de la leçon.",
      );
    setSet({
      sessionId: value.sessionId,
      revisionId: value.revisionId,
      checks: value.checks,
      answers: value.answers,
      completed: value.status === "completed",
    });
    const url = new URL(location.href);
    url.searchParams.set("view", "practice");
    url.searchParams.set("session", value.sessionId);
    url.searchParams.set("revision", revisionId);
    window.history.replaceState(null, "", url);
  }
  async function openSet(sessionId: string) {
    const r = await fetch(
      `/api/grammar-lab/${id}/practice?session=${encodeURIComponent(sessionId)}`,
    );
    const data = await r.json();
    if (!r.ok) throw new Error(data.error);
    rememberSet(data);
  }
  async function generate() {
    setBusy(true);
    setError("");
    try {
      rememberSet(
        await post<SeriesReply>(`/api/grammar-lab/${id}/practice/generate`, {
          revisionId,
          count,
          focus,
          provider,
        }),
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Impossible de préparer les exercices.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={s.practicePanel} aria-labelledby="lab-practice-title">
      <div className={s.sectionIntro}>
        <span className={s.largeIcon}>
          <AiIcon size={iconSize.xl} />
        </span>
        <div>
          <small>Réutiliser ce que vous avez compris</small>
          <h2 id="lab-practice-title">
            Une nouvelle situation, le même savoir-faire.
          </h2>
          <p>
            Préparez des exercices ciblés ou reprenez une série conservée. Les
            vérifications du parcours restent disponibles sans nouvelle
            génération.
          </p>
        </div>
      </div>
      <form
        className={s.practiceBuilder}
        onSubmit={(e) => {
          e.preventDefault();
          void generate();
        }}
      >
        <label htmlFor="practice-focus">
          Un point à travailler davantage ? <span>Facultatif</span>
        </label>
        <input
          id="practice-focus"
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          maxLength={800}
          placeholder="Ex. : la place du pronom devant un infinitif"
        />
        <div className={s.builderBottom}>
          <fieldset className={s.countChoices}>
            <legend>Nombre de questions</legend>
            {[3, 5, 8].map((n) => (
              <label key={n} data-selected={count === n}>
                <input
                  type="radio"
                  name="lab-count"
                  value={n}
                  checked={count === n}
                  onChange={() => setCount(n)}
                />
                {n}
              </label>
            ))}
          </fieldset>
          <ControlButton
            type="submit"
            variant="primary"
            size="comfortable"
            className={s.quietAction}
            disabled={busy || !ready}
            icon={
              busy ? (
                <LoadingIcon size={iconSize.md} className="motion-turn" />
              ) : (
                <AiIcon size={iconSize.md} />
              )
            }
          >
            {busy ? "Préparation et vérification…" : "Créer ma série"}
          </ControlButton>
        </div>
        <p className={s.finePrint}>
          Les formats sont choisis selon la notion. Chaque réponse reçoit une
          explication, et la réponse juste s’affiche après chaque essai.
        </p>
      </form>
      {busy && (
        <p className={s.loading} role="status">
          Les nouvelles questions sont rédigées, vérifiées puis conservées. Vous
          pouvez suivre la demande dans la file IA.
        </p>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {history.length > 0 && (
        <div className={s.practiceHistory}>
          <h3>
            <HistoryIcon size={iconSize.md} />
            Vos séries
          </h3>
          <div>
            {history.map((item) => (
              <SurfaceButton
                key={item.id}
                className={s.historyButton}
                aria-pressed={set?.sessionId === item.id}
                disabled={busy}
                onClick={async () => {
                  setError("");
                  try {
                    await openSet(item.id);
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "Série introuvable.",
                    );
                  }
                }}
              >
                <span>
                  {new Date(item.createdAt).toLocaleDateString("fr-FR")} ·{" "}
                  {item.total} questions
                </span>
                <small>
                  {item.answered}/{item.total} réponses enregistrées
                </small>
              </SurfaceButton>
            ))}
          </div>
        </div>
      )}
      {set && (
        <section className={s.practiceSet} aria-label="Votre série">
          <LabQuiz
            key={set.sessionId}
            lessonId={id}
            set={set}
            concepts={plan.concepts}
            highlight={highlight}
            onChecked={() => void refresh().catch(() => {})}
          />
        </section>
      )}
    </section>
  );
}
