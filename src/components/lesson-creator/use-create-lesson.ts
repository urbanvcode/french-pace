// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

/*
 * Creating the session (12.1): every path the creator had, moved out of the component unchanged.
 * A one-field lesson opens at once; an RFI extract, a competency exam or a reading series goes
 * through its own generation; reading, writing and speaking texts have their routes; older imports
 * go through /api/ingest. A route that answers with a prompt to copy (an old manual exchange)
 * shows the compatibility notice instead.
 */
import { useState } from "react";
import { post } from "@/components/ui";
import { useReadingExamGeneration } from "@/components/reading/use-reading-exam-generation";
import { useExamGeneration } from "@/components/exams/use-exam-generation";
import { examConfigSchema } from "@/lib/reading-exam";
import { lessonDepthKey } from "@/lib/lesson-build-view";
import { facts, type Draft } from "./draft";

export function useCreateLesson({
  draft: d,
  file,
  provider,
  oneField,
  onCreated,
  onSavedLesson,
  rememberTheme,
}: {
  draft: Draft;
  file: File | null;
  provider: string;
  oneField: boolean;
  /** Close the creator and open what was made. */
  onCreated: (href: string) => void;
  onSavedLesson: (id: string) => void;
  rememberTheme: () => void;
}) {
  const readingExam = useReadingExamGeneration();
  const competency = useExamGeneration();
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [manualPrompt, setManualPrompt] = useState("");
  const f = facts(d);
  const themed = d.theme.trim().length > 0;
  const depthCount = d.quizDepth === "compact" ? 5 : d.quizDepth === "full" ? 15 : undefined;

  async function ingest() {
    setStage("Importation et structuration de la source…");
    let result: { id: string; warning?: string };
    if (d.source === "upload") {
      if (!file) throw new Error("Choisissez un fichier audio.");
      const form = new FormData();
      form.set("audio", file);
      form.set("title", d.title || file.name);
      form.set("rawText", d.text);
      form.set("level", d.level);
      form.set("skill", d.skill);
      form.set("exam", d.exam);
      const response = await fetch("/api/ingest", { method: "POST", body: form });
      result = await response.json();
      if (!response.ok) throw new Error((result as { error?: string }).error || "Import impossible.");
    } else {
      result = await post("/api/ingest", { type: d.source, title: d.title, rawText: d.text, url: d.url, level: d.level, skill: d.skill, exam: d.exam });
    }
    onSavedLesson(result.id);
    if (d.source === "upload" && !d.text.trim()) {
      setStage("Transcription de l’audio…");
      await post("/api/transcript", { lessonId: result.id, transcribe: true });
    }
    if (d.quiz) {
      setStage("Création du vocabulaire et du quiz…");
      const analysis = await post("/api/analyze", { lessonId: result.id, provider, exam: d.exam, targetQuestionCount: depthCount });
      if (analysis.prompt) {
        setManualPrompt(analysis.prompt);
        return null;
      }
    }
    return result.id;
  }

  async function create() {
    setBusy(true);
    setError("");
    setStage("Préparation de la leçon…");
    try {
      if (oneField && !f.sourceClip) {
        // One action: the lesson is made and opened at once, and fills in from the server.
        setStage("Ouverture de la leçon…");
        let response: Response;
        if (d.source === "upload") {
          if (!file) throw new Error("Choisissez un fichier audio.");
          const form = new FormData();
          form.set("audio", file);
          form.set("title", file.name);
          form.set("text", d.text);
          form.set("level", d.level);
          form.set("skill", d.skill);
          form.set("exam", d.exam);
          form.set("provider", provider);
          if (depthCount) form.set("questionCount", String(depthCount));
          response = await fetch("/api/lessons/start", { method: "POST", body: form });
        } else {
          response = await fetch("/api/lessons/start", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ value: d.source === "text" ? d.text : d.url, level: d.level, skill: d.skill, exam: d.exam, provider, questionCount: depthCount }),
          });
        }
        const started = await response.json();
        if (!response.ok) throw new Error(started.error || "La création a échoué.");
        try {
          if (depthCount) localStorage.setItem(lessonDepthKey(started.id), String(depthCount));
        } catch {}
        rememberTheme();
        onCreated(`/study/${started.id}?mode=${d.skill}`);
        return;
      }
      if (f.sourceClip) {
        // The extract's draft is kept under its own choices, so a retry carries on from it.
        const clipChoices = { url: d.url, clipStart: d.clipStart, clipEnd: d.clipEnd, exam: d.exam, level: d.level };
        const key = "frenchprep:rfi-exam:" + JSON.stringify(clipChoices);
        let draftId = localStorage.getItem(key) || undefined;
        setStage("Préparation de l’extrait et transcription de l’audio choisi…");
        for (let i = 0; i < 3; i++) {
          const result = await post<{ id?: string; draftId?: string; prompt?: string }>("/api/exams/from-source", {
            url: d.url,
            start: d.clipStart,
            end: d.clipEnd,
            exam: d.exam,
            level: d.level,
            provider,
            draftId,
          });
          if (result.draftId) {
            draftId = result.draftId;
            localStorage.setItem(key, draftId);
          }
          if (result.prompt) {
            setManualPrompt(result.prompt);
            return;
          }
          if (result.id) {
            localStorage.removeItem(key);
            onCreated(`/exams/${result.id}`);
            return;
          }
          setStage("Création de deux questions fondées sur cet extrait…");
        }
        throw new Error("Reprenez la préparation de l’extrait enregistré.");
      }
      if (f.competencyExam) {
        const result = await competency.run(
          {
            exam: d.exam === "tef" ? "tef" : "tcf",
            skill: d.skill as "listening" | "writing" | "speaking",
            scope: d.skill === "listening" ? d.listeningScope : "full",
            level: d.level as "A1" | "A2" | "B1" | "B2" | "C1" | "C2",
            theme: d.skill === "listening" && d.listeningScope === "short" && themed ? d.theme : "",
            instructions: d.instructions,
          },
          provider,
          undefined,
          setStage,
        );
        if (result.prompt) {
          setManualPrompt(result.prompt);
          return;
        }
        onCreated(`/exams/${result.id}`);
        return;
      }
      if (d.skill === "reading" && f.ai) {
        if (f.readingExam) {
          const result = await readingExam.run(
            examConfigSchema.parse({
              exam: d.exam,
              level: d.level,
              theme: d.readingOptions.scope === "full" || !themed ? "" : d.theme,
              instructions: d.instructions,
              scope: d.readingOptions.scope,
              focus: d.readingOptions.focus,
            }),
            provider,
            undefined,
            setStage,
          );
          if (result.prompt) {
            setManualPrompt(result.prompt);
            return;
          }
          if (!result.id) throw new Error("La série n'est pas encore complète.");
          rememberTheme();
          onCreated(`/study/${result.id}?mode=reading`);
          return;
        }
        setStage("Rédaction du texte et création du quiz…");
        const result = await post("/api/reading/generate", {
          level: d.level,
          theme: themed ? d.theme : "",
          instructions: d.instructions,
          exam: d.exam,
          length: d.length,
          provider,
          questionCount: depthCount,
        });
        if (result.prompt) {
          setManualPrompt(result.prompt);
          return;
        }
        rememberTheme();
        onCreated(`/study/${result.id}?mode=reading`);
        return;
      }
      if (d.skill === "writing") {
        setStage("Création de la consigne et des objectifs…");
        const result = await post("/api/writing/generate", {
          exam: d.exam,
          task: d.task,
          level: d.level,
          theme: themed ? d.theme : "",
          instructions: d.instructions,
          provider,
        });
        if (result.prompt) {
          setManualPrompt(result.prompt);
          return;
        }
        rememberTheme();
        onCreated(`/writing?prompt=${result.id}`);
        return;
      }
      if (d.skill === "speaking") {
        setStage("Création du sujet d’épreuve orale…");
        const result = await post<{ id: string; prompt?: unknown }>("/api/speaking/generate", {
          exam: d.exam,
          task: d.task,
          level: d.level,
          theme: themed ? d.theme : "",
          instructions: d.instructions,
          provider,
        });
        if (result.prompt && typeof result.prompt === "string") {
          setManualPrompt(result.prompt);
          return;
        }
        rememberTheme();
        onCreated(`/speaking?mode=lesson&promptId=${result.id}`);
        return;
      }
      const id = await ingest();
      if (!id) return;
      rememberTheme();
      onCreated(`/study/${id}?mode=${d.skill}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La création a échoué.");
    } finally {
      setBusy(false);
      setStage("");
    }
  }

  function reset() {
    readingExam.reset();
    setManualPrompt("");
    setError("");
  }

  return { create, busy, stage, error, setError, manualPrompt, setManualPrompt, readingProgress: readingExam.progress, reset };
}
