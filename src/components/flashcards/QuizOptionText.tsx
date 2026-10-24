import InteractiveText from "@/components/vocabulary/InteractiveText";
import { quizQuestionParts } from "@/lib/quiz-question-text";
import s from "./ScheduledActivities.module.css";

export default function QuizOptionText({
  text,
  context,
}: {
  text: string;
  context: string;
}) {
  const scheduleRows = text
    .split(/\s*;\s*|\r?\n+/)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) =>
      row.match(
        /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s*:\s*(.+)$/iu,
      ),
    );
  if (
    scheduleRows.length >= 2 &&
    scheduleRows.every(Boolean) &&
    new Set(scheduleRows.map((row) => row![1].toLocaleLowerCase("fr"))).size ===
      scheduleRows.length
  ) {
    return (
      <span className={s.scheduleOption}>
        {scheduleRows.map((row, index) => (
          <span className={s.scheduleColumn} key={index}>
            <span className={s.scheduleDay}>{row![1]}</span>
            <span className={s.scheduleTask}>
              <InteractiveText text={row![2]} contextText={context} />
            </span>
          </span>
        ))}
      </span>
    );
  }
  // Only stack a true list of term/category pairs, never arbitrary semicolon prose.
  const pairs = text.split(/\s*;\s*/);
  const rows =
    pairs.length > 1 &&
    pairs.every((pair) => /^(?:«\s*[^«»]+\s*»|[^:;]+)\s*:\s*[^:;]+$/.test(pair))
      ? pairs
      : [text];
  return (
    <span className={s.quizOptionContent}>
      {rows.map((row, rowIndex) => (
        <span
          className={rows.length > 1 ? s.quizOptionPair : undefined}
          key={rowIndex}
        >
          {quizQuestionParts(row).map((part, index) =>
            part.emphasis ? (
              <em key={index}>
                <InteractiveText text={part.text} contextText={context} />
              </em>
            ) : (
              <InteractiveText
                key={index}
                text={part.text}
                contextText={context}
              />
            ),
          )}
        </span>
      ))}
    </span>
  );
}
