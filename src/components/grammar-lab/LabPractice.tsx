"use client";
import { useEffect, useState } from "react";
import { BookOpenCheck, Clock3, Sparkles } from "lucide-react";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { LabPlan, PublicLabCheck } from "@/lib/grammar-lab/schema";
import LabCheckCard, { type LabFeedback, type LabResponse } from "./LabCheck";
import s from "./GrammarLab.module.css";
type PracticeSet = {
  sessionId: string;
  revisionId: string;
  checks: PublicLabCheck[];
  answers: Record<string, LabFeedback>;
};
type HistoryItem = {
  id: string;
  createdAt: string;
  total: number;
  answered: number;
  status: string;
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
  const [focus, setFocus] = useState(""),
    [count, setCount] = useState(5),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [set, setSet] = useState<PracticeSet | null>(null),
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
    const savedSession = new URLSearchParams(location.search).get("session");
    if (savedSession)
      void openSet(savedSession).catch((e) => setError(e.message));
  }, [id, revisionId]); // eslint-disable-line react-hooks/exhaustive-deps
  function rememberSet(value: PracticeSet) {
    if (value.revisionId !== revisionId)
      throw new Error(
        "Cette série appartient à une autre version de la leçon.",
      );
    setSet(value);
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
        await post<PracticeSet>(`/api/grammar-lab/${id}/practice/generate`, {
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
  async function answer(
    checkId: string,
    input: LabResponse,
    action: "answer" | "reveal" = "answer",
  ) {
    if (!set) return;
    const feedback = await post<LabFeedback>(
      `/api/grammar-lab/${id}/practice`,
      { revisionId, sessionId: set.sessionId, checkId, action, ...input },
    );
    setSet((current) =>
      current
        ? { ...current, answers: { ...current.answers, [checkId]: feedback } }
        : null,
    );
    await refresh();
  }
  const values = Object.values(set?.answers || {});
  return (
    <section className={s.practicePanel} aria-labelledby="lab-practice-title">
      <div className={s.sectionIntro}>
        <span className={s.largeIcon}>
          <BookOpenCheck size={24} />
        </span>
        <div>
          <small>RÉUTILISER CE QUE VOUS AVEZ COMPRIS</small>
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
          <button className={s.primary} disabled={busy || !ready}>
            <Sparkles size={17} />
            {busy ? "Préparation et vérification…" : "Créer ma série"}
          </button>
        </div>
        <p className={s.finePrint}>
          Les formats sont choisis selon la notion. Chaque réponse reçoit une
          explication ; les accents et terminaisons comptent.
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
            <Clock3 size={17} />
            Vos séries
          </h3>
          <div>
            {history.map((item) => (
              <button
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
              </button>
            ))}
          </div>
        </div>
      )}
      {set && (
        <section className={s.practiceSet}>
          <header>
            <h3>Votre série</h3>
            <p>
              {values.length}/{set.checks.length} réponses ·{" "}
              {values.filter((v) => v.firstCorrect).length} justes au premier
              essai
            </p>
          </header>
          {set.checks.map((check) => (
            <LabCheckCard
              key={`${set.sessionId}-${check.id}`}
              check={check}
              concepts={plan.concepts}
              highlight={highlight}
              feedback={set.answers[check.id]}
              onAnswer={(input) => answer(check.id, input)}
              onReveal={() => answer(check.id, {}, "reveal")}
            />
          ))}
        </section>
      )}
    </section>
  );
}
