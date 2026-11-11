"use client";
import { useRef, useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  AiIcon,
  InSentenceIcon,
  MoreIcon,
  PhrasesIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import LearningHelpPanel from "@/components/learning/LearningHelpPanel";
import s from "./WordContextHelp.module.css";

export default function WordContextHelp({
  word,
  sentence,
  provider,
  ready = true,
  action = "context",
}: {
  word: string;
  sentence: string;
  provider: string;
  ready?: boolean;
  action?: "context" | "explain" | "examples" | "translate";
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const Icon =
    action === "translate"
      ? TranslateIcon
      : action === "context"
        ? InSentenceIcon
        : action === "examples"
          ? PhrasesIcon
          : AiIcon;
  const label =
    action === "translate"
      ? "Traduire"
      : action === "context"
        ? "Dans cette phrase"
        : action === "examples"
          ? "Exemples"
          : "Expliquer";
  return (
    <>
      <SurfaceButton
        ref={trigger}
        className={s.contextAction}
        data-word-action={action}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <Icon size={iconSize.md} />
        <span>{label}</span>
        {action === "context" && (
          <MoreIcon size={iconSize.sm} className={s.chevron} aria-hidden="true" />
        )}
      </SurfaceButton>
      {open && (
        <LearningHelpPanel
          request={{ action, text: word, context: sentence, provider }}
          ready={ready}
          anchor={
            trigger.current?.closest<HTMLElement>(".global-word-menu") ||
            trigger.current
          }
          onClose={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
    </>
  );
}
