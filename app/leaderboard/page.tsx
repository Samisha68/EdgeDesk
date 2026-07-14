"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useConnection } from "@solana/wallet-adapter-react";
import { readonlyProgram, type ProfileAccount } from "@/lib/solana/edgedesk";

type Row = ProfileAccount & { address: string };
const compact = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

export default function Leaderboard() {
  const { connection } = useConnection();
  const program = useMemo(() => readonlyProgram(connection), [connection]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const accounts = await (program.account as any).profile.all();
        setRows(accounts.map((x: any) => ({ ...x.account, address: x.publicKey.toBase58() })).sort((a: Row, b: Row) => b.reputation.cmp(a.reputation)));
      } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
      finally { setLoading(false); }
    })();
  }, [program]);

  return <div className="mx-auto max-w-5xl px-4 py-10">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><div className="pill mb-3">on-chain reputation</div><h1>Prediction standings</h1><p className="mt-2 max-w-2xl text-[14px] text-[var(--muted)]">Correct confidence adds to your score. Wrong confidence subtracts. Every result comes from finalized Solana challenge accounts.</p></div><Link href="/terminal" className="rounded bg-[var(--pitch)] px-4 py-2 text-sm font-semibold text-black">Challenge a friend</Link></div>
    <div className="mt-7 overflow-x-auto border-y border-[var(--line)]">
      <table className="w-full text-left text-sm"><thead className="mono text-[10px] text-[var(--muted)]"><tr><th className="p-3">#</th><th className="p-3">Wallet</th><th className="p-3">Reputation</th><th className="p-3">W / L / D</th><th className="p-3">Accuracy</th><th className="p-3">Available</th></tr></thead><tbody className="divide-y divide-[var(--line)]">
        {rows.map((row, i) => { const total = row.hits + row.misses; const accuracy = total ? Math.round(row.hits / total * 100) : 0; return <tr key={row.address}><td className="p-3 text-[var(--muted)]">{i + 1}</td><td className="p-3"><Link href={`/profile/${row.owner.toBase58()}`} className="mono text-[var(--pitch)]">{compact(row.owner.toBase58())}</Link></td><td className="mono p-3 text-lg">{row.reputation.toString()}</td><td className="mono p-3">{row.wins} / {row.losses} / {row.draws}</td><td className="mono p-3">{accuracy}%</td><td className="mono p-3">{row.availableConfidence}</td></tr>; })}
        {!loading && rows.length === 0 ? <tr><td colSpan={6} className="p-6 text-center text-[var(--muted)]">No on-chain profiles yet. Create the first challenge.</td></tr> : null}
      </tbody></table>
    </div>
    {loading ? <p className="mt-4 text-sm text-[var(--muted)]">reading Solana accounts…</p> : null}
    {error ? <p className="mt-4 text-sm text-[var(--down)]">Program unavailable on this cluster: {error}</p> : null}
  </div>;
}
