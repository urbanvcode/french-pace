// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { FrenchWords } from "@/components/daily-french/ConversationText";
import { placeOf } from "./model";

/** A line with its expressions in colour. Its grammar and its words keep the marks chosen in the help. */
export default function Lit({ text, context, phrases, english }: { text: string; context: string; phrases: string[]; english?: string }) {
  const cuts = phrases.map((phrase) => placeOf(text, phrase)).filter((one) => one !== null).sort((a, b) => a.from - b.from).filter((cut, at, all) => !all.slice(0, at).some((one) => one.to > cut.from));
  const words = (part: string) => part && <FrenchWords text={part} context={context} english={english} />;
  return <>{cuts.map((cut, at) => <span key={cut.from}>{words(text.slice(at ? cuts[at - 1].to : 0, cut.from))}<strong>{words(text.slice(cut.from, cut.to))}</strong></span>)}{words(text.slice(cuts.at(-1)?.to ?? 0))}</>;
}
