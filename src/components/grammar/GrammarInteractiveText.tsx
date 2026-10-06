"use client";

import InteractiveText from "@/components/vocabulary/InteractiveText";

export default function GrammarInteractiveText({
  text,
  contextText,
  className = "",
  clickToOpen = true,
  highlights = [],
}: {
  text: string;
  contextText?: string;
  className?: string;
  clickToOpen?: boolean;
  highlights?: string[];
}) {
  return (
    <InteractiveText
      text={text}
      contextText={contextText}
      className={className}
      clickToOpen={clickToOpen}
      highlightPhrases={highlights}
    />
  );
}
