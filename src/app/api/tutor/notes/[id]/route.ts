// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { deleteNote, updateNote } from "@/lib/server/tutor-store";
import { tutorErrorResponse } from "@/lib/tutor/errors";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const body = z.object({ text: z.string().trim().min(1).max(2000) });

export async function PATCH(request: Request, { params }: Context) {
  try {
    const found = await updateNote((await params).id, body.parse(await jsonBody(request)).text);
    return found ? Response.json({ ok: true }) : tutorErrorResponse("not_found");
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const found = await deleteNote((await params).id);
    return found ? Response.json({ ok: true }) : tutorErrorResponse("not_found");
  } catch (error) {
    return failure(error);
  }
}
