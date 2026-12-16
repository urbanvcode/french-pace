// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { setUpdateCheckEnabled, updateInfo } from "@/lib/server/update-check";

export const dynamic = "force-dynamic";

/** Is a newer FrenchPrep out? `?now=1` checks GitHub right away instead of using today's answer. */
export async function GET(request: Request) {
  try {
    const wait = new URL(request.url).searchParams.get("now") === "1";
    return Response.json(await updateInfo({ wait }), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}

/** Turns the daily check on or off. */
export async function POST(request: Request) {
  try {
    const { enabled } = z
      .object({ enabled: z.boolean() })
      .parse(await jsonBody(request));
    await setUpdateCheckEnabled(enabled);
    return Response.json(await updateInfo());
  } catch (error) {
    return failure(error);
  }
}
