// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { NextResponse } from "next/server";
import { getCacheStats, pruneCache, PruneOptions } from "@/lib/audioCacheManager";

export async function GET() {
  try {
    const stats = getCacheStats();
    return NextResponse.json({ success: true, stats });
  } catch (error) {
    console.error("[Audio Cache API] Error fetching cache stats:", error);
    return NextResponse.json({ success: false, error: "Failed to read cache stats" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PruneOptions;
    if (!body || !body.action) {
      return NextResponse.json({ success: false, error: "Missing prune action" }, { status: 400 });
    }

    const result = await pruneCache(body);
    const updatedStats = getCacheStats();

    return NextResponse.json({
      success: true,
      result,
      stats: updatedStats,
    });
  } catch (error) {
    console.error("[Audio Cache API] Error pruning cache:", error);
    return NextResponse.json({ success: false, error: "Failed to prune cache" }, { status: 500 });
  }
}
