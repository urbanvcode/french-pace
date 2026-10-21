"use client";
import { useState, useRef, useLayoutEffect, useId } from "react";
import { MessageSquareText, Loader2, Copy, ChevronRight, X } from "lucide-react";
import { quizQuestionParts } from "@/lib/quiz-question-text";
import { post } from "@/components/ui";
import s from "./WordContextHelp.module.css";

type Help = {
  construction: string;
  role: string;
  meaning: string;
  explanation: string;
};
function CleanText({ text }: { text: string }) {
  return quizQuestionParts(text).map((part, index) => part.emphasis ? <strong key={index}>{part.text}</strong> : part.text);
}
export default function WordContextHelp({
  word,
  sentence,
  provider,
}: {
  word: string;
  sentence: string;
  provider: string;
}) {
  const [help, setHelp] = useState<Help | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const panelId = useId();
  const [position, setPosition] = useState({ left: 12, top: 12, width: 320, side: "right" });
  useLayoutEffect(() => {
    if (!open || !panel.current || !trigger.current) return;
    const element = panel.current;
    element.showPopover();
    const place = () => {
      const anchor = trigger.current?.closest(".tutor-word-menu")?.getBoundingClientRect();
      if (!anchor) return;
      const width = Math.min(320, window.innerWidth - 24);
      const right = window.innerWidth - anchor.right - 12;
      const left = anchor.left - 12;
      const side = right >= width + 10 ? "right" : left >= width + 10 ? "left" : "overlay";
      const x = side === "right" ? anchor.right + 10 : side === "left" ? anchor.left - width - 10 : Math.max(12, Math.min(anchor.left, window.innerWidth - width - 12));
      const top = Math.max(12, Math.min(anchor.top, window.innerHeight - element.getBoundingClientRect().height - 12));
      setPosition({ left: x, top, width, side });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    const menu = trigger.current.closest(".tutor-word-menu");
    if (menu) observer.observe(menu);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("keydown", escape, true);
    return () => { observer.disconnect(); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); document.removeEventListener("keydown", escape, true); };
  }, [open]);
  async function explain() {
    if (help) {
      setOpen(!open);
      return;
    }
    setOpen(true);
    setBusy(true);
    setError("");
    try {
      const result = await post<{ help?: Help; prompt?: string }>(
        "/api/vocabulary/context",
        { word, sentence, provider, response: response || undefined },
      );
      if (result.help) {
        setHelp(result.help);
        setPrompt("");
        setResponse("");
      } else setPrompt(result.prompt || "");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        ref={trigger}
        className={s.contextAction}
        type="button"
        disabled={busy}
        onClick={() => open ? setOpen(false) : void explain()}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        {busy ? (
          <Loader2 size={14} className="spin" />
        ) : (
          <MessageSquareText size={14} />
        )}{" "}
        <span>Dans cette phrase</span>
        <ChevronRight size={14} className={s.chevron} aria-hidden="true" />
      </button>
      {open && (
        <section ref={panel} id={panelId} popover="manual" data-side={position.side} style={{ left: position.left, top: position.top, width: position.width }} className={s.panel} aria-label="Dans cette phrase">
          <header className={s.header}><span><MessageSquareText size={15} /> Dans cette phrase</span><button type="button" aria-label="Fermer l’explication" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={16} /></button></header>
          {busy && (
            <p role="status">
              Recherche de l’explication enregistrée ou préparation…
            </p>
          )}
          {help && (
            <>
              <strong><CleanText text={help.construction} /></strong>
              <span><CleanText text={help.role} /></span>
              <p lang="en"><CleanText text={help.meaning} /></p>
              <p><CleanText text={help.explanation} /></p>
              <small>
                Enregistré · réutilisable sans nouvelle génération pour cette
                phrase.
              </small>
            </>
          )}
          {prompt && (
            <>
              <p>
                Copiez la demande dans votre assistant, puis collez sa réponse
                ici.
              </p>
              <button
                type="button"
                onClick={() => void navigator.clipboard.writeText(prompt)}
              >
                <Copy size={13} /> Copier la demande
              </button>
              <label>
                Réponse de l’IA pour cette phrase
                <textarea
                  value={response}
                  onChange={(event) => setResponse(event.target.value)}
                  rows={4}
                />
              </label>
              <button
                type="button"
                disabled={busy || !response.trim()}
                onClick={() => void explain()}
              >
                Enregistrer l’explication
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
      )}
    </>
  );
}
