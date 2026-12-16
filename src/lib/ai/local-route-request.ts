// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import http from "node:http";
import https from "node:https";

/**
 * Calls one of this app's own routes and waits as long as it takes. Node's `fetch`
 * gives up after 300s without response headers while the route keeps working
 * (private/docs/overhaul/BASELINE.md section 3), and it can't be configured without a
 * separate undici install.
 */
export function requestLocalRoute(
  url: URL,
  {
    method,
    headers,
    body,
    signal,
  }: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
  },
) {
  return new Promise<Response>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.request(url, { method, headers, signal }, (reply) => {
      let text = "";
      reply.setEncoding("utf8");
      reply.on("data", (chunk: string) => {
        text += chunk;
      });
      reply.on("error", reject);
      reply.on("end", () => {
        const status = reply.statusCode ?? 502;
        resolve(
          new Response([204, 205, 304].includes(status) ? null : text, {
            status,
            headers: { "content-type": reply.headers["content-type"] ?? "text/plain" },
          }),
        );
      });
    });
    request.on("error", reject);
    request.end(body);
  });
}
