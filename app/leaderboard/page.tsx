import { LEADERBOARD } from "@/lib/mock";
import { shortKey } from "@/lib/format";

function rate(hits: number, settled: number): string {
  if (settled === 0) return "—";
  return `${Math.round((hits / settled) * 100)}%`;
}

export default function Leaderboard() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <h2 className="text-xl font-bold">Track record</h2>
      <p className="mt-1 max-w-2xl text-[13px] text-[var(--muted)]">
        Every call is timestamped and settled on-chain. Hit-rate is computed from settled
        calls only (voids and pending excluded). Click any call to verify it on Solana.
      </p>

      <div className="panel mt-5 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="mono text-[11px] text-[var(--muted)]">
            <tr className="border-b border-[var(--border)]">
              <th className="p-3">Wallet</th>
              <th className="p-3">Calls</th>
              <th className="p-3">Hit</th>
              <th className="p-3">Miss</th>
              <th className="p-3">Void</th>
              <th className="p-3">Pending</th>
              <th className="p-3">Hit-rate</th>
            </tr>
          </thead>
          <tbody>
            {LEADERBOARD.map((r) => (
              <tr key={r.wallet} className="border-b border-[var(--border)] last:border-0">
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    {r.isAlgo ? (
                      <span className="pill mono text-[var(--accent)]" style={{ borderColor: "var(--accent)" }}>
                        ALGO
                      </span>
                    ) : null}
                    <span className="mono">{r.label}</span>
                    <span className="mono text-[11px] text-[var(--muted)]">{shortKey(r.wallet, 6, 4)}</span>
                  </div>
                </td>
                <td className="mono p-3">{r.calls}</td>
                <td className="mono p-3 text-[var(--up)]">{r.hits}</td>
                <td className="mono p-3 text-[var(--down)]">{r.misses}</td>
                <td className="mono p-3 text-[var(--muted)]">{r.voids}</td>
                <td className="mono p-3 text-[var(--muted)]">{r.pending}</td>
                <td className="mono p-3 font-semibold">{rate(r.hits, r.hits + r.misses)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mono mt-4 text-[11px] text-[var(--muted)]">
        Demo data. On mainnet-of-the-hackathon this is the worker&apos;s public algo record
        plus any wallet that opts in.
      </p>
    </div>
  );
}
