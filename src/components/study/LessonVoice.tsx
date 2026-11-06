"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LessonAudioVersion } from "@/lib/activity-audio-versions";
import { LESSON_APP_VOICE } from "@/lib/audio/config";
import { LESSON_NARRATOR_ID } from "@/lib/audio/lesson-script";
import type { ListeningAudio } from "@/lib/listening-audio";
import { useAIProvider } from "@/lib/use-ai-provider";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { ListenIcon, LoadingIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import s from "./LessonVoice.module.css";

const POLL_MS = 1500;
const choiceKey = (lessonId: string) => `frenchprep:lesson-voice:${lessonId}`;
function savedChoice(lessonId: string) {
  try {
    return localStorage.getItem(choiceKey(lessonId));
  } catch {
    return null;
  }
}
function saveChoice(lessonId: string, id: string) {
  try {
    localStorage.setItem(choiceKey(lessonId), id);
  } catch {
    // Only a convenience: the lesson opens on its usual audio next time.
  }
}
const voiceLabel = (version: LessonAudioVersion) =>
  version.provider === "elevenlabs"
    ? "Voix premium"
    : `Voix ${version.voiceNames[LESSON_NARRATOR_ID] || ""}`.trim();
const ORIGINAL = "original";

async function post(lessonId: string, body: object) {
  const response = await fetch(`/api/lessons/${lessonId}/audio`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error || "La voix n’a pas pu être préparée.");
  return data;
}

/**
 * What lets a lesson be heard in a voice: making one, following it, and choosing between it and
 * the lesson's real audio, which always stays. The premium voice, its cost and its confirmation
 * come with the premium flow; here a voice is the free one made on this machine.
 */
export default function LessonVoice({
  lessonId,
  hasMedia,
  onSelect,
}: {
  lessonId: string;
  /** The lesson has real audio or video of its own. */
  hasMedia: boolean;
  /** The recording to play instead of the lesson's own audio, or null for its own audio. */
  onSelect: (audio: ListeningAudio | null) => void;
}) {
  const { provider } = useAIProvider();
  const [versions, setVersions] = useState<LessonAudioVersion[] | null>(null);
  const [blocker, setBlocker] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const choose = useCallback(
    (id: string, list: LessonAudioVersion[]) => {
      const version = list.find((item) => item.id === id && item.audio);
      setSelected(version ? id : ORIGINAL);
      onSelectRef.current(version?.audio ?? null);
    },
    [],
  );
  const refresh = useCallback(async () => {
    const response = await fetch(`/api/lessons/${lessonId}/audio`, {
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.error || "Les voix n’ont pas pu être lues.");
    setVersions(data.versions);
    setBlocker(data.blocker);
    return data.versions as LessonAudioVersion[];
  }, [lessonId]);

  useEffect(() => {
    let live = true;
    refresh()
      .then((list) => {
        if (!live) return;
        const ready = list.filter((item) => item.status === "ready");
        const saved = savedChoice(lessonId);
        // Real audio stays the lesson's audio unless the learner chose otherwise.
        if (saved && ready.some((item) => item.id === saved)) choose(saved, list);
        else if (!hasMedia && ready[0]) choose(ready[0].id, list);
        else setSelected(ORIGINAL);
      })
      .catch((error: Error) => live && setProblem(error.message));
    return () => {
      live = false;
    };
  }, [choose, hasMedia, lessonId, refresh]);

  const working = versions?.find((item) =>
    ["queued", "running"].includes(item.status),
  );
  // Going on with a paid recording can spend, so that waits for the premium flow and its confirmation.
  const latestFree = versions?.find((item) => item.provider !== "elevenlabs");
  const failed =
    !working && latestFree?.status === "failed" ? latestFree : undefined;
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => {
      refresh()
        .then((list) => {
          const done = list.find(
            (item) => item.id === working.id && item.status === "ready",
          );
          if (done) {
            saveChoice(lessonId, done.id);
            choose(done.id, list);
          }
        })
        .catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [choose, lessonId, refresh, working]);

  async function act(run: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await run();
      await refresh();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }
  const create = () =>
    act(async () => {
      const { version } = await post(lessonId, {
        action: "quote",
        aiProvider: provider,
        choice: { provider: LESSON_APP_VOICE, voices: {} },
      });
      await post(lessonId, { action: "generate", id: version.id });
    });
  const resume = (id: string) =>
    act(() => post(lessonId, { action: "generate", id }));

  if (!versions)
    return problem ? <p className={s.problem}>{problem}</p> : null;
  const ready = versions.filter((item) => item.status === "ready");
  const canCreate = !blocker && !working && !ready.length;
  const message = !hasMedia && !ready.length;
  const showChoices = ready.length > 0 && (hasMedia || ready.length > 1);
  if (!message && !showChoices && !working && !failed && !canCreate && !problem)
    return null;

  return (
    <Surface
      as="section"
      material="sunken"
      padding="compact"
      className={s.voice}
      aria-label="Voix de la leçon"
    >
      {message && !working && (
        <p className={s.note}>
          {blocker || "Cette leçon n’a pas d’audio. Donnez-lui une voix pour l’écouter."}
        </p>
      )}
      <div className={s.row}>
        {showChoices && (
          <div className={s.choices}>
            {hasMedia && (
              <Chip
                selected={selected === ORIGINAL}
                onClick={() => {
                  saveChoice(lessonId, ORIGINAL);
                  choose(ORIGINAL, versions);
                }}
              >
                Audio d’origine
              </Chip>
            )}
            {ready.map((version) => (
              <Chip
                key={version.id}
                selected={selected === version.id}
                onClick={() => {
                  saveChoice(lessonId, version.id);
                  choose(version.id, versions);
                }}
              >
                {voiceLabel(version)}
              </Chip>
            ))}
          </div>
        )}
        {working && (
          <p className={s.status} role="status">
            <LoadingIcon size={iconSize.sm} className={s.spin} aria-hidden="true" />
            {working.stage}
          </p>
        )}
        {failed && (
          <ControlButton
            size="row"
            icon={<RestartIcon size={iconSize.sm} aria-hidden="true" />}
            disabled={busy}
            onClick={() => resume(failed.id)}
          >
            Reprendre la voix
          </ControlButton>
        )}
        {canCreate && !failed && (
          <ControlButton
            size="row"
            variant={hasMedia ? "secondary" : "primary"}
            icon={<ListenIcon size={iconSize.sm} aria-hidden="true" />}
            disabled={busy}
            onClick={create}
          >
            Créer une voix
          </ControlButton>
        )}
      </div>
      {failed?.error && <p className={s.problem}>{failed.error}</p>}
      {problem && <p className={s.problem}>{problem}</p>}
    </Surface>
  );
}
