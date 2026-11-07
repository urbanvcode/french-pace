import type { QuizAttempt } from "@prisma/client-frenchprep-v4";
import { analysisHref } from "@/components/quiz-system/results";
import { ControlLink } from "@/components/ui/ControlButton";
import { AnalyseIcon, DurationIcon, iconSize } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import { formatElapsedTime, readStoredAttempt, type PublicQuestion } from "./lesson-quiz";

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
    <Surface as="section" className="exercise-history" data-quiz-history>
      <div className="row between">
        <div>
          <span className="eyebrow">HISTORIQUE DES ESSAIS</span>
          <h2>Vos tentatives de quiz</h2>
        </div>
        <span className="badge">
          {history.length} essai{history.length !== 1 ? "s" : ""}
        </span>
      </div>

      {!history.length ? (
        <div className="exercise-history-empty">
          <DurationIcon size={20} />
          <span>
            <b>Aucun essai enregistré</b>
            <small>Vos résultats corrigés et les anciennes séries remplacées apparaîtront ici.</small>
          </span>
        </div>
      ) : (
        <div className="exercise-attempts">
          {history.map((attempt, attemptIndex) => {
            const stored = readStoredAttempt(attempt, questions);
            const wasInterrupted = stored.interrupted;
            const answeredCount = Object.keys(stored.answers).length;
            const percent = Math.round((attempt.score / ((wasInterrupted ? answeredCount : attempt.total) || 1)) * 100);
            const dateStr = new Date(attempt.createdAt).toLocaleDateString("fr-FR", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
            return (
              <details key={attempt.id} className="exercise-attempt" data-quiz-attempt={attempt.id}>
                <summary>
                  <span className="attempt-number">{history.length - attemptIndex}</span>
                  <span>
                    <b>{dateStr}</b>
                    <small>
                      {wasInterrupted
                        ? `Remplacé · ${answeredCount}/${attempt.total} réponses · ${attempt.score} correcte${attempt.score === 1 ? "" : "s"}`
                        : `${attempt.score} / ${attempt.total} questions correctes (${percent} %)`}
                    </small>
                  </span>
                  <span className={`attempt-score ${percent >= 70 ? "score-high" : percent >= 50 ? "score-medium" : "score-low"}`}>
                    {attempt.score}
                    <small>/{attempt.total}</small>
                  </span>
                </summary>

                <div className="attempt-body">
                  <div className={`attempt-scores ${wasInterrupted ? "interrupted" : ""}`}>
                    <span>
                      <b>{attempt.score}</b>Réussite
                    </span>
                    <span>
                      <b>{wasInterrupted ? answeredCount - attempt.score : attempt.total - attempt.score}</b>
                      {wasInterrupted ? "Incorrectes" : `Erreur${attempt.total - attempt.score > 1 ? "s" : ""}`}
                    </span>
                    <span>
                      <b>{percent}%</b>
                      {wasInterrupted ? "Sur les réponses données" : "Score global"}
                    </span>
                    {wasInterrupted && (
                      <span>
                        <b>{attempt.total - answeredCount}</b>Sans réponse
                      </span>
                    )}
                  </div>

                  {wasInterrupted && stored.elapsedSeconds !== null && (
                    <p className="small muted">Durée avant l’interruption : {formatElapsedTime(stored.elapsedSeconds)}</p>
                  )}

                  <div className="attempt-quiz-summary">
                    {stored.questions.map((question, questionIndex) => (
                      <div key={question.id} className="attempt-quiz-row">
                        <span className="attempt-q-num">Q{questionIndex + 1}</span>
                        <span className="attempt-q-text">{question.questionFrench}</span>
                        <span className="attempt-q-ans">
                          Votre réponse : <b>{stored.answers[question.id] || "Non répondu"}</b>
                        </span>
                      </div>
                    ))}
                  </div>

                  <ControlLink
                    href={analysisHref({ source: "quiz", id: attempt.id })}
                    icon={<AnalyseIcon size={iconSize.md} aria-hidden="true" />}
                  >
                    Analyser mes réponses
                  </ControlLink>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </Surface>
  );
}
