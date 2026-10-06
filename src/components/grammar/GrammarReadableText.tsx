import GrammarUsageText from "./GrammarUsageText";

export default function GrammarReadableText({
  text,
  highlights = [],
}: {
  text: string;
  highlights?: { text: string; tone: "positive" | "negative" | "neutral" }[];
}) {
  const sentences = text.split(/(?<=[.!;])\s+(?=[A-ZÀ-ÖØ-Þ])/u).filter(Boolean);
  return (
    <div className="grammar-readable-copy">
      {sentences.map((sentence, i) => (
        <p key={i}>
          <GrammarUsageText text={sentence} highlights={highlights} />
        </p>
      ))}
    </div>
  );
}
