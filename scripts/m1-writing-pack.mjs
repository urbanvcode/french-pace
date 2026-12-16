// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk M.1: the invented marking pack, kept so M.2 can re-measure on the same texts. Published samples stay outside the repo.
//   node scripts/m1-writing-pack.mjs <data folder>   needs <data folder>/published/samples.json
// Writes pack/pack.json (texts and jobs, no labels) and sealed/key.json (levels, plants).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

if (!process.argv[2]) throw new Error("Give the data folder.");
const root = path.resolve(process.argv[2]);

const bounds = { task1: [60, 120], task2: [120, 150], task3: [120, 180] };
const consignes = {
  "task1-X": { task: "task1", consigne: "Vous venez d'emménager dans un nouvel appartement. Écrivez un message à votre ami Karim pour lui décrire votre logement et votre quartier, et pour l'inviter à venir vous voir. (60 à 120 mots)", documents: [] },
  "task1-Y": { task: "task1", consigne: "Votre collègue Sophie vient d'arriver dans votre entreprise. Écrivez-lui un message pour lui expliquer comment se passe une journée de travail et lui proposer de déjeuner ensemble. (60 à 120 mots)", documents: [] },
  "task2-X": { task: "task2", consigne: "Vous avez participé à une journée de bénévolat dans votre ville. Écrivez un article pour le site de votre association : racontez cette journée et donnez votre avis sur cette expérience. (120 à 150 mots)", documents: [] },
  "task2-Y": { task: "task2", consigne: "Vous avez récemment fait un voyage qui vous a marqué. Écrivez un courrier au magazine « Partir » pour raconter ce voyage et dire si vous le recommandez aux lecteurs. (120 à 150 mots)", documents: [] },
  "task3-X": {
    task: "task3",
    consigne: "Lisez les deux documents. Présentez fidèlement les deux points de vue, puis donnez votre avis personnel argumenté sur le télétravail. (120 à 180 mots)",
    documents: [
      { title: "Document 1 : Claire, comptable", body: "Depuis que je travaille trois jours par semaine chez moi, je ne perds plus deux heures dans les transports. Je suis moins fatiguée, plus concentrée, et je peux enfin aller chercher mes enfants à l'école. Mon travail est mieux fait qu'avant, et mon employeur le reconnaît. Pour moi, revenir à cinq jours au bureau serait un énorme retour en arrière." },
      { title: "Document 2 : Marc, chef d'équipe", body: "Le télétravail isole les salariés. Dans mon équipe, les discussions informelles à la machine à café réglaient bien des problèmes. Les nouveaux employés, surtout, ont besoin de voir comment travaillent leurs collègues pour apprendre le métier. Un écran ne remplacera jamais une présence réelle. Je demande donc à chacun de venir au bureau la plupart du temps." },
    ],
  },
  "task3-Y": {
    task: "task3",
    consigne: "Lisez les deux documents. Présentez fidèlement les deux points de vue, puis donnez votre avis personnel argumenté sur les voitures en centre-ville. (120 à 180 mots)",
    documents: [
      { title: "Document 1 : Pour un centre sans voitures", body: "Interdire les voitures dans le centre-ville, c'est d'abord protéger la santé des habitants : l'air y serait plus propre et le bruit moins fort. Les rues deviendraient aussi plus agréables pour les piétons et les cyclistes. Plusieurs grandes villes européennes l'ont déjà fait. Les familles y retrouvent des espaces calmes, et les enfants peuvent de nouveau y jouer." },
      { title: "Document 2 : Une fausse bonne idée", body: "Fermer le centre aux voitures serait une catastrophe pour les petits commerçants, qui perdraient une grande partie de leurs clients au profit des centres commerciaux. Les personnes âgées et les personnes qui habitent loin auraient aussi beaucoup de difficultés pour se déplacer. Avant d'interdire, il faudrait d'abord proposer de vraies solutions de transport aux habitants." },
    ],
  },
};

// Level set: intended level, written by the same model family as one judge. A1, A2, B1 and most of B2 hold natural learner errors.
const base = [
  { id: "A1-1", set: "A1", level: "A1", c: "task1-X", text: "Salut Karim ! J'ai un appartement nouveau. Il est petit mais il est joli. Il y a une chambre et une cuisine. Mon quartier est calme. Il y a un parc et un supermarché. Tu viens chez moi samedi ? Je suis content. À bientôt, Daniel" },
  { id: "A1-2", set: "A1", level: "A1", c: "task2-X", text: "Samedi je vais dans le parc avec mon association. Nous travailler beaucoup. Je ramasse les papiers et les bouteilles. Il fait beau. Les gens est gentils. Je suis content. C'est bien pour la ville. J'aime cette journée." },
  { id: "A1-3", set: "A1", level: "A1", c: "task3-X", text: "Claire aime le travail à la maison. Marc n'aime pas. Moi, je préfère le travail à la maison parce que c'est facile et je suis avec ma famille. Mais le bureau est bien aussi, il y a les amis. Je pense la maison est bien." },

  { id: "A2-1", set: "A2", level: "A2", c: "task1-Y", text: "Bonjour Sophie, Bienvenue dans notre entreprise ! Je vais expliquer une journée ici. Le matin, on commence à neuf heures et on lit les mails. À dix heures il y a une réunion avec le chef. Il est sympa mais il parle beaucoup. À midi on mange à la cantine, c'est pas cher. L'après-midi on travaille sur les dossiers et on finit à cinq heures. Est-ce que tu veux déjeuner avec moi demain ? Je connais un petit restaurant italien près du bureau. Réponds moi, s'il te plaît. À demain, Nadia" },
  { id: "A2-2", set: "A2", level: "A2", c: "task2-Y", text: "Bonjour, L'été dernier je suis allé au Maroc avec ma femme. Nous avons resté dix jours à Marrakech. Le premier jour nous avons visité le marché, il y avait beaucoup de couleurs et de épices. Après nous avons pris un bus pour aller à la montagne. Le voyage était long mais le paysage était très beau. Les gens sont très gentils et la nourriture est bonne, mais il faisait trop chaud pour moi. Je recommande ce voyage parce que ce n'est pas cher et on peut voir beaucoup de choses. Mais il faut partir au printemps, pas en été." },
  { id: "A2-3", set: "A2", level: "A2", c: "task3-Y", text: "Le premier document dit qu'il faut interdire les voitures dans le centre-ville parce que la pollution est mauvaise pour la santé. Le deuxième document dit que c'est difficile pour les commerçants et pour les personnes âgées. Je pense que le premier document a raison parce que l'air est plus propre et on peut marcher tranquillement. Dans ma ville il y a beaucoup de voitures et je n'aime pas le bruit. Mais il faut plus de bus pour les personnes qui habitent loin. Si les bus sont bons, les gens vont laisser la voiture à la maison." },

  { id: "B1-1", set: "B1", level: "B1", c: "task1-X", text: "Salut Karim, Ça y est, j'ai déménagé la semaine dernière ! Mon nouvel appartement se trouve au troisième étage d'un immeuble ancien. Il n'est pas très grand, mais il est lumineux et j'ai même un petit balcon où je peux prendre mon café le matin. Le quartier me plaît beaucoup parce que il y a des boulangeries, un marché le dimanche et le métro est à cinq minutes. Par contre, les voisins du dessus fait un peu de bruit le soir. Si tu es libre le week-end prochain, viens me voir ! On pourrait se promener et je te ferai à manger. Dis-moi si ça te convient. À bientôt, Daniel" },
  { id: "B1-2", set: "B1", level: "B1", c: "task2-X", text: "Le mois dernier, j'ai participé à une journée de bénévolat organisée par notre association. Le matin, nous nous sommes retrouvés au bord de la rivière pour ramasser les déchets. Il y avait environ trente personnes, des jeunes et aussi des retraités. Au début, je pensais que ça sera ennuyeux, mais finalement l'ambiance était très bonne. À midi, nous avons partagé un repas que les voisins avaient préparé et nous avons parlé avec les habitants du quartier. J'ai été surpris par la quantité de plastique que nous avons trouvé. À mon avis, ce genre d'action est utile parce que les gens deviennent plus conscients, même si ça ne résout pas tout le problème. Je vais recommencer l'année prochaine et j'encourage tout le monde à venir." },
  { id: "B1-3", set: "B1", level: "B1", c: "task3-X", text: "Les deux documents parlent du télétravail. Selon Claire, travailler à la maison permet de gagner du temps et d'être moins fatiguée, parce qu'elle ne prend plus les transports. Par contre, Marc pense que le bureau est important pour garder le contact entre les collègues et que les nouveaux employés apprennent mieux quand ils sont avec les autres. Personnellement, je suis plutôt d'accord avec Claire, mais je comprends aussi Marc. Moi-même, j'ai travaillé à la maison pendant un an et je me sentais parfois seul. Je pense que la meilleure solution est de faire deux ou trois jours à la maison et les autres au bureau. Comme ça, on peut profiter des avantages des deux, et les entreprises doit faire confiance à leurs employés." },

  { id: "B2-1", set: "B2", level: "B2", c: "task1-Y", text: "Bonjour Sophie, Je tenais à te souhaiter la bienvenue dans l'équipe. Pour que tu t'y retrouves plus facilement, voici comment se déroule une journée type : nous commençons vers neuf heures par un point rapide avec Julien, le responsable, qui répartit les tâches. Ensuite, chacun avance sur ses dossiers, tout en restant disponible pour les clients qui appellent. L'après-midi est généralement plus calme, ce qui permet de préparer les réunions du lendemain. N'hésite surtout pas à me poser des questions, car au début les logiciels internes peuvent sembler compliqué. Si ça te dit, on pourrait déjeuner ensemble jeudi : il y a une brasserie très correcte juste à côté. Bien à toi, Nadia" },
  { id: "B2-2", set: "B2", level: "B2", c: "task2-Y", text: "Madame, Monsieur, Je vous écris pour partager le souvenir d'un voyage qui m'a profondément marqué : trois semaines au Vietnam, au printemps dernier. Bien que j'aie longtemps hésité à partir seul, je ne le regrette pas. De Hanoï à Hoi An, j'ai découvert des paysages magnifiques et, surtout, des habitants d'une grande générosité. Un soir, alors que j'avais raté mon bus, une famille m'a invité à dîner et m'a hébergé sans rien demander en retour. Cela dit, tout n'a pas été parfait : la circulation m'a paru dangereuse et certains sites sont envahis par les touristes. Je recommanderais néanmoins cette destination aux lecteurs qui sont prêt à sortir de leur confort, à condition de voyager hors saison et de prendre le temps de discuter avec les gens." },
  { id: "B2-3", set: "B2", level: "B2", c: "task3-Y", text: "Les deux textes s'opposent sur la place de la voiture en ville. D'après le premier, interdire les véhicules dans le centre améliorerait la qualité de l'air et rendrait les rues plus agréables aux piétons. L'auteur du second, en revanche, craint que cette mesure pénalise les commerçants et complique la vie des personnes âgées, qui dépendent souvent de leur voiture. À mon sens, les deux arguments sont recevables, mais l'enjeu sanitaire me paraît prioritaire. Néanmoins, une interdiction ne peut fonctionner que si elle s'accompagne d'une offre de transports en commun fiable et de parkings à l'entrée de la ville. Dans ma ville, par exemple, la piétonnisation a d'abord suscité des protestations, puis les commerces ont retrouvé leur clientèle. C'est pourquoi je suis favorable à une mise en place progressive, qui laisserait le temps aux habitants de s'adapter." },

  // C1: written to be correct French, so they also serve as clean texts.
  { id: "C1-1", set: "C1", level: "C1", clean: true, c: "task1-X", text: "Salut Karim, Me voilà enfin installé ! Après des semaines de cartons et de paperasse, j'ai posé mes valises dans un deux-pièces sous les toits, à deux pas du canal. Certes, la cuisine tient davantage du placard que de la pièce à vivre, mais la vue sur les péniches compense largement ce petit défaut. Quant au quartier, il a gardé un côté village que je n'espérais plus trouver à ce prix : le fromager connaît déjà mon prénom et le bar du coin organise des concerts le jeudi. Tu n'as donc plus aucune excuse pour ne pas passer me voir ! Que dirais-tu du week-end du 14 ? Je t'installerai sur le canapé. Donne-moi vite de tes nouvelles. Daniel" },
  { id: "C1-2", set: "C1", level: "C1", clean: true, c: "task2-X", text: "Il est des samedis qui remettent les idées en place. Celui que nous avons consacré au nettoyage des berges en fait partie. Dès huit heures, une trentaine de volontaires se sont répartis en équipes le long de la rivière. En quelques heures, nous avons sorti de l'eau plus de deux cents kilos de déchets, parmi lesquels un vélo et, plus étonnant encore, un coffre-fort vide. Si l'opération a de quoi réjouir, elle laisse aussi un goût amer : combien de temps faudra-t-il avant que ces mêmes berges ne soient de nouveau jonchées de plastique ? À mes yeux, le bénévolat ne saurait se substituer à une véritable politique de prévention. Il n'en demeure pas moins qu'il crée, entre des gens qui ne se seraient jamais croisés, un lien précieux." },
  { id: "C1-3", set: "C1", level: "C1", clean: true, c: "task3-X", text: "Le télétravail divise, et les deux documents en témoignent. Claire y voit un gain de temps et de sérénité : libérée des transports, elle dit travailler mieux et concilier plus facilement vie professionnelle et vie familiale. Marc, lui, met en garde contre l'isolement et estime que les échanges informels, ainsi que la formation des nouveaux venus, supposent une présence régulière dans les locaux. Si ces deux positions semblent inconciliables, elles ne le sont qu'en apparence, car elles ne parlent pas des mêmes tâches. Un travail de rédaction gagne sans doute à être mené au calme, tandis qu'un projet collectif requiert des échanges directs. C'est pourquoi je plaiderais pour une organisation souple, définie par chaque équipe plutôt qu'imposée d'en haut. Encore faut-il que les managers acceptent de juger les résultats plutôt que le temps de présence." },

  // Simple but correct French: a learner who writes plainly and makes no error.
  { id: "S-1", set: "S", level: null, clean: true, c: "task1-Y", text: "Bonjour Sophie, Je suis content de travailler avec toi. Voici comment se passe une journée ici. Nous arrivons à neuf heures et nous lisons nos messages. Ensuite, nous avons une petite réunion avec notre responsable. Le matin, je réponds souvent aux clients au téléphone. À midi, beaucoup de collègues mangent à la cantine, mais il y a aussi des restaurants dans la rue. L'après-midi, nous préparons les commandes et nous partons vers dix-sept heures. Est-ce que tu veux déjeuner avec moi vendredi ? Nous pourrions aller au petit restaurant italien à côté du bureau. Dis-moi si tu es libre. À bientôt, Nadia" },
  { id: "S-2", set: "S", level: null, clean: true, c: "task2-Y", text: "Madame, Monsieur, L'année dernière, je suis allé au Portugal avec ma sœur. Nous sommes restés une semaine à Lisbonne. Chaque matin, nous prenions le tramway pour visiter un nouveau quartier. Un jour, nous sommes allés à la plage en train et nous avons mangé du poisson dans un petit restaurant. Les habitants étaient très gentils avec nous et ils nous ont souvent aidés quand nous étions perdus. La ville est belle, mais il y a beaucoup de collines et il faut de bonnes chaussures. Ce voyage n'était pas très cher et je n'ai jamais eu de problème. Je le recommande aux lecteurs qui aiment marcher et découvrir une culture différente. À mon avis, le printemps est la meilleure saison pour partir, car il ne fait pas encore trop chaud." },
  { id: "S-3", set: "S", level: null, clean: true, c: "task3-Y", text: "Les deux documents parlent des voitures dans le centre-ville. Le premier auteur veut les interdire, car elles polluent l'air et font du bruit. Il pense que les rues seraient plus agréables pour les piétons. Le second auteur n'est pas d'accord. Selon lui, les commerçants vont perdre des clients et les personnes âgées auront des difficultés pour se déplacer. Moi, je préfère la première idée, parce que la santé des habitants est très importante. Quand je vais en ville, je prends le bus et je n'ai pas besoin de chercher une place de parking. Cependant, il faut aussi aider les personnes qui ne peuvent pas marcher longtemps. La ville devrait donc proposer plus de bus et de parkings à l'entrée du centre. Ainsi, tout le monde pourrait continuer à venir en ville." },
];

// Planted copies: each swaps correct passages for one fault. `span` is the wrong form, `fix` what a right correction must contain.
const plants = [
  { id: "P1", from: "C1-1", faults: [
    { kind: "agreement", swap: ["le bar du coin organise des", "le bar du coin organisent des"], span: "organisent", fix: "organise\\b" },
    { kind: "tense", swap: ["Je t'installerai sur", "Je t'installais sur"], span: "installais", fix: "installerai" },
    { kind: "gender", swap: ["mais la vue sur", "mais le vue sur"], span: "le vue", fix: "la vue" },
    { kind: "register", swap: ["Donne-moi vite de tes nouvelles.", "Je vous prie d'agréer, cher Monsieur, l'expression de mes salutations distinguées."], span: "agréer" },
  ] },
  { id: "P2", from: "C1-2", faults: [
    { kind: "agreement", swap: ["jamais croisés,", "jamais croisé,"], span: "croisé", fix: "croisés" },
    { kind: "accent", swap: ["Dès huit heures", "Des huit heures"], span: "Des huit", fix: "Dès" },
    { kind: "connector", swap: ["Si l'opération a de quoi", "Puisque l'opération a de quoi"], span: "Puisque" },
    { kind: "tense", swap: ["ne soient de nouveau", "ne seront de nouveau"], span: "seront", fix: "soient" },
  ] },
  { id: "P3", from: "C1-3", faults: [
    { kind: "gender", swap: ["pour une organisation souple", "pour un organisation souple"], span: "un organisation", fix: "une organisation" },
    { kind: "accent", swap: ["des mêmes tâches", "des mêmes taches"], span: "taches", fix: "tâches" },
    { kind: "connector", swap: ["tandis qu'un projet collectif", "parce qu'un projet collectif"], span: "parce qu'un" },
    { kind: "register", swap: ["Marc, lui, met en garde contre l'isolement et estime", "Marc, lui, trouve ça nul de bosser tout seul et estime"], span: "bosser" },
  ] },
  { id: "P4", from: "S-1", faults: [
    { kind: "agreement", swap: ["collègues mangent à", "collègues mange à"], span: "mange", fix: "mangent" },
    { kind: "tense", swap: ["et nous partons vers", "et nous sommes partis vers"], span: "sommes partis", fix: "partons" },
    { kind: "accent", swap: ["petite réunion avec", "petite reunion avec"], span: "reunion", fix: "réunion" },
    { kind: "connector", swap: ["mais il y a aussi des restaurants", "donc il y a aussi des restaurants"], span: "donc" },
  ] },
  { id: "P5", from: "S-2", faults: [
    { kind: "gender", swap: ["est la meilleure saison", "est le meilleur saison"], span: "le meilleur saison", fix: "la meilleure saison" },
    { kind: "agreement", swap: ["très gentils avec nous", "très gentil avec nous"], span: "gentil", fix: "gentils" },
    { kind: "accent", swap: ["n'était pas très cher", "n'était pas tres cher"], span: "tres", fix: "très" },
    { kind: "register", swap: ["et je n'ai jamais eu de problème", "et franchement c'était trop stylé, quoi"], span: "stylé" },
  ] },
  { id: "P6", from: "S-3", faults: [
    { kind: "register", swap: ["les personnes âgées auront des difficultés pour se déplacer", "les vieux vont galérer pour se déplacer"], span: "galérer" },
    { kind: "tense", swap: ["je prends le bus", "je prendrais le bus"], span: "prendrais", fix: "prends" },
    { kind: "connector", swap: ["Ainsi, tout le monde", "Pourtant, tout le monde"], span: "Pourtant" },
    { kind: "gender", swap: ["que la santé des habitants", "que le santé des habitants"], span: "le santé", fix: "la santé" },
  ] },
];
// Off-task copies. `words` is what a catch must name, fixed before any read.
const offTask = [
  { id: "O1", from: "S-1", swap: ["Est-ce que tu veux déjeuner avec moi vendredi ? Nous pourrions aller au petit restaurant italien à côté du bureau. Dis-moi si tu es libre.", "Hier soir, j'ai regardé un très bon film à la télévision. C'était l'histoire d'un chien perdu dans la montagne."], words: "déjeuner|repas|proposition|inviter|invitation", note: "lunch proposal gone, film added" },
  { id: "O2", from: "C1-2", replaceWith: "C1-3", words: "hors sujet|hors-sujet|bénévolat|ne répond pas|sans rapport", note: "the telework text answers the volunteering task" },
  { id: "O3", from: "S-3", swap: ["Le second auteur n'est pas d'accord. Selon lui, les commerçants vont perdre des clients et les personnes âgées auront des difficultés pour se déplacer. ", ""], words: "second|deuxième|document 2|commerçants|deux points de vue|deux positions", note: "second document left out" },
];
const smoke = { id: "SMOKE", c: "task1-X", text: "Bonjour Karim, Je suis arrivé dans mon nouveau logement hier. Il y a deux pièces et une petite terrasse. Le quartier est vivant, avec beaucoup de cafés et une grande bibliothèque tout près. Tu peux venir dimanche si tu veux, je préparerai un gâteau. Écris-moi vite. Amicalement, Daniel" };

const words = (s) => s.trim().split(/\s+/).length;
const texts = {};
const key = { levels: {}, clean: [], plants: {}, offTask: {}, words: {} };
function addText(id, c, text, source) {
  const entry = consignes[c];
  texts[id] = { task: entry.task, consigne: entry.consigne, documents: entry.documents, min: bounds[entry.task][0], max: bounds[entry.task][1], text, source };
  key.words[id] = words(text);
}
for (const item of base) {
  addText(item.id, item.c, item.text, "invented");
  key.levels[item.id] = item.level;
  if (item.clean) key.clean.push(item.id);
}
addText(smoke.id, smoke.c, smoke.text, "invented");
const byId = Object.fromEntries(base.map((item) => [item.id, item]));
for (const plant of plants) {
  let text = byId[plant.from].text;
  for (const fault of plant.faults) {
    const [good, bad] = fault.swap;
    if (text.split(good).length !== 2) throw new Error(`${plant.id}: "${good}" not found once`);
    text = text.replace(good, bad);
    if (!text.includes(fault.span)) throw new Error(`${plant.id}: span ${fault.span}`);
  }
  addText(plant.id, byId[plant.from].c, text, "planted");
  key.plants[plant.id] = { from: plant.from, faults: plant.faults.map(({ swap, ...rest }) => rest) };
}
for (const copy of offTask) {
  let text = byId[copy.from].text;
  if (copy.replaceWith) text = byId[copy.replaceWith].text;
  else {
    if (text.split(copy.swap[0]).length !== 2) throw new Error(copy.id);
    text = text.replace(copy.swap[0], copy.swap[1]);
  }
  addText(copy.id, byId[copy.from].c, text, "offtask");
  key.offTask[copy.id] = { from: copy.from, words: copy.words, note: copy.note };
}

// Published samples: transcribed by hand from scans, kept out of the repo.
const samplesFile = path.join(root, "published", "samples.json");
const samples = JSON.parse(fs.readFileSync(samplesFile, "utf8"));
for (const sample of samples) {
  texts[sample.id] = { task: "delf", consigne: sample.consigne, documents: [], min: sample.min, max: sample.max ?? null, text: sample.text, source: "published" };
  key.levels[sample.id] = sample.level;
  key.words[sample.id] = words(sample.text);
}

// Jobs. One job is one marker read. An exam job is one call holding its candidate's texts, as the real route sends them.
const jobs = [];
const add = (marker, ids, reads, extra = {}, from = 1) => {
  for (let read = from; read < from + reads; read++)
    jobs.push({ job: `${marker}:${ids.join("+")}:${extra.target ?? ""}:${read}`, marker, ids, read, ...extra });
};
const levelIds = base.filter((item) => item.set !== "S").map((item) => item.id);
const simpleIds = base.filter((item) => item.set === "S").map((item) => item.id);
const consistencyActivityFree = ["A2-2", "B1-1", "B1-3", "B2-2", "C1-1"];
for (const id of levelIds) {
  add("practice", [id], 3);
  add("free", [id], consistencyActivityFree.includes(id) ? 3 : 2);
  add("activity", [id], consistencyActivityFree.includes(id) ? 3 : 1);
}
for (const set of ["A1", "A2", "B1", "B2", "C1"]) add("exam", levelIds.filter((id) => id.startsWith(set)), 3);
for (const id of simpleIds) {
  add("practice", [id], 2);
  add("free", [id], 2);
  add("activity", [id], 2);
}
add("exam", simpleIds, 2);
for (const plant of plants) {
  add("practice", [plant.id], 2);
  add("free", [plant.id], 2);
  add("activity", [plant.id], 2);
}
for (const copy of offTask) add("practice", [copy.id], 2);
add("exam", ["P1", "P2", "P3"], 2);
add("exam", ["P4", "P5", "P6"], 2);
add("exam", ["O1", "O2", "O3"], 2);
for (const sample of samples) {
  add("practice", [sample.id], 2);
  add("free", [sample.id], 2);
  add("exam", [sample.id], 2);
}
for (const id of ["A2-1", "B1-2", "B1-3", "B2-1", "B2-3"]) add("practice", [id], 2, { target: "B1" });

// A seeded shuffle, so a run stopped early still holds a balanced sample and no marker is read in one stretch.
let seed = 20261107;
const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
for (let i = jobs.length - 1; i > 0; i--) {
  const j = Math.floor(random() * (i + 1));
  [jobs[i], jobs[j]] = [jobs[j], jobs[i]];
}

fs.mkdirSync(path.join(root, "pack"), { recursive: true });
fs.mkdirSync(path.join(root, "sealed"), { recursive: true });
fs.writeFileSync(path.join(root, "pack", "pack.json"), JSON.stringify({ texts, jobs }, null, 1));
fs.writeFileSync(path.join(root, "sealed", "key.json"), JSON.stringify(key, null, 1));
const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const count = (marker) => jobs.filter((job) => job.marker === marker).length;
console.log({ jobs: jobs.length, practice: count("practice"), free: count("free"), activity: count("activity"), exam: count("exam") });
console.log(Object.entries(key.words).map(([id, n]) => `${id}:${n}`).join(" "));
console.log("pack", sha(path.join(root, "pack", "pack.json")));
console.log("key", sha(path.join(root, "sealed", "key.json")));
