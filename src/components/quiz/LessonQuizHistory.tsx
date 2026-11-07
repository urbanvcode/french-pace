import type { QuizAttempt } from "@prisma/client-frenchprep-v4";
import { analysisHref } from "@/components/quiz-system/results";
import Badge from "@/components/ui/Badge";
import { ControlLink } from "@/components/ui/ControlButton";
import { AnalyseIcon, DurationIcon, iconSize } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import { formatElapsedTime, readStoredAttempt, storedAttemptRows, type PublicQuestion, type StoredAnswerView } from "./lesson-quiz";
import s from "./LessonQuizHistory.module.css";

/** Your answer in words, with the number the quiz gave it, or why it can't be shown. */
function StoredAnswer({ view }: { view: StoredAnswerView }) {
  if (view.kind === "answered")
    return (
      <span className={s.answer} data-attempt-answer="answered">
        Votre réponse :{" "}
        <Badge className={s.optionNumber} aria-label={`réponse ${view.number}`}>
          {view.number}
        </Badge>{" "}
        <span lang="fr" className={s.answerText}>
          {view.text}
        </span>
      </span>
    );
  return (
    <span className={s.answer} data-attempt-answer={view.kind}>
      {view.kind === "blank"
        ? "Non répondu"
        : view.why === "question"
          ? "Réponse enregistrée, mais la question a changé : le texte de votre choix n’a pas pu être retrouvé."
          : "Réponse enregistrée, mais illisible : elle n’a pas pu être associée à un choix."}
    </span>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/**
 * The learner's earlier tries at this lesson's quiz, newest first, in every shape they were stored:
 * the lesson's own questions with plain answers, a series with its questions, or a series replaced
 * before the end. Each one opens, and each links to its page of answers.
 */
export default function LessonQuizHistory({
  history,
  questions,
}: {
  history: QuizAttempt[];
  questions: PublicQuestion[];
}) {
  return (
    <Surface as="section" className={s.history} aria-labelledby="lesson-quiz-history" data-quiz-history>
      <div className={s.head}>
        <div>
          <span className={s.eyebrow}>Historique des essais</span>
          <h2 id="lesson-quiz-history" className={s.title}>
            Vos tentatives de quiz
          </h2>
        </div>
        <Badge>{plural(history.length, "essai")}</Badge>
      </div>

      {!history.length ? (
        <p className={s.empty}>
          <DurationIcon size={iconSize.lg} aria-hidden="true" />
          <span>
            <strong>Aucun essai enregistré</strong>
            Vos résultats corrigés et les anciennes séries remplacées apparaîtront ici.
          </span>
        </p>
      ) : (
        <ul className={s.list}>
          {history.map((attempt, attemptIndex) => {
            const stored = readStoredAttempt(attempt, questions);
            const replaced = stored.interrupted;
            const answered = Object.keys(stored.answers).length;
            const basis = (replaced ? answered : attempt.total) || 1;
            const percent = Math.round((attempt.score / basis) * 100);
            const when = new Date(attempt.createdAt).toLocaleDateString("fr-FR", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
            const wrong = replaced ? answered - attempt.score : attempt.total - attempt.score;
            return (
              <li key={attempt.id}>
                <details className={s.attempt} data-quiz-attempt={attempt.id}>
                  <summary className={s.summary}>
                    <span className={s.number}>{history.length - attemptIndex}</span>
                    <span className={s.when}>
                      <b>{when}</b>
                      <small>
                        {replaced
                          ? `Remplacé · ${answered}/${attempt.total} réponses · ${plural(attempt.score, "correcte")}`
                          : `${attempt.score} / ${attempt.total} questions correctes (${percent} %)`}
                      </small>
                    </span>
                    <span className={s.score}>
                      {attempt.score}
                      <small>/{attempt.total}</small>
                    </span>
                  </summary>

                  <div className={s.body}>
                    <ul className={s.facts} aria-label="Le détail de cet essai">
                      <li>
                        <Badge>
                          <strong>{attempt.score}</strong> {attempt.score > 1 ? "réussites" : "réussite"}
                        </Badge>
                      </li>
                      <li>
                        <Badge>
                          <strong>{wrong}</strong> {replaced ? plural(wrong, "incorrecte").replace(/^\d+ /u, "") : wrong > 1 ? "erreurs" : "erreur"}
                        </Badge>
                      </li>
                      <li>
                        <Badge>
                          <strong>{percent} %</strong> {replaced ? "des réponses données" : "au total"}
                        </Badge>
                      </li>
                      {replaced && (
                        <li>
                          <Badge>
                            <strong>{attempt.total - answered}</strong> sans réponse
                          </Badge>
                        </li>
                      )}
                    </ul>

                    {replaced && stored.elapsedSeconds !== null && (
                      <p className={s.note}>Durée avant l’interruption : {formatElapsedTime(stored.elapsedSeconds)}</p>
                    )}

                    <ol className={s.questions}>
                      {storedAttemptRows(stored).map((row, rowIndex) => (
                        <li key={row.id} className={s.question} data-attempt-question>
                          <span className={s.questionNumber}>Q{rowIndex + 1}</span>
                          <span lang={row.question ? "fr" : undefined} className={s.questionText}>
                            {row.question?.questionFrench ?? "Cette question n’est plus dans le quiz."}
                          </span>
                          <StoredAnswer view={row.answer} />
                        </li>
                      ))}
                    </ol>

                    <ControlLink
                      className={s.link}
                      href={analysisHref({ source: "quiz", id: attempt.id })}
                      icon={<AnalyseIcon size={iconSize.md} aria-hidden="true" />}
                    >
                      Analyser mes réponses
                    </ControlLink>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </Surface>
  );
}
