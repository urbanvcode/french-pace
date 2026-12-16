// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  ArrowUp,
  BookOpen,
  CheckCheck,
} from "lucide-react";
import { CorrectIcon, LoadingIcon } from "@/components/ui/icons";
import WritingEvaluation from "@/components/writing/WritingEvaluation";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { z } from "zod";
import type { freeWritingSchema } from "@/lib/writing/free-writing";
import TextComposer from "./TextComposer";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import s from "./TextAnalysisWorkspace.module.css";
import w from "./FreeWriting.module.css";
import Surface from "@/components/ui/Surface";
import { AnalyseIcon, FinishIcon, MoveUpIcon, iconSize } from "@/components/ui/icons";

type Result = z.infer<typeof freeWritingSchema>;
type Entry = { id: string; text: string; result: Result };
export type FreeWritingHandle = {
  open: (id: string) => Promise<void>;
  reset: () => void;
  dismissResult: () => void;
  useText: (text: string) => void;
  hasDraft: () => boolean;
};
export default function FreeWriting({
  ref,
  active,
  transferDisabled,
  onSaved,
  onEntryChange,
  onBusyChange,
  onTransfer,
}: {
  ref: Ref<FreeWritingHandle>;
  active: boolean;
  transferDisabled: boolean;
  onSaved: () => Promise<void>;
  onEntryChange: (id: string | undefined) => void;
  onBusyChange: (busy: boolean) => void;
  onTransfer: (text: string) => void;
}) {
  const { provider, ready } = useAIProvider();
  const editor = useRef<HTMLDivElement>(null);
  const resultSection = useRef<HTMLElement>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const loadingVersion = useRef(0);
  const [text, setText] = useState(""),
    [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false),
    [opening, setOpening] = useState(false),
    [error, setError] = useState("");
  const [prompt, setPrompt] = useState(""),
    [response, setResponse] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [entry, setEntry] = useState<Entry | null>(null);
  useEffect(() => {
    try {
      setText(localStorage.getItem("frenchprep:free-writing") || "");
    } catch {
      /* storage unavailable */
    }
    setLoaded(true);
    const id = new URLSearchParams(window.location.search).get("submission");
    if (id) void open(id);
    return () => {
      loadingVersion.current++;
    };
  }, []);
  useEffect(() => {
    onBusyChange(busy || opening);
  }, [busy, opening, onBusyChange]);
  useEffect(() => {
    if (loaded) {
      try {
        localStorage.setItem("frenchprep:free-writing", text);
      } catch {
        /* storage unavailable */
      }
    }
  }, [text, loaded]);
  useEffect(() => {
    onEntryChange(entry?.id);
  }, [entry?.id, onEntryChange]);
  useImperativeHandle(ref, () => ({
    open,
    reset() {
      replaceDraft("");
    },
    dismissResult() {
      setEntry(null);
      if (activeRef.current)
        window.history.replaceState(null, "", "/text-analysis?mode=writing");
    },
    useText: replaceDraft,
    hasDraft() {
      return !!text.trim();
    },
  }));
  function replaceDraft(value: string) {
    loadingVersion.current++;
    setOpening(false);
    setText(value);
    setEntry(null);
    setPrompt("");
    setResponse("");
    setError("");
    requestAnimationFrame(() =>
      editor.current?.querySelector("textarea")?.focus(),
    );
  }
  async function open(id: string) {
    const version = ++loadingVersion.current;
    setOpening(true);
    setError("");
    try {
      const response = await fetch(
        `/api/writing/free/${encodeURIComponent(id)}`,
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Impossible de charger cet écrit.");
      if (version !== loadingVersion.current) return;
      setEntry(data);
      setPrompt("");
      if (activeRef.current)
        window.history.replaceState(
          null,
          "",
          `/text-analysis?mode=writing&submission=${encodeURIComponent(id)}`,
        );
      requestAnimationFrame(() =>
        resultSection.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        }),
      );
    } catch (issue) {
      if (version === loadingVersion.current)
        setError(
          issue instanceof Error ? issue.message : "Écrit indisponible.",
        );
    } finally {
      if (version === loadingVersion.current) setOpening(false);
    }
  }
  async function evaluate(manual = false) {
    const source = manual ? submitted : text;
    setBusy(true);
    setError("");
    try {
      const data = await post<{
        id?: string;
        prompt?: string;
        result?: Result;
      }>("/api/writing/free", {
        userText: source,
        provider,
        ...(manual ? { response } : {}),
      });
      if (data.prompt) {
        setPrompt(data.prompt);
        setSubmitted(source);
        setResponse("");
      }
      if (data.result && data.id) {
        setEntry({ id: data.id, text: source, result: data.result });
        setPrompt("");
        setResponse("");
        if (activeRef.current)
          window.history.replaceState(
            null,
            "",
            `/text-analysis?mode=writing&submission=${encodeURIComponent(data.id)}`,
          );
        await onSaved();
        if (activeRef.current)
          requestAnimationFrame(() =>
            resultSection.current?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            }),
          );
      }
    } catch (issue) {
      setError(
        issue instanceof Error ? issue.message : "Évaluation impossible.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.freeWriting}>
      <div ref={editor}>
        <TextComposer
          mode="writing"
          initializing={!loaded}
          text={text}
          onChange={(value) => {
            setText(value);
            setPrompt("");
          }}
          onSubmit={() => void evaluate()}
          onTransfer={() => onTransfer(text)}
          transferDisabled={transferDisabled}
          busy={busy || opening}
          disabled={!loaded || !ready || text.trim().length < 3}
        >
          {prompt && (
            <div className={s.manualComposer}>
              <ManualExchange
                prompt={prompt}
                response={response}
                setResponse={setResponse}
              />
              <ControlButton
                variant="primary"

                disabled={busy || !response.trim()}
                onClick={() => void evaluate(true)}
              >
                <CorrectIcon size={15} />
                Valider le bilan
              </ControlButton>
            </div>
          )}
        </TextComposer>
      </div>
      <ErrorMessage message={error} report="Writing: free writing" />
      {opening && (
        <p className={s.loadingNote} role="status">
          <LoadingIcon size={16} className="spin" /> Ouverture du bilan…
        </p>
      )}
      {entry && (
        <Surface
          as="section"
          material="panel"
          padding="none"
          ref={resultSection}
          className={`${s.freeResult} ${w.result} motion-enter`}
          aria-label="Bilan de votre écrit"
        >
          <header className={w.resultHead}>
            <h2>
              <FinishIcon size={iconSize.md} aria-hidden="true" /> Bilan de votre écrit
            </h2>
            <ControlGroup aria-label="Actions du bilan">
              <ControlButton
                variant="icon"
                tooltip="Explorer cette version"
                disabled={busy || transferDisabled}
                onClick={() => onTransfer(entry.text)}
              >
                <AnalyseIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Revenir au brouillon"
                onClick={() =>
                  editor.current?.scrollIntoView({ behavior: "smooth" })
                }
              >
                <MoveUpIcon size={iconSize.md} />
              </ControlButton>
            </ControlGroup>
          </header>
          {text !== entry.text && (
            <p className={w.note}>
              Ce bilan porte sur la version enregistrée. Votre brouillon reste
              disponible au-dessus.
            </p>
          )}
          <WritingEvaluation
            key={entry.id}
            freeWriting
            result={entry.result}
            sourceText={entry.text}
            busy={busy}
            onUse={(value) => {
              setText(value);
              setPrompt("");
              editor.current?.scrollIntoView({ behavior: "smooth" });
            }}
          />
          <details className={w.level}>
            <summary>À propos du niveau estimé</summary>
            <p>{entry.result.levelEvidence}</p>
          </details>
        </Surface>
      )}
    </div>
  );
}
