// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function GET() {
  try {
    const { stdout } = await execFileAsync("nvidia-smi", [
      "--query-gpu=name,driver_version,memory.total,memory.used,utilization.gpu",
      "--format=csv,noheader,nounits",
    ], { timeout: 5000, windowsHide: true });
    const [name, driver, memoryTotal, memoryUsed, utilization] = stdout.trim().split(",").map((value) => value.trim());
    return Response.json({ available: true, device: "cuda", name, driver, memoryTotalMB: Number(memoryTotal), memoryUsedMB: Number(memoryUsed), utilization: Number(utilization) });
  } catch {
    return Response.json({ available: false, device: "cpu" });
  }
}
