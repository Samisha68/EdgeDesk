"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Trophy } from "lucide-react";
import { MatchTile } from "@/components/MatchTile";
import type { Match, OddsPoint } from "@/lib/types";
import { isChallengeOpen } from "@/lib/match-state";

type LiveMatch = Match & { odds: OddsPoint[] };

export default function MatchesPage() {
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/matches/live", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.matches) || data.error) throw new Error(data.error || "Match feed unavailable");
        if (active) { setMatches(data.matches); setState("ready"); setError(null); }
      } catch (nextError) {
        if (active) { setState("error"); setError(nextError instanceof Error ? nextError.message : "Match feed unavailable"); }
      }
    };
    load();
    const interval = setInterval(load, 10_000);
    return () => { active = false; clearInterval(interval); };
  }, []);

  const live = useMemo(() => matches.filter(match => match.live || match.status === "ht"), [matches]);
  const upcoming = useMemo(() => matches.filter(match => isChallengeOpen(match)), [matches]);
  const finished = useMemo(() => matches.filter(match => match.status === "ft"), [matches]);
  const closed = useMemo(() => matches.filter(match => match.status === "scheduled" && !isChallengeOpen(match)), [matches]);
  const primary = live[0] ?? upcoming[0] ?? finished[0] ?? closed[0];
  const rest = matches.filter(match => match.id !== primary?.id);

  return <div className="page-shell matches-page">
    <header className="matches-hero reveal">
      <div><span className="eyebrow">World Cup matchday</span><h1>Pick your side.</h1><p>Follow the match, make a hidden prediction, and challenge a friend before kickoff.</p></div>
      <div className="feed-note"><span className={state === "ready" ? "feed-note__live" : ""}><RefreshCw size={14} />{state === "ready" ? "Live data" : state === "loading" ? "Updating" : "Feed paused"}</span><small>Powered by TxLINE</small></div>
    </header>

    {state === "loading" ? <MatchLoading /> : null}
    {state === "error" ? <div className="feed-error"><Trophy size={28} /><div><h3>We lost the match feed</h3><p>{error}. Your on-chain challenges are unaffected.</p></div></div> : null}

    {primary ? <section className="featured-match reveal reveal-delay-1"><div className="section-heading"><div><span className="section-kicker">{primary.live ? "Happening now" : isChallengeOpen(primary) ? "Next up" : "Latest fixture"}</span><h2>{primary.live ? "The match to watch" : isChallengeOpen(primary) ? "Start with this fixture" : "Review the match"}</h2></div><span className="match-count">{matches.length} fixtures</span></div><MatchTile match={primary} odds={primary.odds} featured /></section> : null}

    {rest.length ? <section className="match-list-section reveal reveal-delay-2"><div className="section-heading"><div><span className="section-kicker">Match centre</span><h2>Every fixture</h2></div><div className="fixture-summary">{live.length} live · {upcoming.length} upcoming · {finished.length + closed.length} closed</div></div><div className="match-grid">{rest.map(match => <MatchTile key={match.id} match={match} odds={match.odds} />)}</div></section> : null}
    {state === "ready" && !matches.length ? <div className="empty-matchday"><Trophy size={34} /><h2>No fixtures on the board</h2><p>Come back when TxLINE publishes the next World Cup matchday.</p></div> : null}
  </div>;
}

function MatchLoading() { return <div className="match-loading" aria-label="Loading fixtures"><span /><span /><span /></div>; }
