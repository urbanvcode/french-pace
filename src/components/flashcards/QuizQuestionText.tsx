import InteractiveText from "@/components/vocabulary/InteractiveText";
import { Fragment } from "react";
import { quizQuestionParts, quizQuestionLines } from "@/lib/quiz-question-text";

export default function QuizQuestionText({ text }: { text: string }) {
  return quizQuestionLines(text).map((line, lineIndex) => <Fragment key={lineIndex}>{lineIndex > 0 && <br />}{quizQuestionParts(line).map((part, index) => part.emphasis
    ? <em key={index}><InteractiveText text={part.text} contextText={text} /></em>
    : <InteractiveText key={index} text={part.text} contextText={text} />)}</Fragment>);
}
