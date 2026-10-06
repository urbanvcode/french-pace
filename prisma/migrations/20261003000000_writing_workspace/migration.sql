CREATE TABLE "WritingDraft" (
    "promptId" TEXT NOT NULL PRIMARY KEY,
    "text" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "snapshotsJson" TEXT NOT NULL DEFAULT '[]',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WritingDraft_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "WritingPrompt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "WritingAssistVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "promptId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "sourceText" TEXT NOT NULL,
    "resultJson" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WritingAssistVersion_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "WritingPrompt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "WritingAIRequest" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "promptId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "resultJson" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WritingAIRequest_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "WritingPrompt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WritingAssistVersion_requestId_key" ON "WritingAssistVersion"("requestId");

CREATE INDEX "WritingAssistVersion_promptId_action_createdAt_idx" ON "WritingAssistVersion"("promptId", "action", "createdAt");
