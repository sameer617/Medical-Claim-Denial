import { Link } from "react-router-dom";
import type { Denial } from "../types";

const STATUS_COLOR: Record<Denial["status"], string> = {
  new: "bg-gray-100 text-gray-700",
  drafted: "bg-blue-100 text-blue-700",
  filed: "bg-amber-100 text-amber-700",
  resolved: "bg-emerald-100 text-emerald-700",
};

export default function DenialRow({ denial, payerName }: { denial: Denial; payerName: string }) {
  return (
    <Link
      to={`/denials/${denial.id}`}
      className="flex items-center justify-between border-b border-gray-100 px-4 py-3 hover:bg-gray-50"
    >
      <div>
        <div className="font-medium text-gray-900">{denial.claim_number}</div>
        <div className="text-sm text-gray-500">
          {payerName} &middot; CARC {denial.carc_code} &middot; {denial.patient_ref}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm text-gray-600">${denial.billed_amount.toLocaleString()}</span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COLOR[denial.status]}`}>
          {denial.status}
        </span>
      </div>
    </Link>
  );
}
