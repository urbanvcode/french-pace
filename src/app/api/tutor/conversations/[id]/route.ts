// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { deleteConversation, readConversation, updateConversation } from "@/lib/server/tutor-store";
import { tutorErrorResponse } from "@/lib/tutor/errors";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const changes = z
  .object({ title: z.string().trim().min(1).max(120).optional(), archived: z.boolean().optional() })
  .refine((value) => value.title !== undefined || value.archived !== undefined, "Nothing to change.");

export async function GET(_request: Request, { params }: Context) {
  try {
    const conversation = await readConversation((await params).id);
    return conversation ? Response.json({ conversation }) : tutorErrorResponse("not_found");
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const found = await updateConversation((await params).id, changes.parse(await jsonBody(request)));
    return found ? Response.json({ ok: true }) : tutorErrorResponse("not_found");
  } catch (error) {
    return failure(error);
  }
}

/** The screen asks with the shared confirmation first. Notes from it stay, without the link. */
export async function DELETE(_request: Request, { params }: Context) {
  try {
    const found = await deleteConversation((await params).id);
    return found ? Response.json({ ok: true }) : tutorErrorResponse("not_found");
  } catch (error) {
    return failure(error);
  }
}
