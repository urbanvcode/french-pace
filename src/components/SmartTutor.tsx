"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  ChevronDown,
  Maximize2,
  RotateCw,
  Send,
  Sparkles,
  X,
  ArrowRight,
} from "lucide-react";
import { skills } from "@/lib/skill-appearance";
import { skillIcons } from "@/components/ui/skill-icons";
import { post } from "./ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { legacyPrompt, OPEN_TUTOR_EVENT, type OpenTutorRequest } from "@/lib/tutor/open";
import FormattedText from "./tutor/FormattedText";
import { getCompactBatch, type TutorSuggestion } from "@/lib/tutorSuggestions";
import { parseTutorMessage } from "@/lib/tutorMessageParser";
import type { TutorTask } from "@/lib/ai/generation-policy";

type Message = { role: "user" | "assistant"; text: string };

export default function SmartTutor() {
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [task, setTask] = useState<TutorTask>("tutor");
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState("B1");
  const [suggOffset, setSuggOffset] = useState(0);
  const [showIdeas, setShowIdeas] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      text: "Bonjour ! Je peux vous aider rapidement sur un point de grammaire, enrichir un écrit, ou expliquer un mot.",
    },
  ]);
  const flowRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem("frenchprep:tutor-level");
    } catch {
      // Storage can be blocked; the default level stays.
    }
    if (stored && ["A1", "A2", "B1", "B2", "C1", "C2"].includes(stored)) {
      setLevel(stored);
    }
    const receive = (event: Event) => {
      const detail = (event as CustomEvent<OpenTutorRequest>).detail;
      const prompt = legacyPrompt(detail ?? {});
      if (prompt) {
        setOpen(true);
        setText(prompt);
        setTask("tutor");
      }
    };
    window.addEventListener(OPEN_TUTOR_EVENT, receive);
    return () => window.removeEventListener(OPEN_TUTOR_EVENT, receive);
  }, []);

  useEffect(() => {
    if (flowRef.current) flowRef.current.scrollTop = flowRef.current.scrollHeight;
  }, [messages, busy]);

  const currentSuggestions: TutorSuggestion[] = useMemo(
    () => getCompactBatch(suggOffset, 3),
    [suggOffset]
  );
  const [aiSuggestions, setAiSuggestions] = useState<TutorSuggestion[] | null>(null);
  const [generatingSugg, setGeneratingSugg] = useState(false);

  const fetchExpressAiSuggestions = async () => {
    if (provider === "manual") {
      setSuggOffset((v) => v + 1);
      setAiSuggestions(null);
      return;
    }

    setGeneratingSugg(true);
    try {
      const res = await post<{ suggestions: TutorSuggestion[]; source: string }>(
        "/api/tutor/suggestions",
        {
          provider,
          level,
          category: "all",
          count: 3,
          recentMessages: messages.slice(-3),
        }
      );
      if (res?.suggestions?.length) {
        setAiSuggestions(res.suggestions);
      } else {
        setSuggOffset((v) => v + 1);
        setAiSuggestions(null);
      }
    } catch {
      setSuggOffset((v) => v + 1);
      setAiSuggestions(null);
    } finally {
      setGeneratingSugg(false);
    }
  };

  const activeDisplaySuggestions = aiSuggestions || currentSuggestions;

  async function send(suggestionPrompt?: string) {
    const question = (suggestionPrompt || text).trim();
    if (!question || busy) return;

    const next = [...messages, { role: "user" as const, text: question }];
    setMessages(next);
    setText("");
    setBusy(true);

    try {
      const result = await post("/api/tutor", {
        provider,
        compact: true,
        task,
        immersion: true,
        level,
        messages: next.slice(-6),
      });
      setMessages([
        ...next,
        {
          role: "assistant",
          text: result.answer || "Je n’ai pas pu formuler de réponse.",
        },
      ]);
    } catch (e) {
      setMessages([
        ...next,
        {
          role: "assistant",
          text:
            e instanceof Error
              ? e.message
              : "Erreur de communication avec le tuteur.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const handlePickSuggestion = (s: TutorSuggestion) => {
    setTask("tutor");
    setText(s.prompt);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  return (
    <div className={`smart-tutor ${open ? "open" : ""}`}>
      {open ? (
        <section className="tutor-window compact-tutor">
          <header>
            <span>
              <Bot size={18} />
              <span>
                <b>Tuteur express</b>
                <small>Réponse concise · français</small>
              </span>
            </span>
            <div className="row gap-xs">
              <Link
                href="/tutor"
                title="Basculer vers le tuteur complet"
                onClick={() => localStorage.setItem("frenchprep:tutor-draft", text)}
              >
                <Maximize2 size={16} />
              </Link>
              <button onClick={() => setOpen(false)} aria-label="Fermer">
                <X size={17} />
              </button>
            </div>
          </header>

          {/* Level Selector & Activity Shortcuts in a single slim bar */}
          <div className="compact-subbar">
            <div className="compact-levels" aria-label="Niveau CECRL">
              {["A1", "A2", "B1", "B2", "C1", "C2"].map((item) => (
                <button
                  key={item}
                  type="button"
                  className={level === item ? "active" : ""}
                  onClick={() => {
                    setLevel(item);
                    localStorage.setItem("frenchprep:tutor-level", item);
                  }}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="compact-create-actions" aria-label="Créer une activité">
              <button
                type="button"
                title="Créer une compréhension orale"
                onClick={() => {
                  setOpen(false);
                  window.dispatchEvent(
                    new CustomEvent("frenchprep:create-lesson", {
                      detail: { skill: "listening" },
                    })
                  );
                }}
              >
                <skillIcons.listening size={11} /> {skills.listening.shortLabel}
              </button>
              <button
                type="button"
                title="Créer une compréhension écrite"
                onClick={() => {
                  setOpen(false);
                  window.dispatchEvent(
                    new CustomEvent("frenchprep:create-lesson", {
                      detail: { skill: "reading" },
                    })
                  );
                }}
              >
                <skillIcons.reading size={11} /> {skills.reading.shortLabel}
              </button>
              <button
                type="button"
                title="Créer un exercice d’écriture"
                onClick={() => {
                  setOpen(false);
                  window.dispatchEvent(
                    new CustomEvent("frenchprep:create-lesson", {
                      detail: { skill: "writing" },
                    })
                  );
                }}
              >
                <skillIcons.writing size={11} /> {skills.writing.shortLabel}
              </button>
            </div>
          </div>

          {/* Chat Messages */}
          <div className="tutor-messages" ref={flowRef}>
            {messages.map((message, index) => {
              const isAssistant = message.role === "assistant";
              const parsed = isAssistant ? parseTutorMessage(message.text) : null;
              const isLatestAssistant =
                isAssistant &&
                (index === messages.length - 1 ||
                  (index === messages.length - 2 && messages[messages.length - 1].role === "user"));

              return (
                <div key={index} className={`tutor-message ${message.role}`}>
                  {isAssistant && parsed ? (
                    <div>
                      <FormattedText
                        content={parsed.body || message.text}
                        onSelectQuizOption={(optionText) => void send(optionText)}
                      />
                      {parsed.finalQuestion && (
                        <div style={{ marginTop: 6, fontWeight: 600, color: "var(--green)", fontSize: 12 }}>
                          {parsed.finalQuestion}
                        </div>
                      )}
                      {isLatestAssistant && parsed.suggestedReplies && parsed.suggestedReplies.length > 0 && (
                        <div className="compact-followup-container">
                          <small style={{ fontSize: 9.5, fontWeight: 750, color: "var(--green)", textTransform: "uppercase", letterSpacing: 0.3 }}>
                            Poursuivre l&apos;échange :
                          </small>
                          <div className="compact-followup-pills">
                            {parsed.suggestedReplies.slice(0, 3).map((reply, rIdx) => (
                              <button
                                key={rIdx}
                                type="button"
                                className="compact-followup-btn"
                                disabled={busy}
                                onClick={() => void send(reply)}
                                title={`Envoyer : "${reply}"`}
                              >
                                <ArrowRight size={10} color="var(--green)" style={{ flexShrink: 0 }} />
                                <span>{reply}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    message.text
                  )}
                </div>
              );
            })}
            {busy && (
              <div className="tutor-message assistant compact-thinking">
                <Sparkles size={14} />
                <span>Réponse en préparation…</span>
              </div>
            )}
          </div>

          {/* Suggestions Drawer: Shown when user clicks "Idées IA" */}
          {showIdeas && (
            <div className="compact-suggestions-panel">
              <div className="compact-suggestions-header">
                <span className="compact-suggestions-title">
                  <span className="tutor-chip-ai-tag">
                    <Sparkles size={10} /> IA
                  </span>
                  <strong>Idées de questions</strong>
                </span>
                <div className="row" style={{ gap: 6, alignItems: "center" }}>
                  <button
                    type="button"
                    className="compact-suggestions-refresh-btn"
                    disabled={generatingSugg}
                    onClick={() => void fetchExpressAiSuggestions()}
                    title="Générer automatiquement de nouvelles suggestions avec l'IA"
                  >
                    <RotateCw size={11} className={generatingSugg ? "spin" : ""} />
                    <span>{generatingSugg ? "Génération…" : "Autre idée"}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setShowIdeas(false)}
                    title="Fermer les idées"
                    style={{ padding: 2 }}
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
              <div className="compact-suggestions-chips">
                {activeDisplaySuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="compact-sugg-chip"
                    onClick={() => {
                      handlePickSuggestion(item);
                      setShowIdeas(false);
                    }}
                    title={item.prompt}
                  >
                    <small>{item.badge}</small>
                    <span>{item.compactLabel}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Modernized Input Card */}
          <form
            className="compact-input-container"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder="Posez une question au tuteur (grammaire, mot, phrase)…"
              rows={2}
            />
            <div className="compact-input-footer">
              <button
                type="button"
                className={`compact-ai-ideas-btn ${showIdeas ? "active" : ""}`}
                onClick={() => setShowIdeas((v) => !v)}
                title={showIdeas ? "Masquer les suggestions" : "Afficher des suggestions de questions"}
              >
                <Sparkles size={12} />
                <span>Idées IA</span>
              </button>
              <div className="compact-input-right">
                <span className="compact-kbd-hint">Entrée ↵</span>
                <button
                  type="submit"
                  className={`compact-send-btn ${text.trim() ? "ready" : ""}`}
                  disabled={!ready || busy || !text.trim()}
                  aria-label="Envoyer"
                  title="Envoyer la question"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          </form>
        </section>
      ) : (
        <button className="tutor-launch" onClick={() => setOpen(true)}>
          <Sparkles size={18} />
          <span>Demander au tuteur</span>
          <ChevronDown size={14} />
        </button>
      )}
    </div>
  );
}
