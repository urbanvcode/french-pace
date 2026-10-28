import { test as base, expect } from "@playwright/test";
import { db } from "../../src/lib/db";

export type { Locator, Page } from "@playwright/test";

/**
 * Every browser test starts with an empty AI queue in the isolated database, so jobs
 * left by an earlier test cannot keep the generations dock open over later pages.
 */
export const test = base.extend<{ cleanAIQueue: void }>({
  cleanAIQueue: [
    async ({}, use) => {
      await db.practiceSession.deleteMany({ where: { kind: "ai_request_queue" } });
      await use();
    },
    { auto: true },
  ],
});
export { expect };
