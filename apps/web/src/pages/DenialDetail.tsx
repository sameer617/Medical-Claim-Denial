import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { insforge } from "../lib/insforge";
import { api } from "../lib/api";
import EvidenceChip from "../components/EvidenceChip";
import ScoreBadge from "../components/ScoreBadge";
import OutcomeModal from "../components/OutcomeModal";
import type { Appeal, Denial, Evidence, OutcomeResult, Payer } from "../types";

export default function DenialDetail() {
  const { id } = useParams<{ id: string }>();
  const denialId = Number(id);

  const [denial, setDenial] = useState<Denial | null>(null);
  const [payer, setPayer] = useState<Payer | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [appeal, setAppeal] = useState<Appeal | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const [regenerateHint, setRegenerateHint] = useState("");

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [denialId]);

  async function load() {
    setError(null);
    try {
      const { data: denialRow, error: dErr } = await insforge.database
        .records("denials")
        .select("*")
        .eq("id", denialId)
        .single();
      if (dErr) throw new Error(dErr.message);
      const d = denialRow as Denial;
      setDenial(d);

      const [{ data: payerRow }, { data: evidenceRows }, { data: appealRows }] = await Promise.all([
        insforge.database.records("payers").select("*").eq("id", d.payer_id).single(),
        insforge.database.records("evidence").select("*").eq("denial_id", denialId),
        insforge.database.records("appeals").select("*").eq("denial_id", denialId).order("version", { ascending: false }),
      ]);
      setPayer((payerRow as Payer) ?? null);
      setEvidence((evidenceRows ?? []) as Evidence[]);
      setAppeal(((appealRows ?? []) as Appeal[])[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load denial");
    }
  }

  async function handleResearch() {
    setBusy("research");
    setError(null);
    try {
      const newEvidence = await api.research(denialId);
      setEvidence(newEvidence);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Research failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleDraft() {
    setBusy("draft");
    setError(null);
    try {
      const newAppeal = await api.draft(denialId);
      setAppeal(newAppeal);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Draft failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleRegenerate() {
    if (!appeal || !regenerateHint.trim()) return;
    setBusy("regenerate");
    setError(null);
    try {
      const newAppeal = await api.regenerate(appeal.id, regenerateHint.trim());
      setAppeal(newAppeal);
      setRegenerateHint("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Regenerate failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleOutcome(result: OutcomeResult, notes?: string) {
    if (!appeal) return;
    await api.outcome(appeal.id, result, notes);
    await load();
  }

  function renderDraftWithChips(md: string) {
    const parts = md.split(/(\[E\d+\])/g);
    return parts.map((part, i) => {
      const match = part.match(/^\[E(\d+)\]$/);
      if (match) {
        const ev = evidence.find((e) => e.id === Number(match[1]));
        return ev ? <EvidenceChip key={i} evidence={ev} /> : <span key={i}>{part}</span>;
      }
      return <span key={i}>{part}</span>;
    });
  }

  if (error && !denial) {
    return <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-red-700">{error}</div>;
  }
  if (!denial) {
    return <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-gray-500">Loading...</div>;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <a href="/" className="text-sm text-gray-500 hover:underline">
        &larr; Queue
      </a>

      <div className="mt-2 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{denial.claim_number}</h1>
          <p className="text-sm text-gray-500">
            {payer?.name ?? `Payer ${denial.payer_id}`} &middot; {denial.patient_ref} &middot; CARC {denial.carc_code}
            {denial.rarc_code ? ` / RARC ${denial.rarc_code}` : ""}
          </p>
        </div>
        {appeal && <ScoreBadge score={appeal.appealability_score} />}
      </div>

      <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-gray-700">Denial reason</h2>
        <p className="mt-1 text-sm text-gray-800">{denial.denial_reason_raw}</p>
        <div className="mt-2 text-sm text-gray-500">
          CPT: {denial.cpt_codes.join(", ") || "—"} &middot; ICD-10: {denial.icd_codes.join(", ") || "—"} &middot; Billed: $
          {denial.billed_amount.toLocaleString()}
        </div>
      </div>

      {error && <div className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="mt-4 flex gap-2">
        <button
          className="rounded bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
          onClick={handleResearch}
          disabled={busy !== null}
        >
          {busy === "research" ? "Researching..." : "Research evidence"}
        </button>
        <button
          className="rounded bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
          onClick={handleDraft}
          disabled={busy !== null || evidence.length === 0}
        >
          {busy === "draft" ? "Drafting..." : "Draft appeal"}
        </button>
      </div>

      {evidence.length > 0 && (
        <div className="mt-4">
          <h2 className="text-sm font-semibold text-gray-700">Evidence ({evidence.length})</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {evidence.map((e) => (
              <EvidenceChip key={e.id} evidence={e} />
            ))}
          </div>
        </div>
      )}

      {appeal && (
        <div className="mt-6 rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">Appeal draft (v{appeal.version})</h2>
            <span className="text-xs text-gray-400">{appeal.status}</span>
          </div>
          <p className="mt-1 text-xs italic text-gray-500">{appeal.rationale}</p>
          <div className="prose prose-sm mt-3 max-w-none whitespace-pre-wrap text-gray-800">
            {renderDraftWithChips(appeal.draft_md)}
          </div>

          <div className="mt-4 flex gap-2">
            <input
              className="flex-1 rounded border border-gray-300 px-2 py-1.5 text-sm"
              placeholder="Regeneration hint (e.g. 'emphasize medical necessity')"
              value={regenerateHint}
              onChange={(e) => setRegenerateHint(e.target.value)}
            />
            <button
              className="rounded border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
              onClick={handleRegenerate}
              disabled={busy !== null || !regenerateHint.trim()}
            >
              {busy === "regenerate" ? "Regenerating..." : "Regenerate"}
            </button>
          </div>

          {appeal.status !== "resolved" && (
            <button
              className="mt-4 rounded bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-600"
              onClick={() => setOutcomeOpen(true)}
            >
              Record outcome
            </button>
          )}
        </div>
      )}

      <OutcomeModal open={outcomeOpen} onClose={() => setOutcomeOpen(false)} onSubmit={handleOutcome} />
    </div>
  );
}
