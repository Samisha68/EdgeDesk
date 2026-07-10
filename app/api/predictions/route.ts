import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { explorerTx } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = (
      await pool.query(
        `select p.*, m.home_team, m.away_team
         from predictions p left join matches m on m.id = p.match_id
         order by (p.settle_state = 'pending') desc, p.created_at desc`,
      )
    ).rows;

    const predictions = rows.map((p) => ({
      id: p.id,
      maker: p.maker,
      makerLabel: p.maker_label ?? p.maker,
      isAlgo: p.maker === "algo",
      fixtureId: Number(p.fixture_id),
      match: p.home_team ? `${p.home_team} v ${p.away_team}` : `fixture ${p.fixture_id}`,
      claim: p.claim_text,
      settleState: p.settle_state,
      proven: p.proven,
      onChainValue: p.on_chain_value,
      proofPda: p.proof_pda,
      verifiedAt: p.verified_at,
    }));
    return NextResponse.json({ predictions });
  } catch (e) {
    return NextResponse.json({ predictions: [], error: (e as Error).message }, { status: 200 });
  }
}
