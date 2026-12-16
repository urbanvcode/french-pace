// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { JobApiError, actOnJob, getJob, listJobs, startJob, type JobAction } from "./jobs";

const startBody = z.object({ recipe: z.string().min(1).max(80), input: z.unknown().optional() }).strict();
const actions = z.enum(["retry", "stop", "pause", "resume"]);
const MAX_BODY = 20_000;

/** Every failure becomes a fixed sentence; the real cause only goes to the server log. */
function respond(error: unknown) {
  if (error instanceof JobApiError) return Response.json({ error: error.message }, { status: error.status });
  console.error("Generation API:", error);
  return Response.json({ error: "La génération n’a pas pu être traitée. Réessayez dans un instant." }, { status: 500 });
}

async function readBody(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new JobApiError(400, "Demande trop volumineuse.");
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw new JobApiError(400, "Demande invalide.");
  }
}

export async function handleStart(request: Request) {
  try {
    const body = startBody.safeParse(await readBody(request));
    if (!body.success) throw new JobApiError(400, "Demande invalide.");
    return Response.json(await startJob(body.data.recipe, body.data.input), { status: 201 });
  } catch (error) {
    return respond(error);
  }
}

export async function handleList() {
  try {
    return Response.json({ jobs: await listJobs() });
  } catch (error) {
    return respond(error);
  }
}

export async function handleGet(id: string) {
  try {
    return Response.json(await getJob(id));
  } catch (error) {
    return respond(error);
  }
}

export async function handleAction(id: string, action: string) {
  try {
    const parsed = actions.safeParse(action);
    if (!parsed.success) throw new JobApiError(404, "Action inconnue.");
    return Response.json(await actOnJob(id, parsed.data as JobAction));
  } catch (error) {
    return respond(error);
  }
}
