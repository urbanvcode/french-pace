// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure } from "@/lib/http";
import { listConversations } from "@/lib/server/tutor-store";

export const dynamic = "force-dynamic";

/** `?q=` searches titles and messages; `?archived=1` lists the archived ones. */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    return Response.json({
      conversations: await listConversations({
        query: searchParams.get("q") ?? "",
        archived: searchParams.get("archived") === "1",
      }),
    });
  } catch (error) {
    return failure(error);
  }
}
