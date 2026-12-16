// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { proxy } from "../src/proxy";

const call = (method: string, headers: Record<string, string>) =>
  proxy(
    new NextRequest("http://127.0.0.1:3000/api/vocabulary/daily", {
      method,
      headers,
    }),
  );

test("another website cannot reach the API, even with a GET", () => {
  assert.equal(
    call("GET", { host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" })
      .status,
    403,
  );
  assert.equal(
    call("POST", { host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" })
      .status,
    403,
  );
});

test("the app's own pages still reach the API", () => {
  assert.equal(
    call("GET", { host: "127.0.0.1:3000", "sec-fetch-site": "same-origin" })
      .status,
    200,
  );
  assert.equal(call("GET", { host: "localhost:3000" }).status, 200);
  assert.equal(
    call("POST", {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
      "sec-fetch-site": "same-origin",
    }).status,
    200,
  );
});

test("other hosts and cross-origin writes stay blocked", () => {
  assert.equal(call("GET", { host: "evil.example:3000" }).status, 403);
  assert.equal(
    call("POST", { host: "127.0.0.1:3000", origin: "http://evil.example" })
      .status,
    403,
  );
});
