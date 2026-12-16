// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// One request in a process of its own, ended abruptly once the reply is out: what a server restart
// leaves behind. Arguments: exam or reading, the clock's time, the request as JSON.
import { POST as examPOST } from "../../src/app/api/exams/session/route";
import { POST as readingPOST } from "../../src/app/api/reading/exam/session/route";

async function main() {
  const [track, now, body] = process.argv.slice(2);
  Date.now = () => Number(now);
  const response = await (track === "exam" ? examPOST : readingPOST)(
    new Request("http://127.0.0.1/session", { method: "POST", body }),
  );
  process.stdout.write(JSON.stringify({ status: response.status, body: await response.json() }), () => {
    // No disconnect and no clean exit, as a killed server wouldn't have either.
    process.kill(process.pid, "SIGKILL");
  });
}
void main();
