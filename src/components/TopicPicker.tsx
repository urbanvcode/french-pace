"use client";

import { useMemo, useState } from "react";
import { Dice5, Search, Sparkles } from "lucide-react";

import { ALL_PRESET_TOPICS, TOPIC_CATEGORIES } from "@/lib/topic-catalog";
export { ALL_PRESET_TOPICS, TOPIC_CATEGORIES } from "@/lib/topic-catalog";

export default function TopicPicker({
  value,
  onChange,
  topics,
  optional = true,
  onRandom,
}: {
  value: string;
  onChange: (value: string) => void;
  topics?: readonly string[] | string[];
  optional?: boolean;
  onRandom?: () => void;
}) {
  const [enabled, setEnabled] = useState(Boolean(value));
  const [category, setCategory] = useState<string>("daily");
  const [search, setSearch] = useState<string>("");

  const baseList = useMemo(() => {
    if (search.trim() !== "" || category === "all") {
      return topics && topics.length > 0
        ? Array.from(new Set([...topics, ...ALL_PRESET_TOPICS]))
        : ALL_PRESET_TOPICS;
    }
    const cat = TOPIC_CATEGORIES.find((c) => c.id === category);
    return cat ? cat.topics : ALL_PRESET_TOPICS;
  }, [category, topics, search]);

  const filteredTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((t) => t.toLowerCase().includes(q));
  }, [baseList, search]);

  function random() {
    onChange("");
    setEnabled(false);
    onRandom?.();
  }

  return (
    <div className="topic-picker">
      {optional && (
        <label className="generation-toggle">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked);
              if (!e.target.checked) onChange("");
            }}
          />
          <span>
            <Sparkles size={18} />
            <span>
              <b>Choisir un thème · facultatif</b>
              <small>
                Sans sélection, l’IA invente un sujet original hors du
                catalogue.
              </small>
            </span>
          </span>
        </label>
      )}
      {(!optional || enabled) && (
        <>
          <div className="row between topic-picker-header">
            <div className="row align-center gap-sm">
              <Sparkles size={16} className="text-accent" />
              <b>Thème d’apprentissage</b>
            </div>
            <button
              type="button"
              className="topic-random"
              onClick={random}
              title="Laisser l’IA inventer un sujet inédit"
            >
              <Dice5 size={14} />
              Surprenez-moi
            </button>
          </div>

          <div className="topic-category-nav">
            <button
              type="button"
              className={category === "all" ? "active" : ""}
              onClick={() => {
                setCategory("all");
              }}
            >
              Tous ({ALL_PRESET_TOPICS.length})
            </button>
            {TOPIC_CATEGORIES.map((c) => (
              <button
                type="button"
                key={c.id}
                className={category === c.id ? "active" : ""}
                onClick={() => {
                  setCategory(c.id);
                }}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="topic-filter-row">
            <div className="topic-search-wrap">
              <Search size={14} className="topic-search-icon" />
              <input
                type="text"
                className="topic-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer les thèmes (ex. santé, travail, voyage…)"
              />
              {search && (
                <button
                  type="button"
                  className="topic-search-clear"
                  onClick={() => setSearch("")}
                  aria-label="Effacer la recherche"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div className="topic-chips">
            {filteredTopics.map((topic) => (
              <button
                type="button"
                key={topic}
                className={value === topic ? "active" : ""}
                onClick={() => onChange(topic)}
              >
                {topic}
              </button>
            ))}
            {filteredTopics.length === 0 && (
              <span className="small muted">
                Aucun thème prédéfini ne correspond à cette recherche. Tapez
                votre thème ci-dessous.
              </span>
            )}
          </div>

          <label className="field">
            <span>Ou écrivez votre propre thème personnalisé</span>
            <input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Ex. la recherche d’appartement à Montréal, les démarches préfecture…"
              maxLength={180}
            />
          </label>
        </>
      )}
    </div>
  );
}
