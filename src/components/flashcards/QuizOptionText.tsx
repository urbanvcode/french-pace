import InteractiveText from "@/components/vocabulary/InteractiveText";
import { quizQuestionParts } from "@/lib/quiz-question-text";
import s from "./ScheduledActivities.module.css";

export default function QuizOptionText({ text, context }: { text: string; context: string }) {
  // Only stack a true list of term/category pairs, never arbitrary semicolon prose.
  const pairs = text.split(/\s*;\s*/);
  const rows = pairs.length > 1 && pairs.every((pair) => /^(?:«\s*[^«»]+\s*»|[^:;]+)\s*:\s*[^:;]+$/.test(pair)) ? pairs : [text];
  return <span className={s.quizOptionContent}>{rows.map((row, rowIndex) => <span className={rows.length > 1 ? s.quizOptionPair : undefined} key={rowIndex}>{quizQuestionParts(row).map((part, index) => part.emphasis
    ? <em key={index}><InteractiveText text={part.text} contextText={context} /></em>
    : <InteractiveText key={index} text={part.text} contextText={context} />)}</span>)}</span>;
}
