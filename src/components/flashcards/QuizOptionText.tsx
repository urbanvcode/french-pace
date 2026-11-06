import InteractiveText from "@/components/vocabulary/InteractiveText";
import { quizOptionRows, quizQuestionParts } from "@/lib/quiz-question-text";
import s from "./ScheduledActivities.module.css";

export default function QuizOptionText({
  text,
  context,
}: {
  text: string;
  context: string;
}) {
  const layout = quizOptionRows(text);
  if (layout.kind === "schedule") {
    return (
      <span className={s.scheduleOption}>
        {layout.rows.map((row, index) => (
          <span className={s.scheduleColumn} key={index}>
            <span className={s.scheduleDay}>{row.day}</span>
            <span className={s.scheduleTask}>
              <InteractiveText text={row.task} contextText={context} />
            </span>
          </span>
        ))}
      </span>
    );
  }
  const { rows } = layout;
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
