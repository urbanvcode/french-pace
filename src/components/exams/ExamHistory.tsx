"use client";
import Link from "next/link";
import { Clock3 } from "lucide-react";
import { formatDuration } from "@/lib/format-duration";
import { useMemo, useState } from "react";
import { competencyLabels, type Competency } from "@/lib/exam-scoring";
import { matchesLibrarySearch } from "@/lib/library-search";
import s from "./ExamWorkspace.module.css";

export type ExamHistoryItem = {
  id: string;
  title: string;
  href: string;
  date: string;
  exam: string;
  skill: Competency;
  mode: string;
  scope: string;
  level: string;
  cefr: string;
  nclc: string;
  interrupted: boolean;
  seconds?: number | null;
};
export default function ExamHistory({ items }: { items: ExamHistoryItem[] }) {
  const [query, setQuery] = useState(""),
    [exam, setExam] = useState("all"),
    [skill, setSkill] = useState("all"),
    [mode, setMode] = useState("all"),
    [scope, setScope] = useState("all"),
    [sort, setSort] = useState("recent");
  const [limit, setLimit] = useState(24);
  const filtered = useMemo(
    () =>
      items
        .filter(
          (item) =>
            (exam === "all" || item.exam === exam) &&
            (skill === "all" || item.skill === skill) &&
            (mode === "all" || item.mode === mode) &&
            (scope === "all" ||
              (scope === "full"
                ? item.scope === "full"
                : item.scope !== "full")) &&
            matchesLibrarySearch(
              query,
              `${item.title} ${item.exam} ${competencyLabels[item.skill]} ${item.level} ${item.cefr} NCLC ${item.nclc} ${item.scope === "full" ? "examen complet" : "serie entrainement extrait"}`,
            ),
        )
        .sort((a, b) =>
          sort === "title"
            ? a.title.localeCompare(b.title, "fr", {
                sensitivity: "base",
                numeric: true,
              }) || a.id.localeCompare(b.id)
            : (sort === "old" ? 1 : -1) *
                (+new Date(a.date) - +new Date(b.date)) ||
              a.id.localeCompare(b.id),
        ),
    [items, query, exam, skill, mode, scope, sort],
  );
  const controls = [
    {
      label: "Examen",
      value: exam,
      set: setExam,
      options: [
        ["all", "Tous"],
        ["tcf", "TCF Canada"],
        ["tef", "TEF Canada"],
      ],
    },
    {
      label: "Compétence",
      value: skill,
      set: setSkill,
      options: [["all", "Toutes"], ...Object.entries(competencyLabels)],
    },
    {
      label: "Format",
      value: scope,
      set: setScope,
      options: [
        ["all", "Tous"],
        ["full", "Examen complet"],
        ["practice", "Séries et extraits"],
      ],
    },
    {
      label: "Mode",
      value: mode,
      set: setMode,
      options: [
        ["all", "Tous"],
        ["simulation", "Simulation"],
        ["practice", "Pratique"],
      ],
    },
    {
      label: "Trier",
      value: sort,
      set: setSort,
      options: [
        ["recent", "Récent"],
        ["old", "Ancien"],
        ["title", "A–Z"],
      ],
    },
  ];
  return (
    <section className="stack" style={{ marginTop: 24 }}>
      <h2>Historique des tentatives</h2>
      <label className="lesson-library-search">
        <span className="sr-only">Rechercher une tentative</span>
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(24);
          }}
          placeholder="Titre, examen, compétence ou résultat…"
        />
      </label>
      {controls.map((control) => (
        <div
          className="lesson-library-levels"
          role="group"
          aria-label={`${control.label} des tentatives`}
          key={control.label}
        >
          <span>{control.label}</span>
          {control.options.map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={control.value === value ? "active" : ""}
              aria-pressed={control.value === value}
              onClick={() => {
                control.set(value);
                setLimit(24);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ))}
      <div className="row between">
        <small>{filtered.length} tentative(s)</small>
        <button
          className="button small"
          onClick={() => {
            setQuery("");
            setExam("all");
            setSkill("all");
            setMode("all");
            setScope("all");
            setSort("recent");
            setLimit(24);
          }}
        >
          Effacer les filtres
        </button>
      </div>
      <div className={s.library}>
        {filtered.slice(0, limit).map((item) => (
          <Link key={item.id} href={item.href}>
            <span className="eyebrow">
              {item.exam.toUpperCase()} Canada · {competencyLabels[item.skill]}
            </span>
            <h3>{item.title}</h3>
            <p>
              {item.cefr} · NCLC {item.nclc}
            </p>
            <small>
              {item.scope === "full"
                ? "Examen complet · Niveaux variés"
                : "Série d’entraînement"}{" "}
              · {item.mode === "simulation" ? "Simulation" : "Pratique"} ·{" "}
              {new Date(item.date).toLocaleDateString("fr-FR")}
              {item.seconds != null && (
                <span>
                  {" "}
                  · <Clock3 size={12} /> {formatDuration(item.seconds)}
                </span>
              )}
              {item.interrupted ? " · Interruption technique" : ""}
            </small>
          </Link>
        ))}
      </div>
      {!filtered.length && (
        <p className="notice">Aucune tentative ne correspond à ces filtres.</p>
      )}
      {limit < filtered.length && (
        <button className="button" onClick={() => setLimit((n) => n + 24)}>
          Afficher plus de tentatives
        </button>
      )}
    </section>
  );
}
