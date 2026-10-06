# FrenchPrep: TCF/TEF Canada (A1–C2) Learning Suite
## Complete Architecture & Implementation Plan

> **Goal:** Help language learners advance from their current level through **B2 (NCLC 7 for Canadian Permanent Residency)** and up to **C2 mastery** using authentic French media (RFI, YouTube, podcasts, audio uploads).
>
> **Core Pillars:**
> 1. **Compréhension Orale & Écrite**: Audio playback synced with segmented transcript, interactive word/expression hover translations, color-coded connecteurs logiques, and TCF/TEF Canada MCQs with distractor traps explained.
> 2. **Vocabulary & Connectors Retention**: In-app Spaced Repetition (SRS) flashcards with one-click export to Anki (.apkg / CSV).
> 3. **Expression Écrite**: Audio-linked debate prompts + official TCF/TEF Canada writing simulator (Tâche 1, 2, and 3) graded by AI against official Canadian NCLC & CEFR rubrics.
> 4. **Multi-Model AI Flexibility**: Direct API connection for Google Gemini (Google AI Studio Free Tier), Claude, and OpenAI, plus a zero-API-key manual copy-paste fallback.

---

## 1. System Architecture

```mermaid
flowchart TD
    subgraph Ingestion ["1. Media & Text Ingestion"]
        RFI["RFI / News Article URL (e.g. rfi.my/D3L5)"]
        YT["YouTube French Video URL"]
        AUDIO["Audio Upload (MP3, M4A, WAV)"]
        PASTE["Direct French Transcript / Article Paste"]
    end

    subgraph Backend ["2. Next.js App Router & AI Processing"]
        EXTRACT["Media Extractor (RFI Scraper / yt-dlp / Audio processor)"]
        ROUTER["Multi-Provider AI Router (Gemini Free / Claude / OpenAI / Manual)"]
        PROMPTS["TCF/TEF B2-C2 Analysis & Rubric Engines"]
        EXTRACT --> ROUTER
        PASTE --> ROUTER
        ROUTER --> PROMPTS
    end

    subgraph Database ["3. Local Persistence (SQLite + Prisma)"]
        LESSONS["Lessons & Timestamped Sentences"]
        VOCAB["Vocabulary & Connectors Repository"]
        SRS["Spaced Repetition Flashcard States (SM-2)"]
        WRITING["Writing Submissions & Diagnostic Scores"]
    end

    subgraph Frontend ["4. Next.js Interactive Learning UI"]
        PLAYER["Audio Player (Speed control, Seeking, Looping)"]
        TRANSCRIPT["Interactive Synced Transcript"]
        HOVER["Instant Hover/Click Lexical Popover"]
        CONNECTORS["Connecteurs Logiques Analysis & Highlighter"]
        QUIZ["TCF/TEF MCQs & Distractor Breakdown"]
        FLASHCARDS["In-App SRS Flashcards & Anki Exporter"]
        WRITER["TCF/TEF Canada Writing Lab (AI Criteria Grader)"]
    end

    Ingestion --> Backend
    PROMPTS --> Database
    Database --> Frontend
```

---

## 2. Tech Stack & Environment

| Component | Technology | Rationale |
|---|---|---|
| **Framework** | Next.js 14/15 (App Router, TypeScript) | Unified API routes, server components, and responsive modern client UI. |
| **Styling** | Tailwind CSS + Lucide React | Fast, clean, dark/light theme support, responsive for desktop and tablet study. |
| **Database** | SQLite via Prisma ORM | Zero-configuration local database (`prisma/dev.db`), reliable persistence, easy schema migrations. |
| **AI Providers** | Google Gemini SDK (`@google/genai`), Anthropic (`@anthropic-ai/sdk`), OpenAI (`openai`) | Flexible multi-model support: use Gemini AI Studio free tier, Claude 3.5 Sonnet, or OpenAI. |
| **Media Parsing** | Cheerio (RFI scraping) + `yt-dlp` / transcript fetchers | Direct extraction of audio streams (MP3/m3u8) and article transcripts. |
| **Spaced Repetition** | SM-2 Algorithm (SuperMemo-2) | Built-in flashcard intervals (Again, Hard, Good, Easy) + Anki CSV export. |

---

## 3. Database Schema (`prisma/schema.prisma`)

```prisma
datasource db {
  provider = "sqlite"
  url      = "file:./dev.db"
}

generator client {
  provider = "prisma-client-js"
}

model Lesson {
  id              String         @id @default(cuid())
  title           String
  sourceUrl       String?
  sourceType      String         // 'rfi' | 'youtube' | 'upload' | 'text'
  audioUrl        String?        // Local path (/uploads/audio/...) or remote stream
  rawText         String
  cefrLevel       String         @default("B2") // A1, A2, B1, B2, C1, C2
  durationSeconds Int?
  createdAt       DateTime       @default(now())
  updatedAt       DateTime       @updatedAt

  sentences       Sentence[]
  vocabularies    VocabularyItem[]
  connectors      LessonConnector[]
  quizQuestions   QuizQuestion[]
  writingPrompts  WritingPrompt[]
}

model Sentence {
  id              String   @id @default(cuid())
  lessonId        String
  lesson          Lesson   @relation(fields: [lessonId], references: [id], onDelete: Cascade)
  orderIndex      Int
  frenchText      String
  englishText     String
  startTimeMs     Int?
  endTimeMs       Int?
}

model VocabularyItem {
  id              String    @id @default(cuid())
  lessonId        String?
  lesson          Lesson?   @relation(fields: [lessonId], references: [id], onDelete: SetNull)
  french          String
  english         String
  partOfSpeech    String?   // 'nom', 'verbe', 'adjectif', 'adverbe', 'locution'
  cefrLevel       String    @default("B2")
  contextSentence String?
  notes           String?

  // Spaced Repetition (SM-2)
  repetitions     Int       @default(0)
  intervalDays    Int       @default(0)
  easeFactor      Float     @default(2.5)
  nextReviewDate  DateTime  @default(now())
  lastReviewedAt  DateTime?

  createdAt       DateTime  @default(now())
}

model LessonConnector {
  id              String   @id @default(cuid())
  lessonId        String
  lesson          Lesson   @relation(fields: [lessonId], references: [id], onDelete: Cascade)
  connector       String   // e.g., 'en revanche', 'toutefois', 'puisque'
  category        String   // 'cause', 'consequence', 'opposition', 'concession', 'condition', 'but'
  explanation     String   // Why and how it's used in this context
  register        String   @default("courant") // 'familier', 'courant', 'soutenu'
}

model QuizQuestion {
  id              String   @id @default(cuid())
  lessonId        String
  lesson          Lesson   @relation(fields: [lessonId], references: [id], onDelete: Cascade)
  questionFrench  String
  questionEnglish String?
  optionA         String
  optionB         String
  optionC         String
  optionD         String
  correctOption   String   // 'A' | 'B' | 'C' | 'D'
  targetSkill     String   // 'main_idea', 'detail', 'inference', 'tone_opinion'
  cefrLevel       String   @default("B2")
  explanation     String   // Detailed rationale for the correct answer
  distractorNotes String   // JSON or text explaining why each wrong answer is a trap
}

model WritingPrompt {
  id              String              @id @default(cuid())
  lessonId        String?
  lesson          Lesson?             @relation(fields: [lessonId], references: [id], onDelete: SetNull)
  promptType      String              // 'audio_linked' | 'tcf_task1' | 'tcf_task2' | 'tcf_task3'
  title           String
  instructions    String
  suggestedWords  Int                 @default(150)
  targetCefr      String              @default("B2")
  submissions     WritingSubmission[]
}

model WritingSubmission {
  id              String        @id @default(cuid())
  promptId        String
  prompt          WritingPrompt @relation(fields: [promptId], references: [id], onDelete: Cascade)
  userText        String
  wordCount       Int
  estimatedCefr   String        // 'A2', 'B1', 'B2', 'C1', 'C2'
  estimatedNclc   Int           // 4 to 10+
  scoreGrammar    Int           // 1 to 100
  scoreVocabulary Int           // 1 to 100
  scoreCoherence  Int           // 1 to 100
  feedbackJson    String        // Corrections, connector audit, improvement tips
  submittedAt     DateTime      @default(now())
}
```

---

## 4. Key Functional Modules

### 4.1 Media & Content Ingestion
- **RFI Ingestion (`lib/ingestion/rfi.ts`)**:
  - Fetches the HTML of an RFI article (e.g. `https://rfi.my/D3L5` or `https://francaisfacile.rfi.fr/...`).
  - Uses Cheerio to extract the MP3 audio stream URL, title, publication date, introduction, and the full transcript.
- **YouTube Ingestion (`lib/ingestion/youtube.ts`)**:
  - Handles YouTube URLs (French news channels like HugoDécrypte, innerFrench, TV5Monde).
  - Fetches available French subtitles/transcripts; falls back to `yt-dlp` audio download + AI audio transcription.
- **Audio File Upload (`lib/ingestion/audio-uploader.ts`)**:
  - Allows uploading local `.mp3`, `.wav`, or `.m4a` files.
  - Sends audio to Gemini's native audio API for precise transcription with timestamps when no text is provided.
- **Raw Text Input**:
  - For pasting French news articles, transcript segments, or exam reading passages directly.

### 4.2 Pedagogical AI Engine (`lib/ai/prompts.ts`)
- **TCF/TEF Lesson Analyzer**:
  - Breaks down the French text into numbered sentences.
  - Provides natural, idiomatic English translation for each sentence.
  - Extracts key vocabulary tagged by CEFR level (`A1` to `C2`), grammatical category, and contextual meaning.
  - Detects all **connecteurs logiques** and categorizes them (opposition, concession, cause, conséquence, condition, addition), with usage notes.
  - Generates 3 to 5 TCF/TEF Canada-style MCQs with:
    - 4 realistic options (A, B, C, D).
    - Explanation of the correct option with a direct quote from the transcript.
    - Diagnostic analysis of each distractor (e.g., "False friend trap", "Contradicts audio statement", "Overly generalized").
- **Writing Evaluator (TCF/TEF Canada Rubric)**:
  - Evaluates user submissions based on official test criteria:
    - Respect of topic and word count constraints.
    - Rhetorical organization & variety of logical connectors (essential for B2/NCLC 7).
    - Syntactic complexity (subjonctif, conditionnel, relative clauses, passive voice).
    - Lexical precision (register, collocations, idiomatic expressions).
    - Diagnostic report: Estimated CEFR level, Canadian NCLC band (e.g. NCLC 7/8), line-by-line grammar corrections, and rewrite suggestions.

### 4.3 Study Desk & Interactive UI
- **Audio & Transcript Sync**:
  - Waveform / standard audio player with playback speed controls (0.75x, 0.85x, 1x, 1.25x).
  - Click any sentence to jump the audio directly to that timestamp.
  - Sentence repetition button to drill challenging listening sections.
- **Hover / Click Popover**:
  - Hover or click on any word or expression to see its English definition, part of speech, and CEFR level badge.
  - "+ Add to Flashcards" one-click button.
- **Connecteurs Logiques Bar**:
  - Toggle color-coded highlighting of logical connectors in the text:
    - 🔵 Blue: Cause (*car, puisque, étant donné que, grâce à, en raison de*)
    - 🟢 Green: Conséquence (*donc, par conséquent, ainsi, c'est pourquoi*)
    - 🟠 Orange: Opposition / Concession (*en revanche, néanmoins, toutefois, bien que, cependant*)
    - 🟣 Purple: Addition / Condition (*d'ailleurs, de plus, à condition que, en supposant que*)
  - Displays a summary table of connectors used in the article and how to use them in writing/speaking.

### 4.4 In-App SRS Flashcards & Anki Export
- **Spaced Repetition Review**:
  - Clean card flip interface (French front $\rightarrow$ English definition, context sentence, part of speech, CEFR level).
  - Grading buttons: *Again (<10m)*, *Hard (1d)*, *Good (3d)*, *Easy (7d)* following the SM-2 algorithm.
- **Anki Exporter**:
  - One-click export to Anki-compatible `.csv` or `.apkg` with tags (`TCF_Canada`, `CEFR_B2`, `Connecteurs`).

### 4.5 TCF/TEF Canada Writing Lab
- **Mode 1: Audio-Linked Essay**: Write a 120-180 word persuasive stance on the topic of the current audio lesson, actively utilizing its connectors and vocabulary.
- **Mode 2: Official TCF/TEF Tasks**:
  - **Tâche 1 (A1-B1)**: Factual message or notice (60-120 words).
  - **Tâche 2 (A2-B2)**: Narrative of an experience or event (120-150 words).
  - **Tâche 3 (B2-C1-C2)**: Dual-viewpoint synthesis and opinion defense (120-180 words).
- Real-time word counter and connector detector.
- Instant AI evaluation with Canadian NCLC level estimate.

---

## 5. Directory Structure

```
e:\Generation\french-prep/
├── IMPLEMENTATION_PLAN.md      # This detailed architecture plan
├── AGENT_PROMPT.md             # Direct prompt for any coding agent
├── README.md                   # Human-readable project overview
├── prisma/
│   ├── schema.prisma           # SQLite database schema
│   └── dev.db                  # Local SQLite database file
├── public/
│   └── uploads/
│       └── audio/              # Uploaded or downloaded audio files
├── src/
│   ├── app/
│   │   ├── layout.tsx          # Root layout with navbar and theme provider
│   │   ├── page.tsx            # Dashboard: Recent lessons, stats, quick import
│   │   ├── import/page.tsx     # Ingest URL, audio file, or text
│   │   ├── study/[id]/page.tsx # Study Desk: Audio player, transcript, quiz
│   │   ├── flashcards/page.tsx # In-app SRS review and Anki export
│   │   ├── writing/page.tsx    # TCF/TEF Canada Writing Lab & evaluation
│   │   └── api/
│   │       ├── ingest/route.ts # Endpoint for RFI/YouTube scraping
│   │       ├── analyze/route.ts# AI analysis router (Gemini/Claude/OpenAI)
│   │       ├── writing/route.ts# AI writing evaluation router
│   │       └── anki/route.ts   # Anki CSV/deck export
│   ├── components/
│   │   ├── Navbar.tsx
│   │   ├── study/
│   │   │   ├── AudioPlayer.tsx
│   │   │   ├── TranscriptViewer.tsx
│   │   │   ├── WordPopover.tsx
│   │   │   └── ConnectorLegend.tsx
│   │   ├── quiz/
│   │   │   ├── QuizPlayer.tsx
│   │   │   └── DistractorModal.tsx
│   │   ├── flashcards/
│   │   │   └── SrsCard.tsx
│   │   └── writing/
│   │       ├── WritingEditor.tsx
│   │       └── ScoreFeedbackCard.tsx
│   ├── lib/
│   │   ├── db.ts               # Prisma client singleton
│   │   ├── ai/
│   │   │   ├── client.ts       # Unified LLM caller (Gemini / Claude / OpenAI)
│   │   │   ├── prompts.ts      # TCF/TEF B2-C2 prompt templates
│   │   │   └── srs.ts          # SM-2 interval calculator
│   │   └── ingestion/
│   │       ├── rfi.ts          # RFI audio and transcript scraper
│   │       └── youtube.ts      # YouTube transcript extractor
├── package.json
├── tsconfig.json
├── tailwind.config.ts
└── .env.local                  # API keys (GEMINI_API_KEY, etc.)
```

---

## 6. Phased Build Roadmap

- **Phase 1: Project Setup & Ingestion Pipeline**
  - Initialize Next.js project with Tailwind CSS and Prisma SQLite.
  - Build the RFI scraper (`rfi.ts`) and direct audio uploader.
- **Phase 2: Multi-Model AI Analysis Engine**
  - Set up Gemini AI Studio Free API client with fallback to Claude / OpenAI.
  - Implement JSON structured output for transcript sentences, vocabulary, connectors, and MCQs.
  - Provide a "Manual Prompt Copy & JSON Paste" mode for zero-API-key usage.
- **Phase 3: Interactive Study Desk**
  - Audio player with speed controls and time-seeking.
  - Interactive transcript with hover popovers (translations + grammar notes).
  - Connecteurs logiques color-coding bar.
  - TCF/TEF Canada MCQ quiz with distractor explanations.
- **Phase 4: Spaced Repetition (SRS) & Anki Export**
  - Save words/connectors to the local SQLite database.
  - In-app card review using SM-2 algorithm.
  - One-click Anki CSV download.
- **Phase 5: TCF/TEF Canada Writing Lab**
  - Audio-linked prompt and official TCF Tâche 1/2/3 modes.
  - AI evaluation against Canadian NCLC / CEFR B2-C2 rubrics.
