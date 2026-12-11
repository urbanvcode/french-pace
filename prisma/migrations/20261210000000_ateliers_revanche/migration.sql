-- CreateTable
CREATE TABLE "WeakPoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "skill" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "rule" TEXT NOT NULL DEFAULT '',
    "topic" TEXT NOT NULL DEFAULT '',
    "examplesJson" TEXT NOT NULL DEFAULT '[]',
    "misses" INTEGER NOT NULL DEFAULT 1,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "lastWinKey" TEXT NOT NULL DEFAULT '',
    "dueKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "beatenAt" DATETIME
);

-- CreateTable
CREATE TABLE "RevancheSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dateKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'in_progress',
    "contentJson" TEXT NOT NULL,
    "progressJson" TEXT NOT NULL DEFAULT '{}',
    "resultJson" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME
);

-- CreateTable
CREATE TABLE "AtelierPlay" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "missedJson" TEXT NOT NULL DEFAULT '[]',
    "usedJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "WeakPoint_status_dueKey_idx" ON "WeakPoint"("status", "dueKey");

-- CreateIndex
CREATE UNIQUE INDEX "WeakPoint_skill_key_key" ON "WeakPoint"("skill", "key");

-- CreateIndex
CREATE INDEX "AtelierPlay_skill_createdAt_idx" ON "AtelierPlay"("skill", "createdAt");

-- CreateIndex
CREATE INDEX "AtelierPlay_scheduleId_activityId_idx" ON "AtelierPlay"("scheduleId", "activityId");

