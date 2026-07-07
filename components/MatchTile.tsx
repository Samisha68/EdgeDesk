import Link from "next/link";
import type { Match, OddsPoint, Signal } from "@/lib/types";
import { Sparkline } from "./Sparkline";
import { pct } from "@/lib/implied";
import { clockLabel } from "@/lib/format";

export function MatchTile({
  match,
  odds,
  signalCount,
  hasHot,
}: {
  match: Match;
  odds: OddsPoint[];
  signalCount: number;
  hasHot: boolean;
}) {
  const last = odds[odds.length - 1];
  return (
    <Link
      href={`/match/${match.id}`}
      className={`panel block p-3 transition-colors hover:border-[var(--accent)] ${hasHot ? "flash" : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-[var(--muted)]">{match.competition}</span>
        <span className="mono flex items-center gap-1 text-[11px]">
          {match.live ? <span className="live-dot" /> : null}
          {clockLabel(match.minute, match.status)}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between">
        <div className="space-y-1">
          <div className="mono text-sm font-semibold">
            {match.homeCode} <span className="text-[var(--muted)]">v</span> {match.awayCode}
          </div>
          <div className="text-[11px] text-[var(--muted)]">
            {match.home} — {match.away}
          </div>
        </div>
        <div className="mono text-xl font-bold">
          {match.homeScore}<span className="text-[var(--muted)]">:</span>{match.awayScore}
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between">
        <div className="mono text-[11px] text-[var(--muted)]">
          <div>H {last ? pct(last.pHome) : "—"}</div>
          <div>D {last ? pct(last.pDraw) : "—"}</div>
          <div>A {last ? pct(last.pAway) : "—"}</div>
        </div>
        <Sparkline points={odds} />
      </div>

      {signalCount > 0 ? (
        <div className="mt-2 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--accent)]">
          {signalCount} signal{signalCount > 1 ? "s" : ""} →
        </div>
      ) : null}
    </Link>
  );
}
