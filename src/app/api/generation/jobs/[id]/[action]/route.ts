// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { handleAction } from "@/lib/generation/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** retry, stop, pause or resume. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params;
  return handleAction(id, action);
}
