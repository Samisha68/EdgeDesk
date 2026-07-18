import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function code(n: string): string {
  return n.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
}

export async function GET() {
  try {
    const matches = (
      await pool.query(
        `select id, home_team, away_team, competition, status, kickoff, minute, home_score, away_score
         from matches order by kickoff asc nulls last`,
      )
    ).rows;

    const out = [];
    for (const m of matches) {
      const odds = (
        await pool.query(
          `select extract(epoch from ts) * 1000 as t, minute, p_home, p_draw, p_away
           from odds_snapshots
           where match_id = $1 and market = '1x2'
           order by ts asc
           limit 120`,
          [m.id],
        )
      ).rows;

      out.push({
        id: m.id,
        home: m.home_team,
        away: m.away_team,
        homeCode: code(m.home_team),
        awayCode: code(m.away_team),
        competition: m.competition,
        status: m.status,
        minute: m.minute ?? 0,
        homeScore: m.home_score ?? 0,
        awayScore: m.away_score ?? 0,
        live: m.status === "live",
        kickoff: m.kickoff ? new Date(m.kickoff).toISOString() : undefined,
        odds: odds.map((o) => ({
          t: Number(o.t),
          minute: o.minute ?? 0,
          pHome: Number(o.p_home),
          pDraw: Number(o.p_draw),
          pAway: Number(o.p_away),
        })),
      });
    }

    return NextResponse.json({ matches: out, source: "txline-devnet" });
  } catch (e) {
    return NextResponse.json({ matches: [], error: (e as Error).message }, { status: 200 });
  }
}
