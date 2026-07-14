import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { insforge } from "../lib/insforge";
import { api } from "../lib/api";
import AppShell from "../components/AppShell";
import EvidenceChip from "../components/EvidenceChip";
import ScoreBadge from "../components/ScoreBadge";
import OutcomeModal from "../components/OutcomeModal";
import type { Appeal, Denial, Evidence, OutcomeResult, Payer } from "../types";

const CARC_LABEL: Record<string, string> = {
  "50": "Not medically necessary",
  "97": "Bundled with another service",
  "197": "Missing prior authorization",
  "16": "Missing information",
  "29": "Timely filing expired",
  "26": "Prior to coverage effective date",
  "119": "Benefit maximum reached",
};

function Spinner() {
  return <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />;
}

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
        .from("denials")
        .select("*")
        .eq("id", denialId)
        .single();
      if (dErr) throw new Error(dErr.message);
      const d = denialRow as Denial;
      setDenial(d);

      const [{ data: payerRow }, { data: evidenceRows }, { data: appealRows }] = await Promise.all([
        insforge.database.from("payers").select("*").eq("id", d.payer_id).single(),
        insforge.database.from("evidence").select("*").eq("denial_id", denialId),
        insforge.database.from("appeals").select("*").eq("denial_id", denialId).order("version", { ascending: false }),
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
        return ev ? (
          <EvidenceChip key={i} evidence={ev} />
        ) : (
          <span key={i}>{part}</span>
        );
      }
      return <span key={i}>{part}</span>;
    });
  }

  if (error && !denial) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl px-6 py-16 text-center text-sm text-red-600">{error}</div>
      </AppShell>
    );
  }
  if (!denial) {
    return (
      <AppShell>
        <div className="mx-auto flex max-w-3xl items-center justify-center gap-3 px-6 py-24 text-sm text-slate-500">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
          Loading claim&hellip;
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl px-6 pb-20 pt-8">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Queue
        </Link>

        {/* Hero card */}
        <div className="card mt-4 animate-slide-up p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mono text-xl font-bold tracking-tight text-slate-900">{denial.claim_number}</h1>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                <span className="font-medium text-slate-700">{payer?.name ?? `Payer ${denial.payer_id}`}</span>
                {" · "}
                {denial.patient_ref}
                {" · "}
                CARC {denial.carc_code}
                {denial.rarc_code ? ` / RARC ${denial.rarc_code}` : ""}
              </p>
            </div>
            {appeal && <ScoreBadge score={appeal.appealability_score} />}
          </div>

          <div className="mt-5 rounded-lg bg-slate-50 p-4 ring-1 ring-inset ring-slate-100">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              {CARC_LABEL[denial.carc_code] ?? "Denial reason"}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{denial.denial_reason_raw}</p>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div>
              <span className="text-slate-400">CPT </span>
              <span className="font-mono font-medium text-slate-700">{denial.cpt_codes.join(", ") || "—"}</span>
            </div>
            <div>
              <span className="text-slate-400">ICD-10 </span>
              <span className="font-mono font-medium text-slate-700">{denial.icd_codes.join(", ") || "—"}</span>
            </div>
            <div>
              <span className="text-slate-400">Billed </span>
              <span className="font-semibold tabular-nums text-slate-900">${denial.billed_amount.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {error && (
          <div className="card mt-4 border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-wrap gap-2.5">
          <button className="btn-primary" onClick={handleResearch} disabled={busy !== null}>
            {busy === "research" ? <Spinner /> : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" />
              </svg>
            )}
            {busy === "research" ? "Researching…" : "Research evidence"}
          </button>
          <button className="btn-secondary" onClick={handleDraft} disabled={busy !== null || evidence.length === 0}>
            {busy === "draft" ? <Spinner /> : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" />
              </svg>
            )}
            {busy === "draft" ? "Drafting… (up to a minute)" : "Draft appeal"}
          </button>
        </div>

        {/* Evidence */}
        {evidence.length > 0 && (
          <div className="card mt-5 animate-slide-up p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              Evidence
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                {evidence.length}
              </span>
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {evidence.map((e) => (
                <EvidenceChip key={e.id} evidence={e} />
              ))}
            </div>
          </div>
        )}

        {/* Appeal */}
        {appeal && (
          <div className="card mt-5 animate-slide-up overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                Appeal draft
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                  v{appeal.version}
                </span>
              </h2>
              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium capitalize text-slate-500 ring-1 ring-slate-200">
                {appeal.status}
              </span>
            </div>

            <div className="p-5">
              <p className="rounded-lg bg-brand-50/60 p-3 text-[13px] italic leading-relaxed text-brand-900/80 ring-1 ring-inset ring-brand-100">
                {appeal.rationale}
              </p>

              <div className="prose prose-sm prose-slate mt-4 max-w-none whitespace-pre-wrap leading-relaxed text-slate-800">
                {renderDraftWithChips(appeal.draft_md)}
              </div>

              <div className="mt-5 flex gap-2 border-t border-slate-100 pt-5">
                <input
                  className="input flex-1"
                  placeholder="Regeneration hint (e.g. 'emphasize medical necessity')"
                  value={regenerateHint}
                  onChange={(e) => setRegenerateHint(e.target.value)}
                />
                <button
                  className="btn-secondary shrink-0"
                  onClick={handleRegenerate}
                  disabled={busy !== null || !regenerateHint.trim()}
                >
                  {busy === "regenerate" ? <Spinner /> : null}
                  {busy === "regenerate" ? "Regenerating…" : "Regenerate"}
                </button>
              </div>

              {appeal.status !== "resolved" && (
                <button
                  className="btn mt-4 w-full bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
                  onClick={() => setOutcomeOpen(true)}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Record outcome
                </button>
              )}
            </div>
          </div>
        )}

        <OutcomeModal open={outcomeOpen} onClose={() => setOutcomeOpen(false)} onSubmit={handleOutcome} />
      </div>
    </AppShell>
  );
}
