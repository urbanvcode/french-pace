"use client";
import {
  ArrowRight,
  Check,
  Pencil,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import styles from "./CreationSummary.module.css";
export type SummaryChoice = {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  step?: number;
};
export default function CreationSummary({
  title,
  level,
  progressive,
  choices,
  topic,
  instructions,
  onEdit,
  disabled,
}: {
  title: string;
  level: string;
  progressive: boolean;
  choices: SummaryChoice[];
  topic: string;
  instructions: string;
  onEdit: (step: number) => void;
  disabled: boolean;
}) {
  return (
    <section className={styles.summary} aria-label="Résumé de vos choix">
      <header className={styles.header}>
        <span className={styles.heroIcon}>
          <Sparkles size={23} />
        </span>
        <div>
          <span className="eyebrow">VOTRE SÉANCE EN UN COUP D’ŒIL</span>
          <h3>{title}</h3>
          <p>Vos choix sont prêts. Vous pouvez encore les ajuster.</p>
        </div>
        <span className={styles.level}>
          {progressive ? "Niveaux progressifs" : level}
        </span>
      </header>
      <div className={styles.flow} aria-hidden="true">
        <span>
          <Check size={12} /> Format choisi
        </span>
        <ArrowRight size={14} />
        <span>
          <Check size={12} /> Contenu défini
        </span>
        <ArrowRight size={14} />
        <span>Prêt à créer</span>
      </div>
      <div className={styles.grid}>
        {choices.map(({ label, value, detail, icon: Icon, step = 2 }) => (
          <article key={label} className={styles.choice}>
            <div className={styles.choiceTop}>
              <span className={styles.icon}>
                <Icon size={18} />
              </span>
              <span className={styles.label}>{label}</span>
              <button
                type="button"
                disabled={disabled}
                className={styles.edit}
                onClick={() => onEdit(step)}
                aria-label={"Modifier : " + label}
                title={"Modifier : " + label}
              >
                <Pencil size={13} />
              </button>
            </div>
            <strong>{value}</strong>
            {detail && <p>{detail}</p>}
          </article>
        ))}
      </div>
      <div className={styles.topic}>
        <div className={styles.topicTop}>
          <span className={styles.label}>SUJET OU DOCUMENT</span>
          <button
            type="button"
            className={styles.editText}
            disabled={disabled}
            onClick={() => onEdit(2)}
          >
            <Pencil size={12} /> Modifier
          </button>
        </div>
        <p>{topic}</p>
        {instructions && (
          <details>
            <summary>Consigne personnalisée</summary>
            <p>{instructions}</p>
          </details>
        )}
      </div>
    </section>
  );
}
