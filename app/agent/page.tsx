"use client";

import { useEffect, useState } from "react";
import { SettleChip } from "@/components/StatusChip";

interface Pred {
  id: string; isAlgo: boolean; match: string; claim: string;
  settleState: "pending" | "hit" | "miss" | "void";
  onChainValue: number | null; proofPda: string | null;
}
interface Row { is_algo: boolean; calls: number; hits: number; misses: number; pending: number; }

const acctUrl = (pda: string) => `https://explorer.solana.com/address/${pda}?cluster=devnet`;
const rate = (h: number, m: number) => (h + m === 0 ? "—" : `${Math.round((h / (h + m)) * 100)}%`);

const STEPS = [
  { n: 1, title: "Watch", body: "Follows every live World Cup match and its odds." },
  { n: 2, title: "Spot", body: "Notices when the market moves — a jump after a goal, a late stall." },
  { n: 3, title: "Call", body: "Makes a plain prediction and writes it down, timestamped." },
  { n: 4, title: "Prove", body: "When the match ends, the blockchain settles it. Won or lost, no arguing." },
];

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="panel p-4">
      <div className="mono text-[11px] text-[var(--muted)]">{label}</div>
      <div className="mono mt-1 text-lg font-bold" style={{ color: color ?? "var(--text)" }}>{value}</div>
    </div>
  );
}

export default function AgentPage() {
  const [calls, setCalls] = useState<Pred[]>([]);
  const [row, setRow] = useState<Row | null>(null);

  useEffect(() => {
    (async () => {
      const [pr, lb] = await Promise.all([
        fetch("/api/predictions", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/leaderboard", { cache: "no-store" }).then((r) => r.json()),
      ]);
      setCalls((pr.predictions ?? []).filter((p: Pred) => p.isAlgo));
      setRow((lb.rows ?? []).find((r: Row) => r.is_algo) ?? null);
    })();
  }, []);

  const settled = row ? row.hits + row.misses : 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex items-center gap-3">
        <h1>The Edge engine</h1>
        <span className="pill" style={{ color: "var(--pitch)", borderColor: "var(--pitch)" }}>
          <span className="live-dot" /> running
        </span>
      </div>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[var(--muted)]">
        An automated caller that watches World Cup matches and makes predictions on its own —
        each one settled by on-chain proof, exactly like a call you&apos;d make yourself. It can&apos;t
        quietly drop the ones it gets wrong; every result is on the blockchain.
      </p>

      {/* how it works */}
      <div className="mt-8 grid gap-3 sm:grid-cols-4">
        {STEPS.map((s) => (
          <div key={s.n} className="panel p-4">
            <div className="mono text-[var(--pitch)]">0{s.n}</div>
            <div className="mt-1.5 text-sm font-semibold">{s.title}</div>
            <div className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{s.body}</div>
          </div>
        ))}
      </div>

      {/* real record */}
      <div className="mt-8 mb-2 flex items-baseline justify-between">
        <h2>Its record</h2>
        <span className="mono text-[11px] text-[var(--muted)]">settled by proof — not its word</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="CALLS MADE" value={String(row?.calls ?? 0)} />
        <Stat label="HIT RATE" value={rate(row?.hits ?? 0, row?.misses ?? 0)} color="var(--pitch)" />
        <Stat label="PROVEN ON-CHAIN" value={String(settled)} color="var(--pitch)" />
      </div>

      <div className="mono mt-8 mb-2 text-[11px] text-[var(--muted)]">RECENT CALLS</div>
      <div className="space-y-2">
        {calls.length === 0 ? (
          <div className="panel p-4 text-[13px] text-[var(--muted)]">No calls yet.</div>
        ) : (
          calls.map((p) => (
            <div key={p.id} className="panel flex items-center justify-between gap-3 p-3">
              <div>
                <div className="text-[14px]">{p.claim}</div>
                <div className="mono mt-0.5 text-[11px] text-[var(--muted)]">
                  {p.match}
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
          ))
        )}
      </div>

      <p className="mono mt-8 text-[12px] leading-relaxed text-[var(--muted)]">
        Today the engine&apos;s calls are seeded for the demo; live auto-calling during matches is the
        next build. The settlement is already real — every result above was proven on Solana devnet.
      </p>
    </div>
  );
}
