import { Link } from "react-router-dom";
import type { Denial } from "../types";

const STATUS_STYLE: Record<Denial["status"], string> = {
  new: "bg-slate-100 text-slate-600 ring-slate-200",
  drafted: "bg-blue-50 text-blue-700 ring-blue-200",
  filed: "bg-amber-50 text-amber-700 ring-amber-200",
  resolved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

const PAYER_ACCENT: Record<string, string> = {
  aetna: "from-violet-500 to-violet-600",
  uhc: "from-blue-500 to-blue-600",
  cigna: "from-orange-500 to-orange-600",
  bcbs: "from-cyan-500 to-cyan-600",
  "cms-medicare": "from-slate-500 to-slate-600",
};

export default function DenialRow({ denial, payerName }: { denial: Denial; payerName: string }) {
  const initials = payerName.slice(0, 2).toUpperCase();
  const accent = PAYER_ACCENT[payerName.toLowerCase()] ?? "from-slate-400 to-slate-500";

  return (
    <Link
      to={`/denials/${denial.id}`}
      className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-slate-50"
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${accent} text-xs font-bold text-white shadow-sm`}
      >
        {initials}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-[13px] font-semibold text-slate-900">{denial.claim_number}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
            CARC {denial.carc_code}
          </span>
        </div>
        <div className="mt-0.5 truncate text-sm text-slate-500">
          {payerName} &middot; {denial.patient_ref}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="text-sm font-semibold tabular-nums text-slate-700">
          ${denial.billed_amount.toLocaleString()}
        </span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ring-inset ${STATUS_STYLE[denial.status]}`}>
          {denial.status}
        </span>
        <svg
          className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </Link>
  );
}
