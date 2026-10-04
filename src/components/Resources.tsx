import { ArrowUpRight, PlayCircle } from "lucide-react";
import type { LearningResource } from "@/lib/resources";
export default function Resources({ items }: { items: LearningResource[] }) {
  return (
    <div className="resource-grid">
      {items.map((r) => (
        <article className="panel resource-card" key={r.title}>
          <div className="row between">
            <span className="eyebrow">{r.source}</span>
            <PlayCircle size={21} className="muted" />
          </div>
          <h3>{r.title}</h3>
          <div className="row small">
            <span className="badge">{r.levels}</span>
            <span className="muted">{r.format}</span>
          </div>
          <p className="muted small">{r.description}</p>
          <div className="resource-routine">
            <b>Votre routine de pratique</b>
            <p>{r.routine}</p>
          </div>
          <a
            className="button small"
            href={r.url}
            target="_blank"
            rel="noreferrer"
          >
            Explore resource <ArrowUpRight size={14} />
          </a>
        </article>
      ))}
    </div>
  );
}
