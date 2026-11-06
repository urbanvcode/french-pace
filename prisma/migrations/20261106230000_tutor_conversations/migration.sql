-- CreateTable
CREATE TABLE "TutorConversation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL DEFAULT 'default',
    "title" TEXT NOT NULL,
    "legacyId" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "TutorMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "partsJson" TEXT NOT NULL DEFAULT '[]',
    "contextJson" TEXT NOT NULL DEFAULT '[]',
    "hadImage" BOOLEAN NOT NULL DEFAULT false,
    "turnId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TutorMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "TutorConversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TutorNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL DEFAULT 'default',
    "text" TEXT NOT NULL,
    "conversationId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TutorNote_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "TutorConversation" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "TutorConversation_profileId_archived_updatedAt_idx" ON "TutorConversation"("profileId", "archived", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TutorConversation_profileId_legacyId_key" ON "TutorConversation"("profileId", "legacyId");

-- CreateIndex
CREATE INDEX "TutorMessage_conversationId_createdAt_idx" ON "TutorMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TutorMessage_conversationId_turnId_role_key" ON "TutorMessage"("conversationId", "turnId", "role");

-- CreateIndex
CREATE INDEX "TutorNote_profileId_createdAt_idx" ON "TutorNote"("profileId", "createdAt");

