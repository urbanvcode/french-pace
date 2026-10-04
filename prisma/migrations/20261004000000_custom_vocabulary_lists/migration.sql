CREATE TABLE "VocabularyList" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "VocabularyListWord" (
    "listId" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VocabularyListWord_listId_fkey" FOREIGN KEY ("listId") REFERENCES "VocabularyList" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VocabularyListWord_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "VocabularyItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("listId", "wordId")
);

CREATE UNIQUE INDEX "VocabularyList_name_key" ON "VocabularyList"("name");
CREATE INDEX "VocabularyListWord_wordId_idx" ON "VocabularyListWord"("wordId");
