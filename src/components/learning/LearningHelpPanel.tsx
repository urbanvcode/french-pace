// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useLayoutEffect, useRef, useState, useId } from "react";
import {
  AiIcon,
  AnalyseIcon,
  CloseIcon,
  InSentenceIcon,
  LoadingIcon,
  PhrasesIcon,
  RestartIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import IconMark from "@/components/ui/IconMark";
import { wordActionTone } from "@/lib/word-action-tones";
import { loadLearningHelp, type HelpRequest } from "@/lib/learning-help-client";
import { learningHelpTitles, type LearningHelp } from "@/lib/learning-help";
import LearningHelpContent from "./LearningHelpContent";
import { useWordHoverStyle } from "@/lib/word-hover-style";
import s from "./LearningHelp.module.css";

export default function LearningHelpPanel({
  request,
  anchor,
  ready = true,
  onClose,
}: {
  request: HelpRequest;
  anchor: HTMLElement | null;
  ready?: boolean;
  onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const id = useId();
  const [help, setHelp] = useState<LearningHelp | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const readingStyle = useWordHoverStyle();
  const { action, text, context, provider } = request;
  useEffect(() => {
    let active = true;
    setHelp(null);
    setError("");
    if (ready)
      void loadLearningHelp({ action, text, context, provider })
        .then((result) => {
          if (active) setHelp(result);
        })
        .catch((reason) => {
          if (active)
            setError(
              reason instanceof Error
                ? reason.message
                : "Cette aide est indisponible.",
            );
        });
    return () => {
      active = false;
    };
  }, [action, text, context, provider, ready, attempt]);
  useEffect(() => {
    const other = (event: Event) => {
      if ((event as CustomEvent).detail !== id) close.current();
    };
    document.addEventListener("frenchprep:help-open", other);
    document.dispatchEvent(
      new CustomEvent("frenchprep:help-open", { detail: id }),
    );
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close.current();
      }
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("frenchprep:help-open", other);
      document.removeEventListener("keydown", escape, true);
    };
  }, [id]);
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    if (!element.matches(":popover-open")) element.showPopover();
    const fit = () => {
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft || 0) + 12;
      const top = (viewport?.offsetTop || 0) + 12;
      const right = left + (viewport?.width || innerWidth) - 24;
      const bottom = top + (viewport?.height || innerHeight) - 24;
      const rect = anchor?.getBoundingClientRect();
      const width = Math.min(390, right - left);
      element.style.width = `${width}px`;
      element.style.maxHeight = `${bottom - top}px`;
      const side =
        rect && rect.right + width + 10 <= right
          ? "right"
          : rect && rect.left - width - 10 >= left
            ? "left"
            : "overlay";
      const x =
        side === "right"
          ? rect!.right + 10
          : side === "left"
            ? rect!.left - width - 10
            : Math.max(left, Math.min(rect?.left || left, right - width));
      const idealY =
        side !== "overlay"
          ? rect?.top || top
          : rect && rect.bottom + element.offsetHeight + 10 <= bottom
            ? rect.bottom + 10
            : (rect?.top || top) - element.offsetHeight - 10;
      element.style.left = `${x}px`;
      element.style.top = `${Math.max(top, Math.min(idealY, bottom - element.offsetHeight))}px`;
      element.dataset.side = side;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    if (anchor) observer.observe(anchor);
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", fit, true);
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", fit, true);
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
    };
  }, [anchor]);
  const Icon =
    action === "translate"
      ? TranslateIcon
      : action === "context"
        ? InSentenceIcon
        : action === "grammar"
          ? AnalyseIcon
          : action === "examples"
            ? PhrasesIcon
            : AiIcon;
  return (
    <section
      ref={panel}
      popover="manual"
      data-learning-help-panel
      data-action={action}
      data-style={readingStyle}
      className={`${s.panel} material-popover`}
      aria-label={learningHelpTitles[action]}
      aria-busy={!help && !error}
    >
      <header className={s.header}>
        <h2>
          <IconMark tint={wordActionTone[action]}>
            <Icon size={iconSize.md} />
          </IconMark>
          {learningHelpTitles[action]}
        </h2>
        <ControlButton
          variant="icon"
          tooltip="Fermer"
          aria-label="Fermer l’explication"
          onClick={onClose}
        >
          <CloseIcon size={iconSize.md} />
        </ControlButton>
      </header>
      {!help && !error && (
        <div className={s.skeleton} role="status">
          <span className={s.loadingLine}>
            <LoadingIcon size={iconSize.sm} className="spin" />
            Préparation de l’aide…
          </span>
          <i />
          <i />
          <i />
        </div>
      )}
      {help && (
        <LearningHelpContent
          help={help}
          source={action === "context" ? context || text : text}
          targetWord={text}
        />
      )}
      {error && (
        <div className={s.error} role="alert">
          <p>{error}</p>
          <ControlButton
            size="comfortable"
            variant="secondary"
            icon={<RestartIcon size={iconSize.md} />}
            onClick={() => setAttempt(attempt + 1)}
          >
            Réessayer
          </ControlButton>
        </div>
      )}
    </section>
  );
}
