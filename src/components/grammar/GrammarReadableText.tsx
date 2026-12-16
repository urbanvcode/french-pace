// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { GrammarInline } from "./GrammarLessonText";

export default function GrammarReadableText({
  text,
  highlights = [],
}: {
  text: string;
  highlights?: { text: string; tone: "positive" | "negative" | "neutral" }[];
}) {
  // Only authored paragraph breaks start a new line; sentences use available space.
  const sentences = text.split(/\n+/u).filter(Boolean);
  return (
    <div className="grammar-readable-copy">
      {sentences.map((sentence, i) => (
        <p key={i}>
          <GrammarInline text={sentence} highlights={highlights} />{" "}
        </p>
      ))}
    </div>
  );
}
