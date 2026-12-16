// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after } from "next/server";
import { z } from "zod";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import {
  listWordAddJobs,
  enqueueWordAdd,
  changeWordAddJob,
  dismissFinishedWordJobs,
  runWordAddQueue,
} from "@/lib/server/word-add-queue";
export const runtime = "nodejs";
export const maxDuration = 300;
const start = () =>
  after(async () => {
    try {
      await runWordAddQueue();
    } catch (error) {
      console.error("Word queue worker failed", error);
    }
  });
export async function GET() {
  try {
    start();
    return Response.json({ jobs: await listWordAddJobs() });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const input = z
      .object({
        query: z.string().trim().min(1).max(100),
        contextSentence: z.string().max(2000).default(""),
        provider: z.enum(providers),
      })
      .parse(await jsonBody(request));
    const job = await enqueueWordAdd(input);
    start();
    return Response.json({ job });
  } catch (error) {
    return failure(error);
  }
}
export async function PATCH(request: Request) {
  try {
    const input = z
      .object({
        id: z.string().optional(),
        action: z.enum([
          "retry",
          "cancel",
          "dismiss",
          "respond",
          "dismiss_finished",
        ]),
        response: z.string().max(50000).optional(),
      })
      .parse(await jsonBody(request));
    if (input.action === "dismiss_finished") await dismissFinishedWordJobs();
    else {
      if (!input.id) throw new Error("Fiche manquante.");
      await changeWordAddJob(input.id, input.action, input.response);
    }
    start();
    return Response.json({ jobs: await listWordAddJobs() });
  } catch (error) {
    return failure(error);
  }
}
