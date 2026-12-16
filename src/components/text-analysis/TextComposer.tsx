// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useRef, type CSSProperties, type ReactNode } from "react";
import {
  AnalyseIcon,
  CloseIcon,
  ConstructionIcon,
  EditIcon,
  FinishIcon,
  HintIcon,
  LoadingIcon,
  SaveWordIcon,
  iconSize,
} from "@/components/ui/icons";
import AccentKeyboard from "@/components/AccentKeyboard";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import TextArea from "@/components/ui/TextArea";
import { analysisWordCount } from "@/lib/text-analysis";
import type { TextMode } from "@/lib/text-workspace";
import s from "./TextComposer.module.css";

/**
 * Where a text starts (12.17): one glass panel with the text, the accents and the way on, and under
 * it a quiet line of what the analysis or the review will give. The page's head asks the question.
 */
export default function TextComposer({
  mode,
  text,
  onChange,
  onSubmit,
  onTransfer,
  busy,
  disabled,
  initializing = false,
  transferDisabled = false,
  children,
}: {
  mode: TextMode;
  text: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onTransfer: () => void;
  busy: boolean;
  disabled: boolean;
  initializing?: boolean;
  transferDisabled?: boolean;
  children?: ReactNode;
}) {
  const scope = useRef<HTMLElement>(null);
  const reading = mode === "reading";
  const count = analysisWordCount(text);
  const steps = reading
    ? [
        { icon: <HintIcon size={iconSize.md} />, title: "Comprendre", line: "Le sens et la traduction des passages." },
        { icon: <ConstructionIcon size={iconSize.md} />, title: "Observer", line: "Les mots, les structures et les liens." },
        { icon: <SaveWordIcon size={iconSize.md} />, title: "Retenir", line: "Le vocabulaire utile à retrouver plus tard." },
      ]
    : [
        { icon: <FinishIcon size={iconSize.md} />, title: "Faire le point", line: "Grammaire, vocabulaire et cohérence." },
        { icon: <ConstructionIcon size={iconSize.md} />, title: "Affiner", line: "Des corrections expliquées et des suggestions." },
        { icon: <EditIcon size={iconSize.md} />, title: "Réécrire", line: "Une version améliorée à retravailler." },
      ];
  return (
    <div className={s.layout}>
      <Surface as="section" material="panel" padding="none" className={`${s.card} motion-enter`} ref={scope}>
        <TextArea
          label={
            <span className={s.label}>
              {reading ? "Texte à explorer : une expression, un article ou quelques paragraphes" : "Votre texte : une pensée, un récit, un message"}
              <span className={s.limit}>Français · 3 000 mots au plus</span>
            </span>
          }
          className={s.field}
          aria-label={reading ? "Texte français à analyser" : "Votre texte libre en français"}
          placeholder={reading ? "Collez ou saisissez votre texte en français…" : "Laissez vos idées prendre forme…"}
          lang="fr"
          value={text}
          maxLength={reading ? 120000 : 20000}
          disabled={busy || initializing}
          onChange={(event) => onChange(event.target.value)}
        />
        <div className={s.accents}>
          <AccentKeyboard
            scope={scope}
            suggestionsKey={reading ? "text-analysis" : "free-writing"}
            disabled={busy || initializing}
            onInsert={onChange}
          />
        </div>
        <footer className={s.foot}>
          <span className={count > 3000 ? s.over : s.count} aria-live="polite">
            {count.toLocaleString("fr-FR")} / 3 000 mots · brouillon gardé sur cet appareil
            {!reading && " · le niveau estimé reste indicatif"}
          </span>
          <ControlButton
            variant="icon"
            size="row"
            tooltip="Effacer le brouillon"
            disabled={!text || busy}
            onClick={() => onChange("")}
          >
            <CloseIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton
            size="row"
            icon={reading ? <EditIcon size={iconSize.md} /> : <AnalyseIcon size={iconSize.md} />}
            disabled={!text.trim() || busy || transferDisabled}
            onClick={onTransfer}
          >
            {reading ? "Passer à l’écriture" : "Explorer en lecture"}
          </ControlButton>
          <ControlButton
            variant="primary"
            size="row"
            disabled={disabled || busy || count > 3000}
            icon={
              busy ? (
                <LoadingIcon size={iconSize.md} className="spin" />
              ) : reading ? (
                <AnalyseIcon size={iconSize.md} />
              ) : (
                <FinishIcon size={iconSize.md} />
              )
            }
            onClick={onSubmit}
          >
            {busy
              ? reading
                ? "Analyse en cours…"
                : "Évaluation en cours…"
              : reading
                ? "Analyser le texte"
                : "Évaluer mon texte"}
          </ControlButton>
        </footer>
        {children}
      </Surface>
      <ol className={s.steps} aria-label={reading ? "À découvrir dans votre analyse" : "À découvrir dans votre bilan"}>
        {steps.map((step, index) => (
          <li key={step.title} className="motion-enter" style={{ "--motion-order": index + 1 } as CSSProperties}>
            <span className={s.stepMark}>{step.icon}</span>
            <span>
              <strong>{step.title}</strong>
              <span>{step.line}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
