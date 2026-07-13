import { useEffect, useState } from "react";
import { insforge } from "../lib/insforge";
import DenialRow from "../components/DenialRow";
import type { Denial, Payer } from "../types";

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
          insforge.database.records("denials").select("*").order("created_at", { ascending: false }),
          insforge.database.records("payers").select("*"),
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

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900">Denial Loop</h1>
      <p className="mt-1 text-sm text-gray-500">
        {denials.length} claim{denials.length === 1 ? "" : "s"} in queue
      </p>

      {loading && <div className="mt-6 text-sm text-gray-500">Loading...</div>}
      {error && <div className="mt-6 rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {!loading && !error && (
        <div className="mt-6 rounded-lg border border-gray-200 bg-white">
          {denials.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">No denials yet. Run the seed script to load fixtures.</div>
          ) : (
            denials.map((d) => (
              <DenialRow key={d.id} denial={d} payerName={payers[d.payer_id]?.name ?? `Payer ${d.payer_id}`} />
            ))
          )}
        </div>
      )}
    </div>
  );
}
