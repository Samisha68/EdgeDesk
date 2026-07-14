"use client";

import { useEffect, useState } from "react";
import { MatchTile } from "@/components/MatchTile";
import type { Match, OddsPoint } from "@/lib/types";

type LiveMatch = Match & { odds: OddsPoint[] };

export default function Terminal() {
  const [live, setLive] = useState<LiveMatch[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const r = await fetch("/api/matches/live", { cache: "no-store" });
        const j = await r.json();
        if (!r.ok || !Array.isArray(j.matches) || j.error) throw new Error(j.error || "Live feed unavailable");
        if (active) {
          setLive(j.matches as LiveMatch[]);
          setState("ready");
          setError(null);
        }
      } catch (e) {
        if (active) {
          setState("error");
          setError(e instanceof Error ? e.message : "Live feed unavailable");
        }
      }
    };
    load();
    const t = setInterval(load, 10_000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div className="px-4 py-4">
      <div className="mb-1 flex items-center justify-between">
        <h2>Live desk</h2>
        {state === "ready" ? (
          <span className="pill" style={{ color: "var(--pitch)", borderColor: "var(--pitch)" }}>
            TxLINE · World Cup
          </span>
        ) : state === "error" ? (
          <span className="pill" style={{ color: "var(--warn)", borderColor: "var(--warn)" }}>
            feed unavailable
          </span>
        ) : <span className="pill">loading feed</span>}
      </div>
      <p className="mb-4 max-w-2xl text-[14px] leading-relaxed text-[var(--muted)]">
        Every World Cup match and its live odds. The percentages are each side&apos;s chance of
        winning right now — H (home), D (draw), A (away) — and they move as the game does.
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {live.map((m) => (
              <MatchTile
                key={m.id}
                match={m}
                odds={m.odds}
                signalCount={0}
                hasHot={false}
              />
          ))}
          {state === "ready" && live.length === 0 ? <div className="panel p-4 text-sm text-[var(--muted)]">No World Cup fixtures are available in TxLINE right now.</div> : null}
          {state === "error" ? <div className="panel p-4"><div className="text-sm font-semibold">Live feed unavailable</div><p className="mt-1 text-[13px] text-[var(--muted)]">{error}</p></div> : null}
        </section>

        <aside className="space-y-2">
          <div className="mono text-[11px] text-[var(--muted)]">SIGNALS</div>
          <p className="mb-1 text-[12px] leading-snug text-[var(--muted)]">
            No verified agent signals for these matches yet.
          </p>
        </aside>
      </div>
    </div>
  );
}
