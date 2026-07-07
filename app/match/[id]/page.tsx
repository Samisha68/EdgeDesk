import Link from "next/link";
import { notFound } from "next/navigation";
import { OddsChart } from "@/components/OddsChart";
import { SignalCard } from "@/components/SignalCard";
import { matchById, signalsForMatch, ODDS, EVENTS, MATCHES } from "@/lib/mock";
import { clockLabel } from "@/lib/format";

export function generateStaticParams() {
  return MATCHES.map((m) => ({ id: m.id }));
}

export default function MatchDetail({ params }: { params: { id: string } }) {
  const match = matchById(params.id);
  if (!match) return notFound();
  const odds = ODDS[match.id] ?? [];
  const events = EVENTS[match.id] ?? [];
  const signals = signalsForMatch(match.id);

  return (
    <div className="px-4 py-4">
      <Link href="/terminal" className="mono text-[12px] text-[var(--muted)] hover:text-[var(--text)]">
        ← terminal
      </Link>

      <div className="mt-2 flex items-center justify-between">
        <div>
          <div className="text-[11px] text-[var(--muted)]">{match.competition}</div>
          <h2 className="text-2xl font-bold">
            {match.home} <span className="mono text-[var(--muted)]">{match.homeScore}:{match.awayScore}</span> {match.away}
          </h2>
        </div>
        <span className="mono flex items-center gap-2 text-sm">
          {match.live ? <span className="live-dot" /> : null}
          {clockLabel(match.minute, match.status)}
        </span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
        <section className="space-y-4">
          <OddsChart points={odds} events={events} />
          <div className="flex gap-4 text-[11px] text-[var(--muted)]">
            <span><span style={{ color: "var(--up)" }}>●</span> {match.homeCode} win</span>
            <span><span style={{ color: "var(--muted)" }}>●</span> draw</span>
            <span><span style={{ color: "var(--accent)" }}>●</span> {match.awayCode} win</span>
          </div>

          <div>
            <div className="mono mb-2 text-[11px] text-[var(--muted)]">MATCH EVENTS</div>
            <div className="panel divide-y divide-[var(--border)]">
              {events.length === 0 ? (
                <div className="p-3 text-[12px] text-[var(--muted)]">no events yet</div>
              ) : (
                events.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 p-2.5 text-[13px]">
                    <span className="mono w-8 text-[var(--muted)]">{e.minute}&apos;</span>
                    <span className="capitalize">{e.type.replace("_", " ")}</span>
                    {e.detail ? <span className="text-[var(--muted)]">— {e.detail}</span> : null}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        <aside className="space-y-2">
          <div className="mono text-[11px] text-[var(--muted)]">SIGNALS</div>
          {signals.length === 0 ? (
            <div className="panel p-3 text-[12px] text-[var(--muted)]">no signals for this match</div>
          ) : (
            signals
              .sort((a, b) => b.minute - a.minute)
              .map((s) => <SignalCard key={s.id} signal={s} />)
          )}
        </aside>
      </div>
    </div>
  );
}
