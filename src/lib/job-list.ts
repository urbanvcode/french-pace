import type { AIQueueJob } from "@/lib/ai/request-queue";
import type { JobView } from "@/lib/generation/api/client";
import type { WordAddJob } from "@/lib/server/word-add-queue";
import type { WordContextResult } from "@/lib/word-context-result";

/** Which control path an item's actions take on `/api/ai/queue`. */
export type JobTarget = "word" | "ai" | "generation";

export type JobListItem = {
  id: string;
  target: JobTarget;
  title: string;
  status: string;
  /** Stage summary for a staged generation, such as « Rédaction · 2 sur 4 ». */
  progress?: string;
  error?: string;
  href?: string;
  contextResult?: WordContextResult;
  prompt?: string;
  createdAt?: string;
  /** A row from before Q.1, which can only be read and cleared. */
  archived?: boolean;
};

/** What `/api/ai/queue` answers: every kind of job in the app, from one request. */
export type JobSnapshot = {
  jobs: AIQueueJob[];
  words: WordAddJob[];
  /** Left out by older mocks and replies. */
  staged?: JobView[];
  settings: { paused: boolean; autoClose: boolean };
};

/** The one list the job bar shows. A word's AI request shows as the word, not as its own row. */
export function jobListItems({ jobs, words, staged = [] }: JobSnapshot): JobListItem[] {
  const items: JobListItem[] = words.map((word) => {
    const child = [...jobs]
      .reverse()
      .find((job) => job.owner === word.id && !["deleted", "completed"].includes(job.status));
    return {
      id: word.id,
      target: "word",
      title: word.saved?.french || word.word,
      status: word.status === "processing" && child ? child.status : word.status,
      createdAt: word.createdAt,
      error: word.error || child?.error,
      prompt: word.prompt,
      href: word.saved
        ? `/vocabulary?mode=dictionary&view=collection&open=${encodeURIComponent(word.saved.id)}`
        : undefined,
    };
  });
  for (const job of jobs) {
    // Child jobs belonging to removed word cards stay hidden with their owner.
    if (job.owner) continue;
    items.push({
      id: job.id,
      target: "ai",
      title: job.label,
      status: job.status,
      createdAt: job.createdAt,
      error: job.error,
      href: job.href,
      contextResult: job.contextResult,
      ...(job.archived ? { archived: true } : {}),
    });
  }
  for (const job of staged) {
    const done = job.stages.filter((stage) => stage.status === "done").length;
    const current = job.stages.find((stage) => stage.status === "running");
    const count = `${done} sur ${job.stages.length}`;
    items.push({
      id: job.id,
      target: "generation",
      title: job.title,
      status: job.status,
      createdAt: job.updatedAt,
      error: job.error?.message,
      progress: current ? `${current.label} · ${count}` : job.status === "processing" ? count : undefined,
    });
  }
  return items;
}
