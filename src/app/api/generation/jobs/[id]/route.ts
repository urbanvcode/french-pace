// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { handleGet } from "@/lib/generation/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleGet((await params).id);
}
