// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import InteractiveText from "@/components/vocabulary/InteractiveText";

export default function GrammarInteractiveText({
  text,
  contextText,
  className = "",
  clickToOpen = true,
  wordTabStops = true,
  highlights = [],
}: {
  text: string;
  contextText?: string;
  className?: string;
  clickToOpen?: boolean;
  wordTabStops?: boolean;
  highlights?: string[];
}) {
  // Literal separators must stay text nodes so inline emphasis cannot swallow spaces.
  if (!/[\p{L}\p{N}]/u.test(text)) return <>{text}</>;
  return (
    <InteractiveText
      text={text}
      contextText={contextText}
      className={className}
      clickToOpen={clickToOpen}
      wordTabStops={wordTabStops}
      highlightPhrases={highlights}
    />
  );
}
