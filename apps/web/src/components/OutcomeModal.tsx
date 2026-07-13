import { useState } from "react";
import type { OutcomeResult } from "../types";

type Props = {
  open: boolean;
  onClose: () => void;
  onSubmit: (result: OutcomeResult, notes?: string) => Promise<void>;
};

const RESULT_OPTIONS: { value: OutcomeResult; label: string }[] = [
  { value: "overturned", label: "Overturned (won)" },
  { value: "upheld", label: "Upheld (lost)" },
  { value: "partial", label: "Partial" },
];

export default function OutcomeModal({ open, onClose, onSubmit }: Props) {
  const [result, setResult] = useState<OutcomeResult>("overturned");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit() {
    setSubmitting(true);
    try {
      await onSubmit(result, notes || undefined);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
        <h2 className="text-lg font-semibold text-gray-900">Record outcome</h2>
        <p className="mt-1 text-sm text-gray-500">
          This feeds the learning loop — future appeals for this payer will cite this precedent.
        </p>

        <div className="mt-4 space-y-2">
          {RESULT_OPTIONS.map((opt) => (
            <label key={opt.value} className="flex items-center gap-2 text-sm text-gray-800">
              <input
                type="radio"
                name="result"
                value={opt.value}
                checked={result === opt.value}
                onChange={() => setResult(opt.value)}
              />
              {opt.label}
            </label>
          ))}
        </div>

        <textarea
          className="mt-4 w-full rounded border border-gray-300 p-2 text-sm"
          rows={3}
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="mt-5 flex justify-end gap-2">
          <button
            className="rounded px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            className="rounded bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? "Saving..." : "Save outcome"}
          </button>
        </div>
      </div>
    </div>
  );
}
