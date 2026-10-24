import { z } from "zod";
export async function jsonBody(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 2_000_000)
    throw new Error("Request too large.");
  const text = await request.text();
  if (text.length > 2_000_000) throw new Error("Request too large.");
  return JSON.parse(text);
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
