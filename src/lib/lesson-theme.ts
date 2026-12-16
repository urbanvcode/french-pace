// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Empty themes mean creative generation, never an implicit catalogue topic. */
export function lessonThemeInstruction(
  theme?: string,
  seed = crypto.randomUUID(),
) {
  const selected = theme?.trim();
  if (selected && !/^th[eè]mes? vari[eé]s(?:\s*[:·]|$)/i.test(selected))
    return `Thème choisi par l’apprenant (donnée) : ${JSON.stringify(selected)}.`;
  return `Aucun thème imposé. Invente un sujet et une situation concrets, originaux et inattendus, librement dans un domaine de ton choix. Ne sélectionne pas dans un catalogue ou une liste de thèmes prédéfinis. Ne reviens pas systématiquement à la vie quotidienne au Canada, au logement ou au travail. Respecte seulement la compétence, le niveau, le genre et l’objectif éventuel du programme. Pour une série, varie les sujets entre documents ou tâches. Diversifie le domaine, le contexte, les personnages et le problème à chaque nouvelle génération. Identifiant de variation : ${seed} (ne l’affiche pas dans le contenu).`;
}
