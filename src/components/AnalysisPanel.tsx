"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post, ManualExchange, ErrorMessage } from "./ui";
import ControlButton from "@/components/ui/ControlButton";
import {
  AnalyseIcon,
  SaveIcon,
  TimingIcon,
  TranscriptIcon,
  iconSize,
} from "@/components/ui/icons";
import { useAIProvider } from "@/lib/use-ai-provider";
export default function AnalysisPanel({
  id,
  hasText,
  audio,
}: {
  id: string;
  hasText: boolean;
  audio: boolean;
}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [prompt, setPrompt] = useState(""),
    [response, setResponse] = useState(""),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(action: "analyze" | "paste" | "transcribe") {
    setBusy(true);
    setError("");
    try {
      if (action !== "analyze") {
        const saved = await post("/api/transcript", {
          lessonId: id,
          text: action === "paste" ? text : undefined,
          transcribe: action === "transcribe",
        });
        router.refresh();
        // Optional timing that couldn't be added leaves the lesson as it was, with a note.
        if (saved.note) setError(saved.note);
      } else {
        const result = await post("/api/analyze", {
          lessonId: id,
          provider,
          response: response || undefined,
        });
        if (result.prompt) setPrompt(result.prompt);
        else router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel stack">
      <div>
        <span className="eyebrow">MAKE THIS LESSON YOURS</span>
        <h2>
          {hasText
            ? "Add translations, vocabulary & a challenge"
            : "First, add the words"}
        </h2>
        <p className="muted small">
          {hasText
            ? "Analyse the lesson using your selected AI connection."
            : "Paste a transcript, or ask Gemini to transcribe your uploaded audio."}
        </p>
      </div>
      {hasText ? (
        <>
          {audio && (
            <ControlButton
              icon={<TimingIcon size={iconSize.md} aria-hidden />}
              disabled={busy}
              onClick={() => run("transcribe")}
            >
              Add audio timing with Gemini API (optional)
            </ControlButton>
          )}
          {prompt && (
            <ManualExchange
              prompt={prompt}
              response={response}
              setResponse={setResponse}
            />
          )}
          <ControlButton
            variant="primary"
            icon={<AnalyseIcon size={iconSize.md} aria-hidden />}
            disabled={busy || !ready}
            onClick={() => run("analyze")}
          >
            {busy
              ? "Working…"
              : response
                ? "Validate & save lesson"
                : provider === "manual"
                  ? "Prepare prompt"
                  : "Analyze lesson"}
          </ControlButton>
        </>
      ) : (
        <>
          <label className="field">
            French transcript
            <textarea
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="row">
            <ControlButton
              variant="primary"
              icon={<SaveIcon size={iconSize.md} aria-hidden />}
              disabled={busy || !text.trim()}
              onClick={() => run("paste")}
            >
              Save transcript
            </ControlButton>
            {audio && (
              <ControlButton
                icon={<TranscriptIcon size={iconSize.md} aria-hidden />}
                disabled={busy}
                onClick={() => run("transcribe")}
              >
                {busy ? "Working…" : "Transcribe with Gemini API"}
              </ControlButton>
            )}
          </div>
        </>
      )}
      <ErrorMessage message={error} />
    </div>
  );
}
