// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import { TrainTaskIcon } from "@/components/ui/icons";
import ExpressionLibrary from "./ExpressionLibrary";
import ExerciseStudio from "./ExerciseStudio";
import s from "./Expressions.module.css";

/** Expressions (12.9): the library, then « À vous de jouer » with the exercise studio on its theme. */
export default function ExpressionsWorkspace() {
  const [category, setCategory] = useState("Tous");
  return (
    <div className={s.workspace}>
      <ExpressionLibrary selected={category} onSelect={setCategory} />
      <Surface as="section" material="panel" padding="none" id="expression-practice" className={s.practice} aria-labelledby="expression-practice-title">
        <div className={s.head}>
          <RowMark icon={TrainTaskIcon} tone="vocabulary" size="lg" />
          <span className={s.stack}>
            <span className={`${t.meta} ${s.muted}`}>À vous de jouer</span>
            <h2 id="expression-practice-title" className={t.panelTitle}>Pratiquer {category === "Tous" ? "les expressions" : category.toLocaleLowerCase("fr")}</h2>
            <span className={`${t.meta} ${s.muted}`}>L’IA crée un exercice avec une expression de cette catégorie et explique votre réponse.</span>
          </span>
        </div>
        <ExerciseStudio key={category} initialSource="expression" expressionCategory={category} />
      </Surface>
    </div>
  );
}
