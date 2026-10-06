CREATE TABLE "VocabularyEssentialProgress" (
  "topicId" TEXT NOT NULL PRIMARY KEY,
  "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastOpenedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "learnedAt" DATETIME,
  "lastScore" INTEGER,
  "lastQuestionCount" INTEGER,
  "lastPracticeAt" DATETIME
);
