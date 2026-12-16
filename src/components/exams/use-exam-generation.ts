// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { getAudioSettings } from "@/lib/audioSettings";
import { useRef } from "react";
import { post } from "@/components/ui";
import type { Config } from "@/lib/competency-exam";
export function useExamGeneration() {
  const running = useRef(false);
  return {
    async run(
      config: Config,
      provider: string,
      response: string | undefined,
      onProgress: (message: string) => void,
    ) {
      if (running.current) throw new Error("Une génération est déjà en cours.");
      running.current = true;
      const key = `frenchprep:exam-draft:${JSON.stringify(config)}`;
      const audioSettings = getAudioSettings();
      let draftId: string | undefined;
      try {
        try {
          draftId = localStorage.getItem(key) || undefined;
        } catch {}
        let manual = response;
        for (let step = 0; step < 80; step++) {
          const submit = () =>
            post<{
              id?: string;
              draftId: string;
              done?: boolean;
              completed: number;
              total: number;
              prompt?: string;
              approved?: number;
              audioReady?: number;
              totalQuestions?: number;
            }>("/api/exams/generate", {
              config,
              audioSettings,
              provider,
              draftId,
              response: manual,
            });
          let reply: Awaited<ReturnType<typeof submit>> | undefined;
          for (let retry = 0; retry < 3; retry++) {
            try {
              reply = await submit();
              break;
            } catch (error) {
              const message =
                error instanceof Error ? error.message : String(error);
              if (
                retry === 2 ||
                !/failed to fetch|network|load failed|fetch failed/i.test(
                  message,
                )
              )
                throw error;
              onProgress(
                "Connexion interrompue. Reprise du travail enregistré…",
              );
              if (!navigator.onLine)
                await new Promise<void>((resolve) => {
                  const finish = () => {
                    window.removeEventListener("online", finish);
                    clearTimeout(timeout);
                    resolve();
                  };
                  const timeout = setTimeout(finish, 10000);
                  window.addEventListener("online", finish, { once: true });
                });
              else await new Promise((resolve) => setTimeout(resolve, 1500));
            }
          }
          if (!reply)
            throw new Error(
              "Connexion interrompue. Relancez pour reprendre votre progression enregistrée.",
            );
          draftId = reply.draftId;
          try {
            localStorage.setItem(key, draftId);
          } catch {}
          onProgress(
            reply.approved !== undefined && config.skill === "listening"
              ? `Questions validées : ${reply.approved}/${reply.totalQuestions} · Audios prêts : ${reply.audioReady}/${reply.totalQuestions}`
              : `Création et préparation des supports · ${reply.completed}/${reply.total}`,
          );
          if (reply.done && reply.id) {
            try {
              localStorage.removeItem(key);
            } catch {}
            return { id: reply.id };
          }
          if (reply.prompt) return { prompt: reply.prompt };
          manual = undefined;
        }
        throw new Error("Génération incomplète. Reprenez le lot enregistré.");
      } finally {
        running.current = false;
      }
    },
  };
}
