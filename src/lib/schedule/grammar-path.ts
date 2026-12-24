// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { GRAMMAR_TOPICS } from "../grammar-topics";

/**
 * The order grammar is met in (24 Dec 2026). The catalogue's own order gave six days in a row to literary tenses
 * and never reached « bien que », « y », « dont » or reported speech. What helps to explain, argue and report
 * comes first; what one only reads comes last, once, to be recognised.
 */
const FIRST = [
  "passe-compose-imparfait", "connectors-cause-consequence", "opposition-concession", "y-en", "indirect-speech", "conditionnel-present",
  "purpose", "si-hypotheses-1-2", "relative-pronoun-dont", "plus-que-parfait", "subjunctive-introduction", "pronoms-relatifs-neutres",
  "gerund", "reported-speech-past", "double-pronouns", "mise-en-relief", "subjonctif-present", "conditional-past", "relative-clauses-complex",
  "conditional-si-past", "subjunctive-indicative", "nominalization", "passive-present", "restriction-ne-que", "futur-anterieur",
  "prepositions-verbs", "indefinite-pronouns", "auxiliaries", "past-participle-agreement", "subjunctive-past", "present-participle",
];
export const RECOGNISE_ONLY = ["passe-simple", "passe-anterieur", "past-tenses-narrative", "subjunctive-literary"];
const place = new Map(FIRST.map((id, index) => [id, index]));
const rank = (id: string) => (RECOGNISE_ONLY.includes(id) ? 2000 : (place.get(id) ?? 1000));
/** Topics in the order they are met; those with no place of their own keep the catalogue's, between the two. */
export const GRAMMAR_PATH = GRAMMAR_TOPICS.map((topic, index) => ({ topic, index })).sort((a, b) => rank(a.topic.id) - rank(b.topic.id) || a.index - b.index).map(({ topic }) => topic);
/** Found, used, corrected; a tense one only reads is met once. */
export const stepsOf = (topicId: string) => (RECOGNISE_ONLY.includes(topicId) ? 1 : 3);
