import Link from "next/link";
import { Headphones, FileText, BookOpen, ArrowRight } from "lucide-react";
export default function LessonCard({
  lesson,
  mode,
}: {
  mode?: "listening" | "reading";
  lesson: {
    id: string;
    title: string;
    sourceType: string;
    cefrLevel: string;
    analysisStatus: string;
    createdAt: Date;
    durationSeconds: number | null;
  };
}) {
  return (
    <Link
      href={`/study/${lesson.id}${mode ? `?mode=${mode}` : ""}`}
      className="lesson-card"
    >
      <div className={`lesson-thumb ${lesson.sourceType}`}>
        {mode === "reading" ? (
          <BookOpen size={27} strokeWidth={1.3} />
        ) : lesson.sourceType === "text" ? (
          <FileText size={27} strokeWidth={1.3} />
        ) : (
          <Headphones size={29} strokeWidth={1.3} />
        )}
      </div>
      <div className="lesson-content">
        <div className="lesson-meta">
          <span style={{ textTransform: "uppercase", letterSpacing: 1 }}>
            {lesson.sourceType === "rfi"
              ? "RFI · Journal en français facile"
              : lesson.sourceType === "text"
                ? "READING & REFLECTION"
                : lesson.sourceType}
          </span>
          <span className="badge">{lesson.cefrLevel}</span>
        </div>
        <h3>{lesson.title}</h3>
        <div className="lesson-meta">
          <span>
            {lesson.durationSeconds
              ? `${Math.round(lesson.durationSeconds / 60)} min`
              : "Self-paced"}
          </span>
          <span>·</span>
          <span>
            {lesson.analysisStatus === "ready"
              ? "Ready to study"
              : "Ready for analysis"}
          </span>
        </div>
      </div>
      <ArrowRight size={17} className="muted" />
    </Link>
  );
}
