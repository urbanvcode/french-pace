// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { handleList, handleStart } from "@/lib/generation/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = () => handleList();
export const POST = (request: Request) => handleStart(request);
