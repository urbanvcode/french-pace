ALTER TABLE "VocabularyItem" ADD COLUMN "cardContentVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "VocabularyItem" ADD COLUMN "contentRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "VocabularyItem" ADD COLUMN "contentUpdatedAt" DATETIME;
