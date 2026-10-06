import { frequencyLabel } from "@/lib/frequency";

type UsageFrequency = "very_common" | "common" | "occasional" | "rare";
const estimates: Record<UsageFrequency, { label: string; segments: number }> = {
  very_common: { label: "Très fréquent", segments: 4 },
  common: { label: "Courant", segments: 3 },
  occasional: { label: "Occasionnel", segments: 2 },
  rare: { label: "Rare", segments: 1 },
};

export default function WordFrequencyIndicator({ rank, estimate }: { rank?: number; estimate?: UsageFrequency }) {
  const activeSegments = rank
    ? rank <= 500 ? 4 : rank <= 1500 ? 3 : rank <= 3000 ? 2 : 1
    : estimate ? estimates[estimate].segments : 0;
  const label = rank ? frequencyLabel(rank) : estimate ? estimates[estimate].label : frequencyLabel();
  const source = rank ? "Classement du corpus" : estimate ? "Estimation lexicale de l’IA" : "Fréquence inconnue";
  return (
    <span className={`word-frequency-indicator ${rank || estimate ? "is-ranked" : "is-unknown"}`} role="img" aria-label={`Fréquence d’usage : ${label}${estimate && !rank ? " (estimation IA)" : ""}`} title={`${source} : ${label}`}>
      <span className="word-frequency-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => <i key={segment} className={segment <= activeSegments ? "active" : ""} />)}
      </span>
      <span className="word-frequency-label">{label}</span>
    </span>
  );
}
