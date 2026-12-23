// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, useState, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, BackIcon, ConstructionIcon, EditIcon, LoadingIcon, RatingIcon, TaskIcon, TrendUpIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { textKey, useSavedText } from "@/lib/use-saved-text";
import { applySafeCorrection, type Evaluation } from "@/lib/writing/evaluation";
import CorrectionHighlight from "./CorrectionHighlight";
import WritingPaper from "./WritingPaper";
import { Asked, Better, Fixes, Score } from "./panel/Report";
import { Sides, type Door } from "./panel/parts";
import p from "./panel/panel.module.css";
import s from "./WritingEvaluation.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
export type ReportDoor = "score" | "fixes" | "better" | "asked" | "tries";

/** The text as it was sent, its corrections marked where they stand. */
function Sent({ result, text, picked, onPick }: { result: Evaluation; text: string; picked?: number; onPick: (index: number) => void }) {
  const marks = result.corrections.flatMap((item, index) => {
    const start = text.indexOf(item.original);
    return start >= 0 && text.indexOf(item.original, start + 1) < 0 ? [{ start, end: start + item.original.length, index }] : [];
  }).sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let done = 0;
  for (const mark of marks) {
    if (mark.start < done) continue;
    parts.push(<InteractiveText key={`text-${done}`} text={text.slice(done, mark.start)} contextText={text} />, <CorrectionHighlight key={mark.index} index={mark.index} correction={result.corrections[mark.index]} picked={picked === mark.index} onSelect={() => onPick(mark.index)} />);
    done = mark.end;
  }
  parts.push(<InteractiveText key={`text-${done}`} text={text.slice(done)} contextText={text} />);
  return <div className={p.sent} lang="fr">{parts}</div>;
}

/**
 * « Mon évaluation » (redrawn 23 Dec 2026): your text as you sent it, marked, and beside it the panel: the
 * mark, the points to look at, the same text better said, the consigne point by point and your tries.
 * « Corriger » works on a copy; « Réécrire » opens that copy in place of the text. The marking is unchanged.
 */
export default function WritingEvaluation({ result, sourceText, onUse, onEvaluate, busy = false, freeWriting = false, sent, tries, startAt = "score" }: {
  result: Evaluation;
  sourceText: string;
  onUse: (text: string) => void;
  onEvaluate?: (text: string) => void;
  busy?: boolean;
  freeWriting?: boolean;
  /** When it was sent, and how long it is. */
  sent?: ReactNode;
  tries?: ReactNode;
  startAt?: ReportDoor;
}) {
  const [door, setDoor] = useState<ReportDoor>(startAt);
  const [fix, setFix] = useState(0);
  const [rewriting, setRewriting] = useState(false);
  const [applied, setApplied] = useState<number[]>([]);
  const [revision, setRevision, forgetRevision] = useSavedText(`rewrite:${textKey(sourceText)}`, sourceText);
  const field = useRef<HTMLTextAreaElement>(null);
  const corrected = (index: number) => applySafeCorrection(revision, result.corrections[index].original, result.corrections[index].corrected);
  const twice = (index: number) => { const { original } = result.corrections[index]; return sourceText.indexOf(original, sourceText.indexOf(original) + 1) >= 0; };
  const doors: Door<ReportDoor>[] = [
    { id: "score", name: "Résultat", tone: "var(--skill-writing)", Icon: RatingIcon },
    { id: "fixes", name: "À revoir", tone: "var(--tint-flag-b)", Icon: ConstructionIcon, badge: result.corrections.length || undefined, badgeName: `${result.corrections.length} points` },
    { id: "better", name: "Mieux dit", tone: "var(--skill-grammar)", Icon: AiIcon },
    { id: "asked", name: freeWriting ? "Conseils" : "Consigne", tone: "var(--tint-flag-a)", Icon: TaskIcon },
    ...(tries ? [{ id: "tries" as const, name: "Essais", tone: "var(--skill-writing)", Icon: TrendUpIcon }] : []),
  ];
  return (
    <Sides
      doors={doors}
      value={door}
      onPick={setDoor}
      label="Votre bilan"
      textLabel={rewriting ? "Votre atelier de réécriture" : "Votre texte, annoté"}
      text={rewriting ? (
        <WritingPaper
          text={revision}
          onText={setRevision}
          disabled={busy}
          label="Réécrire cette version"
          editorRef={field}
          minWords={result.length?.min}
          maxWords={result.length?.max}
          suggestedWords={result.length?.count}
          suggestionsKey={freeWriting ? "free-writing-rewrite" : "writing-rewrite"}
          status="Enregistré ici"
          tools={<>
            <ControlButton size="row" icon={<BackIcon {...md} />} onClick={() => setRewriting(false)}>Le texte envoyé</ControlButton>
            <ControlButton variant={onEvaluate ? "secondary" : "primary"} size="row" icon={<EditIcon {...md} />} disabled={busy} onClick={() => { onUse(revision); forgetRevision(); }}>Continuer dans l’éditeur</ControlButton>
          </>}
          action={onEvaluate && <ControlButton variant="primary" size="row" className={s.main} icon={busy ? <LoadingIcon {...md} /> : <AiIcon {...md} />} disabled={busy || revision.trim().length < 20} onClick={() => onEvaluate(revision)}>{busy ? "Lecture…" : "Évaluer"}</ControlButton>}
        />
      ) : (
        <>
          <Sent result={result} text={sourceText} picked={door === "fixes" ? fix : undefined} onPick={(index) => { setFix(index); setDoor("fixes"); }} />
          <footer className={s.foot}><span>{sent}</span><ControlButton variant="primary" size="row" className={s.main} icon={<EditIcon {...md} />} onClick={() => setRewriting(true)}>Réécrire</ControlButton></footer>
        </>
      )}
    >
      {door === "score" ? <Score result={result} freeWriting={freeWriting} />
        : door === "fixes" ? <Fixes result={result} at={fix} go={setFix} applied={applied} can={(index) => !busy && corrected(index) !== revision} repeated={twice} onApply={(index) => { setRevision(corrected(index)); setApplied((now) => [...new Set([...now, index])]); }} />
          : door === "better" ? <Better result={result} source={sourceText} busy={busy} onUse={onUse} />
            : door === "asked" ? <Asked result={result} freeWriting={freeWriting} />
              : tries}
    </Sides>
  );
}
