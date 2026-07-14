export default function ScoreBadge({ score }: { score: number }) {
  const tier =
    score >= 65
      ? { ring: "ring-emerald-200", bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500", label: "Strong" }
      : score >= 35
        ? { ring: "ring-amber-200", bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500", label: "Moderate" }
        : { ring: "ring-red-200", bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500", label: "Weak" };

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-inset ${tier.bg} ${tier.text} ${tier.ring}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tier.dot}`} />
      {score}
      <span className="font-normal opacity-60">/100 &middot; {tier.label}</span>
    </span>
  );
}
