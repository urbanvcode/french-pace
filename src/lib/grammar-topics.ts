// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type GrammarCategory = "temps" | "modes" | "verbes" | "pronoms" | "accords" | "phrases";

export type GrammarType =
  | "tense"
  | "mood"
  | "verb"
  | "pronoun"
  | "structure"
  | "determiner"
  | "agreement"
  | "preposition"
  | "other";

export type CEFRLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type GrammarTopic = {
  id: string;
  category: GrammarCategory;
  type: GrammarType;
  level: CEFRLevel;
  title: string;
  concept: string;
  description: string;
};

export const GRAMMAR_CATEGORIES = [
  {
    id: "temps" as const,
    title: "Temps et chronologie",
    shortTitle: "Temps",
    description: "Situer une action dans le temps et raconter avec précision.",
  },
  {
    id: "modes" as const,
    title: "Modes et intentions",
    shortTitle: "Modes",
    description: "Exprimer un fait, un souhait, un doute, un ordre ou une hypothèse.",
  },
  {
    id: "verbes" as const,
    title: "Verbes et construction",
    shortTitle: "Verbes",
    description: "Former les verbes et choisir leurs compléments.",
  },
  {
    id: "pronoms" as const,
    title: "Pronoms",
    shortTitle: "Pronoms",
    description: "Remplacer les noms et placer plusieurs pronoms correctement.",
  },
  {
    id: "accords" as const,
    title: "Accords et déterminants",
    shortTitle: "Accords",
    description: "Accorder noms, adjectifs, articles et participes passés.",
  },
  {
    id: "phrases" as const,
    title: "Construire les phrases",
    shortTitle: "Phrases",
    description: "Poser une question, nier, relier les idées et organiser la phrase.",
  },
] as const;

export const GRAMMAR_TOPICS: GrammarTopic[] = [
  // ─────────────────────────────────────────────────────────────
  // 1. TEMPS ET CHRONOLOGIE (Tenses)
  // ─────────────────────────────────────────────────────────────
  {
    id: "present",
    category: "temps",
    type: "tense",
    level: "A1",
    title: "Le présent de l’indicatif",
    concept: "Le présent de l’indicatif : valeurs et terminaisons",
    description: "Parler des habitudes, des vérités générales et des faits actuels.",
  },
  {
    id: "futur-proche",
    category: "temps",
    type: "tense",
    level: "A1",
    title: "Le futur proche",
    concept: "Le futur proche avec aller + infinitif",
    description: "Annoncer une intention immédiate ou un événement imminent.",
  },
  {
    id: "recent-past",
    category: "temps",
    type: "tense",
    level: "A1",
    title: "Le passé récent",
    concept: "Le passé récent avec venir de + infinitif",
    description: "Exprimer une action qui vient tout juste de se produire.",
  },
  {
    id: "present-continu",
    category: "temps",
    type: "tense",
    level: "A1",
    title: "Être en train de + infinitif",
    concept: "L'aspect progressif avec être en train de",
    description: "Insister sur une action en cours d'accomplissement au moment présent.",
  },
  {
    id: "passe-compose",
    category: "temps",
    type: "tense",
    level: "A2",
    title: "Le passé composé",
    concept: "Le passé composé : auxiliaires avoir et être, participe passé",
    description: "Raconter des actions ponctuelles, successives et délimitées dans le passé.",
  },
  {
    id: "imparfait",
    category: "temps",
    type: "tense",
    level: "A2",
    title: "L’imparfait de l'indicatif",
    concept: "La formation et les usages de l’imparfait",
    description: "Décrire le décor, les souvenirs, les habitudes et les états passés.",
  },
  {
    id: "futur-simple",
    category: "temps",
    type: "tense",
    level: "A2",
    title: "Le futur simple",
    concept: "La formation du futur simple et ses emplois",
    description: "Exprimer des projets d'avenir, des prévisions et des promesses.",
  },
  {
    id: "futur-proche-vs-simple",
    category: "temps",
    type: "tense",
    level: "A2",
    title: "Futur proche ou futur simple ?",
    concept: "La nuance entre intention immédiate et prévision à terme",
    description: "Choisir le futur approprié selon le degré de certitude et la distance temporelle.",
  },
  {
    id: "passe-compose-imparfait",
    category: "temps",
    type: "tense",
    level: "B1",
    title: "Passé composé ou imparfait ?",
    concept: "L'alternance passé composé et imparfait dans le récit",
    description: "Articuler l'arrière-plan descriptif (imparfait) et les événements du premier plan (passé composé).",
  },
  {
    id: "plus-que-parfait",
    category: "temps",
    type: "tense",
    level: "B1",
    title: "Le plus-que-parfait",
    concept: "La formation et l'antériorité du plus-que-parfait",
    description: "Exprimer une action accomplie avant un autre repère dans le passé.",
  },
  {
    id: "futur-anterieur",
    category: "temps",
    type: "tense",
    level: "B1",
    title: "Le futur antérieur",
    concept: "La formation et l'antériorité du futur antérieur",
    description: "Indiquer une action future accomplie avant une autre ou exprimer une probabilité.",
  },
  {
    id: "passe-simple",
    category: "temps",
    type: "tense",
    level: "B2",
    title: "Le passé simple",
    concept: "Reconnaître et comprendre le passé simple",
    description: "Identifier les formes régulières et irrégulières du passé simple dans la presse et la littérature.",
  },
  {
    id: "passe-anterieur",
    category: "temps",
    type: "tense",
    level: "B2",
    title: "Le passé antérieur",
    concept: "Le passé antérieur après dès que, aussitôt que, quand",
    description: "Exprimer l'antériorité immédiate par rapport à une action au passé simple.",
  },
  {
    id: "past-tenses-narrative",
    category: "temps",
    type: "tense",
    level: "B2",
    title: "Les temps du récit littéraire",
    concept: "Le système temporel narratif : imparfait, passé simple, plus-que-parfait",
    description: "Maîtriser la cohérence temporelle globale d'un récit complexe.",
  },
  {
    id: "sequence-tenses",
    category: "temps",
    type: "tense",
    level: "C1",
    title: "La concordance des temps",
    concept: "La concordance des temps à l'indicatif dans la phrase complexe",
    description: "Respecter la simultanéité, l'antériorité et la postériorité dans les subordonnées.",
  },
  {
    id: "valeurs-stylistiques-temps",
    category: "temps",
    type: "tense",
    level: "C1",
    title: "Les valeurs stylistiques des temps",
    concept: "Présent de narration, imparfait de rupture et futur de politesse",
    description: "Exploiter les effets de style et de dynamisme créés par le choix des temps.",
  },
  {
    id: "nuances-temporelles-avancees",
    category: "temps",
    type: "tense",
    level: "C2",
    title: "L'imparfait d'atténuation et hypocoristique",
    concept: "Les emplois modaux et stylistiques de l'imparfait en français soutenu",
    description: "Saisir les nuances de politesse extrême, de prélude ludique et d'atténuation.",
  },

  // ─────────────────────────────────────────────────────────────
  // 2. MODES ET INTENTIONS (Subjonctif, Conditionnel, Impératif, Si)
  // ─────────────────────────────────────────────────────────────
  {
    id: "imperatif",
    category: "modes",
    type: "mood",
    level: "A2",
    title: "L’impératif présent",
    concept: "L’impératif affirmatif et négatif : formation et emploi",
    description: "Donner un ordre, un conseil, une consigne ou une interdiction.",
  },
  {
    id: "imperatif-pronoms",
    category: "modes",
    type: "mood",
    level: "A2",
    title: "L’impératif avec pronoms compléments",
    concept: "La place du pronom à l'impératif affirmatif et négatif",
    description: "Distinguer « donne-le-moi » de « ne me le donne pas ».",
  },
  {
    id: "conditionnel-present",
    category: "modes",
    type: "mood",
    level: "B1",
    title: "Le conditionnel présent",
    concept: "La politesse, le souhait et le conseil au conditionnel",
    description: "Formuler une demande polie (je voudrais), un désir ou une suggestion.",
  },
  {
    id: "si-hypotheses-1-2",
    category: "modes",
    type: "mood",
    level: "B1",
    title: "Les phrases avec « si » : potentiel et irréel du présent",
    concept: "Si + présent / futur et Si + imparfait / conditionnel",
    description: "Exprimer une hypothèse réalisable ou imaginaire dans le présent.",
  },
  {
    id: "subjunctive-introduction",
    category: "modes",
    type: "mood",
    level: "B1",
    title: "Introduction au subjonctif présent",
    concept: "Le subjonctif après la nécessité (il faut que) et la volonté (vouloir que)",
    description: "Former le subjonctif régulier et maîtriser ses déclencheurs les plus fréquents.",
  },
  {
    id: "subjonctif-present",
    category: "modes",
    type: "mood",
    level: "B2",
    title: "Le subjonctif présent complet",
    concept: "Les verbes irréguliers et déclencheurs de sentiment, doute et jugement",
    description: "Employer le subjonctif avec avoir, être, faire, pouvoir, savoir, aller et vouloir.",
  },
  {
    id: "conditional-past",
    category: "modes",
    type: "mood",
    level: "B2",
    title: "Le conditionnel passé",
    concept: "Formation du conditionnel passé : regret et reproche",
    description: "Exprimer un regret (j'aurais dû), un reproche ou une information non confirmée.",
  },
  {
    id: "conditional-si-past",
    category: "modes",
    type: "mood",
    level: "B2",
    title: "L'irréel du passé avec « si »",
    concept: "Si + plus-que-parfait et conditionnel passé",
    description: "Évoquer ce qui aurait pu se passer différemment dans le passé.",
  },
  {
    id: "subjunctive-past",
    category: "modes",
    type: "mood",
    level: "B2",
    title: "Le subjonctif passé",
    concept: "La formation de l'auxiliaire au subjonctif + participe passé",
    description: "Exprimer l'antériorité dans une proposition dépendante du subjonctif.",
  },
  {
    id: "subjunctive-indicative",
    category: "modes",
    type: "mood",
    level: "B2",
    title: "Indicatif ou subjonctif ?",
    concept: "Le choix du mode après penser que, espérer que, douter que",
    description: "Distinguer certitude (indicatif) et incertitude/négation (subjonctif).",
  },
  {
    id: "concessive-moods",
    category: "modes",
    type: "mood",
    level: "C1",
    title: "Le subjonctif dans les subordonnées de concession",
    concept: "Le subjonctif après bien que, quoique, pourvu que, avant que",
    description: "Nuancer un argument en introduisant une concession formelle.",
  },
  {
    id: "concordance-moods",
    category: "modes",
    type: "mood",
    level: "C1",
    title: "La concordance des modes",
    concept: "L'articulation logique de l'indicatif, du conditionnel et du subjonctif",
    description: "Maintenir une structure modale rigoureuse dans les raisonnements complexes.",
  },
  {
    id: "conditionnel-journalistique",
    category: "modes",
    type: "mood",
    level: "C1",
    title: "Le conditionnel d'information et de rumeur",
    concept: "La distanciation journalistique par le conditionnel",
    description: "Rapporter des allégations et faits non avérés avec neutralité.",
  },
  {
    id: "complex-conditional",
    category: "modes",
    type: "mood",
    level: "C2",
    title: "Les hypothèses mixtes",
    concept: "Croiser condition passée et conséquence présente (Si + PQP / Cond. Présent)",
    description: "Rendre compte de situations hypothétiques intriquées dans le temps.",
  },
  {
    id: "subjunctive-literary",
    category: "modes",
    type: "mood",
    level: "C2",
    title: "Le subjonctif imparfait et plus-que-parfait",
    concept: "Reconnaître et interpréter le subjonctif littéraire dans les textes classiques",
    description: "Comprendre les formes en -âss-, -îss-, -ût et leurs équivalents contemporains.",
  },

  // ─────────────────────────────────────────────────────────────
  // 3. VERBES ET CONSTRUCTION (Conjugaison, Voix, Formes)
  // ─────────────────────────────────────────────────────────────
  {
    id: "regular-verbs",
    category: "verbes",
    type: "verb",
    level: "A1",
    title: "Les verbes réguliers en -er au présent",
    concept: "Le radical et les terminaisons -e, -es, -e, -ons, -ez, -ent",
    description: "Conjuguer avec aisance les verbes du premier groupe au présent.",
  },
  {
    id: "etre-avoir-present",
    category: "verbes",
    type: "verb",
    level: "A1",
    title: "Être et avoir au présent",
    concept: "Les deux verbes piliers de la langue française",
    description: "Maîtriser les formes irrégulières et les expressions courantes (avoir faim, être prêt).",
  },
  {
    id: "present-ir-re",
    category: "verbes",
    type: "verb",
    level: "A1",
    title: "Les verbes en -ir et -re au présent",
    concept: "Les 2e et 3e groupes réguliers (finir, attendre, prendre)",
    description: "Repérer les radicaux et appliquer les terminaisons sans hésitation.",
  },
  {
    id: "irregular-verbs",
    category: "verbes",
    type: "verb",
    level: "A2",
    title: "Aller, faire, pouvoir et vouloir",
    concept: "Les verbes irréguliers à haute fréquence",
    description: "Automatiser les conjugaisons indispensables aux conversations courantes.",
  },
  {
    id: "reflexive-verbs",
    category: "verbes",
    type: "verb",
    level: "A2",
    title: "Les verbes pronominaux",
    concept: "Les pronoms réfléchis (me, te, se, nous, vous, se) au présent et au passé",
    description: "Décrire les actions quotidiennes et accorder avec l'auxiliaire être.",
  },
  {
    id: "infinitive-after-verbs",
    category: "verbes",
    type: "verb",
    level: "A2",
    title: "Deux verbes qui se suivent (verbe + infinitif)",
    concept: "La construction verbe conjugué + verbe à l'infinitif",
    description: "Utiliser aimer, devoir, pouvoir, savoir, vouloir avec un second verbe.",
  },
  {
    id: "auxiliaries",
    category: "verbes",
    type: "verb",
    level: "B1",
    title: "Choisir avoir ou être aux temps composés",
    concept: "Les verbes de mouvement, les cas pronominaux et les verbes à double auxiliaire",
    description: "Savoir quand monter, descendre, sortir, rentrer prennent avoir ou être.",
  },
  {
    id: "passive-present",
    category: "verbes",
    type: "verb",
    level: "B1",
    title: "La voix passive",
    concept: "La transformation passive avec être + participe passé + par",
    description: "Mettre en valeur le patient de l'action dans le journalisme et l'écrit.",
  },
  {
    id: "gerund",
    category: "verbes",
    type: "verb",
    level: "B1",
    title: "Le gérondif (en + participe présent)",
    concept: "La simultanéité, la manière et la condition au gérondif",
    description: "Relier deux actions faites par le même sujet (en marchant, en travaillant).",
  },
  {
    id: "present-participle",
    category: "verbes",
    type: "verb",
    level: "B1",
    title: "Le participe présent",
    concept: "La formation en -ant et la valeur de subordonnée relative",
    description: "Remplacer « qui + verbe » dans un style formel ou administratif.",
  },
  {
    id: "prepositions-verbs",
    category: "verbes",
    type: "preposition",
    level: "B2",
    title: "Les prépositions après les verbes (à / de)",
    concept: "Le choix de la préposition à, de ou sans préposition devant l'infinitif",
    description: "Mémoriser décider de, commencer à, refuser de, inviter à sans calquer sur sa langue maternelle.",
  },
  {
    id: "pronominaux-sens-passif",
    category: "verbes",
    type: "verb",
    level: "B2",
    title: "Les verbes pronominaux à sens passif ou réciproque",
    concept: "Les structures « se vendre », « se comprendre » et les réciproques",
    description: "Employer les tournures naturelles comme « cela ne se fait pas ».",
  },
  {
    id: "periphrases-verbales",
    category: "verbes",
    type: "verb",
    level: "C1",
    title: "Les périphrases verbales d'aspect",
    concept: "Exprimer le début, la progression ou la fin d'une action",
    description: "Maniement de se mettre à, ne cesser de, manquer de, faillir + infinitif.",
  },
  {
    id: "verbes-defectifs-rares",
    category: "verbes",
    type: "verb",
    level: "C2",
    title: "Les verbes défectifs et formes rares",
    concept: "Conjugaison et particularités de gésir, choir, clore, ouïr",
    description: "Comprendre et employer les verbes à conjugaison incomplète dans la langue soignée.",
  },

  // ─────────────────────────────────────────────────────────────
  // 4. PRONOMS (Compléments, Relatifs, Démonstratifs, Possessifs)
  // ─────────────────────────────────────────────────────────────
  {
    id: "subject-pronouns",
    category: "pronoms",
    type: "pronoun",
    level: "A1",
    title: "Les pronoms sujets et toniques",
    concept: "Distinguer je/moi, tu/toi, il/lui, ils/eux",
    description: "Renforcer le sujet et employer les pronoms après une préposition (avec moi, pour lui).",
  },
  {
    id: "cod-coi",
    category: "pronoms",
    type: "pronoun",
    level: "A2",
    title: "Les pronoms COD et COI",
    concept: "Le, la, les (directs) vs lui, leur (indirects)",
    description: "Remplacer les personnes et les objets et placer le pronom avant le verbe conjugué.",
  },
  {
    id: "pronoun-on",
    category: "pronoms",
    type: "pronoun",
    level: "A2",
    title: "Les emplois du pronom « on »",
    concept: "On = nous (familier) vs On = les gens / quelqu'un (indéfini)",
    description: "Accorder le verbe au singulier et comprendre les accords d'adjectif contextuels.",
  },
  {
    id: "relative-pronouns-simple",
    category: "pronoms",
    type: "pronoun",
    level: "A2",
    title: "Les pronoms relatifs simples : qui, que, où",
    concept: "Relier deux phrases selon le rôle de sujet, complément direct ou lieu/temps",
    description: "Éviter les répétitions sans alourdir la phrase.",
  },
  {
    id: "demonstrative-pronouns",
    category: "pronoms",
    type: "pronoun",
    level: "A2",
    title: "Les pronoms démonstratifs",
    concept: "Celui, celle, ceux, celles, ceci et cela",
    description: "Désigner une entité déjà mentionnée sans répéter le nom.",
  },
  {
    id: "possessive-pronouns",
    category: "pronoms",
    type: "pronoun",
    level: "A2",
    title: "Les pronoms possessifs",
    concept: "Le mien, la tienne, les nôtres, le leur",
    description: "Exprimer l'appartenance en remplaçant le groupe nominal complet.",
  },
  {
    id: "y-en",
    category: "pronoms",
    type: "pronoun",
    level: "B1",
    title: "Les pronoms adverbiaux Y et EN",
    concept: "Y (lieu, complément en à) et EN (quantité, complément en de)",
    description: "Remplacer « J'y vais », « J'en veux » et placer le pronom correctement.",
  },
  {
    id: "relative-pronoun-dont",
    category: "pronoms",
    type: "pronoun",
    level: "B1",
    title: "Le pronom relatif DONT",
    concept: "Remplacer un complément précédé de de (avoir besoin de, parler de)",
    description: "Maîtriser ce pronom redouté des apprenants et éviter le double pronom.",
  },
  {
    id: "pronoms-relatifs-neutres",
    category: "pronoms",
    type: "pronoun",
    level: "B1",
    title: "Ce qui, ce que, ce dont",
    concept: "Les pronoms relatifs sans antécédent déterminé",
    description: "Résumer une idée complète (« Ce qui m'intéresse, c'est... »).",
  },
  {
    id: "double-pronouns",
    category: "pronoms",
    type: "pronoun",
    level: "B2",
    title: "L’ordre de deux pronoms compléments",
    concept: "La grille d'ordre des pronoms : me te se nous vous devant le la les devant lui leur devant y devant en",
    description: "Construire sans hésitation « il me l'a donné », « elle leur en parle ».",
  },
  {
    id: "relative-clauses-complex",
    category: "pronoms",
    type: "pronoun",
    level: "B2",
    title: "Les pronoms relatifs composés",
    concept: "Lequel, laquelle, auxquels, desquelles après préposition",
    description: "Accorder le pronom relatif avec précision après avec, pour, à côté de, grâce à.",
  },
  {
    id: "indefinite-pronouns",
    category: "pronoms",
    type: "pronoun",
    level: "B2",
    title: "Les pronoms indéfinis",
    concept: "Chacun, aucun, personne, rien, plusieurs, quiconque",
    description: "Exprimer une quantité indéfinie ou une généralité avec accord correct.",
  },
  {
    id: "pronom-le-neutre",
    category: "pronoms",
    type: "pronoun",
    level: "C1",
    title: "Le pronom neutre « le » de rappel",
    concept: "Reprendre une proposition entière ou un attribut par le pronom le invariable",
    description: "« Je le sais », « Si vous l'êtes », maîtriser le style soigné.",
  },
  {
    id: "dislocation-pronoms",
    category: "pronoms",
    type: "pronoun",
    level: "C2",
    title: "La dislocation et reprise pronominale",
    concept: "L'emphase stylistique à l'écrit et à l'oral",
    description: "Structurer les phrases avec reprise ou annonce pronominale sans alourdissement.",
  },

  // ─────────────────────────────────────────────────────────────
  // 5. ACCORDS ET DÉTERMINANTS (Articles, Adjectifs, Participes)
  // ─────────────────────────────────────────────────────────────
  {
    id: "articles",
    category: "accords",
    type: "determiner",
    level: "A1",
    title: "Les articles définis, indéfinis et contractés",
    concept: "Le, la, les, un, une, des, au, aux, du, des",
    description: "Choisir le déterminant approprié et contracter avec les prépositions à et de.",
  },
  {
    id: "gender-nouns",
    category: "accords",
    type: "determiner",
    level: "A1",
    title: "Le genre et le pluriel des noms",
    concept: "Les terminaisons prévisibles en -e, -tion, -ment, -age et le pluriel en -s / -x",
    description: "Repérer les régularités du genre et former le pluriel.",
  },
  {
    id: "possessive-determiners",
    category: "accords",
    type: "determiner",
    level: "A1",
    title: "Les adjectifs possessifs",
    concept: "Mon, ma, mes, ton, ta, tes, son, sa, ses, notre, votre, leur",
    description: "Accorder avec le nom possédé et appliquer la règle mon/ton/son devant voyelle.",
  },
  {
    id: "demonstrative-determiners",
    category: "accords",
    type: "determiner",
    level: "A1",
    title: "Les adjectifs démonstratifs",
    concept: "Ce, cet, cette et ces",
    description: "Désigner avec le bon accord et utiliser « cet » devant voyelle ou h muet.",
  },
  {
    id: "adjective-agreement",
    category: "accords",
    type: "agreement",
    level: "A1",
    title: "L’accord des adjectifs qualificatifs",
    concept: "L'accord en genre (féminin en -e) et en nombre (pluriel en -s)",
    description: "Accorder les adjectifs courants et maîtriser les irréguliers (beau, nouveau, vieux).",
  },
  {
    id: "adjective-position",
    category: "accords",
    type: "agreement",
    level: "A1",
    title: "La place des adjectifs",
    concept: "Les adjectifs courts avant le nom (BANGS) et descriptifs après",
    description: "Savoir placer beau, bon, grand, petit, jeune avant le nom.",
  },
  {
    id: "partitive-articles",
    category: "accords",
    type: "determiner",
    level: "A2",
    title: "Les articles partitifs",
    concept: "Du, de la, de l' et la transformation en « de » à la forme négative",
    description: "Parler des aliments, des quantités continues et appliquer la négation.",
  },
  {
    id: "quantifiers",
    category: "accords",
    type: "determiner",
    level: "A2",
    title: "Les déterminants et expressions de quantité",
    concept: "Beaucoup de, peu de, assez de, trop de, un kilo de",
    description: "Utiliser la préposition « de » sans article après les adverbes de quantité.",
  },
  {
    id: "adjectifs-couleurs",
    category: "accords",
    type: "agreement",
    level: "A2",
    title: "L’accord des adjectifs de couleur",
    concept: "Les adjectifs simples (vert, vert/verte) vs noms employés comme couleurs (marron, orange)",
    description: "Savoir quels adjectifs de couleur restent invariables.",
  },
  {
    id: "past-participle-agreement",
    category: "accords",
    type: "agreement",
    level: "B1",
    title: "L’accord du participe passé avec avoir et être",
    concept: "L'accord avec le sujet (être) et avec le COD placé avant (avoir)",
    description: "Identifier la place du complément d'objet direct pour accorder sans faute.",
  },
  {
    id: "adjectifs-changement-sens",
    category: "accords",
    type: "agreement",
    level: "B2",
    title: "La place de l’adjectif et le changement de sens",
    concept: "La différence entre sens propre (après) et figuré (avant)",
    description: "Distinguer un grand homme d'un homme grand, une pauvre femme d'une femme pauvre.",
  },
  {
    id: "participle-agreement-reflexive",
    category: "accords",
    type: "agreement",
    level: "B2",
    title: "L'accord du participe passé des verbes pronominaux",
    concept: "L'analyse du pronom réfléchi comme COD ou COI",
    description: "Comprendre pourquoi on écrit « ils se sont lavés » mais « ils se sont lavé les mains ».",
  },
  {
    id: "participle-adjective",
    category: "accords",
    type: "agreement",
    level: "B2",
    title: "Participe présent ou adjectif verbal ?",
    concept: "Différences d'accord et d'orthographe (-ant vs -ent, -quant vs -cant)",
    description: "Identifier la nature du mot pour décider d'accorder ou de laisser invariable.",
  },
  {
    id: "accord-tout",
    category: "accords",
    type: "determiner",
    level: "B2",
    title: "L'accord de tout, tous, toute, toutes",
    concept: "Les fonctions de tout : déterminant, pronom ou adverbe d'intensité",
    description: "Maîtriser l'accord délicat de tout adverbe devant consonne ou voyelle.",
  },
  {
    id: "participle-infinitive-advanced",
    category: "accords",
    type: "agreement",
    level: "C1",
    title: "Le participe passé suivi d'un infinitif",
    concept: "L'accord avec le sujet de l'infinitif (les acteurs que j'ai vus jouer vs la pièce que j'ai vu jouer)",
    description: "Résoudre la règle classique avec voir, entendre, faire, laisser.",
  },
  {
    id: "accord-sujets-coordonnes",
    category: "accords",
    type: "agreement",
    level: "C1",
    title: "L'accord du verbe avec des sujets collectifs ou complexes",
    concept: "La plupart de, une foule de, nombre de : accord singulier ou pluriel",
    description: "Choisir l'accord grammatical ou par le sens en français soigné.",
  },
  {
    id: "adjectifs-composes-avances",
    category: "accords",
    type: "agreement",
    level: "C2",
    title: "L'accord des adjectifs composés et invariables",
    concept: "Court-vêtu, nouveau-né, bleu clair, sous-jacent",
    description: "Appliquer les règles d'accord des adjectifs formés de plusieurs éléments.",
  },

  // ─────────────────────────────────────────────────────────────
  // 6. CONSTRUIRE LES PHRASES (Structure, Négation, Connecteurs)
  // ─────────────────────────────────────────────────────────────
  {
    id: "negation",
    category: "phrases",
    type: "structure",
    level: "A1",
    title: "La négation élémentaire : ne... pas",
    concept: "Encadrer le verbe avec ne et pas",
    description: "Nier une action simple et élider le ne devant voyelle (n').",
  },
  {
    id: "questions",
    category: "phrases",
    type: "structure",
    level: "A1",
    title: "Poser une question : intonation et est-ce que",
    concept: "Les 2 registres de question les plus courants",
    description: "Formuler des questions totales et partielles avec où, quand, comment, pourquoi.",
  },
  {
    id: "cest-il-est",
    category: "phrases",
    type: "structure",
    level: "A1",
    title: "C’est ou il est ?",
    concept: "La distinction essentielle entre c'est (présentation) et il est (qualification)",
    description: "Présenter une personne, identifier un métier ou décrire un objet sans confusion.",
  },
  {
    id: "il-y-a",
    category: "phrases",
    type: "structure",
    level: "A1",
    title: "Il y a et les présentatifs",
    concept: "Affirmer l'existence avec il y a et son passé (il y avait, il y a eu)",
    description: "Décrire un lieu ou situer un élément dans l'espace.",
  },
  {
    id: "prepositions-place",
    category: "phrases",
    type: "preposition",
    level: "A2",
    title: "Les prépositions de lieu géographiques",
    concept: "À, en, au, aux pour les villes, pays féminins et masculins",
    description: "Choisir naturellement entre en France, au Canada, aux États-Unis, à Paris.",
  },
  {
    id: "comparatives",
    category: "phrases",
    type: "structure",
    level: "A2",
    title: "La comparaison : plus, moins, aussi... que",
    concept: "Comparer les adjectifs, adverbes, noms et verbes",
    description: "Maîtriser les comparatifs réguliers et les irréguliers (meilleur, mieux).",
  },
  {
    id: "superlative",
    category: "phrases",
    type: "structure",
    level: "A2",
    title: "Le superlatif",
    concept: "Le plus, la moins, le meilleur, le pire",
    description: "Exprimer le degré extrême au sein d'un groupe.",
  },
  {
    id: "complex-negation-a2",
    category: "phrases",
    type: "structure",
    level: "A2",
    title: "La négation nuancée : jamais, plus, rien, personne",
    concept: "Ne... jamais, ne... plus, ne... rien, ne... personne",
    description: "Substituer pas par des négations précises et les placer aux temps composés.",
  },
  {
    id: "questions-inversion",
    category: "phrases",
    type: "structure",
    level: "A2",
    title: "L'inversion du sujet dans la question",
    concept: "L'ordre verbe-sujet dans le registre formel ou écrit",
    description: "Maîtriser le t euphonique (« a-t-il ») et l'inversion avec pronom.",
  },
  {
    id: "connectors-cause-consequence",
    category: "phrases",
    type: "other",
    level: "B1",
    title: "Exprimer la cause et la conséquence",
    concept: "Parce que, puisque, grâce à, à cause de vs donc, alors, si bien que",
    description: "Structurer une explication logique et nuancer entre cause positive ou négative.",
  },
  {
    id: "opposition-concession",
    category: "phrases",
    type: "other",
    level: "B1",
    title: "Exprimer l’opposition et la concession",
    concept: "Mais, pourtant, cependant vs bien que, quoique (+ subjonctif)",
    description: "Opposer deux faits ou concéder un argument avant de défendre son point de vue.",
  },
  {
    id: "purpose",
    category: "phrases",
    type: "other",
    level: "B1",
    title: "Exprimer le but et l'intention",
    concept: "Pour, afin de (+ infinitif) vs pour que, afin que (+ subjonctif)",
    description: "Choisir la structure adaptée selon que les sujets sont identiques ou différents.",
  },
  {
    id: "indirect-speech",
    category: "phrases",
    type: "structure",
    level: "B1",
    title: "Le discours indirect au présent",
    concept: "Rapporter des propos avec dire que, demander si, ordonner de",
    description: "Transformer les pronoms et la ponctuation du discours direct au discours indirect.",
  },
  {
    id: "reported-speech-past",
    category: "phrases",
    type: "structure",
    level: "B2",
    title: "Le discours indirect au passé",
    concept: "La concordance des temps et modification des marqueurs temporels",
    description: "Appliquer présent → imparfait, passé composé → plus-que-parfait, futur → conditionnel.",
  },
  {
    id: "mise-en-relief",
    category: "phrases",
    type: "structure",
    level: "B2",
    title: "La mise en relief (C'est... qui / que)",
    concept: "Les structures emphatiques pour focaliser l'attention",
    description: "Donner du relief à ses arguments : « C'est cette décision qui a tout changé ».",
  },
  {
    id: "nominalization",
    category: "phrases",
    type: "structure",
    level: "B2",
    title: "La nominalisation",
    concept: "Transformer une proposition verbale en groupe nominal",
    description: "Adopter le style synthétique de la presse et des rapports formels.",
  },
  {
    id: "restriction-ne-que",
    category: "phrases",
    type: "structure",
    level: "B2",
    title: "La restriction : ne... que",
    concept: "Exprimer « seulement » avec la structure restrictive ne... que",
    description: "Placer « que » directement devant l'élément sur lequel porte la restriction.",
  },
  {
    id: "inversion-formal",
    category: "phrases",
    type: "structure",
    level: "C1",
    title: "L’inversion après certains adverbes initiaux",
    concept: "L'inversion du sujet après peut-être, sans doute, à peine, aussi",
    description: "Maîtriser les tournures soutenues : « Peut-être a-t-il raison », « À peine fut-il entré ».",
  },
  {
    id: "ne-expletif",
    category: "phrases",
    type: "structure",
    level: "C1",
    title: "Le « ne » explétif",
    concept: "Le ne sans pas après craindre que, avant que, à moins que",
    description: "Reconnaître et employer cette marque d'élégance du français soutenu.",
  },
  {
    id: "connecteurs-argumentatifs-c1",
    category: "phrases",
    type: "other",
    level: "C1",
    title: "L'articulation du discours académique",
    concept: "D'une part... d'autre part, en l'occurrence, nonobstant, de surcroît",
    description: "Structurer un essai ou un mémoire avec des transitions riches et variées.",
  },
  {
    id: "stylistic-inversion",
    category: "phrases",
    type: "structure",
    level: "C2",
    title: "L’inversion stylistique et l'ellipse",
    concept: "L'inversion du sujet dans le récit et l'ellipse expressive",
    description: "Donner du souffle, du rythme et de la solennité à l'écrit littéraire.",
  },
  {
    id: "variations-registres",
    category: "phrases",
    type: "structure",
    level: "C2",
    title: "La syntaxe comparée selon les registres",
    concept: "Français soutenu, standard, familier et oral spontané",
    description: "Maîtriser le passage d'un registre à un autre sans rupture de ton.",
  },
];

export const CATEGORY_TYPES: Record<GrammarCategory, GrammarType[]> = {
  temps: ["tense"],
  modes: ["mood"],
  verbes: ["verb"],
  pronoms: ["pronoun"],
  accords: ["agreement", "determiner"],
  phrases: ["structure", "preposition", "other"],
};

export function getCategoryFromLessonType(lessonType: string): GrammarCategory {
  if (lessonType === "tense") return "temps";
  if (lessonType === "mood") return "modes";
  if (lessonType === "verb") return "verbes";
  if (lessonType === "pronoun") return "pronoms";
  if (lessonType === "agreement" || lessonType === "determiner") return "accords";
  return "phrases";
}

export function getCategoryMeta(category: GrammarCategory) {
  return GRAMMAR_CATEGORIES.find(c => c.id === category) ?? GRAMMAR_CATEGORIES[0];
}

export function normalizeTopicText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
}

export function inferGrammarClassification(query: string, currentLevel?: string): {
  didYouMean: string;
  cleanTitle: string;
  concept: string;
  level: CEFRLevel;
  levelRationale: string;
  category: GrammarCategory;
  categoryTitle: string;
  lessonType: GrammarType;
  scopeSummary: string;
} {
  const norm = normalizeTopicText(query.trim());
  let category: GrammarCategory = "phrases";
  let lessonType: GrammarType = "structure";
  const validLevels: CEFRLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
  let level: CEFRLevel = validLevels.includes(currentLevel as CEFRLevel) ? (currentLevel as CEFRLevel) : "B1";
  let rationale = "Ce niveau correspond à l'usage autonome de cette structure en contexte communicatif.";

  // Category & lessonType inference
  if (/subjonctif|conditionnel|imperatif|hypothese|souhait|doute|souhaiter|craindre/.test(norm)) {
    category = "modes";
    lessonType = "mood";
  } else if (/present|imparfait|futur|passe compose|plus-que-parfait|passe simple|temps du recit|chronologie|concordance/.test(norm)) {
    category = "temps";
    lessonType = "tense";
  } else if (/pronom|cod|coi|relatif|dont|lequel|auquel|duquel|en et y|pronom y|pronom en/.test(norm)) {
    category = "pronoms";
    lessonType = "pronoun";
  } else if (/accord|participe passe|feminin|pluriel|adjectif|determinant|article|tout|meme/.test(norm)) {
    category = "accords";
    lessonType = /article|determinant/.test(norm) ? "determiner" : "agreement";
  } else if (/verbe|conjug|auxiliaire|infinitif|gerondif|pronominal|voix passive|passif/.test(norm)) {
    category = "verbes";
    lessonType = "verb";
  } else if (/preposition|de lieu|de temps/.test(norm)) {
    category = "phrases";
    lessonType = "preposition";
  } else {
    category = "phrases";
    lessonType = "structure";
  }

  // Level inference based on pedagogical difficulty
  if (/subjonctif imparfait|subjonctif plus-que-parfait|inversion stylistique|ellipse|registre/.test(norm)) {
    level = "C2";
    rationale = "Structure littéraire ou hautement stylistique propre au niveau C2.";
  } else if (/passe simple|ne expletif|inversion|concession soutenue|nonobstant|discours indirect complexe/.test(norm)) {
    level = "C1";
    rationale = "Tournure soutenue ou académique essentielle pour la nuance au niveau C1.";
  } else if (/conditionnel passe|plus-que-parfait|double pronom|restriction|ne que|gerondif|participe present|cause et consequence/.test(norm)) {
    level = "B2";
    rationale = "Notion avancée de niveau B2 pour argumenter, nuancer et structurer des énoncés complexes.";
  } else if (/subjonctif|conditionnel|imparfait.*passe compose|passe compose.*imparfait|futur simple|pronoms relatifs|dont|y et en|pronom en|pronom y/.test(norm)) {
    level = "B1";
    rationale = "Point clé du seuil B1 permettant d'exprimer des nuances, des sentiments et de relier des propositions.";
  } else if (/imparfait|passe compose|futur proche|imperatif|pronom cod|pronom coi|negation|comparatif|superlatif/.test(norm)) {
    level = "A2";
    rationale = "Compétence élémentaire de niveau A2 indispensable pour raconter au passé et décrire.";
  } else if (/present|article|genre|nombre|adjectif|etre|avoir|aller|faire/.test(norm)) {
    level = "A1";
    rationale = "Base fondamentale du niveau A1 pour débuter la construction de phrases simples.";
  }

  // Formatting cleanTitle
  let cleanTitle = query.trim();
  cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);

  const categoryTitle = GRAMMAR_CATEGORIES.find(c => c.id === category)?.title || "Grammaire";
  const didYouMean = `Vouliez-vous dire : « ${cleanTitle} » (${categoryTitle}) ?`;
  const concept = `Étude et application pratique de : ${query.trim()}`;
  const scopeSummary = `Cette leçon couvrira la règle fondamentale, la formule d'usage, des exemples contextualisés et des exercices ciblés au niveau ${level}.`;

  return {
    didYouMean,
    cleanTitle,
    concept,
    level,
    levelRationale: rationale,
    category,
    categoryTitle,
    lessonType,
    scopeSummary,
  };
}
