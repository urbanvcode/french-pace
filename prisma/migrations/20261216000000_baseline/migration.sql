-- CreateTable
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

-- CreateTable
CREATE TABLE "TextAnalysisChunk" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "analysisId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'passage',
    "sourceJson" TEXT NOT NULL,
    "resultJson" TEXT,
    CONSTRAINT "TextAnalysisChunk_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "TextAnalysis" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Lesson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "sourceType" TEXT NOT NULL,
    "primarySkill" TEXT NOT NULL DEFAULT 'reading',
    "audioUrl" TEXT,
    "rawText" TEXT NOT NULL,
    "cefrLevel" TEXT NOT NULL DEFAULT 'B2',
    "durationSeconds" INTEGER,
    "timingSource" TEXT NOT NULL DEFAULT 'none',
    "analysisStatus" TEXT NOT NULL DEFAULT 'pending',
    "tagsJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "LessonPart" (
    "lessonId" TEXT NOT NULL,
    "part" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("lessonId", "part"),
    CONSTRAINT "LessonPart_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Sentence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "frenchText" TEXT NOT NULL,
    "englishText" TEXT NOT NULL,
    "startTimeMs" INTEGER,
    "endTimeMs" INTEGER,
    CONSTRAINT "Sentence_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VocabularyItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT,
    "french" TEXT NOT NULL,
    "english" TEXT NOT NULL,
    "definitionFrench" TEXT,
    "grammarFrench" TEXT,
    "partOfSpeech" TEXT,
    "cefrLevel" TEXT NOT NULL DEFAULT 'B2',
    "contextSentence" TEXT,
    "notes" TEXT,
    "saved" BOOLEAN NOT NULL DEFAULT false,
    "normalizedKey" TEXT,
    "detailsJson" TEXT,
    "cardContentVersion" INTEGER NOT NULL DEFAULT 0,
    "contentRevision" INTEGER NOT NULL DEFAULT 0,
    "contentUpdatedAt" DATETIME,
    "learnedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'to_learn',
    "difficulty" TEXT NOT NULL DEFAULT 'medium',
    "favorite" BOOLEAN NOT NULL DEFAULT false,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "intervalDays" INTEGER NOT NULL DEFAULT 0,
    "easeFactor" REAL NOT NULL DEFAULT 2.5,
    "nextReviewDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VocabularyItem_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VocabularyList" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "VocabularyListWord" (
    "listId" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("listId", "wordId"),
    CONSTRAINT "VocabularyListWord_listId_fkey" FOREIGN KEY ("listId") REFERENCES "VocabularyList" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VocabularyListWord_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "VocabularyItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LessonConnector" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "connector" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "register" TEXT NOT NULL DEFAULT 'courant',
    CONSTRAINT "LessonConnector_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "QuizQuestion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "questionFrench" TEXT NOT NULL,
    "questionEnglish" TEXT,
    "optionA" TEXT NOT NULL,
    "optionB" TEXT NOT NULL,
    "optionC" TEXT NOT NULL,
    "optionD" TEXT NOT NULL,
    "correctOption" TEXT NOT NULL,
    "targetSkill" TEXT NOT NULL,
    "cefrLevel" TEXT NOT NULL DEFAULT 'B2',
    "explanation" TEXT NOT NULL,
    "distractorNotes" TEXT NOT NULL,
    CONSTRAINT "QuizQuestion_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WritingPrompt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT,
    "promptType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "englishInstructions" TEXT,
    "examType" TEXT NOT NULL DEFAULT 'general',
    "minWords" INTEGER,
    "maxWords" INTEGER,
    "tagsJson" TEXT NOT NULL DEFAULT '[]',
    "generated" BOOLEAN NOT NULL DEFAULT false,
    "suggestedWords" INTEGER NOT NULL DEFAULT 150,
    "targetCefr" TEXT NOT NULL DEFAULT 'B2',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WritingPrompt_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GrammarLesson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "concept" TEXT NOT NULL,
    "titleFrench" TEXT NOT NULL,
    "titleEnglish" TEXT,
    "level" TEXT NOT NULL,
    "summaryFrench" TEXT NOT NULL,
    "summaryEnglish" TEXT,
    "lessonJson" TEXT NOT NULL,
    "tagsJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastViewedAt" DATETIME
);

-- CreateTable
CREATE TABLE "GrammarExerciseSet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "titleFrench" TEXT NOT NULL,
    "instructionsFrench" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "focus" TEXT NOT NULL DEFAULT '',
    "questionsJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GrammarExerciseSet_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "GrammarLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyConversation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seriesKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "dailyKey" TEXT,
    "topic" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "titleFrench" TEXT NOT NULL,
    "settingFrench" TEXT NOT NULL,
    "objectiveFrench" TEXT NOT NULL,
    "conversationJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DailyConversationAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "answersJson" TEXT NOT NULL DEFAULT '{}',
    "currentTurn" INTEGER NOT NULL DEFAULT 0,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "completedAt" DATETIME,
    CONSTRAINT "DailyConversationAttempt_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "DailyConversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WritingSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "promptId" TEXT NOT NULL,
    "userText" TEXT NOT NULL,
    "wordCount" INTEGER NOT NULL,
    "estimatedCefr" TEXT NOT NULL,
    "estimatedNclc" INTEGER NOT NULL,
    "scoreGrammar" INTEGER NOT NULL,
    "scoreVocabulary" INTEGER NOT NULL,
    "scoreCoherence" INTEGER NOT NULL,
    "feedbackJson" TEXT NOT NULL,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WritingSubmission_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "WritingPrompt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SpeakingPrompt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT,
    "promptType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scenario" TEXT NOT NULL,
    "targetCefr" TEXT NOT NULL DEFAULT 'B2',
    "prepMinutes" INTEGER DEFAULT 1,
    "speakMinutes" REAL DEFAULT 3,
    "tipsJson" TEXT NOT NULL DEFAULT '[]',
    "generated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SpeakingPrompt_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SpeakingSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "promptId" TEXT,
    "kind" TEXT NOT NULL,
    "transcript" TEXT NOT NULL,
    "durationSec" INTEGER NOT NULL DEFAULT 0,
    "audioUrl" TEXT,
    "score" INTEGER NOT NULL DEFAULT 0,
    "estimatedCefr" TEXT NOT NULL DEFAULT 'B2',
    "wpm" INTEGER NOT NULL DEFAULT 0,
    "feedbackJson" TEXT NOT NULL,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SpeakingSubmission_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "SpeakingPrompt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "QuizAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "answersJson" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ReviewLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vocabularyId" TEXT NOT NULL,
    "grade" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DailyWordSet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dateKey" TEXT NOT NULL,
    "cefrLevel" TEXT NOT NULL,
    "theme" TEXT NOT NULL,
    "title" TEXT,
    "wordIdsJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "VocabularyPack" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "cefrLevel" TEXT NOT NULL,
    "focus" TEXT NOT NULL,
    "wordIdsJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PracticeSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "reference" TEXT,
    "grammarExerciseSetId" TEXT,
    "questionsJson" TEXT NOT NULL,
    "metaJson" TEXT,
    "status" TEXT NOT NULL DEFAULT 'in_progress',
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER NOT NULL DEFAULT 0,
    "durationSeconds" INTEGER,
    "completedAt" DATETIME,
    "searchText" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PracticeSession_grammarExerciseSetId_fkey" FOREIGN KEY ("grammarExerciseSetId") REFERENCES "GrammarExerciseSet" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PracticeAnswer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "answer" INTEGER NOT NULL,
    "correct" BOOLEAN NOT NULL,
    "responseText" TEXT,
    "revealed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PracticeAnswer_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PracticeSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VocabularyEssentialProgress" (
    "topicId" TEXT NOT NULL PRIMARY KEY,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastOpenedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "learnedAt" DATETIME,
    "lastScore" INTEGER,
    "lastQuestionCount" INTEGER,
    "lastPracticeAt" DATETIME
);

-- CreateTable
CREATE TABLE "StudySchedule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "track" TEXT NOT NULL,
    "currentLevel" TEXT NOT NULL,
    "targetLevel" TEXT NOT NULL,
    "planMode" TEXT NOT NULL,
    "hoursPerDay" REAL NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "examType" TEXT,
    "profileJson" TEXT NOT NULL,
    "summaryJson" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ScheduledActivityResource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "topicKey" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    CONSTRAINT "ScheduledActivityResource_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "StudySchedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ScheduledActivityAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requestId" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "activityJson" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT '',
    "generatedJson" TEXT NOT NULL DEFAULT '',
    "schemaVersion" INTEGER NOT NULL DEFAULT 0,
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

-- CreateTable
CREATE TABLE "ScheduleDay" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "weekNumber" INTEGER NOT NULL,
    "dayLabel" TEXT NOT NULL,
    "totalMinutes" INTEGER NOT NULL,
    "activitiesJson" TEXT NOT NULL,
    "themeLabel" TEXT,
    "isRestDay" BOOLEAN NOT NULL DEFAULT false,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" DATETIME,
    "notesJson" TEXT NOT NULL DEFAULT '{}',
    CONSTRAINT "ScheduleDay_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "StudySchedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StudyStreak" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastActiveDate" TEXT,
    "graceDaysUsed" INTEGER NOT NULL DEFAULT 0,
    "totalDaysStudied" INTEGER NOT NULL DEFAULT 0,
    "streakHistory" TEXT NOT NULL DEFAULT '[]',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "WritingDraft" (
    "promptId" TEXT NOT NULL PRIMARY KEY,
    "text" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "snapshotsJson" TEXT NOT NULL DEFAULT '[]',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WritingDraft_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "WritingPrompt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "WritingAIRequest" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "promptId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "resultJson" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WritingAIRequest_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "WritingPrompt" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NewsEdition" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dateKey" TEXT NOT NULL,
    "lastFetchedAt" DATETIME,
    "lastAttemptAt" DATETIME,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "NewsStory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourceKey" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publishedAt" DATETIME,
    "category" TEXT NOT NULL DEFAULT 'Actualité générale',
    "excerpt" TEXT NOT NULL DEFAULT '',
    "rawText" TEXT NOT NULL DEFAULT '',
    "audioUrl" TEXT,
    "imageUrl" TEXT,
    "videoUrl" TEXT,
    "durationSeconds" INTEGER,
    "timingSource" TEXT NOT NULL DEFAULT 'none',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "NewsEditionStory" (
    "editionId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    PRIMARY KEY ("editionId", "storyId"),
    CONSTRAINT "NewsEditionStory_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "NewsEdition" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "NewsEditionStory_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "NewsStory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NewsStudyPack" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "storyId" TEXT NOT NULL,
    "cefrLevel" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL DEFAULT 'v1',
    "contentJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NewsStudyPack_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "NewsStory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NewsSimplification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "storyId" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL DEFAULT 'v1',
    "contentText" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "NewsSimplification_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "NewsStory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "NewsDailyDigest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dateKey" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL DEFAULT 'v1',
    "contentText" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "NewsProgress" (
    "storyId" TEXT NOT NULL PRIMARY KEY,
    "lastOpenedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME,
    "answersJson" TEXT NOT NULL DEFAULT '{}',
    "quizScore" INTEGER,
    "quizTotal" INTEGER,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "NewsProgress_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "NewsStory" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GrammarLabLesson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "activeRevisionId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "GrammarLabRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "contentJson" TEXT NOT NULL,
    "metadataJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GrammarLabRevision_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "GrammarLabLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GrammarLabSession" (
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

-- CreateTable
CREATE TABLE "GenerationJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "owner" TEXT NOT NULL,
    "recipe" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "leaseToken" TEXT,
    "leaseUntil" DATETIME,
    "deadlineAt" DATETIME NOT NULL,
    "provider" TEXT NOT NULL,
    "telemetryJson" TEXT NOT NULL DEFAULT '{}',
    "queueRank" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "GenerationPart" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "outputJson" TEXT,
    "defectsJson" TEXT NOT NULL DEFAULT '[]',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "timingsJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GenerationPart_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "GenerationJob" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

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
CREATE UNIQUE INDEX "TextAnalysis_requestId_key" ON "TextAnalysis"("requestId");

-- CreateIndex
CREATE INDEX "TextAnalysis_createdAt_idx" ON "TextAnalysis"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TextAnalysisChunk_analysisId_position_key" ON "TextAnalysisChunk"("analysisId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "VocabularyItem_normalizedKey_key" ON "VocabularyItem"("normalizedKey");

-- CreateIndex
CREATE UNIQUE INDEX "VocabularyList_name_key" ON "VocabularyList"("name");

-- CreateIndex
CREATE INDEX "VocabularyListWord_wordId_idx" ON "VocabularyListWord"("wordId");

-- CreateIndex
CREATE INDEX "GrammarExerciseSet_lessonId_createdAt_idx" ON "GrammarExerciseSet"("lessonId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DailyConversation_dailyKey_key" ON "DailyConversation"("dailyKey");

-- CreateIndex
CREATE INDEX "DailyConversation_seriesKey_version_idx" ON "DailyConversation"("seriesKey", "version");

-- CreateIndex
CREATE INDEX "DailyConversation_createdAt_idx" ON "DailyConversation"("createdAt");

-- CreateIndex
CREATE INDEX "DailyConversation_category_createdAt_idx" ON "DailyConversation"("category", "createdAt");

-- CreateIndex
CREATE INDEX "DailyConversationAttempt_conversationId_startedAt_idx" ON "DailyConversationAttempt"("conversationId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DailyWordSet_dateKey_key" ON "DailyWordSet"("dateKey");

-- CreateIndex
CREATE INDEX "PracticeSession_kind_reference_createdAt_idx" ON "PracticeSession"("kind", "reference", "createdAt");

-- CreateIndex
CREATE INDEX "PracticeSession_grammarExerciseSetId_createdAt_idx" ON "PracticeSession"("grammarExerciseSetId", "createdAt");

-- CreateIndex
CREATE INDEX "PracticeSession_kind_reference_completedAt_idx" ON "PracticeSession"("kind", "reference", "completedAt");

-- CreateIndex
CREATE INDEX "PracticeSession_status_createdAt_idx" ON "PracticeSession"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PracticeSession_score_idx" ON "PracticeSession"("score");

-- CreateIndex
CREATE UNIQUE INDEX "PracticeAnswer_sessionId_questionId_key" ON "PracticeAnswer"("sessionId", "questionId");

-- CreateIndex
CREATE INDEX "StudySchedule_active_createdAt_idx" ON "StudySchedule"("active", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledActivityResource_scheduleId_topicKey_key" ON "ScheduledActivityResource"("scheduleId", "topicKey");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledActivityAttempt_requestId_key" ON "ScheduledActivityAttempt"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledActivityAttempt_writingPromptId_key" ON "ScheduledActivityAttempt"("writingPromptId");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledActivityAttempt_practiceSessionId_key" ON "ScheduledActivityAttempt"("practiceSessionId");

-- CreateIndex
CREATE INDEX "ScheduledActivityAttempt_scheduleId_activityId_createdAt_idx" ON "ScheduledActivityAttempt"("scheduleId", "activityId", "createdAt");

-- CreateIndex
CREATE INDEX "WeakPoint_status_dueKey_idx" ON "WeakPoint"("status", "dueKey");

-- CreateIndex
CREATE UNIQUE INDEX "WeakPoint_skill_key_key" ON "WeakPoint"("skill", "key");

-- CreateIndex
CREATE INDEX "AtelierPlay_skill_createdAt_idx" ON "AtelierPlay"("skill", "createdAt");

-- CreateIndex
CREATE INDEX "AtelierPlay_scheduleId_activityId_idx" ON "AtelierPlay"("scheduleId", "activityId");

-- CreateIndex
CREATE INDEX "ScheduleDay_scheduleId_dateKey_idx" ON "ScheduleDay"("scheduleId", "dateKey");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduleDay_scheduleId_dateKey_key" ON "ScheduleDay"("scheduleId", "dateKey");

-- CreateIndex
CREATE UNIQUE INDEX "WritingAssistVersion_requestId_key" ON "WritingAssistVersion"("requestId");

-- CreateIndex
CREATE INDEX "WritingAssistVersion_promptId_action_createdAt_idx" ON "WritingAssistVersion"("promptId", "action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "NewsEdition_dateKey_key" ON "NewsEdition"("dateKey");

-- CreateIndex
CREATE UNIQUE INDEX "NewsStory_sourceUrl_key" ON "NewsStory"("sourceUrl");

-- CreateIndex
CREATE INDEX "NewsStory_publishedAt_idx" ON "NewsStory"("publishedAt");

-- CreateIndex
CREATE INDEX "NewsStory_category_publishedAt_idx" ON "NewsStory"("category", "publishedAt");

-- CreateIndex
CREATE INDEX "NewsEditionStory_editionId_position_idx" ON "NewsEditionStory"("editionId", "position");

-- CreateIndex
CREATE INDEX "NewsStudyPack_storyId_cefrLevel_idx" ON "NewsStudyPack"("storyId", "cefrLevel");

-- CreateIndex
CREATE UNIQUE INDEX "NewsStudyPack_storyId_cefrLevel_promptVersion_key" ON "NewsStudyPack"("storyId", "cefrLevel", "promptVersion");

-- CreateIndex
CREATE UNIQUE INDEX "NewsSimplification_storyId_key" ON "NewsSimplification"("storyId");

-- CreateIndex
CREATE INDEX "NewsSimplification_sourceHash_idx" ON "NewsSimplification"("sourceHash");

-- CreateIndex
CREATE UNIQUE INDEX "NewsDailyDigest_dateKey_key" ON "NewsDailyDigest"("dateKey");

-- CreateIndex
CREATE INDEX "NewsDailyDigest_sourceHash_idx" ON "NewsDailyDigest"("sourceHash");

-- CreateIndex
CREATE UNIQUE INDEX "GrammarLabRevision_lessonId_number_key" ON "GrammarLabRevision"("lessonId", "number");

-- CreateIndex
CREATE INDEX "GrammarLabSession_revisionId_mode_updatedAt_idx" ON "GrammarLabSession"("revisionId", "mode", "updatedAt");

-- CreateIndex
CREATE INDEX "GenerationJob_owner_createdAt_idx" ON "GenerationJob"("owner", "createdAt");

-- CreateIndex
CREATE INDEX "GenerationJob_status_createdAt_idx" ON "GenerationJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "GenerationJob_status_leaseUntil_idx" ON "GenerationJob"("status", "leaseUntil");

-- CreateIndex
CREATE INDEX "GenerationJob_status_deadlineAt_idx" ON "GenerationJob"("status", "deadlineAt");

-- CreateIndex
CREATE INDEX "GenerationPart_jobId_status_idx" ON "GenerationPart"("jobId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GenerationPart_jobId_key_key" ON "GenerationPart"("jobId", "key");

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

