"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock3, ShieldCheck } from "lucide-react";
import { OddsChart } from "@/components/OddsChart";
import { ChallengeComposer } from "@/components/ChallengeComposer";
import { TeamMark } from "@/components/TeamMark";
import type { OddsPoint, MatchEvent, Match as MatchType } from "@/lib/types";

interface Match extends MatchType { participant1IsHome: boolean }
interface Detail { match: Match | null; odds: OddsPoint[]; events: MatchEvent[]; calls: unknown[]; error?: string }

const eventIcon: Record<string, string> = { goal: "⚽", red_card: "▮", yellow: "▮", penalty: "◎", sub: "↕", var: "VAR", kickoff: "●", ht: "Ⅱ", ft: "■" };

export default function MatchDetail() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try { const response = await fetch(`/api/matches/${id}`, { cache: "no-store" }); setDetail(await response.json()); }
    catch { setDetail({ match: null, odds: [], events: [], calls: [] }); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="page-shell"><div className="match-detail-loading"><span /><span /></div></div>;
  if (!detail?.match) return <div className="page-shell"><Link href="/terminal" className="back-link"><ArrowLeft size={16} />Matches</Link><div className="empty-matchday"><div><h2>Match not available</h2><p>The live feed does not have this fixture right now.</p></div></div></div>;

  const match = detail.match;
  const scheduled = match.status === "scheduled";
  const status = match.live ? `${match.minute || 1}' live` : match.status === "ft" ? "Full-time" : match.status === "ht" ? "Half-time" : match.kickoff ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(match.kickoff)) : "Upcoming";

  return <div className="match-detail-page">
    <div className="page-shell match-detail-shell">
      <Link href="/terminal" className="back-link"><ArrowLeft size={16} />All matches</Link>
      <section className="score-stage reveal">
        <div className="score-stage__meta"><span>{match.competition}</span><span className={match.live ? "score-stage__live" : ""}>{match.live ? <span className="live-dot" /> : <Clock3 size={14} />}{status}</span></div>
        <div className="score-stage__teams">
          <div className="score-team"><TeamMark code={match.homeCode} name={match.home} large /><h1>{match.home}</h1><span>{match.homeCode}</span></div>
          <div className="score-stage__score">{scheduled ? <span>vs</span> : <><strong>{match.homeScore}</strong><i>:</i><strong>{match.awayScore}</strong></>}</div>
          <div className="score-team score-team--away"><TeamMark code={match.awayCode} name={match.away} large /><h1>{match.away}</h1><span>{match.awayCode}</span></div>
        </div>
        <div className="score-stage__trust"><ShieldCheck size={15} />Official match state from TxLINE</div>
      </section>

      <div className="match-story-grid">
        <div className="match-story">
          <section className="match-section reveal reveal-delay-1">
            <div className="section-heading"><div><span className="section-kicker">Match outlook</span><h2>How the game is leaning</h2></div><span className="fixture-summary">Updates as the match moves</span></div>
            <OddsChart points={detail.odds} events={detail.events} />
            <div className="chart-legend"><span><i className="legend-home" />{match.home}</span><span><i className="legend-draw" />Draw</span><span><i className="legend-away" />{match.away}</span></div>
          </section>

          <section className="match-section section-rule reveal reveal-delay-2">
            <span className="section-kicker">Match story</span><h2 className="event-heading">What happened</h2>
            {detail.events.length ? <div className="event-timeline">{detail.events.map(event => <div className="event-row" key={event.id}><span className={`event-icon event-icon--${event.type}`}>{eventIcon[event.type] ?? "·"}</span><strong>{event.minute}&apos;</strong><div><b>{String(event.type).replace("_", " ")}</b>{event.detail ? <span>{event.detail}</span> : null}</div></div>)}</div> : <div className="story-empty"><Clock3 size={22} /><div><strong>The story starts at kickoff</strong><p>Goals, cards, and major moments will appear here.</p></div></div>}
          </section>
        </div>

        <aside className="challenge-aside" id="challenge">
          <ChallengeComposer fixtureId={Number(match.id)} home={match.home} away={match.away} homeCode={match.homeCode} awayCode={match.awayCode} participant1IsHome={match.participant1IsHome} />
        </aside>
      </div>
    </div>
  </div>;
}
