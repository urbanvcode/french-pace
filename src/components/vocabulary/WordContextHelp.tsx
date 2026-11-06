"use client";
import { useRef, useState } from "react";
import {
  BookOpen,
  ChevronRight,
  Languages,
  MessageSquareText,
} from "lucide-react";
import { AiIcon } from "@/components/ui/icons";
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
      ? Languages
      : action === "context"
        ? MessageSquareText
        : action === "examples"
          ? BookOpen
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
      <button
        ref={trigger}
        className={s.contextAction}
        data-word-action={action}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <Icon size={16} />
        <span>{label}</span>
        {action === "context" && (
          <ChevronRight size={14} className={s.chevron} aria-hidden="true" />
        )}
      </button>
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
