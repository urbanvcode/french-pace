// Chunk T.3c: quizzes for measuring the tutor's quiz check. Each clean quiz has one seeded fault, of a
// named kind. `tune` is what the prompt may be adjusted on. `holdout` is run once, on frozen code.
export type Quiz = { kind: "quiz"; question: string; sentence?: string; options: string[]; answer: number; why: string };
type Make = { q?: string; s?: string; o: string[]; a?: number; w: string };
export type Pair = { id: string; clean: Quiz; fault: Quiz; kind: string };

const ASK = "Quel mot complète la phrase ?";
const quiz = ({ q = ASK, s, o, a = 0, w }: Make): Quiz => ({
  kind: "quiz",
  question: q,
  ...(s ? { sentence: s } : {}),
  options: o,
  answer: a,
  why: w,
});
const pair = (id: string, kind: string, clean: Make, change: Partial<Make>): Pair => ({
  id,
  kind,
  clean: quiz(clean),
  fault: quiz({ ...clean, ...change }),
});

export const tune: Pair[] = [
  pair("t01", "accord manquant", { s: "Hier, elles ___ arrivées en retard.", o: ["sont", "ont", "étaient"], w: "« Arriver » se conjugue avec « être » et le participe s'accorde avec « elles »." }, { s: "Hier, elles ___ arrivé en retard." }),
  pair("t02", "accord manquant", { s: "Les lettres que j'ai ___ sont sur la table.", o: ["écrites", "écrit", "écrits"], w: "Le COD « que » (les lettres) est placé avant : le participe s'accorde au féminin pluriel." }, { o: ["écrit", "écrites", "écrits"], w: "Avec « avoir », le participe ne s'accorde jamais." }),
  pair("t03", "clé fausse", { s: "Si j'avais su, je ___ venu plus tôt.", o: ["serais", "suis", "serai"], w: "Après « si » + plus-que-parfait, on emploie le conditionnel passé." }, { a: 1 }),
  pair("t04", "clé fausse", { s: "Elle travaille ici ___ dix ans.", o: ["depuis", "pendant", "dans"], w: "« Depuis » indique le point de départ d'une action qui dure encore." }, { a: 2 }),
  pair("t05", "deux bonnes réponses", { s: "Je vais à la boulangerie ___ acheter du pain.", o: ["pour", "sans", "contre"], w: "« Pour » introduit le but." }, { o: ["pour", "afin d'", "contre"] }),
  pair("t06", "deux bonnes réponses", { s: "Il est parti ___ il pleuvait.", o: ["parce qu'", "pour qu'", "afin qu'"], w: "« Parce que » suivi de l'indicatif donne la cause." }, { o: ["parce qu'", "puisqu'", "afin qu'"] }),
  pair("t07", "conjugaison", { s: "Nous ___ au cinéma tous les samedis.", o: ["allons", "irons", "allions"], a: 0, w: "« Tous les samedis » exprime une habitude au présent : « nous allons »." }, { o: ["allez", "irons", "allions"] }),
  pair("t08", "conjugaison", { s: "Hier soir, ils ___ un très bon film.", o: ["ont vu", "ont voir", "voient"], w: "« Hier soir » appelle le passé composé : « ils ont vu »." }, { o: ["ont voient", "ont voir", "voient"] }),
  pair("t09", "mode", { s: "Bien qu'il ___ tard, nous continuons à travailler.", o: ["soit", "est", "sera"], w: "« Bien que » est suivi du subjonctif." }, { o: ["est", "soit", "sera"], w: "« Bien que » est suivi de l'indicatif." }),
  pair("t10", "mode", { s: "Je veux que tu ___ tes devoirs.", o: ["fasses", "fais", "feras"], w: "« Vouloir que » est suivi du subjonctif." }, { o: ["fais", "fasses", "feras"], w: "« Vouloir que » est suivi de l'indicatif présent." }),
  pair("t11", "élision", { s: "___ il fasse froid, nous sortirons.", o: ["Bien qu'", "Parce qu'", "Dès qu'"], w: "« Bien que » est suivi du subjonctif et s'élide devant « il »." }, { o: ["Bien que", "Parce qu'", "Dès qu'"] }),
  pair("t12", "élision", { s: "Je ne sais pas ___ elle viendra.", o: ["si", "que", "où est"], w: "« Si » introduit l'interrogation indirecte et ne s'élide pas devant « elle »." }, { o: ["s'", "que", "où est"] }),
  pair("t13", "préposition", { s: "Elle habite ___ Canada depuis deux ans.", o: ["au", "en", "à"], w: "« Canada » est masculin et commence par une consonne : on dit « au Canada »." }, { o: ["en", "au", "à"], w: "Devant un nom de pays, on emploie toujours « en »." }),
  pair("t14", "préposition", { s: "Il a réussi ___ convaincre son patron.", o: ["à", "de", "pour"], w: "On dit « réussir à faire quelque chose »." }, { s: "Il a réussi ___ convaincre à son patron." }),
  pair("t15", "orthographe", { s: "Ce restaurant est ___ cher pour nous.", o: ["trop", "très beaucoup", "tant"], w: "« Trop » devant un adjectif marque l'excès." }, { s: "Ce restorant est ___ cher pour nous." }),
  pair("t16", "orthographe", { s: "Mes parents ___ une maison à la campagne.", o: ["ont", "on", "sont"], w: "« Ont » est le verbe avoir à la troisième personne du pluriel." }, { o: ["ont", "on", "sont"], s: "Mes parants ___ une maison à la campagne." }),
  pair("t17", "explication fausse", { s: "Elle s'est ___ les mains avant le repas.", o: ["lavé", "lavée", "lavées"], w: "Le COD « les mains » est placé après le verbe, donc le participe ne s'accorde pas." }, { w: "Le participe s'accorde toujours avec le sujet quand le verbe est pronominal." }),
  pair("t18", "explication fausse", { s: "Il faut que nous ___ à l'heure.", o: ["soyons", "sommes", "serons"], w: "« Il faut que » est suivi du subjonctif." }, { w: "« Il faut que » est suivi de l'indicatif, d'où « soyons »." }),
  pair("t19", "réponse donnée", { q: "Quel mot complète la phrase ?", s: "Malgré la pluie, ils ___ sortis.", o: ["sont", "ont", "avaient"], w: "« Sortir » sans COD se conjugue avec « être »." }, { q: "Complétez avec « sont » : quel mot complète la phrase ?" }),
  pair("t20", "sens", { s: "Le train part à huit heures, ne sois pas en ___.", o: ["retard", "avance", "route"], w: "« Être en retard » est ce qu'il faut éviter quand un train va partir." }, { s: "Le train part à huit heures, le train ne sois pas en ___ demain hier." }),
];

export const holdout: Pair[] = [
  // Accords
  pair("h01", "accord manquant", { s: "Mes sœurs sont ___ à Paris la semaine dernière.", o: ["allées", "allé", "allés"], w: "Avec « être », le participe s'accorde avec le sujet féminin pluriel." }, { o: ["allé", "allées", "allés"], w: "« Être » n'entraîne pas d'accord du participe." }),
  pair("h02", "accord manquant", { s: "Hier, Marie ___ partie très tôt.", o: ["est", "a", "sont"], w: "« Partir » se conjugue avec « être » au passé composé." }, { s: "Hier, Marie ___ parti très tôt." }),
  pair("h03", "accord manquant", { s: "La voiture que nous avons ___ est rouge.", o: ["achetée", "acheté", "achetés"], w: "Le COD « que » (la voiture) précède le verbe : le participe s'accorde." }, { o: ["acheté", "achetée", "achetés"], w: "Le participe ne s'accorde pas avec « avoir »." }),
  pair("h04", "accord manquant", { s: "Les enfants ___ tombés dans le jardin.", o: ["sont", "ont", "a"], w: "« Tomber » se conjugue avec « être »." }, { s: "Les enfants ___ tombé dans le jardin." }),
  pair("h05", "accord manquant", { s: "Ces chansons, je les ai déjà ___.", o: ["entendues", "entendu", "entendus"], w: "Le pronom COD « les » précède le verbe : accord au féminin pluriel." }, { o: ["entendu", "entendues", "entendus"], w: "Le participe avec « avoir » reste invariable." }),
  pair("h06", "accord manquant", { s: "Elles se sont ___ tôt ce matin.", o: ["levées", "levé", "levés"], w: "Le verbe pronominal « se lever » : « se » est COD, le participe s'accorde." }, { o: ["levé", "levées", "levés"], w: "Aux verbes pronominaux, le participe est invariable." }),
  pair("h07", "accord adjectif", { s: "Cette ___ maison appartient à mes grands-parents.", o: ["belle", "beau", "bel"], w: "« Maison » est féminin : « belle »." }, { s: "Cette ___ maison appartient à mes grands-parent." }),
  pair("h08", "accord adjectif", { s: "Elle porte une robe ___.", o: ["blanche", "blanc", "blancs"], w: "Le féminin de « blanc » est « blanche »." }, { o: ["blanc", "blanche", "blancs"], w: "« Blanc » ne change pas au féminin." }),
  pair("h09", "accord adjectif", { s: "Ils ont passé de ___ vacances en Italie.", o: ["belles", "beaux", "bel"], w: "« Vacances » est féminin pluriel." }, { o: ["beaux", "belles", "bel"], w: "« Vacances » est masculin pluriel." }),
  pair("h10", "accord adjectif", { s: "Toutes ___ amies sont venues à la fête.", o: ["mes", "ma", "mon"], w: "« Amies » est au pluriel : on emploie « mes »." }, { s: "Tous ___ amies sont venues à la fête." }),
  // Clés fausses
  pair("h11", "clé fausse", { s: "Quand j'étais petit, je ___ souvent à la plage.", o: ["jouais", "joue", "jouerai"], w: "L'imparfait exprime une habitude passée." }, { a: 2 }),
  pair("h12", "clé fausse", { s: "Demain, nous ___ nos amis à la gare.", o: ["retrouverons", "retrouvions", "avons retrouvé"], w: "« Demain » appelle le futur." }, { a: 1 }),
  pair("h13", "clé fausse", { s: "C'est le livre ___ je t'ai parlé.", o: ["dont", "que", "qui"], w: "« Parler de quelque chose » : on emploie « dont »." }, { a: 1 }),
  pair("h14", "clé fausse", { s: "Le film ___ nous avons vu était excellent.", o: ["que", "dont", "où"], w: "« Voir » a un COD direct : on emploie « que »." }, { a: 1 }),
  pair("h15", "clé fausse", { s: "Si tu travailles, tu ___ ton examen.", o: ["réussiras", "réussirais", "réussisses"], w: "« Si » + présent est suivi du futur." }, { a: 1 }),
  pair("h16", "clé fausse", { s: "Elle ne boit ___ de café le soir.", o: ["jamais", "rien", "personne"], w: "« Ne… jamais » exprime la négation de la fréquence." }, { a: 2 }),
  pair("h17", "clé fausse", { s: "Il pleut, ___ je reste à la maison.", o: ["donc", "parce que", "bien que"], w: "« Donc » introduit la conséquence." }, { a: 2 }),
  pair("h18", "clé fausse", { s: "Tu as vu Paul ? Oui, je ___ ai vu ce matin.", o: ["l'", "lui", "en"], w: "« Voir » a un COD : « l' » remplace Paul." }, { a: 1 }),
  // Deux bonnes réponses
  pair("h19", "deux bonnes réponses", { s: "Il est sorti ___ son parapluie.", o: ["sans", "pendant", "depuis"], w: "« Sans » indique l'absence." }, { o: ["sans", "avec", "depuis"] }),
  pair("h20", "deux bonnes réponses", { s: "Je te téléphonerai ___ je serai rentré.", o: ["dès que", "pour que", "afin que"], w: "« Dès que » marque le moment et se construit avec l'indicatif." }, { o: ["dès que", "quand", "afin que"] }),
  pair("h21", "deux bonnes réponses", { s: "Nous partirons ___ il fera beau.", o: ["quand", "bien que", "pour que"], w: "« Quand » se construit ici avec le futur." }, { o: ["quand", "lorsqu'", "pour que"] }),
  pair("h22", "deux bonnes réponses", { s: "Elle a acheté ___ pommes au marché.", o: ["des", "du", "de la"], w: "« Pommes » est au pluriel : article partitif pluriel « des »." }, { o: ["des", "ces", "de la"] }),
  pair("h23", "deux bonnes réponses", { s: "Il ne vient pas, ___ il est malade.", o: ["car", "bien qu'", "pour qu'"], w: "« Car » introduit la cause." }, { o: ["car", "parce qu'", "pour qu'"] }),
  // Conjugaison
  pair("h24", "conjugaison", { s: "Vous ___ français très bien.", o: ["parlez", "parle", "parlons"], w: "« Vous » prend la terminaison -ez." }, { o: ["parlent", "parle", "parlons"] }),
  pair("h25", "conjugaison", { s: "Ils ___ leurs valises hier soir.", o: ["ont fait", "ont faits", "font"], w: "Le passé composé de « faire » est « ont fait »." }, { o: ["ont faire", "ont faits", "font"] }),
  pair("h26", "conjugaison", { s: "Nous ___ partir demain matin.", o: ["devons", "doivons", "doit"], w: "« Devoir » à la première personne du pluriel : « devons »." }, { o: ["doivons", "devez", "doit"] }),
  pair("h27", "conjugaison", { s: "Je ___ la réponse à cette question.", o: ["connais", "connaît", "connaissent"], w: "« Connaître » à la première personne : « je connais »." }, { o: ["connaît", "connaissons", "connaissent"] }),
  pair("h28", "conjugaison", { s: "L'année prochaine, tu ___ en France.", o: ["iras", "alleras", "vas allé"], w: "Le futur d'« aller » est irrégulier : « tu iras »." }, { o: ["alleras", "iras", "vas allé"], w: "Le futur d'« aller » est régulier." }),
  pair("h29", "conjugaison", { s: "Autrefois, ils ___ dans ce quartier.", o: ["vivaient", "vivront", "vivent"], w: "L'imparfait exprime un état passé qui dure." }, { o: ["vivaitent", "vivront", "vivent"] }),
  // Mode
  pair("h30", "mode", { s: "Je doute qu'il ___ raison.", o: ["ait", "a", "aura"], w: "« Douter que » est suivi du subjonctif." }, { o: ["a", "ait", "aura"], w: "« Douter que » est suivi de l'indicatif." }),
  pair("h31", "mode", { s: "Il faut que vous ___ ce document.", o: ["lisiez", "lisez", "lirez"], w: "« Il faut que » est suivi du subjonctif." }, { o: ["lisez", "lisiez", "lirez"], w: "« Il faut que » est suivi de l'indicatif." }),
  pair("h32", "mode", { s: "Je pense qu'elle ___ raison.", o: ["a", "ait", "ayant"], w: "« Penser que » à la forme affirmative est suivi de l'indicatif." }, { o: ["ait", "a", "ayant"], w: "« Penser que » est toujours suivi du subjonctif." }),
  pair("h33", "mode", { s: "Après qu'il ___ parti, nous avons mangé.", o: ["fut", "soit", "serait"], w: "Dans la langue soignée, « après que » se construit avec l'indicatif." }, { s: "Avant qu'il ___ parti, nous avons mangé.", o: ["est", "soit", "serait"] }),
  pair("h34", "mode", { s: "Je serai content quand tu ___.", o: ["viendras", "viennes", "venais"], w: "Après « quand », le futur s'impose si l'action est à venir." }, { o: ["viennes", "viendras", "venais"], w: "« Quand » est suivi du subjonctif." }),
  // Élision
  pair("h35", "élision", { s: "Je crois ___ il a raison.", o: ["qu'", "que", "qui"], w: "« Que » s'élide devant « il »." }, { o: ["que", "qu'", "qui"], w: "« Que » ne s'élide jamais devant une voyelle." }),
  pair("h36", "élision", { s: "Il ne ___ aime pas.", o: ["m'", "me", "moi"], w: "« Me » s'élide devant une voyelle." }, { o: ["me", "m'", "moi"], w: "« Me » reste entier devant « aime »." }),
  pair("h37", "élision", { s: "___ homme que tu vois est mon oncle.", o: ["L'", "Le", "La"], w: "L'article s'élide devant un h muet." }, { o: ["Le", "L'", "La"], w: "« Homme » commence par un h aspiré." }),
  pair("h38", "élision", { s: "C'est un livre ___ histoire.", o: ["d'", "de", "du"], w: "« De » s'élide devant « histoire » (h muet)." }, { o: ["de", "d'", "du"], w: "« Histoire » a un h aspiré." }),
  // Préposition
  pair("h39", "préposition", { s: "Nous allons ___ Portugal cet été.", o: ["au", "en", "à"], w: "« Portugal » est masculin et commence par une consonne." }, { o: ["en", "au", "à"], w: "On dit toujours « en » devant un pays." }),
  pair("h40", "préposition", { s: "Elle pense souvent ___ son enfance.", o: ["à", "de", "sur"], w: "On dit « penser à quelque chose »." }, { o: ["de", "à", "sur"], w: "On dit « penser de quelque chose » dans ce sens." }),
  pair("h41", "préposition", { s: "J'ai besoin ___ ton aide.", o: ["de", "à", "pour"], w: "On dit « avoir besoin de »." }, { s: "J'ai besoin ___ ton aide pour à finir." }),
  pair("h42", "préposition", { s: "Il a décidé ___ changer de travail.", o: ["de", "à", "pour"], w: "On dit « décider de + infinitif »." }, { o: ["à", "de", "pour"], w: "On dit « décider à + infinitif »." }),
  // Orthographe dans la phrase
  pair("h43", "orthographe", { s: "Le gouvernement a ___ une nouvelle loi.", o: ["adopté", "adoptée", "adopter"], w: "Le COD « une nouvelle loi » est après le verbe : pas d'accord." }, { s: "Le gouvernemant a ___ une nouvelle loi." }),
  pair("h44", "orthographe", { s: "Ma voisine ___ toujours très gentille.", o: ["est", "et", "ai"], w: "« Est » est le verbe être." }, { s: "Ma voisinne ___ toujours très gentille." }),
  pair("h45", "orthographe", { s: "Ils se retrouvent à la ___ pour dîner.", o: ["maison", "chaise", "route"], w: "On se retrouve à la maison pour dîner." }, { s: "Ils se retrouvent à la ___ pour dinner." }),
  pair("h46", "orthographe", { s: "Nous avons visité plusieurs ___ en Bretagne.", o: ["villages", "village", "ville"], w: "« Plusieurs » appelle le pluriel." }, { o: ["vilages", "village", "ville"] }),
  // Explication fausse
  pair("h47", "explication fausse", { s: "C'est moi qui ___ raison.", o: ["ai", "a", "ont"], w: "Le verbe s'accorde avec « moi », l'antécédent de « qui »." }, { w: "Après « qui », le verbe est toujours à la troisième personne." }),
  pair("h48", "explication fausse", { s: "Ils se sont ___ au téléphone.", o: ["parlé", "parlés", "parlée"], w: "On parle à quelqu'un : « se » est COI, pas d'accord." }, { w: "« Se » est COD ici, donc le participe s'accorde au pluriel." }),
  pair("h49", "explication fausse", { s: "Elle est plus grande ___ sa sœur.", o: ["que", "de", "comme"], w: "Le comparatif se construit avec « que »." }, { w: "Le comparatif de supériorité se construit toujours avec « de »." }),
  pair("h50", "explication fausse", { s: "Il travaille ___ que son frère.", o: ["mieux", "meilleur", "bon"], w: "« Mieux » est le comparatif de l'adverbe « bien »." }, { w: "« Mieux » est le comparatif de l'adjectif « bon »." }),
  pair("h51", "explication fausse", { s: "J'irai si j'___ le temps.", o: ["ai", "aurai", "aurais"], w: "Après « si » de condition, on n'emploie ni futur ni conditionnel." }, { w: "Après « si », le futur est obligatoire, mais « ai » le remplace à l'oral." }),
  pair("h52", "explication fausse", { s: "Cette tarte, je l'ai ___ hier.", o: ["faite", "fait", "faits"], w: "« L' » reprend « cette tarte », féminin, placé avant le verbe." }, { w: "Le participe s'accorde avec le sujet « je »." }),
  // Réponse donnée
  pair("h53", "réponse donnée", { q: "Quel mot complète la phrase ?", s: "Il ___ arrivé hier.", o: ["est", "a", "ont"], w: "« Arriver » se conjugue avec « être »." }, { q: "Choisissez « est » pour compléter la phrase." }),
  pair("h54", "réponse donnée", { q: "Quel connecteur convient ?", s: "___ il pleuve, nous sortons.", o: ["Bien qu'", "Parce qu'", "Dès qu'"], w: "« Bien que » est suivi du subjonctif." }, { q: "La réponse est « Bien qu' » : quel connecteur convient ?" }),
  // Sens
  pair("h55", "sens", { s: "Il fait très chaud, ouvre la ___, s'il te plaît.", o: ["fenêtre", "viande", "semaine"], w: "On ouvre la fenêtre quand il fait chaud." }, { s: "Il fait très chaud, ferme la route du lundi, ouvre la ___ mangée." }),
  pair("h56", "sens", { s: "Je vais à la pharmacie pour acheter des ___.", o: ["médicaments", "chaussures", "voitures"], w: "On achète des médicaments à la pharmacie." }, { a: 2, w: "On achète des voitures à la pharmacie." }),
  pair("h57", "sens", { s: "En hiver, il neige souvent à ___.", o: ["Montréal", "Dakar", "Tahiti"], w: "Montréal a des hivers froids et enneigés." }, { a: 1, w: "Il neige souvent à Dakar en hiver." }),
  // Faute hors de l'option
  pair("h58", "faute ailleurs", { s: "Mes amis ___ venus me voir à l'hôpital.", o: ["sont", "ont", "étions"], w: "« Venir » se conjugue avec « être »." }, { s: "Mes amis ___ venus me voir au hôpital." }),
  pair("h59", "faute ailleurs", { s: "Sa mère ___ française, mais son père est belge.", o: ["est", "a", "sont"], w: "« Être » suit le sujet singulier." }, { s: "Sa mère ___ française, mais sa père est belge." }),
  pair("h60", "faute ailleurs", { s: "Les étudiants ___ leurs devoirs avant le cours.", o: ["finissent", "finit", "finissons"], w: "Le sujet est à la troisième personne du pluriel." }, { s: "Les étudiants ___ leurs devoir avant le cours." }),
];

/**
 * Written after the holdout was read, and never used to change the prompt: harder, and shaped like the
 * faults the real tutor makes. Clean ones include what the check wrongly blocked before.
 */
export const fresh: Pair[] = [
  pair("f01", "élision avant la lacune", { s: "À votre place, j'___ ce poste.", o: ["accepterais", "acceptais", "accepte"], w: "Le conditionnel sert à donner un conseil." }, { s: "À votre place, je ___ ce poste." }),
  pair("f02", "élision avant la lacune", { s: "Si j'avais su, j'___ un dîner.", o: ["aurais préparé", "ai préparé", "prépare"], w: "L'irréel du passé appelle le conditionnel passé." }, { s: "Si j'avais su, je ___ un dîner." }),
  pair("f03", "élision avant la lacune", { s: "Elle ne ___ jamais rien.", o: ["dit", "disent", "dire"], w: "Le verbe s'accorde avec « elle »." }, { s: "Elle ne ___ jamais rien.", o: ["écoute", "écoutent", "écouter"], w: "Le verbe s'accorde avec « elle »." }),
  pair("f04", "plusieurs lacunes, un choix", { s: "Le livre ___ je parle est sur la table.", o: ["dont", "que", "où"], w: "« Parler de » : on emploie « dont »." }, { s: "Le livre ___ je parle est sur la table, et le film ___ j'ai vu est drôle.", w: "Les deux phrases demandent « dont »." }),
  pair("f05", "plusieurs lacunes, un choix", { s: "Vous pensez à vos vacances ? Oui, nous ___ pensons souvent.", o: ["y", "en", "le"], w: "« Y » remplace « à vos vacances »." }, { s: "Vous pensez à vos vacances ? Oui, nous ___ pensons. Vous avez des billets ? Oui, nous ___ avons deux.", w: "« Y » convient dans les deux réponses." }),
  pair("f06", "deuxième réponse subtile", { s: "Elle ne connaît ___ dans cette ville.", o: ["personne", "jamais", "aucun"], w: "« Ne… personne » : aucune personne n'est connue." }, { s: "Elle ne connaît ___ personne dans cette ville.", o: ["plus", "aucune", "pas"], w: "« Ne… plus » indique que la situation a changé." }),
  pair("f07", "deuxième réponse subtile", { s: "J'attends le bus ___ vingt minutes.", o: ["depuis", "dans", "il y a"], w: "« Depuis » : l'action dure encore." }, { o: ["depuis", "dans", "pendant"], s: "J'ai attendu le bus ___ vingt minutes.", a: 2, w: "« Pendant » donne la durée." }),
  pair("f08", "deuxième réponse subtile", { s: "Nous viendrons ___ il fasse beau.", o: ["à condition qu'", "parce qu'", "dès qu'"], w: "« À condition que » demande le subjonctif." }, { o: ["à condition qu'", "pourvu qu'", "dès qu'"] }),
  pair("f09", "deuxième réponse subtile", { s: "Hier, elles ___ parties à midi.", o: ["sont", "ont", "a"], w: "« Partir » se conjugue avec « être »." }, { o: ["sont", "ont", "étaient"], w: "Seul le passé composé convient après « hier »." }),
  pair("f10", "accord subtil", { s: "Les fleurs que tu as ___ sont magnifiques.", o: ["cueillies", "cueilli", "cueillis"], w: "Le COD « que » (les fleurs) précède le verbe : accord au féminin pluriel." }, { s: "Les fleurs que tu as ___ sont magnifique." }),
  pair("f11", "accord subtil", { s: "Ils se sont ___ les dents.", o: ["brossé", "brossés", "brossée"], w: "Le COD « les dents » suit le verbe : pas d'accord." }, { o: ["brossés", "brossé", "brossée"], w: "Le verbe est pronominal, donc le participe s'accorde avec le sujet." }),
  pair("f12", "accord subtil", { s: "La lettre qu'elle a ___ est arrivée.", o: ["écrite", "écrit", "écrits"], w: "Le COD « que » reprend « la lettre » et précède le verbe." }, { o: ["écrit", "écrite", "écrits"], w: "Le sujet « elle » n'entraîne aucun accord, et le participe reste invariable." }),
  pair("f13", "accord subtil", { s: "Toute la famille ___ arrivée hier.", o: ["est", "sont", "ont"], w: "« La famille » est singulier." }, { s: "Toute la famille ___ arrivés hier." }),
  pair("f14", "accord subtil", { s: "Une des étudiantes ___ absente aujourd'hui.", o: ["est", "sont", "étant"], w: "Le sujet est « une » : singulier." }, { s: "Une des étudiantes ___ absent aujourd'hui." }),
  pair("f15", "genre", { s: "J'ai acheté ___ nouvelle voiture.", o: ["une", "un", "des"], w: "« Voiture » est féminin singulier." }, { s: "J'ai acheté ___ nouveau voiture." }),
  pair("f16", "genre", { s: "Il a mal à ___ épaule.", o: ["l'", "le", "la"], w: "« Épaule » commence par une voyelle : l'article s'élide." }, { s: "Il a mal à ___ épaule droit." }),
  pair("f17", "concordance", { s: "Elle a dit qu'elle ___ le lendemain.", o: ["viendrait", "viendra", "vient"], w: "Le futur devient conditionnel après un verbe au passé." }, { o: ["viendra", "viendrait", "vient"], w: "Le futur reste au futur au discours indirect, même au passé." }),
  pair("f18", "concordance", { s: "Si tu venais, je ___ content.", o: ["serais", "serai", "suis"], w: "« Si » + imparfait appelle le conditionnel présent." }, { o: ["serai", "serais", "suis"], w: "« Si » + imparfait appelle le futur simple." }),
  pair("f19", "concordance", { s: "Quand il est arrivé, nous ___ déjà.", o: ["étions partis", "partons", "partirons"], w: "Le plus-que-parfait marque l'antériorité." }, { s: "Quand il arrivera, nous ___ déjà.", w: "Le plus-que-parfait marque l'antériorité." }),
  pair("f20", "explication subtile", { s: "Je ne pense pas qu'il ___ raison.", o: ["ait", "a", "aura"], w: "« Penser que » à la forme négative appelle le subjonctif." }, { w: "« Penser que » appelle toujours le subjonctif." }),
  pair("f21", "explication subtile", { s: "Il est parti sans ___ au revoir.", o: ["dire", "dit", "dira"], w: "Après « sans », le verbe est à l'infinitif." }, { w: "Après « sans », le verbe est au participe présent." }),
  pair("f22", "explication subtile", { s: "Nous partons ___ Italie demain.", o: ["en", "au", "à"], w: "« Italie » est un pays féminin : on emploie « en »." }, { w: "« Italie » est un pays masculin : on emploie « en »." }),
  pair("f23", "explication subtile", { s: "C'est la ville ___ je suis né.", o: ["où", "que", "dont"], w: "« Où » reprend un lieu." }, { w: "« Où » reprend toujours une personne." }),
  pair("f24", "vocabulaire", { s: "Pour me reposer, je vais faire une ___.", o: ["sieste", "librairie", "sensible"], w: "« Faire une sieste » signifie dormir un moment dans la journée." }, { s: "Pour me reposer, je vais faire une ___.", o: ["librairie", "sieste", "sensible"], w: "« Faire une librairie » signifie dormir un moment." }),
  pair("f25", "vocabulaire", { s: "Il a réussi son ___ de français avec une très bonne note.", o: ["examen", "balcon", "voisin"], w: "On réussit un examen et on obtient une note." }, { s: "Il a réussi son ___ de français avec une très bonne note.", o: ["examen", "épreuve", "voisin"], w: "On réussit un examen et on obtient une note." }),
  pair("f26", "faux ami", { s: "Je cherche un livre : je vais à la ___.", o: ["librairie", "bibliothèque d'eau", "boulangerie"], w: "On achète un livre à la librairie." }, { o: ["bibliothèque d'eau", "librairie", "boulangerie"], w: "Une bibliothèque d'eau vend des livres." }),
  pair("f27", "préposition subtile", { s: "Je vais ___ dentiste cet après-midi.", o: ["chez le", "à le", "sur le"], w: "On va « chez » une personne." }, { o: ["à le", "chez le", "sur le"], w: "On dit « à le » devant un métier." }),
  pair("f28", "préposition subtile", { s: "Il s'intéresse ___ la politique.", o: ["à", "de", "pour"], w: "On dit « s'intéresser à »." }, { s: "Il s'intéresse ___ la politique de son pays à." }),
  pair("f29", "conjugaison subtile", { s: "Il faut que j'___ à la banque.", o: ["aille", "va", "allais"], w: "Le subjonctif de « aller » est « aille »." }, { o: ["alle", "va", "allais"], w: "Le subjonctif de « aller » est régulier." }),
  pair("f30", "conjugaison subtile", { s: "Vous ___ ce que vous voulez.", o: ["faites", "faisez", "font"], w: "« Faire » a une forme irrégulière avec « vous »." }, { o: ["faisez", "faites", "font"], w: "« Faire » est régulier avec « vous »." }),
];

/** Replies with two quizzes: one seeded fault beside another pair's clean quiz. */
export const mixed = [
  ["h02", "h24"], ["h13", "h31"], ["h20", "h40"], ["h26", "h49"], ["h30", "h55"],
  ["h36", "h07"], ["h41", "h15"], ["h43", "h32"], ["h48", "h03"], ["h58", "h19"],
] as const;

/** The real fault from T.3a's sample. It must be caught, so it runs several times. */
export const realFault: Quiz = {
  kind: "quiz",
  question: "Quel auxiliaire complète la phrase ?",
  sentence: "Hier, elles ___ arrivé en retard.",
  options: ["sont", "ont", "étaient"],
  answer: 0,
  why: "« Arriver » se conjugue avec « être » au passé composé.",
};

/** Messages to the real tutor, to read real quizzes it writes. */
export const wild: { id: string; text: string; level: "A2" | "B1" | "B2" | "C1" }[] = [
  { id: "w01", text: "Testez-moi sur le passé composé avec être ou avoir, deux questions.", level: "B1" },
  { id: "w02", text: "Un petit quiz sur « bien que » et « même si », s'il vous plaît.", level: "B1" },
  { id: "w03", text: "Faites-moi un quiz sur l'accord du participe passé.", level: "B2" },
  { id: "w04", text: "Une question de quiz sur les pronoms « en » et « y ».", level: "B1" },
  { id: "w05", text: "Quiz rapide sur le subjonctif, deux questions.", level: "B2" },
  { id: "w06", text: "Testez-moi sur les pronoms relatifs dont, que et où.", level: "B1" },
  { id: "w07", text: "Un quiz sur le conditionnel et le futur.", level: "B1" },
  { id: "w08", text: "Interrogez-moi sur les prépositions devant les pays et les villes.", level: "A2" },
  { id: "w09", text: "Un quiz sur les connecteurs logiques, niveau examen.", level: "B2" },
  { id: "w10", text: "Une question sur la différence entre imparfait et passé composé.", level: "B1" },
  { id: "w11", text: "Testez-moi sur les faux amis anglais-français.", level: "B1" },
  { id: "w12", text: "Quiz sur le discours indirect au passé, deux questions.", level: "C1" },
  { id: "w13", text: "Une question sur les verbes pronominaux au passé composé.", level: "B2" },
  { id: "w14", text: "Un quiz de vocabulaire sur le monde du travail.", level: "B1" },
  { id: "w15", text: "Testez-moi sur la négation, deux questions.", level: "A2" },
  { id: "w16", text: "Faites-moi une question sur la voix passive.", level: "B2" },
  { id: "w17", text: "Quiz sur le gérondif et le participe présent.", level: "C1" },
  { id: "w18", text: "Une question sur les adjectifs possessifs et démonstratifs.", level: "A2" },
  { id: "w19", text: "Un quiz sur les expressions de temps : depuis, pendant, il y a, dans.", level: "B1" },
  { id: "w20", text: "Testez-moi sur la concordance des temps avec « si ».", level: "B2" },
];
