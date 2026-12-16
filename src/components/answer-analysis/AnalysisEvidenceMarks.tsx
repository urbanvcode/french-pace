// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext, type ReactNode } from "react";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { AnswerAnalysisView, EvidenceLocation } from "@/lib/quiz-diagnosis";
import type { TextRange } from "@/lib/text-ranges";
import { MarkedText } from "./AnalysisDocuments";

/** A quote found in the source, with the number that joins its highlight to its step. */
export type NumberedEvidence = AnswerAnalysisView["evidence"][number] & { number: number };

export const numberEvidence = (view: AnswerAnalysisView | null | undefined): NumberedEvidence[] =>
  (view?.evidence ?? []).map((entry, index) => ({ ...entry, number: index + 1 }));

export type EvidenceLinks = {
  questionId: string;
  evidence: NumberedEvidence[];
  lit: number[];
  /** Lights these numbers wherever they're drawn. Null lets go. */
  light: (numbers: number[] | null) => void;
};

const Links = createContext<EvidenceLinks | null>(null);
export const EvidenceLinksProvider = ({ value, children }: { value: EvidenceLinks; children: ReactNode }) => (
  <Links.Provider value={value}>{children}</Links.Provider>
);
export const useEvidenceLinks = () => useContext(Links);

export const marksFrom = (evidence: NumberedEvidence[], match: (location: EvidenceLocation) => boolean) =>
  evidence.flatMap(({ location, number }) => (match(location) ? [{ start: location.start, end: location.end, numbers: [number] }] : []));

/** A saved text inside the question, with the analysis's quotes marked where they fall in it. */
export function MarkedField({
  text,
  match,
  ranges = [],
}: {
  text: string;
  match: (location: EvidenceLocation) => boolean;
  /** Marks of its own, such as the error to find. */
  ranges?: TextRange[];
}) {
  const links = useEvidenceLinks();
  const marks = links ? marksFrom(links.evidence, match) : [];
  if (!marks.length && !ranges.length) return <InteractiveText text={text} />;
  return <MarkedText text={text} ranges={ranges} marks={marks} questionId={links?.questionId} lit={links?.lit} onLight={links?.light} />;
}
