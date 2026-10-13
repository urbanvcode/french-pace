CREATE TABLE "TextAnalysis" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "requestId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "version" TEXT NOT NULL DEFAULT 'v1',
  "status" TEXT NOT NULL DEFAULT 'paused',
  "error" TEXT,
  "leaseToken" TEXT,
  "leaseUntil" DATETIME,
  "vocabularyJobId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "TextAnalysis_requestId_key" ON "TextAnalysis"("requestId");
CREATE INDEX "TextAnalysis_createdAt_idx" ON "TextAnalysis"("createdAt");
CREATE TABLE "TextAnalysisChunk" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "analysisId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'passage',
  "sourceJson" TEXT NOT NULL,
  "resultJson" TEXT,
  CONSTRAINT "TextAnalysisChunk_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "TextAnalysis"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TextAnalysisChunk_analysisId_position_key" ON "TextAnalysisChunk"("analysisId", "position");
