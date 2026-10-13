import {
  Check,
  Mail,
  BookOpenText,
  MessagesSquare,
  PenLine,
  Timer,
} from "lucide-react";
import { writingBounds } from "@/lib/generated-content";
import styles from "./WritingTaskOptions.module.css";

const options = {
  tcf: [
    {
      id: "task1",
      label: "Tâche 1",
      genre: "Message à un destinataire",
      goal: "Décrire, raconter ou expliquer",
      detail: "Situation pratique · registre adapté",
      icon: Mail,
    },
    {
      id: "task2",
      label: "Tâche 2",
      genre: "Récit ou compte rendu",
      goal: "Relater une expérience et la commenter",
      detail: "Texte structuré · avis personnel",
      icon: BookOpenText,
    },
    {
      id: "task3",
      label: "Tâche 3",
      genre: "Comparaison et opinion",
      goal: "Comparer deux points de vue",
      detail: "Deux documents · position argumentée",
      icon: MessagesSquare,
    },
  ],
  tef: [
    {
      id: "sectionA",
      label: "Section A",
      genre: "Suite d’un article",
      goal: "Poursuivre un récit de façon cohérente",
      detail: "Article ou fait divers · chronologie",
      icon: BookOpenText,
      minutes: 25,
    },
    {
      id: "sectionB",
      label: "Section B",
      genre: "Point de vue argumenté",
      goal: "Exprimer et justifier une opinion",
      detail: "Arguments · exemples pertinents",
      icon: MessagesSquare,
      minutes: 35,
    },
  ],
  general: [
    {
      id: "opinion",
      label: "Opinion",
      genre: "Texte argumenté",
      goal: "Défendre une idée clairement",
      detail: "Arguments et exemples · progression logique",
      icon: MessagesSquare,
    },
    {
      id: "email",
      label: "Courriel",
      genre: "Message pratique",
      goal: "Écrire à un destinataire précis",
      detail: "Objectif clair · bon registre",
      icon: Mail,
    },
    {
      id: "summary",
      label: "Synthèse",
      genre: "Résumé organisé",
      goal: "Rassembler les idées essentielles",
      detail: "Reformulation · concision",
      icon: PenLine,
    },
  ],
};

export default function WritingTaskOptions({
  exam,
  value,
  onChange,
}: {
  exam: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const items = options[exam as keyof typeof options] || options.general;
  return (
    <div
      className={styles.options}
      role="group"
      aria-label="Type d’exercice d’écriture"
    >
      {items.map((option) => {
        const bounds = writingBounds(exam, option.id);
        const Icon = option.icon;
        return (
          <button
            type="button"
            key={option.id}
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className={`${styles.card} ${value === option.id ? styles.selected : ""}`}
          >
            <span className={styles.header}>
              <span className={styles.icon}>
                <Icon size={20} />
              </span>
              <b>{option.label}</b>
              <span className={styles.check}>
                {value === option.id && <Check size={14} />}
              </span>
            </span>
            <span className={styles.range}>
              <strong>
                {bounds.max ? `${bounds.min}–${bounds.max}` : `${bounds.min}+`}
              </strong>
              <span>
                mots{!bounds.max && <small>minimum requis</small>}
                {exam === "general" && <small>fourchette de pratique</small>}
              </span>
            </span>
            <span className={styles.genre}>{option.genre}</span>
            <span className={styles.goal}>{option.goal}</span>
            <span className={styles.footer}>
              {"minutes" in option && (
                <span className={styles.time}>
                  <Timer size={13} />
                  {option.minutes} min
                </span>
              )}
              <span>{option.detail}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
