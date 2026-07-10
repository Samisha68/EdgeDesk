import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A user makes a call: "{side} to score". Stored as their own prediction
// (maker = wallet), settled by proof when the match plays — just like the engine's.
export async function POST(req: NextRequest) {
  try {
    const { wallet, matchId, side } = await req.json();
    if (!wallet || typeof wallet !== "string" || wallet.length < 32 || wallet.length > 50) {
      return NextResponse.json({ error: "valid wallet required" }, { status: 400 });
    }
    if (side !== "home" && side !== "away") {
      return NextResponse.json({ error: "side must be home | away" }, { status: 400 });
    }

    const m = (await pool.query(`select * from matches where id = $1`, [matchId])).rows[0];
    if (!m) return NextResponse.json({ error: "match not found" }, { status: 404 });
    if (m.participant1_is_home === null || m.participant1_is_home === undefined) {
      return NextResponse.json({ error: "this match isn't ready for calls yet" }, { status: 409 });
    }

    const team = side === "home" ? m.home_team : m.away_team;
    // statKey 1 = Participant 1 goals, 2 = Participant 2 goals (period 0 = full match)
    const teamIsP1 = (side === "home") === m.participant1_is_home;
    const statKey = teamIsP1 ? 1 : 2;
    const label = `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;

    const r = await pool.query(
      `insert into predictions
         (match_id, fixture_id, maker, maker_label, seq, stat_key, period, threshold, comparison, claim_text)
       select $1, $2, $3, $4, null, $5, 0, 0, 'greaterThan', $6
       where not exists (
         select 1 from predictions where match_id = $1 and maker = $3 and stat_key = $5
       )
       returning id`,
      [m.id, Number(m.id), wallet, label, statKey, `${team} to score`],
    );
    if (r.rowCount === 0) {
      return NextResponse.json({ error: "you've already made this call" }, { status: 409 });
    }
    return NextResponse.json({ ok: true, claim: `${team} to score` });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 200 });
  }
}
