import { useEffect, useState } from "react";
import { insforge } from "../lib/insforge";
import AppShell from "../components/AppShell";
import DenialRow from "../components/DenialRow";
import type { Denial, Payer } from "../types";

function StatTile({ label, value, accent }: { label: string; value: string | number; accent: string }) {
  return (
    <div className="card px-5 py-4">
      <div className="text-2xl font-bold tabular-nums text-slate-900">{value}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <span className={`h-1.5 w-1.5 rounded-full ${accent}`} />
        {label}
      </div>
    </div>
  );
}

export default function QueueView() {
  const [denials, setDenials] = useState<Denial[]>([]);
  const [payers, setPayers] = useState<Record<number, Payer>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [{ data: denialRows, error: denialErr }, { data: payerRows, error: payerErr }] = await Promise.all([
          insforge.database.from("denials").select("*").order("created_at", { ascending: false }),
          insforge.database.from("payers").select("*"),
        ]);
        if (denialErr) throw new Error(denialErr.message);
        if (payerErr) throw new Error(payerErr.message);

        setDenials((denialRows ?? []) as Denial[]);
        const byId: Record<number, Payer> = {};
        for (const p of (payerRows ?? []) as Payer[]) byId[p.id] = p;
        setPayers(byId);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load queue");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const totalBilled = denials.reduce((sum, d) => sum + d.billed_amount, 0);
  const newCount = denials.filter((d) => d.status === "new").length;
  const resolvedCount = denials.filter((d) => d.status === "resolved").length;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-6 pb-16 pt-10">
        <div className="mb-8">
          <h1 className="text-[28px] font-bold tracking-tight text-slate-900">Appeal Queue</h1>
          <p className="mt-1.5 text-[15px] text-slate-500">
            Denials awaiting evidence research, scoring, and appeal drafting.
          </p>
        </div>

        {!loading && !error && denials.length > 0 && (
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="In queue" value={denials.length} accent="bg-brand-500" />
            <StatTile label="New" value={newCount} accent="bg-slate-400" />
            <StatTile label="Resolved" value={resolvedCount} accent="bg-emerald-500" />
            <StatTile label="Total billed" value={`$${(totalBilled / 1000).toFixed(1)}k`} accent="bg-amber-500" />
          </div>
        )}

        {loading && (
          <div className="card flex items-center gap-3 px-5 py-8 text-sm text-slate-500">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
            Loading queue&hellip;
          </div>
        )}

        {error && (
          <div className="card border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">{error}</div>
        )}

        {!loading && !error && (
          <div className="card animate-slide-up divide-y divide-slate-100 overflow-hidden">
            {denials.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
                <span className="text-3xl">📭</span>
                <p className="text-sm font-medium text-slate-600">No denials yet</p>
                <p className="text-sm text-slate-400">Run the seed script to load fixtures.</p>
              </div>
            ) : (
              denials.map((d) => (
                <DenialRow key={d.id} denial={d} payerName={payers[d.payer_id]?.name ?? `Payer ${d.payer_id}`} />
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
