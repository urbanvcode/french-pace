"use client";
import { useState } from "react";
import ExpressionLibrary from "./ExpressionLibrary";
import ExerciseStudio from "./ExerciseStudio";

export default function ExpressionsWorkspace() {
  const [category, setCategory] = useState("Tous");
  return <div className="stack"><ExpressionLibrary selected={category} onSelect={setCategory} /><section id="expression-practice" className="panel stack" style={{ marginTop: "1rem" }}><div><span className="eyebrow">À VOUS DE JOUER</span><h2>Pratiquer {category === "Tous" ? "les expressions" : category.toLocaleLowerCase("fr")}</h2><p className="small muted">L'IA crée un exercice avec une expression de cette catégorie et explique votre réponse.</p></div><ExerciseStudio key={category} initialSource="expression" expressionCategory={category} /></section></div>;
}
