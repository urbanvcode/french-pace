// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { providerStatus } from "@/lib/ai/client";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json(providerStatus());
}
