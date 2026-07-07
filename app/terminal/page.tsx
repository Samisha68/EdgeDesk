import { MatchTile } from "@/components/MatchTile";
import { SignalCard } from "@/components/SignalCard";
import { MATCHES, ODDS, SIGNALS, signalsForMatch } from "@/lib/mock";

export default function Terminal() {
  const feed = [...SIGNALS].sort((a, b) => b.minute - a.minute);

  return (
    <div className="px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="mono text-sm font-semibold text-[var(--muted)]">LIVE TERMINAL</h2>
        <span className="pill mono text-[var(--warn)]" style={{ borderColor: "var(--warn)" }}>
          REPLAY · demo data
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MATCHES.map((m) => {
            const sigs = signalsForMatch(m.id);
            return (
              <MatchTile
                key={m.id}
                match={m}
                odds={ODDS[m.id] ?? []}
                signalCount={sigs.length}
                hasHot={sigs.some((s) => s.severity === "high" && s.minute >= m.minute - 6)}
              />
            );
          })}
        </section>

        <aside className="space-y-2">
          <div className="mono text-[11px] text-[var(--muted)]">SIGNAL FEED</div>
          {feed.map((s) => (
            <SignalCard key={s.id} signal={s} />
          ))}
        </aside>
      </div>
    </div>
  );
}
