export default function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 65
      ? "bg-emerald-100 text-emerald-800"
      : score >= 35
        ? "bg-amber-100 text-amber-800"
        : "bg-red-100 text-red-800";

  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${color}`}>
      {score}/100
    </span>
  );
}
