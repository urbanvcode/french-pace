import {
  CheckCircle2,
  CircleDashed,
  ScanText,
  Target,
} from "lucide-react";
import { ContinueIcon, HintIcon, RestartIcon } from "@/components/ui/icons";
import { quizQuestionParts } from "@/lib/quiz-question-text";
import QuizOptionText from "./QuizOptionText";
import s from "./QuizResults.module.css";

type Question = { id: string; question: string };
type Feedback = {
  summary: string;
  nextStep: string;
  answers: { questionId: string; verdict: string }[];
};
export default function QuizResults({
  questions,
  feedback,
  onReview,
}: {
  questions: Question[];
  feedback: Feedback;
  onReview: (index: number) => void;
}) {
  const outcomes = questions.map(
    (question) =>
      feedback.answers.find((answer) => answer.questionId === question.id)
        ?.verdict || "incorrect",
  );
  const correct = outcomes.filter((verdict) => verdict === "correct").length;
  const partial = outcomes.filter((verdict) => verdict === "partial").length;
  const review = questions.length - correct;
  const percent = Math.round((correct / Math.max(1, questions.length)) * 100);
  return (
    <section className={s.results} aria-label="Bilan du quiz">
      <header className={s.hero}>
        <div className={s.heroText}>
          <span className={s.eyebrow}>
            <CheckCircle2 size={15} /> QUIZ CORRIGÉ
          </span>
          <h2>Votre bilan</h2>
          <p>
            {percent === 100
              ? "Bravo, toutes les réponses sont correctes !"
              : percent >= 70
                ? "Une belle avancée. Consolidez les derniers points."
                : "Chaque réponse vous aide à progresser."}
          </p>
          <div className={s.heroActions}>
            {review > 0 && (
              <button
                type="button"
                className={s.primary}
                onClick={() =>
                  onReview(
                    outcomes.findIndex((verdict) => verdict !== "correct"),
                  )
                }
              >
                Revoir mes erreurs <ContinueIcon size={16} />
              </button>
            )}
            <button
              type="button"
              className={s.secondary}
              onClick={() => onReview(0)}
            >
              <ScanText size={16} /> Revoir les questions
            </button>
          </div>
        </div>
        <div
          className={s.score}
          role="img"
          aria-label={`${correct} réponses correctes sur ${questions.length}, soit ${percent} %`}
        >
          <svg viewBox="0 0 160 160" aria-hidden="true">
            <circle cx="80" cy="80" r="67" className={s.track} />
            <circle
              cx="80"
              cy="80"
              r="67"
              pathLength="100"
              strokeDasharray={`${percent} 100`}
              className={s.fill}
            />
          </svg>
          <div>
            <strong>
              {percent}
              <small>%</small>
            </strong>
            <span>
              {correct} / {questions.length} correctes
            </span>
          </div>
        </div>
      </header>
      <div className={s.stats}>
        <div>
          <CheckCircle2 size={19} />
          <strong>{correct}</strong>
          <span>Correctes</span>
        </div>
        <div>
          <CircleDashed size={19} />
          <strong>{partial}</strong>
          <span>À préciser</span>
        </div>
        <div>
          <RestartIcon size={19} />
          <strong>{questions.length - correct - partial}</strong>
          <span>À revoir</span>
        </div>
      </div>
      <div className={s.insights}>
        <article>
          <span className={s.sectionTitle}>
            <Target size={18} /> Ce que vous avez appris
          </span>
          <p>
            <QuizOptionText
              text={feedback.summary}
              context={feedback.summary}
            />
          </p>
        </article>
        <article>
          <span className={s.sectionTitle}>
            <HintIcon size={18} /> Votre prochaine étape
          </span>
          <p>
            <QuizOptionText
              text={feedback.nextStep}
              context={feedback.nextStep}
            />
          </p>
        </article>
      </div>
      <section className={s.questions} aria-label="Résultats par question">
        <div className={s.questionHeader}>
          <h3>Votre parcours, question par question</h3>
          <span>
            {review
              ? `${review} point${review > 1 ? "s" : ""} à consolider`
              : "Parcours réussi"}
          </span>
        </div>
        <div className={s.questionList}>
          {questions.map((question, index) => (
            <button
              type="button"
              key={question.id}
              className={s.question}
              onClick={() => onReview(index)}
              aria-label={`Revoir la question ${index + 1}`}
            >
              <span className={s.number}>
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className={s.questionCopy}>
                <strong>
                  {quizQuestionParts(question.question)
                    .map((part) => part.text)
                    .join("")}
                </strong>
                <small>
                  {outcomes[index] === "correct"
                    ? "Bonne réponse"
                    : outcomes[index] === "partial"
                      ? "À préciser"
                      : "À revoir"}
                </small>
              </span>
              {outcomes[index] === "correct" ? (
                <CheckCircle2 size={18} className={s.correct} />
              ) : (
                <RestartIcon size={18} className={s.review} />
              )}
              <ContinueIcon size={16} />
            </button>
          ))}
        </div>
      </section>
    </section>
  );
}
