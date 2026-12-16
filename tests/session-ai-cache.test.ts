// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { sessionAIKey, withSessionAI } from "../src/lib/session-ai-cache";

test("session results coalesce pending work, survive remounts and do not cache failures", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {},
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) || null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  try {
    let calls = 0;
    let finish!: (value: { meaning: string }) => void;
    const loader = () => {
      calls++;
      return new Promise<{ meaning: string }>((resolve) => (finish = resolve));
    };
    const first = withSessionAI("pending-help-test", loader);
    const second = withSessionAI("pending-help-test", loader);
    await Promise.resolve();
    assert.equal(calls, 1);
    finish({ meaning: "by buying" });
    assert.deepEqual(await first, await second);
    assert.deepEqual(await withSessionAI("pending-help-test", loader), {
      meaning: "by buying",
    });
    assert.equal(calls, 1);
    assert.equal(values.size, 1);
    let attempts = 0;
    const failsOnce = async () => {
      if (++attempts === 1) throw new Error("offline");
      return "recovered";
    };
    await assert.rejects(
      withSessionAI("retry-help-test", failsOnce),
      /offline/,
    );
    assert.equal(
      await withSessionAI("retry-help-test", failsOnce),
      "recovered",
    );
    assert.equal(attempts, 2);
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    let blockedCalls = 0;
    assert.equal(
      await withSessionAI("storage-blocked-test", async () => ++blockedCalls),
      1,
    );
    assert.equal(
      await withSessionAI("storage-blocked-test", async () => ++blockedCalls),
      1,
    );
    assert.notEqual(
      sessionAIKey("help", "explain", "mot", "phrase A"),
      sessionAIKey("help", "explain", "mot", "phrase B"),
    );
    assert.notEqual(
      sessionAIKey("help", "explain", "mot", "phrase A"),
      sessionAIKey("help", "examples", "mot", "phrase A"),
    );
  } finally {
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (previousStorage)
      Object.defineProperty(globalThis, "sessionStorage", previousStorage);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
