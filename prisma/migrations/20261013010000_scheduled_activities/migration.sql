CREATE TABLE "ScheduledActivityResource" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "scheduleId" TEXT NOT NULL,
  "topicKey" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  CONSTRAINT "ScheduledActivityResource_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "StudySchedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ScheduledActivityResource_scheduleId_topicKey_key" ON "ScheduledActivityResource"("scheduleId", "topicKey");
CREATE TABLE "ScheduledActivityAttempt" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "requestId" TEXT NOT NULL,
  "scheduleId" TEXT NOT NULL,
  "activityId" TEXT NOT NULL,
  "activityJson" TEXT NOT NULL,
  "format" TEXT NOT NULL DEFAULT '',
  "generatedJson" TEXT NOT NULL DEFAULT '',
  "responseJson" TEXT NOT NULL DEFAULT '{}',
  "feedbackJson" TEXT NOT NULL DEFAULT '',
  "revision" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "provider" TEXT NOT NULL,
  "writingPromptId" TEXT,
  "practiceSessionId" TEXT,
  "submissionId" TEXT,
  "helpUsed" BOOLEAN NOT NULL DEFAULT false,
  "error" TEXT,
  "leaseToken" TEXT,
  "leaseUntil" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  "completedAt" DATETIME,
  CONSTRAINT "ScheduledActivityAttempt_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "StudySchedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ScheduledActivityAttempt_requestId_key" ON "ScheduledActivityAttempt"("requestId");
CREATE UNIQUE INDEX "ScheduledActivityAttempt_writingPromptId_key" ON "ScheduledActivityAttempt"("writingPromptId");
CREATE UNIQUE INDEX "ScheduledActivityAttempt_practiceSessionId_key" ON "ScheduledActivityAttempt"("practiceSessionId");
CREATE INDEX "ScheduledActivityAttempt_scheduleId_activityId_createdAt_idx" ON "ScheduledActivityAttempt"("scheduleId", "activityId", "createdAt");
