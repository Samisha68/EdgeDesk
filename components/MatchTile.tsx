import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import type { Match, OddsPoint } from "@/lib/types";
import { TeamMark } from "./TeamMark";
import { pct } from "@/lib/implied";
import { isChallengeOpen } from "@/lib/match-state";

function stateLabel(match: Match) {
  if (match.live) return `${match.minute || 1}'`;
  if (match.status === "ht") return "Half-time";
  if (match.status === "ft") return "Full-time";
  if (match.status === "scheduled" && !isChallengeOpen(match)) return "Closed";
  if (match.kickoff) return new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(match.kickoff));
  return "Upcoming";
}

export function MatchTile({ match, odds, featured = false }: { match: Match; odds: OddsPoint[]; featured?: boolean }) {
  const last = odds[odds.length - 1];
  const scheduled = match.status === "scheduled";
  const challengeOpen = isChallengeOpen(match);
  return <Link href={`/match/${match.id}`} className={`match-card reveal ${featured ? "match-card--featured" : ""}`}>
    <div className="match-card__top">
      <span>{match.competition}</span>
      <span className={`state-badge ${match.live ? "state-badge--live" : ""}`}>{match.live ? <span className="live-dot" /> : <CalendarDays size={13} />}{stateLabel(match)}</span>
    </div>

    <div className="match-card__teams">
      <div className="match-team"><TeamMark code={match.homeCode} name={match.home} large={featured} /><div><strong>{match.home}</strong><span>{match.homeCode}</span></div></div>
      <div className="match-card__score">{scheduled ? <span className="versus">vs</span> : <><strong>{match.homeScore}</strong><span>:</span><strong>{match.awayScore}</strong></>}</div>
      <div className="match-team match-team--away"><div><strong>{match.away}</strong><span>{match.awayCode}</span></div><TeamMark code={match.awayCode} name={match.away} large={featured} /></div>
    </div>

    <div className="match-card__bottom">
      {last ? <div className="outlook" aria-label="Current match outlook"><span style={{ width: `${last.pHome * 100}%` }} /><span style={{ width: `${last.pDraw * 100}%` }} /><span style={{ width: `${last.pAway * 100}%` }} /><small>{pct(last.pHome)} · {pct(last.pDraw)} · {pct(last.pAway)}</small></div> : <span className="match-card__hint">Predictions open before kickoff</span>}
      <span className="match-card__action">{challengeOpen ? "Make a challenge" : scheduled ? "View match" : "Follow match"}<ArrowUpRight size={16} /></span>
    </div>
  </Link>;
}
