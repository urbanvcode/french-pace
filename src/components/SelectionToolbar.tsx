"use client";
import { useEffect, useLayoutEffect, useRef, useState, useId } from "react";
import { useWordHoverStyle } from "@/lib/word-hover-style";
import { createPortal } from "react-dom";
import {
  BotMessageSquare,
  Copy,
  Languages,
  Loader2,
  MoreHorizontal,
  ScanText,
  Volume2,
  X,
} from "lucide-react";
import { AiIcon } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { contextTitle, openTutor } from "@/lib/tutor/open";
import { playFrenchAudio } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getTranscriptSelectionText } from "@/lib/transcript-selection";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";
import { post } from "@/components/ui";
import s from "./SelectionToolbar.module.css";
import LearningHelpPanel from "./learning/LearningHelpPanel";
import type { LearningHelpAction } from "@/lib/learning-help";

type SelectionState = {
  text: string;
  context: string;
  id: number;
  range: Range;
  insideTutor: boolean;
  host: HTMLElement;
};
export default function SelectionToolbar() {
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const readingStyle = useWordHoverStyle();
  const [translation, setTranslation] = useState("");
  const [translating, setTranslating] = useState(false);
  const [more, setMore] = useState(false);
  const [helpAction, setHelpAction] = useState<LearningHelpAction | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const requestVersion = useRef(0);
  const extraId = useId();
  const { provider, ready } = useAIProvider();
  const dismiss = () => {
    requestVersion.current++;
    window.getSelection()?.removeAllRanges();
    setSelection(null);
    setTranslation("");
    setTranslating(false);
    setMore(false);
    setHelpAction(null);
  };
  useLayoutEffect(() => {
    const element = popoverRef.current;
    if (!selection || !element) return;
    if (!element.matches(":popover-open")) element.showPopover();
    const fit = () => {
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft || 0) + 12;
      const top = (viewport?.offsetTop || 0) + 12;
      const right = left + (viewport?.width || window.innerWidth) - 24;
      const bottom = top + (viewport?.height || window.innerHeight) - 24;
      element.style.maxWidth = `${right - left}px`;
      element.style.maxHeight = `${bottom - top}px`;
      const rects = Array.from(selection.range.getClientRects()).filter(
        (rect) => rect.width && rect.height,
      );
      const first = rects[0];
      const last = rects.at(-1);
      if (!first || !last) {
        setSelection(null);
        return;
      }
      const below = last.bottom + 10;
      const above = first.top - element.offsetHeight - 10;
      const placement =
        below + element.offsetHeight <= bottom || above < top
          ? "below"
          : "above";
      const anchor = placement === "below" ? last : first;
      const anchorX = anchor.left + anchor.width / 2;
      const x = Math.max(
        left,
        Math.min(
          anchorX - element.offsetWidth / 2,
          right - element.offsetWidth,
        ),
      );
      const y = Math.max(
        top,
        Math.min(
          placement === "below" ? below : above,
          bottom - element.offsetHeight,
        ),
      );
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.setProperty(
        "--selection-origin-x",
        `${Math.max(0, Math.min(anchorX - x, element.offsetWidth))}px`,
      );
      element.dataset.placement = placement;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", fit, true);
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[data-learning-help-panel]:popover-open"))
        return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", fit, true);
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
      document.removeEventListener("keydown", escape, true);
    };
  }, [selection]);
  useEffect(() => {
    const read = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key === "Escape") return;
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
      const insideTutor = !!origin?.closest("[data-tutor-surface]");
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
        requestVersion.current++;
        setSelection(null);
        setTranslation("");
        setTranslating(false);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect) {
        const contextRange = document.createRange();
        if (origin)
          contextRange.selectNodeContents(
            origin.closest(".sentence, p, .interactive-text-container") ||
              origin,
          );
        const surrounding = origin
          ? getTranscriptSelectionText(contextRange)
          : text;
        setSelection({
          id: ++requestVersion.current,
          text,
          context: surrounding.length <= 30000 ? surrounding : text,
          range,
          insideTutor,
          host:
            origin?.closest<HTMLDialogElement>("dialog[open]") || document.body,
        });
        setTranslation("");
        setTranslating(false);
        setMore(false);
        setHelpAction(null);
        window.dispatchEvent(
          new CustomEvent("frenchprep:close-word-menus", {
            detail: "selection",
          }),
        );
      }
    };
    document.addEventListener("mouseup", read);
    document.addEventListener("keyup", read);
    return () => {
      document.removeEventListener("mouseup", read);
      document.removeEventListener("keyup", read);
    };
  }, []);
  const copy = () => {
    if (!selection) return;
    void navigator.clipboard.writeText(selection.text);
    dismiss();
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
    const version = requestVersion.current;
    try {
      const result = await withSessionAI<{ translation: string }>(
        sessionAIKey(
          "selection-translation",
          provider,
          selection.text.toLocaleLowerCase("fr"),
          selection.context,
        ),
        () =>
          post<{ translation: string }>("/api/vocabulary/translate", {
            text: selection.text,
            context: selection.context,
            provider,
          }),
      );
      if (requestVersion.current === version)
        setTranslation(result.translation);
    } catch {
      if (requestVersion.current === version)
        setTranslation("Traduction indisponible pour le moment.");
    } finally {
      if (requestVersion.current === version) setTranslating(false);
    }
  };
  if (!selection) return null;
  const focusStyle = readingStyle === "focus";
  return createPortal(
    <div
      key={selection.id}
      className={`selection-tutor-popover ${s.popover}`}
      data-style={readingStyle}
      popover="manual"
      ref={popoverRef}
      onMouseDown={(event) => {
        if (event.button === 0 && (event.target as Element).closest("button,a"))
          event.preventDefault();
      }}
      style={{ inset: "auto", margin: 0 }}
    >
      <div
        className={s.toolbar}
        role="toolbar"
        aria-label="Actions pour le texte sélectionné"
      >
        <button
          type="button"
          data-action="audio"
          aria-label="Écouter"
          onClick={() => {
            void playFrenchAudio(selection.text, { source: { title: "Votre sélection" } });
            dismiss();
          }}
        >
          <Volume2 size={14} />
          <span>Écouter</span>
        </button>
        <button
          type="button"
          data-action="explain"
          aria-label="Expliquer"
          onClick={() =>
            setHelpAction(/\s/u.test(selection.text) ? "simplify" : "explain")
          }
        >
          <BotMessageSquare size={14} />
          <span>Expliquer</span>
        </button>
        <button
          type="button"
          data-action="translate"
          aria-label={translating ? "Traduction en cours" : "Traduire"}
          onClick={() => void translate()}
          aria-expanded={!!translation}
          disabled={translating}
        >
          {translating ? (
            <Loader2 size={14} className="spin" />
          ) : (
            <Languages size={14} />
          )}
          <span>{translating ? "Traduction…" : "Traduire"}</span>
        </button>
        <button
          type="button"
          className={s.iconButton}
          aria-label="Plus d’options"
          aria-expanded={more}
          aria-controls={more ? extraId : undefined}
          onClick={() => setMore(!more)}
        >
          <MoreHorizontal size={17} />
        </button>
        <button
          type="button"
          className={`${s.iconButton} ${s.close}`}
          onClick={dismiss}
          aria-label="Fermer les actions de sélection"
        >
          <X size={15} />
        </button>
      </div>
      {more && (
        <div
          id={extraId}
          className={s.extra}
          role="group"
          aria-label="Autres actions de sélection"
        >
          <button
            type="button"
            data-action="grammar"
            onClick={() => setHelpAction("grammar")}
          >
            <ScanText size={15} />
            Grammaire
          </button>
          <button type="button" data-action="copy" onClick={copy}>
            <Copy size={14} />
            Copier
          </button>
          {!selection.insideTutor && (
            <SurfaceButton
              onClick={() => {
                openTutor({
                  context: {
                    kind: "selection",
                    title: contextTitle("Passage", selection.text),
                    text: selection.text,
                  },
                  draft: "Expliquez-moi ce passage.",
                });
                dismiss();
              }}
            >
              <AiIcon size={14} />
              Demander au tuteur
            </SurfaceButton>
          )}
        </div>
      )}
      {translation ? (
        <div
          className={`selection-quick-translation ${s.translation}`}
          role="status"
        >
          <span>Traduction rapide</span>
          <p>{translation}</p>
        </div>
      ) : (
        focusStyle &&
        translating && (
          <div className={`${s.translation} ${s.translationLoading}`}>
            <span>Traduction rapide</span>
            <i />
            <i />
          </div>
        )
      )}
      {helpAction && (
        <LearningHelpPanel
          key={`${selection.id}:${helpAction}`}
          request={{
            action: helpAction,
            text: selection.text,
            context: selection.context,
            provider,
          }}
          ready={ready}
          anchor={popoverRef.current}
          onClose={() => setHelpAction(null)}
        />
      )}
    </div>,
    selection.host,
  );
}
