// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
export async function jsonBody(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 2_000_000)
    throw new Error("Request too large.");
  const text = await request.text();
  if (text.length > 2_000_000) throw new Error("Request too large.");
  return JSON.parse(text);
}
export const FETCH_FAILED_MESSAGE =
  "Un service en ligne n’a pas répondu (connexion interrompue). Réessayez dans un instant.";
/** Unexpected errors are also kept in the local problem log, for « Signaler un problème ». */
function recordServerProblem(error: unknown) {
  const where =
    (error instanceof Error && error.stack?.split("\n").find((l) => l.includes("/src/") || l.includes("\\src\\"))?.trim()) ||
    "api";
  void import("./server/problem-log")
    .then(({ logProblem }) =>
      logProblem({
        kind: "server",
        where,
        message: error instanceof Error ? error.message : String(error),
        details: error instanceof Error ? error.stack?.split("\n").slice(1, 6).join("\n") : undefined,
      }),
    )
    .catch(() => {});
}
export function failure(error: unknown) {
  if (error instanceof z.ZodError)
    return Response.json(
      {
        error: error.issues
          .slice(0, 6)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      },
      { status: 400 },
    );
  // Node's fetch hides the network cause (reset, DNS, timeout) behind "fetch failed".
  if (error instanceof TypeError && error.message === "fetch failed") {
    console.error("[http] outbound fetch failed", error.cause ?? error);
    recordServerProblem(error);
    return Response.json({ error: FETCH_FAILED_MESSAGE }, { status: 400 });
  }
  // Prisma's "record not found" (P2025) is a stale link, not a crash: never
  // show the learner its raw invocation text.
  if (error && typeof error === "object" && "code" in error && error.code === "P2025")
    return Response.json(
      { error: "Cet élément n’existe plus. Il a peut-être été supprimé ; rechargez la page." },
      { status: 404 },
    );
  if (!(error instanceof SyntaxError)) recordServerProblem(error);
  return Response.json(
    {
      error:
        error instanceof SyntaxError
          ? "Invalid JSON. Retry the request or check your AI connection in settings."
          : error instanceof Error
            ? error.message
            : "Something went wrong.",
    },
    { status: 400 },
  );
}
