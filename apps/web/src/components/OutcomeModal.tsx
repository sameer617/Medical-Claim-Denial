import { useState } from "react";
import type { OutcomeResult } from "../types";

type Props = {
  open: boolean;
  onClose: () => void;
  onSubmit: (result: OutcomeResult, notes?: string) => Promise<void>;
};

const RESULT_OPTIONS: { value: OutcomeResult; label: string; hint: string; accent: string }[] = [
  { value: "overturned", label: "Overturned", hint: "Appeal won — payer reversed the denial", accent: "emerald" },
  { value: "upheld", label: "Upheld", hint: "Appeal lost — denial stands", accent: "red" },
  { value: "partial", label: "Partial", hint: "Some services approved, some denied", accent: "amber" },
];

const ACCENT_STYLE: Record<string, string> = {
  emerald: "border-emerald-300 bg-emerald-50 ring-emerald-500",
  red: "border-red-300 bg-red-50 ring-red-500",
  amber: "border-amber-300 bg-amber-50 ring-amber-500",
};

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md animate-slide-up rounded-2xl bg-white p-6 shadow-popover">
        <h2 className="text-lg font-bold text-slate-900">Record outcome</h2>
        <p className="mt-1 text-sm text-slate-500">
          This feeds the learning loop &mdash; future appeals for this payer will cite this precedent.
        </p>

        <div className="mt-5 space-y-2">
          {RESULT_OPTIONS.map((opt) => {
            const selected = result === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-all ${
                  selected ? ACCENT_STYLE[opt.accent] + " ring-2" : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <input
                  type="radio"
                  name="result"
                  className="mt-0.5 h-4 w-4 accent-slate-800"
                  value={opt.value}
                  checked={selected}
                  onChange={() => setResult(opt.value)}
                />
                <div>
                  <div className="text-sm font-semibold text-slate-800">{opt.label}</div>
                  <div className="text-xs text-slate-500">{opt.hint}</div>
                </div>
              </label>
            );
          })}
        </div>

        <textarea
          className="input mt-4"
          rows={3}
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button className="btn-primary" onClick={handleSubmit} disabled={submitting}>
            {submitting && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {submitting ? "Saving…" : "Save outcome"}
          </button>
        </div>
      </div>
    </div>
  );
}
