// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** One sentence in all its shapes. « + » before a piece: it wasn't in the plain sentence. « * » : the verb. */
export const SHAPES = ["oui", "non", "jamais", "question", "pronom"] as const;
export const SENTENCES: { name: string; en: Partial<Record<(typeof SHAPES)[number], string>>; fr: Partial<Record<(typeof SHAPES)[number], string[]>> }[] = [
  { name: "réserver", fr: { oui: ["Vous", "*aviez", "*réservé", "une table."], non: ["Vous", "+n’", "*aviez", "+pas", "*réservé", "+de", "table."], jamais: ["Vous", "+n’", "*aviez", "+jamais", "*réservé", "+de", "table."], question: ["+Est-ce que", "vous", "*aviez", "*réservé", "une table ?"], pronom: ["Vous", "+l’", "*aviez", "*réservée."] }, en: { oui: "You had booked a table.", non: "You hadn’t booked a table.", jamais: "You had never booked a table.", question: "Had you booked a table?", pronom: "You had booked it." } },
  { name: "aller", fr: { oui: ["Elle", "*était", "*allée", "au marché."], non: ["Elle", "+n’", "*était", "+pas", "*allée", "au marché."], jamais: ["Elle", "+n’", "*était", "+jamais", "*allée", "au marché."], question: ["+Est-ce qu’", "elle", "*était", "*allée", "au marché ?"], pronom: ["Elle", "+y", "*était", "*allée."] }, en: { oui: "She had gone to the market.", non: "She hadn’t gone to the market.", jamais: "She had never been to the market.", question: "Had she gone to the market?", pronom: "She had gone there." } },
  { name: "se lever", fr: { oui: ["Ils", "s’", "*étaient", "*levés", "tôt."], non: ["Ils", "+ne", "s’", "*étaient", "+pas", "*levés", "tôt."], jamais: ["Ils", "+ne", "s’", "*étaient", "+jamais", "*levés", "tôt."], question: ["+Est-ce qu’", "ils", "s’", "*étaient", "*levés", "tôt ?"] }, en: { oui: "They had got up early.", non: "They hadn’t got up early.", jamais: "They had never got up early.", question: "Had they got up early?" } },
];
export const TELL: Record<(typeof SHAPES)[number], { fr: string; en: string }> = {
  oui: { fr: "Avoir ou être, puis le participe passé.", en: "Avoir or être, then the past participle." },
  non: { fr: "Ne et pas entourent avoir ou être.", en: "Ne and pas go around avoir or être." },
  jamais: { fr: "Jamais prend la place de pas.", en: "Jamais takes the place of pas." },
  question: { fr: "Mettez « est-ce que » devant. Le reste ne change pas.", en: "Put “est-ce que” in front. Nothing else changes." },
  pronom: { fr: "Le petit mot va devant avoir ou être.", en: "The little word goes before avoir or être." },
};
/** Real things to say with it: the task, three ways to start, and one way to do it. */
export const SITUATIONS = [
  { where: { fr: "Au travail", en: "At work" }, task: { fr: "Vous arrivez en retard. Dites pourquoi.", en: "You’re late. Say why." }, starts: ["Désolé, j’*avais oublié*…", "Mon bus *était* déjà…", "Je n’*avais* pas *vu*…"], model: { fr: "Désolé pour le retard. J’*avais oublié* mes clés. Quand je suis ressorti, mon bus *était* déjà *parti*.", en: "Sorry I’m late. I *had forgotten* my keys. When I came back out, my bus *had* already *left*." } },
  { where: { fr: "Avec une amie", en: "With a friend" }, task: { fr: "Racontez une première fois.", en: "Tell her about a first time." }, starts: ["Avant ce jour, je n’*avais* jamais…", "On m’*avait dit* que…", "Je n’*avais* pas *compris*…"], model: { fr: "Avant ce voyage, je n’*avais* jamais *pris* l’avion. On m’*avait dit* que c’était facile. J’ai eu très peur !", en: "Before that trip, I *had* never *flown*. People *had told* me it was easy. I was terrified!" } },
  { where: { fr: "Au TCF, à l’oral", en: "In the TCF speaking test" }, task: { fr: "Racontez un problème pendant un voyage.", en: "Talk about a problem on a trip." }, starts: ["À l’aéroport, j’ai vu que j’*avais laissé*…", "Heureusement, … n’*était* pas encore…", "Si j’*avais su*…"], model: { fr: "À l’aéroport, j’ai vu que j’*avais laissé* mon passeport à la maison. Heureusement, ma sœur n’*était* pas encore *partie* au travail. Elle me l’a apporté.", en: "At the airport, I saw that I *had left* my passport at home. Luckily, my sister *had* not *left* for work yet. She brought it to me." } },
];
