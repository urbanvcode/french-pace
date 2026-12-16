// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizAttempt } from "@prisma/client-frenchprep-v4";
import { analysisHref } from "@/components/quiz-system/results";
import Badge from "@/components/ui/Badge";
import { ControlLink } from "@/components/ui/ControlButton";
import type { CSSProperties } from "react";
import {
  AnalyseIcon,
  CorrectIcon,
  DisclosureIcon,
  DurationIcon,
  HistoryIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import RingMeter from "@/components/ui/RingMeter";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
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
    <Surface as="section" material="panel" padding="roomy" className={s.history} aria-labelledby="lesson-quiz-history" data-quiz-history>
      <div className={s.head}>
        <RowMark icon={HistoryIcon} tone="reading" size="lg" />
        <div className={s.headText}>
          <h2 id="lesson-quiz-history" className={t.panelTitle}>
            Vos tentatives de quiz
          </h2>
          <span className={t.meta}>Chaque essai garde vos réponses ; ouvrez-en un pour les relire.</span>
        </div>
        <Badge>{plural(history.length, "essai")}</Badge>
      </div>

      {!history.length ? (
        <p className={`${t.meta} ${s.empty}`}>
          <HistoryIcon size={iconSize.lg} aria-hidden="true" className={s.emptyIcon} />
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
              <li key={attempt.id} className="motion-enter" style={{ "--motion-order": attemptIndex } as CSSProperties}>
                <details className={s.attempt} data-quiz-attempt={attempt.id} data-replaced={replaced || undefined}>
                  <summary className={s.summary}>
                    <RingMeter share={percent / 100} tone="reading" size="sm">
                      {percent}
                    </RingMeter>
                    <span className={s.when}>
                      <span className={s.whenTitle}>
                        Essai {history.length - attemptIndex}
                        <span className={s.whenDate}>{when}</span>
                      </span>
                      <span className={s.whenCaption}>
                        {replaced
                          ? `Remplacé · ${answered}/${attempt.total} réponses · ${plural(attempt.score, "correcte")}`
                          : `${attempt.score} sur ${attempt.total} questions correctes (${percent} %)`}
                      </span>
                    </span>
                    <span className={s.score}>
                      {attempt.score}
                      <span className={s.scoreTotal}>/{attempt.total}</span>
                    </span>
                    <DisclosureIcon size={iconSize.md} aria-hidden="true" className={s.disclosure} />
                  </summary>

                  <div className={s.body}>
                    <ul className={s.facts} aria-label="Le détail de cet essai">
                      <li data-tone="right">
                        <Badge tone="correct" icon={<CorrectIcon size={iconSize.sm} aria-hidden="true" />}>
                          <strong>{attempt.score}</strong> {attempt.score > 1 ? "réussites" : "réussite"}
                        </Badge>
                      </li>
                      <li>
                        <Badge tone="incorrect" icon={<WrongIcon size={iconSize.sm} aria-hidden="true" />}>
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
                      <p className={`${t.meta} ${s.note}`}>
                        <DurationIcon size={iconSize.sm} aria-hidden="true" />Durée avant l’interruption : {formatElapsedTime(stored.elapsedSeconds)}</p>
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
                      size="row"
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
