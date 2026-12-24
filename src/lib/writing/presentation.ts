// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  COACH_VOICE,
  validateAssistResult,
  type AssistAction,
  type AssistContent,
} from "./assistance";

export function parseWritingBrief(instructions: string) {
  const lines = instructions
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const narrative: string[] = [],
    requirements: string[] = [],
    lengthNotes: string[] = [];
  let inRequirements = false;
  for (const line of lines) {
    if (
      /^(?:longueur (?:attendue|demandée)|nombre de mots|entre \d+ et \d+ mots)/i.test(
        line,
      )
    ) {
      lengthNotes.push(line);
      continue;
    }
    if (
      /^(?:(?:dans|pour) votre|votre (?:lettre|message|texte|réponse)|(?:les )?(?:éléments|expressions|points)).*(?:inclure|suivants|suivantes|traiter|utiliser|:)/i.test(
        line,
      ) &&
      /:\s*$/.test(line)
    ) {
      inRequirements = true;
      continue;
    }
    const bullet = line.match(/^(?:[-•*]|\d+[.)])\s+(.+)/);
    if (bullet || inRequirements) requirements.push(bullet ? bullet[1] : line);
    else narrative.push(line);
  }
  const scene =
    narrative.join("\n\n") || (requirements.length ? "" : instructions);
  const context = scene.match(
    /^(Vous (?:êtes|travaillez|habitez|avez|venez)[^.!?]+[.!?])\s+([\s\S]+)$/,
  );
  return {
    scene: context ? context[1] : scene,
    task: context ? context[2] : "",
    requirements,
    lengthNotes,
  };
}

const normalized = (value: string) =>
  value
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fr");

/** An explanation belongs to its quoted passage, never its array position. */
export function exampleParagraphs(result: AssistContent) {
  return result.content
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => {
      const paragraph = normalized(text);
      const notes = result.analysis.sections.filter((section) => {
        const quote = normalized(section.excerpt);
        return quote.length > 0 && paragraph.includes(quote);
      });
      return { text, notes };
    });
}

export function ideaCards(result: AssistContent) {
  if (result.ideas?.length) return result.ideas;
  return result.content
    .split(/\n+/)
    .map((text) => text.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter(Boolean)
    .map((proposal) => ({ title: "", proposal, benefit: "", example: "" }));
}

export function validateGeneratedAid(action: AssistAction, input: unknown) {
  const result = validateAssistResult(action, input);
  if (action === "ideas" && result.ideas.length !== 5)
    throw new Error(
      "Les pistes reçues sont incomplètes. La version précédente est conservée.",
    );
  if (action === "outline" && !result.plan.length)
    throw new Error("Le plan reçu est incomplet.");
  if (action === "model_answer") {
    const paragraphs = exampleParagraphs(result);
    if (
      result.englishTranslation.trim().length < 20 ||
      result.englishTranslation.split(/\n\s*\n/).filter((p) => p.trim())
        .length !== paragraphs.length
    )
      throw new Error(
        "La traduction anglaise du modèle est incomplète. La version précédente est conservée.",
      );
    const quotes = result.analysis.sections.map((section) =>
      normalized(section.excerpt),
    );
    if (
      result.analysis.sections.length < paragraphs.length ||
      paragraphs.some((paragraph) => paragraph.notes.length === 0) ||
      new Set(quotes).size !== quotes.length ||
      quotes.some(
        (quote) =>
          paragraphs.filter((paragraph) =>
            normalized(paragraph.text).includes(quote),
          ).length !== 1,
      )
    )
      throw new Error(
        "Les explications du modèle ne correspondent pas à ses paragraphes. La version précédente est conservée.",
      );
  }
  return result;
}

export const ideasInstruction = `${COACH_VOICE} Propose 5 pistes distinctes adaptées à la consigne. Remplis ideas avec title (2 à 5 mots simples), proposal (une action ou idée concrète), benefit (en une phrase, ce que cette idée apporte à son texte ou à la personne qui le lira), example (une seule phrase possible pour l'illustrer). Une piste n'est ni une obligation ni une réponse complète; indique dans content qu'il faut choisir seulement les pistes utiles à la tâche et à sa longueur. N'invente pas de statistiques ni de faits attribués à une source. Évite les titres répétés et le jargon.`;
export const outlineInstruction = `${COACH_VOICE} Construis une progression adaptée au genre et à la longueur. Remplis plan avec 2 à 5 étapes : title court et sans numéro, purpose (une phrase simple : à quoi sert cette partie), guidance (ce que l'élève doit apporter avec ses propres idées), example (une phrase de démarrage brève), connectors (0 à 3 expressions réellement pertinentes à ce rôle). Ne transforme pas une formule proposée en obligation si la consigne ne l'exige pas. Pour une réponse courte, évite de réserver une grande partie du budget de mots aux salutations. Ne mélange pas formules de politesse et connecteurs logiques; laisse connectors vide si aucun ne convient. content dit le plan en une phrase simple.`;
export const exampleInstruction = `${COACH_VOICE} Écris un modèle pédagogique complet au niveau demandé, respectant la consigne et la longueur. englishTranslation est la traduction anglaise complète et fidèle de content, avec exactement le même nombre de paragraphes, séparés par une ligne vide et dans le même ordre. Ne traduis pas les conseils ni les repères dans ce champ. content est le texte seul, en paragraphes naturels séparés par une ligne vide, sans titre ni markdown. analysis.sections contient un repère par paragraphe, y compris ouverture et fin lorsqu'il y en a : label court, purpose expliquant concrètement ce que le passage accomplit, excerpt copié exactement du paragraphe correspondant et uniquement de celui-ci. Ne décale pas les repères si une salutation occupe son propre paragraphe. Cite dans analysis.connectors seulement les connecteurs présents et explique leur rôle dans CE texte; importantWords contient 5 à 8 mots ou expressions présents, avec leur intérêt dans ce contexte. languageChoices contient 2 à 4 explications concrètes sur le registre ou la formulation. Ne présente jamais une formule facultative comme une exigence officielle.`;
