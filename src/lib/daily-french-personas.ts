// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { DailyFrenchContent } from "./daily-french";

/** Explicit casting for new scenes; stable, name-based casting for saved scenes. */
export function dailyFrenchPersonas(
  content: DailyFrenchContent,
  sceneId: string,
) {
  return [...new Set(content.turns.map((turn) => turn.speaker))].map(
    (name, index) => {
      const cast = content.personas?.find(
        (person) =>
          person.name.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"),
      );
      const female =
        /^(mme\.?|madame|mlle\.?|mademoiselle)\b/iu.test(name) ||
        /^(camille|claire|sophie|julie|marie|emma|léa|ines|inès|alice|sarah|chloé|nathalie|louise)\b/iu.test(
          name,
        );
      const male =
        /^(m\.|monsieur|malik|luc|paul|thomas|gabriel|hugo|antoine|nicolas|karim|youssef|alexandre)\b/iu.test(
          name,
        );
      return {
        name,
        gender:
          cast?.gender ??
          ((female
            ? "female"
            : male
              ? "male"
              : index % 2
                ? "female"
                : "male") as "female" | "male"),
        roleFrench: cast?.roleFrench ?? "Votre interlocuteur",
        seed: `${sceneId}:${name.toLocaleLowerCase("fr")}`,
      };
    },
  );
}
