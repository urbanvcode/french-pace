import { getExamLibraryItems, examSkillItems } from "@/lib/server/exam-library";
import type { Competency } from "@/lib/exam-scoring";
import LessonLibrary from "@/components/library/LessonLibrary";
import SkillLibrary from "@/components/SkillLibrary";

export default async function ExamLibrary({ skill }: { skill?: Competency }) {
  const items = await getExamLibraryItems(skill);
  return skill ? (
    <SkillLibrary
      skill={skill}
      items={examSkillItems(items)}
      totalLabel="épreuves"
    />
  ) : (
    <LessonLibrary
      initialItems={items}
      heading="Vos séries et examens"
      showOverview={false}
    />
  );
}
