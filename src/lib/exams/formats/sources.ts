// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Source, SourceId } from "./types";

const CHECKED_ON = "2026-11-07";
const IRCC = "Immigration, Refugees and Citizenship Canada";
const FEI = "France Éducation international";
const CCI = "Le français des affaires, CCI Paris Île-de-France";
const FRANCE_COMPETENCES = "France Compétences";

export const sources: Record<SourceId, Source> = {
  "ircc-language-test": {
    publisher: IRCC,
    title: "Home care worker pilots: language test (TEF and TCF NCLC tables)",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/caregivers/home-care-worker-immigration-pilots/child-care-home-support/eligibility/language-test.html",
    publishedDate: "2025-03-21",
    checkedOn: CHECKED_ON,
  },
  "ircc-pgwp-language": {
    publisher: IRCC,
    title: "Post-graduation work permit: language results (TEF and TCF NCLC tables)",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/after-graduation/eligibility/language-results.html",
    publishedDate: "2026-05-27",
    checkedOn: CHECKED_ON,
  },
  "ircc-express-entry": {
    publisher: IRCC,
    title: "Express Entry: language test results",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/language-test.html",
    publishedDate: "2026-10-16",
    checkedOn: CHECKED_ON,
  },
  "fei-tcf-canada": {
    publisher: FEI,
    title: "TCF - Canada (format, tasks, word counts)",
    url: "https://www.france-education-international.fr/test/tcf-canada",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "fei-tcf-grid": {
    publisher: FEI,
    title: "Grilles de niveaux du TCF (PDF, copy in fp-work/13.1-data)",
    url: "https://www.france-education-international.fr/document/grilleniveauxtcf",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "fei-tcf-results": {
    publisher: FEI,
    title: "Comprendre mes résultats au TCF",
    url: "https://www.france-education-international.fr/article/comprendre-mes-resultats-au-tcf",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "fei-tcf-evaluation": {
    publisher: FEI,
    title: "Évaluation des épreuves du TCF (score scale)",
    url: "https://www.france-education-international.fr/article/evaluation-epreuves-tcf",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "fei-tcf-examples": {
    publisher: FEI,
    title: "Exemples d'épreuves du TCF",
    url: "https://www.france-education-international.fr/test/exemples-epreuves-tcf",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "francecompetences-rs6460": {
    publisher: FRANCE_COMPETENCES,
    title: "RS6460, TCF tout public: score and /20 level bands (TCF TP, not TCF Canada)",
    url: "https://www.francecompetences.fr/recherche/rs/6460/",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "francecompetences-rs6643": {
    publisher: FRANCE_COMPETENCES,
    title: "RS6643, TCF IRN: /20 level bands (TCF IRN, not TCF Canada)",
    url: "https://www.francecompetences.fr/recherche/rs/6643/",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "cci-tef-canada": {
    publisher: CCI,
    title: "TEF Canada (format, sections, word minimums)",
    url: "https://www.lefrancaisdesaffaires.fr/tests-diplomes/test-evaluation-francais-tef/tef-canada/",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "cci-tef-results": {
    publisher: CCI,
    title: "TEF Canada: résultats (score from 0 to 699, NCLC from 1 to 12)",
    url: "https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/resultats/",
    publishedDate: null,
    checkedOn: CHECKED_ON,
  },
  "cci-tef-nclc": {
    publisher: CCI,
    title: "Correspondance Score TEF - Niveau NCLC (PDF)",
    url: "https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/correspondance-tef-nclc.pdf",
    publishedDate: "2024-10",
    checkedOn: CHECKED_ON,
  },
  "cci-tef-cecr": {
    publisher: CCI,
    title: "Correspondance Score TEF - Niveau CECR (PDF)",
    url: "https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/09/correspondance-tef-cecr.pdf",
    publishedDate: "2024-09",
    checkedOn: CHECKED_ON,
  },
  "cci-tef-samples-reading": {
    publisher: CCI,
    title: "Exemples de questions TEF, compréhension écrite (PDF)",
    url: "https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuves-ce.pdf",
    publishedDate: "2024-10",
    checkedOn: CHECKED_ON,
  },
  "cci-tef-samples-listening": {
    publisher: CCI,
    title: "Exemples de questions TEF, compréhension orale (PDF)",
    url: "https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuves-co.pdf",
    publishedDate: "2024-10",
    checkedOn: CHECKED_ON,
  },
  "cci-tef-samples-writing": {
    publisher: CCI,
    title: "Exemples de sujets TEF, expression écrite (PDF)",
    url: "https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuve-ee.pdf",
    publishedDate: "2024-10",
    checkedOn: CHECKED_ON,
  },
  "cci-tef-samples-speaking": {
    publisher: CCI,
    title: "Exemples de sujets TEF, expression orale (PDF)",
    url: "https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuve-eo.pdf",
    publishedDate: "2024-10",
    checkedOn: CHECKED_ON,
  },
};
