"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { OddsChart } from "@/components/OddsChart";
import { SettleChip } from "@/components/StatusChip";
import { MakeCall } from "@/components/MakeCall";
import { clockLabel } from "@/lib/format";
import type { OddsPoint, MatchEvent } from "@/lib/types";

interface Match {
  id: string; home: string; away: string; homeCode: string; awayCode: string;
  competition: string; status: string; minute: number; homeScore: number; awayScore: number; live: boolean;
}
interface Call {
  id: string; makerLabel: string; claim: string;
  settleState: "pending" | "hit" | "miss" | "void"; onChainValue: number | null; proofPda: string | null;
}
interface Detail { match: Match | null; odds: OddsPoint[]; events: MatchEvent[]; calls: Call[]; }

const acctUrl = (pda: string) => `https://explorer.solana.com/address/${pda}?cluster=devnet`;

export default function MatchDetail() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/matches/${id}`, { cache: "no-store" });
      setD(await r.json());
    } catch {
      setD({ match: null, odds: [], events: [], calls: [] });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const back = (
    <Link href="/terminal" className="mono text-[12px] text-[var(--muted)] hover:text-[var(--text)]">
      ← back to the desk
    </Link>
  );

  if (loading) return <div className="px-4 py-6">{back}<p className="mt-4 text-[var(--muted)]">loading…</p></div>;
  if (!d?.match) {
    return (
      <div className="px-4 py-6">
        {back}
        <h2 className="mt-4">Match not found</h2>
        <p className="mt-2 text-[14px] text-[var(--muted)]">
          This match isn&apos;t in the live feed right now. Head back to the desk to see what&apos;s on.
        </p>
      </div>
    );
  }

  const m = d.match;
  return (
    <div className="px-4 py-6">
      {back}
      <div className="mt-2 flex items-center justify-between">
        <div>
          <div className="text-[11px] text-[var(--muted)]">{m.competition}</div>
          <h2>
            {m.home} <span className="mono text-[var(--muted)]">{m.homeScore}:{m.awayScore}</span> {m.away}
          </h2>
        </div>
        <span className="mono flex items-center gap-2 text-sm">
          {m.live ? <span className="live-dot" /> : null}
          {clockLabel(m.minute, m.status)}
        </span>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_340px]">
        <section className="space-y-4">
          <OddsChart points={d.odds} events={d.events} />
          <div className="flex gap-4 text-[11px] text-[var(--muted)]">
            <span><span style={{ color: "var(--up)" }}>●</span> {m.homeCode} win</span>
            <span><span style={{ color: "var(--muted)" }}>●</span> draw</span>
            <span><span style={{ color: "var(--accent)" }}>●</span> {m.awayCode} win</span>
          </div>
          <p className="text-[13px] leading-relaxed text-[var(--muted)]">
            Each line is a side&apos;s chance of winning over time. When something happens on the pitch,
            the market moves — and you can see it here.
          </p>

          <div>
            <div className="mono mb-2 text-[11px] text-[var(--muted)]">MATCH EVENTS</div>
            <div className="panel divide-y divide-[var(--line)]">
              {d.events.length === 0 ? (
                <div className="p-3 text-[13px] text-[var(--muted)]">No events yet — kick-off is coming.</div>
              ) : (
                d.events.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 p-2.5 text-[13px]">
                    <span className="mono w-8 text-[var(--muted)]">{e.minute}&apos;</span>
                    <span className="capitalize">{String(e.type).replace("_", " ")}</span>
                    {e.detail ? <span className="text-[var(--muted)]">— {e.detail}</span> : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        <aside>
          <div className="mb-3">
            <MakeCall matchId={m.id} home={m.home} away={m.away} onMade={load} />
          </div>
          <div className="mono mb-2 text-[11px] text-[var(--muted)]">CALLS ON THIS MATCH</div>
          <div className="space-y-2">
            {d.calls.length === 0 ? (
              <div className="panel p-3 text-[13px] text-[var(--muted)]">No calls on this match yet.</div>
            ) : (
              d.calls.map((c) => (
                <div key={c.id} className="panel p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[13px]">{c.claim}</span>
                    <SettleChip state={c.settleState} />
                  </div>
                  <div className="mono mt-1 flex items-center gap-2 text-[11px] text-[var(--muted)]">
                    {c.makerLabel}
                    {c.proofPda ? (
                      <a href={acctUrl(c.proofPda)} target="_blank" rel="noreferrer" className="text-[var(--pitch)] underline decoration-dotted">
                        verified on Solana ↗
                      </a>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
