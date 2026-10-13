"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  BotMessageSquare,
  Copy,
  Languages,
  ScanText,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { playFrenchAudio } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getTranscriptSelectionText } from "@/lib/transcript-selection";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";
import { post } from "@/components/ui";

type SelectionState = {
  text: string;
  x: number;
  y: number;
  insideTutor: boolean;
  insideTranscript: boolean;
  transcriptRange: Range | null;
  host: HTMLElement;
};
export default function SelectionTutorActions() {
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [translation, setTranslation] = useState("");
  const [translating, setTranslating] = useState(false);
  const { provider, ready } = useAIProvider();
  useEffect(() => {
    const read = (event: MouseEvent | KeyboardEvent) => {
      if ((event.target as Element)?.closest?.(".selection-tutor-popover"))
        return;
      const active = document.activeElement?.tagName;
      if (active === "INPUT" || active === "TEXTAREA") return;
      const selected = window.getSelection();
      const rawText = selected?.toString().trim() || "";
      const range = selected?.rangeCount
        ? selected.getRangeAt(0).cloneRange()
        : null;
      const elementFor = (node: Node) =>
        node.nodeType === Node.ELEMENT_NODE
          ? (node as Element)
          : node.parentElement;
      const origin = range ? elementFor(range.commonAncestorContainer) : null;
      const insideTutor = !!origin?.closest(".tutor-container");
      const transcript = range
        ? elementFor(range.startContainer)?.closest(".transcript")
        : null;
      const insideTranscript =
        !!transcript &&
        elementFor(range!.endContainer)?.closest(".transcript") === transcript;
      const text =
        insideTranscript && range ? getTranscriptSelectionText(range) : rawText;
      const maxLength = 30000;
      if (text.length < 2 || text.length > maxLength || !range) {
        setSelection(null);
        setTranslation("");
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect) {
        setSelection({
          text,
          x: Math.min(window.innerWidth - 280, Math.max(12, rect.left)),
          y: Math.min(window.innerHeight - 58, rect.bottom + 8),
          insideTutor,
          insideTranscript,
          transcriptRange: insideTranscript ? range : null,
          host:
            origin?.closest<HTMLDialogElement>("dialog[open]") || document.body,
        });
        setTranslation("");
      }
    };
    document.addEventListener("mouseup", read);
    document.addEventListener("keyup", read);
    return () => {
      document.removeEventListener("mouseup", read);
      document.removeEventListener("keyup", read);
    };
  }, []);
  const ask = (prompt: string, task: "tutor" | "grammar-analysis" = "tutor") => {
    window.dispatchEvent(
      new CustomEvent(
        selection?.insideTutor
          ? "frenchprep:full-tutor-draft"
          : "frenchprep:ask-tutor",
        { detail: { prompt, task } },
      ),
    );
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };
  const explainSelection = () => {
    if (!selection) return;
    if (selection.insideTranscript && selection.transcriptRange) {
      window.dispatchEvent(
        new CustomEvent("frenchprep:explain-study-selection", {
          detail: { range: selection.transcriptRange },
        }),
      );
      window.getSelection()?.removeAllRanges();
      setSelection(null);
      setTranslation("");
      return;
    }
    ask(
      `Explique clairement ce passage dans son contexte : « ${selection.text} »`,
    );
  };
  const copy = () => {
    if (!selection) return;
    void navigator.clipboard.writeText(selection.text);
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };
  const translate = async () => {
    if (!selection || translating) return;
    if (!ready || provider === "manual") {
      setTranslation(
        "Activez un fournisseur IA dans les réglages pour obtenir la traduction.",
      );
      return;
    }
    setTranslating(true);
    try {
      const result = await withSessionAI<{ translation: string }>(
        sessionAIKey(
          "selection-translation",
          provider,
          selection.text.toLocaleLowerCase("fr"),
        ),
        () =>
          post<{ translation: string }>("/api/vocabulary/translate", {
            text: selection.text,
            provider,
          }),
      );
      setTranslation(result.translation);
    } catch {
      setTranslation("Traduction indisponible pour le moment.");
    } finally {
      setTranslating(false);
    }
  };
  if (!selection) return null;
  return createPortal(
    <div
      className="selection-tutor-popover"
      popover="manual"
      ref={(element) => {
        if (element && !element.matches(":popover-open")) element.showPopover();
      }}
      style={{ inset: "auto", margin: 0, left: selection.x, top: selection.y }}
    >
      <div
        className="selection-tutor-actions"
        role="toolbar"
        aria-label="Actions pour le texte sélectionné"
      >
        <button
          onClick={() => {
            void playFrenchAudio(selection.text);
            window.getSelection()?.removeAllRanges();
            setSelection(null);
          }}
        >
          <Volume2 size={14} />
          Écouter
        </button>
        <button onClick={explainSelection}>
          <BotMessageSquare size={14} />
          Expliquer
        </button>
        <button
          onClick={() =>
            ask(
              `Analyse la grammaire et les expressions de ce passage : « ${selection.text} »`,
              "grammar-analysis",
            )
          }
        >
          <ScanText size={14} />
          Grammaire
        </button>
        <button
          onClick={() => void translate()}
          aria-expanded={!!translation}
          disabled={translating}
        >
          <Languages size={14} />
          {translating ? "Traduction…" : "Traduire"}
        </button>
        <button onClick={copy}>
          <Copy size={14} />
          Copier
        </button>
        {!selection.insideTutor && (
          <Link
            href="/tutor"
            onClick={() =>
              localStorage.setItem(
                "frenchprep:tutor-draft",
                `Explique ce passage : « ${selection.text} »`,
              )
            }
          >
            <ExternalLink size={14} />
            Tuteur complet
          </Link>
        )}
        <button
          className="icon-button"
          onClick={() => setSelection(null)}
          aria-label="Fermer"
        >
          <X size={14} />
        </button>
      </div>
      {translation && (
        <div className="selection-quick-translation" role="status">
          <span>Traduction rapide</span>
          <p>{translation}</p>
        </div>
      )}
    </div>,
    selection.host,
  );
}
