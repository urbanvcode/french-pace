// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import { learnerAddressSchema, savedLearnerAddress, saveLearnerAddress } from "@/lib/server/learner-address-setting";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ address: await savedLearnerAddress() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    const { address } = z.object({ address: learnerAddressSchema.nullable() }).parse(await jsonBody(request));
    return Response.json({ address: await saveLearnerAddress(address) });
  } catch (error) {
    return failure(error);
  }
}
