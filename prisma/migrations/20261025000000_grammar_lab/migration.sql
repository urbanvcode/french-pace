CREATE TABLE IF NOT EXISTS "GrammarLabLesson" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "level" TEXT NOT NULL,
  "activeRevisionId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE TABLE IF NOT EXISTS "GrammarLabRevision" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "lessonId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "contentJson" TEXT NOT NULL,
  "metadataJson" TEXT NOT NULL DEFAULT '{}',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GrammarLabRevision_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "GrammarLabLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "GrammarLabRevision_lessonId_number_key" ON "GrammarLabRevision"("lessonId", "number");
CREATE TABLE IF NOT EXISTS "GrammarLabSession" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "revisionId" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'guided',
  "stepId" TEXT NOT NULL DEFAULT '',
  "checksJson" TEXT NOT NULL DEFAULT '[]',
  "answersJson" TEXT NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "GrammarLabSession_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "GrammarLabRevision" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "GrammarLabSession_revisionId_mode_updatedAt_idx" ON "GrammarLabSession"("revisionId", "mode", "updatedAt");
