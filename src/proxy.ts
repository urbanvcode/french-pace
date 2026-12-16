// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { NextRequest, NextResponse } from "next/server";
export function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0];
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host || ""))
    return NextResponse.json(
      { error: "FrenchPace is a local, single-user application." },
      { status: 403 },
    );
  // Another website open in the same browser must not reach this API, not even
  // with a GET: some GET routes prepare AI or audio, which spends the user's quota.
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return NextResponse.json(
      { error: "Cross-site request blocked." },
      { status: 403 },
    );
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin && new URL(origin).host !== request.headers.get("host"))
      return NextResponse.json(
        { error: "Cross-origin writes are not allowed." },
        { status: 403 },
      );
  }
  return NextResponse.next();
}
export const config = { matcher: "/api/:path*" };
