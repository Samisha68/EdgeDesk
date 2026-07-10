"use client";

import { useCallback, useEffect, useState } from "react";
import { SettleChip } from "@/components/StatusChip";
import { shortKey } from "@/lib/format";

interface Row {
  maker: string; label: string; is_algo: boolean;
  calls: number; hits: number; misses: number; voids: number; pending: number;
}
interface Pred {
  id: string; makerLabel: string; isAlgo: boolean; match: string; claim: string;
  settleState: "pending" | "hit" | "miss" | "void";
  onChainValue: number | null; proofPda: string | null;
}

const rate = (h: number, m: number) => (h + m === 0 ? "—" : `${Math.round((h / (h + m)) * 100)}%`);
const acctUrl = (pda: string) => `https://explorer.solana.com/address/${pda}?cluster=devnet`;

export default function Leaderboard() {
  const [rows, setRows] = useState<Row[]>([]);
  const [preds, setPreds] = useState<Pred[]>([]);
  const [settling, setSettling] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [lb, pr] = await Promise.all([
      fetch("/api/leaderboard", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/predictions", { cache: "no-store" }).then((r) => r.json()),
    ]);
    setRows(lb.rows ?? []);
    setPreds(pr.predictions ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function settle() {
    setSettling(true);
    setNote(null);
    try {
      const r = await fetch("/api/settle", { method: "POST" }).then((x) => x.json());
      setNote(`Settled ${r.settled} by proof — ${r.hits} hit, ${r.misses} miss, ${r.stillPending} still pending.`);
      await load();
    } catch (e) {
      setNote("settle failed: " + String(e));
    } finally {
      setSettling(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Proven track record</h2>
          <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-[var(--muted)]">
            Every call here is settled by the blockchain against the real match result — won or
            lost, proven, not claimed. Nobody can hide a losing call or inflate a record.
            Hit-rate counts settled calls only.
          </p>
        </div>
        <button
          onClick={settle}
          disabled={settling}
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
        >
          {settling ? "settling on-chain…" : "Settle pending →"}
        </button>
      </div>
      {note ? <div className="mono mt-3 text-[12px] text-[var(--up)]">{note}</div> : null}

      <div className="panel mt-5 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="mono text-[11px] text-[var(--muted)]">
            <tr className="border-b border-[var(--border)]">
              <th className="p-3">Wallet</th><th className="p-3">Calls</th><th className="p-3">Hit</th>
              <th className="p-3">Miss</th><th className="p-3">Pending</th><th className="p-3">Hit-rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.maker} className="border-b border-[var(--border)] last:border-0">
                <td className="p-3">
                  <span className="flex items-center gap-2">
                    {r.is_algo ? <span className="pill mono text-[var(--accent)]" style={{ borderColor: "var(--accent)" }}>ALGO</span> : null}
                    <span className="mono">{r.label}</span>
                  </span>
                </td>
                <td className="mono p-3">{r.calls}</td>
                <td className="mono p-3 text-[var(--up)]">{r.hits}</td>
                <td className="mono p-3 text-[var(--down)]">{r.misses}</td>
                <td className="mono p-3 text-[var(--muted)]">{r.pending}</td>
                <td className="mono p-3 font-semibold">{rate(r.hits, r.misses)}</td>
              </tr>
            ))}
            {rows.length === 0 ? <tr><td className="p-3 text-[var(--muted)]" colSpan={6}>no predictions yet</td></tr> : null}
          </tbody>
        </table>
      </div>

      <div className="mono mt-6 mb-2 text-[11px] text-[var(--muted)]">CALLS</div>
      <div className="space-y-2">
        {preds.map((p) => (
          <div key={p.id} className="panel flex items-center justify-between gap-3 p-3">
            <div>
              <div className="text-[13px]">{p.claim}</div>
              <div className="mono mt-0.5 text-[11px] text-[var(--muted)]">
                {p.makerLabel} · {p.match}
                {p.onChainValue !== null ? ` · final result: ${p.onChainValue}` : ""}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {p.proofPda ? (
                <a href={acctUrl(p.proofPda)} target="_blank" rel="noreferrer" className="mono text-[11px] text-[var(--pitch)] underline decoration-dotted">
                  verified on Solana ↗
                </a>
              ) : null}
              <SettleChip state={p.settleState} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
