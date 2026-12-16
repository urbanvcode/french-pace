// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useLayoutEffect, useRef, useState, useId } from "react";
import { createPortal } from "react-dom";
import {
  AiIcon,
  AnalyseIcon,
  CloseIcon,
  ConversationIcon,
  CopyIcon,
  ListenIcon,
  LoadingIcon,
  MoreActionsIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import IconMark from "@/components/ui/IconMark";
import { wordActionTone } from "@/lib/word-action-tones";
import t from "@/components/ui/Type.module.css";
import { contextTitle, openTutor } from "@/lib/tutor/open";
import { playFrenchAudio } from "@/lib/audioSettings";
import { readyAIProvider, useAIProvider } from "@/lib/use-ai-provider";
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
      // Below when it fits, else above when that fits, else the side with more room. The bar is
      // never clamped back across the selection, so it can't cover the selected row.
      const roomBelow = bottom - below;
      const roomAbove = first.top - 10 - top;
      const placement =
        element.offsetHeight <= roomBelow
          ? "below"
          : element.offsetHeight <= roomAbove || roomAbove > roomBelow
            ? "above"
            : "below";
      const anchor = placement === "below" ? last : first;
      const anchorX = anchor.left + anchor.width / 2;
      const x = Math.max(
        left,
        Math.min(
          anchorX - element.offsetWidth / 2,
          right - element.offsetWidth,
        ),
      );
      // Always inside the visible screen: a side that fits is already inside, and a selection taller
      // than the screen, or one that starts below it, leaves the bar over the selection, the only
      // place left, instead of off screen.
      const wanted = placement === "below" ? below : above;
      const y = Math.max(top, Math.min(wanted, bottom - element.offsetHeight));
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
    setTranslating(true);
    const version = requestVersion.current;
    // A click right after the page opens can land before the saved connection is read:
    // wait for it instead of saying none is set.
    const active = ready ? { provider, ready } : await readyAIProvider();
    if (requestVersion.current !== version) return;
    if (!active.ready || active.provider === "manual") {
      setTranslating(false);
      setTranslation(
        "Activez un fournisseur IA dans les réglages pour obtenir la traduction.",
      );
      return;
    }
    const chosen = active.provider;
    try {
      const result = await withSessionAI<{ translation: string }>(
        sessionAIKey(
          "selection-translation",
          chosen,
          selection.text.toLocaleLowerCase("fr"),
          selection.context,
        ),
        () =>
          post<{ translation: string }>("/api/vocabulary/translate", {
            text: selection.text,
            context: selection.context,
            provider: chosen,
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
  return createPortal(
    <div
      key={selection.id}
      className={`selection-tutor-popover ${s.popover}`}
      popover="manual"
      ref={popoverRef}
      onMouseDown={(event) => {
        if (event.button === 0 && (event.target as Element).closest("button,a"))
          event.preventDefault();
      }}
      style={{ inset: "auto", margin: 0 }}
    >
      <ControlGroup
        className={`${s.capsule} material-popover`}
        role="toolbar"
        aria-label="Actions pour le texte sélectionné"
      >
        <ControlButton
          variant="quiet"
          size="row"
          data-action="audio"
          style={{ "--action-tint": wordActionTone.audio } as React.CSSProperties}
          aria-label="Écouter"
          icon={
            <IconMark tint={wordActionTone.audio} size="bare">
              <ListenIcon size={iconSize.md} />
            </IconMark>
          }
          onClick={() => {
            void playFrenchAudio(selection.text, { source: { title: "Votre sélection" } });
            dismiss();
          }}
        >
          <span className={s.word}>Écouter</span>
        </ControlButton>
        <ControlButton
          variant="quiet"
          size="row"
          data-action="explain"
          style={{ "--action-tint": wordActionTone.explain } as React.CSSProperties}
          aria-label="Expliquer"
          icon={
            <IconMark tint={wordActionTone.explain} size="bare">
              <AiIcon size={iconSize.md} />
            </IconMark>
          }
          onClick={() =>
            setHelpAction(/\s/u.test(selection.text) ? "simplify" : "explain")
          }
        >
          <span className={s.word}>Expliquer</span>
        </ControlButton>
        <ControlButton
          variant="quiet"
          size="row"
          data-action="translate"
          style={{ "--action-tint": wordActionTone.translate } as React.CSSProperties}
          aria-label={translating ? "Traduction en cours" : "Traduire"}
          aria-expanded={!!translation}
          disabled={translating}
          icon={
            <IconMark tint={wordActionTone.translate} size="bare">
              {translating ? (
                <LoadingIcon size={iconSize.md} className="spin" />
              ) : (
                <TranslateIcon size={iconSize.md} />
              )}
            </IconMark>
          }
          onClick={() => void translate()}
        >
          <span className={s.word}>{translating ? "Traduction…" : "Traduire"}</span>
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip="Plus d’options"
          aria-label="Plus d’options"
          aria-expanded={more}
          aria-controls={more ? extraId : undefined}
          onClick={() => setMore(!more)}
        >
          <MoreActionsIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip="Fermer"
          aria-label="Fermer les actions de sélection"
          onClick={dismiss}
        >
          <CloseIcon size={iconSize.md} />
        </ControlButton>
      </ControlGroup>
      {more && (
        <ControlGroup
          id={extraId}
          className={`${s.capsule} material-popover`}
          aria-label="Autres actions de sélection"
        >
          <ControlButton
            variant="quiet"
            size="row"
            data-action="grammar"
          style={{ "--action-tint": wordActionTone.grammar } as React.CSSProperties}
            icon={
              <IconMark tint={wordActionTone.grammar} size="bare">
                <AnalyseIcon size={iconSize.md} />
              </IconMark>
            }
            onClick={() => setHelpAction("grammar")}
          >
            Grammaire
          </ControlButton>
          <ControlButton
            variant="quiet"
            size="row"
            data-action="copy"
            icon={
              <IconMark size="bare">
                <CopyIcon size={iconSize.md} />
              </IconMark>
            }
            onClick={copy}
          >
            Copier
          </ControlButton>
          {!selection.insideTutor && (
            <ControlButton
              variant="quiet"
              size="row"
              data-action="tutor"
          style={{ "--action-tint": wordActionTone.tutor } as React.CSSProperties}
              icon={
                <IconMark tint={wordActionTone.tutor} size="bare">
                  <ConversationIcon size={iconSize.md} />
                </IconMark>
              }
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
              Demander au tuteur
            </ControlButton>
          )}
        </ControlGroup>
      )}
      {(translation || translating) && (
        <div
          className={`selection-quick-translation ${s.translation} material-popover`}
          role="status"
          aria-busy={translating}
        >
          <span className={s.translationLabel}>
            <IconMark tint={wordActionTone.translate} size="bare">
              <TranslateIcon size={iconSize.sm} />
            </IconMark>
            Traduction rapide
          </span>
          {translation ? (
            <span className={t.body}>{translation}</span>
          ) : (
            <span className={t.meta}>Traduction en cours…</span>
          )}
        </div>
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
