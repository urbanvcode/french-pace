import type { OpenQuestion, OpenQuestionId } from "./types";

// Everything an official source hasn't settled. Listed, never guessed: each value tied to one of
// these keeps what the app already did, and a test fails if a value and its question drift apart.
export const openQuestions: Record<OpenQuestionId, OpenQuestion> = {
  "tcf-expression-low-bands": {
    id: "tcf-expression-low-bands",
    finding:
      "TCF /20 level bands at the bottom. The app gives A1 for 1 to 3 and A2 for 4 to 5. France Compétences gives A1 for 1 and A2 for 2 to 5, on its TCF tout public and TCF IRN records. Neither record covers TCF Canada. The bands from 6 up agree.",
    today: "The app keeps A1 for 1 to 3 and A2 for 4 to 5.",
    needs:
      "France Éducation international's « Grilles de niveaux du TCF » PDF, which needs a file download.",
  },
  "tcf-comprehension-a1-floor": {
    id: "tcf-comprehension-a1-floor",
    finding:
      "Exactly 100 on a TCF comprehension score. France Éducation international says the scale runs from 100 to 699. France Compétences gives 0 to 100 as A1 not reached and 101 to 199 as A1, for TCF tout public. The same record misprints C1 as « 500 à 499 ». The other bands, 200 to 699, agree.",
    today: "The app gives A1 from 100.",
    needs: "The same « Grilles de niveaux du TCF » PDF.",
  },
  "tcf-level-grid": {
    id: "tcf-level-grid",
    finding:
      "The rest of the TCF level bands: 200 to 699, and 6 to 20 on the /20 scale. They match France Compétences' TCF tout public record, except that it misprints C1 as « 500 à 499 ». France Éducation international says TCF Canada results use these levels, but the pages read give no numbers for TCF Canada itself.",
    today: "The app keeps these bands.",
    needs: "The same « Grilles de niveaux du TCF » PDF.",
  },
  "tcf-listening-split": {
    id: "tcf-listening-split",
    finding:
      "How many of the 39 TCF listening questions are of each type. France Éducation international's examples confirm the types and their order (four spoken propositions for an image, then spoken question with spoken answers, then a recording with written answers) but not the counts.",
    today:
      "The app uses 4 propositions, 6 spoken answers, 10 conversations and 19 reports.",
    needs: "The Manuel du Candidat TCF PDF, which needs a file download.",
  },
  "tcf-reading-split": {
    id: "tcf-reading-split",
    finding:
      "How many of the 39 TCF reading questions use each kind of document. The official page lists kinds of document and says difficulty rises, without counts.",
    today:
      "The app uses about 25% everyday documents, 30% professional, 45% press.",
    needs: "The Manuel du Candidat TCF PDF, which needs a file download.",
  },
  "tcf-reply-times": {
    id: "tcf-reply-times",
    finding:
      "The TCF's seconds before and after each recording. The official page states one play and that the question comes after the recording, and gives no seconds.",
    today: "The app uses 5 and 10, 0 and 15, or 10 and 15 seconds, by type.",
    needs: "The Manuel du Candidat TCF PDF, which needs a file download.",
  },
  "tef-listening-split": {
    id: "tef-listening-split",
    finding:
      "How questions 5 to 20 of TEF listening divide. The official samples group announcements, answering-machine messages and street interviews together, with their timings, and give no split. The app has no separate answering-machine type, though it shares the announcements' timing.",
    today:
      "The app uses 8 announcements (5 to 12) then 8 street interviews (13 to 20).",
    needs: "An official full paper or a statement from Le français des affaires.",
  },
  "tef-listening-21-30": {
    id: "tef-listening-21-30",
    finding:
      "TEF listening questions 21 to 30. The official samples show three kinds: radio chronicles (one question, 10 and 15 seconds), interviews (two questions, 20 and 30 seconds) and reports (two questions, 10 and 15 seconds), with no split. The app makes all ten into five two-question « reportage » units at 20 and 30 seconds, which is the interview timing.",
    today: "The app keeps its five two-question units at 20 and 30 seconds.",
    needs:
      "A decision for 13.5 on modelling the three kinds, and an official split if one exists.",
  },
  "level-spread": {
    id: "level-spread",
    finding:
      "How many questions sit at each level. France Éducation international says only that TCF difficulty rises through the test. Le français des affaires' pages read so far don't state a spread.",
    today:
      "Full exams spread questions evenly across A1 to C2, in rising order. It's the app's choice.",
    needs: "Nothing, unless an owner publishes a spread. 13.5 relies on this.",
  },
  "express-entry-tef-column": {
    id: "express-entry-tef-column",
    finding:
      "TEF scores on Express Entry. IRCC tells Express Entry applicants to use the certificate's « Équivalence ancien score » column, because the /699 column isn't compatible with its profile. Its Express Entry grid is on that older scale. IRCC's other pages and Le français des affaires use /699, as the app does.",
    today:
      "The app shows NCLC from /699. The level is meant to be the same, but the number an Express Entry applicant types is different.",
    needs:
      "A decision: should TEF results say this? It's wording, and depends on what the learner is applying for.",
  },
  "unconfirmed-format-news": {
    id: "unconfirmed-format-news",
    finding:
      "Prep sites claim 2026 format changes: TCF adaptive listening, a new TCF writing rubric, a TEF listening update. Neither owner's pages read here say so. The only 2026 change France Éducation international states is that re-marking of expression is suspended from 1 September 2026, with a return planned for autumn 2027. The TEF sample papers date from 2024.",
    today: "Nothing changed for these claims, and none is stored as a value.",
    needs:
      "Check again before the final exam stage. The Manuel du Candidat TCF may also settle it for the TCF.",
  },
};
