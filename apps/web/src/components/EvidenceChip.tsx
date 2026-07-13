import type { Evidence } from "../types";

const SOURCE_LABEL: Record<Evidence["source_type"], string> = {
  hydra: "Policy",
  youcom: "Web",
  precedent: "Precedent",
};

const SOURCE_COLOR: Record<Evidence["source_type"], string> = {
  hydra: "bg-blue-50 text-blue-700 border-blue-200",
  youcom: "bg-amber-50 text-amber-700 border-amber-200",
  precedent: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export default function EvidenceChip({ evidence }: { evidence: Evidence }) {
  const content = (
    <span
      id={`evidence-${evidence.id}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${SOURCE_COLOR[evidence.source_type]}`}
      title={evidence.snippet}
    >
      <span className="font-mono">E{evidence.id}</span>
      <span>{SOURCE_LABEL[evidence.source_type]}</span>
      <span className="opacity-60">{Math.round(evidence.score * 100)}%</span>
    </span>
  );

  if (evidence.url) {
    return (
      <a href={evidence.url} target="_blank" rel="noreferrer" className="hover:opacity-80">
        {content}
      </a>
    );
  }
  return content;
}
