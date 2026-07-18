import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function code(n: string): string {
  return n.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const id = params.id;
    const m = (await pool.query(`select * from matches where id = $1`, [id])).rows[0];
    if (!m) return NextResponse.json({ match: null });

    const odds = (
      await pool.query(
        `select extract(epoch from ts) * 1000 as t, minute, p_home, p_draw, p_away
         from odds_snapshots where match_id = $1 and market = '1x2' order by ts asc limit 200`,
        [id],
      )
    ).rows;
    const events = (
      await pool.query(
        `select id, minute, type, team, detail from match_events where match_id = $1 order by ts asc`,
        [id],
      )
    ).rows;
    const calls = (
      await pool.query(
        `select id, maker_label, claim_text, settle_state, on_chain_value, proof_pda
         from predictions where match_id = $1 order by created_at desc`,
        [id],
      )
    ).rows;

    return NextResponse.json({
      match: {
        id: m.id, home: m.home_team, away: m.away_team,
        homeCode: code(m.home_team), awayCode: code(m.away_team),
        competition: m.competition, status: m.status, minute: m.minute ?? 0,
        homeScore: m.home_score ?? 0, awayScore: m.away_score ?? 0, live: m.status === "live",
        kickoff: m.kickoff ? new Date(m.kickoff).toISOString() : undefined,
        participant1IsHome: m.participant1_is_home,
      },
      odds: odds.map((o) => ({ t: Number(o.t), minute: o.minute ?? 0, pHome: Number(o.p_home), pDraw: Number(o.p_draw), pAway: Number(o.p_away) })),
      events: events.map((e) => ({ id: String(e.id), matchId: id, minute: e.minute, type: e.type, team: e.team, detail: e.detail })),
      calls: calls.map((c) => ({ id: c.id, makerLabel: c.maker_label, claim: c.claim_text, settleState: c.settle_state, onChainValue: c.on_chain_value, proofPda: c.proof_pda })),
    });
  } catch (e) {
    return NextResponse.json({ match: null, error: (e as Error).message }, { status: 200 });
  }
}
