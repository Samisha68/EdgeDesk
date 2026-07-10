"use client";

import { useEffect, useState } from "react";
import { MatchTile } from "@/components/MatchTile";
import { SignalCard } from "@/components/SignalCard";
import { MATCHES, ODDS, SIGNALS, signalsForMatch } from "@/lib/mock";
import type { Match, OddsPoint } from "@/lib/types";

type LiveMatch = Match & { odds: OddsPoint[] };

export default function Terminal() {
  const [live, setLive] = useState<LiveMatch[] | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const r = await fetch("/api/matches/live", { cache: "no-store" });
        const j = await r.json();
        if (active && Array.isArray(j.matches) && j.matches.length > 0) {
          setLive(j.matches as LiveMatch[]);
        }
      } catch {
        /* keep mock fallback */
      }
    };
    load();
    const t = setInterval(load, 10_000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  const isLive = live !== null;
  const feed = [...SIGNALS].sort((a, b) => b.minute - a.minute);
  const matches: LiveMatch[] = isLive
    ? live!
    : MATCHES.map((m) => ({ ...m, odds: ODDS[m.id] ?? [] }));

  return (
    <div className="px-4 py-4">
      <div className="mb-1 flex items-center justify-between">
        <h2>Live desk</h2>
        {isLive ? (
          <span className="pill" style={{ color: "var(--pitch)", borderColor: "var(--pitch)" }}>
            <span className="live-dot" /> live · World Cup
          </span>
        ) : (
          <span className="pill" style={{ color: "var(--warn)", borderColor: "var(--warn)" }}>
            demo data
          </span>
        )}
      </div>
      <p className="mb-4 max-w-2xl text-[14px] leading-relaxed text-[var(--muted)]">
        Every World Cup match and its live odds. The percentages are each side&apos;s chance of
        winning right now — H (home), D (draw), A (away) — and they move as the game does.
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {matches.map((m) => {
            const sigs = isLive ? [] : signalsForMatch(m.id);
            return (
              <MatchTile
                key={m.id}
                match={m}
                odds={m.odds}
                signalCount={sigs.length}
                hasHot={!isLive && sigs.some((s) => s.severity === "high" && s.minute >= m.minute - 6)}
              />
            );
          })}
        </section>

        <aside className="space-y-2">
          <div className="mono text-[11px] text-[var(--muted)]">SIGNALS</div>
          <p className="mb-1 text-[12px] leading-snug text-[var(--muted)]">
            Moments a match moves — a jump after a goal, a late stall. These are examples; the live
            engine is next.
          </p>
          {feed.map((s) => (
            <SignalCard key={s.id} signal={s} />
          ))}
        </aside>
      </div>
    </div>
  );
}
