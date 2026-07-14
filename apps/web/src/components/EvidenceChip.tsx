import type { Evidence } from "../types";

const SOURCE_LABEL: Record<Evidence["source_type"], string> = {
  hydra: "Policy",
  youcom: "Web",
  precedent: "Precedent",
};

const SOURCE_STYLE: Record<Evidence["source_type"], string> = {
  hydra: "bg-blue-50 text-blue-700 ring-blue-200 hover:bg-blue-100",
  youcom: "bg-amber-50 text-amber-700 ring-amber-200 hover:bg-amber-100",
  precedent: "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100",
};

export default function EvidenceChip({ evidence }: { evidence: Evidence }) {
  const content = (
    <span
      id={`evidence-${evidence.id}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${SOURCE_STYLE[evidence.source_type]}`}
      title={evidence.snippet}
    >
      <span className="font-mono font-semibold">E{evidence.id}</span>
      <span className="opacity-80">{SOURCE_LABEL[evidence.source_type]}</span>
      <span className="opacity-50">{Math.round(evidence.score * 100)}%</span>
    </span>
  );

  if (evidence.url) {
    return (
      <a href={evidence.url} target="_blank" rel="noreferrer" className="inline-block">
        {content}
      </a>
    );
  }
  return content;
}
