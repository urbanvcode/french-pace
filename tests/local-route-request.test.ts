// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { requestLocalRoute } from "../src/lib/ai/local-route-request";

async function withServer(
  handler: RequestListener,
  run: (url: URL) => Promise<void>,
) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(new URL(`http://127.0.0.1:${port}/api/route`));
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

const options = (signal = new AbortController().signal) => ({
  method: "POST",
  headers: { "content-type": "application/json", "x-frenchprep-ai-job": "job-1" },
  body: '{"é":1}',
  signal,
});

test("a local route gets the method, headers and body, and its reply comes back whole", async () => {
  await withServer(
    (request, response) => {
      let body = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        response.writeHead(409, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            method: request.method,
            job: request.headers["x-frenchprep-ai-job"],
            body,
          }),
        );
      });
    },
    async (url) => {
      const reply = await requestLocalRoute(url, options());
      assert.equal(reply.status, 409);
      assert.equal(reply.ok, false);
      assert.deepEqual(await reply.json(), {
        method: "POST",
        job: "job-1",
        body: '{"é":1}',
      });
    },
  );
});

test("stopping a job ends a local route call that hasn't replied", async () => {
  await withServer(
    () => {},
    async (url) => {
      const controller = new AbortController();
      const pending = requestLocalRoute(url, options(controller.signal));
      setTimeout(() => controller.abort(), 20);
      await assert.rejects(pending, { name: "AbortError" });
    },
  );
});

test("a reply with no body is still a response", async () => {
  await withServer(
    (_request, response) => {
      response.writeHead(204);
      response.end();
    },
    async (url) => {
      const reply = await requestLocalRoute(url, options());
      assert.equal(reply.status, 204);
      assert.equal(await reply.text(), "");
    },
  );
});
